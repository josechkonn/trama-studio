import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import os from 'node:os';

import {
  PESO_ESTIMADO_MB,
  REPO_REA_VIDEO,
  analizarVideoReferencia,
  asegurarReaVideo,
  binarioReaVideo,
  carpetaModelosReaVideo,
  carpetaVenvReaVideo,
  estadoReaVideo,
  leerPaqueteVideoMd,
  pythonVenvReaVideo,
  sintetizarContextoEstiloDesdeVideoMd
} from '../resources/motor/rea-video.mjs';

test('rutas aisladas de rea-video en appDataDir sin tocar site-packages compartido', () => {
  const base = '/tmp/trama-app-data';
  const venv = carpetaVenvReaVideo(base);
  const modelos = carpetaModelosReaVideo(base);

  assert.equal(venv, join(base, 'piezas', 'venvs', 'rea-video'));
  assert.equal(modelos, join(base, 'piezas', 'modelos', 'rea-video'));
  assert.equal(binarioReaVideo(venv, 'darwin'), join(venv, 'bin', 'rea-video'));
  assert.equal(binarioReaVideo(venv, 'win32'), join(venv, 'Scripts', 'rea-video.exe'));
  assert.equal(pythonVenvReaVideo(venv, 'darwin'), join(venv, 'bin', 'python'));
  assert.equal(pythonVenvReaVideo(venv, 'win32'), join(venv, 'Scripts', 'python.exe'));
  assert.equal(PESO_ESTIMADO_MB, 420);
  assert.match(REPO_REA_VIDEO, /JuneYaooo\/rea-video\/archive\/refs\/heads\/main\.zip$/);
});

