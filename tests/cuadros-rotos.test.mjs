// Torn frames: Chrome sometimes captures a half-painted frame, a mosaic that repeats a strip of the scene.
// In real renders the strip is 20.6 rows high at the detector's size.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import { join } from 'node:path'
import { ffmpegBin } from '../resources/motor/medicion.mjs'
import { cuadrosRotos, esMosaico, leerCuadros } from '../resources/motor/flujo/comprobar-movimiento.mjs'
import { repararCuadrosRotos } from '../resources/motor/flujo/reparar-cuadros.mjs'

const LADO = 96
// A scene without vertical repetition that moves a little on every frame.
const escena = (f) => Uint8Array.from({ length: LADO * LADO }, (_, i) => {
  const x = i % LADO, y = Math.floor(i / LADO)
  return 128 + 60 * Math.sin((y * y) / 900 + f * 0.01) + 50 * Math.cos((x + y * 0.7) / 17)
})
const mosaico = (a) => a.map((_, i) => a[Math.floor((Math.floor(i / LADO) % 20.6)) * LADO + (i % LADO)])
const video = (n, rotos) => ({ fps: 30, n, datos: Buffer.concat(Array.from({ length: n }, (_, f) => Buffer.from(rotos.includes(f) ? mosaico(escena(f)) : escena(f)))) })
const lista = (m) => cuadrosRotos(m).flatMap((t) => Array.from({ length: t.hasta - t.desde + 1 }, (_, i) => t.desde + i))

test('a clean clip has no torn frames', () => assert.deepEqual(lista(video(20, [])), []))

test('torn frames are found at both ends of a segment, where one neighbour is missing', () => {
  assert.deepEqual(lista(video(20, [0, 9, 19])), [0, 9, 19])
})

test('torn frames that alternate with good ones do not make the good ones look torn', () => {
  assert.deepEqual(lista(video(20, [5, 7, 9, 11])), [5, 7, 9, 11])
})

test('a layout that really repeats for a while is part of the video, not a torn frame', () => {
  assert.deepEqual(lista(video(30, Array.from({ length: 15 }, (_, i) => 10 + i))), [])
})

test('a slide between a light and a dark half is not a mosaic, although a small shift hardly changes it', () => {
  const mitades = (f) => Uint8Array.from({ length: LADO * LADO }, (_, i) => (Math.floor(i / LADO) > 62 || i % LADO < 60 - f * 6 ? 20 : 235))
  const datos = Buffer.concat(Array.from({ length: 11 }, (_, f) => Buffer.from(mitades(f))))
  assert.equal(esMosaico(mitades(8)), false)
  assert.deepEqual(lista({ fps: 30, n: 11, datos }), [])
})

test('a white flash with a caption is not a mosaic', () => {
  assert.equal(esMosaico(Uint8Array.from({ length: LADO * LADO }, (_, i) => (Math.floor(i / LADO) >= 72 && Math.floor(i / LADO) < 77 && i % LADO > 30 && i % LADO < 66 ? 120 : 252))), false)
})

test('a torn frame is found while a white flash fades, where its neighbours differ from each other', () => {
  const blanco = [0, 0, 0, 0, 1, 0.8, 0.6, 0.45, 0.2, 0, 0, 0]
  const fundir = (g, k) => Uint8Array.from(g, (v) => v * (1 - k) + 252 * k)
  const datos = Buffer.concat(blanco.map((k, f) => Buffer.from(fundir(f === 7 ? mosaico(escena(f)) : escena(f), k))))
  assert.ok(lista({ fps: 30, n: blanco.length, datos }).includes(7))
})

test('the repair renders only the torn frames again, first one included, and leaves the clip clean', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'rotos-'))
  try {
    const crudo = (f, roto) => Buffer.from(roto ? mosaico(escena(f)) : escena(f))
    const seg = join(dir, 'seg.mp4')
    execFileSync(ffmpegBin(), ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${LADO}x${LADO}`, '-r', '30', '-i', '-', '-c:v', 'libx264', '-crf', '12', '-pix_fmt', 'yuv420p', seg],
      { input: Buffer.concat(Array.from({ length: 12 }, (_, f) => crudo(f, f === 0 || f === 6))) })
    const pedidos = []
    const r = await repararCuadrosRotos({ video: seg, trabajo: dir, renderCuadro: async (f, png) => {
      pedidos.push(f)
      execFileSync(ffmpegBin(), ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${LADO}x${LADO}`, '-i', '-', '-frames:v', '1', png], { input: crudo(f, false) })
    } })
    assert.deepEqual(pedidos, [0, 6])
    assert.deepEqual(r, { reparados: [0, 6], sinArreglo: [] })
    const m = leerCuadros(seg)
    assert.equal(m.n, 12)
    assert.deepEqual(cuadrosRotos(m), [])
  } finally { await fs.rm(dir, { recursive: true, force: true }) }
})

test('a one-frame flash that the composition really draws is left alone, without a warning', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'rotos-'))
  try {
    const crudo = (f) => Buffer.from(f === 5 ? new Uint8Array(LADO * LADO).fill(250) : escena(f))
    const seg = join(dir, 'seg.mp4')
    execFileSync(ffmpegBin(), ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${LADO}x${LADO}`, '-r', '30', '-i', '-', '-c:v', 'libx264', '-crf', '12', '-pix_fmt', 'yuv420p', seg],
      { input: Buffer.concat(Array.from({ length: 12 }, (_, f) => crudo(f))) })
    const pedidos = []
    const r = await repararCuadrosRotos({ video: seg, trabajo: dir, renderCuadro: async (f, png) => {
      pedidos.push(f)
      execFileSync(ffmpegBin(), ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${LADO}x${LADO}`, '-i', '-', '-frames:v', '1', png], { input: crudo(f) })
    } })
    assert.deepEqual(pedidos, [5])
    assert.deepEqual(r, { reparados: [], sinArreglo: [] })
  } finally { await fs.rm(dir, { recursive: true, force: true }) }
})

test('Cartoon 3D checks every new segment before keeping it', async () => {
  const montaje = await fs.readFile(new URL('../resources/motor/cartoon/montaje.mjs', import.meta.url), 'utf8')
  assert.match(montaje, /verificarSegmento:[\s\S]{0,120}repararCuadrosRotos\(/)
})
