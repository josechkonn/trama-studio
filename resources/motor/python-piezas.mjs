/**
 * TRAMA Studio — Python on demand.
 *
 * The installer does not ship Python. If the Python TRAMA finds (TRAMA_PYTHON_BIN, app venvs,
 * the user's) already imports what a feature needs, it is used as is. Otherwise TRAMA downloads
 * its own python-build-standalone 3.12 into `<appData>/piezas/python/3.12.16` and installs the
 * pinned package group there. It never runs pip on a Python it did not install.
 *
 * Groups (first run installs only `nucleo`; the rest install the first time their feature runs):
 *   nucleo        numpy, scipy, Pillow                   — sound mix, checks, measuring (pythonConNumpy)
 *   voz           pedalboard, pyloudnorm, soundfile, noisereduce — studio voice cleanup (mejorar_voz.py)
 *   estilo        opencv-python-headless                — Flujo style audit (medir-estilo.py)
 *   transcripcion onnx-asr, onnxruntime, huggingface_hub — Parakeet transcription
 *   recorte       rembg, onnxruntime                    — cutouts and stickers
 *   alineador     torch, torchaudio, whisperx, transformers — forced aligner / Whisper (CPU torch on Linux)
 * Versions are the ones already running with this code on the development Mac (2026-11-27).
 * Availability comes from a pip dry-run with --only-binary=:all: per platform on the same date.
 */

import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import path from 'node:path';
import { promisify } from 'node:util';
import { VERSION_PYTHON, appDataDir, binarioTar, resolverPython } from './plataforma.mjs';
import { descargar } from './piezas.mjs';

const ejecutarPorDefecto = (bin, args) => promisify(execFile)(bin, args, { timeout: 60 * 60 * 1000, maxBuffer: 32 * 1024 * 1024 });

export { VERSION_PYTHON };
const PBS = 'https://github.com/astral-sh/python-build-standalone/releases/download/20261124/cpython-3.12.16+20261124';
const build = (triple, sha256) => ({ url: `${PBS}-${triple}-install_only_stripped.tar.gz`, sha256 });

export const MANIFIESTO_PYTHON = {
  'darwin-arm64': build('aarch64-apple-darwin', '9d6d9d0d85feda3f9cb4eb3e048f0fed21ed280feda087927eaa4fbc7124826f'),
  'darwin-x64': build('x86_64-apple-darwin', '6d7ef4efa1adf65f312e6e865040ce03ef8a4bd7e1b45415193295c9ffc0dbdd'),
  'win32-x64': build('x86_64-pc-windows-msvc', '96694b50dcfde13d56e40346ddaa552a9cd650290e9b933cecf83c1d82226960'),
  'win32-arm64': build('aarch64-pc-windows-msvc', '005f88ec67b0821df5e90406b561c7698a9fba8387c1e5298a862b6639ad65b9'),
  'linux-x64': build('x86_64-unknown-linux-gnu', '7e1adaea26c959d13aa1120be1ae62a1ea1bb52adcb382679fffe9217e22adff'),
  'linux-arm64': build('aarch64-unknown-linux-gnu', '518e24b37e356775d82d5609cd9d48e27e211381a39ae416381ba696bf76c25c')
};

const TORCH_CPU = 'https://download.pytorch.org/whl/cpu';

