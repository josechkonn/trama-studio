import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync, symlinkSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearManejadorReferenciasMcp, mcpReferenciasPlano, leerClaveGemini } from '../resources/motor/referencia-plano/mcp.mjs';

const conProyecto = (fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-refmcp-'));
  return Promise.resolve(fn(dir)).finally(() => rmSync(dir, { recursive: true, force: true }));
};
const rasterizar = async (items) => { for (const it of items) writeFileSync(it.salida, 'png'); };
const spec = { formato: 'horizontal', planos: [{ numero: 1, escala: 'medio', sujetos: [{ tipo: 'persona', etiqueta: 'José', x: 0.33 }] }] };

test('generar_referencias lee guiones/referencias.json y dibuja las láminas del proyecto', () => conProyecto(async (dir) => {
  mkdirSync(join(dir, 'guiones'));
  writeFileSync(join(dir, 'guiones', 'referencias.json'), JSON.stringify(spec));
  const m = crearManejadorReferenciasMcp({ proyectoDir: dir, rasterizar });
  const r = JSON.parse(await m.call('generar_referencias', {}));
  assert.equal(r.ok, true);
  assert.deepEqual(r.planos.map((p) => p.lamina), ['referencias/P01.png']);
  assert.ok(r.planos[0].distanciaM > 1);
  assert.ok(existsSync(join(dir, 'referencias', 'P01.png')));
}));

test('generar_referencias acepta los planos en línea, guarda el archivo y pide IA solo con clave', () => conProyecto(async (dir) => {
  const llamadas = [];
  const generarImagen = async ({ salida }) => { llamadas.push(salida); writeFileSync(salida, 'ia'); };
  const sinClave = crearManejadorReferenciasMcp({ proyectoDir: dir, rasterizar, generarImagen });
  const r1 = JSON.parse(await sinClave.call('generar_referencias', { especificacion: spec, ia: true }));
  assert.ok(existsSync(join(dir, 'guiones', 'referencias.json')));
  assert.equal(llamadas.length, 0);
  assert.match(r1.avisos.join(' '), /clave/i);
  const conClave = crearManejadorReferenciasMcp({ proyectoDir: dir, apiKey: 'k', rasterizar, generarImagen });
  const r2 = JSON.parse(await conClave.call('generar_referencias', { ia: true }));
  assert.equal(llamadas.length, 1);
  assert.equal(r2.planos[0].ilustracion, 'referencias/P01_ia.png');
}));

test('generar_referencias explica qué falta y rechaza rutas fuera del proyecto', () => conProyecto(async (dir) => {
  const m = crearManejadorReferenciasMcp({ proyectoDir: dir, rasterizar });
  await assert.rejects(m.call('generar_referencias', {}), /guiones\/referencias\.json/);
  await assert.rejects(m.call('generar_referencias', { archivo: '../fuera.json' }), /dentro de la carpeta del proyecto/);
  await assert.rejects(m.call('generar_referencias', { especificacion: { planos: [{ numero: 1, escala: 'enorme' }] } }), /escala/);
}));

test('formato_referencias describe escalas, ángulos y campos con distancias de ejemplo', () => conProyecto(async (dir) => {
  const m = crearManejadorReferenciasMcp({ proyectoDir: dir, rasterizar });
  const t = await m.call('formato_referencias', { formato: 'vertical', lenteMm: 26 });
  for (const k of ['primer-plano', 'contrapicado', 'tres-cuartos-izq', 'profundidadM', 'zonaTexto', 'lenteMm']) assert.ok(t.includes(k), `falta ${k}`);
  assert.match(t, /medio.*m/);
  assert.deepEqual(m.tools.map((x) => x.name).sort(), ['formato_referencias', 'generar_referencias', 'registrar_ilustracion']);
}));

