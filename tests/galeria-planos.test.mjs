import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { galeriaDePlanos } from '../resources/motor/galeria-planos.mjs';

const conProyecto = (fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-galeria-'));
  try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};
const escribir = (dir, ruta, texto = 'x') => { mkdirSync(join(dir, ruta, '..'), { recursive: true }); writeFileSync(join(dir, ruta), texto); };

const indiceRefs = {
  planos: [
    { numero: 3, lamina: 'referencias/P03.png', encuadre: 'referencias/P03_encuadre.png', ilustracion: 'referencias/P03_ia.png' },
    { numero: 1, lamina: 'referencias/P01.png' }
  ],
  tomas: [{ id: 'T03', planos: [3], lamina: 'referencias/T03.png' }]
};
const indiceMd = `# Índice

| archivo | tipo | toma o fondo | planos | nota |
|---|---|---|---|---|
| T03_a.mov | rodaje | T03 | 3 | principal |
| F01.png | fondo generado | F01 | 3 | fondo |
| T09_a.mov | rodaje | T09 | 1 | no existe en disco |
`;

test('galeriaDePlanos: un plano con todas sus referencias y su material, ordenado por número', () => conProyecto((dir) => {
  escribir(dir, 'referencias/indice.json', JSON.stringify(indiceRefs));
  escribir(dir, 'material/indice.md', indiceMd);
  escribir(dir, 'material/T03_a.mov');
  escribir(dir, 'material/F01.png');
  const g = galeriaDePlanos(dir);
  assert.deepEqual(g.map((p) => p.plano), ['P01', 'P03']);
  assert.deepEqual(g[1], {
    plano: 'P03', numero: 3,
    referencias: { ficha: 'referencias/P03.png', encuadre: 'referencias/P03_encuadre.png', ia: 'referencias/P03_ia.png', toma: 'referencias/T03.png' },
    material: [{ archivo: 'material/T03_a.mov', tipo: 'video', id: 'T03' }, { archivo: 'material/F01.png', tipo: 'imagen', id: 'F01' }],
    estado: 'con-material'
  });
}));

test('galeriaDePlanos: un plano sin material queda «sin-material» aunque el índice cite un archivo que no existe', () => conProyecto((dir) => {
  escribir(dir, 'referencias/indice.json', JSON.stringify(indiceRefs));
  escribir(dir, 'material/indice.md', indiceMd);
  const p1 = galeriaDePlanos(dir).find((p) => p.numero === 1);
  assert.deepEqual(p1.referencias, { ficha: 'referencias/P01.png', encuadre: null, ia: null, toma: null });
  assert.deepEqual(p1.material, []);
  assert.equal(p1.estado, 'sin-material');
}));

test('galeriaDePlanos: sin índices devuelve [] y un índice roto no lanza', () => conProyecto((dir) => {
  assert.deepEqual(galeriaDePlanos(dir), []);
  assert.deepEqual(galeriaDePlanos(join(dir, 'no-existe')), []);
  escribir(dir, 'referencias/indice.json', '{no json');
  escribir(dir, 'material/indice.md', 'basura | sin tabla');
  assert.deepEqual(galeriaDePlanos(dir), []);
}));

test('galeriaDePlanos: un plano que solo aparece en el índice de material entra a la galería; rutas con carpetas se ignoran', () => conProyecto((dir) => {
  escribir(dir, 'material/indice.md', '| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| T05_a.mp4 | rodaje | T05 | 5 | |\n| ../idea.json | x | T06 | 5 | |\n');
  escribir(dir, 'material/T05_a.mp4');
  escribir(dir, 'idea.json');
  const g = galeriaDePlanos(dir);
  assert.equal(g.length, 1);
  assert.deepEqual(g[0].material.map((m) => m.archivo), ['material/T05_a.mp4']);
}));

test('galeriaDePlanos: acepta índices ya leídos', () => conProyecto((dir) => {
  escribir(dir, 'material/R.png');
  const g = galeriaDePlanos(dir, { referencias: { planos: [{ numero: 2, lamina: 'a.png' }] }, indiceMaterial: '| archivo | planos |\n|---|---|\n| R.png | 2 |\n' });
  assert.equal(g[0].estado, 'con-material');
  assert.equal(g[0].material[0].tipo, 'imagen');
}));
