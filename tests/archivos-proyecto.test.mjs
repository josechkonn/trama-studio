import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { listarArchivosProyecto, rutaSegura } from '../resources/motor/archivos-proyecto.mjs';

const conProyecto = (fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-arch-'));
  try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};
const escribir = (dir, rel, contenido = 'x') => { mkdirSync(join(dir, rel, '..'), { recursive: true }); writeFileSync(join(dir, rel), contenido); };

test('listarArchivosProyecto: clasifica por tipo y agrupa por carpeta y prefijo del nombre', () => conProyecto((dir) => {
  for (const f of ['material/F01.png', 'material/F02.png', 'material/T01_a.mov', 'material/RC01_prueba.mp4', 'material/RC01_prueba.png', 'audio/voz.wav', 'tratamiento.md', 'datos.json']) escribir(dir, f);
  const l = listarArchivosProyecto(dir);
  const por = Object.fromEntries(l.map((a) => [a.ruta, a]));
  assert.equal(por['material/F01.png'].tipo, 'imagen');
  assert.equal(por['material/T01_a.mov'].tipo, 'video');
  assert.equal(por['audio/voz.wav'].tipo, 'audio');
  assert.equal(por['tratamiento.md'].tipo, 'documento');
  assert.equal(por['datos.json'].tipo, 'datos');
  assert.equal(por['material/F01.png'].grupo, 'Fondos');
  assert.equal(por['material/T01_a.mov'].grupo, 'Tomas grabadas');
  assert.equal(por['material/RC01_prueba.mp4'].grupo, 'Pruebas de recorte');
  assert.equal(por['audio/voz.wav'].grupo, 'audio');
  assert.equal(por['tratamiento.md'].grupo, 'Raíz del proyecto');
  assert.equal(por['material/F01.png'].tam, 1);
}));

test('listarArchivosProyecto: ignora ocultos, miniaturas, node_modules y carpetas ajenas', () => conProyecto((dir) => {
  for (const f of ['.DS_Store', 'fuentes/a.mov.thumb.jpg', 'node_modules/x/index.js', '.git/config', 'visible.png']) escribir(dir, f);
  assert.deepEqual(listarArchivosProyecto(dir).map((a) => a.ruta), ['visible.png']);
}));

test('listarArchivosProyecto: lo más reciente primero y respeta el máximo', () => conProyecto((dir) => {
  for (let i = 0; i < 5; i++) escribir(dir, `a${i}.png`);
  assert.equal(listarArchivosProyecto(dir, { max: 3 }).length, 3);
  assert.deepEqual(listarArchivosProyecto(join(dir, 'no-existe')), []);
}));

test('rutaSegura: solo rutas dentro del proyecto; rechaza .., absolutas y enlaces que escapan', () => conProyecto((dir) => {
  escribir(dir, 'material/F01.png');
  assert.equal(rutaSegura(dir, 'material/F01.png').endsWith(join('material', 'F01.png')), true);
  assert.equal(rutaSegura(dir, '../etc/passwd'), null);
  assert.equal(rutaSegura(dir, '/etc/passwd'), null);
  assert.equal(rutaSegura(dir, 'material/../../x'), null);
  assert.equal(rutaSegura(dir, 'material/no-existe.png'), null);
  const fuera = mkdtempSync(join(tmpdir(), 'trama-fuera-'));
  try { writeFileSync(join(fuera, 's.txt'), 'secreto'); symlinkSync(join(fuera, 's.txt'), join(dir, 'enlace.txt')); assert.equal(rutaSegura(dir, 'enlace.txt'), null); }
  finally { rmSync(fuera, { recursive: true, force: true }); }
}));
