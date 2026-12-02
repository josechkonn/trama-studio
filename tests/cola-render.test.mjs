import test from 'node:test'
import assert from 'node:assert/strict'
import { crearColaRender } from '../resources/motor/produccion.mjs'

test('permite encolar 3 proyectos a la vez y los ejecuta en orden FIFO', async () => {
  const cola = crearColaRender()
  const orden = []
  const posB = []
  const posC = []

  const tA = await cola.adquirir('/tmp/proj-a')
  assert.equal(tA.encolado, false)
  orden.push('A')

  const pB = cola.adquirir('/tmp/proj-b', { alCambiarPosicion: (p, t) => posB.push([p, t]) })
  const pC = cola.adquirir('/tmp/proj-c', { alCambiarPosicion: (p, t) => posC.push([p, t]) })

  assert.equal(cola.tamanoCola(), 2)
  assert.deepEqual(posB, [[1, 1], [1, 2]])
  assert.deepEqual(posC, [[2, 2]])

  // Rechaza duplicado del mismo proyecto (activo o en cola).
  assert.throws(() => cola.adquirir('/tmp/proj-a'), (e) => e.status === 409)
  assert.throws(() => cola.adquirir('/tmp/proj-b'), (e) => e.status === 409)

  // Al terminar A, arranca B y C pasa al turno 1 de 1.
  tA.liberar()
  const tB = await pB
  assert.equal(tB.encolado, true)
  orden.push('B')
  assert.deepEqual(posC.at(-1), [1, 1])

  // Al terminar B, arranca C.
  tB.liberar()
  const tC = await pC
  assert.equal(tC.encolado, true)
  orden.push('C')
  tC.liberar()

  assert.deepEqual(orden, ['A', 'B', 'C'])
  assert.equal(cola.ocupado(), false)
  assert.equal(cola.tamanoCola(), 0)
})

test('cancelar un proyecto en cola lo saca sin afectar al activo y actualiza turnos', async () => {
  const cola = crearColaRender()
  const posC = []
  const tA = await cola.adquirir('/tmp/proj-a')
  const pB = cola.adquirir('/tmp/proj-b')
  const pC = cola.adquirir('/tmp/proj-c', { alCambiarPosicion: (p, t) => posC.push([p, t]) })

  const resCancel = cola.cancelar('/tmp/proj-b')
  assert.equal(resCancel.cancelled, true)
  await assert.rejects(pB, (e) => e.cancelled === true)
  assert.deepEqual(posC.at(-1), [1, 1])

  tA.liberar()
  const tC = await pC
  assert.equal(tC.job.dir, '/tmp/proj-c')
  tC.liberar()
  assert.equal(cola.ocupado(), false)
})
