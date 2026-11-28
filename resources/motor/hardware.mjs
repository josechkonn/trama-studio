/**
 * TRAMA Studio — hardware profile.
 *
 * Reads the machine (cores, RAM, CPU, GPU on Linux), probes which hardware H.264
 * encoders really work with the bundled/installed ffmpeg, and turns that into a
 * performance profile: how many Chrome tabs Remotion may use, which GL backend
 * Chrome should use, and which encoder intermediate files use.
 *
 * Final masters keep libx264 (the quality the verification steps are tuned on). The hardware
 * encoder is used for intermediate files only on low/mid tiers: on a fast CPU (Apple M3) it was
 * measured slower than x264 veryfast at equal quality, so there it would only cost quality.
 *
 * Detection runs once per machine + ffmpeg and is cached in `<appData>/hardware.json`.
 */

import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import nodeOs from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { appDataDir, resolverBinario } from './plataforma.mjs';

// Bump when encoder arguments change: the cached probe was made with the old ones.
const VERSION_CACHE = 2;
const GB = 1024 ** 3;
const NIVELES = new Set(['bajo', 'medio', 'alto']);

const CANDIDATOS = {
  darwin: ['h264_videotoolbox'],
  win32: ['h264_nvenc', 'h264_qsv', 'h264_amf'],
  linux: ['h264_nvenc', 'h264_qsv']
};

const ARGS_INTERMEDIO = {
  libx264: ['-preset', 'veryfast', '-crf', '16'],
  // Constant quality: a fixed 25 Mb/s dropped SSIM to 0.50 on grainy 1080p footage; q 80 matches x264 crf 16.
  h264_videotoolbox: ['-q:v', '80'],
  h264_nvenc: ['-preset', 'p4', '-cq', '18'],
  h264_qsv: ['-global_quality', '18'],
  h264_amf: ['-quality', 'quality', '-rc', 'cqp', '-qp_i', '18', '-qp_p', '18']
};

const limitar = (n, min, max) => Math.max(min, Math.min(max, n));
const ejecutarPorDefecto = (bin, args) => promisify(execFile)(bin, args, { timeout: 15_000, maxBuffer: 4 * 1024 * 1024 });

export function leerEquipo({ os = nodeOs, existe = existsSync } = {}) {
  const plataforma = os.platform();
  const cpus = os.cpus() || [];
  const nucleos = typeof os.availableParallelism === 'function' ? os.availableParallelism() : cpus.length || 1;
  return {
    plataforma,
    arch: os.arch(),
    nucleos,
    modeloCpu: (cpus[0]?.model || 'desconocido').trim(),
    ramGB: Math.round(os.totalmem() / GB),
    gpuLinux: plataforma === 'linux' ? existe('/dev/dri/renderD128') : undefined
  };
}

/** Hardware encoders that ffmpeg lists and that complete a tiny test encode with the real arguments. */
export async function detectarCodificadores({ ffmpeg, plataforma = process.platform, ejecutar = ejecutarPorDefecto } = {}) {
  let listado = '';
  try {
    listado = (await ejecutar(ffmpeg, ['-hide_banner', '-encoders'])).stdout || '';
  } catch {
    return [];
  }
  const funcionan = [];
  for (const codificador of CANDIDATOS[plataforma] || []) {
    if (!new RegExp(`\\b${codificador}\\b`).test(listado)) continue;
    try {
      await ejecutar(ffmpeg, [
        '-hide_banner', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=256x256:r=30:d=0.2',
        '-frames:v', '5', '-pix_fmt', 'yuv420p', ...argsH264Intermedio({ video: { codificador } }), '-f', 'null', '-'
      ]);
      funcionan.push(codificador);
    } catch {}
  }
  return funcionan;
}

