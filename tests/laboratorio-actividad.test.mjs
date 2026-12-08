import test from 'node:test';
import assert from 'node:assert/strict';
import { crearRegistroActividad } from '../resources/motor/laboratorio/actividad.mjs';

const tool = (id, operation, target, name = 'X') => ({ type: 'tool_start', tool: { id, name, operation, target } });

test('tool_start crea una entrada de herramienta en curso y tool_complete la marca ok', () => {
  const r = crearRegistroActividad({ base: '/w/borrador' });
  r.onEvent(tool('a', 'read', '/w/borrador/src/x.ts'));
  let [e] = r.lista();
  assert.equal(e.tipo, 'herramienta');
  assert.equal(e.estado, 'en-curso');
  assert.match(e.texto, /^Leyendo src\/x\.ts$/);
  r.onEvent({ type: 'tool_complete', toolId: 'a' });
  [e] = r.lista();
  assert.equal(e.estado, 'ok');
  assert.equal(r.lista().length, 1);
});

test('verbos por operación y nombre', () => {
  const r = crearRegistroActividad();
  r.onEvent(tool('1', 'edit', 'a.js'));
  r.onEvent(tool('2', 'write', 'b.js'));
  r.onEvent(tool('3', 'exec', 'ls'));
  r.onEvent(tool('4', 'other', 'q', 'WebSearch'));
  r.onEvent(tool('5', 'other', 'q', 'Foo'));
  const t = r.lista().map((e) => e.texto);
  assert.match(t[0], /^Escribiendo/);
  assert.match(t[1], /^Escribiendo/);
  assert.match(t[2], /^Ejecutando/);
  assert.match(t[3], /^Buscando en la web/);
  assert.match(t[4], /^Usando Foo/);
});

test('el destino se recorta a 120 caracteres', () => {
  const r = crearRegistroActividad();
  r.onEvent(tool('1', 'exec', 'x'.repeat(400)));
  assert.ok(r.lista()[0].texto.length <= 'Ejecutando '.length + 120);
});

test('thinking_delta se acumula en una sola entrada rodante con las últimas 280 letras', () => {
  const r = crearRegistroActividad();
  r.onEvent({ type: 'thinking_delta', delta: 'hola   \n mundo ' });
  r.onEvent({ type: 'thinking_delta', delta: 'y '.repeat(300) });
  const l = r.lista();
  assert.equal(l.length, 1);
  assert.equal(l[0].tipo, 'pensando');
  assert.ok(l[0].texto.length <= 280);
  assert.ok(!/\s{2}/.test(l[0].texto));
  r.onEvent(tool('a', 'read', 'f'));
  r.onEvent({ type: 'thinking_delta', delta: 'otra' });
  assert.equal(r.lista().filter((e) => e.tipo === 'pensando').length, 2);
});

test('líneas de reintento 🔄/⚡ se vuelven avisos', () => {
  const r = crearRegistroActividad();
  r.onEvent({ type: 'thinking_delta', delta: '\n⚡ Sin capacidad; reintentando…\n' });
  const l = r.lista();
  assert.equal(l.length, 1);
  assert.equal(l[0].tipo, 'aviso');
  assert.match(l[0].texto, /reintentando/);
});

test('text_delta muestra un contador y nunca el texto crudo', () => {
  const r = crearRegistroActividad();
  r.onEvent({ type: 'text_delta', delta: '{"respuesta":"secreto"' });
  r.onEvent({ type: 'text_delta', delta: '}' });
  const l = r.lista();
  assert.equal(l.length, 1);
  assert.equal(l[0].tipo, 'texto');
  assert.match(l[0].texto, /Redactando la respuesta… \(23 caracteres\)/);
  assert.ok(!l[0].texto.includes('secreto'));
});

test('máximo de entradas: descarta las más viejas', () => {
  const r = crearRegistroActividad({ max: 3 });
  for (let i = 0; i < 6; i++) r.onEvent(tool(String(i), 'read', `f${i}`));
  const l = r.lista();
  assert.equal(l.length, 3);
  assert.match(l[0].texto, /f3$/);
});

test('eventos desconocidos o malformados se ignoran sin lanzar', () => {
  const r = crearRegistroActividad();
  assert.doesNotThrow(() => { r.onEvent(null); r.onEvent({}); r.onEvent({ type: 'zzz' }); r.onEvent({ type: 'tool_start' }); r.onEvent({ type: 'tool_complete', toolId: 'nope' }); });
  assert.deepEqual(r.lista(), []);
});

test('lista devuelve una copia y los ids son únicos', () => {
  const r = crearRegistroActividad();
  r.onEvent(tool('a', 'read', 'f'));
  r.onEvent(tool('b', 'read', 'g'));
  const l = r.lista();
  assert.notEqual(new Set(l.map((e) => e.id)).size, 1);
  l.pop();
  assert.equal(r.lista().length, 2);
});
