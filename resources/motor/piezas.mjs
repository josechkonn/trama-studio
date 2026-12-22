/**
 * TRAMA Studio — downloadable pieces.
 *
 * The installer does not ship ffmpeg: on first run, if the system ffmpeg is missing or lacks
 * filters the app uses, a full static build is downloaded into `<appData>/bin` (the platform
 * layer looks there first). Builds come from their original publishers, pinned by URL and
 * sha256, so TRAMA never redistributes them:
 *   - Windows / Linux: FFmpeg-Builds month-end release (kept ~2 years, daily ones ~2 weeks).
 *   - macOS Apple Silicon: osxexperts.net 9.1. Its page lists a different sha256 than the file
 *     it serves; the hash pinned here is the one computed from the served file on 2026-11-27.
 *   - macOS Intel: evermeet.cx 9.1 (GPL, libx264/freetype/libass).
 *   - macOS mirrors: Martin Riedl's 9.1 static builds (GPL, freetype/x264); their hashes match the published .sha256.
 * Each build was checked to contain every filter and encoder in FILTROS_REQUERIDOS / CODIFICADORES_REQUERIDOS.
 */

import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, chmodSync, copyFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { appDataDir, binarioTar, carpetaRemotion, navegadoresSistema, nombreEjecutable, resolverBinario, rutaHeadlessShell } from './plataforma.mjs';

// Generous timeout: extracting the 185 MB Windows build on a slow disk can take minutes.
const ejecutarPorDefecto = (bin, args) => promisify(execFile)(bin, args, { timeout: 10 * 60 * 1000, maxBuffer: 8 * 1024 * 1024 });

/** Filters the motor, scripts and Python steps use (counted with grep on 2026-11-27). */
export const FILTROS_REQUERIDOS = [
  'drawtext', 'loudnorm', 'silencedetect', 'ebur128', 'xfade', 'overlay', 'apad', 'eq', 'vignette',
  'tpad', 'amix', 'sidechaincompress', 'showwaves', 'curves', 'afftdn', 'noise', 'fps', 'scale'
];
export const CODIFICADORES_REQUERIDOS = ['libx264', 'aac'];

const FFB = 'https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/autobuild-2026-10-31-12-59';
const AMBOS = ['ffmpeg', 'ffprobe'];
const RIEDL = 'https://ffmpeg.martin-riedl.de/download/macos';

export const MANIFIESTO_FFMPEG = {
  'darwin-arm64': [
    // osxexperts.net stopped resolving on 2026-12-08: Martin Riedl's 9.1 build as mirror.
    { url: 'https://www.osxexperts.net/ffmpeg91arm.zip', sha256: '2d645bb619ba294ae7a4f7a01aa251d549610bfdcd82c7ec03fc963afcb59d5a', contiene: ['ffmpeg'],
      alternativas: [{ url: `${RIEDL}/arm64/1795207104_9.1/ffmpeg.zip`, sha256: '1f66e9a690a7f1c9e60b012379f8869c11818d1797f45b21dbb2f2564ba61ae1' }] },
    { url: 'https://www.osxexperts.net/ffprobe91arm.zip', sha256: '32e8c86f5373dacdfddb30724342b11ef07dfdbfaa2f8062912e8d719f979c7e', contiene: ['ffprobe'],
      alternativas: [{ url: `${RIEDL}/arm64/1795207104_9.1/ffprobe.zip`, sha256: '6ef2df5f575042923a28537ab37adf936f28bf3e7b85de23a1447ed447ec1dbd' }] }
  ],
  'darwin-x64': [
    // evermeet rate-limits shared IPs (HTTP 429 seen on GitHub runners): osxexperts 8.0 Intel as mirror.
    { url: 'https://evermeet.cx/ffmpeg/ffmpeg-9.1.zip', sha256: '9962f7b3c01af9ac89673c91df9ef998343a280ac0857c295e2d2a301820598a', contiene: ['ffmpeg'],
      alternativas: [
        { url: `${RIEDL}/amd64/1795212433_9.1/ffmpeg.zip`, sha256: '35b3d82cccc2c1d644d49d15f5e57eb913a08ef68f798042c90eecec62c51f1e' },
        { url: 'https://www.osxexperts.net/ffmpeg80intel.zip', sha256: '2d24d22db78c87f394a5822867acd5c5dc5e762cd261a44bd26923f3a5af3e07' }
      ] },
    { url: 'https://evermeet.cx/ffmpeg/ffprobe-9.1.zip', sha256: 'fe81b028c213d6387a5c6b315692b3ceddcd31eb6dae55bbcae257a862573918', contiene: ['ffprobe'],
      alternativas: [
        { url: `${RIEDL}/amd64/1795212433_9.1/ffprobe.zip`, sha256: '41ca7b7cba7992e33f1da3f1bf54db8ec103a4d387b1bfac3162062e8b1074ad' },
        { url: 'https://www.osxexperts.net/ffprobe80intel.zip', sha256: '0b6576104a95c1b39d4939e2df86f8f7cf1d55287ff57da48777d94605d12feb' }
      ] }
  ],
  'win32-x64': [
    { url: `${FFB}/ffmpeg-n8.1.3-27-g8dca1586f4-win64-gpl-8.1.zip`, sha256: '401dffcf14c301082e1fc03b0bc876b92ea676bfc521fc56e80a1537d137034f', contiene: AMBOS }
  ],
  'win32-arm64': [
    { url: `${FFB}/ffmpeg-n8.1.3-27-g8dca1586f4-winarm64-gpl-8.1.zip`, sha256: '40029da82e02abf0d12491e23666e710b7a8943d13501594cf38e6135b95efba', contiene: AMBOS }
  ],
  'linux-x64': [
    { url: `${FFB}/ffmpeg-n8.1.3-27-g8dca1586f4-linux64-gpl-8.1.tar.xz`, sha256: '41e9c565594c390622cf968d82fa4135d9e9a11d06c1515644288cbc844e3380', contiene: AMBOS }
  ],
  'linux-arm64': [
    { url: `${FFB}/ffmpeg-n8.1.3-27-g8dca1586f4-linuxarm64-gpl-8.1.tar.xz`, sha256: 'a08c0ee6e1c4e02139344b303002dcc7c37cf125d639f1fbd15dabee40fcb525', contiene: AMBOS }
  ]
};

