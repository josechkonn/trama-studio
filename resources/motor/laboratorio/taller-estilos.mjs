// Taller de Creación de Estilos dentro del Laboratorio: sesiones persistentes, prompt de arquitectura de estilo,
// integración con el Council y generación/validación de paquetes .trama-style en espacio de usuario.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { validarRutaZip } from '../estilos-zip.mjs';
import {
  FASES_ETAPA,
  MOTORES_BASE,
  SCHEMA_VERSION_ESTILO,
  esIdEstiloValido,
  slugEstilo,
  validarManifiestoEstilo,
  verificarEstiloNativo
} from '../estilos-paquete.mjs';

const idSeguro = (id) => /^[a-z0-9_-]{4,80}$/i.test(String(id || ''));
const nuevoId = (prefijo) => `${prefijo}_${Date.now().toString(36)}_${randomUUID().slice(0, 6)}`;
const leerJson = (ruta, defecto) => {
  try { return JSON.parse(readFileSync(ruta, 'utf8')); } catch { return defecto; }
};
const escribirJson = (ruta, datos) => {
  mkdirSync(join(ruta, '..'), { recursive: true });
  const tmp = `${ruta}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(datos, null, 2), 'utf8');
  renameSync(tmp, ruta);
};

// Los niveles de razonamiento que pueden ofrecer los modelos de la cuenta (Claude, Codex, Antigravity). El que elige el
// usuario ya sale de lo que soporta su modelo; aquí solo se descarta lo desconocido y cada motor ajusta el resto.
const NIVELES_INTENSIDAD = new Set(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra']);

export function normalizarIntensidad(effort) {
  const v = String(effort || '').trim().toLowerCase();
  if (v === 'hard') return 'high';
  return NIVELES_INTENSIDAD.has(v) ? v : 'medium';
}

export function rutaSesionesEstilo(ws) {
  return join(ws, 'laboratorio', 'estilos-sesiones');
}

function borradorInicial() {
  const manifest = {
    schemaVersion: SCHEMA_VERSION_ESTILO,
    id: `mi-estilo-${Date.now().toString(36).slice(-4)}`,
    nombre: 'Nuevo Estilo Audiovisual',
    descripcion: 'Define el tono, ritmo, formato y reglas visuales conversando con la IA.',
    motorBase: 'flujo',
    version: '1.0.0',
    icono: 'claqueta',
    containsCode: false,
    minRuntimeVersion: '1.0.0',
    etapas: [
      { nombre: 'Guion', listo: 'guion.md', copiar: true, fase: 'guion' },
      { nombre: 'Voz', listo: 'audio/voz.wav', fase: 'sonido' },
      { nombre: 'Video', listo: 'out/video.mp4', fase: 'video' },
      { nombre: 'Portada', listo: 'portada.png', fase: 'entrega' }
    ],
    reglas: {
      formatoDual: true,
      voz: 'opcional',
      checksNativos: ['audio', 'guion', 'contraste', 'formato']
    }
  };
  const skillMd = `---
name: ${manifest.id}
description: ${manifest.descripcion}
---

# ${manifest.nombre}

## Formato
Soporta vertical (9:16, 1080x1920) y horizontal (16:9, 1920x1080).

## Reglas visuales
- Define aquí la identidad, ritmo de planos, tipografía y sonido.
`;
  return {
    manifest,
    skillMd,
    archivosExtra: [],
    verificacion: verificarEstiloNativo({ manifest, skillMd, archivos: ['manifest.json', 'SKILL.md'] })
  };
}

export function listarSesionesEstilo(ws) {
  const dir = rutaSesionesEstilo(ws);
  let archivos = [];
  try { archivos = readdirSync(dir); } catch { return []; }
  return archivos
    .filter((f) => f.endsWith('.json'))
    .map((f) => leerJson(join(dir, f), null))
    .filter(Boolean)
    .map((s) => ({
      id: s.id,
      titulo: s.titulo,
      creada: s.creada,
      actualizada: s.actualizada,
      mensajes: s.mensajes?.length || 0,
      nombreEstilo: s.borrador?.manifest?.nombre || '',
      motorBase: s.borrador?.manifest?.motorBase || ''
    }))
    .sort((a, b) => String(b.actualizada).localeCompare(String(a.actualizada)));
}

export function crearSesionEstilo(ws, titulo = 'Nuevo estilo') {
  const ahora = new Date().toISOString();
  const sesion = {
    id: nuevoId('est'),
    titulo: String(titulo || 'Nuevo estilo').slice(0, 80),
    creada: ahora,
    actualizada: ahora,
    mensajes: [],
    borrador: borradorInicial()
  };
  return guardarSesionEstilo(ws, sesion);
}

export function obtenerReferenciasVideo(sesion) {
  if (Array.isArray(sesion?.referenciasVideo) && sesion.referenciasVideo.length > 0) {
    return sesion.referenciasVideo.filter((r) => r && (r.videoMdResumen || r.hash || r.videoPath));
  }
  if (sesion?.referenciaVideo && (sesion.referenciaVideo.videoMdResumen || sesion.referenciaVideo.hash || sesion.referenciaVideo.videoPath)) {
    return [sesion.referenciaVideo];
  }
  return [];
}

export function combinarReferenciasVideo(existentes = [], nuevas = []) {
  const mapa = new Map();
  const orden = [];
  const agregar = (item) => {
    if (!item) return;
    const clave = String(item.hash || item.videoPath || item.nombre || '').trim();
    if (!clave) return;
    if (!mapa.has(clave)) orden.push(clave);
    mapa.set(clave, item);
  };
  for (const r of existentes || []) agregar(r);
  for (const r of nuevas || []) agregar(r);
  return orden.map((k) => mapa.get(k));
}

/**
 * Ejecuta `rea-video` sobre 1 o varios videos de referencia.
 * Cuando hay más de un video, lanza un subagente aislado por video en paralelo (acotado por `concurrencia`),
 * deduplica rutas repetidas y aísla fallos individuales sin abortar los demás.
 */
export async function analizarReferenciasConSubagentes({
  videos = [],
  analizarVideo,
  sintetizar,
  concurrencia = 3,
  onProgreso = () => {}
} = {}) {
  if (typeof analizarVideo !== 'function') {
    throw new Error('Falta la función analizarVideo.');
  }
  const vistos = new Set();
  const unicos = [];
  for (const item of Array.isArray(videos) ? videos : []) {
    const videoPath = String(item?.videoPath || '').trim();
    if (!videoPath || vistos.has(videoPath)) continue;
    vistos.add(videoPath);
    unicos.push({
      nombre: String(item?.nombre || item?.filename || basename(videoPath) || 'referencia.mp4'),
      videoPath
    });
  }

  const total = unicos.length;
  const usandoSubagentes = total > 1;
  if (!total) return { usandoSubagentes: false, exitosos: [], fallidos: [] };

  const slots = new Array(total);
  const limite = Math.max(1, Math.min(Number(concurrencia) || 3, total));
  let cursor = 0;

  const correrWorker = async () => {
    while (cursor < total) {
      const idx = cursor++;
      const item = unicos[idx];
      const subagente = usandoSubagentes ? `subagente-rea-${idx + 1}` : 'rea-video';
      onProgreso({ evento: 'inicio', subagente, indice: idx, total, nombre: item.nombre });
      try {
        const analisis = await analizarVideo({ videoPath: item.videoPath, nombre: item.nombre, subagente });
        const resumenCrudo = typeof sintetizar === 'function' ? sintetizar(analisis.paquete) : '';
        const ref = {
          nombre: item.nombre,
          videoPath: analisis.videoPath || item.videoPath,
          hash: String(analisis.hash || ''),
          outDir: String(analisis.outDir || ''),
          reportHtmlPath: String(analisis.reportHtmlPath || ''),
          videoMdResumen: String(resumenCrudo || '').slice(0, 24_000),
          desdeCache: Boolean(analisis.desdeCache),
          subagente,
          creada: new Date().toISOString()
        };
        slots[idx] = { ok: true, ref };
        onProgreso({
          evento: 'listo',
          subagente,
          indice: idx,
          total,
          nombre: item.nombre,
          hash: ref.hash,
          desdeCache: ref.desdeCache
        });
      } catch (err) {
        const errorMsg = err?.message || 'Error al analizar video con rea-video.';
        slots[idx] = { ok: false, subagente, nombre: item.nombre, videoPath: item.videoPath, error: errorMsg };
        onProgreso({ evento: 'error', subagente, indice: idx, total, nombre: item.nombre, error: errorMsg });
      }
    }
  };

  await Promise.all(Array.from({ length: limite }, () => correrWorker()));

  const exitosos = slots.filter((s) => s?.ok).map((s) => s.ref);
  const fallidos = slots.filter((s) => s && !s.ok).map(({ subagente, nombre, videoPath, error }) => ({ subagente, nombre, videoPath, error }));
  return { usandoSubagentes, exitosos, fallidos };
}

export function crearSesionEstiloDesdeAnalisis(ws, analisis = {}) {
  const sesion = crearSesionEstilo(ws, analisis.titulo || 'Estilo desde referencia');
  const ref = {
    nombre: String(analisis.nombre || (analisis.videoPath ? basename(String(analisis.videoPath)) : 'referencia.mp4')),
    videoPath: String(analisis.videoPath || ''),
    hash: String(analisis.hash || ''),
    outDir: String(analisis.outDir || ''),
    reportHtmlPath: String(analisis.reportHtmlPath || ''),
    videoMdResumen: String(analisis.videoMdResumen || '').slice(0, 24_000),
    creada: new Date().toISOString()
  };
  sesion.referenciaVideo = ref;
  sesion.referenciasVideo = [ref];
  return guardarSesionEstilo(ws, sesion);
}

export function leerSesionEstilo(ws, id) {
  if (!idSeguro(id)) return null;
  return leerJson(join(rutaSesionesEstilo(ws), `${id}.json`), null);
}

export function guardarSesionEstilo(ws, sesion) {
  if (!idSeguro(sesion?.id)) throw new Error('Sesión de estilo inválida.');
  sesion.actualizada = new Date().toISOString();
  escribirJson(join(rutaSesionesEstilo(ws), `${sesion.id}.json`), sesion);
  return sesion;
}

export function eliminarSesionEstilo(ws, id) {
  if (!idSeguro(id)) return false;
  rmSync(join(rutaSesionesEstilo(ws), id), { recursive: true, force: true });
  const ruta = join(rutaSesionesEstilo(ws), `${id}.json`);
  if (!existsSync(ruta)) return false;
  rmSync(ruta, { force: true });
  return true;
}

// The model sees every package file so it can edit them instead of rewriting a single generic SKILL.md.
function bloqueArchivosPaquete(todos = [], limite = 30_000) {
  if (!todos.length) return '(todavía no hay archivos aparte de SKILL.md)';
  const evidencia = todos.filter((a) => a.ruta.startsWith('referencias/'));
  const archivos = todos.filter((a) => !a.ruta.startsWith('referencias/'));
  const lista = evidencia.length ? `Evidencia rea-video guardada (su contenido va en la sección de análisis): ${evidencia.map((a) => a.ruta).join(', ')}\n\n` : '';
  if (!archivos.length) return lista;
  const porArchivo = Math.max(600, Math.floor(limite / archivos.length));
  return lista + archivos.map((a) => `#### ${a.ruta}\n${String(a.datos ?? '').slice(0, porArchivo)}`).join('\n\n');
}

