import test from 'node:test'
import assert from 'node:assert/strict'
import { anclar, planRetiempo } from '../resources/motor/tutorial-web/montaje.mjs'
import { partirTexto } from '../voz-aistudio.mjs'

const voz = (texto, desde = 0, paso = 0.4) => texto.split(/\s+/).map((t, i) => ({ text: t, start: desde + i * paso, end: desde + i * paso + 0.3 }))

test('cada paso cae en el segundo en que la voz dice su ancla', () => {
  const escenas = [
    { locucion: 'Abre la web y mira el buscador de arriba', pasos: [{ accion: 'mover', selector: 'input', ancla: 'buscador' }] },
    { locucion: 'Ahora pulsa Guardar cambios para terminar', pasos: [{ accion: 'clic', texto: 'Guardar', ancla: 'Guardar cambios' }] }
  ]
  const words = [...voz(escenas[0].locucion), ...voz(escenas[1].locucion, 4.2)]
  const { escenas: e } = anclar(escenas, words, 7)
  assert.equal(e[0].inicio, 0)
  assert.ok(Math.abs(e[0].pasos[0].t - 2.4) < 0.01, `buscador a los 2,4 s, no ${e[0].pasos[0].t}`)
  assert.ok(Math.abs(e[1].inicio + e[1].pasos[0].t - (4.2 + 0.8)) < 0.01)
})

test('un ancla que no está en la voz se reparte y se avisa', () => {
  const escenas = [{ locucion: 'Uno dos tres cuatro cinco seis siete ocho', pasos: [{ accion: 'clic', texto: 'x', ancla: 'inexistente' }] }]
  const r = anclar(escenas, voz(escenas[0].locucion), 3.5)
  assert.equal(r.avisos.length, 1)
  assert.ok(r.escenas[0].pasos[0].t > 0)
})

test('el retiempo acelera lo que la web tardó y sostiene donde falta', () => {
  // Clic pedido a 2 s que ocurrió a 4 s (carga lenta); siguiente pedido a 6 s, ocurrió a 6,1 s.
  const tramos = planRetiempo([{ objetivo: 2, real: 4 }, { objetivo: 6, real: 6.1 }], 9, 9.2)
  const total = tramos.reduce((s, t) => s + (t.hasta - t.desde) * t.factor + t.sostener, 0)
  assert.ok(Math.abs(total - 9) < 0.01, `dura lo pedido: ${total}`)
  assert.equal(tramos[0].factor, 0.5)
  assert.ok(tramos[1].sostener > 1.8)
})

test('un guion largo se parte en trozos de voz por párrafos', () => {
  const parrafo = 'Esta es una frase de ejemplo para la voz. '.repeat(20)
  const texto = Array.from({ length: 10 }, () => parrafo).join('\n\n')
  const partes = partirTexto(texto)
  assert.ok(partes.length >= 3)
  for (const p of partes) assert.ok(p.split(/\s+/).length <= 560)
  assert.equal(partes.join(' ').replace(/\s+/g, ' ').trim(), texto.replace(/\s+/g, ' ').trim())
  assert.equal(partirTexto('texto corto').length, 1)
})

test('las credenciales salen del guion y vuelven solo al escribir', async () => {
  const { sanearCredenciales, resolverMarcadores } = await import('../resources/motor/tutorial-web/credenciales.mjs')
  const cred = { usuario: 'admin.sjc', clave: 'Secreta2026!' }
  const guion = { escenas: [{ locucion: 'Entra con tu usuario', pasos: [{ accion: 'escribir', selector: '#u', valor: 'admin.sjc' }, { accion: 'escribir', selector: '#p', valor: 'Secreta2026!' }] }], notas: 'clave: Secreta2026!' }
  assert.equal(sanearCredenciales(guion, cred), 3)
  assert.equal(guion.escenas[0].pasos[0].valor, '{{usuario}}')
  assert.equal(guion.escenas[0].pasos[1].valor, '{{clave}}')
  assert.equal(guion.notas, 'clave: [oculto]')
  assert.ok(!JSON.stringify(guion).includes('Secreta2026!'))
  assert.equal(resolverMarcadores('{{clave}}', cred), 'Secreta2026!')
  assert.equal(resolverMarcadores('{{contraseña}}', cred), 'Secreta2026!')
  assert.throws(() => resolverMarcadores('{{clave}}', null), /no hay credenciales/)
})
