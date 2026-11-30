import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, symlink, readlink, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cambiarRaiz, moverContenido, reescribirRutas, rutaVigente, validarDestino } from '../resources/motor/almacenamiento.mjs';

test('cambiarRaiz solo cambia la carpeta completa', () => {
  const texto = JSON.stringify({ a: '/m/TRAMA Studio/p/x.mp4', b: '/m/TRAMA Studio', c: '/m/TRAMA Studio Old/y' });
  const nuevo = JSON.parse(cambiarRaiz(texto, '/m/TRAMA Studio', '/v/TRAMA'));
  assert.deepEqual(nuevo, { a: '/v/TRAMA/p/x.mp4', b: '/v/TRAMA', c: '/m/TRAMA Studio Old/y' });
});

test('validarDestino rechaza carpetas anidadas', () => {
  assert.match(validarDestino('/a/b', '/a/b/c'), /dentro de la actual/);
  assert.match(validarDestino('/a/b/c', '/a/b'), /dentro de la nueva/);
  assert.equal(validarDestino('/a/b', '/a/c'), null);
  assert.match(validarDestino(null, 'relativa'), /ruta completa/);
});

test('moverContenido no sobrescribe y reescribe rutas', async () => {
  const base = await mkdtemp(join(tmpdir(), 'trama-mover-'));
  const a = join(base, 'a'), b = join(base, 'b');
  await mkdir(join(a, 'video-projects', 'p1'), { recursive: true });
  await mkdir(join(b, 'video-projects', 'p1'), { recursive: true });
  await writeFile(join(a, 'video-projects', 'p1', 'manifest.json'), JSON.stringify({ video: join(a, 'video-projects', 'p1', 'final.mp4') }));
  await writeFile(join(b, 'video-projects', 'p1', 'manifest.json'), 'ya existía con otro contenido');
  // Symlinks need extra privileges on Windows; the link-preserving part is checked where they exist.
  const conEnlaces = process.platform !== 'win32';
  if (conEnlaces) await symlink('/tmp', join(a, 'video-projects', 'p1', 'node_modules'));

  const resumen = await moverContenido(a, b);
  await reescribirRutas(b, a, b);

  assert.equal(existsSync(a), false);
  assert.deepEqual(resumen.errores, []);
  assert.equal(await readFile(join(b, 'video-projects', 'p1', 'manifest.json'), 'utf8'), 'ya existía con otro contenido');
  const llegado = JSON.parse(await readFile(join(b, 'video-projects', 'p1', 'manifest (2).json'), 'utf8'));
  assert.equal(llegado.video, join(b, 'video-projects', 'p1', 'final.mp4'));
  if (conEnlaces) assert.equal(await readlink(join(b, 'video-projects', 'p1', 'node_modules')), '/tmp');
  assert.equal(rutaVigente(join(a, 'video-projects'), b, [a]), join(b, 'video-projects'));
  assert.ok((await readdir(b)).includes('video-projects'));
});

test('rutaEnTrabajo: Windows absolute paths (C:\\…) are kept, not glued to the workspace (videos and images showed as missing)', async () => {
  const { rutaEnTrabajo, estaDentroDe } = await import('../resources/motor/almacenamiento.mjs')
  const root = 'C:\\Users\\ana\\Documents\\TRAMA Studio'
  const video = 'C:\\Users\\ana\\Documents\\TRAMA Studio\\video-projects\\abc\\out\\video.mp4'
  assert.equal(rutaEnTrabajo(video, root, 'win32'), video)
  assert.equal(rutaEnTrabajo('C:/Users/ana/Documents/TRAMA Studio/x/hoja.png', root, 'win32'), 'C:\\Users\\ana\\Documents\\TRAMA Studio\\x\\hoja.png')
  assert.equal(rutaEnTrabajo('video-projects\\abc\\portada.png', root, 'win32'), `${root}\\video-projects\\abc\\portada.png`)
  assert.equal(rutaEnTrabajo('/Users/ana/TRAMA/v.mp4', '/Users/ana/TRAMA', 'darwin'), '/Users/ana/TRAMA/v.mp4')
  assert.equal(rutaEnTrabajo('a/b.png', '/Users/ana/TRAMA', 'darwin'), '/Users/ana/TRAMA/a/b.png')

  assert.equal(estaDentroDe('c:\\users\\ana\\documents\\trama studio', video, 'win32'), true, 'drive letter and case do not matter on Windows')
  assert.equal(estaDentroDe(root, 'C:\\Users\\ana\\Documents\\TRAMA Studio otra\\x.mp4', 'win32'), false)
  assert.equal(estaDentroDe('C:\\', 'C:\\x\\y.mp4', 'win32'), true)
  assert.equal(estaDentroDe('/Users/ana/TRAMA', '/Users/ana/trama/x.mp4', 'darwin'), false)
  assert.equal(estaDentroDe('/Users/ana/TRAMA', '/Users/ana/TRAMA/x.mp4', 'darwin'), true)
})
