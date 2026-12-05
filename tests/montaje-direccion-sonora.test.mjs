import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventosSonido } from '../resources/motor/montaje-material/acabado.mjs';

const base = { planos: [{ inicio: 0, duracion: 2 }, { inicio: 2, duracion: 2 }], transiciones: [null, 'desenfoque'] };

test('explicit sound direction replaces automatic accents and keeps evidence for each cue', () => {
  const direccion = [{ ancla: 2.2, tipo: 'clave', vol: 0.15, motivo: 'Visible result label lands' }, { ancla: 1.4, tipo: 'golpe', motivo: 'Hand contacts the desk' }];
  assert.deepEqual(eventosSonido({ ...base, direccion }), [direccion[1], direccion[0]]);
  assert.deepEqual(eventosSonido({ ...base, direccion: [] }), []);
  assert.deepEqual(eventosSonido({ ...base, direccion, config: { activo: false } }), []);
  assert.deepEqual(eventosSonido(base), [{ ancla: 2, tipo: 'transicion' }]);
});

test('sound direction rejects malformed cues, preserves silence, and excludes cues beyond the new cut', () => {
  for (const direccion of [null, {}, [null], [{ ancla: -1, tipo: 'clave', motivo: 'x' }], [{ ancla: 1, tipo: 'unknown', motivo: 'x' }], [{ ancla: 1, tipo: 'clave' }], [{ ancla: 1, tipo: 'clave', motivo: 'x', vol: 9 }]]) {
    assert.throws(() => eventosSonido({ ...base, direccion }), /dirección sonora/i);
  }
  assert.deepEqual(eventosSonido({ ...base, direccion: [{ ancla: 4.1, tipo: 'clave', motivo: 'Removed ending' }] }), []);
});
