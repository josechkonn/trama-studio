import test from 'node:test';
import assert from 'node:assert/strict';
import { cuando, validarPlan, repartir, marcoDe, lugaresEn, camaraDelPlan } from '../resources/motor/explicativo/plan.mjs';
import { createCameraPlan, auditCameraPlan } from '../resources/motor/cinematografia.mjs';

const decir = (texto, paso = 0.4) => texto.split(' ').map((text, i) => ({ text, t: +(i * paso).toFixed(2) }));
const escena = (id = 'a', texto = 'La memoria sube de precio y la fábrica no alcanza: la memoria falta.') => {
  const palabras = decir(texto);
  return { id, title: id, text: texto, duration: palabras.length * 0.4 + 0.4, palabras };
};
const bueno = (id = 'a') => ({
  id, fondo: 'plano/claro',
  piezas: [{ id: 'ram', tipo: 'chip', texto: 'DDR5' }, { id: 'precio', tipo: 'barras', en: 'precio', datos: [{ nombre: 'Antes', valor: 1 }, { nombre: 'Hoy', valor: 3 }] }],
  acciones: [{ en: 'sube', pieza: 'ram', hace: 'ilumina' }, { en: 'fábrica', pieza: 'ram', hace: 'separa' }, { en: 'memoria#2', pieza: 'precio', hace: 'sacude' }]
});
const plan = (...escenas) => ({ version: 1, escenas });

test('a cue is found by word, by phrase and by occurrence, ignoring accents and punctuation', () => {
  const { palabras } = escena();
  assert.equal(cuando(palabras, 'fabrica'), 2.8);
  assert.equal(cuando(palabras, 'la memoria#2'), 4.0);
  assert.equal(cuando(palabras, 'memoria#2'), 4.4);
  assert.equal(cuando(palabras, 'cohete'), null);
});

test('a complete plan is accepted', () => {
  const r = validarPlan(plan(bueno()), [escena()]);
  assert.deepEqual(r.problemas, []);
  assert.equal(r.valido, true);
});

test('every mistake is reported at once, naming its scene', () => {
  const mala = bueno();
  mala.piezas[0].tipo = 'dragón'; mala.fondo = 'playa';
  mala.piezas[1].en = 'cohete';
  mala.acciones.push({ en: 'sube', pieza: 'nadie', hace: 'gira' }, { en: 'sube', pieza: 'ram', hace: 'baila' }, { en: 'sube', pieza: 'ram', hace: 'conecta' });
  const { valido, problemas } = validarPlan(plan(mala), [escena(), escena('b')]);
  assert.equal(valido, false);
  for (const parte of ['dragón', 'playa', 'cohete', 'nadie', 'baila', 'hacia', '"b"']) assert.ok(problemas.some((p) => p.includes(parte)), `${parte}: ${problemas.join(' | ')}`);
  assert.ok(problemas.filter((p) => p.startsWith('a:')).length >= 5);
});

test('a scene needs something on screen from the first frame and no long still stretch', () => {
  const tarde = bueno(); tarde.piezas[0].en = 'sube';
  assert.ok(validarPlan(plan(tarde), [escena()]).problemas.some((p) => p.includes('desde el inicio')));
  const quieta = bueno(); quieta.acciones = [];
  assert.ok(validarPlan(plan(quieta), [escena()]).problemas.some((p) => p.includes('sin que pase nada')));
});

test('an object made of basic shapes needs valid parts', () => {
  const con = (partes) => { const e = bueno(); e.piezas[0] = { id: 'ram', tipo: 'objeto', partes }; return validarPlan(plan(e), [escena()]).problemas; };
  assert.deepEqual(con([{ forma: 'caja', medidas: [1, 1, 1] }, { forma: 'cilindro', medidas: [0.2, 1] }, { forma: 'esfera', medidas: [0.3], pos: [0, 1, 0], color: '#ff0000', material: 'metal' }]), []);
  assert.ok(con([{ forma: 'caja', medidas: [1, 1] }]).length >= 2);
  assert.ok(con([{ forma: 'caja', medidas: [1, 1, 1] }, { forma: 'nube', medidas: [1] }, { forma: 'esfera', medidas: [-1] }]).length === 2);
});

