import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { grabarCapturasDePlanes } from '../resources/motor/grabacion-web.mjs';

const toma = (id, inicio, web, extra = {}) => ({
  id, inicio, duracion: 2,
  recursos: [{ tipo: 'captura', descripcion: 'la web', ...(web ? { web } : {}) }, { tipo: 'texto', descripcion: 'titulo' }],
  necesitaPrompt: false, ...extra
});

function montar() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'grab-web-'));
  const dirPlanes = path.join(raiz, 'planes');
  fs.mkdirSync(dirPlanes);
  const web = { url: 'https://example.com', pasos: [{ accion: 'clic', texto: 'Entrar', t: 1 }] };
  const plan = { version: 1, escena: 'e1', numero: 1, duracion: 6, intencion: 'x', entrada: 'hash', tomas: [toma('e1-t1', 0, web), toma('e1-t2', 2, null), toma('e1-t3', 4, { ...web, url: 'https://fallara.test' })] };
  fs.writeFileSync(path.join(dirPlanes, 'escena-01.json'), JSON.stringify(plan));
  return { raiz, dirPlanes };
}

test('grabarCapturasDePlanes escribe fuente, sigue tras un fallo y guarda el fallo', async () => {
  const m = montar();
  try {
    const llamadas = [];
    const eventos = [];
    const grabar = async ({ url, duracion, salida }) => {
      llamadas.push({ url, duracion, salida });
      if (url.includes('fallara')) return { ok: false, salida, fallos: ['paso 1 (clic): no encontrado'] };
      fs.mkdirSync(path.dirname(salida), { recursive: true });
      fs.writeFileSync(salida, 'mp4');
      return { ok: true, salida, fallos: [] };
    };
    const r = await grabarCapturasDePlanes({ planes: { dirPlanes: m.dirPlanes }, carpetaInvestigacion: m.raiz, formato: 'vertical', onEvent: (e) => eventos.push(e), grabar });
    assert.equal(llamadas.length, 2);
    assert.equal(llamadas[0].duracion, 2);
    assert.equal(llamadas[0].salida, path.join(m.raiz, 'recursos', 'web', 'e1-t1.mp4'));
    const plan = JSON.parse(fs.readFileSync(path.join(m.dirPlanes, 'escena-01.json'), 'utf8'));
    assert.equal(plan.tomas[0].recursos[0].fuente, 'recursos/web/e1-t1.mp4');
    assert.equal(plan.tomas[2].recursos[0].fuente, undefined);
    assert.match(plan.tomas[2].recursos[0].fallo, /no encontrado/);
    assert.equal(plan.entrada, 'hash');
    assert.deepEqual({ ok: r.ok, fallidas: r.fallidas }, { ok: 1, fallidas: 1 });
    assert.ok(eventos.some((e) => /e1-t3/.test(e.message || '')));
  } finally { fs.rmSync(m.raiz, { recursive: true, force: true }); }
});

test('grabarCapturasDePlanes no vuelve a grabar un clip que ya existe', async () => {
  const m = montar();
  try {
    const grabar = async ({ url, salida }) => {
      if (url.includes('fallara')) return { ok: false, salida, fallos: ['sin red'] };
      fs.mkdirSync(path.dirname(salida), { recursive: true }); fs.writeFileSync(salida, 'mp4'); return { ok: true, salida, fallos: [] };
    };
    await grabarCapturasDePlanes({ planes: { dirPlanes: m.dirPlanes }, carpetaInvestigacion: m.raiz, formato: 'vertical', grabar });
    let otra = 0;
    await grabarCapturasDePlanes({ planes: { dirPlanes: m.dirPlanes }, carpetaInvestigacion: m.raiz, formato: 'vertical', grabar: async (a) => { otra++; return grabar(a); } });
    assert.equal(otra, 1, 'solo reintenta la toma que fallo');
  } finally { fs.rmSync(m.raiz, { recursive: true, force: true }); }
});

test('grabarCapturasDePlanes: un grabar que lanza no tumba la produccion', async () => {
  const m = montar();
  try {
    const r = await grabarCapturasDePlanes({ planes: { dirPlanes: m.dirPlanes }, carpetaInvestigacion: m.raiz, formato: 'vertical', grabar: async () => { throw new Error('Chrome no abre'); } });
    assert.equal(r.ok, 0);
    const plan = JSON.parse(fs.readFileSync(path.join(m.dirPlanes, 'escena-01.json'), 'utf8'));
    assert.match(plan.tomas[0].recursos[0].fallo, /Chrome no abre/);
  } finally { fs.rmSync(m.raiz, { recursive: true, force: true }); }
});

test('la plantilla de video respeta media.loop false y sigue en bucle por defecto', () => {
  const src = fs.readFileSync(new URL('../resources/motor/plantilla-video.tsx', import.meta.url), 'utf8');
  assert.match(src, /type Media = \{[^}]*loop\?: boolean/);
  assert.match(src, /<Video src=\{staticFile\(media\.path\)\} loop=\{media\.loop !== false\}/);
});
