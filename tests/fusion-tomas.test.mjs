import test from 'node:test'
import assert from 'node:assert/strict'
import { ordenDeReparto, porEscena, repartoDeGuion, tomasDeGuion } from '../resources/motor/fusion/tomas.mjs'

const estilos = [{ ref: 'motion-flujo', id: 'motion-flujo', nombre: 'Flujo' }, { ref: 'cartoon-3d', id: 'cartoon-3d', nombre: 'Cartoon 3D' }, { ref: 'paquete:neon', id: 'neon', nombre: 'Neón retro' }]
const escenas = [1, 2, 3, 4].map((numero) => ({ numero, nombre: `E${numero}`, locucion: `Frase ${numero}.`, direccionVisual: 'x' }))

test('a scene is one take unless the script splits it', () => {
  assert.deepEqual(tomasDeGuion(escenas).map((t) => t.id), ['e1', 'e2', 'e3', 'e4'])
  const partida = tomasDeGuion([{ numero: 1, locucion: 'Uno. Dos.', estilo: 'Flujo', tomas: [{ locucion: 'Uno.' }, { locucion: 'Dos.', estilo: 'Cartoon 3D' }] }])
  assert.deepEqual(partida.map((t) => [t.id, t.escenaId, t.propuesta]), [['e1.1', 'e1', 'Flujo'], ['e1.2', 'e1', 'Cartoon 3D']])
})

test('the user\'s choice survives a rewritten script, then the proposal, then the main style', () => {
  const { reparto } = repartoDeGuion({
    estilos, escenas: [{ ...escenas[0], estilo: 'Cartoon 3D', motivoEstilo: 'historia' }, { ...escenas[1], estilo: 'motion-flujo' }, { ...escenas[2], estilo: 'inventado' }, { ...escenas[3], estilo: 'neón retro', estiloPedido: true }],
    previo: [{ tomaId: 'e2', escenaId: 'e2', estiloId: 'cartoon-3d', origen: 'usuario' }]
  })
  assert.deepEqual(reparto.map((r) => [r.estiloId, r.origen]), [['cartoon-3d', 'ia'], ['cartoon-3d', 'usuario'], ['motion-flujo', 'ia'], ['paquete:neon', 'usuario']])
  assert.equal(porEscena(reparto).size, 4)
})

test('the chat assigns scenes by number, range, position or all of them', () => {
  const o = (t) => ordenDeReparto(t, { estilos, escenas }).map((x) => `${x.escenaId}:${x.estiloId}`)
  assert.deepEqual(o('la escena 3 en @Cartoon'), ['e3:cartoon-3d'])
  assert.deepEqual(o('pon la escena 3 en Cartoon 3D'), ['e3:cartoon-3d'])
  assert.deepEqual(o('las escenas 1 y 2 con flujo'), ['e1:motion-flujo', 'e2:motion-flujo'])
  assert.deepEqual(o('escenas 2 a 4 en neón retro'), ['e2:paquete:neon', 'e3:paquete:neon', 'e4:paquete:neon'])
  assert.deepEqual(o('el gancho en Flujo y el cierre en Cartoon 3D'), ['e1:motion-flujo', 'e4:cartoon-3d'])
  assert.deepEqual(o('la segunda escena en Flujo'), ['e2:motion-flujo'])
  assert.deepEqual(o('todas las escenas en Cartoon 3D').length, 4)
})

test('an unclear message is left to the AI', () => {
  const o = (t) => ordenDeReparto(t, { estilos, escenas })
  assert.deepEqual(o('la escena 9 en Flujo'), [])
  assert.deepEqual(o('la escena 3 más rápida'), [])
  assert.deepEqual(o('me gusta Cartoon 3D'), [])
  assert.deepEqual(o('la escena 2 entre Flujo y Cartoon 3D'), [])
})
