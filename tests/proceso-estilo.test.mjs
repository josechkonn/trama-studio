import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { documentosDelManifest, leerProceso, parsearTablasMarkdown, encuadreDeToma } from '../resources/motor/proceso-estilo.mjs';

const manifest = {
  etapas: [
    { nombre: 'Idea', fase: 'idea', listo: 'tratamiento.md', secciones: [
      { nombre: 'Reglas', tipo: 'reglas', archivo: 'skills/a.md' },
      { nombre: 'Plantilla', tipo: 'plantilla', archivo: 'plantillas/tratamiento.md' },
      { nombre: 'Plantilla', tipo: 'plantilla', archivo: 'plantillas/color.md' }
    ] },
    { nombre: 'Guion', fase: 'guion', listo: 'guion.md', secciones: [
      { nombre: 'Plantilla', tipo: 'plantilla', archivo: 'plantillas/guion.md' },
      { nombre: 'Plantilla', tipo: 'plantilla', archivo: 'plantillas/tomas.md' }
    ] },
    { nombre: 'Video', fase: 'video', listo: 'out/video.mp4', secciones: [
      { nombre: 'Índice de material', tipo: 'plantilla', archivo: 'plantillas/material-indice.md', listo: 'material/indice.md' }
    ] }
  ]
};

const conProyecto = (fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-proceso-'));
  try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};

test('documentosDelManifest: cada sección plantilla es un documento de su etapa, en orden, con el archivo del proyecto', () => {
  const docs = documentosDelManifest(manifest);
  assert.deepEqual(docs.map((d) => [d.fase, d.archivo, d.nombre]), [
    ['idea', 'tratamiento.md', 'Tratamiento'],
    ['idea', 'color.md', 'Color'],
    ['guion', 'guion.md', 'Guion'],
    ['guion', 'tomas.md', 'Tomas'],
    ['video', 'material/indice.md', 'Índice de material']
  ]);
  assert.deepEqual(documentosDelManifest({ etapas: [] }), []);
});

test('leerProceso: sin archivos todo queda pendiente y lo posterior bloqueado por el primer documento que falta', () => conProyecto((dir) => {
  const p = leerProceso({ proyectoDir: dir, manifest });
  const por = Object.fromEntries(p.documentos.map((d) => [d.archivo, d]));
  assert.equal(por['tratamiento.md'].estado, 'pendiente');
  assert.equal(por['color.md'].estado, 'bloqueado');
  assert.equal(por['color.md'].bloqueadoPor, 'Tratamiento');
  assert.equal(por['tomas.md'].bloqueadoPor, 'Tratamiento');
  assert.equal(p.etapas.every((e) => e.hecho === false), true);
}));

test('leerProceso: un marcador «pendiente de redacción» no cuenta como documento listo', () => conProyecto((dir) => {
  for (const f of ['tratamiento.md', 'color.md']) writeFileSync(join(dir, f), `# ${f}\n\nContenido real del documento con suficiente texto.`);
  writeFileSync(join(dir, 'guion.md'), '# Antes\n\nEstado: pendiente de redacción.\n\nNo se han escrito planos.');
  const d = leerProceso({ proyectoDir: dir, manifest }).documentos.find((x) => x.archivo === 'guion.md');
  assert.equal(d.existe, true);
  assert.equal(d.estado, 'pendiente');
}));

test('leerProceso: un documento escrito antes que el anterior sale «adelantado» y avisa de qué falta', () => conProyecto((dir) => {
  writeFileSync(join(dir, 'tomas.md'), '# Lista de tomas\n\n| toma | planos |\n|---|---|\n| T01 | 1 |\n');
  const por = Object.fromEntries(leerProceso({ proyectoDir: dir, manifest }).documentos.map((d) => [d.archivo, d]));
  assert.equal(por['tomas.md'].estado, 'adelantado');
  assert.equal(por['tomas.md'].bloqueadoPor, 'Tratamiento');
  assert.equal(por['tomas.md'].tablas[0].filas[0].toma, 'T01');
}));

test('leerProceso: con los previos listos el documento queda listo; la etapa se marca hecha por su archivo «listo»', () => conProyecto((dir) => {
  for (const f of ['tratamiento.md', 'color.md', 'guion.md']) writeFileSync(join(dir, f), `# ${f}\n\nContenido real del documento con suficiente texto.`);
  const p = leerProceso({ proyectoDir: dir, manifest });
  const por = Object.fromEntries(p.documentos.map((d) => [d.archivo, d]));
  assert.equal(por['guion.md'].estado, 'listo');
  assert.equal(por['tomas.md'].estado, 'pendiente');
  assert.deepEqual(p.etapas.map((e) => e.hecho), [true, true, false]);
}));

