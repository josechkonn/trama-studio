import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ESCALAS, campoVisual, distanciaParaEscala, validarReferencias } from '../resources/motor/referencia-plano/esquema.mjs';
import { svgReferenciaPlano, svgEncuadre } from '../resources/motor/referencia-plano/dibujo.mjs';
import { promptIlustracion, generarReferencias, leerReferencias } from '../resources/motor/referencia-plano/generar.mjs';

const conDir = (fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-ref-'));
  return Promise.resolve(fn(dir)).finally(() => rmSync(dir, { recursive: true, force: true }));
};

const planoMedio = {
  numero: 1,
  escala: 'medio',
  angulo: 'normal',
  lenteMm: 26,
  sujetos: [{ tipo: 'persona', etiqueta: 'José', x: 0.33, orientacion: 'tres-cuartos-der', postura: 'de-pie' }],
  luz: { lado: 'izquierda', tipo: 'ventana difusa', kelvin: 5600 },
  zonaTexto: 'derecha',
  movimiento: 'push-in',
  accion: 'Mira al lente y respira antes de hablar.'
};

test('campoVisual: a 26 mm en horizontal el campo es ~69° de ancho y ~43° de alto', () => {
  const h = campoVisual(26, 'horizontal');
  assert.ok(Math.abs(h.horizontal - 69.4) < 0.5, `horizontal ${h.horizontal}`);
  assert.ok(Math.abs(h.vertical - 42.6) < 0.5, `vertical ${h.vertical}`);
  const v = campoVisual(26, 'vertical');
  assert.ok(Math.abs(v.horizontal - h.vertical) < 0.01, 'en vertical se intercambian');
});

test('distanciaParaEscala: un plano medio a 26 mm en horizontal es ~1,1 m; más tele aleja la cámara', () => {
  const d = distanciaParaEscala('medio', 26, 'horizontal');
  assert.ok(d > 1.0 && d < 1.2, `distancia ${d}`);
  assert.ok(distanciaParaEscala('medio', 77, 'horizontal') > d * 2.5);
  assert.ok(distanciaParaEscala('general', 26, 'horizontal') > distanciaParaEscala('primer-plano', 26, 'horizontal'));
  assert.ok(ESCALAS['primer-plano'] && ESCALAS.detalle && ESCALAS.entero);
});

test('validarReferencias rellena la distancia y la altura de cámara que faltan y avisa de las incoherentes', () => {
  const r = validarReferencias({ formato: 'horizontal', planos: [planoMedio, { numero: 2, escala: 'primer-plano', lenteMm: 26, distanciaM: 4, sujetos: [{ tipo: 'objeto', etiqueta: 'taza', x: 0.5 }] }] });
  assert.equal(r.valido, true, r.problemas.join(' | '));
  const [p1, p2] = r.planos;
  assert.ok(p1.distanciaM > 1.0 && p1.distanciaM < 1.2);
  assert.equal(p1.distanciaCalculada, true);
  assert.equal(p1.alturaCamaraM, 1.6, 'ángulo normal a la altura de los ojos de pie');
  assert.equal(p2.distanciaM, 4, 'la distancia escrita se respeta');
  assert.ok(r.avisos.some((a) => /plano 2/.test(a) && /distancia/.test(a)), r.avisos.join(' | '));
});

test('validarReferencias rechaza escalas, ángulos y posiciones inválidas con mensajes claros', () => {
  const r = validarReferencias({ planos: [{ numero: 1, escala: 'enorme', angulo: 'raro', sujetos: [{ tipo: 'persona', x: 3 }] }] });
  assert.equal(r.valido, false);
  assert.ok(r.problemas.some((p) => /escala/.test(p)));
  assert.ok(r.problemas.some((p) => /angulo/.test(p)));
  assert.ok(r.problemas.some((p) => /x/.test(p)));
  assert.equal(validarReferencias({ planos: [] }).valido, false);
  assert.equal(validarReferencias(null).valido, false);
});

test('svgReferenciaPlano dibuja cuadro, planta y alzado con los datos del plano', () => {
  const { planos } = validarReferencias({ formato: 'horizontal', planos: [planoMedio] });
  const svg = svgReferenciaPlano(planos[0], { formato: 'horizontal', titulo: 'Antes de TRAMA' });
  assert.match(svg, /^<svg[^>]+viewBox="0 0 1800 1000"/);
  for (const t of ['ENCUADRE', 'PLANTA', 'ALZADO', 'Plano medio', '26 mm', '1,1 m', 'José', 'push-in', '5600 K', 'Mira al lente']) {
    assert.ok(svg.includes(t), `falta «${t}»`);
  }
  assert.match(svg, /id="persona-0"/);
  assert.match(svg, /id="camara-planta"/);
  assert.match(svg, /id="cono-vision"/);
  assert.match(svg, /id="zona-texto"/);
  assert.doesNotMatch(svg, /undefined|NaN/);
});

