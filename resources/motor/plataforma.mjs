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

import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const APP_NAME = 'TRAMA Studio';
/** Version of TRAMA's own downloadable Python (python-piezas.mjs installs it). */
export const VERSION_PYTHON = '3.12.16';

/**
 * Type for fs.symlink when linking a folder. Windows only lets admins (or Developer Mode) create symlinks
 * (EPERM otherwise); a junction needs no privileges and works the same for an absolute local folder.
 */
export function tipoEnlaceCarpeta(c) {
  return ctx(c).platform === 'win32' ? 'junction' : 'dir';
}

/**
 * Path of a packaged file as an external program must receive it. Only Electron can read inside app.asar: Python,
 * ffmpeg or an agent need the real file in app.asar.unpacked (`asarUnpack`). Accepts Windows and POSIX separators.
 */
export function fueraDelAsar(ruta) {
  return String(ruta).replace(/app\.asar(?=[\\/]|$)/, 'app.asar.unpacked');
}

function ctx(c = {}) {
  return {
    platform: c.platform || process.platform,
    arch: c.arch || process.arch,
    env: c.env || process.env,
    home: c.home || os.homedir(),
    binDir: c.binDir ?? process.env.TRAMA_BIN_DIR ?? '',
    existe: c.existe || existsSync,
    volumenes: c.volumenes || volumenesDelSistema
  };
}

/** Disks mounted under /Volumes, without the boot disk alias (it points back to /). */
function volumenesDelSistema() {
  try {
    return readdirSync('/Volumes').filter(v => {
      try { return realpathSync(path.posix.join('/Volumes', v)) !== '/'; } catch { return false; }
    });
  } catch { return []; }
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
  // The app's own bin folder (downloaded ffmpeg, deep-filter) unless TRAMA_BIN_DIR / binDir points elsewhere.
  const propias = [binDir || p.join(appDataDir(c), 'bin')];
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
    platform === 'win32'
      ? p.join(datos, 'piezas', 'python', VERSION_PYTHON, 'python', 'python.exe')
      : p.join(datos, 'piezas', 'python', VERSION_PYTHON, 'python', 'bin', 'python3'),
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
  // Python scripts print UTF-8 (✔, ✘, accents); Windows consoles default to cp1252 and would crash.
  if (env.PYTHONUTF8 === undefined) env.PYTHONUTF8 = '1';
  return env;
}

function nodeEnPath(c, ignorar) {
  const { platform, env, existe } = ctx(c);
  const p = rutas(platform);
  return String(env.PATH || '').split(p.delimiter)
    .filter(d => d && d !== ignorar)
    .some(d => existe(p.join(d, nombreEjecutable('node', platform))));
}

/**
 * Command shims for the AI agent's shell. The studio's instructions run `node …` and `python3 …`:
 * without Node installed, `node` runs the app's own Electron as Node; on Windows, where Python is
 * only `python` (or the Store stub), `python3` points to the resolved Python.
 * Returns { fileName: content }.
 */
export function atajosAgente(c, { nodo = process.execPath, python = resolverPython(c), dir = '' } = {}) {
  const { platform } = ctx(c);
  const atajos = {};
  if (!nodeEnPath(c, dir)) {
    atajos.node = `#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec "${nodo}" "$@"\n`;
    if (platform === 'win32') atajos['node.cmd'] = `@echo off\r\nset ELECTRON_RUN_AS_NODE=1\r\n"${nodo}" %*\r\n`;
  }
  if (platform === 'win32' && rutas(platform).isAbsolute(python)) {
    atajos.python3 = `#!/bin/sh\nexec "${python}" "$@"\n`;
    atajos['python3.cmd'] = `@"${python}" %*\r\n`;
  }
  return atajos;
}

/** Writes the agent shims into <appData>/atajos, removes stale ones and puts that folder first in PATH. */
export function prepararAtajosAgente(c, opciones = {}) {
  const { platform, env } = ctx(c);
  const dir = opciones.dir || rutas(platform).join(appDataDir(c), 'atajos');
  const atajos = atajosAgente(c, { ...opciones, dir });
  mkdirSync(dir, { recursive: true });
  for (const nombre of ['node', 'node.cmd', 'python3', 'python3.cmd']) {
    const destino = path.join(dir, nombre);
    if (atajos[nombre] === undefined) rmSync(destino, { force: true });
    else writeFileSync(destino, atajos[nombre], { mode: 0o755 });
  }
  const sep = rutas(platform).delimiter;
  const actuales = String(env.PATH || '').split(sep).filter(d => d && d !== dir);
  env.PATH = [dir, ...actuales].join(sep);
  return dir;
}

/** Mounted disks (macOS /Volumes/*); empty elsewhere. */
export function volumenesMontados(c) {
  const { platform, volumenes } = ctx(c);
  return platform === 'darwin' ? volumenes().map(v => path.posix.join('/Volumes', v)) : [];
}

/** Every Applications folder on macOS: system, user and each mounted disk. Empty elsewhere. */
export function carpetasAplicacionesMac(c) {
  const { platform, home } = ctx(c);
  if (platform !== 'darwin') return [];
  return ['/Applications', path.posix.join(home, 'Applications'), ...volumenesMontados(c).map(v => path.posix.join(v, 'Applications'))];
}

const APPS_MAC = [
  ['Google Chrome', 'Google Chrome'],
  ['Microsoft Edge', 'Microsoft Edge'],
  ['Brave Browser', 'Brave Browser'],
  ['Chromium', 'Chromium']
];