test('leerProceso: lista el material grabado por toma y variante', () => conProyecto((dir) => {
  mkdirSync(join(dir, 'material'));
  for (const f of ['T01_a.mov', 'T01_b.mov', 'T02_a.mp4', 'notas.txt']) writeFileSync(join(dir, 'material', f), 'x');
  const m = leerProceso({ proyectoDir: dir, manifest }).material;
  assert.deepEqual(m.map((x) => `${x.toma}_${x.variante}`), ['T01_a', 'T01_b', 'T02_a']);
}));

test('parsearTablasMarkdown: devuelve cada tabla con su título y sus filas por columna', () => {
  const md = '# Plan\n\n## Fondos\n\n| fondo | luz | K |\n|---|---|---|\n| F01 | suave | 5600 |\n| F02 | dura | 3200 |\n\n## Otra\n\n| a | b |\n|---|---|\n| 1 | 2 |\n';
  const t = parsearTablasMarkdown(md);
  assert.equal(t.length, 2);
  assert.equal(t[0].titulo, 'Fondos');
  assert.deepEqual(t[0].columnas, ['fondo', 'luz', 'K']);
  assert.deepEqual(t[0].filas[1], { fondo: 'F02', luz: 'dura', K: '3200' });
  assert.equal(t[1].titulo, 'Otra');
  assert.deepEqual(parsearTablasMarkdown('sin tablas'), []);
});

test('encuadreDeToma: extrae escala, altura, luz y lente de las columnas de la toma', () => {
  const e = encuadreDeToma({
    toma: 'T01',
    'encuadre y altura de cámara': 'plano medio centrado simétrico, iPhone horizontal fijo a la altura de los ojos',
    'lente o zoom del móvil': 'principal 1x (26 mm)',
    'luz (dónde poner la fuente)': 'ventana lateral izquierda suave y difusa, 5600 K'
  });
  assert.equal(e.escala, 'medio');
  assert.equal(e.altura, 'ojos');
  assert.equal(e.luz.lado, 'izquierda');
  assert.equal(e.luz.dureza, 'suave');
  assert.equal(e.luz.kelvin, 5600);
  assert.equal(e.lente, 'principal 1x (26 mm)');
  assert.equal(e.movimiento, 'fijo');
  assert.equal(encuadreDeToma({ encuadre: 'plano general, cuerpo entero' }).escala, 'general');
  assert.equal(encuadreDeToma({ encuadre: 'primer plano de las manos desde arriba' }).escala, 'primer');
  assert.equal(encuadreDeToma({}).escala, null);
});

test('leerProceso: las tablas con datos de cámara traen un encuadre por fila para dibujar el croquis', () => conProyecto((dir) => {
  writeFileSync(join(dir, 'tratamiento.md'), '# T\n\nContenido real del documento con suficiente texto.');
  writeFileSync(join(dir, 'color.md'), '# C\n\nContenido real del documento con suficiente texto.');
  writeFileSync(join(dir, 'guion.md'), '# Guion\n\n| # | escala | ángulo | lente | luz |\n|---|---|---|---|---|\n| 1 | plano medio · centrado | contrapicado | 26 mm | contraluz dura 3200 K |\n');
  const t = leerProceso({ proyectoDir: dir, manifest }).documentos.find((d) => d.archivo === 'guion.md').tablas[0];
  assert.equal(t.encuadres.length, 1);
  assert.equal(t.encuadres[0].escala, 'medio');
  assert.equal(t.encuadres[0].altura, 'baja');
  assert.equal(t.encuadres[0].luz.lado, 'contraluz');
  assert.equal(t.encuadres[0].luz.dureza, 'dura');
}));

test('encuadres: «mismo encuadre y altura de T01» hereda lo que la fila no dice de la anterior', () => conProyecto((dir) => {
  for (const f of ['tratamiento.md', 'color.md']) writeFileSync(join(dir, f), `# ${f}\n\nContenido real del documento con suficiente texto.`);
  writeFileSync(join(dir, 'guion.md'), 'Contenido real.');
  writeFileSync(join(dir, 'tomas.md'), '# Tomas\n\n| toma | encuadre y altura de cámara | luz |\n|---|---|---|\n| T01 | plano medio a la altura de los ojos | ventana izquierda suave |\n| T02 | plano medio (mismo encuadre y altura de T01) | ventana izquierda suave |\n| T03 | plano general a la altura del pecho | ventana derecha dura |\n');
  const e = leerProceso({ proyectoDir: dir, manifest }).documentos.find((d) => d.archivo === 'tomas.md').tablas[0].encuadres;
  assert.equal(e[1].altura, 'ojos');
  assert.equal(e[2].altura, 'pecho');
  assert.equal(e[2].luz.lado, 'derecha');
}));

