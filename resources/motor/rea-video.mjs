// Adaptador aislado para JuneYaooo/rea-video (Apache-2.0), ejecutado 100% tal cual upstream
// dentro de su propio venv (<appDataDir>/piezas/venvs/rea-video) sobre el Python standalone de TRAMA.
// Evita conflictos con opencv-python-headless==5.0.0.93 del entorno compartido.
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { appDataDir, prepararPath } from './plataforma.mjs';
import { asegurarPython, pythonStandalone } from './python-piezas.mjs';

const execFileAsync = promisify(execFile);

export const REPO_REA_VIDEO = 'https://github.com/JuneYaooo/rea-video/archive/refs/heads/main.zip';
export const PESO_ESTIMADO_MB = 420;

export function carpetaVenvReaVideo(baseDir = appDataDir()) {
  return join(baseDir, 'piezas', 'venvs', 'rea-video');
}

export function carpetaModelosReaVideo(baseDir = appDataDir()) {
  return join(baseDir, 'piezas', 'modelos', 'rea-video');
}

export function binarioReaVideo(venvDir = carpetaVenvReaVideo(), platform = process.platform) {
  return platform === 'win32'
    ? join(venvDir, 'Scripts', 'rea-video.exe')
    : join(venvDir, 'bin', 'rea-video');
}

export function pythonVenvReaVideo(venvDir = carpetaVenvReaVideo(), platform = process.platform) {
  return platform === 'win32'
    ? join(venvDir, 'Scripts', 'python.exe')
    : join(venvDir, 'bin', 'python');
}

async function ejecutarDefault(cmd, args, opts = {}) {
  return await execFileAsync(cmd, args, { maxBuffer: 20 * 1024 * 1024, ...opts });
}

function envAislado(baseDir, extraEnv = {}) {
  prepararPath();
  const modelosDir = carpetaModelosReaVideo(baseDir);
  mkdirSync(modelosDir, { recursive: true });
  return {
    ...process.env,
    XDG_CACHE_HOME: modelosDir,
    HF_HOME: join(modelosDir, 'huggingface'),
    TORCH_HOME: join(modelosDir, 'torch'),
    REA_VIDEO_CACHE_DIR: modelosDir,
    PYTHONUTF8: '1',
    ...extraEnv
  };
}

// rea-video --help loads torch (seconds): remember which installed binary (path + mtime) already answered.
const binariosVerificados = new Map();

export async function estadoReaVideo({
  baseDir = appDataDir(),
  platform = process.platform,
  ejecutar = ejecutarDefault
} = {}) {
  const venvDir = carpetaVenvReaVideo(baseDir);
  const binPath = binarioReaVideo(venvDir, platform);
  const instalado = existsSync(binPath);
  let listo = false;
  let error = null;

  if (instalado) {
    let huella = '';
    try { huella = String(statSync(binPath).mtimeMs); } catch {}
    try {
      if (!huella || binariosVerificados.get(binPath) !== huella) {
        await ejecutar(binPath, ['--help'], { timeout: 15_000, env: envAislado(baseDir) });
        if (huella) binariosVerificados.set(binPath, huella);
      }
      listo = true;
    } catch (err) {
      binariosVerificados.delete(binPath);
      error = err?.message || 'No se pudo ejecutar rea-video.';
    }
  }

  return {
    disponible: true,
    instalado,
    listo,
    pesoEstimadoMb: PESO_ESTIMADO_MB,
    venvDir,
    modelosDir: carpetaModelosReaVideo(baseDir),
    binPath,
    error
  };
}

export async function asegurarReaVideo({
  baseDir = appDataDir(),
  platform = process.platform,
  pythonBasePath = null,
  onProgreso = () => {},
  ejecutar = ejecutarDefault,
  asegurarPythonFn = (opts) => asegurarPython(opts)
} = {}) {
  const venvDir = carpetaVenvReaVideo(baseDir);
  const pyVenv = pythonVenvReaVideo(venvDir, platform);
  const binPath = binarioReaVideo(venvDir, platform);
  const env = envAislado(baseDir);

  onProgreso({ fase: 'preparando', detalle: 'Verificando Python base para rea-video…' });
  let pyBase = pythonBasePath || pythonStandalone(undefined, platform);
  if (!existsSync(pyBase)) {
    const resPy = await asegurarPythonFn({ grupos: [], onProgreso });
    pyBase = resPy?.python || pyBase;
  }

  if (!existsSync(pyVenv)) {
    onProgreso({ fase: 'venv', detalle: 'Creando entorno aislado para rea-video…' });
    mkdirSync(join(venvDir, '..'), { recursive: true });
    await ejecutar(pyBase, ['-m', 'venv', venvDir], { timeout: 120_000, env });
  }

  onProgreso({ fase: 'pip', detalle: 'Instalando rea-video (upstream) y dependencias…' });
  await ejecutar(pyVenv, ['-m', 'pip', 'install', '--upgrade', 'pip'], { timeout: 180_000, env });
  await ejecutar(pyVenv, ['-m', 'pip', 'install', REPO_REA_VIDEO], { timeout: 600_000, env });

  onProgreso({ fase: 'verificando', detalle: 'Comprobando CLI rea-video…' });
  await ejecutar(binPath, ['--help'], { timeout: 20_000, env });

  return await estadoReaVideo({ baseDir, platform, ejecutar });
}

