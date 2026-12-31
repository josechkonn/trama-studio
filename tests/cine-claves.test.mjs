import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { dibujarGuia, pintarClave, pintarConCodex } from '../resources/motor/cine/claves.mjs'
import { crearManejadorCine } from '../resources/motor/cine/mcp.mjs'
import { buscarNavegador, resolverBinario } from '../resources/motor/plataforma.mjs'
import { buscarRuntime } from '../resources/motor/cartoon/proyecto.mjs'

const plan = { look: 'film look', reparto: 'a man', claves: [{ id: 'k1', descripcion: 'he falls' }], tomas: [{ id: 'T', desde: 'k1', tramos: [{ id: 'a', segundos: 4, prompt: 'falls' }] }] }
const pintura = (f) => execFileSync(resolverBinario('ffmpeg'), ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1000x1000', '-frames:v', '1', f])
function proyecto(t) {
  const dir = mkdtempSync(join(tmpdir(), 'clave-')); t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, 'cine', 'guias'), { recursive: true }); writeFileSync(join(dir, 'cine', 'secuencia.json'), JSON.stringify(plan)); return dir
}
const ancho = (f) => execFileSync(resolverBinario('ffprobe'), ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f], { encoding: 'utf8' }).trim()

test('a guide written with the pieces is drawn, and a broken one says why', { skip: !buscarNavegador() || !buscarRuntime() }, async (t) => {
  const dir = proyecto(t), guia = join(dir, 'cine', 'guias', 'k1.js')
  writeFileSync(guia, 'export default ({ persona, alas, mar, nubes, suelo, caja, encuadrar }) => { suelo(); mar({ y: -1 }); nubes({ cuantas: 3 }); caja({ pos: [2, 1, 0] }); persona({ pos: [0, 1, 0], brazoI: [0, -2, -0.4] }); alas({ pos: [0, 1.4, -0.4] }); encuadrar({ desde: [0, 1.2, 5], lente: 35 }) }')
  assert.equal(ancho(await dibujarGuia({ carpeta: dir, clave: 'k1', formato: 'vertical' })), '720,1280')
  writeFileSync(guia, 'export default ({ persona }) => { persona() }')
  await assert.rejects(dibujarGuia({ carpeta: dir, clave: 'k1' }), /encuadrar/)
})

test('a key image is painted over its guide, at the size of the clip, and the previous one is kept', async (t) => {
  const dir = proyecto(t)
  await assert.rejects(pintarClave({ carpeta: dir, clave: 'k1' }), /guía 3D/)
  pintura(join(dir, 'cine', 'guias', 'k1.png'))
  let pedido
  const conCodex = async (p) => { pedido = p; const f = join(p.dir, 'clave.png'); pintura(f); return f }
  const r = await pintarClave({ carpeta: dir, clave: 'k1', codex: 'codex', conCodex })
  assert.equal(ancho(join(dir, r.archivo)), '1280,720')
  assert.match(pedido.prompt, /block-out[\s\S]*a man[\s\S]*he falls[\s\S]*film look/)
  await pintarClave({ carpeta: dir, clave: 'k1', codex: 'codex', conCodex, referencias: ['cine/claves/k1.png'] })
  assert.equal(pedido.imagenes.length, 2); assert.equal(readdirSync(join(dir, 'cine', 'claves')).length, 2)
  await assert.rejects(pintarClave({ carpeta: dir, clave: 'k1', codex: 'codex', conCodex, referencias: ['../../etc/hosts'] }), /no es una imagen del proyecto/)
  await assert.rejects(pintarClave({ carpeta: dir, clave: '../k1', codex: 'codex', conCodex }), /letras/)
})

test('without Codex it paints with the Google key, and without either it says how to connect one', async (t) => {
  const dir = proyecto(t); pintura(join(dir, 'cine', 'guias', 'k1.png'))
  await assert.rejects(pintarClave({ carpeta: dir, clave: 'k1', codex: null, antigravity: false }), /ChatGPT.*Google AI Studio/)
  const conGemini = async (p) => { assert.equal(p.literal, true); pintura(p.salida); return { ruta: p.salida } }
  await pintarClave({ carpeta: dir, clave: 'k1', codex: 'codex', conCodex: async () => { throw new Error('sin sesión') }, antigravity: false, apiKey: 'test', conGemini })
  assert.ok(existsSync(join(dir, 'cine', 'claves', 'k1.png')))
})

