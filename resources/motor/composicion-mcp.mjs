/**
 * MCP `compositor-trama` de TRAMA Studio: control atómico sobre composiciones, capas, keyframes,
 * cámara 2.5D/3D, color grading y shaders GLSL.
 * Habla MCP por stdio (JSON-RPC 2.0, un JSON por línea) y también exporta `crearManejadorComposicionMcp`
 * para pruebas directas.
 */
import { createInterface } from 'node:readline';
import { promises as fs, existsSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  BLEND_MODES,
  COMPOSICION_POR_DEFECTO,
  PRESETS_LOOK,
  TIPOS_CAPA,
  TIPOS_SHADER,
  validarComposicion
} from './composicion/esquema.mjs';

const clonar = (v) => JSON.parse(JSON.stringify(v));

function resolverRutaSegura(baseDir, relPath) {
  const rel = String(relPath || '').trim();
  if (!rel || rel.includes('\0') || isAbsolute(rel)) {
    throw new Error(`Ruta inválida o absoluta no permitida: "${relPath}"`);
  }
  const raiz = resolve(baseDir);
  const abs = resolve(raiz, rel);
  const diff = relative(raiz, abs);
  if (!diff || diff.startsWith('..') || isAbsolute(diff)) {
    throw new Error(`La ruta "${relPath}" escapa del proyecto.`);
  }
  return { abs, rel: diff.replace(/\\/g, '/') };
}

async function escribirAtomico(absPath, data) {
  await fs.mkdir(dirname(absPath), { recursive: true });
  const tmp = `${absPath}.${process.pid}.tmp`;
  await fs.writeFile(tmp, typeof data === 'string' ? data : JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmp, absPath);
}

async function listarShadersProyecto(proyectoDir) {
  const dir = join(proyectoDir, 'shaders');
  if (!existsSync(dir)) return [];
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries.filter((e) => e.isFile()).map((e) => `shaders/${e.name}`);
  } catch {
    return [];
  }
}

export const HERRAMIENTAS_MCP = [
  {
    name: 'leer_composicion',
    description: 'Lee la composición actual (composicion.json o manifest.json / escena específica) del proyecto.',
    inputSchema: {
      type: 'object',
      properties: {
        archivo: { type: 'string', description: 'Ruta relativa (por defecto composicion.json)' },
        escenaId: { type: 'string', description: 'Opcional: ID de escena dentro de manifest.json' }
      }
    }
  },
  {
    name: 'aplicar_preset_look',
    description: `Aplica un preset de look cinematográfico (${Object.keys(PRESETS_LOOK).join(', ')}).`,
    inputSchema: {
      type: 'object',
      properties: {
        preset: { type: 'string', enum: Object.keys(PRESETS_LOOK) },
        archivo: { type: 'string' },
        escenaId: { type: 'string' }
      },
      required: ['preset']
    }
  },
  {
    name: 'ajustar_color_grading',
    description: 'Actualiza parámetros de colorGrading (exposicion, contraste, saturacion, temperatura, tinte, brillo, gamma, vineta, grano, aberracionCromatica, bloom, halacion, lift, gain). Acepta valores fijos o pistas de keyframes.',
    inputSchema: {
      type: 'object',
      properties: {
        grading: { type: 'object' },
        archivo: { type: 'string' },
        escenaId: { type: 'string' }
      },
      required: ['grading']
    }
  },
  {
    name: 'configurar_camara',
    description: 'Configura la cámara 2.5D/3D (fov, posicion, objetivo, rotacion, zoom, shake, dof). Acepta valores fijos o pistas de keyframes.',
    inputSchema: {
      type: 'object',
      properties: {
        camara: { type: 'object' },
        archivo: { type: 'string' },
        escenaId: { type: 'string' }
      },
      required: ['camara']
    }
  },
  {
    name: 'agregar_capa',
    description: `Agrega o actualiza una capa por id (${TIPOS_CAPA.join('|')}) con inicio, duracion, zIndex, blendMode (${BLEND_MODES.slice(0, 6).join('|')}...), mascara, transform, filtros y contenido.`,
    inputSchema: {
      type: 'object',
      properties: {
        capa: { type: 'object' },
        archivo: { type: 'string' },
        escenaId: { type: 'string' }
      },
      required: ['capa']
    }
  },
  {
    name: 'definir_keyframe',
    description: 'Inserta o actualiza un keyframe en t (segundos) para una propiedad: colorGrading.<campo>, camara.<campo>, capa:<id>.transform.<campo>, capa:<id>.filtros.<campo>, shader:<id>.opacidad o shader:<id>.uniforms.<nombre>.',
    inputSchema: {
      type: 'object',
      properties: {
        objetivo: { type: 'string' },
        t: { type: 'number' },
        v: {},
        easing: { description: 'linear|ease-in|ease-out|ease-in-out|hold|step|spring o [x1,y1,x2,y2]' },
        spring: { type: 'object' },
        archivo: { type: 'string' },
        escenaId: { type: 'string' }
      },
      required: ['objetivo', 't', 'v']
    }
  },
  {
    name: 'agregar_shader',
    description: `Agrega o actualiza un pase de shader GLSL (${TIPOS_SHADER.join('|')}). Si tipo="custom" y incluye archivo + codigo, guarda el archivo .frag dentro del proyecto.`,
    inputSchema: {
      type: 'object',
      properties: {
        shader: { type: 'object' },
        guardarArchivo: { type: 'boolean' },
        archivo: { type: 'string' },
        escenaId: { type: 'string' }
      },
      required: ['shader']
    }
  },
  {
    name: 'validar_composicion',
    description: 'Valida composicion.json (o manifest.json / escena) contra el esquema de TRAMA y verifica que existan los shaders .frag referenciados.',
    inputSchema: {
      type: 'object',
      properties: {
        archivo: { type: 'string' },
        escenaId: { type: 'string' }
      }
    }
  }
];