/** Does this ffmpeg have every filter and encoder TRAMA uses? */
export async function ffmpegCompleto(bin, { ejecutar = ejecutarPorDefecto } = {}) {
  let filtros, codificadores;
  try {
    filtros = (await ejecutar(bin, ['-hide_banner', '-filters'])).stdout || '';
    codificadores = (await ejecutar(bin, ['-hide_banner', '-encoders'])).stdout || '';
  } catch {
    return { ok: false, faltan: ['ffmpeg'] };
  }
  const tiene = (texto, nombre) => new RegExp(`(^|\\s)${nombre}(\\s|$)`, 'm').test(texto);
  const faltan = [
    ...FILTROS_REQUERIDOS.filter(f => !tiene(filtros, f)),
    ...CODIFICADORES_REQUERIDOS.filter(c => !tiene(codificadores, c))
  ];
  return { ok: faltan.length === 0, faltan };
}

/** Streams a URL to `destino`, verifying sha256. Writes to `<destino>.part` and renames only when valid. */
const REINTENTABLES = new Set([429, 502, 503, 504]);
const INTENTOS = 5;
/** Fewer than for a busy server: without internet each try already waits for the connection to time out. */
const INTENTOS_RED = 3;
const esperarMs = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** GET with retries on dropped connections, rate limits and transient server errors, honoring Retry-After (capped at 30 s). */
async function pedir(url, { fetchImpl, esperar }) {
  for (let intento = 1; ; intento++) {
    let res;
    try {
      res = await fetchImpl(url, { redirect: 'follow' });
    } catch (err) {
      if (intento >= INTENTOS_RED) throw new Error(`No se pudo descargar ${url} (${err.cause?.message || err.message})`, { cause: err });
      await esperar(2 ** intento * 1000);
      continue;
    }
    if (res.ok && res.body) return res;
    if (!REINTENTABLES.has(res.status) || intento >= INTENTOS) throw new Error(`No se pudo descargar ${url} (HTTP ${res.status})`);
    const segundos = Number(res.headers.get('retry-after'));
    await esperar(Math.min(30_000, Number.isFinite(segundos) && segundos > 0 ? segundos * 1000 : 2 ** intento * 1000));
  }
}

export async function descargar(url, destino, { sha256, onProgreso = () => {}, fetchImpl = fetch, esperar = esperarMs } = {}) {
  const parte = `${destino}.part`;
  const res = await pedir(url, { fetchImpl, esperar });
  const total = Number(res.headers.get('content-length')) || 0;
  const hash = createHash('sha256');
  const salida = createWriteStream(parte);
  let bajados = 0;
  try {
    for await (const trozo of res.body) {
      hash.update(trozo);
      bajados += trozo.length;
      if (!salida.write(trozo)) await new Promise(ok => salida.once('drain', ok));
      onProgreso({ url, bajados, total });
    }
    await new Promise((ok, mal) => salida.end(err => (err ? mal(err) : ok())));
    const obtenido = hash.digest('hex');
    if (sha256 && obtenido !== sha256) throw new Error(`sha256 no coincide para ${basename(url)}: ${obtenido}`);
    renameSync(parte, destino);
    return destino;
  } catch (err) {
    salida.destroy();
    rmSync(parte, { force: true });
    throw err;
  }
}

