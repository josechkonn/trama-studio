// Issue #28: external programs (Python, ffmpeg, the agents) cannot read inside app.asar, and on Windows the
// path rewrite to app.asar.unpacked never happened because it only accepted forward slashes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as plataforma from '../resources/motor/plataforma.mjs';
import * as autor from '../resources/motor/autor-visual.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));

test('fueraDelAsar redirects Windows and POSIX paths to app.asar.unpacked', () => {
  const { fueraDelAsar } = plataforma;
  const casos = {
    'C:\\TRAMA\\resources\\app.asar\\resources\\python\\procesos\\auditar_render_3d.py': 'C:\\TRAMA\\resources\\app.asar.unpacked\\resources\\python\\procesos\\auditar_render_3d.py',
    '/Applications/TRAMA Studio.app/Contents/Resources/app.asar/resources/motor/hoja.mjs': '/Applications/TRAMA Studio.app/Contents/Resources/app.asar.unpacked/resources/motor/hoja.mjs',
    'C:\\TRAMA\\resources\\app.asar': 'C:\\TRAMA\\resources\\app.asar.unpacked'
  };
  for (const [dentro, fuera] of Object.entries(casos)) {
    assert.equal(fueraDelAsar(dentro), fuera);
    assert.equal(fueraDelAsar(fuera), fuera, 'an unpacked path stays as it is');
  }
  assert.equal(fueraDelAsar('/repo/resources/motor/hoja.mjs'), '/repo/resources/motor/hoja.mjs', 'development paths stay as they are');
});

test('only plataforma.mjs rewrites app.asar paths', () => {
  const archivos = ['server.mjs', ...['resources/motor', 'electron', 'scripts'].flatMap(dir =>
    readdirSync(join(RAIZ, dir), { recursive: true }).filter(f => /\.(mjs|cjs|js)$/.test(f)).map(f => join(dir, f)))];
  const aMano = archivos.filter(f => relative('resources/motor/plataforma.mjs', f) !== '').flatMap(f =>
    readFileSync(join(RAIZ, f), 'utf8').split('\n')
      .map((linea, i) => ({ linea, donde: `${f}:${i + 1}` }))
      .filter(({ linea }) => /\.replace\(\s*(\/app\\\.asar|['"]app\.asar(?!\.unpacked))/.test(linea))
      .map(({ donde }) => donde));
  assert.deepEqual(aMano, [], 'use fueraDelAsar() from plataforma.mjs');
});

const conCarpeta = async fn => {
  const dir = mkdtempSync(join(tmpdir(), 'rutas-asar-'));
  try { return await fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};

test('the visual audit is checked by really running its script, before any render', async () => {
  const pythonBin = plataforma.resolverPython();
  await autor.comprobarAuditoria({ pythonBin });
  await assert.rejects(autor.comprobarAuditoria({ pythonBin, script: '/no/existe/app.asar/auditar_render_3d.py' }), /auditoría visual[\s\S]*No such file/);
  await assert.rejects(autor.comprobarAuditoria({ pythonBin: '/no/existe/python3' }), /auditoría visual[\s\S]*ENOENT/);
});

test('authorVisuals stops before calling the AI when the audit cannot run', async () => conCarpeta(async dir => {
  let llamadas = 0;
  const manifest = { fps: 30, scenes: [{ id: 'a', duration: 1, model3d: true }] };
  await assert.rejects(
    autor.authorVisuals({ dir, manifest, body: {}, run: async () => { llamadas++; }, pythonBin: '/no/existe/python3' }),
    /auditoría visual/
  );
  assert.equal(llamadas, 0);
}));

test('a failed pixel audit shows what Python said, not the command line with every image', async () => conCarpeta(async dir => {
  const script = join(dir, 'falla.py');
  writeFileSync(script, 'import sys\nsys.exit("falta el fotograma")\n');
  const imagenes = Array.from({ length: 12 }, (_, i) => join(dir, `escena-${i}.blanco.png`));
  await assert.rejects(autor.auditarPixeles({ pythonBin: plataforma.resolverPython(), script, imagenes }), error => {
    assert.match(error.message, /falta el fotograma/);
    assert.doesNotMatch(error.message, /blanco\.png|Command failed/);
    return true;
  });
}));

test('a pixel audit that never ends is stopped and says so', async () => conCarpeta(async dir => {
  const script = join(dir, 'colgado.py');
  writeFileSync(script, 'import time\ntime.sleep(60)\n');
  await assert.rejects(autor.auditarPixeles({ pythonBin: plataforma.resolverPython(), script, imagenes: ['a.png'], timeout: 500 }), /tardó más de/);
}));

test('server.mjs gives external programs the script outside app.asar', () => {
  const server = readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
  assert.deepEqual(server.match(/join\(__dirname, 'scripts'[^)]*\)/g) || [], [], 'Python cannot read inside app.asar: use resolveExternalPath');
});
