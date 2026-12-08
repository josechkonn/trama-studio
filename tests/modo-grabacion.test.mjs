import assert from 'node:assert/strict';
import {test} from 'node:test';
import {esModoGrabacion, soloLectura} from '../src/modoGrabacion.ts';

test('the recording mode is only on with ?grabacion=1', () => {
  assert.equal(esModoGrabacion('?grabacion=1'), true);
  assert.equal(esModoGrabacion('?grabacion=0'), false);
  assert.equal(esModoGrabacion(''), false);
});

test('in recording mode the interface reads but never writes or runs anything', async () => {
  const llamadas = [];
  const fetchSeguro = soloLectura(async (input, init) => { llamadas.push([String(input), init?.method || 'GET']); return new Response('{}'); });
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'put']) {
    const r = await fetchSeguro('http://localhost:4949/api/workspace/proyectos', {method});
    assert.equal(r.status, 403);
    assert.match((await r.json()).error, /Modo grabación/);
  }
  const bloqueada = await fetchSeguro(new Request('http://localhost:4949/api/video/projects/x/render', {method: 'POST'}));
  assert.equal(bloqueada.status, 403);
  await fetchSeguro('http://localhost:4949/api/workspace/proyectos');
  assert.deepEqual(llamadas, [['http://localhost:4949/api/workspace/proyectos', 'GET']]);
});