function buscarArchivo(dir, nombre) {
  for (const entrada of readdirSync(dir, { withFileTypes: true })) {
    if (entrada.name === '__MACOSX' || entrada.name.startsWith('._')) continue;
    const ruta = join(dir, entrada.name);
    if (entrada.isDirectory()) {
      const hallado = buscarArchivo(ruta, nombre);
      if (hallado) return hallado;
    } else if (entrada.name === nombre) {
      return ruta;
    }
  }
  return null;
}

/**
 * Downloads the pinned build for this OS into `dir`, checks it is complete, and publishes
 * TRAMA_FFMPEG_BIN / TRAMA_FFPROBE_BIN. An incomplete or tampered build is never installed.
 */
export async function instalarFfmpeg({
  dir = join(appDataDir(), 'bin'),
  plataforma = process.platform,
  clave = `${process.platform}-${process.arch}`,
  manifiesto = MANIFIESTO_FFMPEG,
  env = process.env,
  onProgreso = () => {},
  ejecutar = ejecutarPorDefecto,
  esperar = esperarMs
} = {}) {
  const piezas = manifiesto[clave];
  if (!piezas?.length) throw new Error(`No hay una versión de ffmpeg descargable para ${clave}. Instala ffmpeg en el sistema.`);
  const tmp = join(dir, '.descarga');
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  try {
    const listos = {};
    for (const [i, pieza] of piezas.entries()) {
      // The pinned source first, then its mirrors (each with its own pinned hash).
      let archivo, ultimoError;
      for (const fuente of [{ url: pieza.url, sha256: pieza.sha256 }, ...(pieza.alternativas || [])]) {
        const candidato = join(tmp, `pieza-${i}-${basename(new URL(fuente.url).pathname)}`);
        try {
          await descargar(fuente.url, candidato, { sha256: fuente.sha256, esperar, onProgreso: p => onProgreso({ ...p, pieza: i + 1, piezas: piezas.length }) });
          archivo = candidato;
          break;
        } catch (err) {
          ultimoError = err;
        }
      }
      if (!archivo) throw ultimoError;
      const destino = join(tmp, `x-${i}`);
      mkdirSync(destino);
      await ejecutar(binarioTar(), ['-xf', archivo, '-C', destino]);
      for (const nombre of pieza.contiene) {
        const hallado = buscarArchivo(destino, nombreEjecutable(nombre, plataforma));
        if (!hallado) throw new Error(`El paquete ${basename(archivo)} no trae ${nombre}.`);
        listos[nombre] = hallado;
      }
    }
    for (const ruta of Object.values(listos)) chmodSync(ruta, 0o755);
    const revision = await ffmpegCompleto(listos.ffmpeg, { ejecutar });
    if (!revision.ok) throw new Error(`La versión descargada de ffmpeg no trae: ${revision.faltan.join(', ')}.`);

    const instalados = {};
    for (const [nombre, ruta] of Object.entries(listos)) {
      const final = join(dir, nombreEjecutable(nombre, plataforma));
      rmSync(final, { force: true });
      try { renameSync(ruta, final); } catch { copyFileSync(ruta, final); }
      chmodSync(final, 0o755);
      instalados[nombre] = final;
    }
    writeFileSync(join(dir, 'ffmpeg.json'), JSON.stringify({ clave, piezas: piezas.map(p => ({ url: p.url, sha256: p.sha256 })), instalado: new Date().toISOString() }, null, 2));
    env.TRAMA_FFMPEG_BIN = instalados.ffmpeg;
    env.TRAMA_FFPROBE_BIN = instalados.ffprobe;
    return instalados;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** Keeps a complete ffmpeg already on the machine; otherwise downloads the pinned one. */
export async function asegurarFfmpeg({
  actual = process.env.TRAMA_FFMPEG_BIN || resolverBinario('ffmpeg'),
  comprobar = ffmpegCompleto,
  instalar = instalarFfmpeg,
  ...opciones
} = {}) {
  const revision = await comprobar(actual);
  if (revision.ok) return { origen: 'sistema', ffmpeg: actual, descargado: false };
  const instalados = await instalar(opciones);
  return { origen: 'descarga', ...instalados, descargado: true, faltabanEnSistema: revision.faltan };
}

/** Quick status for the UI: which ffmpeg is in use, whether it is complete, and whether one was downloaded. */
export async function estadoFfmpeg({ dir = join(appDataDir(), 'bin'), actual = process.env.TRAMA_FFMPEG_BIN || resolverBinario('ffmpeg') } = {}) {
  const revision = await ffmpegCompleto(actual);
  const descargado = existsSync(join(dir, 'ffmpeg.json')) && existsSync(join(dir, nombreEjecutable('ffmpeg')));
  let tamano = 0;
  try { tamano = statSync(actual).size; } catch {}
  return { ffmpeg: actual, completo: revision.ok, faltan: revision.faltan, descargado, tamano };
}

// Runs inside the child process: Remotion resolves its download folder from process.cwd().
const SCRIPT_NAVEGADOR = `
const renderer = require(process.env.TRAMA_REMOTION_RENDERER);
renderer.ensureBrowser({
  chromeMode: 'headless-shell',
  logLevel: 'error',
  onBrowserDownload: () => ({
    version: null,
    onProgress: (p) => console.log('PROGRESO ' + JSON.stringify({ bajados: p.downloadedBytes, total: p.totalSizeInBytes }))
  })
}).then(
  (estado) => console.log('FIN ' + JSON.stringify(estado)),
  (err) => { console.log('ERROR ' + JSON.stringify(String(err && err.message || err))); process.exit(1); }
);
`;

/**
 * Downloads Remotion's headless Chrome into `<base>/node_modules/.remotion` (app data, always writable),
 * using the renderer of the bundled video runtime. Inside Electron it runs on Electron's own Node.
 */
export function instalarNavegadorRender({ runtimeDir, base = carpetaRemotion(), nodo = process.execPath, onProgreso = () => {} } = {}) {
  const renderer = runtimeDir ? resolve(runtimeDir, 'node_modules', '@remotion', 'renderer') : '';
  if (!renderer || !existsSync(join(renderer, 'package.json'))) {
    return Promise.reject(new Error(`No encontré el runtime de video (${runtimeDir || 'sin ruta'}) para descargar Chrome.`));
  }
  mkdirSync(base, { recursive: true });
  const ancla = join(base, 'package.json');
  if (!existsSync(ancla)) writeFileSync(ancla, JSON.stringify({ name: 'trama-piezas-remotion', private: true }, null, 2));
  return new Promise((ok, mal) => {
    const hijo = spawn(nodo, ['-e', SCRIPT_NAVEGADOR], {
      cwd: base,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', TRAMA_REMOTION_RENDERER: renderer },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let resto = '', error = null, fin = null, stderr = '';
    hijo.stdout.on('data', (trozo) => {
      resto += trozo;
      const lineas = resto.split('\n');
      resto = lineas.pop();
      for (const linea of lineas) {
        if (linea.startsWith('PROGRESO ')) onProgreso(JSON.parse(linea.slice(9)));
        else if (linea.startsWith('FIN ')) fin = JSON.parse(linea.slice(4));
        else if (linea.startsWith('ERROR ')) error = JSON.parse(linea.slice(6));
      }
    });
    hijo.stderr.on('data', (t) => { stderr = (stderr + t).slice(-2000); });
    hijo.on('error', mal);
    hijo.on('close', (codigo) => {
      if (codigo === 0 && fin?.path && existsSync(fin.path)) return ok({ ruta: fin.path, tipo: fin.type });
      mal(new Error(`No se pudo descargar Chrome para renderizar: ${error || stderr.trim() || `código ${codigo}`}`));
    });
  });
}

/** Status of the browser used for renders: an installed Chromium browser, or the downloaded headless Chrome. */
export function estadoNavegadorRender() {
  const sistema = buscarNavegadorSistema();
  const shell = rutaHeadlessShell();
  const descargado = existsSync(shell) ? shell : null;
  return { ruta: sistema || descargado, sistema, descargado, necesitaDescarga: !sistema && !descargado };
}

/** Keeps an installed browser or a previous download; downloads Remotion's headless Chrome only when there is none. */
export async function asegurarNavegadorRender({
  buscar = buscarNavegadorSistema,
  descargado = () => (existsSync(rutaHeadlessShell()) ? rutaHeadlessShell() : null),
  instalar = instalarNavegadorRender,
  ...opciones
} = {}) {
  const sistema = buscar();
  if (sistema) return { origen: 'sistema', ruta: sistema, descargado: false };
  const previo = descargado();
  if (previo) return { origen: 'descarga', ruta: previo, descargado: false };
  const { ruta } = await instalar(opciones);
  return { origen: 'descarga', ruta, descargado: true };
}

function buscarNavegadorSistema() {
  return [process.env.TRAMA_CHROME, ...navegadoresSistema()].filter(Boolean).find((p) => existsSync(p)) || null;
}
