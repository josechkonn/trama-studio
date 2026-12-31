// Medición real sobre la voz: palabras con tiempo (Parakeet + alineador de torchaudio), cortes de escena alineados con
// el guion y masterización de sonoridad del render. Nada de lo que sale de aquí es estimado: si no se puede medir, falla
// y quien llama decide qué hacer (y lo dice en la interfaz).
import fs from 'node:fs/promises';
import {existsSync, readdirSync, statSync} from 'node:fs';
import { resolverBinario, appDataDir, nombreEjecutable } from './plataforma.mjs';
import {dirname, join} from 'node:path';
import os from 'node:os';
import {spawn, execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';

const exec = promisify(execFile);
export const ffmpegBin = () => resolverBinario('ffmpeg');
export const ffprobeBin = () => resolverBinario('ffprobe');

// ───────────────────────── Transcripción ─────────────────────────

const appData = () => dirname(appDataDir());

/** Un Python con onnx_asr (Parakeet) y, si hay, torch para el alineador. El más reciente de los entornos conocidos. */
export function findTranscriptionPython() {
  const roots = ['TRAMA Studio', 'youtube'].map(name => join(appData(), name, 'piezas', 'python'));
  const found = [];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const version of readdirSync(root)) {
      const bin = process.platform === 'win32' ? join(root, version, 'python', nombreEjecutable('python')) : join(root, version, 'python', 'bin', 'python3');
      if (existsSync(bin)) found.push({bin, mtime: statSync(bin).mtimeMs});
    }
  }
  return found.sort((a, b) => b.mtime - a.mtime).map(item => item.bin);
}

// The ones modelos_voz.py downloads.
export const ARCHIVOS_PARAKEET = ['encoder-model.int8.onnx', 'decoder_joint-model.int8.onnx', 'vocab.txt', 'config.json'];

/** La carpeta de modelos con Parakeet completo: una descarga interrumpida no cuenta, y así se termina. */
export function findModelsDir(base = appData()) {
  for (const name of ['TRAMA Studio', 'youtube']) {
    const dir = join(base, name, 'modelos');
    if (existsSync(dir) && readdirSync(dir).some(entry => entry.startsWith('parakeet') && ARCHIVOS_PARAKEET.every(f => existsSync(join(dir, entry, f))))) return dir;
  }
  return null;
}

/** How a process ended: Windows crash codes (NTSTATUS) also in hex, e.g. 0xC000001D = illegal instruction. */
export function describirSalida(code, signal) {
  if (code === null || code === undefined) return `señal ${signal}`;
  const ntstatus = code >>> 0;
  return ntstatus >= 0xC0000000 ? `código ${code}, 0x${ntstatus.toString(16).toUpperCase()}` : `código ${code}`;
}

// Library notices on stderr that say nothing about why a process failed.
const AVISOS_SIN_ERROR = [/cpuid_info warning/i];
const pareceError = (linea) => /^[\w.]*(Error|Exception|Interrupt)\b/.test(linea);

export function runProcess(bin, args, input, {cwd, env, timeout = 15 * 60 * 1000, onProgress, signal} = {}) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(bin, args, {cwd, ...(env ? {env} : {}), stdio: ['pipe', 'pipe', 'pipe']});
    let out = '', err = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), timeout);
    const abort = () => child.kill('SIGKILL');
    signal?.addEventListener('abort', abort, {once: true});
    child.stdout.on('data', chunk => { out += chunk; });
    child.stderr.on('data', chunk => {
      err += chunk;
      for (const line of String(chunk).split('\n')) {
        const match = line.match(/^@progreso\s+([\d.]+)/);
        if (match) onProgress?.(Number(match[1]));
      }
      if (err.length > 200000) err = err.slice(-100000);
    });
    child.on('error', reject);
    child.on('close', (code, signal) => {
      clearTimeout(timer); signal?.removeEventListener('abort', abort);
      if (code === 0) resolvePromise(out);
      else {
        const salida = describirSalida(code, signal);
        const last = err.trim().split('\n').map(line => line.trim())
          .filter(line => line && !line.startsWith('@progreso') && !AVISOS_SIN_ERROR.some(re => re.test(line))).pop();
        if (!last) reject(new Error(`El proceso se cerró sin dar un error (${salida}).`));
        else reject(new Error(pareceError(last) ? last : `${last} (${salida})`));
      }
    });
    // A process that dies before reading its input breaks the pipe; 'close' reports the reason.
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

