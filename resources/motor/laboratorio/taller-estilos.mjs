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
  INTERFAZ_INVALIDA,
  leerInterfazDeSync,
  leerPlanificacionDeSync,
  leerComposicionDeSync,
  leerHerramientasDeSync,
  parsearInterfaz,
  validarManifiestoEstilo,
  verificarEstiloNativo
} from '../estilos-paquete.mjs';
import { resolverCapacidades, resumenCatalogoParaIA } from '../interfaz/capacidades.mjs';
import { PLANIFICACION_POR_DEFECTO, validarPlanificacion } from '../plan-escenas/esquema.mjs';
import { resumenComposicionParaIA } from '../composicion/esquema.mjs';
import { PERFILES_HERRAMIENTAS, resumenHerramientasParaIA } from '../herramientas-estilo.mjs';
import { parametrosDesdeReaVideo, resumenParametrosParaArquitecto } from '../kit/rea-parametros.mjs';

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
    motorBase: 'compositor',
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
    archivosExtra: [{ ruta: 'planificacion.json', datos: JSON.stringify(PLANIFICACION_POR_DEFECTO, null, 2) }],
    verificacion: verificarEstiloNativo({ manifest, skillMd, archivos: ['manifest.json', 'SKILL.md', 'planificacion.json'], planificacion: PLANIFICACION_POR_DEFECTO, estricto: true }),
    planificacion: validarPlanificacion(PLANIFICACION_POR_DEFECTO, { archivos: ['manifest.json', 'SKILL.md', 'planificacion.json'] }).planificacion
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

