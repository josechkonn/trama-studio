import test from 'node:test'
import assert from 'node:assert/strict'
import { anclar, planRetiempo, buscarRepeticiones, quitarPalabras, htmlCapitulo, planSenalar } from '../resources/motor/tutorial-web/montaje.mjs'
import { PALABRAS_POR_SEGUNDO_TUTORIAL } from '../resources/motor/tutorial-web/prompt.mjs'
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

test('una voz más corta de lo que su texto necesita se detecta como recortada', async () => {
  const { vozIncompleta, partirTexto } = await import('../voz-aistudio.mjs')
  const texto = 'palabra '.repeat(300)
  assert.equal(vozIncompleta(texto, 40), true)   // 300 palabras en 40 s: imposible
  assert.equal(vozIncompleta(texto, 120), false) // 2,5 palabras por segundo: normal
  assert.equal(vozIncompleta('hola', 0.5), false)
  const guion = Array.from({ length: 12 }, (_, i) => `Escena ${i}. ` + 'Una frase de la escena. '.repeat(20)).join('\n\n')
  for (const parte of partirTexto(guion)) assert.ok(parte.split(/\s+/).length <= 360)
})

test('un párrafo que la voz dijo dos veces se corta en una pausa', () => {
  const p1 = 'Primero escribes el nombre del local como por ejemplo Café San Juan y eliges su categoría principal.'
  const p2 = 'Después pasas a la pestaña de contacto y redes para activar la venta directa.'
  const escenas = [{ locucion: `${p1} ${p2}`, pasos: [] }]
  // Voz: p1, p1 otra vez, p2; pausa de 0,5 s entre frases.
  const words = [...voz(p1, 0), ...voz(p1, 7.5), ...voz(p2, 15)]
  const cortes = buscarRepeticiones(escenas, words, 21)
  assert.equal(cortes.length, 1)
  assert.equal(cortes[0].palabras, p1.split(' ').length)
  assert.ok(cortes[0].hasta - cortes[0].desde > 7 && cortes[0].hasta - cortes[0].desde < 8, `corta ~7,5 s: ${JSON.stringify(cortes[0])}`)
  const quedan = quitarPalabras(words, cortes)
  assert.equal(quedan.map((w) => w.text).join(' '), `${p1} ${p2}`)
  assert.ok(quedan.every((w, i) => i === 0 || w.start >= quedan[i - 1].start))
  // Una voz fiel no tiene cortes.
  assert.equal(buscarRepeticiones(escenas, [...voz(p1, 0), ...voz(p2, 7.5)], 14).length, 0)
})

test('cada escena abre con su rótulo de número y título', () => {
  const html = htmlCapitulo(5, 'Ficha del Comercio - Datos Generales', false)
  assert.match(html, />5</)
  assert.match(html, /Ficha del Comercio: Datos Generales/)
})

test('en los huecos el cursor apunta a lo que la voz nombra y se ve', () => {
  const frase = 'Ahora pasa a la pestaña de contacto y redes y fíjate en el campo nombre comercial que está arriba'
  const palabras = frase.split(' ').map((w, i) => ({ t: i * 0.5, w: w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() }))
  const elementos = [
    { texto: 'Contacto & Redes', x: 300, y: 100 },
    { texto: 'Nombre Comercial', x: 200, y: 300 },
    { texto: 'Guardar', x: 900, y: 600 },  // no se nombra
    { texto: 'de', x: 50, y: 50 }          // palabra vacía: nunca
  ]
  const plan = planSenalar(palabras, 0, 20, elementos)
  assert.deepEqual(plan.map((p) => p.texto), ['Contacto & Redes', 'Nombre Comercial'])
  assert.equal(plan[0].t, 3)   // «contacto»
  assert.equal(plan[1].t, 7) // «nombre»
  // Fuera del hueco no apunta, y no repite donde ya está el cursor.
  assert.equal(planSenalar(palabras, 0, 2, elementos).length, 0)
  assert.deepEqual(planSenalar(palabras, 0, 20, elementos, { x: 300, y: 100 }).map((p) => p.texto), ['Nombre Comercial'])
})

test('el guion se pide al ritmo real de la voz', () => {
  // 1174 palabras dieron 6 min 15 s de voz recortada: 3,1 por segundo.
  assert.ok(PALABRAS_POR_SEGUNDO_TUTORIAL >= 2.9 && PALABRAS_POR_SEGUNDO_TUTORIAL <= 3.2)
})
