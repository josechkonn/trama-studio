import test from 'node:test';
import assert from 'node:assert/strict';
import {aplicarEdicion} from '../resources/motor/montaje-material/edicion.mjs';
import {validarEscena, LIENZOS} from '../resources/motor/escena-digital/esquema.mjs';
import {componer} from '../resources/motor/escena-digital/composicion.mjs';
import * as control from '../resources/motor/montaje-material/montaje.mjs';

const planos = [{numero: 7, tipo: 'escena digital', inicio: 18, duracion: 2}];
const digitales = [{numero: 7, sinMarcas: true, contraste: true, sostener: [1]}];
test('visual-only edits persist once and cannot target filmed shots', () => {
  const r = aplicarEdicion({montaje: {}, planos, edicion: {digitales}});
  assert.equal(r.cambios.length, 1);
  assert.deepEqual(r.montaje.digitales, digitales);
  assert.deepEqual(aplicarEdicion({montaje: r.montaje, planos, edicion: {digitales}}).cambios, []);
  assert.deepEqual(aplicarEdicion({montaje: {}, planos: [{numero:7,tipo:'rodaje'}], edicion:{digitales}}).cambios, []);
});

for (const golpe of ['A CIEGAS', 'UN MES']) test('clean, high-contrast title held from first frame: '+golpe, () => {
  const {escena} = validarEscena({numero:7, dur:2, palabras:[{texto:golpe.split(' ')[1],t:1.6}],
    momentos:[{tipo:'golpe', golpe, marcas:[{tipo:'circulo',palabra:golpe}]}]});
  const [m] = componer({...escena, edicion:digitales[0]}, [], LIENZOS.vertical);
  assert.deepEqual(m.marcas, []);
  assert.deepEqual(m.guias, {v:[], h:[]});
  assert.equal(m.color.base, '#101010');
  assert.equal(m.color.golpe, '#FFFFFF');
  assert.deepEqual(m.textos[0].palabras.map(w=>w.t), [0,0]);
  assert.equal(m.fin, 2);
});

test('frame audit detects missing frames and flags inner cuts, not planned boundaries', () => {
  const shots = [{numero:1,inicio:0,duracion:1},{numero:2,inicio:1,duracion:1}];
  assert.throws(()=>control.comprobarCuadros(shots,[21,25],50,2,[]), /plano 1/i);
  assert.throws(()=>control.comprobarCuadros(shots,[25,25],45,2,[]), /final/i);
  const avisos = control.comprobarCuadros(shots,[25,25],50,2,[0.52,1]);
  assert.equal(avisos.length,1);
  assert.match(avisos[0], /plano 1/i);
});

test('restore UN SOLO MES without changing the look of adjacent shots', () => {
  const otro = {numero: 3, sinMarcas: true};
  const r = aplicarEdicion({montaje:{digitales:[otro,...digitales]}, planos, edicion:{digitales:[{numero:7, original:true}]}});
  assert.deepEqual(r.montaje.digitales,[otro,{numero:7,original:true}]);
  const {escena} = validarEscena({numero:7,dur:2,fuentes:[{archivo:'a.mp4'}],momentos:[{tipo:'golpe',golpe:'UN SOLO MES',fuente:1}]});
  const [m] = componer({...escena, edicion:r.montaje.digitales[1]}, [{aspecto:1}], LIENZOS.vertical);
  assert.ok(!m.contrasteLocal && !m.sostener);
});
