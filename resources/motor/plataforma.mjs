/**
 * TRAMA Studio — platform layer.
 *
 * Single place that knows where things live on macOS, Windows and Linux:
 * app data, default workspace, PATH folders, executable names, Python venvs,
 * external binaries and the native "open" command.
 *
 * Every function takes an optional context `{ platform, env, home }` so it can be
 * tested for any OS from any OS. Without it, the current process is used.
 */

import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const APP_NAME = 'TRAMA Studio';

function ctx(c = {}) {
  return {
    platform: c.platform || process.platform,
    env: c.env || process.env,
    home: c.home || os.homedir(),
    binDir: c.binDir ?? process.env.TRAMA_BIN_DIR ?? '',
    existe: c.existe || existsSync
  };
}

function rutas(platform) {
  return platform === 'win32' ? path.win32 : path.posix;
}

export function appDataDir(c) {
  const { platform, env, home } = ctx(c);
  const p = rutas(platform);
  if (platform === 'darwin') return p.join(home, 'Library', 'Application Support', APP_NAME);
  if (platform === 'win32') return p.join(env.APPDATA || p.join(home, 'AppData', 'Roaming'), APP_NAME);
  return p.join(env.XDG_CONFIG_HOME || p.join(home, '.config'), APP_NAME);
}

/** Storage preferences sit outside the app data folder, because that folder can be moved to another disk. */
export function archivoPreferenciasAlmacenamiento(c) {
  const { platform, home } = ctx(c);
  const p = rutas(platform);
  const carpeta = platform === 'darwin' ? p.join(home, 'Library', 'Preferences') : p.dirname(appDataDir(c));
  return p.join(carpeta, 'com.trama.studio.almacenamiento.json');
}

export function workspaceDir(c) {
  const { platform, home } = ctx(c);
  return rutas(platform).join(home, platform === 'darwin' ? 'Movies' : 'Videos', APP_NAME);
}

/** Folders where users usually have tools installed, per OS (before the system PATH). */
export function carpetasHerramientas(c) {
  const { platform, home, binDir } = ctx(c);
  const p = rutas(platform);
  const propias = binDir ? [binDir] : [];
  if (platform === 'win32') return propias;
  const comunes = ['/usr/local/bin', '/usr/local/sbin', p.join(home, '.local', 'bin'), p.join(home, 'bin')];
  if (platform === 'darwin') return [...propias, '/opt/homebrew/bin', '/opt/homebrew/sbin', ...comunes, '/opt/local/bin'];
  return [...propias, ...comunes];
}

export function ampliarPath(actual, c) {
  const { platform } = ctx(c);
  const sep = rutas(platform).delimiter;
  const existentes = String(actual || '').split(sep).filter(Boolean);
  const nuevas = carpetasHerramientas(c).filter(d => !existentes.includes(d));
  return [...nuevas, ...existentes].join(sep);
}

/** Adds the platform tool folders to process.env.PATH once. */
export function prepararPath(c) {
  process.env.PATH = ampliarPath(process.env.PATH, c);
  return process.env.PATH;
}

export function nombreEjecutable(nombre, platform = process.platform) {
  if (platform !== 'win32' || /\.(exe|cmd|bat)$/i.test(nombre)) return nombre;
  return `${nombre}.exe`;
}

export function pythonDeVenv(venvDir, platform = process.platform) {
  const p = rutas(platform);
  return platform === 'win32' ? p.join(venvDir, 'Scripts', 'python.exe') : p.join(venvDir, 'bin', 'python3');
}

/** Python candidates in order: override, caller extras, app venvs, ~/.venv, tool folders, system, bare command. */
export function candidatosPython(c, extra = []) {
  const { platform, env, home } = ctx(c);
  const p = rutas(platform);
  const datos = appDataDir(c);
  const comando = platform === 'win32' ? 'python' : 'python3';
  return [
    env.TRAMA_PYTHON_BIN,
    ...extra,
    pythonDeVenv(p.join(datos, 'piezas', 'python', 'venv'), platform),
    pythonDeVenv(p.join(datos, 'python', 'venv'), platform),
    pythonDeVenv(p.join(home, '.venv'), platform),
    ...carpetasHerramientas(c).map(d => p.join(d, nombreEjecutable(comando, platform))),
    platform === 'win32' ? '' : '/usr/bin/python3',
    comando
  ].filter(Boolean);
}

export function resolverPython(c, extra = []) {
  const { existe, platform } = ctx(c);
  const lista = candidatosPython(c, extra);
  return lista.find(x => rutas(platform).isAbsolute(x) && existe(x)) || lista.at(-1);
}

/**
 * Resolves an external binary: `TRAMA_<NAME>_BIN` override, the app's bundled
 * bin dir, the usual tool folders, then the bare name (left to PATH).
 */
export function resolverBinario(nombre, c) {
  const { platform, env, existe } = ctx(c);
  const p = rutas(platform);
  const clave = `TRAMA_${nombre.replace(/[^a-z0-9]/gi, '_').toUpperCase()}_BIN`;
  if (env[clave] && existe(env[clave])) return env[clave];
  const archivo = nombreEjecutable(nombre, platform);
  for (const dir of carpetasHerramientas(c)) {
    const candidato = p.join(dir, archivo);
    if (existe(candidato)) return candidato;
  }
  return archivo;
}

/**
 * Publishes the resolved ffmpeg/ffprobe as TRAMA_FFMPEG_BIN / TRAMA_FFPROBE_BIN so child
 * processes (Python scripts included) use the same binaries. A value the user set is kept.
 */
export function exportarBinarios(c) {
  const { env } = ctx(c);
  for (const nombre of ['ffmpeg', 'ffprobe']) {
    const clave = `TRAMA_${nombre.toUpperCase()}_BIN`;
    if (!env[clave]) env[clave] = resolverBinario(nombre, c);
  }
  return env;
}

/** Native command to open a file, folder or URL with the default app. */
export function comandoAbrir(destino, platform = process.platform) {
  if (platform === 'darwin') return ['open', [destino]];
  if (platform === 'win32') return ['cmd', ['/c', 'start', '""', destino]];
  return ['xdg-open', [destino]];
}