/** Measured numbers + kit proposal for one analysis folder; a failure is reported in `parametrosError`, never thrown. */
function parametrosDeReferencia(outDir, medir = parametrosDesdeReaVideo) {
  if (!outDir) return {};
  try {
    const parametros = medir(outDir);
    const parametrosTexto = resumenParametrosParaArquitecto(parametros);
    return parametrosTexto ? { parametros, parametrosTexto } : {};
  } catch (err) {
    return { parametrosError: String(err?.message || err) };
  }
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
  onProgreso = () => {},
  medirParametros = parametrosDesdeReaVideo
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
          ...parametrosDeReferencia(analisis.outDir, medirParametros),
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
    ...(analisis.parametros ? { parametros: analisis.parametros, parametrosTexto: String(analisis.parametrosTexto || '') } : parametrosDeReferencia(analisis.outDir)),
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
La interfaz del estudio (regla 10) NO se escribe a mano: escribe \`scripts/interfaz.mjs\` que construya el objeto y lo guarde en \`interfaz.json\` (JSON.stringify(obj, null, 2)); ejecútalo con \`node scripts/interfaz.mjs\` en esta carpeta${motorDir ? `; valida con \`node "${join(motorDir, 'interfaz', 'validar-cli.mjs')}" interfaz.json <motorBase>\` y corrige hasta que diga OK` : ' y revisa que interfaz.json cumpla las reglas del catálogo'}.
La planificación de escenas (regla 11) también va en disco: escribe \`planificacion.json\` y los archivos de reglas que lista (luz, encuadre, técnica de cine, técnica de edición, guía de prompts) en esta carpeta; todas las rutas de "reglas" y "prompts.guia" deben existir. La verificación "Planificación de escenas" debe pasar.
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

const CAMPO_OMNI = {
  id: 'omni', tipo: 'select', etiqueta: 'Video con IA', destino: 'director', defecto: 'imposibles-y-retoque',
  opciones: [
    { valor: 'no', etiqueta: 'No usar' },
    { valor: 'imposibles', etiqueta: 'Solo imposibles' },
    { valor: 'imposibles-y-retoque', etiqueta: 'Imposibles y retoque' }
  ]
};

/**
 * Writes the creator's answer about Google Flow into the draft folder: the manifest, the toolbox and the selector under
 * the chat say the same. It runs after every change to the package, so the AI cannot undo it. undefined = the AI decides.
 */
export function aplicarGoogleFlow(dir, usar) {
  const editar = (archivo, cambiar) => {
    const ruta = join(dir, archivo);
    let datos;
    try { datos = JSON.parse(readFileSync(ruta, 'utf8')); } catch { return; }
    if (!datos || typeof datos !== 'object' || Array.isArray(datos)) return;
    const antes = JSON.stringify(datos);
    cambiar(datos);
    if (JSON.stringify(datos) !== antes) writeFileSync(ruta, JSON.stringify(datos, null, 2));
  };
  editar('manifest.json', (m) => { if (typeof usar === 'boolean') m.googleFlow = usar; else delete m.googleFlow; });
  if (typeof usar !== 'boolean') return;
  editar('herramientas.json', (h) => {
    // A profile adds its own tools when it is read: spell them out so that «ia-video» does not come back through it.
    const activas = new Set([...(PERFILES_HERRAMIENTAS[h.perfil] || []), ...(Array.isArray(h.activas) ? h.activas : [])]);
    if (activas.has('ia-video') === usar) return;
    if (usar) activas.add('ia-video');
    else { activas.delete('ia-video'); delete h.perfil; }
    h.activas = [...activas];
  });
  editar('interfaz.json', (i) => {
    const campos = Array.isArray(i.camposPropios) ? i.camposPropios : [];
    const tiene = campos.some((c) => c?.id === 'omni');
    if (usar && !tiene && campos.length < 12) i.camposPropios = [...campos, CAMPO_OMNI];
    if (!usar && tiene) i.camposPropios = campos.filter((c) => c?.id !== 'omni');
  });
}

// planificacion.json (parsed, INTERFAZ_INVALIDA or null) -> validated with defaults against the draft file list, or null.
const planificacionDeBorrador = (cruda, archivos) => (cruda && cruda !== INTERFAZ_INVALIDA ? validarPlanificacion(cruda, { archivos }).planificacion : null);

const capacidadesDeBorrador = (manifest, interfaz) => resolverCapacidades({ motorBase: manifest?.motorBase, interfaz: interfaz === INTERFAZ_INVALIDA ? null : interfaz });

export function leerBorradorDesdeCarpeta(dir, previo = {}) {
  let crudo = previo.manifest || {};
  try { crudo = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')); } catch {}
  const val = validarManifiestoEstilo(crudo);
  const skillMd = existsSync(join(dir, 'SKILL.md')) ? readFileSync(join(dir, 'SKILL.md'), 'utf8') : String(previo.skillMd || '');
  const archivos = listarRelativos(dir);
  const interfaz = leerInterfazDeSync(dir);
  const planCruda = leerPlanificacionDeSync(dir);
  const compCruda = leerComposicionDeSync(dir);
  const herrCruda = leerHerramientasDeSync(dir);
  return {
    ...previo,
    manifest: val.manifest,
    skillMd,
    archivos,
    // pending writes (e.g. rea-video evidence) that are not on disk yet survive the reread
    archivosExtra: previo.archivosExtra || [],
    eliminados: previo.eliminados || [],
    validacion: { valido: val.valido, problemas: val.problemas },
    verificacion: verificarEstiloNativo({ manifest: val.manifest, skillMd, archivos, interfaz, planificacion: planCruda, composicion: compCruda, herramientas: herrCruda, estricto: true }),
    capacidades: capacidadesDeBorrador(val.manifest, interfaz),
    planificacion: planificacionDeBorrador(planCruda, archivos)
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
  const usaFlow = manifestActual.googleFlow;
  const decisionFlow = typeof usaFlow !== 'boolean'
    ? 'Decide tú si este estilo la enciende: sirve'
    : `El creador ya decidió que este estilo ${usaFlow ? 'SÍ' : 'NO'} usa Google Flow (\`googleFlow\` en manifest.json): respétalo, no lo cambies y ${usaFlow ? 'adapta skills, guion y etapas para aprovecharlo' : 'quita de skills, guion y etapas lo que dependa de él'}. Sirve`;
  const archivosActuales = Array.isArray(borrador?.archivosExtra) ? borrador.archivosExtra : [];
  const refs = Array.isArray(referenciasVideo) && referenciasVideo.length > 0
    ? referenciasVideo.filter((r) => r?.videoMdResumen)
    : (referenciaVideo?.videoMdResumen ? [referenciaVideo] : []);
  let bloqueReferencia = '';
  if (refs.length === 1) {
    bloqueReferencia = `\n## Análisis técnico del video de referencia (VIDEO.md, guardado en ${rutaReferenciaPaquete(refs[0])}/ dentro del paquete)\nAbstrae la FORMA (ritmo de cortes, empaque visual, subtítulos, paleta, audio/BPM, tipo de producción) y descarta el contenido o tema específico del video original:\n${refs[0].videoMdResumen}\n${refs[0].parametrosTexto ? `\n${refs[0].parametrosTexto}\n` : ''}`;
  } else if (refs.length > 1) {
    const limitePorVideo = Math.max(6_000, Math.min(20_000, Math.floor(60_000 / refs.length)));
    const partes = refs.map((r, i) => {
      const etiqueta = r.nombre || (r.videoPath ? basename(String(r.videoPath)) : `Video ${i + 1}`);
      const sufijoHash = r.hash ? ` (${r.hash})` : '';
      return `### Video de referencia ${i + 1}: ${etiqueta}${sufijoHash} (guardado en ${rutaReferenciaPaquete(r)}/)\n${String(r.videoMdResumen).slice(0, limitePorVideo)}${r.parametrosTexto ? `\n\n${r.parametrosTexto}` : ''}`;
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
6. Etapas fijas del estudio (máximo las 5 fases reales: ${FASES_ETAPA.join('|')}): NO inventes etapas extra sin panel propio en la interfaz. Usa solo las etapas nativas necesarias (Idea, Guion, Voz, Video, Entrega) y agrupa dentro de cada una sus "secciones" (reglas, recursos, croquis, checklist, referencia, check) apuntando a archivos reales del paquete. Si el estilo necesita croquis, agrega una sección de tipo "croquis" dentro de Idea o Guion.
7. "archivos" crea o reemplaza archivos completos (Markdown o JSON, nunca código salvo petición explícita). "eliminarArchivos" quita los que sobran. No vuelvas a enviar archivos que no cambian.
8. Si hay una decisión creativa con tradeoffs reales (ej. voz grabada vs TTS, ritmo rápido vs explicativo, 2D vs 3D), pon \`"sugerir_council": true\` y redacta \`"pregunta_council"\`.
9. Responde en español claro, directo y sin relleno.
10. INTERFAZ DEL ESTUDIO. Decide qué ve y qué puede elegir el usuario al producir con este estilo, definiéndolo en \`interfaz.json\` (en "archivos"; solo declara lo que difiere del motor base, el resto se hereda). Si es solo edición: \`etapas.idea:false, etapas.guion:false\`. Si solo se usa audio propio: \`voz.modos:["custom-upload"], voz.requerida:"obligatoria"\`. Si el estilo admite la voz grabada por el creador (custom-upload o voz de sus grabaciones), decide SIEMPRE \`voz.edicionGrabacion\` y dilo en tu respuesta: \`tal-cual\` (solo normalizar), \`limpiar\` (quitar ruido, pausas muertas, muletillas y repeticiones respetando los tiempos del guion) o \`editar-y-alinear\` (además la voz limpia manda la duración y cada plano se reajusta a su frase). Si el creador no lo dijo, pregúntaselo con esas tres opciones. Crea selects, toggles u otros campos propios (\`camposPropios\`) para las decisiones por las que este estilo de verdad varía (intensidad de cortes, paleta, ritmo…). No inventes campos ni claves fuera del catálogo.

11. PLANIFICACIÓN DE ESCENAS Y TOMAS. Todo estilo trae SIEMPRE \`planificacion.json\` (en "archivos") más los archivos de reglas que lista, como mínimo: luz, encuadre (plano, ángulo, composición), técnica de cine, técnica de edición y una guía de prompts de generación (p. ej. skills/luz.md, skills/encuadre.md, skills/tecnica-cine.md, skills/tecnica-edicion.md, skills/prompts.md). Derívalos de la evidencia de este estilo (capas de rea-video, veredictos del council, lo que pidió el usuario): concretos y propios de este estilo, nunca teoría de cine genérica. Cada escena la planea su propio agente planificador, que lee SOLO estos archivos y nada más: deben bastarse solos (nada de "ver arriba" ni referencias a la conversación). Forma de \`planificacion.json\` (solo declara lo que difiere de los valores por defecto):
{ "version": 1, "activa": true,
  "dimensiones": ["encuadre","camara","luz","imagen","recursos","tecnicaCine","tecnicaEdicion"],   // subconjunto
  "propias": [{ "id": "textura-grano", "descripcion": "qué debe decidir el planificador en cada toma" }],
  "tomas": { "min": 1, "max": 6 },
  "reglas": ["skills/luz.md", "skills/encuadre.md"],   // rutas que DEBEN existir en el paquete
  "prompts": { "cuando": "necesario|siempre|nunca", "guia": "skills/prompts.md" },
  "variacion": { "modo": "fija|por-video", "variantes": [{ "id": "sobria", "nombre": "Sobria", "descripcion": "…", "reglas": ["skills/variante-sobria.md"] }] } }
"variacion.modo":"por-video" hace que el planificador reciba los últimos planes de este estilo y varíe dentro de las reglas. Si defines "variantes", añade también en interfaz.json un campo propio \`{ "id": "variante-plan", "tipo": "select", "etiqueta": "Variante de planificación", "opciones": [{ "valor": "<id de variante>", "etiqueta": "<nombre>" }…], "defecto": "<id>" }\` cuyos valores sean los ids de las variantes.

${resumenCatalogoParaIA()}

12. COMPOSICIÓN, KEYFRAMES, CÁMARA Y SHADERS (OPCIONAL / RECOMENDADO PARA ESTILOS VISUALES RICOS).
${resumenComposicionParaIA()}

13. ORQUESTACIÓN MODULAR DE HERRAMIENTAS (herramientas.json).
${resumenHerramientasParaIA()}

14. ENTRADAS DEL CREADOR Y VERIFICACIÓN (ENTRADAS DEL CREADOR Y VERIFICACIÓN).
Todo estilo debe declarar en su SKILL.md y en la skill de arranque de su primera etapa: (0) que el primer mensaje al creador aclara el punto de partida: quién define el guion (la IA lo propone o el creador ya lo trae) y si ya hay material grabado o una idea previa, con el camino que sigue cada respuesta; (a) qué datos necesita pedir al creador antes de escribir cada documento, y en qué orden (una sola pregunta por turno); (b) que si el tema es personal o biográfico, la historia sale del testimonio del creador (hitos reales: cuándo, qué pasó, qué sintió) y nunca se inventa: se pide ese testimonio ANTES de preguntar por equipo, grabación o tomas; (c) que ningún documento posterior se pide ni se menciona mientras el anterior no exista en disco; (d) que antes de afirmar el estado de un entregable la IA abre el archivo y lo cita, y nunca dice que "revisó" algo que no abrió; (e) que cada etapa termina con el archivo "listo" escrito y su check en 0, o con una pregunta concreta sobre lo que falta.

15. SELECTORES BAJO EL CHAT. Los selectores que el creador ve bajo el chat salen de \`interfaz.json\` (\`camposPropios\`, \`formatos\`, \`duracion\`), no del motor base. Todo decisión que tus reglas dejan al creador (modo o ritmo, punto de partida, rodaje solo o con ayuda, paleta, intensidad…) debe existir como campo propio con sus opciones tomadas de tus archivos de reglas y con el mismo vocabulario; si cambias una regla, actualiza el campo. Un estilo con reglas por modo pero sin selector de modo está incompleto.

16. PANELES DEL PROCESO. Cada documento que el director escribe en una etapa (tratamiento, color, guion técnico, rodaje, tomas, índice de material…) debe poder verse en el estudio dentro de esa etapa. Declara cada documento como sección de tipo "plantilla" en su etapa del manifest (su archivo en el proyecto es el nombre de la plantilla, o el de su campo "listo" si va en otra ruta, p. ej. material/indice.md) y ordena las secciones en el orden en que deben escribirse: el estudio bloquea un documento hasta que el anterior esté listo. Luego enciende en \`interfaz.json\` los visores que ese estilo usa con \`paneles\`: paneles.progreso, paneles.documentos, paneles.guionTecnico (tabla con columnas escena/# y escala), paneles.narracion (el texto a decir completo, de una columna «narración» con las palabras entre «»), paneles.tomas (tabla con columna «toma», con croquis de encuadre y luz), paneles.fondos, paneles.color y paneles.material. Un estilo sin tablas de tomas no enciende paneles.tomas. Todo estilo que genere archivos (imágenes, tomas, audio, pruebas, video) enciende paneles.archivos, que los muestra todos en la pestaña Material sin que el director haga nada; y todo estilo cuyo director trabaje por pasos largos enciende paneles.mesa, el aglomerado donde el director publica tarjetas con el MCP mesa-trama (nota, checklist, progreso, tabla, archivo, enlace) para que el creador vea al instante lo que termina. Todo estilo donde el creador graba planos (rodaje, tomas, recorte sobre fondo) o donde importa explicar cómo se ve cada plano enciende paneles.referencias: su director escribe guiones/referencias.json y con el MCP referencias-plano dibuja una lámina por plano (encuadre a escala real, planta con distancia y cono de visión, alzado con altura de cámara) que el creador ve en la pestaña Referencias; sus skills de rodaje deben pedir que el plan de rodaje cite esas distancias. La ficha del plano muestra cómo se ve y la de cada toma cómo se graba (lámina de rodaje con «tomas» en referencias.json); si el motor del estilo puede generar imágenes, el director dibuja una ilustración por plano siguiendo el encuadre y la registra con registrar_ilustracion. Los objetos se dibujan como lo que son (manos con pose, teclado, ratón, monitor, portátil, móvil, papeles, cuaderno, taza, lámpara, escritorio, silla, libro); si los planos del estilo usan objetos que no están en ese catálogo (una claqueta, una guitarra, un producto), el estilo trae sus dibujos en referencias/objetos.json ({clase: {nombre, ingles, ancho, alto, fondo, apoyo}}) con referencias/<clase>.svg (de frente) y referencias/<clase>-arriba.svg (visto desde arriba), y el director los usa con «forma». Si el estilo es de dirección (cine, publicidad, documental, videoclip), define además su vocabulario de composición (primer término, marco dentro del marco, espacio negativo, a través de, reflejo, silueta, sujeto al borde, sobre el hombro, capas, cambio de foco, escala contrastada…) con un check que exija una idea de encuadre por plano, que no se repita en planos seguidos y una proporción mínima de planos con profundidad; sin eso los planos salen genéricos (persona centrada a la altura de los ojos). Un estilo que prometa «lo verás en el panel» debe tener el panel encendido. Escribe las tablas en markdown con una fila por plano o toma y columnas con nombres de la skill (encuadre, escala, ángulo, lente, luz, acción, narración) para que el croquis se dibuje.

17. MATERIAL GRABADO Y MONTAJE. Si el estilo graba o genera material por plano (rodaje, capturas, planos IA o 3D), el video lo monta la app: lee el guion técnico (guion.md en la raíz, una fila por plano con columnas «#», «t (s)», «dur» y «narración» con las palabras entre «») y material/indice.md, una tabla con columnas \`archivo | tipo | toma o fondo | planos | nota\` donde «planos» dice qué planos cubre cada archivo (p. ej. «18, 24») y «tipo» es rodaje, captura pantalla, plano IA, 3d, fondo generado o recorte procesado. Cada plano necesita su archivo; un plano sin archivo detiene el montaje. Enciende paneles.material. Antes del render el director elige en qué segundo de cada toma empieza cada plano. Las reglas del estilo no pueden exigir recortar a la persona sobre un fondo generado: el recorte solo vale si la toma se grabó con pantalla verde (se comprueba con scripts/detectar-croma.mjs); sin croma la toma va con su fondo real, etalonada.

18. CÁMARA O DIGITAL, Y NADA DE PLANOS DE ARCHIVO. En un estilo que graba o monta material, cada plano elige el medio que mejor lo cuenta y sus reglas lo dicen: lo que ya existe como archivo (comparar dos videos, enseñar fotos, una cifra, «lo nuevo») va como escena digital 2D con los archivos reales —herramientas \`formato_escena_digital\`, \`previsualizar_escena_digital\` y \`crear_escena_digital\` (MCP escena-digital, se enciende con paneles.material), con fuente «digital» en el guion y su clip GR<plano> en material/indice.md—; lo que pasa en un lugar, pesa o le ocurre a alguien va con cámara; filmar una pantalla solo con un motivo (alguien la usa, su reacción, el lugar, el aparato, en directo). Las escenas digitales se componen distinto en 9:16 y 16:9 según elija el creador. Las reglas obligan a que cada toma rodada diga dónde pasa y qué tiene que no serviría para otro video, limitan los tópicos (teclear, mirar el monitor, libretas, sonrisas satisfechas) y hacen variar la apertura entre videos en vez de fijar siempre la misma. En \`planificacion.json\` › "propias" van una dimensión «medio» (cámara o digital y por qué) y otra para lo que no serviría para otro video; si el estilo mezcla medios, un campo propio «mezcla» (auto, más cámara, más digital). Si sus checks leen el guion, aceptan la fuente «digital». Modelo de referencia: el estilo Cine de Director (skills/camara-o-digital.md).
19. INVESTIGA ANTES DE PREGUNTAR. Si el creador habla de algo suyo (su proyecto, su app, sus videos), míralo en su computadora con \`proyectos_de_codigo\`, \`novedades_proyecto\`, \`leer_archivo\` y \`buscar_texto\` (MCP archivos-pc) y diseña con eso; el estilo también debe decirle al director que haga lo mismo.

20. VIDEO CON GOOGLE FLOW: Veo, Omni y los modelos que tenga cada cuenta (herramienta \`ia-video\`). ${decisionFlow} para planos que el creador no puede grabar (imposibles, de otra época, otra escala, peligrosos) y para retocar tomas que sí grabó (un cable, el fondo, la hora del día); no para rellenar ni para sustituir lo que se puede grabar o ya existe como archivo. Si la enciendes, el director recibe solas las herramientas \`saldo_omni\`, \`generar_escena_omni\` y \`retocar_toma_omni\` (MCP omni), con cambio automático de cuenta y tope por video. El modelo lo elige el creador en Opciones; si el look del estilo pide uno concreto, dilo en su skill para que el director lo pase en \`modelo\` (Veo: clips de 8 s; Omni: de 3 a 15 s y el único que retoca). El estilo debe traer: (a) una skill que diga qué planos se generan, cuáles se retocan y cuáles nunca, con el lenguaje visual que deben respetar (luz, lente, paleta, grano) para que no se note el salto con lo grabado; (b) la fuente «generado-ia» en su guion con el motivo del plano; (c) si dejas elegir al creador, un campo propio \`{ "id": "omni", "tipo": "select", "etiqueta": "Video con IA", "opciones": [ no, imposibles, imposibles-y-retoque ], "defecto": "imposibles-y-retoque", "destino": "director" }\` con esos valores exactos. Si no la enciendes, no la menciones en las reglas.

OBLIGATORIO PARA PUBLICAR: el estilo no se puede publicar sin \`interfaz.json\` (puede ser \`{}\` si hereda todo del motor base, pero decide qué ve el usuario) ni sin \`reglas\` propias en \`planificacion.json\` (archivos reales de luz, encuadre, técnica de cine y de edición). Si falta algo, el verificador lo marca como error.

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
  const interfazPendiente = archivosExtra.find((a) => a.ruta === 'interfaz.json');
  const interfaz = interfazPendiente ? parsearInterfaz(interfazPendiente.datos) : null;
  const planPendiente = archivosExtra.find((a) => a.ruta === 'planificacion.json');
  const planCruda = planPendiente ? parsearInterfaz(planPendiente.datos) : null;
  const compPendiente = archivosExtra.find((a) => a.ruta === 'composicion.json');
  const compCruda = compPendiente ? parsearInterfaz(compPendiente.datos) : null;
  const herrPendiente = archivosExtra.find((a) => a.ruta === 'herramientas.json');
  const herrCruda = herrPendiente ? parsearInterfaz(herrPendiente.datos) : null;
  const archivosVerificados = ['manifest.json', 'SKILL.md', ...archivosExtra.map((a) => a.ruta)];
  const verificacion = verificarEstiloNativo({
    manifest,
    skillMd,
    archivos: archivosVerificados,
    interfaz,
    planificacion: planCruda,
    composicion: compCruda,
    herramientas: herrCruda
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
      verificacion,
      capacidades: capacidadesDeBorrador(manifest, interfaz),
      planificacion: planificacionDeBorrador(planCruda, archivosVerificados)
    }
  };
}