export const GRUPOS_PYTHON = {
  nucleo: { paquetes: ['numpy==2.5.4', 'scipy==1.18.1', 'pillow==13.0.0'], modulos: ['numpy', 'scipy', 'PIL'] },
  voz: { paquetes: ['pedalboard==0.9.26', 'pyloudnorm==0.2.0', 'soundfile==0.14.0', 'noisereduce==3.0.3'], modulos: ['pedalboard', 'pyloudnorm', 'soundfile', 'noisereduce'], sinRuedas: ['win32-arm64'] },
  estilo: { paquetes: ['opencv-python-headless==5.0.0.93'], modulos: ['cv2'], sinRuedas: ['darwin-x64', 'win32-arm64'] },
  // onnx-asr leaves onnxruntime as an optional extra, so it is pinned here (no macOS Intel wheel for 1.31.1).
  transcripcion: { paquetes: ['onnx-asr==0.12.0', 'onnxruntime==1.31.1', 'huggingface_hub==0.36.2'], modulos: ['onnx_asr', 'onnxruntime', 'huggingface_hub'], sinRuedas: ['darwin-x64'] },
  recorte: { paquetes: ['rembg==2.0.87', 'onnxruntime==1.31.1'], modulos: ['rembg', 'onnxruntime'], sinRuedas: ['darwin-x64'] },
  alineador: {
    paquetes: ['torch==2.8.0', 'torchaudio==2.8.0', 'whisperx==3.8.6', 'transformers==4.57.6'],
    modulos: ['torch', 'torchaudio', 'whisperx', 'transformers'],
    sinRuedas: ['darwin-x64', 'win32-arm64', 'linux-arm64'],
    // PyPI's Linux torch pulls CUDA libraries (GBs); the CPU build is enough for alignment.
    linux: { paquetes: ['torch==2.8.0+cpu', 'torchaudio==2.8.0+cpu', 'whisperx==3.8.6', 'transformers==4.57.6'], extra: ['--extra-index-url', TORCH_CPU] }
  }
};

const claveActual = () => `${process.platform}-${process.arch}`;

export function grupoDisponible(grupo, clave = claveActual()) {
  const g = GRUPOS_PYTHON[grupo];
  return Boolean(g) && !(g.sinRuedas || []).includes(clave);
}

/** pip arguments for a group on a platform: pinned versions, binary wheels only. */
export function argsPip(grupo, clave = claveActual()) {
  const g = GRUPOS_PYTHON[grupo];
  if (!g) throw new Error(`Grupo de Python desconocido: ${grupo}`);
  const variante = clave.startsWith('linux-') && g.linux ? g.linux : { paquetes: g.paquetes, extra: [] };
  return ['--disable-pip-version-check', '--no-warn-script-location', '--only-binary=:all:', ...variante.extra, ...variante.paquetes];
}

export async function tieneModulos(python, modulos, { ejecutar = ejecutarPorDefecto } = {}) {
  try {
    await ejecutar(python, ['-c', `import ${modulos.join(', ')}`]);
    return true;
  } catch {
    return false;
  }
}

export const carpetaPython = () => join(appDataDir(), 'piezas', 'python', VERSION_PYTHON);

export function pythonStandalone(dir = carpetaPython(), plataforma = process.platform) {
  const p = plataforma === 'win32' ? path.win32 : path.posix;
  return plataforma === 'win32' ? p.join(dir, 'python', 'python.exe') : p.join(dir, 'python', 'bin', 'python3');
}

