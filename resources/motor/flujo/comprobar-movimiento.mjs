#!/usr/bin/env node
// Mide el movimiento del video ya renderizado, cuadro a cuadro, y lo compara con lo que pide el estilo Flujo:
// ningún tramo quieto (salvo para leer y el reposo final), ningún corte seco que la partitura no declare, ni cuadros
// negros o destellos. Es la misma medida que se hizo a los videos de referencia (REFERENCIAS.md de la skill).
const USO = `
Uso:
  node comprobar-movimiento.mjs <video.mp4> [--partitura src/datos/partitura.json] [--quieto 1.0] [--json]

  --partitura  la partitura resuelta: de ahí salen las lecturas permitidas y los cortes declarados
  --quieto     segundos máximos sin movimiento fuera de las lecturas (por defecto 1,0; aviso desde 0,75)
Sale con 1 si hay errores (✘).
`
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const LADO = 96
/** Diferencia media por píxel (0–255, gris, 96×96) por debajo de la cual un cuadro cuenta como quieto. */
export const UMBRAL_QUIETO = 0.35
/** Lo medido en las cuatro referencias (ver REFERENCIAS.md). */
export const REFERENCIA = { movimientoMedio: [1.3, 4.6], quietoPorCiento: [21, 30], tramoQuietoMax: 0.72 }

const ffmpeg = () => ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg'].find(existsSync) || 'ffmpeg'
const ffprobe = () => ['/opt/homebrew/bin/ffprobe', '/usr/local/bin/ffprobe'].find(existsSync) || 'ffprobe'

