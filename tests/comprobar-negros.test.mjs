import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const RUTAS = ['scripts/comprobar.mjs', 'resources/skills/video-base/scripts/comprobar.mjs'];

/** Audit line about black frames for a clip that is almost black, with the given white box on it. */
async function filaNegros(ruta, caja) {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-negros-'));
  try {
    const video = join(tmp, 'v.mp4');
    await exec('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', `color=c=0x060a09:s=1280x720:r=30:d=1,${caja}`,
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', video]);
    const salida = await exec(process.execPath, [ruta, video, '--duracion', '1', '--fps', '30', '--tamano', '1280x720']).catch((e) => e);
    return String(salida.stdout).split('\n').find((l) => l.includes('cuadros negros'));
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

for (const ruta of RUTAS) {
  test(`${ruta}: a dark login page with a visible form is not reported as black frames`, async () => {
    assert.match(await filaNegros(ruta, 'drawbox=x=520:y=440:w=240:h=56:color=white:t=fill'), /✔.*ninguno/);
  });
  test(`${ruta}: a black picture with only a small chapter label is still reported`, async () => {
    assert.match(await filaNegros(ruta, 'drawbox=x=50:y=50:w=100:h=28:color=white:t=fill'), /✘/);
  });
}
