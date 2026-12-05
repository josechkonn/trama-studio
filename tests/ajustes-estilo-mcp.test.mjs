import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearManejadorAjustesMcp, leerAjustesEstilo, escribirAjustesEstilo } from '../resources/motor/ajustes-estilo-mcp.mjs';

const campos = [
  { id: 'modo-cine', tipo: 'select', etiqueta: 'Modo', opciones: [{ valor: 'auto', etiqueta: 'Auto' }, { valor: 'pulso', etiqueta: 'Pulso' }], defecto: 'auto', destino: 'ambos' },
  { id: 'rodaje', tipo: 'select', etiqueta: 'Rodaje', opciones: [{ valor: 'solo', etiqueta: 'Solo' }, { valor: 'con-ayuda', etiqueta: 'Con ayuda' }], defecto: 'solo', destino: 'director' },
  { id: 'subtitulos', tipo: 'toggle', etiqueta: 'Subtítulos', defecto: false, destino: 'render' },
  { id: 'cortes', tipo: 'numero', etiqueta: 'Cortes', min: 1, max: 10, defecto: 3, destino: 'ambos' }
];

function conProyecto(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'trama-ajustes-'));
  return Promise.resolve(fn(dir)).finally(() => rmSync(dir, { recursive: true, force: true }));
}

test('leer_ajustes devuelve cada campo con su valor actual, su defecto y sus opciones', () => conProyecto(async (dir) => {
  escribirAjustesEstilo(dir, { 'modo-cine': 'pulso' });
  const m = crearManejadorAjustesMcp({ proyectoDir: dir, camposPropios: campos });
  const r = JSON.parse(await m.call('leer_ajustes', {}));
  const modo = r.campos.find((c) => c.id === 'modo-cine');
  assert.equal(modo.valor, 'pulso');
  assert.deepEqual(modo.opciones, ['auto', 'pulso']);
  assert.equal(r.campos.find((c) => c.id === 'rodaje').valor, 'solo');
}));

test('cambiar_ajuste valida el valor contra el campo y lo guarda en ajustes-estilo.json', () => conProyecto(async (dir) => {
  const m = crearManejadorAjustesMcp({ proyectoDir: dir, camposPropios: campos });
  const r = JSON.parse(await m.call('cambiar_ajuste', { id: 'rodaje', valor: 'con-ayuda' }));
  assert.equal(r.ok, true);
  assert.deepEqual(leerAjustesEstilo(dir), { rodaje: 'con-ayuda' });
  assert.ok(existsSync(join(dir, 'ajustes-estilo.json')));
  await m.call('cambiar_ajuste', { id: 'subtitulos', valor: true });
  await m.call('cambiar_ajuste', { id: 'cortes', valor: 7 });
  assert.deepEqual(leerAjustesEstilo(dir), { rodaje: 'con-ayuda', subtitulos: true, cortes: 7 });
}));

test('cambiar_ajuste rechaza campos que no existen y valores fuera de las opciones o del rango', () => conProyecto(async (dir) => {
  const m = crearManejadorAjustesMcp({ proyectoDir: dir, camposPropios: campos });
  await assert.rejects(() => m.call('cambiar_ajuste', { id: 'inventado', valor: 'x' }), /no existe/i);
  await assert.rejects(() => m.call('cambiar_ajuste', { id: 'modo-cine', valor: 'tension' }), /opciones/i);
  await assert.rejects(() => m.call('cambiar_ajuste', { id: 'cortes', valor: 99 }), /rango|entre/i);
  assert.deepEqual(leerAjustesEstilo(dir), {});
}));

test('leerAjustesEstilo tolera archivo ausente o corrupto', () => conProyecto((dir) => {
  assert.deepEqual(leerAjustesEstilo(dir), {});
  escribirAjustesEstilo(dir, { a: 1 });
  assert.deepEqual(leerAjustesEstilo(dir), { a: 1 });
}));
