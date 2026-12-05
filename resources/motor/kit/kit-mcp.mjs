// MCP `kit-trama`: lets the Laboratorio AI list the engine tools and presets, configure the tools of the style
// it is building (kit.json inside the style folder), clone presets and keep style learnings.
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { HERRAMIENTAS_KIT, VERSION_KIT, listarPresets, presetsDeWorkspace, validarKit, resolverKit, resumenKitParaIA, guardarPresetUsuario } from './catalogo.mjs';
import { guardarAprendizaje, listarAprendizajes } from './aprendizajes.mjs';

export const ARCHIVO_KIT = 'kit.json';

export function leerKitEstilo(carpeta) {
  try {
    const v = JSON.parse(readFileSync(join(carpeta, ARCHIVO_KIT), 'utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : { version: VERSION_KIT, herramientas: {} };
  } catch { return { version: VERSION_KIT, herramientas: {} }; }
}

function escribirKitEstilo(carpeta, kit) {
  const destino = join(carpeta, ARCHIVO_KIT);
  mkdirSync(dirname(destino), { recursive: true });
  const tmp = `${destino}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(kit, null, 2));
  renameSync(tmp, destino);
}

const H = { type: 'string', enum: HERRAMIENTAS_KIT, description: 'Herramienta del kit.' };
const HERRAMIENTAS = [
  { name: 'listar_herramientas', description: 'Catálogo de herramientas del motor (parámetros, rangos, presets) y la configuración actual de este estilo (kit.json) ya resuelta.', inputSchema: { type: 'object', properties: {} } },
  { name: 'ver_presets', description: 'Presets de una herramienta (integrados y de la biblioteca del creador) con sus valores.', inputSchema: { type: 'object', properties: { herramienta: H }, required: ['herramienta'] } },
  {
    name: 'configurar_herramienta',
    description: 'Configura una herramienta de este estilo y la guarda en kit.json. config puede ser {preset:"id", ...ajustes} o {activo:false}. Se valida contra el catálogo; si hay errores no se guarda nada.',
    inputSchema: { type: 'object', properties: { herramienta: H, config: { type: 'object', description: 'Preset y/o ajustes de la herramienta.' } }, required: ['herramienta', 'config'] }
  },
  {
    name: 'clonar_preset',
    description: 'Crea un preset propio en la biblioteca del creador a partir de otro, con cambios, para que este u otros estilos lo usen.',
    inputSchema: { type: 'object', properties: { herramienta: H, desde: { type: 'string', description: 'Id del preset de origen.' }, id: { type: 'string', description: 'Id nuevo: minúsculas, números y guiones.' }, nombre: { type: 'string' }, descripcion: { type: 'string' }, cambios: { type: 'object', description: 'Valores que reemplazan a los del origen.' } }, required: ['herramienta', 'desde', 'id', 'nombre'] }
  },
  {
    name: 'guardar_aprendizaje',
    description: 'Guarda una lección sobre cómo hacer mejores estilos (queda en la memoria persistente y la leerán los próximos estilos). Úsala cuando el usuario corrija algo.',
    inputSchema: { type: 'object', properties: { texto: { type: 'string' }, herramienta: { type: 'string' }, estilo: { type: 'string' } }, required: ['texto'] }
  },
  { name: 'leer_aprendizajes', description: 'Lecciones guardadas sobre estilos, opcionalmente de una herramienta.', inputSchema: { type: 'object', properties: { herramienta: { type: 'string' } } } }
];

const mezclarProfundo = (a, b) => {
  const s = { ...a };
  for (const [k, v] of Object.entries(b || {})) s[k] = v && typeof v === 'object' && !Array.isArray(v) && s[k] && typeof s[k] === 'object' ? mezclarProfundo(s[k], v) : v;
  return s;
};

export function crearManejadorKitMcp({ carpetaEstilo, workspace }) {
  const handlers = {
    async listar_herramientas() {
      const presets = await presetsDeWorkspace(workspace);
      const kit = leerKitEstilo(carpetaEstilo);
      return JSON.stringify({ catalogo: resumenKitParaIA({ presets }), kit, resuelto: resolverKit(kit, { presets }) });
    },
    async ver_presets({ herramienta } = {}) {
      if (!HERRAMIENTAS_KIT.includes(herramienta)) throw new Error(`Herramienta desconocida «${herramienta}». Disponibles: ${HERRAMIENTAS_KIT.join(', ')}.`);
      return JSON.stringify({ presets: await listarPresets(herramienta, { workspace }) });
    },
    async configurar_herramienta({ herramienta, config } = {}) {
      if (!HERRAMIENTAS_KIT.includes(herramienta)) throw new Error(`Herramienta desconocida «${herramienta}». Disponibles: ${HERRAMIENTAS_KIT.join(', ')}.`);
      if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('config debe ser un objeto: {preset, ...ajustes} o {activo:false}.');
      const presets = await presetsDeWorkspace(workspace);
      const kit = leerKitEstilo(carpetaEstilo);
      const previa = kit.herramientas?.[herramienta] || {};
      const { activo: _a, ...previaSinActivo } = previa;
      const nueva = config.activo === false ? { activo: false } : mezclarProfundo(previaSinActivo, config);
      const candidato = { version: VERSION_KIT, ...kit, herramientas: { ...(kit.herramientas || {}), [herramienta]: nueva } };
      const v = validarKit(candidato, { presets });
      if (!v.valido) throw new Error(`Configuración no válida, no se guardó nada: ${v.problemas.join(' ')}`);
      escribirKitEstilo(carpetaEstilo, candidato);
      return JSON.stringify({ ok: true, herramienta, config: nueva, resuelto: resolverKit(candidato, { presets })[herramienta] });
    },
    async clonar_preset({ herramienta, desde, id, nombre, descripcion = '', cambios = {} } = {}) {
      const origen = (await listarPresets(herramienta, { workspace })).find((p) => p.id === desde);
      if (!origen) throw new Error(`No existe el preset «${desde}» de ${herramienta}. Usa ver_presets.`);
      const guardado = await guardarPresetUsuario(workspace, herramienta, { id, nombre, descripcion: descripcion || origen.descripcion, valores: mezclarProfundo(origen.valores || {}, cambios) });
      return JSON.stringify({ ok: true, preset: guardado });
    },
    async guardar_aprendizaje({ texto, herramienta = '', estilo = '' } = {}) {
      const a = guardarAprendizaje(workspace, { texto, herramienta, estilo });
      return JSON.stringify({ ok: true, archivo: a.archivo });
    },
    async leer_aprendizajes({ herramienta = '' } = {}) {
      return JSON.stringify({ aprendizajes: listarAprendizajes(workspace, { herramienta }).map((a) => ({ herramienta: a.herramienta, texto: a.regla })) });
    }
  };
  return {
    tools: HERRAMIENTAS,
    async call(name, args) {
      const fn = handlers[name];
      if (!fn) throw new Error(`Herramienta desconocida: ${name}`);
      return fn(args || {});
    }
  };
}

const responder = (id, result) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');
const fallar = (id, code, message) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n');

const esPrincipal = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (esPrincipal) {
  const manejador = crearManejadorKitMcp({ carpetaEstilo: resolve(process.env.TRAMA_KIT_ESTILO || '.'), workspace: resolve(process.env.TRAMA_KIT_WORKSPACE || '.') });
  let cola = Promise.resolve();
  createInterface({ input: process.stdin }).on('line', (linea) => {
    cola = cola.then(async () => {
      let m;
      try { m = JSON.parse(linea); } catch { return; }
      if (m.id === undefined) return;
      try {
        if (m.method === 'initialize') return responder(m.id, { protocolVersion: m.params?.protocolVersion || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'kit-trama', version: '1.0.0' } });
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
      } catch (e) { fallar(m.id, -32603, e.message); }
    });
  });
}

/** Descriptor for the engines' `mcpExtra` ({name, command, args, env}). */
export function mcpKit({ carpetaEstilo, workspace }) {
  if (!carpetaEstilo || !workspace) return [];
  let script = fileURLToPath(import.meta.url);
  if (script.includes('app.asar/') && !script.includes('app.asar.unpacked')) script = script.replace('app.asar/', 'app.asar.unpacked/');
  return [{ name: 'kit-trama', command: process.execPath, args: [script], env: { ELECTRON_RUN_AS_NODE: '1', TRAMA_KIT_ESTILO: String(carpetaEstilo), TRAMA_KIT_WORKSPACE: String(workspace) } }];
}