/**
 * Runs transcribir.py with the first Python that can. `peticion(models)` builds its input. When what fails is the
 * installation (a package or a model missing or half downloaded), it is completed once and the voice is tried again.
 */
export async function correrTranscripcion(peticion, {
  procesosDir, motor = null, onProgress, signal, timeout,
  buscarPythons = findTranscriptionPython, buscarModelos = findModelsDir, correr = runProcess,
  asegurar = async (opciones) => {
    const piezas = await import('./python-piezas.mjs');
    return motor === 'whisper' ? piezas.asegurarWhisper(opciones) : piezas.asegurarTranscripcion(opciones);
  }
} = {}) {
  let pythons = buscarPythons();
  let modelos = buscarModelos();
  const env = motor === 'whisper' ? {...process.env, TRAMA_MOTOR: 'whisper'} : null;
  const instalar = async () => {
    const listo = await asegurar({procesosDir, modelos: modelos || undefined});
    pythons = [listo.python];
    modelos = listo.modelos;
  };
  const intentar = async () => {
    let ultimo;
    for (const bin of pythons) {
      try {
        const salida = await correr(bin, ['-E', '-s', '-B', '-X', 'utf8', 'transcribir.py'], JSON.stringify(peticion(modelos)), {cwd: procesosDir, env, onProgress, signal, ...(timeout ? {timeout} : {})});
        return JSON.parse(salida);
      } catch (error) {
        if (signal?.aborted) throw error;
        // A failure with the voice says more than a Python that never could transcribe.
        if (!ultimo || esFaltaTranscripcion(ultimo)) ultimo = error;
      }
    }
    throw ultimo;
  };
  // First use on this PC (or a style that asks for Whisper): install once what is missing.
  const recienInstalado = motor === 'whisper' || !pythons.length || !modelos;
  if (recienInstalado) await instalar();
  try {
    return await intentar();
  } catch (error) {
    if (recienInstalado || !esFaltaTranscripcion(error)) throw error;
    try { await instalar(); } catch (fallo) {
      throw new Error(`La transcripción de voz está incompleta y no se pudo reparar. Revisa tu conexión y pulsa «Reparar» en Opciones → Almacenamiento. (${fallo.message})`);
    }
    return intentar();
  }
}
const esFaltaTranscripcion = (error) => /FaltaTranscripcionError/.test(String(error?.message));

/**
 * Crea el transcriptor: `(audioPath) => [{text,start,end}]` en segundos desde el principio del archivo.
 * `procesosDir` es resources/python/procesos (transcribir.py y sus módulos).
 * `motor: 'whisper'` (un estilo con voz.transcripcion = whisper) transcribe siempre con Whisper large-v3-turbo y su
 * alineador; la primera vez instala torch + whisperx y baja el modelo. Sin motor, transcribir.py elige (Parakeet en CPU).
 */
export function crearTranscriptor({procesosDir}) {
  const transcribe = async (audioPath, {onProgress, signal, terminos = [], cifrasEnLetra = false, motor = null} = {}) => {
    const temp = join(os.tmpdir(), `trama-voz-${randomUUID()}.wav`);
    try {
      await exec(ffmpegBin(), ['-v', 'error', '-y', '-i', audioPath, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', temp]);
      const data = await correrTranscripcion((modelos) => ({files: [temp], options: {
        modelos, ...(existsSync(join(modelos, 'voxpopuli-es')) ? {alineador: 'voxpopuli-es'} : {}),
        cifras_en_letra: Boolean(cifrasEnLetra), terminos: Array.isArray(terminos) ? terminos : []
      }}), {procesosDir, motor, onProgress, signal, ...(motor === 'whisper' ? {timeout: 40 * 60 * 1000} : {})});
      const words = (data.words || []).filter(w => w && typeof w.text === 'string' && Number.isFinite(w.start) && Number.isFinite(w.end));
      if (!words.length) throw new Error('La transcripción no devolvió palabras.');
      return words.map(w => ({text: w.text, start: round(w.start), end: round(Math.max(w.end, w.start))}));
    } finally {
      await fs.rm(temp, {force: true});
    }
  };
  return transcribe;
}

// ───────────────────────── Alineación guion ↔ voz ─────────────────────────

const round = value => Math.round(value * 1000) / 1000;
export const normalizeWord = word => String(word).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ]/g, '');
export const tokenize = text => String(text || '').split(/\s+/).map(normalizeWord).filter(Boolean);

