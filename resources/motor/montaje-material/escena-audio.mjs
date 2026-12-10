// Sound of the scene: the audio recorded inside «escena» shots, brought to the montage's speech bus and subtitles.
// The bus is voice-over pieces + scene audio laid end to end on the montage timeline (plan.mjs `cortes`), and it is
// the single `voz` input of the sound mix, so ducking, music checks and mastering treat both as speech.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolverBinario } from '../plataforma.mjs';
import { ffmpegBin } from '../medicion.mjs';
import { aEstereo } from '../sonido/motor.mjs';
import { desplazarVoz } from './plan.mjs';

const exec = promisify(execFile);
const SR = 48000;
const FUNDIDO = 0.015;
export const SILENCIO_DB = -60;
const r3 = (v) => Math.round(v * 1000) / 1000;

/** Mean level (dB) of an audio file, or -Infinity when it has none. */
export async function nivelMedio(archivo) {
  const { stderr } = await exec(ffmpegBin(), ['-hide_banner', '-nostats', '-nostdin', '-v', 'info', '-i', archivo, '-vn', '-af', 'volumedetect', '-f', 'null', '-'], { maxBuffer: 20 * 1024 * 1024 });
  const m = String(stderr).match(/mean_volume:\s*(-?[\d.]+|-inf)/);
  return m && m[1] !== '-inf' ? Number(m[1]) : -Infinity;
}

