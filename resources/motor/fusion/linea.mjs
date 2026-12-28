// The master timeline of a fused video. The voice fixes it once: every take starts and ends on an exact frame, and
// each style receives only its own takes, back to back, with the clock at zero (its "local" timeline).
import { alignScenes } from '../medicion.mjs'

export const FPS = 30
/** Frames a take starts before its first word. Same lead as pal() in Cartoon 3D, so its shots land on our cuts. */
export const ADELANTO = 2
const r3 = (v) => Math.round(v * 1000) / 1000

export function normalizarPalabras(lista) {
  return (Array.isArray(lista) ? lista : lista?.words ?? []).map((p) => ({
    text: String(p.text ?? p.w ?? p.word ?? '').trim(), start: Number(p.start ?? p.s), end: Number(p.end ?? p.e)
  })).filter((p) => p.text && Number.isFinite(p.start) && Number.isFinite(p.end))
}

/**
 * @param {Array<{id: string, texto: string}>} tomas takes in order, with the text said during each one
 * @param {Array} words timed words of the voice
 * @param {number} total length of the voice in seconds
 * @param {number} [cola] seconds of image after the voice ends (they belong to the last take)
 */
export function crearLinea({ tomas, words, total, cola = 0.6 }) {
  const palabras = normalizarPalabras(words)
  if (!tomas?.length) throw new Error('No hay tomas para fijar la línea de tiempo.')
  if (!palabras.length || !(total > 0)) throw new Error('Faltan las palabras con tiempo de la voz.')
  const ids = new Set(tomas.map((t) => t.id))
  if (ids.size !== tomas.length) throw new Error('Hay tomas con el mismo id.')
  const { cuts, coverage } = alignScenes(tomas.map((t) => t.texto), palabras, total, { minCoverage: 0.5, minScene: 0.6 })
  const cuadros = Math.ceil((total + cola) * FPS)
  const limites = cuts.map((c, k) => {
    if (k === 0) return 0
    if (k === tomas.length) return cuadros
    const primera = palabras.find((p) => p.start >= c - 0.02)
    return Math.max(0, Math.round((primera?.start ?? c) * FPS) - ADELANTO)
  })
  for (let k = 1; k < limites.length; k++) {
    if (limites[k] <= limites[k - 1]) throw new Error(`La toma «${tomas[k - 1].id}» no dura nada con esta voz.`)
  }
  return {
    fps: FPS, cuadros, voz: r3(total), coincidencia: coverage, words: palabras,
    tomas: tomas.map((t, k) => ({ id: t.id, texto: t.texto, inicio: limites[k], fin: limites[k + 1] }))
  }
}

/** Joins consecutive takes of the same style. `reparto` is [{tomaId, estiloId}] and must cover every take. */
export function agruparTramos(linea, reparto) {
  const de = new Map(reparto.map((r) => [r.tomaId, r.estiloId]))
  const tramos = []
  for (const t of linea.tomas) {
    const estiloId = de.get(t.id)
    if (!estiloId) throw new Error(`La toma «${t.id}» no tiene estilo asignado.`)
    const ultimo = tramos.at(-1)
    if (ultimo?.estiloId === estiloId) { ultimo.tomas.push(t.id); ultimo.fin = t.fin } else {
      tramos.push({ id: `t${tramos.length + 1}`, estiloId, tomas: [t.id], inicio: t.inicio, fin: t.fin })
    }
  }
  return tramos
}

/**
 * What one style has to make: only its spans, joined. One project per style (not per span) keeps its world, characters
 * and palette the same every time it comes back.
 */
export function lineaDeEstilo(linea, tramos, estiloId) {
  const propios = tramos.filter((t) => t.estiloId === estiloId)
  if (!propios.length) return null
  const words = [], tomas = [], partes = []
  let cursor = 0
  for (const tramo of propios) {
    const largo = tramo.fin - tramo.inicio
    const mover = (cursor - tramo.inicio) / FPS
    const tope = (cursor + largo) / FPS
    for (const p of linea.words) {
      const cuadro = Math.round(p.start * FPS)
      if (cuadro < tramo.inicio || cuadro >= tramo.fin) continue
      const start = Math.max(cursor / FPS, p.start + mover)
      words.push({ text: p.text, start: r3(start), end: r3(Math.max(start + 0.02, Math.min(tope, p.end + mover))) })
    }
    for (const id of tramo.tomas) {
      const t = linea.tomas.find((x) => x.id === id)
      tomas.push({ id, texto: t.texto, inicio: t.inicio - tramo.inicio + cursor, fin: t.fin - tramo.inicio + cursor })
    }
    partes.push({ tramoId: tramo.id, maestro: { inicio: tramo.inicio, fin: tramo.fin }, local: { inicio: cursor, fin: cursor + largo } })
    cursor += largo
  }
  return {
    estiloId, fps: FPS, cuadros: cursor, total: cursor / FPS, words, tomas, partes,
    // Frames where the style must hard-cut: there the finished video leaves to another style or comes back from it.
    cortes: partes.slice(1).map((p) => p.local.inicio)
  }
}

/** Moves a moment of a style's local clock (seconds) to the finished video, or null if it is not on screen. */
export function aMaestro(partes, segundos) {
  const f = segundos * FPS
  const p = partes.find((x) => f >= x.local.inicio - 0.5 && f < x.local.fin - 0.001)
  return p ? r3((f - p.local.inicio + p.maestro.inicio) / FPS) : null
}