function same(a, b) {
  if (a === b) return true;
  if (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5)) return true;
  if (Math.abs(a.length - b.length) > 1 || a.length < 4) return false;
  // Una letra de diferencia (sustitución, inserción o borrado).
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/**
 * Empareja los tokens del guion con los de la transcripción (LCS en banda alrededor de la diagonal). Devuelve, para
 * cada token del guion, el índice de la palabra transcrita o -1.
 */
export function matchTokens(script, spoken) {
  const n = script.length, m = spoken.length;
  const match = new Int32Array(n).fill(-1);
  if (!n || !m) return match;
  const band = Math.max(80, Math.ceil(Math.max(n, m) * 0.2));
  const width = 2 * band + 1;
  const center = i => Math.round(i * m / n);
  const dir = new Uint8Array((n + 1) * width); // 1 diagonal, 2 arriba (salta guion), 3 izquierda (salta voz)
  let prev = new Int32Array(width + 2).fill(-1e9), cur = new Int32Array(width + 2).fill(-1e9);
  const at = (row, i, j) => { const k = j - center(i) + band; return k >= 0 && k < width ? row[k] : -1e9; };
  // fila 0
  for (let k = 0; k < width; k++) { const j = center(0) - band + k; prev[k] = j >= 0 && j <= m ? 0 : -1e9; if (j > 0 && j <= m) dir[k] = 3; }
  for (let i = 1; i <= n; i++) {
    cur.fill(-1e9);
    for (let k = 0; k < width; k++) {
      const j = center(i) - band + k;
      if (j < 0 || j > m) continue;
      let best = at(prev, i - 1, j), how = 2;
      if (j > 0) {
        const left = k > 0 ? cur[k - 1] : -1e9;
        if (left > best) { best = left; how = 3; }
        const diag = at(prev, i - 1, j - 1) + (same(script[i - 1], spoken[j - 1]) ? 1 : -1e6);
        if (diag > best) { best = diag; how = 1; }
      }
      cur[k] = best; dir[i * width + k] = how;
    }
    [prev, cur] = [cur, prev];
  }
  // Retroceso desde el mejor final de la última fila.
  let i = n, j = m;
  if (Math.abs(j - center(i)) > band) j = Math.min(m, center(i) + band);
  while (i > 0 && j >= 0) {
    const k = j - center(i) + band;
    if (k < 0 || k >= width) { i--; continue; }
    const how = dir[i * width + k];
    if (how === 1) { match[i - 1] = j - 1; i--; j--; }
    else if (how === 3) j--;
    else i--;
  }
  return match;
}

/**
 * Cortes de escena medidos: el corte entre dos escenas cae en la pausa entre la última palabra de una y la primera de
 * la siguiente. Devuelve {durations, coverage, cuts} o lanza si la voz no corresponde al guion.
 */
