// Flow gives every clip back a little darker or tinted, even when it starts on the last frame of the one before. Inside a take that
// is a step in the picture: here each clip is measured against the frame it continues, and the edit gives it back its colour.
import { execFile } from 'node:child_process'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { resolverBinario } from '../plataforma.mjs'

const exec = promisify(execFile)
const entre = (v, a, b) => Math.max(a, Math.min(b, v))

/** One frame as a tiny picture where snow, rain and grain average out. */
async function cuadroDe(video, n, w, h) {
  const { stdout } = await exec(resolverBinario('ffmpeg'), ['-nostdin', '-v', 'error', '-i', video, '-vf', `select=eq(n\\,${n}),scale=${w}:${h}:flags=area,format=rgb24`, '-frames:v', '1', '-an', '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 1 << 24 })
  return [0, 1, 2].map((c) => Array.from({ length: w * h }, (_, i) => stdout[i * 3 + c] ?? 0))
}

/** Gain and offset that take `de` to `a`. What moved between both frames is left out of the second fit. */
export function ajusteDe(de, a) {
  let ganancia = 1, suma = 0, usar = de.map((_, i) => i)
  for (let vuelta = 0; vuelta < 2; vuelta++) {
    const n = usar.length, mx = usar.reduce((s, i) => s + de[i], 0) / n, my = usar.reduce((s, i) => s + a[i], 0) / n
    const xx = usar.reduce((s, i) => s + (de[i] - mx) ** 2, 0), xy = usar.reduce((s, i) => s + (de[i] - mx) * (a[i] - my), 0)
    ganancia = xx / n > 4 ? entre(xy / xx, 0.85, 1.18) : 1
    suma = entre(my - ganancia * mx, -20, 20)
    const error = de.map((x, i) => Math.abs(x * ganancia + suma - a[i])), medio = [...error].sort((x, y) => x - y)[error.length >> 1]
    usar = de.map((_, i) => i).filter((i) => error[i] <= Math.max(1, 3 * medio))
  }
  return { ganancia, suma }
}

/** Blur of the local difference: only slow changes of light are given back, never the shape of something that moved. */
function suavizar(v, w, h) {
  const pasa = (f, m, paso, largo) => f.map((_, i) => { const k = paso === 1 ? i % w : Math.floor(i / w); let s = 0, n = 0; for (let d = -2; d <= 2; d++) if (k + d >= 0 && k + d < largo) { s += f[i + d * paso] * m[d + 2]; n += m[d + 2] } return s / n })
  const m = [1, 4, 6, 4, 1]
  return pasa(pasa(v, m, 1, w), m, w, h)
}

/**
 * For each clip of the timeline: null when it opens a shot or cannot be compared, or { ganancia, suma, mapa } per channel.
 * `mapa`: a small picture (grey = nothing) with the local difference, which the edit fades out after the join.
 */
export async function igualarColor({ linea, videos, vertical, carpeta }) {
  // The first frame of a clip is the one it was given, so both show the same instant.
  const [w, h] = vertical ? [18, 32] : [32, 18], tonos = []
  for (const [i, t] of linea.tramos.entries()) {
    if (!i || t.corte) { tonos.push(null); continue }
    const previo = tonos[i - 1], ultimo = (await cuadroDe(videos[i - 1], linea.tramos[i - 1].rangos.at(-1)[1] + (linea.tramos[i - 1].quita || 0), w, h)).map((c, k) => (previo ? c.map((x) => entre(x * previo.ganancia[k] + previo.suma[k], 0, 255)) : c))
    const primero = await cuadroDe(videos[i], t.rangos[0][0] <= 2 ? 0 : t.rangos[0][0], w, h), ajustes = primero.map((c, k) => ajusteDe(c, ultimo[k]))
    const resto = primero.map((c, k) => c.map((x, j) => ultimo[k][j] - (x * ajustes[k].ganancia + ajustes[k].suma)))
    // Two different pictures: matching them would tint the clip for nothing.
    if (resto.flat().reduce((s, x) => s + Math.abs(x), 0) / resto.flat().length > 14) { tonos.push(previo && { ...previo, mapa: null }); continue }
    const suave = resto.map((c) => suavizar(c, w, h)), mapa = join(carpeta, `tono_${i}.ppm`)
    await fs.writeFile(mapa, Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), Buffer.from(Array.from({ length: w * h * 3 }, (_, j) => Math.round(128 + entre(suave[j % 3][Math.floor(j / 3)], -8, 8))))]))
    tonos.push({ ganancia: ajustes.map((x) => x.ganancia), suma: ajustes.map((x) => x.suma), mapa })
  }
  return tonos
}

