import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { crearActualizador, requiereDescargaManual, URL_RELEASES } from '../electron/actualizador.js';

function falso(extra = {}) {
  const au = new EventEmitter();
  au.autoDownload = true; au.autoInstallOnAppQuit = true;
  au.llamadas = [];
  au.checkForUpdates = async () => { au.llamadas.push('check'); };
  au.downloadUpdate = async () => { au.llamadas.push('download'); };
  au.quitAndInstall = (silencioso, reabrir) => { au.llamadas.push(silencioso && reabrir ? 'install' : 'install-con-asistente'); };
  const estados = [];
  const abiertos = [];
  const act = crearActualizador({ autoUpdater: au, enviar: e => estados.push(e), abrirExterno: u => abiertos.push(u), plataforma: 'win32', empaquetado: true, appImage: false, ...extra });
  return { au, act, estados, abiertos };
}

test('requiereDescargaManual: mac y linux sin AppImage no se autoinstalan; win y AppImage sí', () => {
  assert.equal(requiereDescargaManual('darwin', false), true);
  assert.equal(requiereDescargaManual('linux', false), true);
  assert.equal(requiereDescargaManual('linux', true), false);
  assert.equal(requiereDescargaManual('win32', false), false);
});

test('no descarga sola: el usuario decide con el botón', () => {
  const { au } = falso();
  assert.equal(au.autoDownload, false);
  assert.equal(au.autoInstallOnAppQuit, true);
});

test('avisa cuando hay versión nueva y la descarga solo al pedirlo', async () => {
  const { au, act, estados } = falso();
  au.emit('update-available', { version: '1.2.0', releaseNotes: 'Mejoras' });
  assert.deepEqual(estados.at(-1), { fase: 'disponible', version: '1.2.0', notas: 'Mejoras', manual: false });
  await act.descargar();
  assert.deepEqual(au.llamadas, ['download']);
  au.emit('download-progress', { percent: 41.6 });
  assert.deepEqual(estados.at(-1), { fase: 'descargando', version: '1.2.0', porcentaje: 42 });
  au.emit('update-downloaded', { version: '1.2.0' });
  assert.equal(estados.at(-1).fase, 'lista');
  act.instalar();
  assert.deepEqual(au.llamadas, ['download', 'install']);
});

test('en mac descargar abre la página de releases en vez de instalar', async () => {
  const { au, act, abiertos } = falso({ plataforma: 'darwin' });
  au.emit('update-available', { version: '1.2.0' });
  await act.descargar();
  assert.deepEqual(abiertos, [URL_RELEASES]);
  assert.deepEqual(au.llamadas, []);
});

test('sin app empaquetada no consulta nada y un fallo de red no rompe', async () => {
  const dev = falso({ empaquetado: false });
  await dev.act.buscar();
  assert.deepEqual(dev.au.llamadas, []);
  const roto = falso();
  roto.au.checkForUpdates = async () => { throw new Error('sin red'); };
  await roto.act.buscar(true);
  assert.equal(roto.estados.at(-1).fase, 'error');
  await roto.act.buscar(false);
  assert.equal(roto.estados.at(-1).fase, 'error');
});

test('si ya está al día lo dice cuando el usuario lo pidió', async () => {
  const { au, act, estados } = falso();
  await act.buscar(true);
  au.emit('update-not-available', { version: '1.1.0' });
  assert.equal(estados.at(-1).fase, 'al-dia');
});
