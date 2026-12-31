import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CAPAS, LUZ_REAL, medirLuz, revisarLuz, textoDeLuz, revisarFuente, tenirFuente } from '../resources/motor/luz.mjs'
import { promptDe, filtroDeImagen } from '../resources/motor/cine/montaje.mjs'
import { promptDeClave } from '../resources/motor/cine/claves.mjs'
import { pendientesDe, revisarSecuencia, lineaDeTiempo } from '../resources/motor/cine/secuencia.mjs'
import { resolverBinario } from '../resources/motor/plataforma.mjs'

const LUZ = { contraste: 'alto', ...Object.fromEntries(CAPAS.map(([k]) => [k, `the ${k} light`])) }
const plan = (extra = {}) => ({ look: 'film', reparto: 'a man', claves: [{ id: 'k1', descripcion: 'a room' }], tomas: [{ id: 'T1', desde: 'k1', tramos: [{ id: 'a', segundos: 5, prompt: 'he walks' }] }], ...extra })
const paso = (p) => ({ id: 'a', segundos: 5, prompt: 'he walks', desde: 'k1', dice: [], modelo: 'omni', ...p })

test('every layer reaches the text in building order, key light before fill', () => {
  const t = textoDeLuz(LUZ), sitios = CAPAS.map(([k]) => t.indexOf(`the ${k} light`))
  assert.ok(sitios.every((n) => n >= 0)); assert.deepEqual(sitios, [...sitios].sort((a, b) => a - b))
  assert.match(t, /5:1/); assert.equal(textoDeLuz(undefined), '')
  assert.doesNotMatch(textoDeLuz({ ...LUZ, contraluz: 'no: overcast day' }), /Rim light/)
})

test('a plan without light warns, and an incomplete one says which layers are missing', () => {
  assert.match(revisarLuz(plan()).avisos.join(), /iluminacion/)
  const { errores } = revisarLuz(plan({ iluminacion: { ...LUZ, relleno: '', contraste: 'mucho' } }))
  assert.match(errores.join(), /relleno/); assert.match(errores.join(), /contraste/)
  assert.deepEqual(revisarLuz(plan({ iluminacion: LUZ })), { errores: [], avisos: [] })
  assert.match(revisarSecuencia(plan({ iluminacion: 'dark' })).errores.join(), /iluminacion/)
})

test('the same light goes to the painted image and to the clip, with what changes in each', () => {
  const p = plan({ iluminacion: LUZ }); p.claves[0].luz = 'only the fire is on'
  const imagen = promptDeClave({ plan: p, clave: 'k1', referencias: 0 }), clip = promptDe(p, paso({ luz: 'the door opens and warm light sweeps in' }))
  for (const t of [imagen, clip]) assert.ok(t.includes('the principal light') && t.includes('the relleno light'))
  for (const t of [imagen, clip]) assert.match(t, /Never add a window/)
  assert.match(imagen, /wins over the layers above: only the fire is on/); assert.match(clip, /warm light sweeps in/)
  assert.ok(promptDe(p, paso({ prompt: 'x'.repeat(4500) })).includes('the principal light'))
})

test('a new light makes the clips again; plans without it keep their paid clips', () => {
  const firma = (p) => pendientesDe(p)[0].firma
  assert.notEqual(firma(plan()), firma(plan({ iluminacion: LUZ })))
  assert.notEqual(firma(plan({ iluminacion: LUZ })), firma(plan({ iluminacion: { ...LUZ, relleno: 'none' } })))
  assert.equal(firma(plan()), firma(plan({ iluminacion: undefined })))
})

test('the edit does not brighten a scene that was lit dark on purpose', () => {
  const gamma = (p) => Number(/gamma=([\d.]+)/.exec(filtroDeImagen(p, lineaDeTiempo(p, () => 120), { luz: 45 }))[1])
  assert.ok(gamma(plan()) > 1); assert.equal(gamma(plan({ iluminacion: LUZ })), 1)
})