/** Installed Chromium-family browsers (for visible logins and CDP), in preference order. */
export function navegadoresSistema(c) {
  const { platform, env, home } = ctx(c);
  const p = rutas(platform);
  if (platform === 'darwin') {
    const carpetas = carpetasAplicacionesMac(c);
    return APPS_MAC.flatMap(([app, exe]) => carpetas.map(dir => p.join(dir, `${app}.app`, 'Contents', 'MacOS', exe)));
  }
  if (platform === 'win32') {
    const raices = [env.ProgramFiles || 'C:\\Program Files', env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', env.LOCALAPPDATA || p.join(home, 'AppData', 'Local')];
    const apps = [
      ['Google', 'Chrome', 'Application', 'chrome.exe'],
      ['Microsoft', 'Edge', 'Application', 'msedge.exe'],
      ['BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe']
    ];
    return apps.flatMap(partes => raices.map(r => p.join(r, ...partes)));
  }
  return [
    '/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium',
    '/opt/microsoft/msedge/msedge', '/usr/bin/microsoft-edge', '/usr/bin/brave-browser'
  ];
}

/** Folder whose package.json makes Remotion download its Chrome into `<it>/node_modules/.remotion` (writable app data). */
export function carpetaRemotion(c) {
  const { platform } = ctx(c);
  return rutas(platform).join(appDataDir(c), 'piezas', 'remotion');
}

/** Remotion's platform names for its Chrome downloads. */
export function plataformaRemotion(c) {
  const { platform, arch } = ctx(c);
  if (platform === 'darwin') return arch === 'arm64' ? 'mac-arm64' : 'mac-x64';
  if (platform === 'win32') return 'win64';
  return arch === 'arm64' ? 'linux-arm64' : 'linux64';
}

/** Path of the headless Chrome Remotion downloads into carpetaRemotion(), mirroring its BrowserFetcher layout. */
export function rutaHeadlessShell(c) {
  const { platform, existe } = ctx(c);
  const p = rutas(platform);
  const plat = plataformaRemotion(c);
  const carpeta = p.join(carpetaRemotion(c), 'node_modules', '.remotion', 'chrome-headless-shell', plat, `chrome-headless-shell-${plat}`);
  const parcheada = p.join(carpeta, 'headless_shell');
  if (existe(parcheada)) return parcheada;
  return p.join(carpeta, platform === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell');
}

/** Browsers for renders and captures: override, installed ones, then the downloaded headless Chrome. */
export function candidatosNavegador(c) {
  const { env } = ctx(c);
  return [env.TRAMA_CHROME, ...navegadoresSistema(c), rutaHeadlessShell(c)].filter(Boolean);
}

export function buscarNavegador(c) {
  const { existe } = ctx(c);
  return candidatosNavegador(c).find(x => existe(x)) || null;
}

function puertoValido(puerto) {
  const n = Number(puerto);
  if (typeof puerto === 'string' && !/^\d+$/.test(puerto)) throw new Error(`Puerto inválido: ${puerto}`);
  if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error(`Puerto inválido: ${puerto}`);
  return n;
}

/** Command that kills whatever process listens on a local TCP port. */
export function comandoLiberarPuerto(puerto, platform = process.platform) {
  const n = puertoValido(puerto);
  if (platform === 'win32') {
    return ['powershell', ['-NoProfile', '-NonInteractive', '-Command',
      `Get-NetTCPConnection -LocalPort ${n} -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }`]];
  }
  return ['sh', ['-c', `lsof -ti:${n} | xargs kill -9`]];
}

export function liberarPuerto(puerto) {
  const [cmd, args] = comandoLiberarPuerto(puerto);
  try { execFileSync(cmd, args, { stdio: 'ignore', timeout: 10_000 }); } catch {}
}

/** Command that prints the PIDs (one per line) of processes whose command line contains `patron`. */
export function comandoBuscarProcesos(patron, platform = process.platform) {
  if (platform === 'win32') {
    const seguro = String(patron).replace(/'/g, "''");
    return ['powershell', ['-NoProfile', '-NonInteractive', '-Command',
      `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${seguro}') } | ForEach-Object { $_.ProcessId }`]];
  }
  return ['pgrep', ['-f', String(patron)]];
}

/** Native command to open a file, folder or URL with the default app. */
export function comandoAbrir(destino, platform = process.platform) {
  if (platform === 'darwin') return ['open', [destino]];
  // explorer, not `cmd /c start`: cmd would split URLs at '&'.
  if (platform === 'win32') return ['explorer', [destino]];
  return ['xdg-open', [destino]];
}

/**
 * Opens a file, folder or URL with the default app. Rejects only when the opener cannot start;
 * Windows `explorer` exits with 1 even on success, so its exit code is ignored.
 */
export function abrir(destino, platform = process.platform) {
  const [cmd, args] = comandoAbrir(String(destino), platform);
  return new Promise((ok, mal) => {
    execFile(cmd, args, (err) => {
      if (err && (err.code === 'ENOENT' || platform !== 'win32')) return mal(err);
      ok();
    });
  });
}

/**
 * tar to extract downloads. On Windows, the system bsdtar (System32\tar.exe) reads .zip and
 * understands C:\ paths; Git's GNU tar, often first on PATH, does neither.
 */
export function binarioTar(c) {
  const { platform, env } = ctx(c);
  if (platform !== 'win32') return 'tar';
  return path.win32.join(env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
}
