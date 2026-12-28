import test from 'node:test'
import assert from 'node:assert/strict'
import { pideProducir, buildExplorarPrompt } from '../resources/motor/estilos/conversacion.mjs'
import { videosPorEstilo } from '../resources/motor/estilos/muestras.mjs'

test('only a clear order starts production', () => {
  for (const t of ['hazme un video de la historia del café', 'Haz el video', 'prodúcelo', 'quiero hacer un reel sobre gatos', 'créame un video corto de 30 segundos', 'escribe el guion', 'vamos a producir']) assert.ok(pideProducir(t), t)
  for (const t of ['tengo una idea sobre una panadería', '¿qué video podríamos hacer?', 'me gusta más lo segundo, pero más oscuro', 'todavía no generes nada, sigamos pensando', '¿cómo se vería un video así?', 'hola', 'un mundo de papel con luz de tarde']) assert.ok(!pideProducir(t), t)
})

test('the exploring prompt keeps the conversation and never orders to produce', () => {
  const p = buildExplorarPrompt({ topic: 'más oscuro', historial: [{ sender: 'user', text: 'una panadería' }, { sender: 'agent', text: 'papel recortado' }] })
  assert.match(p, /papel recortado/)
  assert.match(p, /no generes voz ni renders/)
  assert.match(p, /<opciones>/)
})

test('the classifier explores with no styles and keeps its previous answer with one', async () => {
  const { clasificarIntencionDirector: clasificar } = await import('../server.mjs')
  const libre = { checkpointFlow: true, style: 'libre', sinEstilos: true }
  assert.equal(clasificar('tengo una idea sobre una panadería', libre).intent, 'explorar')
  assert.equal(clasificar('hazme un video de una panadería', libre).intent, 'proponer_idea')
  assert.equal(clasificar('Aprobar idea y escribir guion', { ...libre, hasIdea: true }).intent, 'crear_guion')
  assert.equal(clasificar('hazlo directo: una panadería', libre).intent, 'producir_libre')
  assert.equal(clasificar('tengo una idea sobre una panadería', { ...libre, sinEstilos: false }).intent, 'proponer_idea')
  assert.equal(clasificar('tengo una idea', { checkpointFlow: true, style: 'cartoon-3d' }).intent, 'proponer_idea')
})

test('previews come from videos made with one style, newest first', () => {
  const v = (estilos, videoPath, exportedAt) => ({ titulo: videoPath, videoGenerado: true, estilos, videoMetadata: { videoPath, duration: 30, exportedAt } })
  const m = videosPorEstilo([v([{ id: 'a' }], '/1.mp4', '2026-01-01'), v([{ id: 'a' }], '/2.mp4', '2026-02-01'), v([{ id: 'a' }, { id: 'b' }], '/3.mp4', '2026-03-01'), v([], '/4.mp4', '2026-03-01')])
  assert.deepEqual(m.get('a').map((x) => x.ruta), ['/2.mp4', '/1.mp4'])
  assert.equal(m.size, 1)
})
