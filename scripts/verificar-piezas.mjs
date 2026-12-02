#!/usr/bin/env node
// CI smoke test for the first-run downloads on the current OS: installs the pinned ffmpeg, TRAMA's own
// Python with the `nucleo` group, and Remotion's headless Chrome into a temporary folder, then checks
// that each one actually runs. Exits with code 1 on the first failure.
//
//   node scripts/verificar-piezas.mjs [--runtime resources/video-runtime]

import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { ffmpegCompleto, instalarFfmpeg, instalarNavegadorRender } from '../resources/motor/piezas.mjs';
import { asegurarPython, GRUPOS_PYTHON } from '../resources/motor/python-piezas.mjs';

const exec = promisify(execFile);
const arg = (nombre, defecto) => {
  const i = process.argv.indexOf(nombre);
  return i > -1 ? process.argv[i + 1] : defecto;
};
const runtimeDir = arg('--runtime', 'resources/video-runtime');
const base = mkdtempSync(join(tmpdir(), 'trama-piezas-'));
const t0 = Date.now();
const paso = (msg) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${msg}`);

try {
  paso(`ffmpeg for ${process.platform}-${process.arch}…`);
  const envFfmpeg = process.env.TRAMA_FFMPEG_BIN;
  const envFfprobe = process.env.TRAMA_FFPROBE_BIN;
  const yaPreparado = Boolean(envFfmpeg && envFfprobe && existsSync(envFfmpeg) && existsSync(envFfprobe));
  const ff = yaPreparado
    ? { ffmpeg: envFfmpeg, ffprobe: envFfprobe }
    : await instalarFfmpeg({ dir: join(base, 'bin'), env: {} });
  const revision = await ffmpegCompleto(ff.ffmpeg);
  if (!revision.ok) throw new Error(`ffmpeg incomplete: ${revision.faltan.join(', ')}`);
  paso(`ffmpeg OK${yaPreparado ? ' (reused from ci-preparar)' : ''}: ${(await exec(ff.ffprobe, ['-version'])).stdout.split('\n')[0]}`);

  paso('Python + nucleo…');
  const py = await asegurarPython({ grupos: ['nucleo'], actual: 'trama-sin-python', dir: join(base, 'python'), env: {} });
  if (py.origen !== 'descarga') throw new Error(`expected TRAMA's own Python, got ${py.origen}`);
  const version = (await exec(py.python, ['-c', `import sys, ${GRUPOS_PYTHON.nucleo.modulos.join(', ')}; print(sys.version.split()[0], numpy.__version__)`])).stdout.trim();
  paso(`Python OK: ${version}`);

  paso('Remotion headless Chrome…');
  const chrome = await instalarNavegadorRender({ runtimeDir, base: join(base, 'remotion') });
  paso(`Chrome OK: ${chrome.ruta}`);

  paso('all pieces installed and running');
} catch (err) {
  console.error(`FAILED: ${err.message}`);
  process.exitCode = 1;
} finally {
  rmSync(base, { recursive: true, force: true });
}