/** Cuadros en gris a 96×96 y sus fps. */
export function leerCuadros(video) {
  const p = spawnSync(ffprobe(), ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', video], { encoding: 'utf8' })
  const [a, b] = String(p.stdout).trim().split(',')[0].split('/').map(Number)
  const fps = b ? a / b : a || 30
  const r = spawnSync(ffmpeg(), ['-v', 'error', '-nostdin', '-i', video, '-vf', `scale=${LADO}:${LADO},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1024 * 1024 * 1024 })
  if (r.status !== 0) throw new Error(`FFmpeg no pudo leer ${video}: ${String(r.stderr).slice(-500)}`)
  const n = Math.floor(r.stdout.length / (LADO * LADO))
  return { fps, n, datos: r.stdout }
}

/** Medidas por cuadro: diferencia con el anterior, brillo medio y cambio de histograma (cortes). */
export function medir({ fps, n, datos }) {
  const px = LADO * LADO
  const dif = new Float32Array(Math.max(0, n - 1))
  const luz = new Float32Array(n)
  const corte = new Float32Array(Math.max(0, n - 1))
  let hPrev = null
  for (let f = 0; f < n; f++) {
    const o = f * px
    let s = 0
    const h = new Float32Array(32)
    for (let i = 0; i < px; i++) { const v = datos[o + i]; s += v; h[v >> 3]++ }
    luz[f] = s / px
    if (f > 0) {
      let d = 0
      const op = o - px
      for (let i = 0; i < px; i++) d += Math.abs(datos[o + i] - datos[op + i])
      dif[f - 1] = d / px
      let c = 0
      for (let k = 0; k < 32; k++) c += Math.abs(h[k] - hPrev[k])
      corte[f - 1] = c / px / 2
    }
    hPrev = h
  }
  return { fps, n, dif, luz, corte, datos }
}

/**
 * Parpadeos locales: una zona (bloque de 8×8 en el cuadro de 96×96) que cambia mucho y en 2–3 cuadros vuelve a como
 * estaba, varias veces seguidas. Es lo que se ve cuando una imagen se pinta en unos cuadros y en otros no (p. ej. una
 * capa 3D que Chrome deja sin pintar al renderizar con varios hilos). Las sacudidas declaradas no cuentan.
 */
export function parpadeos({ fps, n, datos }, partitura = null) {
  const B = 8, nb = LADO / B, px = LADO * LADO
  const bloques = new Float32Array(n * nb * nb)
  for (let f = 0; f < n; f++) {
    for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) bloques[f * nb * nb + ((y / B) | 0) * nb + ((x / B) | 0)] += datos[f * px + y * LADO + x]
  }
  for (let i = 0; i < bloques.length; i++) bloques[i] /= B * B
  // Lo que la partitura declara y cambia rápido a propósito: sacudidas, pulsos, contadores que ruedan y transiciones.
  const escenas = partitura?.escenas ?? []
  const sacudidas = [
    ...escenas.flatMap((e) => e.elementos ?? []).flatMap((el) => el.acciones ?? [])
      .filter((a) => ['sacude', 'pulso', 'cuenta'].includes(a.hace)).map((a) => [a.t - 0.1, a.t + (a.dura ?? { sacude: 0.5, pulso: 0.35, cuenta: 1.4 }[a.hace]) + 0.1]),
    ...escenas.flatMap((e) => e.elementos ?? []).filter((el) => el.tipo === 'contador' && el.entra)
      .map((el) => [el.entra.t - 0.1, el.entra.t + Math.max(el.entra.dura ?? 0, 1.6) + 0.1]),
    ...escenas.filter((e) => e.transicion).map((e) => [e.fin - e.transicion.dura / 2 - 0.15, e.fin + e.transicion.dura / 2 + 0.15])
  ]
  const eventos = []
  const b = (f, k) => bloques[f * nb * nb + k]
  for (let f = 1; f + 3 < n; f++) {
    const t = f / fps
    if (sacudidas.some(([a, z]) => t >= a && t <= z)) continue
    let zonas = 0
    for (let k = 0; k < nb * nb; k++) {
      const salto = Math.abs(b(f, k) - b(f - 1, k))
      if (salto < 14) continue
      for (const vuelta of [1, 2, 3]) {
        const medio = Math.abs(b(f + vuelta - 1, k) - b(f - 1, k))
        if (medio > 14 && Math.abs(b(f + vuelta, k) - b(f - 1, k)) < salto * 0.3) { zonas++; break }
      }
    }
    if (zonas >= 3) eventos.push(t)
  }
  // Un parpadeo es repetido: al menos 3 eventos en 2 s.
  const tramos = []
  for (let i = 0; i + 2 < eventos.length; i++) {
    if (eventos[i + 2] - eventos[i] <= 2) {
      const ultimo = tramos[tramos.length - 1]
      if (ultimo && eventos[i] <= ultimo.hasta + 0.5) ultimo.hasta = eventos[i + 2]
      else tramos.push({ desde: eventos[i], hasta: eventos[i + 2] })
    }
  }
  return tramos
}

/** Diferencia media por píxel entre dos cuadros grises de 96×96 (vistas de `datos` o buffers sueltos). */
export function difCuadros(a, b) {
  let s = 0
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i])
  return s / a.length
}

/** El cuadro `f` (gris, 96×96) de lo que devuelve `leerCuadros`. */
export const cuadro = ({ datos }, f) => datos.subarray(f * LADO * LADO, (f + 1) * LADO * LADO)

/** Una imagen suelta (p. ej. el PNG de un cuadro vuelto a renderizar) en gris a 96×96, igual que `leerCuadros`. */
export function grisDeImagen(ruta) {
  const r = spawnSync(ffmpeg(), ['-v', 'error', '-nostdin', '-i', ruta, '-vf', `scale=${LADO}:${LADO},format=gray`, '-frames:v', '1', '-f', 'rawvideo', '-'], { maxBuffer: 64 * 1024 * 1024 })
  if (r.status !== 0 || r.stdout.length < LADO * LADO) throw new Error(`FFmpeg no pudo leer ${ruta}: ${String(r.stderr).slice(-300)}`)
  return r.stdout.subarray(0, LADO * LADO)
}

/**
 * Cuadros rotos: uno o dos cuadros seguidos que no se parecen a sus vecinos mientras los vecinos sí se parecen entre
 * sí. Es lo que deja Chrome cuando captura un cuadro con la GPU a medio pintar (un mosaico de la escena en pequeño,
 * una capa con desenfoque a medias), sobre todo en las transiciones: no está en la composición y al volver a
 * renderizar ese cuadro sale bien. Ningún movimiento real hace esto: incluso un barrido rápido pasa por el cuadro de
 * en medio. Devuelve los tramos `{ desde, hasta }` (cuadros, ambos incluidos) con sus vecinos sanos `antes` y `despues`.
 */
export function cuadrosRotos(m) {
  const { n } = m
  const d = (a, b) => difCuadros(cuadro(m, a), cuadro(m, b))
  const tramos = []
  for (let f = 1; f + 1 < n; f++) {
    for (const largo of [1, 2]) {
      const z = f + largo
      if (z >= n) break
      const entra = d(f - 1, f), sale = d(z - 1, z), puente = d(f - 1, z)
      if (Math.min(entra, sale) >= 6 && Math.min(entra, sale) > 1.6 * (puente + 1)) {
        tramos.push({ desde: f, hasta: z - 1, antes: f - 1, despues: z, puente })
        f = z - 1
        break
      }
    }
  }
  return tramos
}

/** El informe: tramos quietos, cortes secos, negros, destellos y métricas. */
export function analizar(m, partitura = null, { quietoMax = 1.0, quietoAviso = 0.75 } = {}) {
  const { fps, n, dif, luz, corte } = m
  const dur = n / fps
  const lecturas = (partitura?.escenas ?? []).flatMap((e) => e.lectura ?? [])
  const declarados = (partitura?.escenas ?? []).filter((e) => e.transicion && ['corte', 'color'].includes(e.transicion.tipo)).map((e) => e.fin)
  const reposoFinal = Math.max(1.2, (partitura?.cola ?? 1.2) + 0.6)
  const errores = []
  const avisos = []
  // Tramos quietos.
  const tramos = []
  let ini = -1
  for (let i = 0; i <= dif.length; i++) {
    const q = i < dif.length && dif[i] < UMBRAL_QUIETO
    if (q && ini < 0) ini = i
    if (!q && ini >= 0) { tramos.push({ desde: (ini + 1) / fps, hasta: (i + 1) / fps }); ini = -1 }
  }
  let maxQuieto = 0
  for (const t of tramos) {
    const d = t.hasta - t.desde
    const final = t.hasta >= dur - 0.35 && t.desde >= dur - reposoFinal - 0.6
    const leyendo = lecturas.some((l) => l.desde <= t.desde + 0.2 && l.hasta >= t.hasta - 0.2)
    if (final) { if (d > 2.2) errores.push(`El final se queda quieto ${d.toFixed(1)} s: el cierre reposa como mucho 2 s.`); continue }
    if (leyendo) continue
    maxQuieto = Math.max(maxQuieto, d)
    if (d > quietoMax) errores.push(`Quieto ${d.toFixed(2)} s (${t.desde.toFixed(2)}–${t.hasta.toFixed(2)} s) sin ser lectura.`)
    else if (d > quietoAviso) avisos.push(`Casi quieto ${d.toFixed(2)} s (${t.desde.toFixed(2)}–${t.hasta.toFixed(2)} s).`)
  }
  // Cortes secos: el histograma cambia de golpe y hay mucha diferencia en un solo cuadro.
  const cortes = []
  for (let i = 0; i < corte.length; i++) {
    if (corte[i] > 0.35 && dif[i] > 18 && (i === 0 || dif[i - 1] < dif[i] * 0.4)) cortes.push((i + 1) / fps)
  }
  const noDeclarados = cortes.filter((t) => !declarados.some((d) => Math.abs(d - t) < 0.2))
  for (const t of noDeclarados) errores.push(`Corte seco en ${t.toFixed(2)} s que la partitura no declara: ahí la transición no se ve orgánica (¿una escena terminó antes de que llegara la siguiente, o un elemento apareció de golpe?).`)
  // Negros y destellos a mitad del video.
  for (let i = 3; i < n - Math.round(fps * reposoFinal); i++) {
    const enNegro = (partitura?.escenas ?? []).some((e) => e.fondo?.tipo === 'negro' && i / fps >= e.inicio - 0.6 && i / fps <= e.fin + 0.6)
    if (luz[i] < 6 && luz[i - 3] > 30 && !enNegro) { avisos.push(`Cuadro casi negro en ${(i / fps).toFixed(2)} s.`); break }
  }
  for (let i = 1; i + 2 < n; i++) {
    if (luz[i] - luz[i - 1] > 70 && luz[i] - luz[i + 2] > 70) { errores.push(`Destello en ${(i / fps).toFixed(2)} s (sube y baja el brillo en dos cuadros).`); break }
  }
  if (m.datos) {
    for (const r of cuadrosRotos(m)) errores.push(`Cuadro roto en ${(r.desde / fps).toFixed(2)} s${r.hasta > r.desde ? ` (${r.hasta - r.desde + 1} cuadros)` : ''}: no se parece ni al anterior ni al siguiente (un destello de la GPU al renderizar). Vuelve a renderizar ese cuadro.`)
    for (const p of parpadeos(m, partitura)) errores.push(`Parpadeo entre ${p.desde.toFixed(2)} y ${p.hasta.toFixed(2)} s: algo aparece y desaparece cada pocos cuadros (una imagen que no se pinta en todos). Revisa esa escena cuadro a cuadro.`)
  }
  let suma = 0, quietos = 0
  for (const d of dif) { suma += d; if (d < UMBRAL_QUIETO) quietos++ }
  const metricas = {
    duracion: +dur.toFixed(2), fps: +fps.toFixed(2),
    movimientoMedio: +(suma / Math.max(1, dif.length)).toFixed(2),
    quietoPorCiento: Math.round((quietos / Math.max(1, dif.length)) * 100),
    tramoQuietoMax: +maxQuieto.toFixed(2),
    cortesSecos: cortes.length, cortesNoDeclarados: noDeclarados.length
  }
  if (metricas.movimientoMedio < REFERENCIA.movimientoMedio[0] * 0.7) avisos.push(`Movimiento medio ${metricas.movimientoMedio}: las referencias van de ${REFERENCIA.movimientoMedio.join(' a ')}. Se siente lento.`)
  if (metricas.quietoPorCiento > REFERENCIA.quietoPorCiento[1] + 12) avisos.push(`${metricas.quietoPorCiento} % de cuadros casi quietos (referencias: ${REFERENCIA.quietoPorCiento.join('–')} %).`)
  return { errores, avisos, metricas, tramos, cortes }
}

function main() {
  const args = process.argv.slice(2)
  const opt = { _: [] }
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a.startsWith('--')) { const k = a.slice(2); const v = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true; opt[k] = v } else opt._.push(a)
  }
  if (!opt._[0] || opt.help) { console.log(USO); process.exit(opt._[0] ? 0 : 2) }
  const video = resolve(opt._[0])
  const partitura = opt.partitura ? JSON.parse(readFileSync(resolve(opt.partitura), 'utf8')) : null
  const r = analizar(medir(leerCuadros(video)), partitura, { quietoMax: Number(opt.quieto) || 1.0 })
  if (opt.json) console.log(JSON.stringify(r, null, 2))
  else {
    const m = r.metricas
    console.log(`Movimiento de ${video.split('/').pop()} · ${m.duracion} s a ${m.fps} fps`)
    console.log(`  movimiento medio ${m.movimientoMedio} (ref ${REFERENCIA.movimientoMedio.join('–')}) · quieto ${m.quietoPorCiento} % (ref ${REFERENCIA.quietoPorCiento.join('–')} %) · tramo quieto máx ${m.tramoQuietoMax} s · cortes secos ${m.cortesSecos} (${m.cortesNoDeclarados} sin declarar)`)
    for (const e of r.errores) console.log(`✘ ${e}`)
    for (const a of r.avisos) console.log(`⚠ ${a}`)
    if (!r.errores.length) console.log('✔ Nada se queda quieto sin motivo.')
  }
  process.exit(r.errores.length ? 1 : 0)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
