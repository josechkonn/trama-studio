import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { debeElegirEstilos, eleccionTrasCambio } from '../resources/motor/estilos/conversacion.mjs'
import { aptosPara, elegirEstilos, seccionEstiloNuevo } from '../resources/motor/estilos/eleccion.mjs'
import { listarCatalogo } from '../resources/motor/estilos/catalogo.mjs'
import { registrarEstilos } from '../resources/motor/estilos/rutas.mjs'

const catalogo = await listarCatalogo('/no-existe')
const caso = (x) => debeElegirEstilos({ texto: 'hazme un video sobre los faros', activos: [], ...x })
const responde = (o) => async () => `Claro:\n\`\`\`json\n${JSON.stringify(o)}\n\`\`\``
const elegir = (x) => elegirEstilos({ texto: 'hazme un video sobre los faros', catalogo, formato: 'vertical', duracion: 40, ...x })

test('the AI chooses only when a video is asked for and nobody chose styles', () => {
  assert.equal(caso(), true)
  assert.equal(caso({ texto: 'quiero algo sobre faros pero no sé qué' }), false)
  assert.equal(caso({ texto: 'elige tú los estilos de cada escena' }), true)
  assert.equal(caso({ texto: 'sí, adelante', aprobado: true }), true)
  assert.equal(caso({ activos: [{ id: 'motion-flujo' }] }), false)
  assert.equal(caso({ hayGuion: true }), false)
  assert.equal(caso({ hayVideo: true }), false)
})

test('asking for no style, or removing the ones the AI chose, is respected', () => {
  for (const texto of ['hazme un video sobre faros sin ningún estilo', 'crea un video de faros en modo libre', 'haz un video de faros, con un look nuevo desde cero']) assert.equal(caso({ texto }), false, texto)
  assert.equal(caso({ eleccion: { origen: 'usuario', refs: [] } }), false)
  assert.equal(caso({ eleccion: { origen: 'usuario', refs: [] }, texto: 'elige tú los estilos' }), true)
  assert.equal(caso({ eleccion: { origen: 'ia', refs: [] }, hayIdea: true }), false)
})

test('taking away the chosen styles one by one is remembered', () => {
  const ia = { origen: 'ia', refs: ['cartoon-3d', 'motion-flujo'] }
  const una = eleccionTrasCambio(ia, [{ id: 'motion-flujo' }])
  assert.equal(una, ia)
  const nada = eleccionTrasCambio(una, [])
  assert.equal(caso({ eleccion: nada }), false)
  assert.equal(caso({ eleccion: eleccionTrasCambio(undefined, []) }), true)
  const nuevo = { origen: 'ia', refs: [], nuevo: { nombre: 'A', direccion: 'B' } }
  assert.equal(eleccionTrasCambio(nuevo, []), nuevo)
})

test('styles that cannot work here are never offered', () => {
  const refs = (x) => aptosPara({ catalogo, formato: 'vertical', ...x }).map((e) => e.ref)
  assert.ok(!refs().includes('video-propio'))
  assert.ok(refs({ hayGrabacion: true }).includes('video-propio'))
  assert.ok(!refs({ bloqueados: ['motion-flujo'] }).includes('motion-flujo'))
  const roto = { ...catalogo[0], ref: 'paquete:roto', verificacion: { pasa: false } }
  const soloAncho = { ...catalogo[0], ref: 'paquete:ancho', formatos: ['horizontal'] }
  assert.deepEqual(aptosPara({ catalogo: [roto, soloAncho], formato: 'vertical' }), [])
})

test('the AI can mix styles, main one first, each with its reason', async () => {
  let pedido = ''
  const r = await elegir({ historial: [{ sender: 'user', text: 'me gustan los personajes' }], preguntar: async (p) => { pedido = p; return responde({ estilos: [{ ref: 'cartoon-3d', motivo: 'El farero' }, { ref: 'motion-flujo', motivo: 'Las cifras' }, { ref: 'inventado', motivo: 'x' }, { ref: 'cartoon-3d', motivo: 'otra vez' }], motivo: 'Historia y dato' })() } })
  assert.deepEqual(r.estilos.map((e) => [e.ref, e.motivo]), [['cartoon-3d', 'El farero'], ['motion-flujo', 'Las cifras']])
  assert.equal(r.motivo, 'Historia y dato')
  assert.ok(r.estilos.every((e) => e.version && e.motor && !e.carpeta))
  assert.match(pedido, /me gustan los personajes/); assert.match(pedido, /referencia "cartoon-3d"/); assert.ok(!pedido.includes('video-propio'))
})

