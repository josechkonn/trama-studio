// FFmpeg for the command line tools of the engine: finding the programs, running them and measuring loudness.
import { execFile, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { parseArgs } from 'node:util';

const EXE = process.platform === 'win32' ? '.exe' : '';
const MAX_SALIDA = 256 * 1024 * 1024;

/** The program the app downloaded, the one on the PATH or the one of a package manager, in that order. */
function localizar(nombre) {
  const elegido = process.env[`TRAMA_${nombre.toUpperCase()}_BIN`];
  const carpetas = [...String(process.env.PATH || '').split(delimiter), '/opt/homebrew/bin', '/usr/local/bin', '/opt/local/bin'];
  return [elegido, ...carpetas.filter(Boolean).map((c) => join(c, nombre + EXE))].find((ruta) => ruta && existsSync(ruta)) || nombre;
}

const programas = new Map();
const programa = (nombre) => {
  if (!programas.has(nombre)) programas.set(nombre, localizar(nombre));
  return programas.get(nombre);
};

/** Whether both programs start. A "no" is asked again next time: they may be installed while the app is open. */
export function hayFfmpeg() {
  const listo = ['ffmpeg', 'ffprobe'].every((nombre) => spawnSync(programa(nombre), ['-version']).status === 0);
  if (!listo) programas.clear();
  return listo;
}

const falla = (nombre, detalle) => new Error(`${nombre} falló: ${String(detalle || 'sin detalle').trim().split('\n').slice(-8).join('\n')}`);
const BASE = ['-hide_banner', '-nostdin', '-y'];

/** Runs FFmpeg to the end and returns what it wrote to its log, where its filters leave their measures. */
export function ffmpeg(argumentos) {
  const r = spawnSync(programa('ffmpeg'), [...BASE, ...argumentos], { encoding: 'utf8', maxBuffer: MAX_SALIDA });
  if (r.error || r.status !== 0) throw falla('FFmpeg', r.stderr || r.error?.message);
  return r.stderr;
}

/** The same without blocking, to run several at once. */
export const ffmpegAsync = (argumentos) => new Promise((resolver, rechazar) => {
  execFile(programa('ffmpeg'), [...BASE, ...argumentos], { maxBuffer: MAX_SALIDA }, (error, _salida, registro) => (error ? rechazar(falla('FFmpeg', registro || error.message)) : resolver(registro)));
});

/** What a media file holds: `{ format, streams }`. */
export function probar(archivo, extra = []) {
  const r = spawnSync(programa('ffprobe'), ['-v', 'error', '-of', 'json', '-show_format', '-show_streams', ...extra, archivo], { encoding: 'utf8', maxBuffer: MAX_SALIDA });
  if (r.error || r.status !== 0) throw falla('FFprobe', r.stderr || r.error?.message);
  return JSON.parse(r.stdout);
}

export const pista = (info, tipo) => info.streams.find((s) => s.codec_type === tipo);

/** Frame rate as an exact fraction. */
export function cadencia(video) {
  const [num, den = 1] = video.r_frame_rate.split('/').map(Number);
  return { num, den, fps: num / den };
}

/** Integrated loudness (LUFS) and true peak (dBTP) of the first audio track, as EBU R128 defines them. */
export function sonoridad(archivo) {
  const registro = ffmpeg(['-i', archivo, '-map', '0:a:0', '-filter:a', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-']);
  const ultima = (patron) => {
    const valor = [...registro.matchAll(patron)].pop()?.[1];
    return valor && valor !== '-inf' ? Number(valor) : -Infinity;
  };
  return { lufs: ultima(/\bI:\s*(\S+) LUFS/g), pico: ultima(/\bPeak:\s*(\S+) dBFS/g) };
}

/**
 * Frame of a command line tool: reads its arguments, prints its help when they are not enough and ends with an error
 * code if the work fails. `valores` take a value (`--n 8` or `--n=8`) and `marcas` do not.
 */
export async function herramienta({ ayuda, minimo, valores = [], marcas = [] }, trabajo) {
  const options = Object.fromEntries([...valores.map((v) => [v, { type: 'string' }]), ...[...marcas, 'ayuda', 'help'].map((m) => [m, { type: 'boolean' }])]);
  try {
    // A negative number after an option ("--lufs -14") is its value, not another option.
    const crudos = process.argv.slice(2);
    const argumentos = [];
    for (let i = 0; i < crudos.length; i++) {
      const junta = valores.includes(crudos[i].slice(2)) && crudos[i].startsWith('--') && crudos[i + 1] !== undefined;
      argumentos.push(junta ? `${crudos[i]}=${crudos[++i]}` : crudos[i]);
    }
    const { values, positionals } = parseArgs({ args: argumentos, options, allowPositionals: true });
    if (values.ayuda || values.help || positionals.length < minimo) {
      console.error(ayuda.trim());
      process.exitCode = 2;
      return;
    }
    await trabajo(positionals, values);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