function upsertKeyframe(pistaActual, { t, v, easing, spring }) {
  const kfs = pistaActual && Array.isArray(pistaActual.keyframes) ? clonar(pistaActual.keyframes) : [];
  const nuevo = { t, v, ...(easing !== undefined ? { easing } : {}), ...(spring !== undefined ? { spring } : {}) };
  const idx = kfs.findIndex((k) => Math.abs(k.t - t) < 1e-6);
  if (idx >= 0) kfs[idx] = nuevo;
  else kfs.push(nuevo);
  kfs.sort((a, b) => a.t - b.t);
  return { keyframes: kfs };
}

export function crearManejadorComposicionMcp({ proyectoDir = process.env.TRAMA_PROYECTO || process.cwd() } = {}) {
  const raiz = resolve(proyectoDir);

  async function cargarObjetivo({ archivo = 'composicion.json', escenaId } = {}) {
    const { abs } = resolverRutaSegura(raiz, archivo);
    let doc = null;
    if (existsSync(abs)) {
      doc = JSON.parse(await fs.readFile(abs, 'utf8'));
    }
    if (escenaId) {
      if (!doc || !Array.isArray(doc.scenes)) throw new Error(`"${archivo}" no contiene scenes[] para buscar "${escenaId}".`);
      const idx = doc.scenes.findIndex((s) => s.id === escenaId);
      if (idx < 0) throw new Error(`No existe la escena "${escenaId}" en ${archivo}.`);
      const comp = doc.scenes[idx].composicion ? clonar(doc.scenes[idx].composicion) : clonar(COMPOSICION_POR_DEFECTO);
      return { abs, doc, escenaIdx: idx, comp };
    }
    if (doc && Array.isArray(doc.scenes) && archivo.endsWith('manifest.json')) {
      const comp = doc.composicion ? clonar(doc.composicion) : clonar(COMPOSICION_POR_DEFECTO);
      return { abs, doc, escenaIdx: -1, comp };
    }
    const comp = doc ? clonar(doc) : clonar(COMPOSICION_POR_DEFECTO);
    return { abs, doc: null, escenaIdx: -1, comp };
  }

  async function guardarObjetivo(estado, comp) {
    const shadersArch = await listarShadersProyecto(raiz);
    const val = validarComposicion(comp, { archivos: shadersArch });
    if (!val.valido) throw new Error(`Composición inválida: ${val.problemas.join(' ')}`);
    if (estado.doc) {
      if (estado.escenaIdx >= 0) estado.doc.scenes[estado.escenaIdx].composicion = val.composicion;
      else estado.doc.composicion = val.composicion;
      await escribirAtomico(estado.abs, estado.doc);
    } else {
      await escribirAtomico(estado.abs, val.composicion);
    }
    return val.composicion;
  }

  const handlers = {
    async leer_composicion(args = {}) {
      const st = await cargarObjetivo(args);
      return JSON.stringify(st.comp, null, 2);
    },

    async aplicar_preset_look(args = {}) {
      if (!PRESETS_LOOK[args.preset]) throw new Error(`Preset inválido: "${args.preset}".`);
      const st = await cargarObjetivo(args);
      st.comp.preset = args.preset;
      const saved = await guardarObjetivo(st, st.comp);
      return JSON.stringify({ ok: true, preset: saved.preset, shaders: saved.shaders?.length || 0 });
    },

    async ajustar_color_grading(args = {}) {
      if (!args.grading || typeof args.grading !== 'object') throw new Error('Se requiere objeto "grading".');
      const st = await cargarObjetivo(args);
      st.comp.colorGrading = { ...(st.comp.colorGrading || {}), ...args.grading };
      const saved = await guardarObjetivo(st, st.comp);
      return JSON.stringify({ ok: true, colorGrading: saved.colorGrading });
    },

    async configurar_camara(args = {}) {
      if (!args.camara || typeof args.camara !== 'object') throw new Error('Se requiere objeto "camara".');
      const st = await cargarObjetivo(args);
      st.comp.camara = { ...(st.comp.camara || {}), ...args.camara };
      const saved = await guardarObjetivo(st, st.comp);
      return JSON.stringify({ ok: true, camara: saved.camara });
    },

    async agregar_capa(args = {}) {
      const capa = args.capa;
      if (!capa || typeof capa !== 'object' || !capa.id) throw new Error('La capa requiere al menos "id", "tipo", "inicio" y "duracion".');
      const st = await cargarObjetivo(args);
      const capas = Array.isArray(st.comp.capas) ? [...st.comp.capas] : [];
      const idx = capas.findIndex((c) => c.id === capa.id);
      if (idx >= 0) capas[idx] = { ...capas[idx], ...capa };
      else capas.push(capa);
      st.comp.capas = capas;
      const saved = await guardarObjetivo(st, st.comp);
      return JSON.stringify({ ok: true, totalCapas: saved.capas.length, capaId: capa.id });
    },

    async definir_keyframe(args = {}) {
      const { objetivo, t, v, easing, spring } = args;
      if (typeof objetivo !== 'string' || !objetivo.trim()) throw new Error('Se requiere "objetivo".');
      if (typeof t !== 'number' || !Number.isFinite(t) || t < 0) throw new Error('"t" debe ser un número >= 0.');
      const st = await cargarObjetivo(args);
      const comp = st.comp;

      if (objetivo.startsWith('colorGrading.')) {
        const campo = objetivo.slice('colorGrading.'.length);
        comp.colorGrading = comp.colorGrading || {};
        comp.colorGrading[campo] = upsertKeyframe(comp.colorGrading[campo], { t, v, easing, spring });
      } else if (objetivo.startsWith('camara.')) {
        const campo = objetivo.slice('camara.'.length);
        comp.camara = comp.camara || {};
        comp.camara[campo] = upsertKeyframe(comp.camara[campo], { t, v, easing, spring });
      } else if (objetivo.startsWith('capa:')) {
        const resto = objetivo.slice('capa:'.length);
        const [capaId, grupo, campo] = resto.split('.');
        const capa = (comp.capas || []).find((c) => c.id === capaId);
        if (!capa) throw new Error(`No existe la capa "${capaId}".`);
        if (!['transform', 'filtros'].includes(grupo) || !campo) {
          throw new Error('Objetivo de capa inválido. Usa capa:<id>.transform.<campo> o capa:<id>.filtros.<campo>.');
        }
        capa[grupo] = capa[grupo] || {};
        capa[grupo][campo] = upsertKeyframe(capa[grupo][campo], { t, v, easing, spring });
      } else if (objetivo.startsWith('shader:')) {
        const resto = objetivo.slice('shader:'.length);
        const partes = resto.split('.');
        const shaderId = partes[0];
        const shader = (comp.shaders || []).find((s) => s.id === shaderId);
        if (!shader) throw new Error(`No existe el shader "${shaderId}".`);
        if (partes[1] === 'opacidad') {
          shader.opacidad = upsertKeyframe(shader.opacidad, { t, v, easing, spring });
        } else if (partes[1] === 'uniforms' && partes[2]) {
          shader.uniforms = shader.uniforms || {};
          shader.uniforms[partes[2]] = upsertKeyframe(shader.uniforms[partes[2]], { t, v, easing, spring });
        } else {
          throw new Error('Objetivo de shader inválido. Usa shader:<id>.opacidad o shader:<id>.uniforms.<nombre>.');
        }
      } else {
        throw new Error(`Objetivo de keyframe no reconocido: "${objetivo}".`);
      }

      await guardarObjetivo(st, comp);
      return JSON.stringify({ ok: true, objetivo, t, v });
    },

    async agregar_shader(args = {}) {
      const shader = args.shader;
      if (!shader || typeof shader !== 'object' || !shader.tipo) throw new Error('Se requiere objeto "shader" con "tipo".');
      if (shader.tipo === 'custom' && shader.archivo && shader.codigo && args.guardarArchivo !== false) {
        const { abs } = resolverRutaSegura(raiz, shader.archivo);
        await escribirAtomico(abs, String(shader.codigo));
      }
      const st = await cargarObjetivo(args);
      const shaders = Array.isArray(st.comp.shaders) ? [...st.comp.shaders] : [];
      if (shader.id) {
        const idx = shaders.findIndex((s) => s.id === shader.id);
        if (idx >= 0) shaders[idx] = { ...shaders[idx], ...shader };
        else shaders.push(shader);
      } else {
        shaders.push(shader);
      }
      st.comp.shaders = shaders;
      const saved = await guardarObjetivo(st, st.comp);
      return JSON.stringify({ ok: true, totalShaders: saved.shaders.length });
    },

    async validar_composicion(args = {}) {
      const st = await cargarObjetivo(args);
      const shadersArch = await listarShadersProyecto(raiz);
      const val = validarComposicion(st.comp, { archivos: shadersArch });
      return JSON.stringify({
        valido: val.valido,
        problemas: val.problemas,
        resumen: {
          preset: val.composicion.preset || null,
          shaders: val.composicion.shaders?.length || 0,
          capas: val.composicion.capas?.length || 0,
          tieneCamara: Boolean(val.composicion.camara)
        }
      });
    }
  };

  return {
    tools: HERRAMIENTAS_MCP,
    async call(name, args) {
      const fn = handlers[name];
      if (!fn) throw new Error(`Herramienta desconocida: ${name}`);
      return fn(args || {});
    }
  };
}

