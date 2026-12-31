// El oído del chat: escucha un audio que el usuario adjunta y lo convierte en algo que cualquier modelo (Claude Code,
// Codex, Antigravity o Gemini) puede leer: lo que se dice con sus tiempos, en qué idioma, cuánto dura, qué tan fuerte
// suena y cuánto es silencio. Todo se mide en local (FFmpeg + Parakeet), nada sale de la Mac.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ffmpegBin, ffprobeBin, findModelsDir, findTranscriptionPython, measureLoudness, runProcess} from './medicion.mjs';

const exec = promisify(execFile);

const EXTENSIONES = {mpeg: 'mp3', mp3: 'mp3', wav: 'wav', 'x-wav': 'wav', wave: 'wav', ogg: 'ogg', webm: 'webm', mp4: 'm4a', 'x-m4a': 'm4a', m4a: 'm4a', aac: 'aac', flac: 'flac', 'x-flac': 'flac', opus: 'opus', aiff: 'aiff', 'x-aiff': 'aiff', amr: 'amr'};

/** `data:audio/xxx;base64,...` → {ext, buf}, o null si no es un audio. */
export function leerAudioAdjunto(adjunto) {
  const m = typeof adjunto === 'string' && adjunto.match(/^data:audio\/([\w.+-]+)(?:;[^,]*)?;base64,(.+)$/s);
  if (!m) return null;
  return {ext: EXTENSIONES[m[1].toLowerCase()] || 'audio', buf: Buffer.from(m[2], 'base64')};
}

const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

async function ficha(path) {
  const {stdout} = await exec(ffprobeBin(), ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'format=duration,bit_rate:stream=codec_name,sample_rate,channels', '-of', 'json', path]);
  const j = JSON.parse(stdout);
  const st = j.streams?.[0] || {};
  return {duracion: Number(j.format?.duration) || 0, codec: st.codec_name, hz: Number(st.sample_rate) || 0, canales: Number(st.channels) || 0, kbps: Math.round((Number(j.format?.bit_rate) || 0) / 1000)};
}

async function silencios(path, duracion) {
  const {stderr} = await exec(ffmpegBin(), ['-hide_banner', '-nostats', '-i', path, '-af', 'silencedetect=noise=-40dB:d=0.4', '-f', 'null', '-'], {maxBuffer: 16 * 1024 * 1024});
  const total = [...stderr.matchAll(/silence_duration:\s*([\d.]+)/g)].reduce((a, m) => a + Number(m[1]), 0);
  return duracion > 0 ? Math.min(1, total / duracion) : 0;
}

async function transcribir(wav, procesosDir, signal) {
  let pythons = findTranscriptionPython();
  let modelos = findModelsDir();
  if (!pythons.length || !modelos) {
    // First use on this PC: install Python + onnx_asr and the Parakeet model (once).
    const {asegurarTranscripcion} = await import('./python-piezas.mjs');
    const listo = await asegurarTranscripcion({procesosDir});
    pythons = [listo.python];
    modelos = listo.modelos;
  }
  const peticion = JSON.stringify({files: [wav], options: {modelos, frases: true}});
  let ultimo;
  for (const bin of pythons) {
    try {
      return JSON.parse(await runProcess(bin, ['-E', '-s', '-B', '-X', 'utf8', 'transcribir.py'], peticion, {cwd: procesosDir, signal, timeout: 10 * 60 * 1000}));
    } catch (e) { ultimo = e; }
  }
  throw ultimo;
}

/**
 * Escucha `path` y devuelve {texto, transcripcion, ...}: `texto` es el bloque en Markdown que se le pasa a la IA.
 * Si algo no se puede medir lo dice en el bloque en vez de fallar: la IA debe saber qué oyó y qué no.
 */
export async function escucharAudio(path, {procesosDir, nombre = 'audio', signal} = {}) {
  const info = await ficha(path).catch(() => ({duracion: 0}));
  const lineas = [`### 🎧 Audio adjunto: ${nombre}`];
  lineas.push(`- Archivo: \`${path}\``);
  if (info.duracion) lineas.push(`- Duración: ${mmss(info.duracion)} (${info.duracion.toFixed(1)} s) · ${info.codec || '?'} · ${info.hz ? `${info.hz / 1000} kHz` : '?'} · ${info.canales === 1 ? 'mono' : info.canales === 2 ? 'estéreo' : `${info.canales || '?'} canales`}${info.kbps ? ` · ${info.kbps} kbps` : ''}`);

  const [volumen, calla] = await Promise.all([measureLoudness(path).catch(() => null), silencios(path, info.duracion).catch(() => null)]);
  if (volumen && Number.isFinite(volumen.lufs)) lineas.push(`- Sonoridad: ${volumen.lufs.toFixed(1)} LUFS integrados · pico ${volumen.truePeak.toFixed(1)} dBTP · rango ${volumen.lra.toFixed(1)} LU`);
  if (calla != null) lineas.push(`- Silencio: ${Math.round(calla * 100)} % del audio`);

  let transcripcion = null;
  const wav = join(os.tmpdir(), `trama-oido-${randomUUID()}.wav`);
  try {
    await exec(ffmpegBin(), ['-v', 'error', '-y', '-i', path, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wav]);
    transcripcion = await transcribir(wav, procesosDir, signal);
  } catch (e) {
    lineas.push(`- Transcripción: no se pudo (${e.message}). Si hace falta, escúchalo tú desde el archivo.`);
  } finally {
    fs.rm(wav, {force: true}).catch(() => {});
  }
  if (transcripcion) {
    const segs = transcripcion.segmentos || [];
    if (!segs.length) lineas.push('- Transcripción: no se oye voz (puede ser música, efectos o ruido).');
    else {
      lineas.push(`- Idioma detectado: ${transcripcion.idioma || 'desconocido'}`, '', 'Transcripción con tiempos:', '');
      for (const s of segs) lineas.push(`[${mmss(s.start)}–${mmss(s.end)}] ${String(s.text).trim()}`);
    }
  }
  return {texto: lineas.join('\n'), transcripcion, info, volumen, silencio: calla};
}

// CLI for the agents that edit a video: node oido.mjs <audio> → what is said or sung, with its times.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const archivo = process.argv[2];
  if (!archivo) { console.error('Uso: node oido.mjs <audio>'); process.exit(1); }
  const {texto} = await escucharAudio(resolve(archivo), {procesosDir: join(dirname(fileURLToPath(import.meta.url)), '..', 'python', 'procesos'), nombre: archivo});
  console.log(texto);
}
