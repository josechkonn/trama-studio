import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { crearAgenda } from '../resources/motor/publicar/agenda.mjs';
import { prepararPublicacion } from '../resources/motor/publicar/asistente.mjs';
import { registrarPublicacion } from '../resources/motor/publicar/rutas.mjs';

import { NAVEGADORES, paginaLibre, publicandoAhora } from '../resources/motor/creador/tiktok.mjs';
const CHROME = NAVEGADORES.find((p) => existsSync(p));
const carpeta = () => mkdtempSync(join(tmpdir(), 'trama-publicar-'));

test('la agenda avisa a su hora, también si la app estaba cerrada', () => {
  const dir = carpeta(); let hora = Date.parse('2027-01-01T10:00:00Z');
  try {
    const datos = { proyecto: 'p', titulo: 'T', video: '/v.mp4', texto: 'x', red: 'tiktok', cuenta: 'principal' };
    const a = crearAgenda({ dir, ahora: () => hora });
    assert.throws(() => a.anadir({ ...datos, cuando: 'nada' }), /fecha/);
    assert.throws(() => a.anadir({ ...datos, cuando: '2026-12-01T00:00:00Z' }), /ya pasó/);
    a.anadir({ ...datos, cuando: '2027-01-01T11:00:00Z' });
    const { id } = a.anadir({ ...datos, cuando: '2027-01-01T12:00:00Z' });
    assert.deepEqual(a.listar().map((p) => [p.id, p.estado]), [[id, 'pendiente']], 'la nueva fecha reemplaza a la anterior');
    hora = Date.parse('2027-01-03T00:00:00Z');
    const otra = crearAgenda({ dir, ahora: () => hora });
    assert.equal(otra.listar()[0].estado, 'toca');
    otra.marcarPublicada(id);
    assert.equal(otra.listar()[0].estado, 'publicada');
    otra.quitar(id);
    assert.throws(() => otra.obtener(id), /ya no está/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('las rutas solo aceptan videos de la carpeta de TRAMA y usan la cuenta de la publicación', async () => {
  const dir = carpeta(), raiz = join(dir, 'raiz'); mkdirSync(raiz);
  const video = join(raiz, 'v.mp4'), fuera = join(dir, 'fuera.mp4'); writeFileSync(video, 'v'); writeFileSync(fuera, 'v');
  let actual = 'principal', cerrados = 0; const usos = [];
  const app = express(); app.use(express.json());
  registrarPublicacion(app, {
    dir, raiz: () => raiz, cuenta: () => actual, enCuenta: (id, fn) => { usos.push(id); return fn(); },
    abrirNavegador: async () => ({ close: async () => { cerrados++; } }), escribir: async () => ({ tiktok: 'hola' }),
    preparar: async ({ red, texto }) => ({ estado: 'lista', mensaje: `${red}:${texto}` })
  });
  const s = app.listen(0, '127.0.0.1'); await once(s, 'listening');
  const post = async (ruta, cuerpo) => { const r = await fetch(`http://127.0.0.1:${s.address().port}/api/publicar${ruta}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }); return [r.status, await r.json()]; };
  try {
    assert.match((await post('/preparar', { red: 'tiktok', video: fuera }))[1].error, /carpeta de TRAMA/);
    assert.match((await post('/preparar', { red: 'toString', video }))[1].error, /esa red/);
    assert.match((await post('/preparar', { red: 'tiktok', video: join(raiz, 'no.mp4') }))[1].error, /No se encuentra/);
    assert.equal((await post('/preparar', { red: 'tiktok', video, texto: 'a' }))[1].resultado.mensaje, 'tiktok:a');
    assert.deepEqual((await post('/texto', { titulo: 't' }))[1].textos, { tiktok: 'hola', instagram: '' });
    const [, { nueva }] = await post('/agenda', { red: 'instagram', video, texto: 'b', cuando: new Date(Date.now() + 1e6).toISOString() });
    actual = 'segunda';
    assert.equal((await post('/preparar', { id: nueva.id }))[1].resultado.mensaje, 'instagram:b');
    assert.deepEqual(usos, ['principal', 'principal']);
    assert.equal(cerrados, 2);
    assert.equal((await post('/no-existe/publicada', {}))[0], 400);
  } finally { s.close(); rmSync(dir, { recursive: true, force: true }); }
});

const TIKTOK = `<input type="file" hidden><button onclick="window.cancelado=1">Cancel</button><div id="f"></div><button onclick="window.publicado=1">Publicar</button><script>
// Behind it, a tour of new features covers the page too. The "Cancel" of the page itself stops the upload.
window.tour=()=>document.body.insertAdjacentHTML('beforeend','<div id="t" class="react-joyride__overlay" style="position:fixed;inset:0"></div><button id="g" style="position:fixed;bottom:0" onclick="t.remove();g.remove()">Got it</button>');
document.querySelector('input').onchange=e=>{window.archivo=e.target.files[0].name;document.querySelector('#f').innerHTML='<div contenteditable="true">v</div>';
// The real page offers a setting of the account on top of the form, some time later.
setTimeout(()=>document.body.insertAdjacentHTML('beforeend','<div id="m" class="TUXModal-overlay" style="position:fixed;inset:0;background:#0008"><div role="dialog">Turn on automatic content checks?<button onclick="window.rechazado=1;m.remove();tour()">Cancel</button><button onclick="window.activado=1;m.remove()">Turn on</button></div></div>'),1000)}</script>`;
const INSTAGRAM = `<div role="button" onclick="d.hidden=false"><svg aria-label="Nueva publicación" width="20" height="20"></svg></div>
<div id="d" role="dialog" hidden><input type="file" hidden><div id="p"></div></div><script>
const d=document.querySelector('#d'),p=document.querySelector('#p');let paso=0;
window.siguiente=()=>{paso++;p.innerHTML=paso===1?'<button onclick="siguiente()">Siguiente</button>':'<div contenteditable="true"></div><button onclick="window.publicado=1">Compartir</button>'};
document.querySelector('input').onchange=e=>{window.archivo=e.target.files[0].name;p.innerHTML='<svg aria-label="Seleccionar recorte" width="20" height="20" onclick="r.hidden=false"></svg><span id="r" hidden onclick="window.recorte=1">Original</span><button onclick="siguiente()">Siguiente</button>'}</script>`;

test('deja el video y el texto puestos, no publica y no cierra la ventana', { skip: !CHROME && 'falta Chrome' }, async () => {
  const dir = carpeta(), video = join(dir, 'mi video.mp4'); writeFileSync(video, 'v');
  const app = express();
  app.get('/tiktok', (_q, r) => r.type('html').send(TIKTOK));
  app.get('/instagram', (_q, r) => r.type('html').send(INSTAGRAM));
  app.get('/login', (_q, r) => r.type('html').send('entra'));
  const s = app.listen(0, '127.0.0.1'); await once(s, 'listening');
  const base = `http://127.0.0.1:${s.address().port}`, puerto = 41000 + (process.pid % 9000);
  const navegador = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${puerto}`, `--user-data-dir=${join(dir, 'perfil')}`, '--no-first-run', '--use-mock-keychain', 'about:blank'], { stdio: 'ignore' });
  const conectar = async () => { for (let i = 0; i < 60; i++) { const b = await chromium.connectOverCDP(`http://127.0.0.1:${puerto}`).catch(() => null); if (b) return b; await new Promise((r) => setTimeout(r, 250)); } throw new Error('sin navegador'); };
  try {
    for (const red of ['tiktok', 'instagram']) {
      let browser = await conectar();
      const r = await prepararPublicacion({ browser, red, video, texto: 'Hola\n#uno', espera: 5000, url: `${base}/${red}` });
      assert.equal(r.estado, 'lista', r.mensaje);
      await browser.close();
      browser = await conectar();
      const pagina = browser.contexts()[0].pages().find((p) => p.url().endsWith(red));
      assert.ok(pagina, 'la ventana sigue abierta');
      const v = await pagina.evaluate(() => ({ archivo: window.archivo, publicado: window.publicado, recorte: window.recorte, activado: window.activado, rechazado: window.rechazado, cancelado: window.cancelado, texto: document.querySelector('[contenteditable]').innerText }));
      assert.equal(v.archivo, 'mi video.mp4');
      assert.equal(v.publicado, undefined);
      if (red === 'instagram') assert.equal(v.recorte, 1);
      else assert.deepEqual([v.rechazado, v.activado, v.cancelado], [1, undefined, undefined], 'no cambia los ajustes de la cuenta');
      assert.match(v.texto, /^Hola\n+#uno$/);
      await browser.close();
    }
    const browser = await conectar();
    assert.equal((await prepararPublicacion({ browser, red: 'tiktok', video, espera: 3000, url: `${base}/login` })).estado, 'sesion');
    await browser.close();
  } finally {
    navegador.kill(); await once(navegador, 'exit'); s.closeAllConnections(); s.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});

test('la ventana de una publicación se respeta media hora, y luego se cierra como las demás', () => {
  const ahora = Date.now(), min = 60000, subida = ['https://www.tiktok.com/tiktokstudio/upload?lang=es'];
  assert.equal(publicandoAhora(subida, ahora - 5 * min, ahora), true);
  assert.equal(publicandoAhora(['about:blank', 'https://www.instagram.com/'], ahora - 5 * min, ahora), true);
  assert.equal(publicandoAhora(subida, ahora - 31 * min, ahora), false);
  assert.equal(publicandoAhora(subida, undefined, ahora), false, 'nadie pidió publicar');
  assert.equal(publicandoAhora(['https://www.tiktok.com/@yo'], ahora, ahora), false);
});

test('si la IA contesta sin textos lo dice', async () => {
  const dir = carpeta(), app = express(); app.use(express.json());
  let r = {};
  registrarPublicacion(app, { dir, raiz: () => dir, cuenta: () => 'p', enCuenta: (_i, fn) => fn(), abrirNavegador: async () => null, escribir: async () => r });
  const s = app.listen(0, '127.0.0.1'); await once(s, 'listening');
  const pedir = async () => (await fetch(`http://127.0.0.1:${s.address().port}/api/publicar/texto`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json();
  try {
    for (r of [{}, { otra: 'x' }, 'hola', { tiktok: '  ' }, { tiktok: { a: 1 } }]) assert.match((await pedir()).error, /no escribió los textos/);
    r = { instagram: 'b' }; assert.deepEqual((await pedir()).textos, { tiktok: '', instagram: 'b' });
  } finally { s.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('leer la cuenta nunca usa la pestaña de una publicación a medias', async () => {
  const p = (url) => ({ url: () => url }), nueva = p('nueva');
  const ctx = (...urls) => { const pages = urls.map(p); return { pages: () => pages, newPage: async () => nueva }; };
  const subida = 'https://www.tiktok.com/tiktokstudio/upload', insta = 'https://www.instagram.com/';
  assert.equal(await paginaLibre(ctx(subida)), nueva);
  assert.equal(await paginaLibre(ctx(insta, subida)), nueva);
  assert.equal((await paginaLibre(ctx(subida, 'about:blank'))).url(), 'about:blank');
  assert.equal((await paginaLibre(ctx('about:blank', 'https://www.tiktok.com/@yo'))).url(), 'https://www.tiktok.com/@yo');
});