test('svgEncuadre es solo el cuadro con el formato del video', () => {
  const { planos } = validarReferencias({ formato: 'vertical', planos: [planoMedio] });
  const svg = svgEncuadre(planos[0], { formato: 'vertical' });
  assert.match(svg, /viewBox="0 0 540 960"/);
  assert.match(svg, /id="persona-0"/);
  assert.doesNotMatch(svg, /PLANTA/);
});

test('promptIlustracion describe escala, lente, ángulo, posición y luz en términos de cine', () => {
  const { planos } = validarReferencias({ formato: 'horizontal', planos: [planoMedio] });
  const p = promptIlustracion(planos[0], { formato: 'horizontal', contexto: 'Oficina en casa' });
  for (const t of ['medium shot', '26mm', 'eye level', 'left third', 'from the left', '5600K', '16:9', 'Oficina en casa', 'reference sketch']) {
    assert.ok(p.includes(t), `falta «${t}» en: ${p}`);
  }
});

test('generarReferencias escribe láminas, encuadres e índice; la IA solo con clave y pedida', () => conDir(async (dir) => {
  const rasterizadas = [];
  const rasterizar = async (items) => { for (const it of items) { rasterizadas.push(it.salida); writeFileSync(it.salida, 'png'); } };
  const ia = [];
  const generarImagen = async ({ prompt, referencias, aspecto, salida }) => { ia.push({ prompt, referencias, aspecto }); writeFileSync(salida, 'ia'); return { ruta: salida, modelo: 'x' }; };
  const spec = { formato: 'horizontal', titulo: 'Prueba', planos: [planoMedio, { ...planoMedio, numero: 2, escala: 'primer-plano' }] };

  const sinClave = await generarReferencias({ spec, proyectoDir: dir, ia: true, rasterizar, generarImagen });
  assert.equal(sinClave.planos.length, 2);
  assert.ok(existsSync(join(dir, 'referencias', 'P01.svg')));
  assert.ok(existsSync(join(dir, 'referencias', 'P02.png')));
  assert.ok(existsSync(join(dir, 'referencias', 'P01_encuadre.png')));
  assert.equal(ia.length, 0, 'sin clave no llama a la IA');
  assert.match(sinClave.avisos.join(' '), /clave/i);

  const conClave = await generarReferencias({ spec, proyectoDir: dir, ia: true, apiKey: 'k', rasterizar, generarImagen });
  assert.equal(ia.length, 2);
  assert.equal(ia[0].aspecto, '16:9');
  assert.deepEqual(ia[0].referencias, [join(dir, 'referencias', 'P01_encuadre.png')]);
  assert.equal(conClave.planos[0].ilustracion, 'referencias/P01_ia.png');

  const indice = leerReferencias(dir);
  assert.equal(indice.planos.length, 2);
  assert.equal(indice.planos[0].lamina, 'referencias/P01.png');
  assert.equal(indice.planos[0].ilustracion, 'referencias/P01_ia.png');
  assert.equal(JSON.parse(readFileSync(join(dir, 'referencias', 'indice.json'), 'utf8')).titulo, 'Prueba');

  await generarReferencias({ spec, proyectoDir: dir, ia: false, apiKey: 'k', rasterizar, generarImagen });
  assert.equal(ia.length, 2, 'ia:false no llama a la IA');
}));

test('generarReferencias no escribe nada si la especificación no es válida', () => conDir(async (dir) => {
  await assert.rejects(generarReferencias({ spec: { planos: [{ numero: 1, escala: 'x' }] }, proyectoDir: dir, rasterizar: async () => {} }), /escala/);
  assert.equal(existsSync(join(dir, 'referencias')), false);
  assert.deepEqual(leerReferencias(dir), { planos: [] });
}));

