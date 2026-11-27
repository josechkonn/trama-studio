import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import { join } from 'node:path'
import {
  dividirSegmentosPorTope,
  firmaArchivoRapida,
  firmaDirectorio,
  hashObjeto,
  renderIncremental,
  validarSegmentosContiguos
} from '../resources/motor/render-incremental.mjs'

test('hashObjeto es determinista independientemente del orden de claves', () => {
  const a = hashObjeto({ b: 2, a: { y: 1, x: 2 } })
  const b = hashObjeto({ a: { x: 2, y: 1 }, b: 2 })
  assert.equal(a, b)
})

test('dividirSegmentosPorTope subdivide bloques mayores al tope manteniendo contigüidad', () => {
  const segs = [
    { id: 's0', start: 0, end: 99, clave: 'k0' },
    { id: 's1', start: 100, end: 349, clave: 'k1' }
  ]
  const div = dividirSegmentosPorTope(segs, 100)
  assert.equal(div.length, 4)
  assert.deepEqual(
    div.map((s) => [s.start, s.end]),
    [[0, 99], [100, 199], [200, 299], [300, 349]]
  )
  assert.doesNotThrow(() => validarSegmentosContiguos(div, 350))
})

test('validarSegmentosContiguos rechaza huecos y solapes', () => {
  assert.throws(() => validarSegmentosContiguos([
    { id: 'a', start: 0, end: 10, clave: 'k1' },
    { id: 'b', start: 12, end: 20, clave: 'k2' }
  ], 21))
  assert.throws(() => validarSegmentosContiguos([
    { id: 'a', start: 0, end: 10, clave: 'k1' }
  ], 20))
})

test('renderIncremental reutiliza segmentos intactos y solo re-renderiza el modificado', async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-inc-'))
  try {
    const cacheDir = join(tmp, 'cache')
    const salida1 = join(tmp, 'out1.mp4')
    const salida2 = join(tmp, 'out2.mp4')
    const renderCalls = []
    const verifyCalls = []

    const makeSegs = (v2) => [
      { id: 't0', start: 0, end: 29, clave: hashObjeto({ id: 't0', texto: 'hola' }) },
      { id: 't1', start: 30, end: 59, clave: hashObjeto({ id: 't1', texto: v2 }) },
      { id: 't2', start: 60, end: 89, clave: hashObjeto({ id: 't2', texto: 'fin' }) }
    ]

    const fakeRender = async (seg, tmpPath, onP) => {
      renderCalls.push(seg.id)
      onP(0.5)
      // Escribir > 1024 bytes para que cuente como bloque válido en caché
      await fs.writeFile(tmpPath, Buffer.alloc(2048, seg.id.charCodeAt(1)))
      onP(1)
    }
    const fakeVerify = async (seg) => { verifyCalls.push(seg.id) }
    const fakeConcat = async (archivos, destino) => {
      const bufs = await Promise.all(archivos.map((p) => fs.readFile(p)))
      await fs.writeFile(destino, Buffer.concat(bufs))
    }

    // 1. Primera pasada: todo miss (3 renderizados)
    const r1 = await renderIncremental({
      cacheDir,
      segmentos: makeSegs('v1'),
      totalFrames: 90,
      salida: salida1,
      renderSegmento: fakeRender,
      verificarSegmento: fakeVerify,
      concatenar: fakeConcat
    })
    assert.equal(r1.reutilizados, 0)
    assert.equal(r1.renderizados, 3)
    assert.deepEqual(renderCalls, ['t0', 't1', 't2'])
    assert.deepEqual(verifyCalls, ['t0', 't1', 't2'])

    // 2. Corrección solo en t1: t0 y t2 se reutilizan, solo t1 se renderiza y verifica
    renderCalls.length = 0
    verifyCalls.length = 0
    const r2 = await renderIncremental({
      cacheDir,
      segmentos: makeSegs('v2-corregido'),
      totalFrames: 90,
      salida: salida2,
      renderSegmento: fakeRender,
      verificarSegmento: fakeVerify,
      concatenar: fakeConcat
    })
    assert.equal(r2.reutilizados, 2)
    assert.equal(r2.renderizados, 1)
    assert.equal(r2.framesReutilizados, 60)
    assert.equal(r2.framesRenderizados, 30)
    assert.deepEqual(renderCalls, ['t1'])
    assert.deepEqual(verifyCalls, ['t1'])
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('firmaDirectorio excluye archivos de datos configurados y detecta cambios en código', async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-dir-'))
  try {
    await fs.mkdir(join(tmp, 'datos'), { recursive: true })
    await fs.writeFile(join(tmp, 'Video.tsx'), 'export const A = 1;')
    await fs.writeFile(join(tmp, 'datos', 'montaje.json'), '{"v":1}')
    const h1 = await firmaDirectorio(tmp, { excluir: ['datos/montaje.json'] })
    await fs.writeFile(join(tmp, 'datos', 'montaje.json'), '{"v":2}')
    const h2 = await firmaDirectorio(tmp, { excluir: ['datos/montaje.json'] })
    assert.equal(h1, h2)
    await fs.writeFile(join(tmp, 'Video.tsx'), 'export const A = 2;')
    const h3 = await firmaDirectorio(tmp, { excluir: ['datos/montaje.json'] })
    assert.notEqual(h1, h3)

    const f1 = await firmaArchivoRapida(join(tmp, 'Video.tsx'))
    assert.ok(f1 && f1.length === 64)
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})
