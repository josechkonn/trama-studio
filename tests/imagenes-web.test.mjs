import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buscarImagenes, conImagenesWeb, crearManejadorImagenes, enYoutube, exigirPublica, guardarImagen, ordenar, traer } from '../resources/motor/imagenes-web.mjs'
import { resolverBinario } from '../resources/motor/plataforma.mjs'

const png = execFileSync(resolverBinario('ffmpeg'), ['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=300x200', '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'])
const publica = async (u) => u
const wiki = async (url) => {
  const u = new URL(url)
  if (u.pathname.endsWith('.png')) return new Response(png)
  if (u.hostname.startsWith('commons')) return new Response('no', { status: 503 })
  if (u.searchParams.get('list')) return Response.json({ query: { search: [{ title: 'Puffle' }] } })
  return Response.json({ query: { pages: { 1: { title: 'File:Blue Puffle.png', imageinfo: [{ url: 'https://x.test/BluePuffle.png', width: 900, height: 900, mime: 'image/png' }] }, 2: { title: 'File:Tiny Blue Puffle.png', imageinfo: [{ url: 'https://x.test/t.png', width: 60, height: 60, mime: 'image/png' }] } } } })
}

test('the original is found in its wiki; other sources that fail are only said', async () => {
  const r = await buscarImagenes({ consulta: 'Blue Puffle', wiki: 'clubpenguin' }, { fetchImpl: wiki, publica, bing: async () => [{ titulo: 'Best night clubs', url: 'https://x.test/club.jpg', fuente: 'Bing' }], youtube: async () => [] })
  assert.deepEqual(r.imagenes.map((i) => i.url), ['https://x.test/BluePuffle.png'])
  assert.match(r.avisos.join(), /Wikimedia no respondió/)
  await assert.rejects(buscarImagenes({ consulta: 'the' }, { fetchImpl: wiki, publica, youtube: async () => [] }), /nombre exacto/)
})

test('results that do not name the subject are dropped and repeated ones appear once', () => {
  const c = (titulo, url) => ({ titulo, url, fuente: 'Bing' })
  assert.deepEqual(ordenar([c('Night club party', 'https://a.test/1.jpg'), c('Club Penguin blue penguin', 'https://a.test/2.jpg'), c('Club Penguin blue penguin', 'https://a.test/2.jpg'), c('raro', 'https://a.test/%zz.jpg')], 'club penguin blue penguin').map((x) => x.url), ['https://a.test/2.jpg'])
})

test('private addresses are refused, also after a redirect', async () => {
  for (const u of ['http://127.0.0.1/x', 'http://192.168.1.1/', 'http://[::1]/', 'http://[::ffff:10.0.0.1]/', 'file:///etc/hosts', 'http://localhost/']) await assert.rejects(exigirPublica(u), undefined, u)
  await assert.rejects(traer('https://93.184.216.34/', { fetchImpl: async () => new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/' } }) }), /red privada/)
})

test('an image is saved inside the project and what is not an image is refused', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'img-')); t.after(() => rmSync(dir, { recursive: true, force: true }))
  assert.equal(await guardarImagen({ proyecto: dir, url: 'https://x.test/a.png', nombre: '../../Pingüino Azul' }, { fetchImpl: wiki, publica }), join('recursos', 'referencias', 'pinguino-azul.png'))
  assert.ok(existsSync(join(dir, 'recursos', 'referencias', 'pinguino-azul.png')))
  await assert.rejects(guardarImagen({ proyecto: dir, url: 'https://x.test/a', nombre: 'x' }, { fetchImpl: async () => new Response('<html>'), publica }), /no es una imagen/)
  const r = await crearManejadorImagenes({ proyecto: dir, op: { fetchImpl: wiki, publica, bing: async () => [], youtube: async () => [] } })('buscar_imagenes', { consulta: 'Blue Puffle', wiki: 'clubpenguin' })
  assert.match(r[0].text, /^1\. Blue Puffle/); assert.equal(r[1].type, 'image')
})

test('every project chat carries the search, internal jobs do not', () => {
  assert.deepEqual(conImagenesWeb({ projectId: 'proj_1', text: 'x' }, { proyecto: '/p' }).mcpExtra.map((m) => m.name), ['imagenes-web'])
  assert.equal(conImagenesWeb({ projectId: 'nicho' }, { proyecto: '/p' }).mcpExtra, undefined)
  assert.match(readFileSync(new URL('../server.mjs', import.meta.url), 'utf8'), /body=conImagenesWeb\(body/)
})

test('a place is also seen in the thumbnails of the videos that show it', async () => {
  const youtube = (c) => enYoutube(c, { correr: async (args) => { assert.ok(args.at(-1).endsWith(`:${c}`)); return { stdout: 'Club Penguin Igloo Tour!\thk9R0F97dDA\nCooking show\tRK3xdAW52t8\nroto\t../../x\n' } } })
  const r = await buscarImagenes({ consulta: 'Club Penguin igloo' }, { fetchImpl: wiki, publica, bing: async () => [], youtube })
  assert.deepEqual(r.imagenes.map((i) => [i.url, i.fuente]), [['https://i.ytimg.com/vi/hk9R0F97dDA/hqdefault.jpg', 'YouTube']])
})