test('mcpReferenciasPlano nunca pone la clave en el descriptor: solo el proyecto y la carpeta de datos', () => {
  const [d] = mcpReferenciasPlano({ proyecto: '/p', appSupport: '/datos', apiKey: 'secreta' });
  assert.equal(d.name, 'referencias-plano');
  assert.equal(d.env.TRAMA_PROYECTO, '/p');
  assert.equal(d.env.TRAMA_APP_SUPPORT, '/datos');
  assert.doesNotMatch(JSON.stringify(d), /secreta/);
  assert.equal(d.env.GEMINI_API_KEY, undefined);
  assert.equal(mcpReferenciasPlano({ proyecto: '/p', dirEstilo: '/e' })[0].env.TRAMA_ESTILO_DIR, '/e');
  assert.deepEqual(mcpReferenciasPlano({}), []);
});

test('leerClaveGemini: variable de entorno primero, luego la cuenta guardada en la carpeta de datos', () => conProyecto(async (dir) => {
  assert.equal(leerClaveGemini({ env: { GEMINI_API_KEY: ' a ' }, appSupport: dir }), 'a');
  assert.equal(leerClaveGemini({ env: { GOOGLE_API_KEY: 'b' }, appSupport: dir }), 'b');
  assert.equal(leerClaveGemini({ env: {}, appSupport: dir }), '');
  mkdirSync(join(dir, 'data', 'voz'), { recursive: true });
  writeFileSync(join(dir, 'data', 'voz', 'cuenta.json'), JSON.stringify({ apiKey: 'c' }));
  assert.equal(leerClaveGemini({ env: {}, appSupport: dir }), 'c');
}));

test('generar_referencias solo escribe en guiones/*.json y no sigue un enlace de guiones/ hacia fuera', () => conProyecto(async (dir) => {
  const m = crearManejadorReferenciasMcp({ proyectoDir: dir, rasterizar });
  writeFileSync(join(dir, 'package.json'), '{"name":"x"}');
  await assert.rejects(m.call('generar_referencias', { archivo: 'package.json', especificacion: spec }), /guiones\/<nombre>\.json/);
  assert.equal(readFileSync(join(dir, 'package.json'), 'utf8'), '{"name":"x"}');
  const fuera = mkdtempSync(join(tmpdir(), 'trama-fuera-'));
  try {
    symlinkSync(fuera, join(dir, 'guiones'));
    await assert.rejects(m.call('generar_referencias', { especificacion: spec }), /enlace/);
    assert.equal(existsSync(join(fuera, 'referencias.json')), false);
  } finally { rmSync(fuera, { recursive: true, force: true }); }
}));

test('registrar_ilustracion pone en la ficha del plano la imagen que dibujó el director', () => conProyecto(async (dir) => {
  const m = crearManejadorReferenciasMcp({ proyectoDir: dir, rasterizar });
  await m.call('generar_referencias', { especificacion: spec });
  mkdirSync(join(dir, 'material'));
  writeFileSync(join(dir, 'material', 'P01_dibujo.png'), 'img');
  const r = JSON.parse(await m.call('registrar_ilustracion', { numero: 1, ruta: 'material/P01_dibujo.png' }));
  assert.equal(r.ok, true);
  const { leerReferencias } = await import('../resources/motor/referencia-plano/generar.mjs');
  assert.equal(leerReferencias(dir).planos[0].ilustracion, 'material/P01_dibujo.png');
  await assert.rejects(m.call('registrar_ilustracion', { numero: 7, ruta: 'material/P01_dibujo.png' }), /plano 7/);
  await assert.rejects(m.call('registrar_ilustracion', { numero: 1, ruta: 'material/no.png' }), /no existe/);
  await assert.rejects(m.call('registrar_ilustracion', { numero: 1, ruta: '../x.png' }), /dentro de la carpeta/);
  // Regenerating the sheets keeps an illustration the director registered.
  await m.call('generar_referencias', {});
  assert.equal(leerReferencias(dir).planos[0].ilustracion, 'material/P01_dibujo.png');
}));