const CAPAS_REFERENCIA = [
  ['card', 'VIDEO.md'], ['rhythm', 'ritmo.md'], ['packaging', 'empaque.md'], ['sound', 'sonido.md'],
  ['look', 'look.md'], ['remake', 'remake.md'], ['timeline', 'timeline.md']
];

// Persists each reference's rea-video layers into the package (content.md is skipped: it is the original topic, not form).
export function adjuntarReferenciasAlBorrador(sesion, leerCapas) {
  const borrador = sesion.borrador || borradorInicial();
  const archivos = [];
  for (const ref of obtenerReferenciasVideo(sesion)) {
    if (!ref.outDir) continue;
    const capas = leerCapas(ref.outDir)?.capas || {};
    const base = rutaReferenciaPaquete(ref);
    for (const [clave, nombre] of CAPAS_REFERENCIA) {
      if (String(capas[clave] || '').trim()) archivos.push({ ruta: `${base}/${nombre}`, contenido: capas[clave] });
    }
  }
  if (!archivos.length) return sesion;
  const { archivosExtra, eliminados } = fusionarArchivos(borrador, { archivos });
  return { ...sesion, borrador: { ...borrador, archivosExtra, eliminados } };
}

function bloqueConstructor({ carpeta, catalogoNativo, motorDir }) {
  return `
## Construyes el paquete EN DISCO (modo constructor)
Tu carpeta de trabajo es el paquete del estilo: ${carpeta}
Crea, edita y borra archivos ahí con tus herramientas. No hay límite de archivos, carpetas ni profundidad: construye la estructura que este estilo de verdad necesita para someter cada video a ella.
Puedes escribir código cuando el estilo lo pida: escenas o plantillas de ejemplo (.tsx/.ts para Remotion/Three.js), checks (.mjs/.py que el director ejecutará para comprobar ritmo, color, encuadre o audio), generadores de croquis, JSON de datos, recursos (SVG, paletas, tipografías que generes o descargues con licencia libre). El paquete quedará marcado como "contiene código".
Cada check que crees debe salir con código 0 si pasa y distinto de 0 con un mensaje claro si falla, y declararse como sección { "tipo": "check", "archivo": "checks/…" } en la etapa donde se comprueba.
Mantén manifest.json (etapas y secciones) y SKILL.md (índice y contrato del director) coherentes con lo que creas: toda sección con "archivo" debe apuntar a un archivo que exista.
Al terminar responde con el JSON de abajo, pero en este modo "propuestaEstilo" es OPCIONAL: si ya escribiste manifest.json, SKILL.md y los archivos en disco, omítela (o mándala sin skillMd ni archivos) para no pisar tu propio trabajo. "respuesta" resume qué carpetas y archivos creaste y por qué.

### Vara de nivel: así de profundos son los estilos nativos de TRAMA (léelas para medir la profundidad; NO las copies: crea lo propio de este estilo)
${catalogoNativo || '(catálogo no disponible)'}
${motorDir ? `Su lógica de producción (checks, montaje, croquis) vive en ${motorDir}: úsala como ejemplo de cómo se escribe un check o un generador, no como material.` : ''}
`;
}