test('an image can only be one of the files of the project', () => {
  const e = bueno(); e.piezas[0] = { id: 'ram', tipo: 'pantalla', imagen: '../../secreto.png' };
  assert.ok(validarPlan(plan(e), [escena()], { imagenes: ['a.png'] }).problemas.some((p) => p.includes('secreto')));
  e.piezas[0].imagen = 'a.png';
  assert.deepEqual(validarPlan(plan(e), [escena()], { imagenes: ['a.png'] }).problemas, []);
});

test('pieces never share a place, in both formats', () => {
  for (const vertical of [true, false]) for (let n = 1; n <= 5; n++) {
    const lugares = repartir(n, vertical);
    assert.equal(lugares.length, n);
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
      const [a, b] = [lugares[i], lugares[j]];
      assert.ok(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) >= 1, `${n} ${vertical}`);
    }
  }
});

test('the camera follows the plan and always passes the engine audit', () => {
  const e = escena();
  for (let v = 0; v < 6; v++) {
    const p = bueno();
    if (v % 2) p.acciones = p.acciones.map((a) => ({ ...a, pieza: 'ram' }));
    if (v % 3 === 0) p.acciones.push({ en: 'alcanza', pieza: 'ram', hace: 'gira' }, { en: 'falta', pieza: 'ram', hace: 'gira' });
    const camara = createCameraPlan(e, v, camaraDelPlan(p, e, v));
    assert.deepEqual(auditCameraPlan(camara).failures, []);
    assert.ok(camara.shots.length >= 3);
  }
});

test('a piece alone stays clear of the captions and the character', () => {
  // The camera fits the box in 92% of the picture height; +y is up in the scene.
  for (const [vertical, personaje, tope, fondo] of [[true, true, 0.22, 0.71], [true, false, 0.22, 0.87], [false, false, 0.06, 0.83]]) {
    const m = marcoDe(vertical, personaje), k = 0.92 / m.alto;
    assert.ok(0.5 + (m.y - 0.5) * k >= tope && 0.5 + (m.y + 0.5) * k <= fondo);
  }
});

test('the pieces on screen always share the free band, and make room when another one enters or leaves', () => {
  const piezas = [{ id: 'a', entra: 0, sale: Infinity }, { id: 'b', entra: 2, sale: 6 }, { id: 'c', entra: 4, sale: Infinity }];
  for (const [vertical, personaje] of [[true, true], [true, false], [false, false]]) {
    const cabe = marcoDe(vertical, personaje);
    for (const [t, ids] of [[1, 'a'], [3, 'ab'], [5.5, 'abc'], [7, 'ac']]) {
      const lugares = lugaresEn(piezas, t, vertical, personaje);
      const vistos = [...ids].map((id) => lugares[id]);
      for (const l of vistos) {
        assert.ok(Math.abs(l.x) + l.k / 2 <= cabe.ancho / 2 + 1e-6, `${t} ${ids} x`);
        assert.ok(Math.abs(l.y) + l.k / 2 <= 0.5 + 1e-6, `${t} ${ids} y`);
      }
      for (const [i, p] of vistos.entries()) for (const q of vistos.slice(0, i)) assert.ok(Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) >= p.k - 1e-6);
    }
    assert.equal(lugaresEn(piezas, 1, vertical, personaje).a.k, 1);
    // No jumps: one frame later everything is still nearly in the same place.
    for (let t = 0; t < 8; t += 1 / 30) {
      const [p, q] = [lugaresEn(piezas, t, vertical, personaje), lugaresEn(piezas, t + 1 / 30, vertical, personaje)];
      assert.ok(Math.abs(p.a.x - q.a.x) + Math.abs(p.a.y - q.a.y) < 0.16, `${t}`);
    }
  }
});

test('two pieces use the layout that shows them bigger, and the first makes room before the second enters', () => {
  const dos = [{ id: 'a', entra: 0, sale: Infinity }, { id: 'b', entra: 3, sale: Infinity }];
  assert.ok(lugaresEn(dos, 5, true, true).a.k >= 0.6);
  assert.ok(lugaresEn(dos, 3, true, true).a.k < 0.85);
});

test('a label above a piece alone stays under the captions', () => {
  const m = marcoDe(true, true), k = 0.92 / m.alto;
  // Label centre at 0.68 of the piece, 0.13 tall.
  assert.ok(0.5 + (m.y - 0.745) * k >= 0.235);
});

test('a piece id may carry capitals and underscores', () => {
  const p = JSON.parse(JSON.stringify(plan(bueno())).replaceAll('"ram"', '"Ram_1"'));
  assert.deepEqual(validarPlan(p, [escena()]).problemas, []);
});
