import { capacidadesNativas } from '../resources/motor/interfaz/capacidades.mjs'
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

const etapasProc = [
  { nombre: 'Croquis', fase: 'guion' },
  { nombre: 'Guion final', fase: 'guion' },
  { nombre: 'Render', fase: 'video' }
]

test('con datos de proceso una etapa está completada cuando su etapa del proceso está hecha', () => {
  const proceso = { etapas: [{ nombre: 'Croquis', fase: 'guion', hecho: false }, { nombre: 'Guion final', fase: 'guion', hecho: true }, { nombre: 'Render', fase: 'video', hecho: false }], documentos: [] }
  const b = barraEtapas(etapasProc, 'guion', undefined, proceso)
  assert.deepEqual(b.map((e) => e.completada), [false, true, false])
})

test('con datos de proceso una etapa está completada cuando todos sus documentos están listos', () => {
  const proceso = {
    etapas: [{ nombre: 'Croquis', fase: 'guion', hecho: false }],
    documentos: [{ etapa: 'Croquis', estado: 'listo' }, { etapa: 'Croquis', estado: 'listo' }]
  }
  assert.equal(barraEtapas(etapasProc, 'guion', undefined, proceso)[0].completada, true)
})

test('con datos de proceso una etapa no está completada si algún documento sigue pendiente', () => {
  const proceso = {
    etapas: [{ nombre: 'Croquis', fase: 'guion', hecho: false }],
    documentos: [{ etapa: 'Croquis', estado: 'listo' }, { etapa: 'Croquis', estado: 'pendiente' }]
  }
  // Index logic would mark Croquis done when the current phase is video; real progress wins.
  assert.equal(barraEtapas(etapasProc, 'video', undefined, proceso)[0].completada, false)
})

test('sin datos de proceso la barra sigue marcando por índice de fase', () => {
  assert.deepEqual(barraEtapas(etapasProc, 'video', undefined, undefined).map((e) => e.completada), [true, true, false])
  assert.deepEqual(barraEtapas(etapasProc, 'video', undefined, null).map((e) => e.completada), [true, true, false])
})

test('a style without narration has no Voice stage', () => {
  const cap = capacidadesNativas('cine-secuencia')
  assert.deepEqual(etapasNativasSegunCapacidades(cap).map((e) => e.nombre), ['Idea', 'Guion', 'Video', 'Entrega'])
  assert.ok(!barraEtapas(undefined, 'guion', cap).some((e) => e.label === 'Voz'))
  assert.equal(etapasNativasSegunCapacidades(capacidadesNativas('cartoon-3d')), undefined)
})