export function rutaReferenciaPaquete(ref) {
  return `referencias/${slugEstilo(String(ref?.nombre || ref?.hash || 'video').replace(/\.[a-z0-9]+$/i, ''))}`;
}

export function carpetaBorradorEstilo(ws, sesionId) {
  return join(rutaSesionesEstilo(ws), sesionId, 'paquete');
}

function listarRelativos(dir, base = dir) {
  let entradas = [];
  try { entradas = readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  return entradas.flatMap((e) => {
    if (e.name.startsWith('.')) return [];
    const abs = join(dir, e.name);
    if (e.isDirectory()) return listarRelativos(abs, base);
    return e.isFile() ? [abs.slice(base.length + 1).replace(/\\/g, '/')] : [];
  }).sort();
}

// Writes the session draft (manifest, SKILL.md, pending text files) into its folder; the folder becomes the source of truth.
export function materializarBorrador(ws, sesion) {
  const dir = carpetaBorradorEstilo(ws, sesion.id);
  const b = sesion.borrador || (sesion.borrador = borradorInicial());
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(b.manifest || {}, null, 2));
  writeFileSync(join(dir, 'SKILL.md'), String(b.skillMd || ''));
  for (const ruta of b.eliminados || []) rmSync(join(dir, ruta), { force: true });
  for (const a of b.archivosExtra || []) {
    mkdirSync(dirname(join(dir, a.ruta)), { recursive: true });
    writeFileSync(join(dir, a.ruta), a.datos ?? '');
  }
  b.archivosExtra = [];
  b.eliminados = [];
  b.archivos = listarRelativos(dir);
  return dir;
}