test('una ilustración IA que falla no tumba la lámina: queda como aviso', () => conDir(async (dir) => {
  const rasterizar = async (items) => { for (const it of items) writeFileSync(it.salida, 'png'); };
  const generarImagen = async () => { throw new Error('HTTP 429 key=k-secreta'); };
  const r = await generarReferencias({ spec: { planos: [planoMedio] }, proyectoDir: dir, ia: true, apiKey: 'k-secreta', rasterizar, generarImagen });
  assert.equal(r.planos[0].lamina, 'referencias/P01.png');
  assert.equal(r.planos[0].ilustracion, undefined);
  assert.match(r.avisos.join(' '), /429/);
  assert.doesNotMatch(r.avisos.join(' '), /k-secreta/);
}));

test('un detalle cenital pone la cámara encima del objeto y avisa si está más cerca de lo que enfoca un móvil', () => {
  const r = validarReferencias({ planos: [{ numero: 1, escala: 'detalle', angulo: 'cenital', lenteMm: 26, sujetos: [{ tipo: 'objeto', etiqueta: 'foto', tamanoM: 0.05 }] }] });
  const p = r.planos[0];
  assert.ok(p.distanciaM < 0.2);
  assert.equal(p.alturaCamaraM, +(0.8 + p.distanciaM).toFixed(2), 'mesa 0,75 m + objeto + distancia');
  assert.ok(r.avisos.some((a) => /no enfoca/.test(a) && /tele/.test(a)), r.avisos.join(' | '));
  const svg = svgReferenciaPlano(p, { formato: 'vertical' });
  assert.match(svg, /encima del sujeto/);
  assert.doesNotMatch(svg, /undefined|NaN/);
});

test('un nombre de plano largo se recorta en la cabecera para no salirse de la lámina', () => {
  const { planos } = validarReferencias({ planos: [{ ...planoMedio, nombre: 'Así nació TRAMA (se graba de cuerpo entero; lo amplio lo pone el fondo)' }] });
  const svg = svgReferenciaPlano(planos[0], { formato: 'horizontal' });
  const nombre = svg.match(/P01 · Plano medio · ([^<]*)</)[1];
  assert.ok(nombre.endsWith('…') && nombre.length <= 34, nombre);
  assert.ok(nombre.startsWith('Así nació TRAMA'));
});

test('los objetos se dibujan como lo que son: la forma sale de la etiqueta o del campo forma', async () => {
  const { formaPorTexto, OBJETOS } = await import('../resources/motor/referencia-plano/objetos.mjs');
  assert.equal(formaPorTexto('teclado y manos'), 'teclado');
  assert.equal(formaPorTexto('dedo sobre el ratón'), 'raton');
  assert.equal(formaPorTexto('algo raro'), 'generico');
  for (const k of ['manos', 'teclado', 'raton', 'monitor', 'portatil', 'movil', 'papeles', 'taza', 'lampara', 'escritorio']) assert.ok(OBJETOS[k], k);
  const r = validarReferencias({ planos: [{ numero: 1, escala: 'detalle', sujetos: [{ tipo: 'objeto', etiqueta: 'teclado mecánico' }, { tipo: 'objeto', forma: 'manos', pose: 'teclear', etiqueta: 'manos de José' }, { tipo: 'objeto', forma: 'nave', etiqueta: 'nave' }] }] });
  assert.equal(r.valido, true, r.problemas.join(' '));
  assert.deepEqual(r.planos[0].sujetos.map((s) => s.forma), ['teclado', 'manos', 'generico']);
  assert.ok(r.avisos.some((a) => /nave/.test(a) && /genérico/.test(a)));
  assert.equal(validarReferencias({ planos: [{ numero: 1, escala: 'detalle', sujetos: [{ tipo: 'objeto', forma: 'manos', pose: 'bailar' }] }] }).valido, false);
});

test('un detalle sin persona apunta al objeto sobre la mesa; en picado fuerte se ve desde arriba', async () => {
  const { vistaDesdeArriba, leyendaSujetos } = await import('../resources/motor/referencia-plano/dibujo.mjs');
  const base = { numero: 1, escala: 'detalle', lenteMm: 35, sujetos: [{ tipo: 'objeto', forma: 'teclado' }, { tipo: 'objeto', forma: 'manos', pose: 'teclear' }] };
  const normal = validarReferencias({ formato: 'horizontal', planos: [base] }).planos[0];
  assert.ok(normal.alturaCamaraM > 0.75 && normal.alturaCamaraM < 0.85, `cámara a la altura del teclado: ${normal.alturaCamaraM}`);
  assert.equal(vistaDesdeArriba(normal), false);
  const picado = validarReferencias({ formato: 'horizontal', planos: [{ ...base, angulo: 'picado' }] }).planos[0];
  assert.equal(vistaDesdeArriba(picado), true);
  const svg = svgReferenciaPlano(picado, { formato: 'horizontal' });
  assert.match(svg, /vista desde arriba/);
  assert.ok((svg.match(/<rect /g) || []).length > 80, 'el teclado se dibuja con sus teclas');
  assert.deepEqual(leyendaSujetos(picado), ['① teclado', '② manos — tecleando']);
});

