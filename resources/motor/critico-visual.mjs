// Visual critic: judges a RENDERED video the way an editor would, instead of trusting the plan that produced it.
// It builds what a reviewer looks at (a contact sheet and the audio waveform), measures what can be measured
// (cuts, loudness, silences) and asks a vision-capable model to grade it against a universal cinematographic
// rubric plus the style's own rubric. Style-agnostic: the Laboratorio uses it to prove a style before publishing.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ffmpegBin, ffprobeBin } from './medicion.mjs';

export const UMBRAL_APROBACION = 7;
const SEVERIDADES = ['grave', 'media', 'leve'];
const CELDAS_HOJA = 16;

/** What any watchable video must get right, whatever the style. Each id is quoted back in the failures. */
export const RUBRICA_BASE = [
  { id: 'narrativa', criterio: 'Densidad narrativa', pregunta: '¿El video cuenta de verdad lo que se pidió, con contenido suficiente, o es relleno y frases sueltas?' },
  { id: 'planos', criterio: 'Variedad y elección de planos', pregunta: '¿Cambian escala, ángulo o encuadre entre planos con intención, o todos los planos son el mismo encuadre con otro fondo?' },
  { id: 'corte', criterio: 'Motivación del corte', pregunta: '¿Cada corte cae en un final de frase, una acción o un acento musical, o se corta por reloj, a mitad de gesto o de palabra?' },
  { id: 'toma', criterio: 'Selección de la toma', pregunta: '¿Lo que se ve en cada momento (gesto, expresión, acción) corresponde a lo que se dice o se siente ahí?' },
  { id: 'composicion', criterio: 'Composición del cuadro', pregunta: '¿Aire sobre la cabeza, espacio de mirada, sujeto legible; nada importante cortado por el borde ni tapado?' },
  { id: 'integracion', criterio: 'Integración sujeto–fondo', pregunta: '¿Perspectiva, altura de cámara, dirección de luz, escala y sombras del sujeto coinciden con el fondo? ¿Hay elementos que tapan la cara o flotan sin sentido?' },
  { id: 'texto', criterio: 'Texto en pantalla', pregunta: '¿El texto se lee (contraste, tamaño, tiempo) y no choca con el sujeto?' },
  { id: 'sonido', criterio: 'Sonido y música', pregunta: '¿La voz se entiende, la música acompaña el tono y la estructura (sube, baja, cierra con el video), y los silencios son intencionales?' },
  { id: 'estilo', criterio: 'Fidelidad al estilo', pregunta: '¿Se reconoce el estilo descrito y sus referencias, o es un video genérico?' }
];

const num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);

/** Turns whatever the model answered into a verdict. Approval is decided here, never trusted from the model. */
export function normalizarVeredicto(crudo) {
  const puntaje = num(crudo?.puntaje);
  if (!crudo || typeof crudo !== 'object' || !Number.isFinite(puntaje)) {
    return { valido: false, aprobado: false, puntaje: 0, fallos: [], resumen: 'El crítico no devolvió un veredicto válido.' };
  }
  const fallos = (Array.isArray(crudo.fallos) ? crudo.fallos : [])
    .filter((f) => f && typeof f === 'object')
    .map((f) => {
      const sev = String(f.severidad || '').toLowerCase().trim();
      const t = num(f.t);
      return {
        ...(Number.isFinite(t) ? { t } : {}),
        criterio: String(f.criterio || 'general'),
        severidad: SEVERIDADES.includes(sev) ? sev : 'media',
        problema: String(f.problema || ''),
        ...(f.arreglo ? { arreglo: String(f.arreglo) } : {})
      };
    });
  const p = Math.max(0, Math.min(10, puntaje));
  return {
    valido: true,
    aprobado: p >= UMBRAL_APROBACION && !fallos.some((f) => f.severidad === 'grave'),
    puntaje: p,
    fallos,
    resumen: String(crudo.resumen || '')
  };
}

