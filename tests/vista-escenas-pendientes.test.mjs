// The preview opened while the AI is still building the 3D scenes waits, instead of showing an error of the placeholder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { registrarMotor } from '../resources/motor/servidor.mjs';

const MOTOR = fileURLToPath(new URL('../resources/motor', import.meta.url));

test('unfinished 3D scenes show a waiting page that is replaced when they are ready', async () => {
  const raiz = realpathSync(mkdtempSync(join(tmpdir(), 'trama-espera-'))), folder = join(raiz, 'p');
  mkdirSync(join(folder, 'src'), { recursive: true });
  writeFileSync(join(folder, 'src', 'index.tsx'), '');
  copyFileSync(join(MOTOR, 'escenarios-base.tsx'), join(folder, 'src', 'Escenarios.tsx'));
  const estado = (status) => writeFileSync(join(folder, 'manifest.json'), JSON.stringify({ production: { status } }));
  estado('preparing');
  const app = express();
  app.use(express.json());
  registrarMotor(app, MOTOR, () => raiz);
  const servidor = app.listen(0);
  await new Promise((ok) => servidor.once('listening', ok));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const abrir = () => fetch(`${base}/api/video/preview`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ folder, projectId: 'p' }) });
  try {
    const { url } = await (await abrir()).json();
    assert.match(await (await fetch(base + url)).text(), /Preparando las escenas/);
    // Windows and macOS report file changes with a delay.
    let cambio = false;
    for (let i = 0; i < 40 && !cambio; i++) {
      writeFileSync(join(folder, 'src', 'Escenarios.tsx'), `export const SceneObjects = () => null; // ${i}`);
      await new Promise((ok) => setTimeout(ok, 100));
      cambio = (await (await fetch(`${base}${url}status`)).json()).changed;
    }
    assert.equal(cambio, true, 'the monitor reloads when the scenes are written');
    assert.equal((await abrir()).status, 422, 'finished scenes are compiled (here the dependencies are missing)');

    copyFileSync(join(MOTOR, 'escenarios-base.tsx'), join(folder, 'src', 'Escenarios.tsx'));
    estado('failed');
    assert.equal((await abrir()).status, 422, 'a failed production does not wait for ever');
  } finally {
    await new Promise((ok) => { servidor.close(ok); servidor.closeAllConnections(); });
    rmSync(raiz, { recursive: true, force: true });
  }
});
