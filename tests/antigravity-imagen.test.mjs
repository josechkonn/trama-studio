import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hayAntigravity, mirarConAntigravity, pintarConAntigravity } from '../resources/motor/antigravity-imagen.mjs'
import { preguntarConImagenes } from '../resources/motor/vision.mjs'

const carpeta = (t) => { const d = mkdtempSync(join(tmpdir(), 'agy-')); t.after(() => rmSync(d, { recursive: true, force: true })); writeFileSync(join(d, 'a.png'), 'a'); writeFileSync(join(d, 'b.jpg'), 'b'); return d }

test('it is only used with a signed-in account', (t) => {
  const d = carpeta(t); assert.equal(hayAntigravity(d), false)
  mkdirSync(join(d, 'data', 'antigravity', 'antigravity-acp'), { recursive: true }); writeFileSync(join(d, 'data', 'antigravity', 'antigravity-acp', 'acp_token.json'), '{}')
  assert.equal(hayAntigravity(d), true)
  rmSync(join(d, 'data', 'antigravity', 'antigravity-acp', 'acp_token.json')); assert.equal(hayAntigravity(d), false)
  writeFileSync(join(d, 'data', 'antigravity', 'cuentas.json'), JSON.stringify({ cuentas: [{ email: 'a', token: {} }] })); assert.equal(hayAntigravity(d), true)
})

test('painting gives it the pictures in order and says why when there is none', async (t) => {
  const d = carpeta(t), imagenes = [join(d, 'a.png'), join(d, 'b.jpg')]
  let pedido
  const f = await pintarConAntigravity({ prompt: 'an igloo', imagenes, dir: d, sesion: async (p) => { pedido = p; assert.deepEqual(readdirSync(p.cwd).sort(), ['picture-1.png', 'picture-2.jpg']); writeFileSync(join(p.cwd, 'clave.png'), 'x'); return { chatText: 'ok' } } })
  assert.ok(existsSync(f)); assert.deepEqual(pedido.images, imagenes); assert.match(pedido.userPrompt, /Picture 1 is .*picture-1\.png; Picture 2 is .*picture-2\.jpg[\s\S]*an igloo/)
  await assert.rejects(pintarConAntigravity({ prompt: 'x', imagenes, dir: d, sesion: async () => ({ chatText: 'No image quota left.' }) }), /no dejó la imagen\. No image quota left/)
})

test('a question about pictures reaches Antigravity when Google and Codex cannot answer', async (t) => {
  const d = carpeta(t), base = { imagenes: [join(d, 'a.png')], texto: '¿Es fiel?', apiKey: 'test', fetchImpl: async () => new Response('', { status: 429 }), codex: 'codex', pedirACodex: async () => { throw new Error('usage limit') } }
  assert.deepEqual(await preguntarConImagenes({ ...base, antigravity: true, pedirAAntigravity: (p) => mirarConAntigravity({ ...p, sesion: async () => ({ chatText: 'Claro: {"fiel":true}' }) }) }), { fiel: true })
  await assert.rejects(preguntarConImagenes({ ...base, antigravity: false, pedirAAntigravity: () => assert.fail() }), /429[\s\S]*usage limit/)
})

test('when an account reaches its limit it goes on with the next one, once for everybody painting', async (t) => {
  const d = carpeta(t), usadas = [], cuentas = { activa: 'a', agotadas: [], async listarCuentas() { return { activa: this.activa } }, marcarAgotada(c) { this.agotadas.push(c) }, siguienteDisponible(no) { const c = ['a', 'b'].find((x) => !no.includes(x) && !this.agotadas.includes(x)); return c ? { email: c } : null }, async seleccionarCuenta(c) { this.activa = c } }
  const sesion = async () => { const c = cuentas.activa; usadas.push(c); await new Promise((r) => setTimeout(r, 5)); if (c === 'a') throw new Error('Cuota agotada (Error 429 RESOURCE_EXHAUSTED)'); return { chatText: '{"fiel":true}' } }
  const mira = () => mirarConAntigravity({ imagenes: [join(d, 'a.png')], texto: '?', sesion, cuentas })
  assert.deepEqual(await Promise.all([mira(), mira()]), ['{"fiel":true}', '{"fiel":true}'])
  assert.deepEqual(usadas, ['a', 'a', 'b', 'b']); assert.deepEqual(cuentas.agotadas, ['a'])
  cuentas.agotadas.push('b'); cuentas.activa = 'a'
  await assert.rejects(mira(), /429/)
  cuentas.agotadas = []; cuentas.activa = 'a'
  assert.equal(await mirarConAntigravity({ imagenes: [], texto: '?', cuentas, sesion: async () => { if (cuentas.activa === 'a') throw new Error('Your current account is not eligible for Antigravity. Verify your account'); return { chatText: 'ok' } } }), 'ok')
  await assert.rejects(mirarConAntigravity({ imagenes: [], texto: '?', cuentas: { listarCuentas: () => assert.fail() }, sesion: async () => { throw new Error('otra cosa') } }), /otra cosa/)
})
