import test from 'node:test'
import assert from 'node:assert/strict'
import { barraEtapas } from '../src/etapasEstilo.ts'

test('sin estilo de usuario la barra conserva las 5 etapas nativas', () => {
  const b = barraEtapas(undefined, 'voz')
  assert.deepEqual(b.map((e) => e.label), ['Idea', 'Guion', 'Voz', 'Video', 'Entrega'])
  assert.deepEqual(b.map((e) => e.completada), [true, true, false, false, false])
  assert.equal(b.find((e) => e.actual).fase, 'voz')
})

test('con estilo de usuario muestra sus etapas, en su orden, enlazadas a la fase de cada panel', () => {
  const etapas = [
    { nombre: 'Investigación', fase: 'idea' },
    { nombre: 'Croquis', fase: 'guion', secciones: [{ nombre: 'Composición', tipo: 'reglas' }] },
    { nombre: 'Guion final', fase: 'guion' },
    { nombre: 'Locución', fase: 'sonido' },
    { nombre: 'Render', fase: 'video' }
  ]
  const b = barraEtapas(etapas, 'guion')
  assert.deepEqual(b.map((e) => e.label), ['Investigación', 'Croquis', 'Guion final', 'Locución', 'Render'])
  assert.equal(b[3].fase, 'voz') // the style's "sonido" opens the voice panel
  assert.deepEqual(b.map((e) => e.completada), [true, false, false, false, false])
  assert.deepEqual(b.map((e) => e.actual), [false, true, false, false, false]) // first stage of the current phase
  assert.equal(b[1].detalle, 'Composición (reglas)')
})
