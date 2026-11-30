import test from 'node:test'
import assert from 'node:assert/strict'
import { crearGuardadoSerializado } from '../src/guardadoSerializado.ts'

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))

test('saves never overlap and the newest state always wins, skipping the ones in between', async () => {
  const escritos = []
  let activos = 0
  let maxActivos = 0
  const guardar = crearGuardadoSerializado(async (v) => {
    activos++; maxActivos = Math.max(maxActivos, activos)
    await espera(30)
    escritos.push(v)
    activos--
  })
  const promesas = [guardar(1), guardar(2), guardar(3), guardar(4)]
  await Promise.all(promesas)
  assert.equal(maxActivos, 1)
  assert.deepEqual(escritos, [1, 4], 'the first one runs, 2 and 3 are superseded by 4')
})

test('every caller learns when its data (or a newer one) is on disk, and errors reach the caller', async () => {
  let falla = true
  const guardar = crearGuardadoSerializado(async () => { await espera(5); if (falla) throw new Error('disco') })
  await assert.rejects(guardar('a'), /disco/)
  falla = false
  await guardar('b')
})
