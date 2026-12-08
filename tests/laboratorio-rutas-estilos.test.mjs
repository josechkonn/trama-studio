import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { registrarLaboratorio } from '../resources/motor/laboratorio/rutas.mjs';
import { guardarEstiloUsuario } from '../resources/motor/estilos-paquete.mjs';

const manifest = {
  schemaVersion: 1,
  id: 'documental-oscuro',
  nombre: 'Documental Oscuro',
  descripcion: 'Ritmo rápido con tipografía condensada y alto contraste.',
  motorBase: 'documental',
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
