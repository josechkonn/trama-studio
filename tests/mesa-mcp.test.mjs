import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearManejadorMesaMcp, leerMesa, mcpMesa } from '../resources/motor/mesa-mcp.mjs';

const conProyecto = (fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-mesa-'));
  return Promise.resolve(fn(dir)).finally(() => rmSync(dir, { recursive: true, force: true }));
};

test('publicar crea una tarjeta con id, estado y fecha y la guarda en mesa.json', () => conProyecto(async (dir) => {
  const m = crearManejadorMesaMcp({ proyectoDir: dir });
  const r = JSON.parse(await m.call('publicar', { titulo: 'Pruebas de recorte', tipo: 'nota', contenido: 'Listas **4** pruebas.', etapa: 'video' }));
  assert.equal(r.ok, true);
  const tarjetas = leerMesa(dir);
  assert.equal(tarjetas.length, 1);
  assert.equal(tarjetas[0].id, r.id);
  assert.equal(tarjetas[0].estado, 'listo');
  assert.equal(tarjetas[0].etapa, 'video');
  assert.ok(Date.parse(tarjetas[0].actualizado));
}));

test('publicar con el mismo id actualiza la tarjeta en vez de duplicarla', () => conProyecto(async (dir) => {
  const m = crearManejadorMesaMcp({ proyectoDir: dir });
  await m.call('publicar', { id: 'recorte', titulo: 'Recorte', tipo: 'progreso', porcentaje: 30, estado: 'en-curso' });
  await m.call('publicar', { id: 'recorte', titulo: 'Recorte', tipo: 'progreso', porcentaje: 100, estado: 'listo' });
  const t = leerMesa(dir);
  assert.equal(t.length, 1);
  assert.equal(t[0].porcentaje, 100);
  assert.equal(t[0].estado, 'listo');
}));

test('publicar valida cada tipo: checklist con items, progreso 0–100, archivo dentro del proyecto, enlace http(s)', () => conProyecto(async (dir) => {
  mkdirSync(join(dir, 'material'));
  writeFileSync(join(dir, 'material', 'RC01.png'), 'x');
  const m = crearManejadorMesaMcp({ proyectoDir: dir });
  await m.call('publicar', { titulo: 'Pasos', tipo: 'checklist', items: [{ texto: 'Grabar', hecho: true }, { texto: 'Recortar' }] });
  await m.call('publicar', { titulo: 'RC01', tipo: 'archivo', ruta: 'material/RC01.png' });
  await m.call('publicar', { titulo: 'Referencia', tipo: 'enlace', url: 'https://example.com/a' });
  const t = leerMesa(dir);
  assert.deepEqual(t.find((x) => x.tipo === 'checklist').items, [{ texto: 'Grabar', hecho: true }, { texto: 'Recortar', hecho: false }]);
  await assert.rejects(() => m.call('publicar', { titulo: 'x', tipo: 'checklist', items: [] }), /items/i);
  await assert.rejects(() => m.call('publicar', { titulo: 'x', tipo: 'progreso', porcentaje: 120 }), /0 y 100/);
  await assert.rejects(() => m.call('publicar', { titulo: 'x', tipo: 'archivo', ruta: '../fuera.png' }), /proyecto/i);
  await assert.rejects(() => m.call('publicar', { titulo: 'x', tipo: 'archivo', ruta: 'material/no-existe.png' }), /no existe/i);
  await assert.rejects(() => m.call('publicar', { titulo: 'x', tipo: 'enlace', url: 'javascript:alert(1)' }), /http/i);
  await assert.rejects(() => m.call('publicar', { tipo: 'nota', contenido: 'sin titulo' }), /título/i);
  await assert.rejects(() => m.call('publicar', { titulo: 'x', tipo: 'raro' }), /tipo/i);
  assert.equal(leerMesa(dir).length, 3);
}));

test('listar y retirar: listar devuelve las tarjetas; retirar borra por id y avisa si no existe', () => conProyecto(async (dir) => {
  const m = crearManejadorMesaMcp({ proyectoDir: dir });
  await m.call('publicar', { id: 'a', titulo: 'A', tipo: 'nota', contenido: 'uno' });
  await m.call('publicar', { id: 'b', titulo: 'B', tipo: 'nota', contenido: 'dos' });
  assert.deepEqual(JSON.parse(await m.call('listar', {})).tarjetas.map((x) => x.id).sort(), ['a', 'b']);
  await m.call('retirar', { id: 'a' });
  assert.deepEqual(leerMesa(dir).map((x) => x.id), ['b']);
  await assert.rejects(() => m.call('retirar', { id: 'zzz' }), /no existe/i);
}));

test('leerMesa tolera archivo ausente o corrupto y mcpMesa describe el servidor', () => conProyecto((dir) => {
  assert.deepEqual(leerMesa(dir), []);
  writeFileSync(join(dir, 'mesa.json'), '{rota');
  assert.deepEqual(leerMesa(dir), []);
  const d = mcpMesa({ proyecto: dir });
  assert.equal(d[0].name, 'mesa-trama');
  assert.equal(d[0].env.TRAMA_PROYECTO, dir);
  assert.deepEqual(mcpMesa({ proyecto: '' }), []);
  assert.equal(existsSync(join(dir, 'mesa.json')), true);
}));
