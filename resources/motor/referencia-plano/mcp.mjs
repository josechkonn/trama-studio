// MCP `referencias-plano`: the director of a style with paneles.referencias draws one reference sheet per shot
// (frame at real scale, top-down plan, side view) and the studio shows them in the Referencias tab.
import { existsSync, readFileSync, writeFileSync, mkdirSync, realpathSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { servirMcp } from '../mcp-stdio.mjs';
import { appDataDir } from '../plataforma.mjs';
import { ESCALAS, ANGULOS, ORIENTACIONES, POSTURAS, LADOS_LUZ, ZONAS_TEXTO, MOVIMIENTOS, distanciaParaEscala, validarReferencias } from './esquema.mjs';
import { generarReferencias, rasterizarConChrome, leerReferencias, CARPETA_REFERENCIAS } from './generar.mjs';
import { OBJETOS, POSES_MANOS, cargarObjetosDeEstilo } from './objetos.mjs';

export const ARCHIVO_ESPEC = 'guiones/referencias.json';

const HERRAMIENTAS = [
  {
    name: 'generar_referencias',
    description: `Dibuja una lámina de referencia por plano en referencias/ (P01.png…): el encuadre con la persona y los objetos a la escala real del plano, tercios, aire y zona de texto; la planta vista desde arriba con la cámara, el cono de visión según la lente, la distancia en metros y la luz; y el alzado con la altura de cámara frente a los ojos. Calcula la distancia y la altura de cámara que no escribas. Lee ${ARCHIVO_ESPEC} o recibe la especificación en línea (y la guarda ahí). Con ia=true y clave de Gemini, añade una ilustración por plano que respeta ese encuadre. Llama antes a formato_referencias si no conoces los campos.`,
    inputSchema: {
      type: 'object',
      properties: {
        especificacion: { type: 'object', description: '{titulo?, formato: vertical|horizontal, planos: [{numero, escala, angulo?, lenteMm?, distanciaM?, alturaCamaraM?, sujetos: [{tipo: persona|objeto, etiqueta, x 0..1, orientacion?, postura?, profundidadM?, tamanoM?}], luz?: {lado, tipo, kelvin}, zonaTexto?, movimiento?, accion?, lugar?}]}. Si la omites se lee el archivo.' },
        archivo: { type: 'string', description: `Ruta del JSON dentro del proyecto. Por defecto ${ARCHIVO_ESPEC}.` },
        ia: { type: 'boolean', description: 'true = además una ilustración IA por plano (necesita clave de Gemini). Por defecto false.' },
        contexto: { type: 'string', description: 'Lugar y aspecto general para la ilustración IA (p. ej. «oficina en casa, pared gris lisa, ventana a la izquierda»).' }
      }
    }
  },
  {
    name: 'registrar_ilustracion',
    description: 'Pone en la ficha de un plano la ilustración que dibujaste tú con tu propia herramienta de imágenes (usa referencias/P0N_encuadre.png como guía de composición: mismas posiciones, tamaños y aire). La imagen debe estar ya guardada dentro del proyecto (p. ej. referencias/P03_dibujo.png). Las láminas que regeneres después la conservan.',
    inputSchema: {
      type: 'object',
      properties: {
        numero: { type: 'number', description: 'Número del plano.' },
        ruta: { type: 'string', description: 'Ruta de la imagen dentro del proyecto (png, jpg o webp).' }
      },
      required: ['numero', 'ruta']
    }
  },
  {
    name: 'formato_referencias',
    description: 'Explica los campos de la especificación (escalas, ángulos, orientaciones, luz, movimientos) y la distancia de cámara de cada escala para un formato y una lente.',
    inputSchema: {
      type: 'object',
      properties: {
        formato: { type: 'string', enum: ['vertical', 'horizontal'] },
        lenteMm: { type: 'number', description: 'Focal equivalente a 35 mm (móvil: 13 ultra gran angular, 26 principal, 52 tele 2x, 77 tele 3x).' }
      }
    }
  }
];

// Only guiones/<name>.json, and its real folder (symlinks resolved) must stay inside the project.
function rutaDentro(proyectoDir, rel) {
  const r = String(rel || '').trim();
  if (!r || /^[\\/]/.test(r) || /^[a-z]:/i.test(r) || /(^|[\\/])\.\.([\\/]|$)/.test(r)) throw new Error('La ruta debe estar dentro de la carpeta del proyecto.');
  if (!/^guiones\/[\w.-]+\.json$/.test(r)) throw new Error('La especificación va en guiones/<nombre>.json.');
  const ruta = join(proyectoDir, r);
  const carpeta = dirname(ruta);
  if (existsSync(carpeta)) {
    const raiz = realpathSync(proyectoDir);
    const real = realpathSync(carpeta);
    if (real !== join(raiz, 'guiones')) throw new Error('La ruta debe estar dentro de la carpeta del proyecto (guiones/ no puede ser un enlace a otra carpeta).');
  }
  return ruta;
}

export function crearManejadorReferenciasMcp({ proyectoDir, apiKey = '', dirEstilo = '', rasterizar = rasterizarConChrome, generarImagen } = {}) {
  const handlers = {
    async generar_referencias(args = {}) {
      const archivo = args.archivo ?? ARCHIVO_ESPEC;
      const ruta = rutaDentro(proyectoDir, archivo);
      let spec = args.especificacion;
      if (spec !== undefined) {
        const val = validarReferencias(spec);
        if (!val.valido) throw new Error(`Referencias no válidas: ${val.problemas.join(' ')}`);
        mkdirSync(dirname(ruta), { recursive: true });
        writeFileSync(ruta, JSON.stringify(spec, null, 2));
      } else {
        if (!existsSync(ruta)) throw new Error(`No existe ${archivo}: escribe ahí la especificación de los planos (o pásala en "especificacion"). Usa formato_referencias para ver los campos.`);
        try { spec = JSON.parse(readFileSync(ruta, 'utf8')); } catch (e) { throw new Error(`${archivo} no es JSON válido: ${e.message}`); }
      }
      const r = await generarReferencias({ spec, proyectoDir, dirEstilo, ia: args.ia === true, apiKey, contexto: String(args.contexto || '').slice(0, 300), rasterizar, generarImagen });
      return JSON.stringify({
        ok: true,
        carpeta: 'referencias',
        planos: r.planos.map(({ numero, escalaNombre, distanciaM, alturaCamaraM, lenteMm, lamina, ilustracion }) => ({ numero, escala: escalaNombre, distanciaM, alturaCamaraM, lenteMm, lamina, ...(ilustracion ? { ilustracion } : {}) })),
        ...(r.tomas ? { tomas: r.tomas } : {}),
        avisos: r.avisos,
        siguiente: 'Abre al menos una lámina (referencias/P01.png) y compruébala. El creador las ve en la pestaña Referencias; cita cada lámina en el plan de rodaje o en la lista de tomas.'
      });
    },
    async registrar_ilustracion(args = {}) {
      const numero = Number(args.numero);
      const rel = String(args.ruta || '').trim();
      if (!rel || /^[\\/]/.test(rel) || /^[a-z]:/i.test(rel) || /(^|[\\/])\.\.([\\/]|$)/.test(rel)) throw new Error('La ruta debe estar dentro de la carpeta del proyecto.');
      if (!/\.(png|jpe?g|webp)$/i.test(rel)) throw new Error('La ilustración debe ser png, jpg o webp.');
      if (!existsSync(join(proyectoDir, rel))) throw new Error(`La imagen «${rel}» no existe en el proyecto.`);
      const indice = leerReferencias(proyectoDir);
      const plano = indice.planos.find((p) => p.numero === numero);
      if (!plano) throw new Error(`No hay lámina del plano ${numero}: llama antes a generar_referencias.`);
      plano.ilustracion = rel.replace(/\\/g, '/');
      indice.generado = new Date().toISOString();
      writeFileSync(join(proyectoDir, CARPETA_REFERENCIAS, 'indice.json'), JSON.stringify(indice, null, 2));
      return JSON.stringify({ ok: true, numero, ilustracion: plano.ilustracion });
    },
    async formato_referencias(args = {}) {
      const formato = args.formato === 'horizontal' ? 'horizontal' : 'vertical';
      const lente = Number(args.lenteMm) >= 10 && Number(args.lenteMm) <= 300 ? Number(args.lenteMm) : 26;
      const escalas = Object.entries(ESCALAS).map(([id, e]) => `- ${id}: ${e.nombre} → a ${lente} mm en ${formato}, cámara a ~${String(distanciaParaEscala(id, lente, formato)).replace('.', ',')} m`).join('\n');
      return `ESPECIFICACIÓN DE REFERENCIAS (${ARCHIVO_ESPEC})
{ "titulo": "…", "formato": "vertical|horizontal", "planos": [ { …un objeto por plano… } ] }

Campos de cada plano:
- numero (entero, el del guion técnico) y nombre (opcional).
- escala (obligatoria):
${escalas}
- angulo: ${ANGULOS.join(', ')} (normal por defecto). holandes admite inclinacionGrados (12 por defecto).
- lenteMm: focal equivalente a 35 mm (móvil: 13, 26, 52, 77). 26 por defecto.
- distanciaM y alturaCamaraM: opcionales; si faltan se calculan con la escala, la lente y el ángulo. Si escribes una distancia incoherente con la escala te aviso.
- sujetos: lista (máx. 6) de { tipo: persona|objeto, etiqueta, x (0 = borde izquierdo, 0.5 centro, 1 borde derecho; 0.33 y 0.66 son los tercios), orientacion: ${ORIENTACIONES.join(', ')}, postura: ${POSTURAS.join(', ')}, profundidadM (metros detrás del sujeto principal; negativo = delante, p. ej. un objeto en primer término), forma (qué objeto es; se dibuja como tal y a su tamaño real), pose (solo manos), tamanoM (alto real si no es el típico) }.
- formas disponibles: ${Object.entries({ ...OBJETOS, ...cargarObjetosDeEstilo(dirEstilo) }).map(([id, o]) => `${id} (${o.nombre})`).join(', ')}. Las manos son un objeto aparte (forma "manos", pose: ${POSES_MANOS.join(', ')}); ponlas en la misma x que el teclado, ratón o papel que tocan.
- En picados de 30° o más y cenitales los objetos se dibujan vistos desde arriba.
- luz: { lado: ${LADOS_LUZ.join(', ')}, tipo (ventana, LED, lámpara…), kelvin }.
- zonaTexto: ${ZONAS_TEXTO.join(', ')}.
- movimiento: ${MOVIMIENTOS.join(', ')}.
- accion: qué hace la persona; lugar: dónde.

Tomas (opcional, en cuanto exista la lista de tomas): "tomas": [{ "id": "T01", "planos": [1, 6, 12], "fondo": "pared gris lisa a 1,5 m", "notas": "…" }]. Cada toma es lo que se graba físicamente desde una posición del móvil y sale como referencias/T01.png: planta grande, altura del móvil, medidas, luz, fondo liso y qué planos cubre. Los planos de 3D, IA o captura no llevan toma.`;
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

/**
 * Gemini key as the studio reads it: GEMINI_API_KEY / GOOGLE_API_KEY, else the account saved in <appSupport>/data/voz.
 * The MCP reads it itself so the key never travels in an engine's MCP config (Codex and ACP may persist it).
 */
export function leerClaveGemini({ env = process.env, appSupport = appDataDir() } = {}) {
  for (const k of ['GEMINI_API_KEY', 'GOOGLE_API_KEY']) if (env[k] && String(env[k]).trim()) return String(env[k]).trim();
  try {
    const c = JSON.parse(readFileSync(join(appSupport, 'data', 'voz', 'cuenta.json'), 'utf8'));
    if (c?.apiKey && String(c.apiKey).trim()) return String(c.apiKey).trim();
  } catch {}
  return '';
}

/** Descriptor for the engines' `mcpExtra` ({name, command, args, env}). Carries paths only, never the image key. */
export function mcpReferenciasPlano({ proyecto, appSupport = '', dirEstilo = '' } = {}) {
  if (!proyecto) return [];
  let script = fileURLToPath(import.meta.url);
  if (script.includes('app.asar/') && !script.includes('app.asar.unpacked')) script = script.replace('app.asar/', 'app.asar.unpacked/');
  return [{
    name: 'referencias-plano',
    command: process.execPath,
    args: [script],
    env: { ELECTRON_RUN_AS_NODE: '1', TRAMA_PROYECTO: String(proyecto), ...(appSupport ? { TRAMA_APP_SUPPORT: String(appSupport) } : {}), ...(dirEstilo ? { TRAMA_ESTILO_DIR: String(dirEstilo) } : {}) }
  }];
}

const esPrincipal = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (esPrincipal) {
  servirMcp({
    nombre: 'referencias-plano',
    manejador: crearManejadorReferenciasMcp({ proyectoDir: resolve(process.env.TRAMA_PROYECTO || '.'), dirEstilo: process.env.TRAMA_ESTILO_DIR || '', apiKey: leerClaveGemini({ appSupport: process.env.TRAMA_APP_SUPPORT || appDataDir() }) })
  });
}