function leerTextoOpcional(ruta, maxChars = 12_000) {
  try {
    if (!existsSync(ruta)) return '';
    return readFileSync(ruta, 'utf8').slice(0, maxChars);
  } catch {
    return '';
  }
}

export function leerPaqueteVideoMd(outDir) {
  const videoMdPath = join(outDir, 'VIDEO.md');
  const reportHtmlPath = join(outDir, 'report.html');
  const capas = {
    card: leerTextoOpcional(videoMdPath, 16_000),
    timeline: leerTextoOpcional(join(outDir, 'video', 'timeline.md'), 14_000),
    rhythm: leerTextoOpcional(join(outDir, 'video', 'rhythm.md'), 10_000),
    packaging: leerTextoOpcional(join(outDir, 'video', 'packaging.md'), 10_000),
    sound: leerTextoOpcional(join(outDir, 'video', 'sound.md'), 10_000),
    look: leerTextoOpcional(join(outDir, 'video', 'look.md'), 10_000),
    remake: leerTextoOpcional(join(outDir, 'video', 'remake.md'), 10_000),
    content: leerTextoOpcional(join(outDir, 'video', 'content.md'), 8_000)
  };
  return {
    outDir,
    videoMdPath,
    reportHtmlPath,
    tieneVideoMd: existsSync(videoMdPath),
    tieneReporteHtml: existsSync(reportHtmlPath),
    capas
  };
}

export function sintetizarContextoEstiloDesdeVideoMd(paquete) {
  const c = paquete?.capas || {};
  const bloques = [
    ['VIDEO.md (resumen general)', c.card],
    ['Ritmo y cortes (video/rhythm.md)', c.rhythm],
    ['Empaque visual y subtítulos (video/packaging.md)', c.packaging],
    ['Sonido, música y SFX (video/sound.md)', c.sound],
    ['Look, iluminación y color (video/look.md)', c.look],
    ['Guía de reconstrucción (video/remake.md)', c.remake],
    ['Línea de tiempo (video/timeline.md)', c.timeline]
  ].filter(([, txt]) => Boolean(String(txt || '').trim()));

  if (!bloques.length) return '';
  return bloques.map(([titulo, txt]) => `### ${titulo}\n${txt}`).join('\n\n');
}

function hashArchivoCorto(ruta) {
  const buf = readFileSync(ruta);
  return createHash('sha256').update(buf).digest('hex').slice(0, 16);
}

export async function analizarVideoReferencia({
  videoPath,
  cacheRoot,
  baseDir = appDataDir(),
  platform = process.platform,
  vlmConfig = null,
  onProgreso = () => {},
  ejecutar = ejecutarDefault
} = {}) {
  if (!videoPath || !existsSync(videoPath)) {
    throw Object.assign(new Error('El archivo de video de referencia no existe.'), { status: 400 });
  }

  const hash = hashArchivoCorto(videoPath);
  const raizCache = cacheRoot || join(baseDir, 'piezas', 'cache-rea-video');
  const outDir = join(raizCache, hash);
  const videoMdPath = join(outDir, 'VIDEO.md');

  if (existsSync(videoMdPath)) {
    const paquete = leerPaqueteVideoMd(outDir);
    return {
      hash,
      outDir,
      videoPath,
      videoMdPath,
      reportHtmlPath: paquete.reportHtmlPath,
      desdeCache: true,
      paquete
    };
  }

  const estado = await estadoReaVideo({ baseDir, platform, ejecutar });
  if (!estado.listo) {
    throw Object.assign(
      new Error('rea-video no está instalado todavía. Instálalo en Componentes o desde el taller de estilos.'),
      { status: 412, code: 'REA_VIDEO_NOT_INSTALLED' }
    );
  }

  mkdirSync(outDir, { recursive: true });
  onProgreso({ fase: 'analizando', detalle: 'Deconstruyendo video plano a plano con rea-video…' });

  const extraEnv = {};
  if (vlmConfig?.apiKey && vlmConfig?.baseUrl) {
    extraEnv.REA_VIDEO_VLM_API_KEY = vlmConfig.apiKey;
    extraEnv.REA_VIDEO_VLM_BASE_URL = vlmConfig.baseUrl;
    if (vlmConfig.model) extraEnv.REA_VIDEO_VLM_MODEL = vlmConfig.model;
  }

  await ejecutar(estado.binPath, ['decompose', videoPath, '-o', outDir], {
    timeout: 15 * 60 * 1000,
    env: envAislado(baseDir, extraEnv)
  });

  const paquete = leerPaqueteVideoMd(outDir);
  if (!paquete.tieneVideoMd) {
    throw new Error('rea-video terminó sin generar VIDEO.md.');
  }

  return {
    hash,
    outDir,
    videoPath,
    videoMdPath,
    reportHtmlPath: paquete.reportHtmlPath,
    desdeCache: false,
    paquete
  };
}