const ANCHO = 360, LADO = 48, BUSCA = 9

async function grises(video, de, n, alto) {
  const { stdout: b } = await exec(resolverBinario('ffmpeg'), ['-nostdin', '-v', 'error', '-i', video, '-vf', `select='between(n,${de},${de + n - 1})',scale=${ANCHO}:${alto}:flags=area,format=gray`, '-fps_mode', 'passthrough', '-an', '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 1 << 26 })
  return Array.from({ length: Math.floor(b.length / (ANCHO * alto)) }, (_, i) => b.subarray(i * ANCHO * alto, (i + 1) * ANCHO * alto))
}

/** Where a block of `a` went in `b`, with a fraction of a pixel. Null on flat areas and when it is not found. */
function sigue(a, b, x, y) {
  let suma = 0, cuadrado = 0
  for (let j = 0; j < LADO; j += 2) for (let i = 0; i < LADO; i += 2) { const v = a[(y + j) * ANCHO + x + i]; suma += v; cuadrado += v * v }
  const n = (LADO / 2) ** 2
  if (cuadrado / n - (suma / n) ** 2 < 20) return null
  const coste = (dx, dy) => { let s = 0; for (let j = 0; j < LADO; j += 2) for (let i = 0; i < LADO; i += 2) s += Math.abs(a[(y + j) * ANCHO + x + i] - b[(y + dy + j) * ANCHO + x + dx + i]); return s }
  let mejor = Infinity, mx = 0, my = 0
  for (let dy = -BUSCA; dy <= BUSCA; dy++) for (let dx = -BUSCA; dx <= BUSCA; dx++) { const c = coste(dx, dy); if (c < mejor) { mejor = c; mx = dx; my = dy } }
  if (Math.abs(mx) === BUSCA || Math.abs(my) === BUSCA) return null
  const fino = (l, r) => (l - r) / (2 * (l - 2 * mejor + r) || 1)
  return [mx + fino(coste(mx - 1, my), coste(mx + 1, my)), my + fino(coste(mx, my - 1), coste(mx, my + 1))]
}

/** Zoom and shift, in pixels, that take picture `a` to picture `b`. Whoever moves on their own weighs little. Null when nothing can be followed. */
function encaje(a, b, alto) {
  const p = []
  for (let y = BUSCA + 1; y + LADO + BUSCA < alto; y += 24) for (let x = BUSCA + 1; x + LADO + BUSCA < ANCHO; x += 24) { const d = sigue(a, b, x, y); if (d) p.push([x + LADO / 2 - ANCHO / 2, y + LADO / 2 - alto / 2, ...d]) }
  if (p.length < 12) return null
  let peso = p.map(() => 1), zoom = 0, x = 0, y = 0
  for (let vuelta = 0; vuelta < 20; vuelta++) {
    const w = peso.reduce((s, v) => s + v, 0), m = [0, 1, 2, 3].map((c) => p.reduce((s, q, i) => s + peso[i] * q[c], 0) / w)
    const abajo = p.reduce((s, q, i) => s + peso[i] * ((q[0] - m[0]) ** 2 + (q[1] - m[1]) ** 2), 0), arriba = p.reduce((s, q, i) => s + peso[i] * ((q[0] - m[0]) * (q[2] - m[2]) + (q[1] - m[1]) * (q[3] - m[3])), 0)
    zoom = arriba / (abajo || 1); x = m[2] - zoom * m[0]; y = m[3] - zoom * m[1]
    peso = p.map((q) => 1 / (1 + ((q[2] - zoom * q[0] - x) ** 2 + (q[3] - zoom * q[1] - y) ** 2) / 0.25))
  }
  return { zoom, x, y }
}

/** How the camera moves in some frames, per second: `zoom` (0.2 = 20 % closer), and `x`, `y` as a part of the picture. */
export async function velocidadDe(video, de, n, vertical) {
  const alto = vertical ? 640 : 202, f = await grises(video, de, n, alto), salto = Math.min(3, f.length - 1), pasos = []
  for (let k = 0; salto > 0 && k + salto < f.length; k += salto) {
    const e = encaje(f[k], f[k + salto], alto)
    if (!e) continue
    const { zoom, x, y } = e
    pasos.push([zoom, x / ANCHO, y / alto].map((v) => (v * 24) / salto))
  }
  if (!pasos.length) return null
  const media = (i) => pasos.reduce((s, v) => s + v[i], 0) / pasos.length
  return { zoom: media(0), x: media(1), y: media(2) }
}

/** Seconds the edit takes to bring the camera from the speed of one clip to the speed of the next. */
export const FRENADA = 1.2

/** A clip that arrives moving and one that starts still show a jolt: the framing keeps the difference going and lets it die. */
export async function inerciaDe({ linea, videos, vertical, solapes = {} }) {
  const lista = []
  for (const [i, t] of linea.tramos.entries()) {
    if (!i || t.corte) continue
    const fin = linea.tramos[i - 1].rangos.at(-1), n = 7
    const [antes, luego] = await Promise.all([velocidadDe(videos[i - 1], Math.max(0, fin[1] - n + 1), n, vertical), velocidadDe(videos[i], t.rangos[0][0], n, vertical)])
    if (!antes || !luego) continue
    // The framing can only get closer: there is no picture outside of the frame.
    const zoom = entre(((antes.zoom - luego.zoom) * FRENADA) / 2, 0, 0.12), corre = (k) => entre((-(antes[k] - luego[k]) * FRENADA) / 2, -zoom / 2, zoom / 2)
    if (zoom >= 0.015) lista.push({ plano: t.plano ?? t.toma, desde: t.t0, t: t.t0 + (solapes[t.id]?.quita || 0) / 24, zoom, x: corre('x'), y: corre('y') })
  }
  return lista
}

/** Largest difference left between two pictures once one is put over the other, in blocks where snow and rain average out. */
function resto(a, b, alto, e) {
  const bloque = 18, dif = []
  for (let y = 36; y + bloque < alto - 36; y += bloque) for (let x = 36; x + bloque < ANCHO - 36; x += bloque) {
    let s = 0
    for (let j = 0; j < bloque; j += 2) for (let i = 0; i < bloque; i += 2) {
      const px = x + i - ANCHO / 2, py = y + j - alto / 2, u = Math.round(x + i + e.zoom * px + e.x), v = Math.round(y + j + e.zoom * py + e.y)
      s += a[(y + j) * ANCHO + x + i] - b[entre(v, 0, alto - 1) * ANCHO + entre(u, 0, ANCHO - 1)]
    }
    dif.push(s / (bloque / 2) ** 2)
  }
  const medio = [...dif].sort((x, y) => x - y)[dif.length >> 1], fuera = dif.map((x) => Math.abs(x - medio)).sort((x, y) => x - y)
  return fuera[Math.floor(fuera.length * 0.985)]
}

/** Frames both clips are seen together at a join, at most. */
export const SOLAPE = 16

/**
 * How each join inside a take is hidden: the clip that ends keeps playing under the one that starts, put exactly over it, while one
 * fades into the other. It uses what is left of the first clip after its cut; without it, the first clip ends that much earlier.
 * { [id of the clip that starts]: { n, desde, quita, marcas: [{ k, zoom, x, y }] } }, or nothing where people move differently in both.
 */
export async function solapesDe({ linea, videos, cuadros, vertical, hablan = new Set() }) {
  const alto = vertical ? 640 : 202, solapes = {}
  for (const [i, t] of linea.tramos.entries()) {
    const a = linea.tramos[i - 1]
    if (!i || t.corte || hablan.has(t.id) || hablan.has(a.id)) continue
    const fin = a.rangos.at(-1)[1], queda = cuadros[i - 1] - 1 - fin, ini = t.rangos[0][0], ultimo = a.rangos.at(-1), primero = t.rangos[0]
    if (primero[2] !== 1 || primero[1] - primero[0] < SOLAPE || ultimo[1] - ultimo[0] < 2 * SOLAPE) continue
    const cola = Math.min(SOLAPE, queda), tope = ultimo[2] === 1 ? 12 : 0
    const [despues, antes, B] = await Promise.all([cola >= 5 ? grises(videos[i - 1], fin + 1, cola, alto) : [], tope ? grises(videos[i - 1], fin - tope + 1, tope, alto) : [], grises(videos[i], ini, SOLAPE, alto)])
    const marca = (x, y, k) => { const e = x && y && encaje(x, y, alto); return e && resto(x, y, alto, e) <= 9 ? { k, zoom: e.zoom, x: e.x / ANCHO, y: e.y / alto } : null }
    // As long as both show the same: from the first frame where someone does something else, seeing both would show a ghost.
    const sigue1 = []
    for (const [k, x] of despues.entries()) { const m = marca(x, B[k], k); if (!m) break; sigue1.push(m) }
    if (sigue1.length >= 5) { solapes[t.id] = { n: sigue1.length, desde: fin + 1, quita: 0, marcas: sigue1 }; continue }
    for (let n = tope; n >= 6; n -= 2) {
      const marcas = Array.from({ length: n }, (_, k) => marca(antes[tope - n + k], B[k], k))
      if (marcas.every(Boolean)) { solapes[t.id] = { n, desde: fin - n + 1, quita: n, marcas }; break }
    }
  }
  return solapes
}