const fmt = (n) => (Number.isFinite(n) ? `${Math.round(n * 10) / 10} s` : '?');

export function promptCritico({ intencion = '', estilo = {}, rubricaEstilo = [], medidas = {}, notas = '' } = {}) {
  const rubrica = [
    ...RUBRICA_BASE.map((r) => `- [${r.id}] ${r.criterio}: ${r.pregunta}`),
    ...rubricaEstilo.map((r, i) => `- [estilo-${i + 1}] ${typeof r === 'string' ? r : r?.pregunta || r?.criterio || ''}`)
  ].join('\n');
  const celdas = (medidas.tiemposHoja || []).map((t, i) => `celda ${i + 1} = ${Math.round(t * 10) / 10} s`).join(', ');
  const silencios = (medidas.silencios || []).map((s) => `${fmt(s.desde)}–${fmt(s.hasta)}`).join(', ') || 'ninguno';
  return `Eres un editor y director de fotografía exigente. Juzgas un video YA RENDERIZADO, no un plan: lo que no se ve en las imágenes no existe.

LO QUE SE PIDIÓ: ${intencion || '(sin intención declarada)'}
ESTILO: «${estilo.nombre || 'sin nombre'}» — ${estilo.descripcion || ''}

IMÁGENES ADJUNTAS:
1. Hoja de contacto: ${CELDAS_HOJA} cuadros repartidos en el video, de izquierda a derecha y de arriba abajo (${celdas || 'tiempos no medidos'}).
2. Forma de onda del audio completo (izquierda = inicio).

MEDIDAS (ffmpeg):
- duración ${fmt(medidas.duracion)}; ${medidas.ancho || '?'}x${medidas.alto || '?'}
- cortes detectados en: ${(medidas.cortes || []).map(fmt).join(', ') || 'ninguno'}
- sonoridad integrada ${Number.isFinite(medidas.lufs) ? `${medidas.lufs} LUFS` : 'sin medir'}; audio: ${medidas.tieneAudio === false ? 'NO HAY' : 'sí'}
- silencios (< -45 dB, ≥ 0,6 s): ${silencios}
${notas ? `\nNOTAS DE PRODUCCIÓN (lo que el autor dice que hizo; compruébalo contra las imágenes, no te lo creas):\n${String(notas).slice(0, 4000)}\n` : ''}
RÚBRICA (cita el id entre corchetes en cada fallo):
${rubrica}

Severidad: "grave" = un espectador lo nota y el video no se puede entregar así; "media" = baja la calidad claramente; "leve" = pulido.
Puntaje 0–10 como lo daría un director exigente (7 = entregable sin vergüenza).
Para cada fallo da el arreglo como REGLA que evite el problema en cualquier video del estilo, no solo en este.

Devuelve SOLO este JSON:
{"puntaje": 0, "fallos": [{"t": 0, "criterio": "id", "severidad": "grave|media|leve", "problema": "qué se ve mal", "arreglo": "regla que lo evita"}], "resumen": "una o dos frases"}`;
}

const correr = (bin, args) => spawnSync(bin, args, { encoding: 'utf8', maxBuffer: 64e6 });