async function tieneAudio(fuente) {
  try {
    const { stdout } = await exec(resolverBinario('ffprobe'), ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', fuente]);
    return stdout.trim().length > 0;
  } catch { return false; }
}

/**
 * Cuts the audio of a shot from its source (same `desde` and `dur` as its video) into a stereo 48 kHz WAV.
 * Returns {archivo, media} or {motivo} when the clip has no audio stream or is silent (mean under -60 dB).
 */
export async function extraerAudioEscena({ fuente, desde = 0, dur, salida, signal }) {
  if (!(await tieneAudio(fuente))) return { motivo: 'el clip no tiene audio' };
  await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-ss', Number(desde).toFixed(2), '-i', fuente, '-vn', '-t', Number(dur).toFixed(3), '-ac', '2', '-ar', String(SR), '-c:a', 'pcm_s16le', salida], { signal, maxBuffer: 20 * 1024 * 1024 });
  const media = await nivelMedio(salida);
  if (!(media > SILENCIO_DB)) return { motivo: 'el audio del clip está en silencio' };
  return { archivo: salida, media };
}

const fades = (n, { entra, sale }) => {
  const d = Math.min(FUNDIDO, (n / SR) * 0.45);
  return `${entra ? `,afade=t=in:d=${r3(d)}` : ''}${sale ? `,afade=t=out:st=${r3(Math.max(0, n / SR - d))}:d=${r3(d)}` : ''}`;
};

/**
 * Lays the speech bus: voice-over pieces cut sample-exact at the insertion points, scene audio (matched to the
 * voice-over level) in its slot, 15 ms fades at every join. `escenas` maps a cut's `numero` to {archivo, media};
 * a cut without audio leaves its slot silent. Without `voz` the bus is only the scene audio.
 * Returns {archivo, ganancias}.
 */
export async function componerVozEscena({ voz = null, duracionVoz = 0, cortes, escenas, salida, signal }) {
  const entradas = [];
  const partes = [];
  const piezas = [];
  const nivelVoz = voz ? await nivelMedio(voz) : -Infinity;
  const ganancias = {};
  let vozEntrada = -1;
  if (voz) { vozEntrada = 0; entradas.push('-i', voz); }
  const filtroVoz = voz ? await aEstereo(voz) : '';
  const ordenados = [...cortes];
  const cuenta = (s) => Math.round(s * SR);
  const cortarVoz = (desde, hasta, { entra, sale }) => {
    const a = cuenta(desde);
    const n = cuenta(hasta) - a;
    if (!voz || n < 1) return;
    const i = piezas.length;
    partes.push(`[${vozEntrada}:a]${filtroVoz},atrim=start_sample=${a}:end_sample=${a + n},asetpts=PTS-STARTPTS,apad=whole_len=${n},atrim=end_sample=${n},asetpts=PTS-STARTPTS${fades(n, { entra, sale })}[a${i}]`);
    piezas.push(i);
  };
  let cursor = 0;
  ordenados.forEach((c) => {
    cortarVoz(cursor, c.en, { entra: cursor > 0, sale: true });
    cursor = c.en;
    const n = cuenta(c.dur);
    const i = piezas.length;
    const e = escenas.get(c.numero);
    if (e?.archivo) {
      entradas.push('-i', e.archivo);
      const k = entradas.length / 2 - 1;
      const g = Number.isFinite(nivelVoz) ? Math.max(-18, Math.min(18, nivelVoz - e.media)) : 0;
      ganancias[c.numero] = r3(g);
      partes.push(`[${k}:a]aresample=${SR},aformat=sample_fmts=flt:channel_layouts=stereo,volume=${r3(g)}dB,apad=whole_len=${n},atrim=end_sample=${n},asetpts=PTS-STARTPTS${fades(n, { entra: true, sale: true })}[a${i}]`);
    } else {
      partes.push(`anullsrc=r=${SR}:cl=stereo,atrim=end_sample=${n},asetpts=PTS-STARTPTS[a${i}]`);
    }
    piezas.push(i);
  });
  cortarVoz(cursor, duracionVoz, { entra: cursor > 0, sale: false });
  if (!piezas.length) throw new Error('el bus de voz no tiene piezas');
  const filtro = `${partes.join(';')};${piezas.map((i) => `[a${i}]`).join('')}concat=n=${piezas.length}:v=0:a=1[out]`;
  await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', ...entradas, '-filter_complex', filtro, '-map', '[out]', '-c:a', 'pcm_s16le', salida], { signal, maxBuffer: 32 * 1024 * 1024 });
  return { archivo: salida, ganancias };
}

/** Longest a scene segment's transcription may take: 4× its length, never under 30 s. */
export const limiteTranscripcionMs = (duracion) => Math.max(30, 4 * (Number(duracion) || 0)) * 1000;

/**
 * Words of a scene shot: its own transcription (`transcribe(archivo, {signal})`), and when that fails, times out
 * (`limiteMs`) or hears nothing, the dialogue text of the script spread evenly over the segment. A failure is
 * recorded in `avisos`; a cancellation (`signal` aborted) is rethrown instead of falling back.
 * Times are relative to the start of the shot.
 */
export async function palabrasDeEscena({ archivo, dialogo = '', duracion, transcribe, numero = null, avisos = null, signal, limiteMs = limiteTranscripcionMs(duracion) }) {
  if (archivo && transcribe) {
    const control = new AbortController();
    const cancelar = () => control.abort();
    if (signal?.aborted) cancelar(); else signal?.addEventListener('abort', cancelar, { once: true });
    let temporizador;
    try {
      const espera = new Promise((_, rechazar) => { temporizador = setTimeout(() => { control.abort(); rechazar(new Error(`la transcripción tardó más de ${Math.round(limiteMs / 1000)} s`)); }, limiteMs); });
      const w = await Promise.race([transcribe(archivo, { signal: control.signal }), espera]);
      if (Array.isArray(w) && w.length) return w.map((x) => ({ ...x, start: Number(x.start) || 0, end: Number(x.end) || 0 }));
    } catch (e) {
      if (signal?.aborted) throw e;
      const aviso = `plano ${numero}: no se pudo transcribir el sonido de escena; los subtítulos usan el texto del guion`;
      if (avisos && !avisos.includes(aviso)) avisos.push(aviso);
    } finally {
      clearTimeout(temporizador);
      signal?.removeEventListener('abort', cancelar);
    }
  }
  const textos = String(dialogo || '').split(/\s+/).filter(Boolean);
  if (!textos.length) return [];
  const paso = duracion / textos.length;
  return textos.map((text, i) => ({ text, start: r3(i * paso), end: r3((i + 1) * paso) }));
}

/** Voice-over words shifted onto the montage timeline plus the scene words (relative to their shots), in time order. */
export function fusionarPalabras({ voz = [], cortes = [], escena = [] }) {
  const deVoz = voz.map((w) => {
    const start = Number(w.start) || 0;
    const nuevo = desplazarVoz(start, cortes);
    return { ...w, start: nuevo, end: nuevo + ((Number(w.end) || start) - start) };
  });
  const deEscena = escena.flatMap(({ inicio, duracion, palabras }) => palabras
    .filter((w) => w.start < duracion)
    .map((w) => ({ ...w, start: inicio + w.start, end: inicio + Math.min(w.end, duracion) })));
  return [...deVoz, ...deEscena].sort((a, b) => a.start - b.start);
}