test('resumenProcesoParaDirector: dice qué documentos existen, cuál es el siguiente permitido y qué no escribir todavía', async () => {
  const { resumenProcesoParaDirector } = await import('../resources/motor/proceso-estilo.mjs');
  const proceso = conProyecto((dir) => {
    writeFileSync(join(dir, 'tratamiento.md'), '# T\n\nContenido real del documento con suficiente texto.');
    return leerProceso({ proyectoDir: dir, manifest });
  });
  const txt = resumenProcesoParaDirector(proceso);
  assert.match(txt, /ESTADO REAL DE LOS DOCUMENTOS/);
  assert.match(txt, /tratamiento\.md.*listo/i);
  assert.match(txt, /Siguiente documento permitido: Color \(color\.md\)/);
  assert.match(txt, /No escribas todavía: guion\.md, tomas\.md, material\/indice\.md/);
  assert.equal(resumenProcesoParaDirector({ documentos: [] }), '');
});

test('resumenProcesoParaDirector: con todo listo no queda siguiente documento', async () => {
  const { resumenProcesoParaDirector } = await import('../resources/motor/proceso-estilo.mjs');
  const proceso = conProyecto((dir) => {
    mkdirSync(join(dir, 'material'));
    for (const f of ['tratamiento.md', 'color.md', 'guion.md', 'tomas.md', 'material/indice.md']) writeFileSync(join(dir, f), `# ${f}\n\nContenido real del documento con suficiente texto.`);
    return leerProceso({ proyectoDir: dir, manifest });
  });
  assert.match(resumenProcesoParaDirector(proceso), /Todos los documentos están listos/);
});

test('dichos: extrae las palabras entre «» de la narración o de «qué digo», una lista por fila', () => conProyecto((dir) => {
  for (const f of ['tratamiento.md', 'color.md']) writeFileSync(join(dir, f), `# ${f}\n\nContenido real del documento con suficiente texto.`);
  writeFileSync(join(dir, 'guion.md'), '# Guion\n\n| # | escala | narración |\n|---|---|---|\n| 1 | plano medio | «No tenía tiempo.» |\n| 2 | plano medio | sin comillas aquí |\n| 3 | plano medio | — |\n');
  writeFileSync(join(dir, 'tomas.md'), '# Tomas\n\n| toma | encuadre | qué digo o dónde miro |\n|---|---|---|\n| T01 | plano medio | mirada serena; voz guía (voz en off: «Quería crear contenido,») y luego «sigo» |\n| T02 | plano medio | solo miro al lente |\n');
  const por = Object.fromEntries(leerProceso({ proyectoDir: dir, manifest }).documentos.map((d) => [d.archivo, d]));
  assert.deepEqual(por['guion.md'].tablas[0].dichos, [['No tenía tiempo.'], ['sin comillas aquí'], []]);
  assert.deepEqual(por['tomas.md'].tablas[0].dichos, [['Quería crear contenido,', 'sigo'], []]);
}));

test('leerProceso: incluye la galería por plano (referencias + material asignado) y queda vacía sin índices', () => conProyecto((dir) => {
  assert.deepEqual(leerProceso({ proyectoDir: dir, manifest }).galeria, []);
  mkdirSync(join(dir, 'referencias'));
  mkdirSync(join(dir, 'material'));
  writeFileSync(join(dir, 'referencias', 'indice.json'), JSON.stringify({ planos: [{ numero: 2, lamina: 'referencias/P02.png' }] }));
  writeFileSync(join(dir, 'material', 'indice.md'), '| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| T02_a.mov | rodaje | T02 | 2 | |\n');
  writeFileSync(join(dir, 'material', 'T02_a.mov'), 'x');
  const g = leerProceso({ proyectoDir: dir, manifest }).galeria;
  assert.equal(g.length, 1);
  assert.equal(g[0].plano, 'P02');
  assert.equal(g[0].estado, 'con-material');
  assert.deepEqual(g[0].material, [{ archivo: 'material/T02_a.mov', tipo: 'video', id: 'T02' }]);
  assert.equal(g[0].referencias.ficha, 'referencias/P02.png');
}));
