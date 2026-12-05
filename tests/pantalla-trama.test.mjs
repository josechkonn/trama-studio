import assert from 'node:assert/strict';
import {test} from 'node:test';
import {grabarPantallaTrama} from '../resources/motor/montaje-material/pantalla-trama.mjs';

test('a screen shot of TRAMA Studio is recorded like Video explicativo, on the read-only app page', async () => {
  let pedido = null;
  const r = await grabarPantallaTrama({pasos: [{accion: 'clic', texto: 'Galería'}, {accion: 'esperar', segundos: 1}], duracion: 3.5, salida: '/tmp/GR01.mp4', formato: 'horizontal', puerto: 4949,
    grabar: async (a) => { pedido = a; return {ok: true, salida: a.salida, fallos: []}; }});
  assert.equal(pedido.url, 'http://localhost:4949/?grabacion=1');
  assert.equal(pedido.duracion, 3.5);
  assert.equal(pedido.formato, 'horizontal');
  assert.deepEqual(pedido.pasos.map((p) => p.accion), ['clic', 'esperar']);
  assert.equal(r.ok, true);
});

test('bad steps or a missing duration stop before opening the browser', async () => {
  let abierto = false;
  const grabar = async () => { abierto = true; return {ok: true}; };
  await assert.rejects(() => grabarPantallaTrama({pasos: [{accion: 'borrar'}], duracion: 2, salida: '/tmp/a.mp4', grabar}), /acción «borrar»/);
  await assert.rejects(() => grabarPantallaTrama({pasos: [{accion: 'clic', texto: 'A'}], salida: '/tmp/a.mp4', grabar}), /duración/);
  await assert.rejects(() => grabarPantallaTrama({pasos: [{accion: 'ir', url: 'https://otra.web'}], duracion: 2, salida: '/tmp/a.mp4', grabar}), /solo graba TRAMA Studio/);
  assert.equal(abierto, false);
});

test('a clip whose steps failed is reported as not recorded', async () => {
  const grabar = async (a) => ({ok: true, salida: a.salida, fallos: ['paso 1 (clic): no aparece «Galería»']});
  await assert.rejects(() => grabarPantallaTrama({pasos: [{accion: 'clic', texto: 'Galería'}], duracion: 2, salida: '/tmp/a.mp4', grabar}), /no aparece «Galería»/);
});
