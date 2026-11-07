import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { anclarPartitura, auditarPartitura, normalizarPartitura, tramosQuietos, vozEstimada } from '../resources/motor/flujo/partitura.mjs'
import { analizar, UMBRAL_QUIETO } from '../resources/motor/flujo/comprobar-movimiento.mjs'
import { planEfectos } from '../resources/motor/flujo/montaje.mjs'
import { buildFlujoPrompt, PALABRAS_POR_SEGUNDO_FLUJO } from '../resources/motor/flujo/prompt.mjs'

const voz = (texto, desde = 0, paso = 0.4) => texto.split(/\s+/).map((t, i) => ({ text: t, start: desde + i * paso, end: desde + i * paso + 0.3 }))
const resolver = (json, formato = 'vertical') => {
  const { partitura } = normalizarPartitura(json, { formato })
  const { words, total } = vozEstimada(partitura)
  return anclarPartitura(partitura, words, total).partitura
}

test('la partitura incompleta se rechaza con errores que dicen qué falta', () => {
  const { errores } = normalizarPartitura({ escenas: [
    { elementos: [{ id: 'a', tipo: 'holograma' }] },
    { locucion: 'hola', elementos: [{ id: 'b', tipo: 'imagen' }], transicion: { tipo: 'corte' } },
    { locucion: 'adiós', elementos: [{ id: 'c', tipo: 'texto', texto: 'x', acciones: [{ hace: 'pulso' }] }] }
  ] })
  assert.ok(errores.some((e) => e.includes('Escena 1') && e.includes('locucion')))
  assert.ok(errores.some((e) => e.includes('holograma')))
  assert.ok(errores.some((e) => e.includes('necesita «src»')))
  assert.ok(errores.some((e) => e.includes('falta «en»')))
})

test('cada entrada y acción cae en el segundo en que la voz dice sus palabras', () => {
  const json = { escenas: [
    { locucion: 'Cada día nacen cien mil apps nuevas', elementos: [{ id: 'n', tipo: 'contador', hasta: 100000, entra: { en: 'nacen' }, acciones: [{ en: 'cien mil', hace: 'cuenta' }] }], transicion: { tipo: 'zoom', de: 'n' } },
    { locucion: 'Pero solo una sobrevive', elementos: [{ id: 't', tipo: 'texto', texto: 'una', entra: { en: 'una', mas: -0.2 } }] }
  ] }
  const { partitura } = normalizarPartitura(json)
  const words = [...voz(json.escenas[0].locucion), ...voz(json.escenas[1].locucion, 3.2)]
  const r = anclarPartitura(partitura, words, 5)
  const [e1, e2] = r.partitura.escenas
  assert.ok(Math.abs(e1.elementos[0].entra.t - 0.8) < 0.01, `nacen a 0,8 s, no ${e1.elementos[0].entra.t}`)
  assert.ok(Math.abs(e1.elementos[0].acciones[0].t - 1.2) < 0.01)
  assert.ok(Math.abs(e2.elementos[0].entra.t - (3.2 + 0.8 - 0.2)) < 0.01)
  assert.equal(r.partitura.duracion, 5 + 1.2)
  assert.ok(e1.transicion.dura <= (e1.fin - e1.inicio) * 0.9)
})

test('el destino de un morph no vuelve a entrar: llega con la transición', () => {
  const p = resolver({ escenas: [
    { locucion: 'uno dos tres cuatro', elementos: [{ id: 'chip', tipo: 'chip', texto: 'Top', entra: { en: 'uno' } }], transicion: { tipo: 'morph', de: 'chip', a: 'titulo' } },
    { locucion: 'cinco seis siete', elementos: [{ id: 'titulo', tipo: 'texto', texto: 'Fin', entra: { en: 'seis', como: 'letra' } }] }
  ] })
  const [a, b] = p.escenas
  const titulo = b.elementos[0]
  assert.equal(titulo.entra.como, 'aparece')
  assert.ok(titulo.entra.t <= a.fin, 'está desde que empieza la transición')
})

test('la auditoría marca lo quieto, la escena que se revela vacía y el corte sin motivo', () => {
  const p = resolver({ escenas: [
    { locucion: 'uno dos tres cuatro cinco seis siete ocho nueve diez once doce', elementos: [{ id: 'a', tipo: 'texto', texto: 'uno', entra: { en: 'uno' } }], transicion: { tipo: 'corte' } },
    { locucion: 'trece catorce quince dieciséis', elementos: [{ id: 'b', tipo: 'texto', texto: 'fin', entra: { en: 'quince' }, acciones: [{ en: 'dieciséis', hace: 'pulso' }] }] }
  ] })
  const { errores, avisos } = auditarPartitura(p)
  assert.ok(errores.some((e) => e.startsWith('Quieto')), errores.join('\n'))
  assert.ok(errores.some((e) => e.includes('necesita «motivo»')))
  assert.ok(avisos.some((a) => a.includes('revela vacía')))
  assert.ok(tramosQuietos(p).some((h) => h.dura > 2))
})