test('estadoReaVideo reporta faltante cuando no existe ejecutable y listo cuando existe', async () => {
  const tmp = mkdtempSync(join(os.tmpdir(), 'trama-reavideo-estado-'));
  try {
    const falta = await estadoReaVideo({ baseDir: tmp, platform: 'darwin' });
    assert.equal(falta.disponible, true);
    assert.equal(falta.instalado, false);
    assert.equal(falta.listo, false);
    assert.equal(falta.pesoEstimadoMb, 420);

    const bin = binarioReaVideo(carpetaVenvReaVideo(tmp), 'darwin');
    mkdirSync(join(bin, '..'), { recursive: true });
    writeFileSync(bin, '#!/bin/sh\necho ok\n', 'utf8');

    const listo = await estadoReaVideo({
      baseDir: tmp,
      platform: 'darwin',
      ejecutar: async () => ({ stdout: 'usage: rea-video', stderr: '' })
    });
    assert.equal(listo.instalado, true);
    assert.equal(listo.listo, true);
    assert.equal(listo.binPath, bin);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('asegurarReaVideo crea venv aislado, instala paquete upstream y valida --help', async () => {
  const tmp = mkdtempSync(join(os.tmpdir(), 'trama-reavideo-setup-'));
  try {
    const llamadas = [];
    const progreso = [];
    const pyStandalone = join(tmp, 'python-base', 'bin', 'python3');
    mkdirSync(join(pyStandalone, '..'), { recursive: true });
    writeFileSync(pyStandalone, '', 'utf8');

    const res = await asegurarReaVideo({
      baseDir: tmp,
      platform: 'darwin',
      pythonBasePath: pyStandalone,
      asegurarPythonFn: async () => ({ python: pyStandalone }),
      onProgreso: (p) => progreso.push(p),
      ejecutar: async (cmd, args) => {
        llamadas.push([cmd, args]);
        if (args.includes('-m') && args.includes('venv')) {
          const venvDir = args[args.length - 1];
          const pyVenv = pythonVenvReaVideo(venvDir, 'darwin');
          mkdirSync(join(pyVenv, '..'), { recursive: true });
          writeFileSync(pyVenv, '', 'utf8');
        }
        if (args.includes('install') && args.includes(REPO_REA_VIDEO)) {
          const bin = binarioReaVideo(carpetaVenvReaVideo(tmp), 'darwin');
          mkdirSync(join(bin, '..'), { recursive: true });
          writeFileSync(bin, '', 'utf8');
        }
        return { stdout: 'rea-video ok', stderr: '' };
      }
    });

    assert.equal(res.listo, true);
    assert.ok(llamadas.some(([c, a]) => c === pyStandalone && a.includes('venv')));
    assert.ok(llamadas.some(([, a]) => a.includes('pip') && a.includes('install') && a.includes(REPO_REA_VIDEO)));
    assert.ok(llamadas.some(([c, a]) => c === binarioReaVideo(carpetaVenvReaVideo(tmp), 'darwin') && a.includes('--help')));
    assert.ok(progreso.length >= 2);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('analizarVideoReferencia usa caché por SHA-256 si ya existe VIDEO.md y lee todas las capas', async () => {
  const tmp = mkdtempSync(join(os.tmpdir(), 'trama-reavideo-cache-'));
  try {
    const videoPath = join(tmp, 'ref.mp4');
    writeFileSync(videoPath, 'fake-mp4-bytes-123456', 'utf8');

    const bin = binarioReaVideo(carpetaVenvReaVideo(tmp), 'darwin');
    mkdirSync(join(bin, '..'), { recursive: true });
    writeFileSync(bin, '', 'utf8');

    let ejecucionesCli = 0;
    const ejecutarMock = async (cmd, args) => {
      assert.equal(cmd, bin);
      if (args[0] === '--help') return { stdout: 'usage: rea-video', stderr: '' };
      ejecucionesCli += 1;
      assert.equal(args[0], 'decompose');
      const outIdx = args.indexOf('-o');
      const outDir = args[outIdx + 1];
      mkdirSync(join(outDir, 'video'), { recursive: true });
      writeFileSync(join(outDir, 'VIDEO.md'), '# VIDEO.md\nmade_mix: code 80%, live 20%\nRitmo rápido.', 'utf8');
      writeFileSync(join(outDir, 'report.html'), '<html><body>Reporte</body></html>', 'utf8');
      writeFileSync(join(outDir, 'video', 'rhythm.md'), '24 cuts/min, beat-synced.', 'utf8');
      writeFileSync(join(outDir, 'video', 'packaging.md'), 'Bold yellow uppercase captions.', 'utf8');
      writeFileSync(join(outDir, 'video', 'sound.md'), '128 BPM synthwave + crisp whoosh.', 'utf8');
      writeFileSync(join(outDir, 'video', 'look.md'), 'High contrast teal/orange.', 'utf8');
      writeFileSync(join(outDir, 'video', 'remake.md'), 'Remotion code + stock.', 'utf8');
      writeFileSync(join(outDir, 'video', 'timeline.md'), '00:00-00:03 Hook', 'utf8');
      return { stdout: 'done', stderr: '' };
    };

    const cacheRoot = join(tmp, 'cache-analisis');
    const primera = await analizarVideoReferencia({
      videoPath,
      cacheRoot,
      baseDir: tmp,
      platform: 'darwin',
      ejecutar: ejecutarMock
    });
    assert.equal(primera.desdeCache, false);
    assert.equal(ejecucionesCli, 1);
    assert.equal(primera.paquete.tieneReporteHtml, true);
    assert.match(primera.paquete.capas.rhythm, /24 cuts\/min/);

    const segunda = await analizarVideoReferencia({
      videoPath,
      cacheRoot,
      baseDir: tmp,
      platform: 'darwin',
      ejecutar: ejecutarMock
    });
    assert.equal(segunda.desdeCache, true);
    assert.equal(ejecucionesCli, 1);

    const paquete = leerPaqueteVideoMd(primera.outDir);
    const contexto = sintetizarContextoEstiloDesdeVideoMd(paquete);
    assert.match(contexto, /24 cuts\/min/);
    assert.match(contexto, /Bold yellow uppercase/);
    assert.match(contexto, /128 BPM/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('estadoReaVideo runs rea-video --help once per installed binary, not on every check', async () => {
  const tmp = mkdtempSync(join(os.tmpdir(), 'trama-reavideo-memo-'));
  try {
    const bin = binarioReaVideo(carpetaVenvReaVideo(tmp), 'darwin');
    mkdirSync(join(bin, '..'), { recursive: true });
    writeFileSync(bin, '#!/bin/sh\necho ok\n', 'utf8');
    let llamadas = 0;
    const ejecutar = async () => { llamadas++; return { stdout: 'usage', stderr: '' }; };
    assert.equal((await estadoReaVideo({ baseDir: tmp, platform: 'darwin', ejecutar })).listo, true);
    assert.equal((await estadoReaVideo({ baseDir: tmp, platform: 'darwin', ejecutar })).listo, true);
    assert.equal(llamadas, 1);

    writeFileSync(bin, '#!/bin/sh\necho reinstalado\n', 'utf8');
    const { utimesSync } = await import('node:fs');
    utimesSync(bin, new Date(), new Date(Date.now() + 5000));
    await estadoReaVideo({ baseDir: tmp, platform: 'darwin', ejecutar });
    assert.equal(llamadas, 2, 'a reinstalled binary is checked again');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
