// From the script to takes. Pure module: the studio (Vite) and the server share it. A scene is one take unless the
// script splits it, so a scene made with one style never needs more detail than that.
import { repartir } from './reparto.mjs'
import { mencionesDe } from '../estilos/proyecto.mjs'

export const idEscena = (escena, i) => `e${escena?.numero ?? i + 1}`

/** @param {Array} escenas scenes of the script; `tomas: [{ locucion, direccionVisual, estilo }]` splits one of them */
export function tomasDeGuion(escenas = []) {
  return escenas.flatMap((e, i) => {
    const escenaId = idEscena(e, i)
    const partes = (Array.isArray(e.tomas) ? e.tomas : []).filter((t) => String(t?.locucion || '').trim())
    const base = { escenaId, nombre: e.nombre || `Escena ${i + 1}`, visual: e.direccionVisual || '' }
    if (partes.length < 2) return [{ ...base, id: escenaId, texto: String(e.locucion || e.text || '').trim(), propuesta: e.estilo || null, motivo: e.motivoEstilo || '', pedido: e.estiloPedido === true }]
    return partes.map((t, k) => ({
      ...base, id: `${escenaId}.${k + 1}`, texto: String(t.locucion).trim(), visual: t.direccionVisual || base.visual,
      propuesta: t.estilo || e.estilo || null, motivo: t.motivoEstilo || e.motivoEstilo || '', pedido: (t.estiloPedido ?? e.estiloPedido) === true
    }))
  }).filter((t) => t.texto)
}

/** The styles as repartir() wants them, whatever they come from (catalogue entry or test). */
const paraReparto = (e) => ({ id: e.ref || e.id, nombre: e.nombre, formatos: e.formatos, capacidades: e.capacidades })

const norma = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
/** The AI may write the reference or the name of a style. */
export const refDe = (estilos, dicho) => {
  const d = norma(dicho).replace(/^@/, '')
  if (!d) return null
  const e = estilos.find((x) => norma(x.ref || x.id) === d || norma(x.nombre) === d || norma(x.id) === d)
  return e ? e.ref || e.id : null
}

/** Assignment for a whole script: the user's choices stay, then the script's proposal, then the main style. */
export function repartoDeGuion({ escenas, estilos, previo = [], formato = 'vertical' }) {
  const tomas = tomasDeGuion(escenas)
  if (!tomas.length || !estilos?.length) return { tomas, reparto: [], avisos: [] }
  const deGuion = tomas.map((t) => ({ t, estiloId: refDe(estilos, t.propuesta) })).filter((x) => x.estiloId)
  // What the user asked for before the script existed reaches us marked by the author.
  const pedidas = deGuion.filter((x) => x.t.pedido && !previo.some((r) => r.origen === 'usuario' && (r.tomaId === x.t.id || (!r.tomaId && r.escenaId === x.t.escenaId))))
    .map((x) => ({ tomaId: x.t.id, estiloId: x.estiloId, origen: 'usuario', motivo: 'Lo pediste en el chat.' }))
  const r = repartir({
    tomas, estilos: estilos.map(paraReparto), previo: [...previo, ...pedidas], formato,
    propuesta: deGuion.map((x) => ({ tomaId: x.t.id, estiloId: x.estiloId, motivo: x.t.motivo }))
  })
  return { tomas, ...r }
}

/** Groups the assignment by scene, for the strip of scenes. `estilos` has one entry unless the scene is split. */
export function porEscena(reparto = []) {
  const escenas = new Map()
  for (const r of reparto) {
    const id = r.escenaId || r.tomaId
    if (!escenas.has(id)) escenas.set(id, [])
    escenas.get(id).push(r)
  }
  return escenas
}

const NUMEROS = { primera: 1, primer: 1, segunda: 2, tercera: 3, tercer: 3, cuarta: 4, quinta: 5, sexta: 6, septima: 7, octava: 8, novena: 9, decima: 10 }

