import test from 'node:test'
import assert from 'node:assert/strict'
import { barraEtapas, etapasNativasSegunCapacidades } from '../src/etapasEstilo.ts'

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

test('con capacidades que apagan Idea la barra nativa la omite; sin guion omite Guion; con ambas activas queda igual', () => {
  const nombres = (cap) => barraEtapas(undefined, 'voz', cap).map((e) => e.label)
  assert.deepEqual(nombres({ etapas: { idea: false, guion: true } }), ['Guion', 'Voz', 'Video', 'Entrega'])
  assert.deepEqual(nombres({ etapas: { idea: true, guion: false } }), ['Idea', 'Voz', 'Video', 'Entrega'])
  assert.deepEqual(nombres({ etapas: { idea: false, guion: false } }), ['Voz', 'Video', 'Entrega'])
  assert.deepEqual(nombres({ etapas: { idea: true, guion: true } }), nombres(undefined))
})

test('las etapas propias del estilo se dejan como las declaró aunque las capacidades apaguen Idea y Guion', () => {
  const etapas = [{ nombre: 'Investigación', fase: 'idea' }, { nombre: 'Render', fase: 'video' }]
  const b = barraEtapas(etapas, 'idea', { etapas: { idea: false, guion: false } })
  assert.deepEqual(b.map((e) => e.label), ['Investigación', 'Render'])
})

test('etapasNativasSegunCapacidades devuelve undefined si no quita nada y la lista filtrada si sí', () => {
  assert.equal(etapasNativasSegunCapacidades({ etapas: { idea: true, guion: true } }), undefined)
  assert.deepEqual(etapasNativasSegunCapacidades({ etapas: { idea: false, guion: true } }).map((e) => e.nombre), ['Guion', 'Voz', 'Video', 'Entrega'])
})