export function medirVideo(video) {
  const info = JSON.parse(correr(ffprobeBin(), ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', video]).stdout || '{}');
  const v = (info.streams || []).find((s) => s.codec_type === 'video') || {};
  const tieneAudio = (info.streams || []).some((s) => s.codec_type === 'audio');
  const duracion = Number(info.format?.duration) || 0;
  const escenas = correr(ffmpegBin(), ['-hide_banner', '-i', video, '-an', '-filter:v', "select='gt(scene,0.3)',showinfo", '-f', 'null', '-']).stderr || '';
  const cortes = [...escenas.matchAll(/pts_time:([\d.]+)/g)].map((m) => Number(m[1]));
  let lufs = NaN;
  let silencios = [];
  if (tieneAudio) {
    const eb = correr(ffmpegBin(), ['-hide_banner', '-nostats', '-i', video, '-vn', '-af', 'ebur128', '-f', 'null', '-']).stderr || '';
    lufs = Number((eb.match(/I:\s+(-?[\d.]+) LUFS/g) || []).at(-1)?.match(/-?[\d.]+/)?.[0]);
    const sd = correr(ffmpegBin(), ['-hide_banner', '-nostats', '-i', video, '-vn', '-af', 'silencedetect=n=-45dB:d=0.6', '-f', 'null', '-']).stderr || '';
    const inicios = [...sd.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Number(m[1]));
    const finales = [...sd.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
    silencios = inicios.map((desde, i) => ({ desde: Math.max(0, desde), hasta: finales[i] ?? duracion }));
  }
  return { duracion, ancho: v.width || 0, alto: v.height || 0, tieneAudio, cortes, lufs, silencios };
}

/** Contact sheet (16 evenly spaced frames) + waveform. Returns their paths and the time of each cell. */
export function generarHojas(video, salidaDir, duracion) {
  mkdirSync(salidaDir, { recursive: true });
  const hoja = join(salidaDir, 'hoja.png');
  const onda = join(salidaDir, 'onda.png');
  const paso = duracion / CELDAS_HOJA;
  const tiemposHoja = Array.from({ length: CELDAS_HOJA }, (_, i) => paso * (i + 0.5));
  const r = correr(ffmpegBin(), ['-v', 'error', '-y', '-i', video, '-vf',
    `fps=${CELDAS_HOJA}/${Math.max(duracion, 0.1)},scale=480:-2,tile=4x4:padding=4:color=black`, '-frames:v', '1', '-update', '1', hoja]);
  if (r.status !== 0) throw new Error(`No se pudo hacer la hoja de contacto: ${String(r.stderr).slice(0, 300)}`);
  const w = correr(ffmpegBin(), ['-v', 'error', '-y', '-i', video, '-filter_complex', 'showwavespic=s=1600x240:split_channels=0', '-frames:v', '1', onda]);
  return { hoja, onda: w.status === 0 && existsSync(onda) ? onda : null, tiemposHoja };
}

export function extraerJsonCritico(texto) {
  const s = String(texto || '');
  const bloque = s.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1] ?? s;
  const i = bloque.indexOf('{');
  const j = bloque.lastIndexOf('}');
  if (i < 0 || j <= i) return null;
  try { return JSON.parse(bloque.slice(i, j + 1)); } catch { return null; }
}

/**
 * Judges `video`. `preguntar(texto, imagenes)` is the model call (must accept image paths) and returns its text.
 * Writes hoja.png, onda.png and veredicto.json to `salidaDir` when given.
 */
export async function criticarVideo({ video, salidaDir = null, intencion, estilo, rubricaEstilo, notas, preguntar, extraerJson = extraerJsonCritico }) {
  if (!video || !existsSync(video)) {
    return { valido: false, aprobado: false, puntaje: 0, fallos: [], resumen: `El video de prueba no existe (${video || 'sin ruta'}).` };
  }
  const medidas = medirVideo(video);
  const dir = salidaDir || join(video, '..', 'critica');
  const { hoja, onda, tiemposHoja } = generarHojas(video, dir, medidas.duracion);
  const texto = promptCritico({ intencion, estilo, rubricaEstilo, medidas: { ...medidas, tiemposHoja }, notas });
  const crudo = await preguntar(texto, [hoja, onda].filter(Boolean));
  const veredicto = { ...normalizarVeredicto(extraerJson(crudo)), medidas, hoja, onda, video };
  const destino = join(dir, 'veredicto.json');
  writeFileSync(`${destino}.tmp`, JSON.stringify(veredicto, null, 2));
  renameSync(`${destino}.tmp`, destino);
  return veredicto;
}