function responder(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');
}
function fallar(id, code, message) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n');
}

const esPrincipal = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (esPrincipal) {
  const manejador = crearManejadorComposicionMcp();
  let cola = Promise.resolve();
  createInterface({ input: process.stdin }).on('line', (linea) => {
    cola = cola.then(async () => {
      let m;
      try { m = JSON.parse(linea); } catch { return; }
      if (m.id === undefined) return;
      try {
        if (m.method === 'initialize') {
          return responder(m.id, {
            protocolVersion: m.params?.protocolVersion || '2024-11-05',
            capabilities: { tools: {} },
            serverInfo: { name: 'compositor-trama', version: '1.0.0' }
          });
        }
        if (m.method === 'ping') return responder(m.id, {});
        if (m.method === 'tools/list') return responder(m.id, { tools: manejador.tools });
        if (m.method === 'tools/call') {
          try {
            const texto = await manejador.call(m.params?.name, m.params?.arguments || {});
            return responder(m.id, { content: [{ type: 'text', text: texto }] });
          } catch (e) {
            return responder(m.id, { content: [{ type: 'text', text: `Error: ${e.message}` }], isError: true });
          }
        }
        fallar(m.id, -32601, `Método no soportado: ${m.method}`);
      } catch (e) {
        fallar(m.id, -32603, e.message);
      }
    });
  });
}