export function leerBorradorDesdeCarpeta(dir, previo = {}) {
  let crudo = previo.manifest || {};
  try { crudo = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')); } catch {}
  const val = validarManifiestoEstilo(crudo);
  const skillMd = existsSync(join(dir, 'SKILL.md')) ? readFileSync(join(dir, 'SKILL.md'), 'utf8') : String(previo.skillMd || '');
  const archivos = listarRelativos(dir);
  return {
    ...previo,
    manifest: val.manifest,
    skillMd,
    archivos,
    // pending writes (e.g. rea-video evidence) that are not on disk yet survive the reread
    archivosExtra: previo.archivosExtra || [],
    eliminados: previo.eliminados || [],
    validacion: { valido: val.valido, problemas: val.problemas },
    verificacion: verificarEstiloNativo({ manifest: val.manifest, skillMd, archivos })
  };
}

// Structure of the built-in styles, as a bar for depth (never as material to copy).
export function catalogoEstructuraNativa(skillsDir) {
  let estilos = [];
  try { estilos = readdirSync(skillsDir, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name.startsWith('video-')); } catch { return ''; }
  return estilos.map((e) => {
    const rutas = listarRelativos(join(skillsDir, e.name));
    const raiz = rutas.filter((r) => !r.includes('/'));
    const carpetas = {};
    for (const r of rutas.filter((x) => x.includes('/'))) carpetas[r.split('/')[0]] = (carpetas[r.split('/')[0]] || 0) + 1;
    return `- ${e.name}: ${raiz.join(', ')}${Object.keys(carpetas).length ? ` · carpetas: ${Object.entries(carpetas).map(([c, n]) => `${c}/ (${n})`).join(', ')}` : ''}`;
  }).join('\n');
}

export function promptArquitectoEstilos({ mensaje, borrador, historial = '', intensidad = 'medium', referenciaVideo = null, referenciasVideo = null, decisionesCouncil = [], carpeta = '', catalogoNativo = '', motorDir = '' }) {
  const manifestActual = borrador?.manifest || {};
  const skillActual = borrador?.skillMd || '';
  const archivosActuales = Array.isArray(borrador?.archivosExtra) ? borrador.archivosExtra : [];
  const refs = Array.isArray(referenciasVideo) && referenciasVideo.length > 0
    ? referenciasVideo.filter((r) => r?.videoMdResumen)
    : (referenciaVideo?.videoMdResumen ? [referenciaVideo] : []);
  let bloqueReferencia = '';
  if (refs.length === 1) {
    bloqueReferencia = `\n## Análisis técnico del video de referencia (VIDEO.md, guardado en ${rutaReferenciaPaquete(refs[0])}/ dentro del paquete)\nAbstrae la FORMA (ritmo de cortes, empaque visual, subtítulos, paleta, audio/BPM, tipo de producción) y descarta el contenido o tema específico del video original:\n${refs[0].videoMdResumen}\n`;
  } else if (refs.length > 1) {
    const limitePorVideo = Math.max(6_000, Math.min(20_000, Math.floor(60_000 / refs.length)));
    const partes = refs.map((r, i) => {
      const etiqueta = r.nombre || (r.videoPath ? basename(String(r.videoPath)) : `Video ${i + 1}`);
      const sufijoHash = r.hash ? ` (${r.hash})` : '';
      return `### Video de referencia ${i + 1}: ${etiqueta}${sufijoHash} (guardado en ${rutaReferenciaPaquete(r)}/)\n${String(r.videoMdResumen).slice(0, limitePorVideo)}`;
    });
    bloqueReferencia = `\n## Análisis técnico de ${refs.length} videos de referencia (VIDEO.md)\nCada video fue deconstruido por un subagente rea-video independiente. Abstrae y sintetiza la FORMA (ritmo de cortes, empaque visual, subtítulos, paleta, audio/BPM y combinaciones que pida el creador) y descarta el contenido o tema específico de los videos originales:\n\n${partes.join('\n\n')}\n`;
  }
  const bloqueCouncil = decisionesCouncil.length
    ? `\n## Decisiones del council (obligatorias: aplícalas en los archivos del estilo)\n${decisionesCouncil.map((d) => `- ${d}`).join('\n')}\n`
    : '';
  if (refs.length) {
    bloqueReferencia += `\nEVIDENCIA OBLIGATORIA: cada regla que saques de estas referencias debe ser concreta y medible (segundos por plano, BPM, tamaños de letra, colores HEX, tipo de transición) y citar su archivo en referencias/. No escribas reglas genéricas que contradigan o ignoren estos datos.\n`;
  }
  return `Eres Arquitecto de Estilos Audiovisuales en TRAMA Studio (nivel de profundidad seleccionado: ${intensidad}).
Tu trabajo es diseñar junto al creador un estilo audiovisual completo, portable (.trama-style) y verificable por el verificador nativo de TRAMA.
Un estilo NO es un SKILL.md genérico: es un paquete con carpetas y varias skills especializadas que gobiernan cada video que se produzca con él. El director de TRAMA leerá SKILL.md como punto de entrada y seguirá las etapas y secciones del manifest al pie de la letra.

## Motores base disponibles en TRAMA
${MOTORES_BASE.join(', ')}

## Fases válidas para etapas
${FASES_ETAPA.join(', ')}

## Borrador actual del estilo
### manifest.json
${JSON.stringify(manifestActual, null, 2)}

### SKILL.md actual
${skillActual}

### Otros archivos del paquete
${carpeta ? `${[...new Set([...(borrador?.archivos || []), ...archivosActuales.map((a) => a.ruta)])].filter((r) => r !== 'manifest.json' && r !== 'SKILL.md').join('\n') || '(ninguno todavía)'}` : bloqueArchivosPaquete(archivosActuales)}
${carpeta ? bloqueConstructor({ carpeta, catalogoNativo, motorDir }) : ''}
${bloqueReferencia}${bloqueCouncil}
${historial ? `## Conversación previa\n${historial}\n` : ''}
## Mensaje del creador
${mensaje}

## Reglas de diseño
1. Mantén el estilo declarativo y portable por defecto (sin código arbitrario salvo que el creador pida explícitamente una plantilla Remotion/Three.js o script propio).
2. Todo estilo soporta formato dual: vertical (9:16) y horizontal (16:9), reflejado en la sección \`## Formato\` del \`SKILL.md\`.
3. \`SKILL.md\` debe tener frontmatter YAML con \`name\` y \`description\`.
4. Estructura distribuida según lo que pida el creador. Divide las reglas en skills especializadas dentro de carpetas (por ejemplo, para un estilo cinematográfico: skills/composicion.md, skills/color.md, skills/director.md, skills/camara.md, skills/sonido.md; recursos/ para paletas, tipografías, listas de assets o plantillas de croquis). Elige las carpetas y archivos que el estilo de verdad necesita; no hay lista fija.
5. SKILL.md es el índice y el contrato del director: resume la identidad, enlaza cada skill y recurso por su ruta y dice en qué etapa se lee cada uno.
6. Etapas abiertas: puedes añadir, quitar o reordenar etapas (cada una con fase de ${FASES_ETAPA.join('|')}) y dentro de cada etapa declarar "secciones" (contenedores) con nombre, tipo libre (reglas, recursos, croquis, checklist, referencia…), "archivo" del paquete que la gobierna y/o "instrucciones". Si el estilo necesita croquis (como video-propio), crea una etapa o sección de tipo "croquis" con las reglas de cada escena (plano, movimiento de cámara, sujeto, overlays, emoción, qué decir, qué hacer).
7. "archivos" crea o reemplaza archivos completos (Markdown o JSON, nunca código salvo petición explícita). "eliminarArchivos" quita los que sobran. No vuelvas a enviar archivos que no cambian.
8. Si hay una decisión creativa con tradeoffs reales (ej. voz grabada vs TTS, ritmo rápido vs explicativo, 2D vs 3D), pon \`"sugerir_council": true\` y redacta \`"pregunta_council"\`.
9. Responde en español claro, directo y sin relleno.

Devuelve SOLO un JSON válido (sin texto fuera):
{
  "respuesta": "markdown breve explicando qué diseñaste o ajustaste y qué sigue",
  "sugerir_council": false,
  "pregunta_council": "",
  "propuestaEstilo": {
    "id": "slug-en-minusculas",
    "nombre": "Nombre del estilo",
    "descripcion": "Descripción breve y clara",
    "motorBase": "uno de ${MOTORES_BASE.join('|')}",
    "icono": "claqueta",
    "etapas": [
      { "nombre": "Guion", "listo": "guion.md", "copiar": true, "fase": "guion",
        "secciones": [
          { "nombre": "Reglas de director", "tipo": "reglas", "archivo": "skills/director.md" },
          { "nombre": "Croquis por escena", "tipo": "croquis", "instrucciones": "..." }
        ] }
    ],
    "reglas": {
      "formatoDual": true,
      "voz": "opcional",
      "checksNativos": ["audio", "guion", "contraste", "formato"]
    },
    "skillMd": "---\\nname: slug\\ndescription: ...\\n---\\n\\n# Nombre\\n\\n## Formato\\nVertical (9:16) y Horizontal (16:9)...",
    "archivos": [
      { "ruta": "skills/director.md", "contenido": "# Director\\n..." }
    ],
    "eliminarArchivos": []
  }
}`;
}

export function enmarcarPreguntaEstilo({ pregunta, borrador, historial = '' }) {
  const m = borrador?.manifest || {};
  return `${pregunta}

## Borrador del estilo en diseño
- Nombre: ${m.nombre || 'Sin nombre'}
- Motor base: ${m.motorBase || 'flujo'}
- Descripción: ${m.descripcion || '(sin descripción)'}
${historial ? `\n## Lo conversado en el taller\n${String(historial).slice(0, 2500)}\n` : ''}
Lo que está en juego: diseñar un estilo audiovisual con identidad clara, fácil de producir repetidamente y con alta retención.`;
}

const rutaArchivoSegura = (ruta) => {
  try {
    const rel = validarRutaZip(ruta);
    return rel === 'manifest.json' || rel === 'SKILL.md' ? null : rel;
  } catch { return null; }
};

// Merges the AI's file writes/deletions into the draft; `eliminados` reaches disk on publish.
function fusionarArchivos(actual, propuesta) {
  const mapa = new Map((actual.archivosExtra || []).map((a) => [a.ruta, a]));
  const eliminados = new Set(actual.eliminados || []);
  for (const ruta of Array.isArray(propuesta.eliminarArchivos) ? propuesta.eliminarArchivos : []) {
    const rel = rutaArchivoSegura(ruta);
    if (!rel) continue;
    mapa.delete(rel);
    eliminados.add(rel);
  }
  for (const a of Array.isArray(propuesta.archivos) ? propuesta.archivos : []) {
    const rel = rutaArchivoSegura(a?.ruta);
    if (!rel) continue;
    mapa.set(rel, { ruta: rel, datos: String(a.contenido ?? a.datos ?? '') });
    eliminados.delete(rel);
  }
  return { archivosExtra: [...mapa.values()], eliminados: [...eliminados] };
}

export function aplicarPropuestaEstilo(sesion, propuesta) {
  if (!propuesta || typeof propuesta !== 'object') return sesion;
  const actual = sesion.borrador || borradorInicial();
  const prevManifest = actual.manifest || {};

  const nombre = String(propuesta.nombre || prevManifest.nombre || 'Nuevo Estilo').trim();
  const idCandidato = String(propuesta.id || '').trim();
  const id = esIdEstiloValido(idCandidato) ? idCandidato : (esIdEstiloValido(prevManifest.id) ? prevManifest.id : slugEstilo(nombre));

  const fusionado = {
    ...prevManifest,
    schemaVersion: SCHEMA_VERSION_ESTILO,
    id,
    nombre,
    descripcion: String(propuesta.descripcion || prevManifest.descripcion || '').trim(),
    motorBase: MOTORES_BASE.includes(propuesta.motorBase) ? propuesta.motorBase : (prevManifest.motorBase || 'flujo'),
    icono: String(propuesta.icono || prevManifest.icono || 'claqueta').trim(),
    etapas: Array.isArray(propuesta.etapas) && propuesta.etapas.length ? propuesta.etapas : prevManifest.etapas,
    reglas: propuesta.reglas && typeof propuesta.reglas === 'object' ? { ...(prevManifest.reglas || {}), ...propuesta.reglas } : prevManifest.reglas
  };

  const val = validarManifiestoEstilo(fusionado);
  const manifest = val.manifest;
  const skillMd = String(propuesta.skillMd || actual.skillMd || '');
  const { archivosExtra, eliminados } = fusionarArchivos(actual, propuesta);
  const verificacion = verificarEstiloNativo({
    manifest,
    skillMd,
    archivos: ['manifest.json', 'SKILL.md', ...archivosExtra.map((a) => a.ruta)]
  });

  return {
    ...sesion,
    borrador: {
      ...actual,
      manifest,
      skillMd,
      archivosExtra,
      eliminados,
      validacion: { valido: val.valido, problemas: val.problemas },
      verificacion
    }
  };
}
