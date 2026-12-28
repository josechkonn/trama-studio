import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync, existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {registrarMotor} from '../resources/motor/servidor.mjs';
import {ffmpegBin} from '../resources/motor/medicion.mjs';
import {candidatosNavegador} from '../resources/motor/plataforma.mjs';

const MOTOR = fileURLToPath(new URL('../resources/motor', import.meta.url));

// A white second and then blue: the first frame says nothing about the video.
function conVideo(archivo) {
  execFileSync(ffmpegBin(), ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=white:s=90x160:r=25:d=0.4', '-f', 'lavfi', '-i', 'testsrc=s=90x160:r=25:d=2.6',
    '-filter_complex', '[0:v][1:v]concat=n=2:v=1,format=yuv420p', '-c:v', 'libx264', '-g', '10', archivo]);
}

async function conServidor(fn) {
  const raiz = realpathSync(mkdtempSync(join(tmpdir(), 'trama-vista-')));
  const app = express();
  app.use(express.json());
  registrarMotor(app, MOTOR, () => raiz);
  app.get('/api/workspace/file', (req, res) => res.sendFile(String(req.query.path)));
  const server = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const abrir = (folder) => fetch(`${base}/api/video/preview`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({folder, projectId: 'p1'})});
  const proyecto = (nombre, manifest) => {
    const dir = join(raiz, nombre);
    mkdirSync(dir, {recursive: true});
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest));
    return dir;
  };
  try { return await fn({raiz, base, abrir, proyecto}); }
  finally { server.closeAllConnections(); await new Promise((ok) => server.close(ok)); rmSync(raiz, {recursive: true, force: true, maxRetries: 5, retryDelay: 200}); }
}

test('a montage of filmed material is previewed by playing its exported video', async () => {
  await conServidor(async ({raiz, base, abrir, proyecto}) => {
    const video = join(raiz, 'video final.mp4');
    conVideo(video);
    const dir = proyecto('montaje', {style: 'montaje-material', fps: 25, render: {videoPath: video, duration: 3}});
    const r = await abrir(dir);
    assert.equal(r.status, 200);
    const datos = await r.json();
    assert.equal(datos.archivo, true);
    const html = await (await fetch(new URL(datos.url, base))).text();
    assert.ok(html.includes(encodeURIComponent(video)));
    assert.deepEqual(await (await fetch(new URL(`${datos.url}status`, base))).json(), {changed: false});
  });
});

const exe = candidatosNavegador().find((p) => existsSync(p));
test('the player of the exported video obeys the controls and the timeline', {skip: !exe, timeout: 60_000}, async () => {
  await conServidor(async ({raiz, base, abrir, proyecto}) => {
    const video = join(raiz, 'v.mp4');
    conVideo(video);
    const {url} = await (await abrir(proyecto('montaje', {style: 'montaje-material', fps: 25, render: {videoPath: video}}))).json();
    const {chromium} = await import('playwright-core');
    const browser = await chromium.launch({executablePath: exe, headless: true});
    try {
      const page = await browser.newPage();
      await page.addInitScript(() => { window.avisos = []; addEventListener('message', (e) => { if (e.data?.vivo) window.avisos.push(e.data); }); });
      await page.goto(new URL(url, base).href);
      const aviso = (vivo) => page.waitForFunction((v) => window.avisos.findLast((a) => a.vivo === v), vivo).then((h) => h.jsonValue());
      const manda = (m) => page.evaluate((x) => window.postMessage(x, '*'), m);
      const listo = await aviso('listo');
      assert.ok(Math.abs(listo.duracion - 3) < 0.1, `duration ${listo.duracion}`);
      await manda({vivo: 'ir', t: 1.5});
      await page.waitForFunction(() => window.avisos.some((a) => a.vivo === 'tiempo' && Math.abs(a.t - 1.5) < 0.05));
      await manda({vivo: 'silencio', si: true});
      await manda({vivo: 'play'});
      await page.waitForFunction(() => window.avisos.some((a) => a.vivo === 'tiempo' && a.playing && a.t > 1.6));
      await manda({vivo: 'pausa'});
      await page.waitForFunction(() => window.avisos.findLast((a) => a.vivo === 'tiempo').playing === false);
      await manda({vivo: 'bucle', si: true, desde: 1, hasta: 1.4});
      await manda({vivo: 'play'});
      await page.waitForFunction(() => window.avisos.filter((a) => a.vivo === 'tiempo').slice(-3).every((a) => a.t >= 0.95 && a.t < 1.6));
    } finally { await browser.close(); }
  });
});

test('without an exported video the preview says what to do, and a project without anything still fails', async () => {
  await conServidor(async ({raiz, abrir, proyecto}) => {
    const sin = await abrir(proyecto('sin', {style: 'montaje-material', production: {status: 'ready'}}));
    assert.equal(sin.status, 200);
    const datos = await sin.json();
    assert.equal(datos.url, '');
    assert.match(datos.aviso, /Exportar Video/);
    const borrado = await (await abrir(proyecto('borrado', {style: 'montaje-material', render: {videoPath: join(raiz, 'no-esta.mp4')}}))).json();
    assert.match(borrado.aviso, /Exportar Video/);
    const normal = await abrir(proyecto('normal', {style: 'explicativo-3d'}));
    assert.equal(normal.status, 422);
    assert.match((await normal.json()).error, /entrada Remotion/);
  });
});

test('a video without a cover gets one from its own frames, only inside the workspace', async () => {
  await conServidor(async ({raiz, base}) => {
    const video = join(raiz, 'v.mp4');
    conVideo(video);
    const pide = (path) => fetch(`${base}/api/video/portada?path=${encodeURIComponent(path)}`);
    const [a, b] = await Promise.all([pide(video), pide(video)]);
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.match(a.headers.get('content-type'), /image\/jpeg/);
    const foto = join(raiz, 'foto.jpg');
    writeFileSync(foto, Buffer.from(await a.arrayBuffer()));
    const gris = execFileSync(ffmpegBin(), ['-v', 'error', '-i', foto, '-vf', 'scale=1:1,format=gray', '-f', 'rawvideo', '-'])[0];
    assert.ok(gris < 235, `the cover is the blank first frame (${gris})`);
    const otra = mkdtempSync(join(tmpdir(), 'trama-fuera-'));
    const fuera = join(otra, 'v.mp4');
    writeFileSync(fuera, 'x');
    assert.equal((await pide(join(raiz, 'no.mp4'))).status, 404);
    assert.equal((await pide(fuera)).status, 403);
    rmSync(otra, {recursive: true, force: true});
    writeFileSync(join(raiz, 'nota.txt'), 'x');
    assert.equal((await pide(join(raiz, 'nota.txt'))).status, 400);
  });
});