/**
 * «la escena 3 en @Cartoon», «el gancho y la 2 con Flujo», «todas en Cartoon 3D». Returns [{ escenaId, estiloId }], or []
 * when the message does not clearly say which scene goes with which style (then the AI answers).
 */
export function ordenDeReparto(texto, { estilos, escenas }) {
  if (!escenas?.length) return []
  const ordenes = []
  for (const trozo of String(texto || '').split(/[;\n]|\.\s|,\s*(?=(?:y\s+)?(?:la|el|las|los)\s+(?:escena|toma|gancho|cierre|final|\d))|\s+y\s+(?=(?:la|el|las)\s+(?:escena|toma|gancho|cierre|final|primera|[uú]ltima)[^,;]*\b(?:en|con|a)\s)/i)) {
    const t = norma(trozo)
    const refs = new Set(mencionesDe(estilos, trozo))
    for (const e of estilos) if (new RegExp(`(?:^|[^a-z0-9ñ])${norma(e.nombre).replace(/[^\w\sñ]/g, '.')}(?![a-z0-9ñ])`).test(t)) refs.add(e.ref || e.id)
    if (refs.size !== 1) continue
    const estiloId = [...refs][0]
    const sinNombres = estilos.reduce((s, e) => s.split(norma(e.nombre)).join(' '), t)
    const ids = new Set()
    if (/\btod[oa]s?\s+(?:las\s+)?(?:escenas|tomas)\b|\btodo\s+(?:el\s+)?video\b/.test(sinNombres)) escenas.forEach((e, i) => ids.add(idEscena(e, i)))
    const lista = /\b(?:escenas?|tomas?)\s+((?:\d+\s*(?:,|y|a|-|al?)?\s*)+)/.exec(sinNombres)?.[1] || (/^\s*(?:y\s+)?las?\s+(\d+)\b/.exec(sinNombres)?.[1] ?? '')
    const rango = /(\d+)\s*(?:a|-|al)\s*(?:la\s+)?(\d+)/.exec(lista)
    if (rango) for (let n = Number(rango[1]); n <= Number(rango[2]); n++) ids.add(`e${n}`)
    else for (const n of lista.match(/\d+/g) || []) ids.add(`e${Number(n)}`)
    for (const [palabra, n] of Object.entries(NUMEROS)) if (new RegExp(`\\b${palabra}\\s+(?:escena|toma)\\b`).test(sinNombres)) ids.add(idEscena(escenas[n - 1], n - 1))
    if (/\bgancho\b/.test(sinNombres)) ids.add(idEscena(escenas[0], 0))
    if (/\bcierre\b|\bultima\s+(?:escena|toma)\b|\bescena\s+final\b|\bel\s+final\b/.test(sinNombres)) ids.add(idEscena(escenas.at(-1), escenas.length - 1))
    const existentes = new Set(escenas.map(idEscena))
    for (const escenaId of ids) if (existentes.has(escenaId)) ordenes.push({ escenaId, estiloId })
  }
  return ordenes
}

/** True when the message is only about which style makes which scene, so there is nothing else for the AI to do. */
export function soloReparto(texto, estilos) {
  const resto = estilos.reduce((s, e) => s.split(norma(e.nombre)).join(' '), norma(texto))
    .replace(/@\S*|\d+|[^a-zñ\s]/g, ' ').replace(/\b(?:primera?|segunda|tercera?|cuarta|quinta|sexta|septima|octava|novena|decima|ultima|escenas?|tomas?|gancho|cierre|final|todas?|todo|video|estilo|quiero|que|pon|ponme|ponla|ponlas|poner|cambia|cambiar|cambiame|haz|hazla|hacer|usa|usar|sea|sean|vaya|vayan|este|esten|por|favor|porfa|porfavor|mejor|entonces|ok|ahora|puedes|podrias|con|en|del|de|la|las|el|los|al|a|y)\b/g, ' ')
  return resto.split(/\s+/).filter(Boolean).length <= 2
}