export function perfilRendimiento(equipo, codificadores = [], env = process.env) {
  const { plataforma, nucleos, ramGB } = equipo;
  const natural = nucleos <= 4 || ramGB < 8 ? 'bajo' : nucleos >= 8 && ramGB >= 16 ? 'alto' : 'medio';
  const nivel = NIVELES.has(env.TRAMA_NIVEL) ? env.TRAMA_NIVEL : natural;

  // A Remotion tab with 3D needs ~2.5 GB; heavy scenes (Cartoon 3D) ~4 GB and a third of the cores.
  let concurrencia = limitar(Math.min(Math.floor(nucleos / 2), Math.floor(ramGB / 2.5)), 1, 8);
  let concurrenciaPesada = limitar(Math.min(Math.floor(nucleos / 3), Math.floor(ramGB / 4)), 1, 4);
  if (nivel === 'bajo' && env.TRAMA_NIVEL === 'bajo') { concurrencia = 1; concurrenciaPesada = 1; }
  if (nivel === 'medio' && env.TRAMA_NIVEL === 'medio') { concurrencia = Math.min(concurrencia, 4); concurrenciaPesada = Math.min(concurrenciaPesada, 2); }

  const gl = plataforma === 'linux' ? (equipo.gpuLinux ? 'angle-egl' : 'swangle') : 'angle';
  const disponibles = codificadores.filter(c => ARGS_INTERMEDIO[c]);
  const codificador = nivel !== 'alto' && disponibles[0] ? disponibles[0] : 'libx264';

  return {
    nivel,
    remotion: { concurrencia, concurrenciaPesada, gl },
    video: { codificador, aceleradoPorHardware: codificador !== 'libx264', disponibles }
  };
}

/** ffmpeg video-codec arguments for intermediate files, from a profile. */
export function argsH264Intermedio(perfil = perfilActual()) {
  const codificador = ARGS_INTERMEDIO[perfil?.video?.codificador] ? perfil.video.codificador : 'libx264';
  return ['-c:v', codificador, ...ARGS_INTERMEDIO[codificador]];
}

let actual = null;

export function reiniciarPerfil() {
  actual = null;
}

function claveDe(equipo, ffmpeg) {
  const { plataforma, arch, nucleos, modeloCpu, ramGB } = equipo;
  return JSON.stringify({ v: VERSION_CACHE, plataforma, arch, nucleos, modeloCpu, ramGB, ffmpeg });
}

/** Detects (or reads from cache) the profile of this machine. Call once at startup. */
export async function prepararPerfil({
  dir = appDataDir(),
  ffmpeg = process.env.TRAMA_FFMPEG_BIN || resolverBinario('ffmpeg'),
  os = nodeOs,
  plataforma,
  ejecutar = ejecutarPorDefecto,
  env = process.env
} = {}) {
  const equipo = leerEquipo({ os });
  if (plataforma) equipo.plataforma = plataforma;
  const clave = claveDe(equipo, ffmpeg);
  const archivo = join(dir, 'hardware.json');
  let codificadores = null;
  try {
    const cache = JSON.parse(readFileSync(archivo, 'utf8'));
    if (cache.clave === clave && Array.isArray(cache.codificadores)) codificadores = cache.codificadores;
  } catch {}
  if (!codificadores) {
    codificadores = await detectarCodificadores({ ffmpeg, plataforma: equipo.plataforma, ejecutar });
    try {
      mkdirSync(dir, { recursive: true });
      writeFileSync(archivo, JSON.stringify({ clave, equipo, codificadores, detectado: new Date().toISOString() }, null, 2));
    } catch {}
  }
  actual = { ...perfilRendimiento(equipo, codificadores, env), equipo, codificadores };
  return actual;
}

/** The current profile; before detection finishes, a safe software-only one. */
export function perfilActual({ os = nodeOs, plataforma } = {}) {
  if (actual) return actual;
  const equipo = leerEquipo({ os });
  if (plataforma) equipo.plataforma = plataforma;
  return { ...perfilRendimiento(equipo, []), equipo, codificadores: [] };
}