/** Downloads and extracts TRAMA's own Python into `<dir>/python`. */
export async function instalarPython({
  dir = carpetaPython(),
  clave = claveActual(),
  manifiesto = MANIFIESTO_PYTHON,
  plataforma = process.platform,
  onProgreso = () => {},
  ejecutar = ejecutarPorDefecto
} = {}) {
  const pieza = manifiesto[clave];
  if (!pieza) throw new Error(`No hay un Python descargable para ${clave}.`);
  const tmp = join(dir, '.descarga');
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  try {
    const archivo = join(tmp, 'python.tar.gz');
    await descargar(pieza.url, archivo, { sha256: pieza.sha256, onProgreso: (p) => onProgreso({ fase: 'python', ...p }) });
    await ejecutar(binarioTar(), ['-xzf', archivo, '-C', tmp]);
    const extraido = join(tmp, 'python');
    if (!existsSync(pythonStandalone(tmp, plataforma))) throw new Error('El paquete de Python no trae el intérprete esperado.');
    rmSync(join(dir, 'python'), { recursive: true, force: true });
    renameSync(extraido, join(dir, 'python'));
    return pythonStandalone(dir, plataforma);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** Installs one pinned group with pip into TRAMA's own Python, then checks that it imports. */
export async function instalarGrupoPython(grupo, { python = pythonStandalone(), clave = claveActual(), ejecutar = ejecutarPorDefecto, onProgreso = () => {} } = {}) {
  if (!grupoDisponible(grupo, clave)) throw new Error(`El grupo «${grupo}» no está disponible en este equipo (${clave}).`);
  onProgreso({ fase: 'pip', grupo });
  await ejecutar(python, ['-m', 'pip', 'install', ...argsPip(grupo, clave)]);
  const { modulos } = GRUPOS_PYTHON[grupo];
  await ejecutar(python, ['-c', `import ${modulos.join(', ')}`]);
}

/**
 * Makes sure a Python with the requested groups exists. Keeps the current one when it already has
 * them; otherwise installs TRAMA's own Python (once) and the missing groups into it, and publishes
 * it as TRAMA_PYTHON_BIN.
 */
export async function asegurarPython({
  grupos = ['nucleo'],
  actual = process.env.TRAMA_PYTHON_BIN || resolverPython(),
  clave = claveActual(),
  dir = carpetaPython(),
  plataforma = process.platform,
  env = process.env,
  onProgreso = () => {},
  tiene = (py, modulos) => tieneModulos(py, modulos),
  existe = existsSync,
  instalarPy = (o) => instalarPython(o),
  instalarGrupo = (g, o) => instalarGrupoPython(g, o)
} = {}) {
  // Every group builds on the core.
  const pedidos = [...new Set(['nucleo', ...grupos])];
  const noDisponible = pedidos.find((g) => !grupoDisponible(g, clave));
  if (noDisponible) throw new Error(`El grupo «${noDisponible}» no está disponible en este equipo (${clave}).`);

  const modulos = pedidos.flatMap((g) => GRUPOS_PYTHON[g].modulos);
  if (actual && (await tiene(actual, modulos))) return { origen: 'sistema', python: actual, instalados: [] };

  const propio = pythonStandalone(dir, plataforma);
  const python = existe(propio) ? propio : await instalarPy({ dir, clave, plataforma, onProgreso });
  const instalados = [];
  for (const grupo of pedidos) {
    if (await tiene(python, GRUPOS_PYTHON[grupo].modulos)) continue;
    await instalarGrupo(grupo, { python, clave, onProgreso });
    instalados.push(grupo);
  }
  env.TRAMA_PYTHON_BIN = python;
  return { origen: 'descarga', python, instalados };
}

/** Groups that provide these Python import names (e.g. cv2 → estilo). */
export function gruposParaModulos(modulos) {
  const grupos = new Set();
  for (const modulo of modulos) {
    const grupo = Object.entries(GRUPOS_PYTHON).find(([, g]) => g.modulos.includes(modulo))?.[0];
    if (!grupo) throw new Error(`Ningún grupo de Python instala el módulo ${modulo}.`);
    grupos.add(grupo);
  }
  return [...grupos];
}

/** For the UI: the Python in use and, per group, whether it is available on this PC and already importable. */
export async function estadoPython({
  python = process.env.TRAMA_PYTHON_BIN || resolverPython(),
  clave = claveActual(),
  tiene = tieneModulos,
  // Groups whose feature runs with other interpreters too (transcription looks in piezas/python/<version>).
  pythonsDeGrupo = {
    transcripcion: () => import('./medicion.mjs').then((m) => m.findTranscriptionPython()),
    // transcribir.py loads the aligner (torch/whisperx) in the same interpreter as transcription.
    alineador: () => import('./medicion.mjs').then((m) => m.findTranscriptionPython())
  }
} = {}) {
  const entradas = await Promise.all(Object.entries(GRUPOS_PYTHON).map(async ([nombre, g]) => {
    const disponible = grupoDisponible(nombre, clave);
    if (!disponible) return [nombre, { disponible, instalado: false }];
    const candidatos = [python, ...((await pythonsDeGrupo[nombre]?.()) || [])];
    let instalado = false;
    for (const py of candidatos) if (!instalado && (await tiene(py, g.modulos))) instalado = true;
    return [nombre, { disponible, instalado }];
  }));
  return { python, propio: python === pythonStandalone(), grupos: Object.fromEntries(entradas) };
}

// Runs in the processes folder, where `modelos_voz` (versions, addresses and sizes) can be imported.
// Downloads the models named in TRAMA_MODELOS_BAJAR one after another, printing `PROGRESO <bytes> <total>` every second.
const SCRIPT_MODELOS = `
import os, threading
from modelos_voz import MODELOS

carpeta, fallos = os.environ["TRAMA_MODELOS"], []

def bajar(modelo):
    try:
        modelo.bajar(carpeta)
    except BaseException as error:
        fallos.append(error)

for nombre in os.environ["TRAMA_MODELOS_BAJAR"].split(","):
    modelo = MODELOS[nombre]
    if modelo.listo(carpeta):
        continue
    if os.environ.get("TRAMA_BORRAR_PARCIALES"):
        modelo.borrar_parciales(carpeta)
    hilo = threading.Thread(target=bajar, args=(modelo,), daemon=True)
    hilo.start()
    while hilo.is_alive():
        print("PROGRESO", modelo.bajados(carpeta), modelo.tamano(), modelo.en_disco(carpeta), flush=True)
        hilo.join(1)
    if fallos:
        raise fallos[0]
    print("PROGRESO", modelo.tamano(), modelo.tamano(), flush=True)
`;

/** Runs a process, handing each stdout line to `onLinea`; rejects with the stderr tail on failure. */
function ejecutarConLineas(bin, args, { cwd, env, onLinea = () => {}, timeout = 60 * 60 * 1000, signal } = {}) {
  return new Promise((ok, mal) => {
    const hijo = spawn(bin, args, { cwd, env, signal, stdio: ['ignore', 'pipe', 'pipe'] });
    const limite = setTimeout(() => hijo.kill(), timeout);
    let resto = '', stdout = '', stderr = '';
    hijo.stdout.on('data', (trozo) => {
      stdout += trozo;
      resto += trozo;
      const lineas = resto.split('\n');
      resto = lineas.pop();
      lineas.forEach((l) => onLinea(l.trim()));
    });
    hijo.stderr.on('data', (t) => { stderr = (stderr + t).slice(-4000); });
    hijo.on('error', (e) => { clearTimeout(limite); mal(e); });
    hijo.on('close', (codigo) => {
      clearTimeout(limite);
      if (resto) onLinea(resto.trim());
      codigo === 0 ? ok({ stdout }) : mal(new Error(stderr.trim().split('\n').pop() || `código ${codigo}`));
    });
  });
}

/**
 * Downloads the voice models. When the connection drops, Hugging Face's fast downloader (xet) can wait forever: with no
 * new bytes for `sinAvance` ms it is stopped and the download goes on over plain HTTP. That one is not watched: it has
 * its own timeouts and writes every 10 MB, so a slow connection would look stopped. The partial files are dropped in
 * between, because the fast downloader does not write them in order.
 */
export async function bajarModelos({ python, procesosDir, carpeta, nombres, onProgreso = () => {}, ejecutar = ejecutarConLineas, sinAvance = 120_000 }) {
  const corte = new AbortController();
  let enDisco = -1, reloj;
  const vigilar = () => { clearTimeout(reloj); reloj = setTimeout(() => corte.abort(), sinAvance); };
  const bajar = (extra, signal) => ejecutar(python, ['-E', '-s', '-c', SCRIPT_MODELOS], {
    cwd: procesosDir,
    signal,
    timeout: 6 * 60 * 60 * 1000,
    env: { ...process.env, TRAMA_MODELOS: carpeta, TRAMA_MODELOS_BAJAR: nombres.join(','), HF_HUB_DISABLE_TELEMETRY: '1', ...extra },
    onLinea: (linea) => {
      const m = linea.match(/^PROGRESO (\d+) (\d+)(?: (\d+))?$/);
      if (!m) return;
      const ahora = Number(m[3] ?? m[1]);
      if (signal && ahora !== enDisco) { enDisco = ahora; vigilar(); }
      onProgreso({ fase: 'modelos', bajados: Number(m[1]), total: Number(m[2]) });
    }
  });
  vigilar();
  try {
    return await bajar({}, corte.signal);
  } catch (e) {
    if (!corte.signal.aborted) throw e;
    return await bajar({ HF_HUB_DISABLE_XET: '1', TRAMA_BORRAR_PARCIALES: '1' });
  } finally { clearTimeout(reloj); }
}

/**
 * Transcription on first use: a Python with onnx_asr (an existing one, or TRAMA's own with the
 * `transcripcion` group) and the Parakeet model (~640 MB, pinned revision) in the models folder.
 * Parakeet runs without torch, so the aligner group is not needed.
 */
export async function asegurarTranscripcion({
  procesosDir,
  modelos,
  onProgreso = () => {},
  buscarPythons,
  tiene = (py, modulos) => tieneModulos(py, modulos),
  asegurarPy = (o) => asegurarPython(o),
  ejecutar = ejecutarConLineas
} = {}) {
  const medicion = await import('./medicion.mjs');
  const candidatos = (buscarPythons || medicion.findTranscriptionPython)();
  let python = null;
  for (const py of candidatos) {
    if (await tiene(py, GRUPOS_PYTHON.transcripcion.modulos)) { python = py; break; }
  }
  if (!python) python = (await asegurarPy({ grupos: ['transcripcion'], onProgreso })).python;

  const carpeta = modelos || medicion.findModelsDir() || join(appDataDir(), 'modelos');
  onProgreso({ fase: 'modelos', modelo: 'parakeet' });
  await bajarModelos({ python, procesosDir, carpeta, nombres: ['parakeet'], onProgreso, ejecutar });
  return { python, modelos: carpeta };
}

/**
 * Whisper on demand (a style with voz.transcripcion = whisper): TRAMA's Python with the transcription and aligner
 * groups (torch + whisperx), Whisper large-v3-turbo (~1.6 GB) and the Spanish aligner in the models folder.
 */
export async function asegurarWhisper({
  procesosDir,
  modelos,
  onProgreso = () => {},
  asegurarPy = (o) => asegurarPython(o),
  ejecutar = ejecutarConLineas
} = {}) {
  const { python } = await asegurarPy({ grupos: ['transcripcion', 'alineador'], onProgreso });
  const medicion = await import('./medicion.mjs');
  const carpeta = modelos || medicion.findModelsDir() || join(appDataDir(), 'modelos');
  onProgreso({ fase: 'modelos', modelo: 'whisper' });
  await bajarModelos({ python, procesosDir, carpeta, nombres: ['whisper', 'voxpopuli-es'], onProgreso, ejecutar });
  return { python, modelos: carpeta };
}

/** For the setup screen: transcription is ready when a Python with onnx_asr and the Parakeet folder exist. */
export async function estadoTranscripcion({
  clave = claveActual(),
  buscarPythons,
  tiene = (py, modulos) => tieneModulos(py, modulos),
  carpetaModelos
} = {}) {
  if (!grupoDisponible('transcripcion', clave)) return { disponible: false, python: null, modelos: null, listo: false };
  const medicion = (buscarPythons && carpetaModelos) ? null : await import('./medicion.mjs');
  let python = null;
  for (const py of (buscarPythons || medicion.findTranscriptionPython)()) {
    if (await tiene(py, GRUPOS_PYTHON.transcripcion.modulos)) { python = py; break; }
  }
  const modelos = (carpetaModelos || medicion.findModelsDir)() || null;
  return { disponible: true, python, modelos, listo: Boolean(python && modelos) };
}
