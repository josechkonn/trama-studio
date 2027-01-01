import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crearMiniatura, idearMiniatura, promptDeMiniatura, registrarMiniatura } from '../resources/motor/miniatura-youtube.mjs'
import { resolverBinario } from '../resources/motor/plataforma.mjs'

const carpeta = (t) => { const d = realpathSync(mkdtempSync(join(tmpdir(), 'mini-'))); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
const ff = (...a) => execFileSync(resolverBinario('ffmpeg'), ['-v', 'error', '-y', ...a])
const video = (d, s) => { const f = join(d, 'video.mp4'); ff('-f', 'lavfi', '-t', '2', '-i', `testsrc2=s=${s}:r=12`, '-pix_fmt', 'yuv420p', f); return f }
const medida = (f) => execFileSync(resolverBinario('ffprobe'), ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f]).toString().trim()
const responde = (texto, status = 200) => async () => ({ ok: status === 200, status, json: async () => ({ candidates: [{ content: { parts: [{ text: texto }] } }] }) })
const IDEA = '```json\n{"titular":"¿Siguen aquí?","destacado":"aquí","cuadros":[4,1,99],"escena":"A sad penguin"}\n```'

test('a vertical video gets both thumbnails, painted from the chosen frames and the original characters', async (t) => {
  const d = carpeta(t), v = video(d, '180x320'), original = join(d, 'original.png'), pedidos = []
  ff('-f', 'lavfi', '-i', 'color=blue:s=64x64', '-frames:v', '1', original)
  const r = await crearMiniatura({
    video: v, titulo: 'Te dije que volvía en 5 minutos', originales: [{ quien: 'the penguin', imagen: original }], apiKey: 'k', codex: 'codex', fetchImpl: responde(IDEA),
    conCodex: async ({ prompt, imagenes, dir }) => { pedidos.push({ prompt, imagenes }); const f = join(dir, 'clave.png'); ff('-f', 'lavfi', '-i', 'testsrc2=s=1536x1024', '-frames:v', '1', f); return f }
  })
  assert.equal(r.titular, '¿Siguen aquí?'); assert.equal(r.pintada, true); assert.deepEqual(r.avisos, [])
  assert.equal(medida(r.archivos.horizontal), '1280,720'); assert.equal(medida(r.archivos.vertical), '1080,1920')
  assert.ok(statSync(r.archivos.horizontal).size < 2_000_000)
  assert.equal(pedidos.length, 2)
  for (const p of pedidos) { assert.equal(p.imagenes[0], original); assert.match(p.imagenes[1], /cuadro4/); assert.equal(p.imagenes.length, 3); assert.match(p.prompt, /A sad penguin/); assert.match(p.prompt, /No text/) }
})

test('without an image model the thumbnail is still made, and says why', async (t) => {
  const d = carpeta(t)
  const r = await crearMiniatura({ video: video(d, '320x180'), titulo: 'Cómo funciona el motor', codex: null, antigravity: false, apiKey: '' })
  assert.deepEqual(Object.keys(r.archivos), ['horizontal']); assert.ok(existsSync(r.archivos.horizontal))
  assert.equal(r.pintada, false); assert.match(r.avisos.join(), /cuadro del video[\s\S]*título del video/)
})

test('a broken answer falls back to the title', async (t) => {
  const f = join(carpeta(t), 'a.jpg'); writeFileSync(f, 'x')
  for (const fetchImpl of [responde('nada'), responde('', 500), async () => { throw new Error('red') }]) {
    const i = await idearMiniatura({ cuadros: Array(6).fill(f), titulo: 'Te dije que volvía en 5 minutos', apiKey: 'k', codex: null, fetchImpl })
    assert.equal(i.titular, 'Te dije que volvía'); assert.ok(i.cuadros.length); assert.match(i.aviso, /No pude pensar/)
  }
  let n = 0
  const segundo = await idearMiniatura({ cuadros: Array(6).fill(f), titulo: 'X', apiKey: 'k', codex: null, fetchImpl: async () => (n++ ? responde(IDEA)() : responde('', 404)()) })
  assert.equal(segundo.titular, '¿Siguen aquí?'); assert.equal(segundo.aviso, undefined)
  assert.match(promptDeMiniatura({ idea: { escena: '' }, titulo: 'X', vertical: true, cuadros: 1 }), /9:16[\s\S]*«X»/)
})

test('the endpoint only takes videos of the workspace, and does not repeat a job in progress', async (t) => {
  const d = carpeta(t), raiz = join(d, 'w'); mkdirSync(raiz); writeFileSync(join(raiz, 'video.mp4'), ''); writeFileSync(join(d, 'fuera.mp4'), '')
  let ruta, veces = 0
  registrarMiniatura({ post: (_, f) => { ruta = f } }, { obtenerApiKey: () => '', raiz: () => raiz, crear: async () => { veces++; await new Promise((ok) => setTimeout(ok, 50)); return { titular: 'a' } } })
  const pide = async (body) => { let r; await ruta({ body }, { json: (x) => { r = x } }); return r }
  assert.equal((await pide({ videoPath: join(d, 'fuera.mp4') })).success, false)
  assert.equal((await pide({ videoPath: join(raiz, '..', 'fuera.mp4') })).success, false)
  const [a, b] = await Promise.all([pide({ videoPath: join(raiz, 'video.mp4') }), pide({ videoPath: join(raiz, 'video.mp4') })])
  assert.ok(a.success && b.success); assert.equal(veces, 1)
})

test('the punctuation around the highlighted word stays in its block', async () => {
  const { htmlMiniatura } = await import('../resources/motor/miniatura.mjs')
  const de = (titulo, destacado) => /<b class="d">(.*?)<\/b>/.exec(htmlMiniatura({ titulo, destacado, imagen: 'x' }))[1]
  assert.equal(de('¿Aún me esperaban?', 'esperaban'), 'esperaban?'); assert.equal(de('¿Siguen aquí?', '¿siguen'), '¿Siguen'); assert.equal(de('Volví por ti', 'ti'), 'ti')
})

test('the thumbnail opens with the browser TRAMA already has, also on a computer without Chrome', async (t) => {
  const { chromium } = await import('playwright-core')
  const { pintarMiniatura } = await import('../resources/motor/miniatura.mjs')
  const antes = process.env.TRAMA_CHROME, pedidos = []
  process.env.TRAMA_CHROME = process.execPath
  t.after(() => { if (antes === undefined) delete process.env.TRAMA_CHROME; else process.env.TRAMA_CHROME = antes })
  t.mock.method(chromium, 'launch', async (o) => { pedidos.push(o); throw new Error("Executable doesn't exist") })
  await assert.rejects(pintarMiniatura({ salida: 'x.png', titulo: 'HOLA' }), /Google Chrome/)
  assert.equal(pedidos[0].executablePath, process.execPath)
})
