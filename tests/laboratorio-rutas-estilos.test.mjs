import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { registrarLaboratorio } from '../resources/motor/laboratorio/rutas.mjs';
import { promptArquitectoEstilos } from '../resources/motor/laboratorio/taller-estilos.mjs';
import { guardarEstiloUsuario } from '../resources/motor/estilos-paquete.mjs';

const manifest = {
  schemaVersion: 1,
  id: 'documental-oscuro',
  nombre: 'Documental Oscuro',
  descripcion: 'Ritmo rápido con tipografía condensada y alto contraste.',
  motorBase: 'explicativo',
  etapas: [
    { nombre: 'Guion', listo: 'guion.md', fase: 'guion' },
    { nombre: 'Video', listo: 'out/final.mp4', fase: 'video' }
  ]
};
const skillMd = '---\nname: documental-oscuro\ndescription: Documental oscuro.\n---\n\n# Documental Oscuro\n\n## Formato\nVertical.\n';

async function conServidor(fn) {
  const ws = mkdtempSync(join(tmpdir(), 'trama-rutas-estilos-'));
  const app = express();
  app.use(express.json());
  registrarLaboratorio(app, { raiz: () => ws, appSupport: ws, ejecutarAcp: async () => ({ chatText: '' }), extraerJson: () => null });
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn({ ws, base }); } finally { server.close(); rmSync(ws, { recursive: true, force: true }); }
}

const put = (url, body) => fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('PUT /api/estilos-usuario/:id/activo deactivates and reactivates a saved style', async () => {
  await conServidor(async ({ ws, base }) => {
    await guardarEstiloUsuario(ws, { manifest, skillMd });
    const r = await put(`${base}/api/estilos-usuario/documental-oscuro/activo`, { activo: false });
    assert.equal(r.status, 200);
    const datos = await r.json();
    assert.equal(datos.estilo.activo, false);
    assert.equal(datos.estilos.find((e) => e.id === 'documental-oscuro').activo, false);

    const lista = await (await fetch(`${base}/api/estilos-usuario`)).json();
    assert.equal(lista.estilos.find((e) => e.id === 'documental-oscuro').activo, false);

    const otra = await (await put(`${base}/api/estilos-usuario/documental-oscuro/activo`, { activo: true })).json();
    assert.equal(otra.estilo.activo, true);
  });
});

test('PUT /api/estilos-usuario/:id/activo rejects a non-boolean body and an unknown style', async () => {
  await conServidor(async ({ ws, base }) => {
    await guardarEstiloUsuario(ws, { manifest, skillMd });
    assert.equal((await put(`${base}/api/estilos-usuario/documental-oscuro/activo`, { activo: 'no' })).status, 400);
    assert.equal((await put(`${base}/api/estilos-usuario/no-existe/activo`, { activo: false })).status, 404);
  });
});

test('GET /api/estilos-usuario still lists styles without activo as active', async () => {
  await conServidor(async ({ ws, base }) => {
    await guardarEstiloUsuario(ws, { manifest, skillMd });
    const lista = await (await fetch(`${base}/api/estilos-usuario`)).json();
    assert.equal(lista.estilos[0].id, 'documental-oscuro');
    assert.equal(lista.estilos[0].activo, true);
  });
});

const crearSesion = async (base) => (await (await fetch(`${base}/api/laboratorio/estilos/sesiones`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json()).sesion;

test('PUT .../google-flow turns Google Flow on, off or back to the AI in the style being built', async () => {
  await conServidor(async ({ ws, base }) => {
    const { id } = await crearSesion(base);
    const url = `${base}/api/laboratorio/estilos/sesiones/${id}/google-flow`;
    const dir = join(ws, 'laboratorio', 'estilos-sesiones', id, 'paquete');
    const leer = (archivo) => JSON.parse(readFileSync(join(dir, archivo), 'utf8'));

    let r = await (await put(url, { valor: 'si' })).json();
    assert.equal(r.sesion.googleFlow, true);
    assert.equal(leer('manifest.json').googleFlow, true);

    // The toolbox and the selector under the chat follow the answer; a profile that brings ia-video cannot sneak it back.
    writeFileSync(join(dir, 'herramientas.json'), JSON.stringify({ version: 1, perfil: 'cinematografico', activas: ['2d'] }));
    writeFileSync(join(dir, 'interfaz.json'), JSON.stringify({ version: 1, camposPropios: [{ id: 'omni', tipo: 'select', etiqueta: 'Video con IA', opciones: [{ valor: 'no', etiqueta: 'No' }, { valor: 'imposibles', etiqueta: 'Solo imposibles' }], defecto: 'imposibles' }, { id: 'ritmo', tipo: 'toggle', etiqueta: 'Ritmo', defecto: true }] }));
    r = await (await put(url, { valor: 'no' })).json();
    assert.equal(r.sesion.googleFlow, false);
    assert.equal(leer('manifest.json').googleFlow, false);
    assert.equal(leer('herramientas.json').perfil, undefined);
    assert.ok(!leer('herramientas.json').activas.includes('ia-video'));
    assert.ok(leer('herramientas.json').activas.includes('color-grading'));
    assert.deepEqual(leer('interfaz.json').camposPropios.map((c) => c.id), ['ritmo']);

    r = await (await put(url, { valor: 'si' })).json();
    assert.ok(leer('herramientas.json').activas.includes('ia-video'));
    assert.deepEqual(leer('interfaz.json').camposPropios.map((c) => c.id), ['ritmo', 'omni']);
    assert.equal(r.sesion.borrador.capacidades.camposPropios.length, 2);

    r = await (await put(url, { valor: 'auto' })).json();
    assert.equal(r.sesion.googleFlow, undefined);
    assert.equal(leer('manifest.json').googleFlow, undefined);
    assert.equal((await put(url, { valor: 'quizas' })).status, 400);
    assert.equal((await put(`${base}/api/laboratorio/estilos/sesiones/no-existe/google-flow`, { valor: 'si' })).status, 404);
  });
});

test('the answer survives what the AI writes later and travels with the published style', async () => {
  await conServidor(async ({ ws, base }) => {
    const { id } = await crearSesion(base);
    await put(`${base}/api/laboratorio/estilos/sesiones/${id}/google-flow`, { valor: 'no' });
    const dir = join(ws, 'laboratorio', 'estilos-sesiones', id, 'paquete');
    const m = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')); delete m.googleFlow;
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify(m));
    writeFileSync(join(dir, 'herramientas.json'), JSON.stringify({ version: 1, activas: ['2d', 'ia-video'] }));
    await put(`${base}/api/laboratorio/estilos/sesiones/${id}/etapas`, { etapas: manifest.etapas });
    assert.equal(JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')).googleFlow, false);
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'herramientas.json'), 'utf8')).activas, ['2d']);

    await guardarEstiloUsuario(ws, { manifest: { ...manifest, googleFlow: false }, skillMd });
    const { sesion } = await (await fetch(`${base}/api/laboratorio/estilos/sesiones/desde-estilo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: manifest.id }) })).json();
    assert.equal(sesion.googleFlow, false);
  });
});

test('the architect is told what the creator chose about Google Flow', () => {
  const con = (googleFlow) => promptArquitectoEstilos({ mensaje: 'x', borrador: { manifest: { ...manifest, googleFlow } } });
  assert.match(con(true), /El creador ya decidió que este estilo SÍ usa Google Flow/);
  assert.match(con(false), /El creador ya decidió que este estilo NO usa Google Flow/);
  assert.match(con(undefined), /Decide tú si este estilo la enciende/);
});
