import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import {
  crearActualizador,
  elegirEnlaceDescarga,
  esVersionMayor,
  requiereDescargaManual,
  URL_RELEASES
} from '../electron/actualizador.js';

function falso(extra = {}) {
  const au = new EventEmitter();
  au.autoDownload = true; au.autoInstallOnAppQuit = true;
  au.llamadas = [];
  au.checkForUpdates = async () => { au.llamadas.push('check'); };
  au.downloadUpdate = async () => { au.llamadas.push('download'); };
  au.quitAndInstall = (silencioso, reabrir) => { au.llamadas.push(`quitAndInstall(${silencioso}, ${reabrir})`); };
  au.install = (silencioso, reabrir) => { au.llamadas.push(`install(${silencioso}, ${reabrir})`); return true; };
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
});

test('avisa cuando hay versión nueva y la descarga solo al pedirlo', async () => {
  const { au, act, estados } = falso();
  au.emit('update-available', { version: '1.2.0', releaseNotes: 'Mejoras' });
  assert.deepEqual(estados.at(-1), {
    fase: 'disponible',
    version: '1.2.0',
    notas: 'Mejoras',
    manual: false,
    urlDescarga: URL_RELEASES,
    etiquetaPlataforma: 'Windows'
  });
  await act.descargar();
  assert.deepEqual(au.llamadas, ['download']);
  au.emit('download-progress', { percent: 41.6 });
  assert.deepEqual(estados.at(-1), { fase: 'descargando', version: '1.2.0', porcentaje: 42 });
  au.emit('update-downloaded', { version: '1.2.0' });
  assert.equal(estados.at(-1).fase, 'lista');
  act.instalar();
  assert.deepEqual(estados.at(-1), { fase: 'instalando', version: '1.2.0' });
  assert.deepEqual(au.llamadas, ['download', 'quitAndInstall(false, true)'], 'Windows shows the installer progress and reopens the app');
});

test('en Windows nunca instala en silencio al cerrar: abre el instalador con su barra de progreso', async () => {
  const { au, act } = falso();
  assert.equal(au.autoInstallOnAppQuit, false);
  act.alCerrar();
  assert.deepEqual(au.llamadas, [], 'nothing to install yet');
  au.emit('update-downloaded', { version: '1.2.0' });
  act.alCerrar();
  act.alCerrar();
  assert.deepEqual(au.llamadas, ['install(false, false)']);
});

test('tras «Reiniciar y actualizar» cerrar la app no lanza un segundo instalador', () => {
  const { au, act } = falso();
  au.emit('update-downloaded', { version: '1.2.0' });
  act.instalar();
  act.alCerrar();
  assert.deepEqual(au.llamadas, ['quitAndInstall(false, true)']);
});

test('en Linux (AppImage) mantiene la instalación al cerrar de electron-updater', () => {
  const { au, act } = falso({ plataforma: 'linux', appImage: true });
  assert.equal(au.autoInstallOnAppQuit, true);
  au.emit('update-downloaded', { version: '1.2.0' });
  act.alCerrar();
  assert.deepEqual(au.llamadas, []);
  act.instalar();
  assert.deepEqual(au.llamadas, ['quitAndInstall(true, true)']);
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

test('esVersionMayor compara semver correctamente', () => {
  assert.equal(esVersionMayor('v1.1.2', '1.1.1'), true);
  assert.equal(esVersionMayor('1.2.0', '1.1.9'), true);
  assert.equal(esVersionMayor('1.1.1', '1.1.1'), false);
  assert.equal(esVersionMayor('1.0.9', '1.1.0'), false);
});

test('elegirEnlaceDescarga selecciona el instalador exacto según OS y arquitectura', () => {
  const assets = [
    { name: 'TRAMA-Studio-1.1.2-mac-arm64.dmg', browser_download_url: 'https://dl/mac-arm64.dmg' },
    { name: 'TRAMA-Studio-1.1.2-mac-x64.dmg', browser_download_url: 'https://dl/mac-x64.dmg' },
    { name: 'TRAMA-Studio-1.1.2-win-x64.exe', browser_download_url: 'https://dl/win-x64.exe' },
    { name: 'TRAMA-Studio-1.1.2-linux-x86_64.AppImage', browser_download_url: 'https://dl/linux.AppImage' },
    { name: 'TRAMA-Studio-1.1.2-linux-amd64.deb', browser_download_url: 'https://dl/linux.deb' }
  ];
  assert.equal(elegirEnlaceDescarga(assets, { plataforma: 'darwin', arch: 'arm64' }), 'https://dl/mac-arm64.dmg');
  assert.equal(elegirEnlaceDescarga(assets, { plataforma: 'darwin', arch: 'x64' }), 'https://dl/mac-x64.dmg');
  assert.equal(elegirEnlaceDescarga(assets, { plataforma: 'win32', arch: 'x64' }), 'https://dl/win-x64.exe');
  assert.equal(elegirEnlaceDescarga(assets, { plataforma: 'win32', arch: 'arm64' }), 'https://dl/win-x64.exe');
  assert.equal(elegirEnlaceDescarga(assets, { plataforma: 'linux', appImage: true }), 'https://dl/linux.AppImage');
  assert.equal(elegirEnlaceDescarga(assets, { plataforma: 'linux', appImage: false }), 'https://dl/linux.deb');
});

test('respaldo con GitHub Releases avisa y abre el instalador directo si electron-updater falla (sin latest.yml)', async () => {
  const mockRelease = {
    tag_name: 'v1.1.2',
    body: 'Nuevas mejoras',
    html_url: 'https://github.com/josechkonn/trama-studio/releases/tag/v1.1.2',
    assets: [
      { name: 'TRAMA-Studio-1.1.2-win-x64.exe', browser_download_url: 'https://github.com/josechkonn/trama-studio/releases/download/v1.1.2/TRAMA-Studio-1.1.2-win-x64.exe' },
      { name: 'TRAMA-Studio-1.1.2-mac-arm64.dmg', browser_download_url: 'https://github.com/josechkonn/trama-studio/releases/download/v1.1.2/TRAMA-Studio-1.1.2-mac-arm64.dmg' }
    ]
  };
  const { au, act, estados, abiertos } = falso({
    plataforma: 'win32',
    arch: 'x64',
    versionActual: '1.1.0',
    fetchImpl: async () => new Response(JSON.stringify(mockRelease), { status: 200 })
  });
  au.checkForUpdates = async () => { throw new Error('Cannot find latest.yml'); };

  await act.buscar(false);
  assert.equal(estados.at(-1).fase, 'disponible');
  assert.equal(estados.at(-1).version, '1.1.2');
  assert.equal(estados.at(-1).urlDescarga, mockRelease.assets[0].browser_download_url);

  await act.descargar();
  assert.deepEqual(abiertos, [mockRelease.assets[0].browser_download_url]);
});

test('si el instalador no llega a abrirse, el aviso vuelve a «lista» con el error en vez de quedarse en «instalando»', () => {
  const { au, act, estados } = falso();
  au.emit('update-downloaded', { version: '1.2.0' });
  act.instalar();
  au.emit('error', new Error('spawn EACCES'));
  assert.deepEqual(estados.at(-1), { fase: 'lista', version: '1.2.0', error: 'No se pudo abrir el instalador: spawn EACCES' });
  act.alCerrar();
  assert.deepEqual(au.llamadas, ['quitAndInstall(false, true)', 'install(false, false)'], 'closing the app can try again');
});
