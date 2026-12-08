// Búsqueda y descarga de música sin copyright desde YouTube vía yt-dlp para TRAMA Studio.
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, isAbsolute } from 'node:path';
import { resolverBinario } from '../plataforma.mjs';
import { ffmpegBin } from '../medicion.mjs';

const execFileAsync = promisify(execFile);

const YOUTUBE_URL_RE = /^https:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)[\w-]{11}(?:[?&/#].*)?$/i;
const NO_COPYRIGHT_RE = /\b(no\s*copyright|copyright\s*free|royalty\s*free|sin\s*copyright|ncs)\b/i;

/** Resuelve el binario yt-dlp incluyendo ubicaciones comunes en macOS empaquetado. */
export function resolverYtDlp() {
  const resuelto = resolverBinario('yt-dlp');
  if (resuelto !== 'yt-dlp' && existsSync(resuelto)) return resuelto;
  for (const candidato of ['/opt/homebrew/bin/yt-dlp', '/usr/local/bin/yt-dlp']) {
    if (existsSync(candidato)) return candidato;
  }
  return resuelto;
}

/** Comprueba si una URL https corresponde a un video/Short de YouTube. */
export function esUrlYoutube(url) {
  return YOUTUBE_URL_RE.test(String(url || '').trim());
}

/** Añade "no copyright music" si la consulta no especifica ya libre de copyright. */
export function normalizarConsultaYoutube(query) {
  const q = String(query || '').trim();
  if (!q) return 'instrumental no copyright music';
  return NO_COPYRIGHT_RE.test(q) ? q : `${q} no copyright music`;
}

/** Parsea la salida NDJSON de `yt-dlp --dump-json --flat-playlist` en pistas utilizables. */
export function parsearResultadosYoutube(stdout) {
  const items = [];
  for (const linea of String(stdout || '').split('\n')) {
    const t = linea.trim();
    if (!t) continue;
    let d;
    try { d = JSON.parse(t); } catch { continue; }
    const id = String(d?.id || '').trim();
    if (!id) continue;
    const dur = Number(d.duration);
    const duracionSeg = Number.isFinite(dur) && dur > 0 ? Math.round(dur * 10) / 10 : null;
    items.push({
      id,
      titulo: String(d.title || 'Sin título').trim(),
      autor: String(d.channel || d.uploader || 'Desconocido').trim(),
      fuente: 'youtube',
      licencia: 'NO-COPYRIGHT (YouTube)',
      url: `https://www.youtube.com/watch?v=${id}`,
      formato: 'mp3',
      duracionSeg,
      etiquetas: ['youtube', 'no-copyright']
    });
  }
  const adecuadas = items.filter((p) => p.duracionSeg == null || (p.duracionSeg >= 15 && p.duracionSeg <= 900));
  return adecuadas.length ? adecuadas : items;
}

/** Busca música sin copyright en YouTube usando `yt-dlp --flat-playlist`. */
export async function buscarMusicaYoutube(query, { limite = 8, ytDlpBin = resolverYtDlp(), execFileImpl = execFileAsync, signal } = {}) {
  const n = Math.max(1, Math.min(20, Number(limite) || 8));
  const consulta = normalizarConsultaYoutube(query);
  const args = ['--dump-json', '--flat-playlist', '--no-warnings', `ytsearch${n}:${consulta}`];
  const { stdout } = await execFileImpl(ytDlpBin, args, { timeout: 30000, maxBuffer: 10 * 1024 * 1024, signal });
  const resultados = parsearResultadosYoutube(stdout);
  return { total: resultados.length, resultados };
}

/** Descarga y extrae el audio en MP3 de una URL de YouTube hacia `destinoMp3`. */
export async function descargarAudioYoutube(url, destinoMp3, { ytDlpBin = resolverYtDlp(), ffmpegBin: ff = ffmpegBin(), execFileImpl = execFileAsync, signal } = {}) {
  const limpia = String(url || '').trim();
  if (!esUrlYoutube(limpia)) throw new Error('La URL no es un enlace válido de YouTube.');
  const baseSinExt = destinoMp3.replace(/\.mp3$/i, '');
  const args = [
    '--no-playlist',
    '--no-warnings',
    '-f', 'bestaudio/best',
    '-x',
    '--audio-format', 'mp3',
    '--audio-quality', '0'
  ];
  if (ff && ff !== 'ffmpeg' && isAbsolute(ff)) {
    args.push('--ffmpeg-location', dirname(ff));
  }
  args.push('-o', `${baseSinExt}.%(ext)s`, limpia);
  await execFileImpl(ytDlpBin, args, { timeout: 180000, maxBuffer: 10 * 1024 * 1024, signal });
  return `${baseSinExt}.mp3`;
}

/**
 * Analiza la energía RMS segundo a segundo de una pista PCM y devuelve el segundo de inicio
 * (`inicioSugerido`) que entra directo en el tramo más energético/dinámico sin quedar corto.
 */
export function encontrarMejorTramoMusica(pcm, { sr = 8000, duracionVideo = 35 } = {}) {
  const totalSeg = Math.floor((pcm?.length || 0) / sr);
  if (totalSeg < 4) return { inicioSugerido: 0, energiaPicoTramoDb: -90, tramosTop: [] };
  const rmsSeg = new Float64Array(totalSeg);
  for (let s = 0; s < totalSeg; s++) {
    let suma = 0;
    const base = s * sr;
    for (let i = 0; i < sr; i++) { const v = pcm[base + i]; suma += v * v; }
    rmsSeg[s] = Math.sqrt(suma / sr);
  }
  const toDb = (r) => Math.round(20 * Math.log10(Math.max(r, 1e-9)) * 10) / 10;
  const ventana = Math.min(Math.max(5, Math.round(duracionVideo || 35)), totalSeg);
  const maxInicio = Math.max(0, totalSeg - ventana);
  if (maxInicio < 2) {
    const media = rmsSeg.reduce((a, b) => a + b, 0) / totalSeg;
    return { inicioSugerido: 0, energiaPicoTramoDb: toDb(media), tramosTop: [{ inicio: 0, energiaDb: toDb(media) }] };
  }
  const candidatos = [];
  for (let s = 0; s <= maxInicio; s++) {
    let sumaW = 0;
    for (let k = 0; k < ventana; k++) sumaW += rmsSeg[s + k];
    const mediaW = sumaW / ventana;
    const entradaLen = Math.min(4, ventana);
    let sumaE = 0;
    for (let k = 0; k < entradaLen; k++) sumaE += rmsSeg[s + k];
    const mediaE = sumaE / entradaLen;
    candidatos.push({ inicio: s, puntaje: 0.65 * mediaW + 0.35 * mediaE, energiaDb: toDb(mediaW) });
  }
  candidatos.sort((a, b) => b.puntaje - a.puntaje);
  const tramosTop = [];
  for (const c of candidatos) {
    if (tramosTop.every((t) => Math.abs(t.inicio - c.inicio) >= 8)) {
      tramosTop.push({ inicio: c.inicio, energiaDb: c.energiaDb });
      if (tramosTop.length >= 3) break;
    }
  }
  return { inicioSugerido: tramosTop[0]?.inicio ?? 0, energiaPicoTramoDb: tramosTop[0]?.energiaDb ?? -90, tramosTop };
}