test('a flat picture is told apart from one with real shadows', async (t) => {
  const d = mkdtempSync(join(tmpdir(), 'luz-')); t.after(() => rmSync(d, { recursive: true, force: true }))
  const foto = (n, f) => { execFileSync(resolverBinario('ffmpeg'), ['-nostdin', '-v', 'error', '-y', '-f', 'lavfi', '-i', f, '-frames:v', '1', join(d, n)]); return join(d, n) }
  const plana = await medirLuz(foto('a.png', 'color=gray:s=90x160'), LUZ), honda = await medirLuz(foto('b.png', 'color=black:s=90x160,geq=lum=16+Y:cb=128:cr=128'), LUZ)
  assert.match(plana.aviso, /plana/); assert.equal(honda.aviso, ''); assert.ok(honda.sombras < plana.sombras)
  assert.equal((await medirLuz(join(d, 'a.png'), undefined)).aviso, '')
  const oscura = await medirLuz(foto('c.png', 'color=0x181818:s=90x160'), LUZ); assert.match(oscura.aviso, /demasiado oscura/)
  assert.match(LUZ_REAL, /faces, hands and characters bright and clear/)
})
test('the rules describe light, not engine names', () => { assert.doesNotMatch(LUZ_REAL, /unreal|8k|octane/i) })

test('a style that asks Flow for a real shot sends its light in layers too', async (t) => {
  const { crearManejadorOmni } = await import('../resources/motor/omni/mcp.mjs'), pedidos = [], antes = globalThis.fetch
  t.after(() => { globalThis.fetch = antes }); globalThis.fetch = async (u, o) => { pedidos.push(JSON.parse(o.body)); return new Response(JSON.stringify({ success: false, error: 'fin' })) }
  const m = crearManejadorOmni({ url: 'http://x', proyecto: '/p' }), pide = async (a) => m.call('generar_escena_omni', { segundos: 5, ...a })
  await pide({ prompt: 'a fox', iluminacion: LUZ }).catch(() => {}); await pide({ prompt: 'a flat icon' }).catch(() => {})
  assert.match(pedidos[0].prompt, /^a fox[\s\S]*the principal light/); assert.equal(pedidos[0].iluminacion, undefined); assert.equal(pedidos[1].prompt, 'a flat icon')
  await assert.rejects(pide({ prompt: 'a fox', iluminacion: { contraste: 'alto' } }), /principal/)
  assert.equal(pedidos.length, 2)
})
test('relighting keeps the painted frame and changes only its light', () => {
  const p = plan({ iluminacion: LUZ }), pide = (o) => promptDeClave({ plan: p, clave: 'k1', referencias: 0, sobre: true, ...o })
  assert.match(pide({ reiluminar: true }), /RELIGHT[\s\S]*the principal light/); assert.doesNotMatch(pide({ reiluminar: true }), /the framing, the light, the set/)
  assert.doesNotMatch(pide({}), /the principal light/)
})
test('a clip says what changes in its light, and that change makes it again', () => {
  const p = plan({ iluminacion: LUZ }), q = structuredClone(p); q.tomas[0].tramos[0].luz = 'the fire dies'
  assert.notEqual(pendientesDe(p)[0].firma, pendientesDe(q)[0].firma); assert.match(promptDe(q, pendientesDe(q)[0]), /the fire dies/)
})

test('a visible source tints what is near it and leaves the far side cool, without darkening the picture', async (t) => {
  const d = mkdtempSync(join(tmpdir(), 'trama-fuente-')); t.after(() => rmSync(d, { recursive: true, force: true }))
  const f = join(d, 'a.png'), ff = resolverBinario('ffmpeg')
  execFileSync(ff, ['-v', 'error', '-f', 'lavfi', '-i', 'color=0x707070:s=90x160', '-frames:v', '1', f])
  await tenirFuente(f, { x: 0.9, y: 0.5, alcance: 0.4 })
  const px = execFileSync(ff, ['-v', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']), en = (x, y) => [...px.subarray((y * 90 + x) * 3, (y * 90 + x) * 3 + 3)]
  assert.equal(px.length, 90 * 160 * 3)
  const cerca = en(81, 80), lejos = en(5, 80)
  assert.ok(cerca[0] > cerca[2] + 40, `near: ${cerca}`); assert.ok(lejos[2] >= lejos[0], `far: ${lejos}`); assert.ok(lejos[1] > 95, `far stays visible: ${lejos}`)
})

test('the position of the source is checked before painting', () => {
  assert.deepEqual(revisarFuente({ id: 'a' }), []); assert.deepEqual(revisarFuente({ id: 'a', fuente: { x: 0.9, y: 0.6, alcance: 0.6 } }), [])
  for (const fuente of [{ x: 90, y: 0.5, alcance: 0.5 }, { x: 0.5, y: 0.5 }, 'right', { x: 0.5, y: 0.5, alcance: 0.5, fuerza: 4 }]) assert.match(revisarFuente({ id: 'a', fuente })[0], /«a».*fuente/)
})