export function alignScenes(sceneTexts, words, audioDuration, {minCoverage = 0.35, minScene = 0.3} = {}) {
  const sceneTokens = sceneTexts.map(tokenize);
  const script = sceneTokens.flat();
  const spoken = words.map(w => normalizeWord(w.text));
  if (!script.length) throw new Error('El guion no contiene texto para alinear.');
  const match = matchTokens(script, spoken);
  const matched = match.reduce((sum, value) => sum + (value >= 0 ? 1 : 0), 0);
  const coverage = matched / script.length;
  if (coverage < minCoverage) throw new Error(`La voz solo coincide con el ${Math.round(coverage * 100)} % del guion; no se pueden medir los cortes.`);

  const offsets = []; let offset = 0;
  for (const tokens of sceneTokens) { offsets.push(offset); offset += tokens.length; }
  const firstMatch = k => { for (let t = offsets[k]; t < offsets[k] + sceneTokens[k].length; t++) if (match[t] >= 0) return t; return -1; };
  const lastMatch = k => { for (let t = offsets[k] + sceneTokens[k].length - 1; t >= offsets[k]; t--) if (match[t] >= 0) return t; return -1; };

  const cuts = new Array(sceneTexts.length + 1).fill(null);
  cuts[0] = 0; cuts[sceneTexts.length] = audioDuration;
  for (let k = 1; k < sceneTexts.length; k++) {
    // Última palabra emparejada antes del corte y primera después (pueden estar en escenas vecinas más lejanas).
    let before = -1; for (let q = k - 1; q >= 0 && before < 0; q--) before = lastMatch(q);
    let after = -1; for (let q = k; q < sceneTexts.length && after < 0; q++) after = firstMatch(q);
    if (before < 0 || after < 0) continue;
    const a = offsets[k] - before - 1;                 // tokens del guion sin emparejar antes del corte
    const b = after - offsets[k];                      // y después
    const gap = match[after] - match[before] - 1;      // palabras transcritas entre ambas
    const left = a + b > 0 ? Math.round(gap * a / (a + b)) : 0;
    const p = match[before] + left;                    // última palabra de la escena anterior
    if (p + 1 >= words.length || p < 0) continue;
    cuts[k] = round((words[p].end + words[p + 1].start) / 2);
  }
  // Los cortes que no se pudieron medir (escenas sin ninguna palabra reconocida) se reparten entre los medidos vecinos
  // según los tokens del guion; se marca cuántos quedaron así.
  let interpolated = 0;
  for (let k = 1; k < sceneTexts.length; k++) {
    if (cuts[k] != null) continue;
    interpolated++;
    let l = k - 1; while (cuts[l] == null) l--;
    let r = k + 1; while (cuts[r] == null) r++;
    const from = offsets[l], to = r === sceneTexts.length ? script.length : offsets[r];
    const t = to > from ? (offsets[k] - from) / (to - from) : (k - l) / (r - l);
    cuts[k] = round(cuts[l] + (cuts[r] - cuts[l]) * t);
  }
  for (let k = 1; k <= sceneTexts.length; k++) cuts[k] = Math.max(cuts[k], cuts[k - 1] + minScene);
  const durations = cuts.slice(1).map((cut, k) => round(cut - cuts[k]));
  return {durations, coverage: round(coverage), cuts, interpolated};
}

// ───────────────────────── Sonoridad ─────────────────────────

/** Integrated loudness y true peak medidos con loudnorm (EBU R128). */
export async function measureLoudness(path) {
  const {stderr} = await exec(ffmpegBin(), ['-hide_banner', '-nostats', '-i', path, '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], {maxBuffer: 16 * 1024 * 1024});
  const json = stderr.slice(stderr.lastIndexOf('{'), stderr.lastIndexOf('}') + 1);
  const data = JSON.parse(json);
  return {lufs: Number(data.input_i), truePeak: Number(data.input_tp), lra: Number(data.input_lra), threshold: Number(data.input_thresh), offset: Number(data.target_offset)};
}

/**
 * Masteriza el audio de un MP4 a `lufs` integrados y `peak` dBTP con loudnorm en dos pasadas, sin recodificar el
 * video. Devuelve la sonoridad medida del resultado.
 */
export async function masterVideo(input, output, {lufs = -14, peak = -1.5, signal} = {}) {
  const first = await measureLoudness(input);
  if (!Number.isFinite(first.lufs) || first.lufs < -70) throw new Error('El render no tiene audio audible que masterizar.');
  const filter = `loudnorm=I=${lufs}:TP=${peak}:LRA=11:measured_I=${first.lufs}:measured_TP=${first.truePeak}:measured_LRA=${first.lra}:measured_thresh=${first.threshold}:offset=${first.offset}:linear=true,aresample=48000`;
  await new Promise((resolvePromise, reject) => {
    const child = execFile(ffmpegBin(), ['-v', 'error', '-y', '-i', input, '-map', '0:v:0', '-map', '0:a:0', '-c:v', 'copy', '-af', filter, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', output], error => error ? reject(error) : resolvePromise());
    signal?.addEventListener('abort', () => child.kill('SIGKILL'), {once: true});
  });
  const after = await measureLoudness(output);
  return {lufs: Math.round(after.lufs * 10) / 10, truePeak: Math.round(after.truePeak * 10) / 10, target: lufs, peakCeiling: peak};
}