test('it can also create a new style, or take a single one', async () => {
  const nuevo = { nombre: 'Sal y lente', direccion: 'Maquetas de sal con luz rasante.' }
  assert.deepEqual(await elegir({ preguntar: responde({ estilos: [], nuevo, motivo: 'Pide un mundo nuevo' }) }), { estilos: [], nuevo, motivo: 'Pide un mundo nuevo' })
  assert.equal((await elegir({ preguntar: responde({ estilos: [{ ref: 'motion-flujo' }], nuevo, motivo: '' }) })).nuevo, undefined)
  assert.match(seccionEstiloNuevo(nuevo), /Sal y lente[\s\S]*luz rasante/)
  assert.equal(seccionEstiloNuevo(null), '')
  assert.equal((await elegir({ preguntar: responde({ estilos: [{ ref: 'motion-flujo', motivo: 'm' }], motivo: '' }) })).estilos.length, 1)
})

test('a style that cannot be combined goes alone, and a short video does not take many', async () => {
  const solo = { ...catalogo.find((e) => e.ref === 'cartoon-3d'), ref: 'paquete:solo', combinable: false }
  const con = (a, b) => elegir({ catalogo: [...catalogo, solo], preguntar: responde({ estilos: [{ ref: a, motivo: '' }, { ref: b, motivo: '' }] }) })
  assert.deepEqual((await con('paquete:solo', 'motion-flujo')).estilos.map((e) => e.ref), ['paquete:solo'])
  assert.deepEqual((await con('motion-flujo', 'paquete:solo')).estilos.map((e) => e.ref), ['motion-flujo'])
  const r = await elegir({ duracion: 10, preguntar: responde({ estilos: ['cartoon-3d', 'motion-flujo', 'explicativo-3d', 'tutorial-web'].map((ref) => ({ ref, motivo: '' })) }) })
  assert.equal(r.estilos.length, 2)
})

test('with no style that fits the format, a new one is still created', async () => {
  let pedido = ''
  const r = await elegir({ catalogo: [], preguntar: async (p) => { pedido = p; return JSON.stringify({ estilos: [], nuevo: { nombre: 'A', direccion: 'B' }, motivo: 'C' }) } })
  assert.equal(r.nuevo.nombre, 'A'); assert.match(pedido, /ninguno sirve/i)
})

test('an answer that cannot be read is an error, never a silent choice', async () => {
  await assert.rejects(elegir({ preguntar: async () => 'no sé' }), /no pudo elegir/)
  await assert.rejects(elegir({ preguntar: responde({ estilos: [{ ref: 'inventado' }] }) }), /no pudo elegir/)
})

test('the route asks the chosen AI and explains a failure', async () => {
  const app = express(); app.use(express.json())
  const vistos = []
  registrarEstilos(app, { raiz: () => '/no-existe', leerProyectos: async () => [], ffmpeg: () => 'ffmpeg', dirMuestras: '/tmp/no', almacenMcp: { permitido: () => false, claves: () => ({}) },
    preguntar: async (p) => { vistos.push(p); if (vistos.length > 1) throw new Error('sin conexión'); return JSON.stringify({ estilos: [{ ref: 'motion-flujo', motivo: 'Datos' }], motivo: 'Es un dato' }) } })
  const s = app.listen(0)
  try {
    const pedir = async () => { const r = await fetch(`http://127.0.0.1:${s.address().port}/api/estilos/elegir`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projectId: 'p1', texto: 'haz un video', model: 'claude-x', effort: 'high', formato: 'vertical', duracion: 30 }) }); return [r.status, await r.json()] }
    const [estado, d] = await pedir()
    assert.equal(estado, 200); assert.equal(d.estilos[0].ref, 'motion-flujo')
    assert.deepEqual([vistos[0].model, vistos[0].effort, vistos[0].projectId], ['claude-x', 'high', 'p1'])
    const [mal, e] = await pedir()
    assert.equal(mal, 500); assert.match(e.error, /sin conexión/)
  } finally { s.close() }
})