test('the AI is told the price before anything is made', async (t) => {
  const dir = proyecto(t), m = crearManejadorCine({ url: '', proyecto: dir })
  assert.match(await m.call('revisar_secuencia'), /Falta la imagen de la clave «k1»/)
  mkdirSync(join(dir, 'cine', 'claves')); pintura(join(dir, 'cine', 'claves', 'k1.png'))
  assert.match(await m.call('revisar_secuencia'), /4\.0 s, 1 clips[\s\S]*12 créditos/)
})

test('the painted image reaches the AI small enough to be seen as an image', async (t) => {
  const dir = proyecto(t); mkdirSync(join(dir, 'cine', 'claves'))
  const f = join(dir, 'cine', 'claves', 'k1.png')
  execFileSync(resolverBinario('ffmpeg'), ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1280x720,noise=alls=20', '-frames:v', '1', f])
  const m = crearManejadorCine({ url: 'http://x', proyecto: dir, fetchImpl: async () => ({ json: async () => ({ success: true, archivo: 'cine/claves/k1.png', avisos: [] }) }) })
  const [, img] = await m.call('pintar_clave', { clave: 'k1' })
  assert.equal(img.mimeType, 'image/jpeg'); assert.ok(img.data.length < 300_000, `${img.data.length}`)
})

test('the original of a known character goes in every painting, before the keys already painted', async (t) => {
  const dir = proyecto(t); pintura(join(dir, 'cine', 'guias', 'k1.png')); pintura(join(dir, 'original.png')); pintura(join(dir, 'otra.png'))
  writeFileSync(join(dir, 'cine', 'secuencia.json'), JSON.stringify({ ...plan, originales: [{ quien: 'the blue penguin', imagen: 'original.png' }] }))
  let pedido
  const conCodex = async (p) => { pedido = p; const f = join(p.dir, 'clave.png'); pintura(f); return f }
  await pintarClave({ carpeta: dir, clave: 'k1', codex: 'codex', conCodex, referencias: ['otra.png', 'original.png'] })
  assert.deepEqual(pedido.imagenes.map((f) => basename(f)), ['k1.png', 'original.png', 'otra.png'])
  assert.match(pedido.prompt, /Picture 2 is the ORIGINAL design of the blue penguin[\s\S]*The last picture shows the same film/)
  writeFileSync(join(dir, 'cine', 'secuencia.json'), JSON.stringify({ ...plan, originales: [{ quien: 'x', imagen: '../../etc/hosts' }] }))
  await assert.rejects(pintarClave({ carpeta: dir, clave: 'k1', codex: 'codex', conCodex }), /no es una imagen del proyecto/)
})

test('a key can be painted over a real frame of the film, without a guide', async (t) => {
  const dir = proyecto(t), cuadro = join(dir, 'cine', 'cuadros', 'a_fin.png'); mkdirSync(join(dir, 'cine', 'cuadros'), { recursive: true }); pintura(cuadro)
  let pedido
  const conCodex = async (p) => { pedido = p; const f = join(p.dir, 'clave.png'); pintura(f); return f }
  await pintarClave({ carpeta: dir, clave: 'k1', codex: 'codex', conCodex, sobre: 'cine/cuadros/a_fin.png' })
  assert.match(pedido.imagenes[0], /a_fin\.png$/); assert.match(pedido.prompt, /real frame of the film\. EDIT it/); assert.doesNotMatch(pedido.prompt, /block-out|Replace the blocks/)
  await assert.rejects(pintarClave({ carpeta: dir, clave: 'k1', codex: 'codex', conCodex, sobre: '../../etc/hosts' }), /no es una imagen del proyecto/)
})

test('a known place has its own original: it goes after the characters and is copied as a place', async (t) => {
  const dir = proyecto(t); pintura(join(dir, 'cine', 'guias', 'k1.png')); for (const f of ['iglu.png', 'original.png', 'otra.png']) pintura(join(dir, f))
  writeFileSync(join(dir, 'cine', 'secuencia.json'), JSON.stringify({ ...plan, originales: [{ quien: 'the classic igloo', imagen: 'iglu.png', tipo: 'lugar' }, { quien: 'the blue penguin', imagen: 'original.png' }] }))
  let pedido
  const conCodex = async (p) => { pedido = p; const f = join(p.dir, 'clave.png'); pintura(f); return f }
  await pintarClave({ carpeta: dir, clave: 'k1', codex: 'codex', conCodex, referencias: ['otra.png'] })
  assert.deepEqual(pedido.imagenes.map((f) => basename(f)), ['k1.png', 'original.png', 'iglu.png', 'otra.png'])
  assert.match(pedido.prompt, /Picture 2 is the ORIGINAL design of the blue penguin/)
  const lugar = pedido.prompt.split('\n').find((l) => l.startsWith('Picture 3'))
  assert.match(lugar, /REAL LOOK of the classic igloo[\s\S]*architecture/); assert.doesNotMatch(lugar, /beak/)
})

test('when Codex leaves no picture, its own words say why', { skip: process.platform === 'win32' && 'the fake Codex is a shell script' }, async (t) => {
  const dir = proyecto(t), bin = join(dir, 'codex-falso'); writeFileSync(bin, '#!/bin/sh\ncat > /dev/null\necho "I hit the image limit of your plan."\necho "tokens used" >&2\necho "57,810" >&2\n', { mode: 0o755 })
  await assert.rejects(pintarConCodex({ bin, prompt: 'x', imagenes: [], dir }), /no dejó la imagen\. I hit the image limit/)
})

test('the painter takes five pictures at most: the ones of the same kind share a sheet and the prompt says where each is', async (t) => {
  const dir = proyecto(t); pintura(join(dir, 'cine', 'guias', 'k1.png')); for (const f of ['a.png', 'b.png', 'c.png', 'iglu.png', 'cama.png', 'x.png', 'y.png']) pintura(join(dir, f))
  const con = async (originales, referencias) => {
    writeFileSync(join(dir, 'cine', 'secuencia.json'), JSON.stringify({ ...plan, originales })); let pedido
    await pintarClave({ carpeta: dir, clave: 'k1', codex: 'codex', referencias, conCodex: async (p) => { assert.ok(p.imagenes.every((f) => existsSync(f))); pedido = p; const f = join(p.dir, 'clave.png'); pintura(f); return f } })
    return pedido
  }
  const lugar = { quien: 'the igloo', imagen: 'iglu.png', tipo: 'lugar' }, cama = { quien: 'the bed', imagen: 'cama.png', tipo: 'objeto' }, quien = (n) => ({ quien: `hero ${n}`, imagen: `${n}.png` })
  const uno = await con([quien('a'), quien('b'), lugar, cama], ['x.png'])
  assert.equal(uno.imagenes.length, 5)
  assert.match(uno.prompt, /Picture 3 is the ORIGINAL design of hero b/); assert.match(uno.prompt, /Picture 4, number 1 from the left, is the REAL LOOK of the igloo/); assert.match(uno.prompt, /Picture 4, number 2 from the left, is the REAL LOOK of the bed/); assert.match(uno.prompt, /The last picture shows the same film/)
  const todo = await con([quien('a'), quien('b'), quien('c'), lugar, cama], ['x.png', 'y.png'])
  assert.ok(todo.imagenes.length <= 5); assert.match(todo.prompt, /Picture 2, number 3 from the left, is the ORIGINAL design of hero c/); assert.match(todo.prompt, /The last picture shows 2 frames, side by side, of the same film/)
})

test('Antigravity paints when Codex has reached its limit, before the paid key', async (t) => {
  const dir = proyecto(t); pintura(join(dir, 'cine', 'guias', 'k1.png'))
  const r = await pintarClave({ carpeta: dir, clave: 'k1', codex: 'codex', conCodex: async () => { throw new Error('usage limit') }, antigravity: true, conAntigravity: async (p) => { const f = join(p.dir, 'agy.png'); pintura(f); return f }, apiKey: 'test', conGemini: () => assert.fail() })
  assert.equal(r.archivo, join('cine', 'claves', 'k1.png')); assert.match(r.avisos.join(), /usage limit/)
})
