import test from 'node:test'
import assert from 'node:assert/strict'
import { crearCacheEstados } from '../resources/motor/cache-estados.mjs'

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))

test('leerTodos checks every piece in parallel, not one after another', async () => {
  const lenta = () => espera(80).then(() => ({ listo: true }))
  const cache = crearCacheEstados({ a: lenta, b: lenta, c: lenta })
  const t0 = Date.now()
  const todos = await cache.leerTodos()
  assert.ok(Date.now() - t0 < 200, `took ${Date.now() - t0} ms`)
  assert.deepEqual(todos, { a: { listo: true }, b: { listo: true }, c: { listo: true } })
})

test('a fresh cached state answers instantly without running the check again', async () => {
  let llamadas = 0
  const cache = crearCacheEstados({ a: async () => { llamadas++; await espera(50); return { n: llamadas } } }, { ttlMs: 60000 })
  await cache.precalentar()
  const t0 = Date.now()
  assert.deepEqual(await cache.leer('a'), { n: 1 })
  assert.ok(Date.now() - t0 < 10)
  assert.equal(llamadas, 1)
})

test('a stale state is served at once and refreshed in the background', async () => {
  let llamadas = 0
  const cache = crearCacheEstados({ a: async () => { llamadas++; await espera(30); return { n: llamadas } } }, { ttlMs: 0 })
  await cache.leer('a')
  const t0 = Date.now()
  assert.deepEqual(await cache.leer('a'), { n: 1 }, 'old value right away')
  assert.ok(Date.now() - t0 < 10)
  await espera(60)
  assert.deepEqual(await cache.leer('a'), { n: 2 })
})

test('invalidar forces the next read to check again (after an install)', async () => {
  let llamadas = 0
  const cache = crearCacheEstados({ a: async () => ({ n: ++llamadas }) }, { ttlMs: 60000 })
  await cache.leer('a')
  cache.invalidar('a')
  assert.deepEqual(await cache.leer('a'), { n: 2 })
})

test('concurrent reads share one check, and a failing check is reported, not cached', async () => {
  let llamadas = 0
  let falla = true
  const cache = crearCacheEstados({ a: async () => { llamadas++; await espera(20); if (falla) throw new Error('boom'); return { ok: 1 } } })
  const r = await Promise.allSettled([cache.leer('a'), cache.leer('a')])
  assert.equal(llamadas, 1)
  assert.equal(r[0].status, 'rejected')
  falla = false
  assert.deepEqual(await cache.leer('a'), { ok: 1 })
})

test('a check that started before invalidar never overwrites the newer state', async () => {
  let instalado = false
  let llamadas = 0
  const cache = crearCacheEstados({ a: async () => { llamadas++; const v = instalado; await espera(llamadas === 1 ? 60 : 5); return { instalado: v } } }, { ttlMs: 60000 })
  const vieja = cache.leer('a')
  await espera(1)
  instalado = true
  cache.invalidar('a')
  assert.deepEqual(await cache.leer('a'), { instalado: true })
  await vieja
  assert.deepEqual(await cache.leer('a'), { instalado: true })
})

test('leerTodos with esperaMaxMs returns the ready pieces at once and marks slow ones as pending', async () => {
  const cache = crearCacheEstados({ rapida: async () => ({ listo: true }), lenta: () => espera(300).then(() => ({ listo: false })) })
  const t0 = Date.now()
  const todos = await cache.leerTodos({ esperaMaxMs: 50 })
  assert.ok(Date.now() - t0 < 150, `took ${Date.now() - t0} ms`)
  assert.deepEqual(todos.rapida, { listo: true })
  assert.equal(todos.lenta, undefined)
  assert.deepEqual(cache.pendientes(), ['lenta'])
  await espera(320)
  assert.deepEqual(await cache.leerTodos({ esperaMaxMs: 50 }), { rapida: { listo: true }, lenta: { listo: false } })
  assert.deepEqual(cache.pendientes(), [])
})

test('the last known states survive a restart: served at once, then re-checked in the background', async () => {
  let guardado = null
  const persistir = { leer: () => guardado, guardar: (datos) => { guardado = datos } }
  const primera = crearCacheEstados({ a: async () => ({ listo: true }) }, { persistir })
  await primera.leer('a')
  await espera(5)
  assert.deepEqual(guardado, { a: { listo: true } })

  let llamadas = 0, terminadas = 0
  const segunda = crearCacheEstados({ a: async () => { llamadas++; await espera(40); terminadas++; return { listo: false } } }, { persistir, ttlMs: 60000 })
  assert.deepEqual(await segunda.leer('a'), { listo: true }, 'answers from disk')
  assert.equal(terminadas, 0, 'without waiting for the new check')
  assert.deepEqual(segunda.pendientes(), [])
  await espera(60)
  assert.equal(llamadas, 1, 'a value loaded from disk is always re-checked once')
  assert.deepEqual(await segunda.leer('a'), { listo: false })
})
