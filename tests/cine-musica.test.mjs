import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { escucharMusica } from '../resources/motor/cine/escucha.mjs'
import { MELODIAS } from '../resources/motor/cine/melodia.mjs'
import { crearManejadorCine } from '../resources/motor/cine/mcp.mjs'
import { ANIMOS, revisarSecuencia } from '../resources/motor/cine/secuencia.mjs'
import { componer } from '../resources/motor/cine/sonido.mjs'
import { resolverBinario } from '../resources/motor/plataforma.mjs'

const plan = { look: 'x', reparto: 'x', voces: [], decorado: 'x', claves: [{ id: 'k', descripcion: 'x' }], tomas: [{ id: 'T', desde: 'k', tramos: [{ id: 'a', segundos: 4, prompt: 'x' }] }] }
const avisos = (extra) => revisarSecuencia({ ...plan, ...extra }).avisos.join(' ')

test('every mood sounds different, lasts the film, does not clip and closes softly', () => {
  assert.deepEqual(ANIMOS, ['tenso', ...Object.keys(MELODIAS)])
  const vistos = new Set()
  for (const animo of Object.keys(MELODIAS)) {
    const b = componer({ total: 9, animo, eventos: [{ t: 5, tipo: 'impacto' }] }), m = Array.from({ length: (b.length - 44) / 4 }, (_, i) => b.readInt16LE(44 + i * 4) / 32768)
    const rms = (a, z) => Math.sqrt(m.slice(a * 48000, z * 48000).reduce((s, v) => s + v * v, 0) / ((z - a) * 48000))
    assert.equal(m.length, 9 * 48000); assert.ok(m.reduce((x, v) => Math.max(x, Math.abs(v)), 0) < 0.97, animo)
    assert.ok(rms(2, 4) > 0.03, animo); assert.ok(rms(8.9, 9) < rms(2, 4) / 2, animo)
    vistos.add(b.subarray(44 + 2 * 192000, 44 + 2 * 192000 + 4000).toString('base64'))
  }
  assert.equal(vistos.size, Object.keys(MELODIAS).length)
})

test('the music needs a reason, and a known mood', () => {
  assert.match(avisos({}), /musicaPorque[\s\S]*animo/)
  assert.doesNotMatch(avisos({ animo: 'nostalgico', musicaPorque: 'like the reference' }), /musicaPorque|animo/)
  assert.match(revisarSecuencia({ ...plan, animo: 'rock' }).errores.join(), /nostalgico/)
  assert.match(revisarSecuencia({ ...plan, originales: [{ quien: 'x' }] }).errores.join(), /originales/)
})

test('the music of a reference is heard with the Google key, and only inside the project', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'oye-')); t.after(() => rmSync(dir, { recursive: true, force: true }))
  execFileSync(resolverBinario('ffmpeg'), ['-v', 'error', '-f', 'lavfi', '-i', 'sine=440:d=1', join(dir, 'ref.wav')]); writeFileSync(join(dir, 'x.json'), '{}')
  let pedido
  const fetchImpl = async (url, op) => { pedido = { url, op }; return Response.json({ candidates: [{ content: { parts: [{ text: 'piano lento' }] } }] }) }
  assert.equal(await escucharMusica({ carpeta: dir, archivo: 'ref.wav', apiKey: 'test', fetchImpl }), 'piano lento')
  assert.doesNotMatch(pedido.url, /test/); assert.equal(JSON.parse(pedido.op.body).contents[0].parts[0].inlineData.mimeType, 'audio/mp3')
  let veces = 0
  assert.equal(await escucharMusica({ carpeta: dir, archivo: 'ref.wav', apiKey: 'test', fetchImpl: async (...x) => (veces++ ? fetchImpl(...x) : new Response('gone', { status: 404 })) }), 'piano lento')
  await assert.rejects(escucharMusica({ carpeta: dir, archivo: 'x.json', apiKey: 'test', fetchImpl }), /no es un audio/)
  await assert.rejects(escucharMusica({ carpeta: dir, archivo: '../../etc/hosts', apiKey: 'test', fetchImpl }), /no es un audio/)
  await assert.rejects(escucharMusica({ carpeta: dir, archivo: 'ref.wav', apiKey: '' }), /Google AI Studio/)
  const m = crearManejadorCine({ url: 'http://x', proyecto: dir, fetchImpl: async () => Response.json({ success: true, texto: 'caja de música' }) })
  assert.equal(await m.call('escuchar_musica', { archivo: 'ref.wav' }), 'caja de música')
})