test('el texto fuera de la zona segura de TikTok se avisa', () => {
  const p = resolver({ escenas: [{ locucion: 'hola mundo grande', elementos: [{ id: 't', tipo: 'texto', texto: 'una frase bastante larga en pantalla', tam: 120, x: 0.5, y: 0.9, entra: { en: 'hola' }, acciones: [{ en: 'mundo', hace: 'pulso' }] }] }] })
  const { avisos } = auditarPartitura(p)
  assert.ok(avisos.some((a) => a.includes('zona segura') && a.includes('abajo')))
})

test('las partituras de ejemplo de la skill pasan la auditoría sin errores', () => {
  for (const [archivo, formato] of [['flujo-vertical.json', 'vertical'], ['flujo-horizontal.json', 'horizontal']]) {
    const json = JSON.parse(readFileSync(new URL(`../resources/skills/video-flujo/ejemplos/apps/guiones/${archivo}`, import.meta.url), 'utf8'))
    const { errores: e1 } = normalizarPartitura(json, { formato })
    assert.deepEqual(e1, [])
    const { errores, metricas } = auditarPartitura(resolver(json, formato), { base: new URL('../resources/skills/video-flujo/ejemplos/apps/', import.meta.url).pathname })
    assert.deepEqual(errores, [], `${archivo}: ${errores.join(' · ')}`)
    assert.equal(metricas.organicasPorCiento, 100)
    assert.ok(metricas.eventosPorSegundo >= 1)
  }
})

test('el medidor de movimiento marca lo quieto y los cortes no declarados, no los declarados', () => {
  const fps = 30
  const n = 150
  const dif = new Float32Array(n - 1).fill(2)
  for (let i = 30; i < 70; i++) dif[i] = UMBRAL_QUIETO / 4 // 1,33 s quieto
  const corte = new Float32Array(n - 1)
  dif[99] = 40; corte[99] = 0.6 // corte en 3,33 s
  dif[119] = 40; corte[119] = 0.6 // corte en 4,0 s
  const m = { fps, n, dif, corte, luz: new Float32Array(n).fill(80) }
  const partitura = { cola: 1.2, escenas: [{ fin: 4.0, transicion: { tipo: 'color', motivo: 'golpe' }, lectura: [] }, { fin: 5, lectura: [] }] }
  const r = analizar(m, partitura)
  assert.ok(r.errores.some((e) => e.startsWith('Quieto 1.33')), r.errores.join('\n'))
  assert.equal(r.metricas.cortesSecos, 2)
  assert.equal(r.metricas.cortesNoDeclarados, 1)
  const leyendo = analizar(m, { ...partitura, escenas: [{ ...partitura.escenas[0], lectura: [{ desde: 0.9, hasta: 2.5 }] }, partitura.escenas[1]] })
  assert.ok(!leyendo.errores.some((e) => e.startsWith('Quieto')))
})

test('el sonido: whoosh en las transiciones orgánicas, golpe en los cortes, ninguno en el fundido', () => {
  const sfx = new URL('../resources/skills/video-flujo/sfx/', import.meta.url).pathname
  const escenas = [
    { fin: 2, transicion: { tipo: 'zoom', dura: 0.7 }, elementos: [{ entra: { t: 0.2, como: 'escala' }, acciones: [] }] },
    { fin: 4, transicion: { tipo: 'corte', dura: 0.04, motivo: 'x' }, elementos: [] },
    { fin: 6, transicion: { tipo: 'fundido', dura: 0.6 }, elementos: [] },
    { fin: 8, elementos: [] }
  ]
  const ev = planEfectos({ escenas }, sfx)
  assert.ok(ev.some((e) => e.archivo.endsWith('whoosh.wav') && Math.abs(e.t - 1.5) < 0.01))
  assert.ok(ev.some((e) => e.archivo.endsWith('golpe.wav')))
  assert.ok(ev.some((e) => e.archivo.endsWith('pop.wav')))
  assert.equal(ev.filter((e) => e.t > 5 && e.t < 6.2).length, 0)
})

test('el prompt pide la duración, la partitura y las auditorías', () => {
  const p = buildFlujoPrompt({ instrucciones: 'x', direccionIA: 'y', skillPath: '/s/video-flujo/SKILL.md', topic: 'apps', format: 'horizontal', durationSeconds: 40, selectedVoice: 'Fola', characterInfo: { name: 'Bity' } })
  assert.ok(p.includes(`${Math.round(40 * PALABRAS_POR_SEGUNDO_FLUJO)} palabras`))
  assert.ok(p.includes('guiones/flujo.json') && p.includes('comprobar-partitura.mjs') && p.includes('buscar-recursos.mjs'))
  assert.ok(p.includes('Bity') && p.includes('PERSONAJES.md'))
  assert.ok(p.includes('16:9'))
})
