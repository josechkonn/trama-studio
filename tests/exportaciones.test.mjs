import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cancelarExportacion, estadoExportacion, exportar, seguirExportacion } from '../src/exportaciones.ts';

// Leaving the project screen must not stop its export: the export lives in the app and the screen only watches it.
function servidor() {
  let control, señal;
  const cuerpo = new ReadableStream({ start(c) { control = c; } });
  const codificador = new TextEncoder();
  return {
    fetchImpl: async (_url, opciones) => { señal = opciones.signal; señal.addEventListener('abort', () => { try { control.error(new Error('aborted')); } catch {} }); return new Response(cuerpo); },
    enviar: (dato) => control.enqueue(codificador.encode(`data: ${JSON.stringify(dato)}\n\n`)),
    crudo: (texto) => control.enqueue(codificador.encode(texto)),
    cerrar: () => control.close(),
    abortado: () => señal.aborted
  };
}
const turno = () => new Promise((r) => setTimeout(r, 5));

test('an export keeps going when its screen closes and shows its progress and result on return', async () => {
  const s = servidor();
  const vistos = [];
  const dejar = seguirExportacion('a', (e) => vistos.push(e));
  const fin = exportar('a', { url: 'x', fetchImpl: s.fetchImpl });
  s.enviar({ type: 'progress', stage: 'render', progress: 0.3 });
  await turno();
  assert.equal(vistos.at(-1).progress, 30);
  dejar();
  s.enviar({ type: 'progress', stage: 'render', progress: 0.6 });
  await turno();
  assert.equal(s.abortado(), false);
  assert.equal(vistos.at(-1).progress, 30, 'a closed screen is not called');
  assert.deepEqual([estadoExportacion('a').activa, estadoExportacion('a').progress], [true, 60]);
  assert.equal(estadoExportacion('b'), null, 'another project does not see it');
  s.enviar({ type: 'done', videoPath: '/v.mp4', videoUrl: '/v', revision: 2 });
  s.cerrar();
  await fin;
  const e = estadoExportacion('a');
  assert.deepEqual([e.activa, e.stage, e.progress, e.error], [false, 'Video exportado', 100, '']);
  assert.equal(e.resultado.revision, 2);
});

test('a second export of the same project is refused while the first one runs', async () => {
  const s = servidor();
  let otra = 0;
  const fin = exportar('doble', { url: 'x', fetchImpl: s.fetchImpl });
  await exportar('doble', { url: 'x', fetchImpl: async () => { otra++; } });
  assert.equal(otra, 0);
  s.enviar({ type: 'done', videoPath: '/v.mp4', videoUrl: '/v' }); s.cerrar();
  await fin;
});

test('errors, an event split in two chunks and a stream without a video are reported', async () => {
  const s = servidor();
  const fin = exportar('c', { url: 'x', fetchImpl: s.fetchImpl });
  s.crudo('data: {"type":"err'); s.crudo('or","message":"sin espacio"}\n\n');
  await fin;
  assert.deepEqual([estadoExportacion('c').activa, estadoExportacion('c').error], [false, 'sin espacio']);

  const v = servidor();
  const vacio = exportar('d', { url: 'x', fetchImpl: v.fetchImpl });
  v.cerrar(); await vacio;
  assert.match(estadoExportacion('d').error, /sin confirmar un archivo/);

  await exportar('e', { url: 'x', fetchImpl: async () => new Response(JSON.stringify({ error: 'ocupado' }), { status: 409 }) });
  assert.equal(estadoExportacion('e').error, 'ocupado');
});

test('only an explicit cancel stops it, without an error', async () => {
  const s = servidor();
  const fin = exportar('f', { url: 'x', fetchImpl: s.fetchImpl });
  await turno();
  cancelarExportacion('f');
  await fin;
  assert.equal(s.abortado(), true);
  assert.deepEqual([estadoExportacion('f').activa, estadoExportacion('f').stage, estadoExportacion('f').error], [false, 'Exportación cancelada', '']);
});