test('la lámina explica cámara, luz y sujetos en una leyenda bajo el cuadro, sin flechas encima de la persona', () => {
  const { planos } = validarReferencias({ formato: 'horizontal', planos: [planoMedio] });
  const svg = svgReferenciaPlano(planos[0], { formato: 'horizontal' });
  assert.ok(svg.includes('① José — de pie, girado hacia la derecha'));
  assert.ok(svg.includes('CÁMARA: se acerca despacio al sujeto'));
  assert.ok(svg.includes('LUZ: desde la izquierda, ventana difusa, 5600 K'));
  assert.doesNotMatch(svg, /luz ←|cámara: push-in/);
});

test('un estilo puede traer sus propios objetos dibujados en referencias/objetos.json + SVG', () => conDir(async (dir) => {
  const { cargarObjetosDeEstilo } = await import('../resources/motor/referencia-plano/objetos.mjs');
  const { mkdirSync } = await import('node:fs');
  mkdirSync(join(dir, 'estilo', 'referencias'), { recursive: true });
  writeFileSync(join(dir, 'estilo', 'referencias', 'objetos.json'), JSON.stringify({ claqueta: { nombre: 'claqueta', ingles: 'film clapperboard', ancho: 0.3, alto: 0.25, fondo: 0.02 }, malo: { nombre: 'sin svg' } }));
  writeFileSync(join(dir, 'estilo', 'referencias', 'claqueta.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>');
  const extra = cargarObjetosDeEstilo(join(dir, 'estilo'));
  assert.deepEqual(Object.keys(extra), ['claqueta']);
  const rasterizar = async (items) => { for (const it of items) writeFileSync(it.salida, 'png'); };
  const r = await generarReferencias({ spec: { planos: [{ numero: 1, escala: 'detalle', lenteMm: 77, sujetos: [{ tipo: 'objeto', forma: 'claqueta', etiqueta: 'claqueta' }] }] }, proyectoDir: dir, dirEstilo: join(dir, 'estilo'), rasterizar });
  assert.deepEqual(r.avisos, []);
  assert.match(readFileSync(join(dir, 'referencias', 'P01.svg'), 'utf8'), /<image href="data:image\/svg\+xml;base64,/);
}));

test('el prompt de la ilustración nombra cada objeto y la pose de las manos', () => {
  const { planos } = validarReferencias({ formato: 'horizontal', planos: [{ numero: 1, escala: 'detalle', angulo: 'picado', sujetos: [{ tipo: 'objeto', forma: 'teclado', etiqueta: 'teclado' }, { tipo: 'objeto', forma: 'manos', pose: 'teclear', etiqueta: 'manos de José' }] }] });
  const p = promptIlustracion(planos[0], { formato: 'horizontal' });
  assert.ok(p.includes('mechanical keyboard'));
  assert.ok(p.includes('hands typing on the keyboard'));
});

test('las tomas son de rodaje: cada una dice dónde va el móvil y qué planos cubre', async () => {
  const { svgLaminaRodaje } = await import('../resources/motor/referencia-plano/dibujo.mjs');
  const spec = { formato: 'horizontal', planos: [planoMedio, { ...planoMedio, numero: 2, escala: 'primer-plano' }, { numero: 3, escala: 'detalle', sujetos: [{ tipo: 'objeto', forma: 'teclado' }] }],
    tomas: [{ id: 'T01', planos: [1, 2], fondo: 'pared gris lisa a 1,5 m', notas: 'graba primero el plano medio' }] };
  const r = validarReferencias(spec);
  assert.equal(r.valido, true, r.problemas.join(' '));
  assert.deepEqual(r.tomas, [{ id: 'T01', planos: [1, 2], fondo: 'pared gris lisa a 1,5 m', notas: 'graba primero el plano medio' }]);
  const svg = svgLaminaRodaje(r.tomas[0], r.planos.filter((p) => [1, 2].includes(p.numero)), { formato: 'horizontal' });
  for (const t of ['T01', 'cubre los planos 1 y 2', 'MÓVIL', '1,1 m', '1x', 'FONDO', 'pared gris lisa', 'LUZ', 'PLANTA', 'graba primero']) assert.ok(svg.includes(t), `falta «${t}»`);
  assert.doesNotMatch(svg, /undefined|NaN/);
  assert.equal(validarReferencias({ ...spec, tomas: [{ id: 'T01', planos: [9] }] }).valido, false);
  assert.equal(validarReferencias({ ...spec, tomas: [{ id: 'X', planos: [1] }] }).valido, false);
});

test('generarReferencias dibuja una lámina por toma y la deja en el índice', () => conDir(async (dir) => {
  const rasterizar = async (items) => { for (const it of items) writeFileSync(it.salida, 'png'); };
  const r = await generarReferencias({ spec: { formato: 'horizontal', planos: [planoMedio], tomas: [{ id: 'T01', planos: [1] }] }, proyectoDir: dir, rasterizar });
  assert.deepEqual(r.tomas, [{ id: 'T01', planos: [1], lamina: 'referencias/T01.png' }]);
  assert.ok(existsSync(join(dir, 'referencias', 'T01.png')));
  assert.deepEqual(leerReferencias(dir).tomas, r.tomas);
}));

test('sin "tomas" en la especificación, las tomas salen de la lista de tomas del proyecto (tomas.md)', () => conDir(async (dir) => {
  writeFileSync(join(dir, 'tomas.md'), [
    '# Lista de tomas', '',
    '| toma | planos | locación | posición de cámara | encuadre y altura de cámara | fondo liso para recorte | hecha |',
    '|---|---|---|---|---|---|---|',
    '| T01 | 1, 2 | escritorio | P1 · frontal en trípode a 1,1 m | plano medio | pared gris · fondo F01 | [ ] |',
    '| T02 | 9 | escritorio | P4 · en mano | detalle | — | [ ] |',
    ''].join('\n'));
  const rasterizar = async (items) => { for (const it of items) writeFileSync(it.salida, 'png'); };
  const r = await generarReferencias({ spec: { formato: 'horizontal', planos: [planoMedio, { ...planoMedio, numero: 2, angulo: 'picado' }] }, proyectoDir: dir, rasterizar });
  assert.deepEqual(r.tomas, [{ id: 'T01', planos: [1, 2], posicion: 'P1', lamina: 'referencias/T01.png' }]);
  assert.ok(r.avisos.some((a) => /T02/.test(a) && /9/.test(a)), r.avisos.join(' | '));
  const svg = readFileSync(join(dir, 'referencias', 'T01.png'), 'utf8');
  assert.equal(svg, 'png');
}));

test('la lámina de una toma avisa si agrupa planos con otro ángulo', async () => {
  const { svgLaminaRodaje } = await import('../resources/motor/referencia-plano/dibujo.mjs');
  const { planos } = validarReferencias({ formato: 'horizontal', planos: [planoMedio, { ...planoMedio, numero: 2, angulo: 'contrapicado' }] });
  const svg = svgLaminaRodaje({ id: 'T01', planos: [1, 2] }, planos, { formato: 'horizontal' });
  assert.match(svg, /plano 2 \(contrapicado\)/);
});

test('las tomas que comparten posición de cámara se dicen entre sí que no se mueve el móvil', () => conDir(async (dir) => {
  writeFileSync(join(dir, 'tomas.md'), [
    '| toma | planos | posición de cámara | fondo liso para recorte |', '|---|---|---|---|',
    '| T01 | 1 | P2 · lateral 45° en trípode | — |',
    '| T02 | 2 | P2 · lateral 45° en trípode | — |',
    '| T03 | 3 | P1 · frontal | — |', ''].join('\n'));
  const rasterizar = async (items) => { for (const it of items) writeFileSync(it.salida, it.svg); };
  const r = await generarReferencias({ spec: { formato: 'horizontal', planos: [planoMedio, { ...planoMedio, numero: 2 }, { ...planoMedio, numero: 3 }] }, proyectoDir: dir, rasterizar });
  assert.deepEqual(r.tomas.map((t) => [t.id, t.posicion]), [['T01', 'P2'], ['T02', 'P2'], ['T03', 'P1']]);
  const t1 = readFileSync(join(dir, 'referencias', 'T01.png'), 'utf8');
  assert.match(t1, /POSICIÓN/);
  assert.match(t1, /P2 · también desde aquí: T02 \(no muevas el móvil\)/);
  const t3 = readFileSync(join(dir, 'referencias', 'T03.png'), 'utf8');
  assert.match(t3, /P1 · solo esta toma/);
  assert.match(t1, /T01 · Toma · plano 1/);
}));
