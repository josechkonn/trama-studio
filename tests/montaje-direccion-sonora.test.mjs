import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventosSonido } from '../resources/motor/montaje-material/acabado.mjs';

const base = { planos: [{ inicio: 0, duracion: 2, escena: 'E1' }, { inicio: 2, duracion: 2, escena: 'E2' }], transiciones: [null, 'desenfoque'] };

test('explicit sound direction replaces automatic accents and keeps evidence for each cue', () => {
  const direccion = [{ ancla: 2.2, tipo: 'clave', vol: 0.15, motivo: 'Visible result label lands' }, { ancla: 1.4, tipo: 'golpe', motivo: 'Hand contacts the desk' }];
  assert.deepEqual(eventosSonido({ ...base, direccion }), [direccion[1], direccion[0]]);
  assert.deepEqual(eventosSonido({ ...base, direccion: [] }), []);
  assert.deepEqual(eventosSonido({ ...base, direccion, config: { activo: false } }), []);
  // Without a cue sheet nobody invents accents: only a real scene change gets air.
  assert.deepEqual(eventosSonido(base), [{ ancla: 2, tipo: 'transicion' }]);
  const mismaEscena = { planos: [{ inicio: 0, duracion: 2, escena: 'E1' }, { inicio: 2, duracion: 2, escena: 'E1' }], transiciones: [null, 'desenfoque'] };
  assert.deepEqual(eventosSonido(mismaEscena), []);
});

test('automatic accents never fire on words alone: a cue sheet is what puts a click on a keyword', () => {
  const frases = [{ palabras: [{ texto: 'resultado', inicio: 1.1 }], inicio: 1, fin: 1.6 }];
  assert.deepEqual(eventosSonido({ ...base, frases }), [{ ancla: 2, tipo: 'transicion' }], 'no automatic word dings');
  const direccion = [{ ancla: 1.1, tipo: 'clave', motivo: 'La etiqueta del resultado aparece en este cuadro' }];
  assert.deepEqual(eventosSonido({ ...base, frases, direccion }), direccion);
});

test('sound direction rejects malformed cues, preserves silence, and excludes cues beyond the new cut', () => {
  for (const direccion of [null, {}, [null], [{ ancla: -1, tipo: 'clave', motivo: 'x' }], [{ ancla: 1, tipo: 'unknown', motivo: 'x' }], [{ ancla: 1, tipo: 'clave' }], [{ ancla: 1, tipo: 'clave', motivo: 'x', vol: 9 }]]) {
    assert.throws(() => eventosSonido({ ...base, direccion }), /dirección sonora/i);
  }
  assert.deepEqual(eventosSonido({ ...base, direccion: [{ ancla: 4.1, tipo: 'clave', motivo: 'Removed ending' }] }), []);
});
