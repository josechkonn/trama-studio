// Cartoon 3D: captions asked in the chat, and chat edits that reach the short's files.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { aplicarPedidoSubtitulos, leerSubtitulos, pedidoDeSubtitulos } from '../resources/motor/cartoon/subtitulos.mjs'
import { aplicarCambioCartoon } from '../resources/motor/cartoon/edicion.mjs'
import { buscarRuntime, prepararCarpeta, PLANTILLA } from '../resources/motor/cartoon/proyecto.mjs'

const carpetaDe = async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'cartoon-sub-'))
  await fs.mkdir(join(dir, 'cartoon'))
  await fs.writeFile(join(dir, 'cartoon', 'story.ts'), 'original')
  return dir
}

test('chat requests about captions are understood without an AI turn', () => {
  for (const [t, cambio] of [
    ['añádele subtítulos', { activo: true }],
    ['Ponle subtitulos por favor', { activo: true }],
    ['quiero que tenga subtítulos amarillos y grandes', { activo: true, color: '#FFD23F', tamano: 'grande' }],
    ['pon los subtítulos arriba, en blanco y con la palabra en verde', { activo: true, posicion: 'arriba', color: '#FFFFFF', destacado: '#6FE08A' }],
    ['quita los subtítulos', { activo: false }],
    ['Déjalo sin subtítulos', { activo: false }]
  ]) assert.deepEqual(pedidoDeSubtitulos(t), { cambio, solo: true }, t)
  const mixto = pedidoDeSubtitulos('quita la nube de la escena 2 y ponle subtítulos')
  assert.deepEqual(mixto, { cambio: { activo: true }, solo: false })
  assert.equal(pedidoDeSubtitulos('añádele subtítulos y más detalle al fondo').solo, false)
  assert.deepEqual(pedidoDeSubtitulos('haz las escenas más ricas'), { cambio: null, solo: false })
})

test('a captions-only change skips the AI; any other change runs it; a failure restores the short', async () => {
  const dir = await carpetaDe()
  try {
    let ediciones = 0
    const editar = async () => { ediciones++; await fs.writeFile(join(dir, 'cartoon', 'story.ts'), 'cambiado') }
    assert.equal(await aplicarCambioCartoon({ carpeta: dir, notas: ['añádele subtítulos'], editar, preparar: async () => 'ok' }), 'ok')
    assert.equal(ediciones, 0)
    assert.equal(leerSubtitulos(dir).activo, true)

    await assert.rejects(aplicarCambioCartoon({ carpeta: dir, notas: ['más casas al fondo'], editar, preparar: async () => { throw new Error('no monta') } }), /no monta/)
    assert.equal(ediciones, 1)
    assert.equal(await fs.readFile(join(dir, 'cartoon', 'story.ts'), 'utf8'), 'original')

    await aplicarCambioCartoon({ carpeta: dir, notas: ['más casas al fondo'], editar, preparar: async () => 'ok' })
    assert.equal(await fs.readFile(join(dir, 'cartoon', 'story.ts'), 'utf8'), 'cambiado')
    assert.equal(leerSubtitulos(dir).activo, true)
    assert.equal(existsSync(join(dir, '.cartoon-antes')), false)
    aplicarPedidoSubtitulos(dir, ['quita los subtítulos'])
    assert.equal(leerSubtitulos(dir).activo, false)
  } finally { await fs.rm(dir, { recursive: true, force: true }) }
})

test('the project carries the engine entry and captions even over an old copy of the template', async () => {
  const dir = await carpetaDe()
  try {
    await fs.writeFile(join(dir, 'cartoon', 'index.tsx'), 'vieja')
    const { src, publico } = await prepararCarpeta({ dir: join(dir, 'p'), fuente: join(dir, 'cartoon'), words: [{ w: 'hola', s: 0, e: 1 }], total: 1, subtitulos: { activo: true, tamano: 'enorme' } })
    assert.equal(await fs.readFile(join(src, 'index.tsx'), 'utf8'), await fs.readFile(join(PLANTILLA, 'index.tsx'), 'utf8'))
    assert.deepEqual(JSON.parse(await fs.readFile(join(src, 'datos', 'subtitulos.json'), 'utf8')), { activo: true, color: '#FFFFFF', destacado: '#FFD23F', posicion: 'abajo', tamano: 'normal' })
    assert.ok(existsSync(join(publico, 'fuentes', 'Poppins-ExtraBold.ttf')))
  } finally { await fs.rm(dir, { recursive: true, force: true }) }
})

test('captions split at pauses and punctuation, never overlap and keep every word', { skip: !buscarRuntime() && 'no video runtime' }, async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'rotulos-'))
  try {
    const esbuild = createRequire(join(buscarRuntime(), 'package.json'))('esbuild')
    await esbuild.build({ entryPoints: [join(PLANTILLA, 'rotulos.ts')], format: 'esm', outfile: join(dir, 'r.mjs') })
    const { rotulos, visible } = await import(pathToFileURL(join(dir, 'r.mjs')).href)
    const texto = '¿Un motor imposible? Tesla lo dibujó en la arena, sin planos. Extraordinariamente electromagnético funcionó'.split(' ')
    const palabras = texto.map((w, i) => ({ w, s: i * 0.4, e: i * 0.4 + 0.35 }))
    const r = rotulos(palabras, false, 8)
    assert.deepEqual(r.flatMap((x) => x.palabras.map((p) => p.w)), texto)
    assert.deepEqual(r[0].palabras.map((p) => p.w), ['¿Un', 'motor', 'imposible?'])
    for (let i = 1; i < r.length; i++) assert.ok(r[i].desde >= r[i - 1].hasta)
    assert.ok(r.every((x) => x.palabras.length <= 4))
    assert.equal(visible('planos.'), 'planos')
  } finally { await fs.rm(dir, { recursive: true, force: true }) }
})
