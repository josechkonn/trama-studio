#!/usr/bin/env node
/**
 * Motor de montaje del estilo «Video Propio»: de `edicion/plan-montaje.json` al MP4 final, siempre igual.
 *
 * La IA decide QUÉ va en cada tramo (composición, recurso, tarjeta, golpe); este motor decide CÓMO se corta y se pinta,
 * con las reglas medidas en TikToks tech que funcionan (ver SKILL.md):
 *
 *   1. Afina los tramos con la transcripción: corta toda pausa > 0.25 s (colchón 70 ms antes / 100 ms después).
 *   2. En cámara, cada jump-cut alterna encuadre base (1.0) ↔ cerrado (1.25); en planos de más de 2.6 s mete un
 *      punch-in sin cortar el audio, así nunca pasan más de 3 s sin un cambio visual.
 *   3. Valida gancho (primer cuadro nunca es solo la cara) y cadencia.
 *   4. Subtítulos de 2–4 palabras con la palabra activa resaltada.
 *   5. Remotion pinta CAM · CAM+TARJETA · BROLL · PANTALLA · STICKER, el título gancho, tarjetas propias y golpes.
 *   6. Voz cortada con fundidos de 15 ms + efectos del kit + música con ducking → -14 LUFS / -1 dBTP → auditoría.
 *
 * Esquema de edicion/plan-montaje.json (tiempos `desde`/`hasta` en segundos DE LA GRABACIÓN ORIGINAL;
 * rutas relativas a la carpeta del proyecto):
 * {
 *   "formato": "vertical" | "horizontal",
 *   "fuente": { "video": "fuentes/grabaciones/toma.mp4", "voz": "audio/voz-estudio.wav", "cara": { "x": 0.5, "y": 0.38 } },
 *   "palabras": "edicion/palabras.json",          // {"words":[{"text","start","end"}]} sobre la grabación original
 *   "marca": { "acento": "#FFD400", "fuente": "recursos/fuentes/Marca.woff2" },
 *   "gancho": { "titulo": "LA IA ME TIENE CANSADO", "hasta": 2.2 },
 *   "musica": { "src": "audio/musica.mp3", "db": -21 },
 *   "tramos": [
 *     { "desde": 0.4, "hasta": 3.1, "composicion": "CAM", "encuadre": "cerrado" },
 *     { "desde": 3.1, "hasta": 5.0, "composicion": "STICKER", "recurso": "recursos/logo-aws.png" },
 *     { "desde": 5.0, "hasta": 7.2, "composicion": "CAM+TARJETA",
 *       "tarjeta": { "tipo": "lista", "etiqueta": "PERFECTO PARA", "items": ["Pruebas en local", "Tests"] } },
 *     { "desde": 7.2, "hasta": 9.0, "composicion": "PANTALLA", "recurso": "recursos/pantallas/repo.mp4",
 *       "zoom": { "x": 0.3, "y": 0.2, "escala": 1.8 } },
 *     { "desde": 9.0, "hasta": 10.4, "composicion": "BROLL", "recurso": "recursos/broll.jpg", "golpe": "bn" },
 *     { "desde": 10.4, "hasta": 12.0, "composicion": "CAM", "golpe": "palabra", "palabraGolpe": "TODO" }
 *   ]
 * }
 * Tarjetas: lista {items} · codigo {lineas} · numero {valor, prefijo, sufijo, decimales} · sello {texto} · etiqueta {texto};
 * todas aceptan "etiqueta" (rótulo de sección arriba). Golpes: bn · palabra · sacudida · polaroid (con recurso) · tachado.
 *
 * Uso CLI:
 *   node montaje.mjs <proyecto> [--plan edicion/plan-montaje.json] [--runtime <video-runtime>] [--validar] [--json]
 */
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createRequire } from 'node:module'
import { basename, dirname, extname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'
import { ffmpegBin, masterVideo } from '../medicion.mjs'
import { comprobarVideoPropio } from './comprobar-video-propio.mjs'

const exec = promisify(execFile)
const MOTOR_DIR = dirname(fileURLToPath(import.meta.url)).replace(/app\.asar(?=\/|$)/, 'app.asar.unpacked')
const FPS = 30
const r3 = (v) => Math.round(v * 1000) / 1000

export const REGLAS = {
  pausaMax: 0.25, // toda pausa mayor se corta
  colchonAntes: 0.07,
  colchonDespues: 0.1,
  sinCambioMax: 3.0, // ningún tramo de más de 3 s sin cambio visual
  punchCada: 2.2, // en planos largos de cámara, punch-in sin cortar el audio
  escalaCerrado: 1.25,
  brollMax: 2.5,
  ganchoCambiosMin: 2, // en 0–3 s
  primerCambioMax: 1.5,
  sfxSeparacion: 1.0,
  lufs: -14,
  pico: -1.5 // el limitador de loudnorm deja ~0.1 dB por encima: así queda <= -1 dBTP
}
export const COMPOSICIONES = ['CAM', 'CAM+TARJETA', 'BROLL', 'PANTALLA', 'STICKER']
const CON_CAMARA = new Set(['CAM', 'CAM+TARJETA', 'STICKER'])
const TARJETAS = ['lista', 'codigo', 'numero', 'sello', 'etiqueta']
const GOLPES = ['bn', 'palabra', 'sacudida', 'polaroid', 'tachado']
const KIT = {
  whoosh: ['video-flujo', 'whoosh.wav', 0.42],
  pop: ['video-flujo', 'pop.wav', 0.34],
  golpe: ['video-flujo', 'golpe.wav', 0.6],
  clic: ['video-tutorial-web', 'clic.wav', 0.32],
  riser: ['video-documental', 'ev1kit/riser_1.wav', 0.4]
}

// ───────────────────────── Lógica pura (probada en tests) ─────────────────────────

/** Acepta {"words":[...]}, una lista, y claves text/word/palabra · start/inicio · end/fin. */
export function normalizarPalabras(datos) {
  const lista = Array.isArray(datos) ? datos : datos?.words || datos?.palabras || []
  return lista
    .map((w) => ({ texto: String(w.text ?? w.word ?? w.palabra ?? w.texto ?? '').trim(), inicio: Number(w.start ?? w.inicio), fin: Number(w.end ?? w.fin) }))
    .filter((w) => w.texto && Number.isFinite(w.inicio) && Number.isFinite(w.fin))
    .sort((a, b) => a.inicio - b.inicio)
}

/**
 * Parte cada tramo del plan en piezas de cámara sin pausas > pausaMax y les da tiempo de salida.
 * Devuelve las piezas en orden, con `tramo` (índice del tramo del plan), `desde`/`hasta` (grabación) y `t0`/`t1` (salida).
 */
export function afinarTramos(tramos, palabras = [], reglas = REGLAS) {
  const piezas = []
  const avisos = []
  let t = 0
  tramos.forEach((tr, i) => {
    const dentro = palabras.filter((w) => w.fin > tr.desde && w.inicio < tr.hasta)
    let trozos
    if (!dentro.length) {
      trozos = [[tr.desde, tr.hasta]]
      if (palabras.length) avisos.push(`Tramo ${i + 1} (${tr.desde}–${tr.hasta} s) no tiene palabras: se deja entero.`)
    } else {
      trozos = []
      let ini = dentro[0]
      for (let k = 1; k <= dentro.length; k++) {
        const prev = dentro[k - 1]
        const sig = dentro[k]
        if (!sig || sig.inicio - prev.fin > reglas.pausaMax) {
          trozos.push([Math.max(tr.desde, ini.inicio - reglas.colchonAntes), Math.min(tr.hasta, prev.fin + reglas.colchonDespues)])
          ini = sig
        }
      }
    }
    for (const [desde, hasta] of trozos) {
      if (hasta - desde < 1 / FPS) continue
      const dur = hasta - desde
      piezas.push({ tramo: i, desde: r3(desde), hasta: r3(hasta), t0: r3(t), t1: r3(t + dur) })
      t += dur
    }
  })
  return { piezas, total: r3(t), avisos }
}

/**
 * Encuadre de cada plano de cámara. Cada jump-cut alterna base ↔ cerrado; los planos de más de 2.6 s se parten
 * con un punch-in (sin cortar el audio) cada punchCada segundos. Devuelve los planos visuales en tiempo de salida.
 */
export function planosDeCamara(piezas, tramos, reglas = REGLAS) {
  const planos = []
  let anterior = null
  for (const p of piezas) {
    const tr = tramos[p.tramo]
    const primeraDelTramo = !planos.length || planos[planos.length - 1].tramo !== p.tramo
    const alterno = anterior === 'cerrado' ? 'base' : 'cerrado'
    // El encuadre pedido se respeta al entrar al tramo, salvo que repita el anterior (sería un salto sin cambio).
    let encuadre = primeraDelTramo && tr.encuadre && tr.encuadre !== anterior ? tr.encuadre : alterno
    const dur = p.t1 - p.t0
    const partes = dur > reglas.sinCambioMax - 0.4 ? Math.ceil(dur / reglas.punchCada) : 1
    for (let k = 0; k < partes; k++) {
      const a = p.t0 + (dur * k) / partes
      const b = p.t0 + (dur * (k + 1)) / partes
      planos.push({ tramo: p.tramo, pieza: piezas.indexOf(p), t0: r3(a), t1: r3(b), desde: r3(p.desde + (a - p.t0)), encuadre, punch: k > 0 })
      anterior = encuadre
      encuadre = encuadre === 'cerrado' ? 'base' : 'cerrado'
    }
  }
  return planos
}

/** Bloques de subtítulo de 2–4 palabras en tiempo de salida, cortando por puntuación y por pausas. */
export function bloquesSubtitulo(piezas, palabras, { max = 4 } = {}) {
  const enSalida = []
  for (const p of piezas) {
    for (const w of palabras) {
      if (w.fin <= p.desde || w.inicio >= p.hasta) continue
      const ini = Math.max(w.inicio, p.desde)
      const fin = Math.min(w.fin, p.hasta)
      enSalida.push({ texto: w.texto, inicio: r3(p.t0 + ini - p.desde), fin: r3(p.t0 + fin - p.desde) })
    }
  }
  const bloques = []
  let actual = []
  const cerrar = () => { if (actual.length) bloques.push({ inicio: actual[0].inicio, fin: actual[actual.length - 1].fin, palabras: actual }); actual = [] }
  enSalida.forEach((w, i) => {
    actual.push(w)
    const sig = enSalida[i + 1]
    const puntuacion = /[.,;:!?…]$/.test(w.texto)
    const hueco = sig && sig.inicio - w.fin > 0.35
    if (actual.length >= max || hueco || (puntuacion && actual.length >= 2) || (puntuacion && /[.!?…]$/.test(w.texto))) cerrar()
  })
  cerrar()
  // Que cada bloque dure hasta que entra el siguiente (sin parpadeos de subtítulo vacío entre palabras).
  for (let i = 0; i < bloques.length - 1; i++) if (bloques[i + 1].inicio - bloques[i].fin < 0.35) bloques[i].fin = bloques[i + 1].inicio
  return bloques
}

/** Momentos de cambio visual (para validar cadencia y poner efectos). */
export function eventosVisuales(tramosSalida, planos) {
  const ev = []
  tramosSalida.forEach((tr, i) => { if (i > 0) ev.push({ t: tr.t0, tipo: 'composicion', tramo: i }); if (tr.golpe) ev.push({ t: tr.t0, tipo: 'golpe', tramo: i }) })
  // Un jump-cut o punch-in solo es cambio visual si la cámara se ve en ese tramo.
  const conCamara = new Set(tramosSalida.filter((t) => CON_CAMARA.has(t.composicion)).map((t) => t.indice))
  planos.forEach((pl, i) => { if (i > 0 && planos[i - 1].tramo === pl.tramo && conCamara.has(pl.tramo)) ev.push({ t: pl.t0, tipo: pl.punch ? 'punch' : 'jumpcut', tramo: pl.tramo }) })
  return ev.sort((a, b) => a.t - b.t)
}

/** Valida el plan ya afinado. Devuelve { errores, avisos, metricas }. */
export function validarPlan(plan, { piezas, planos, tramosSalida, total, existe = () => true }, reglas = REGLAS) {
  const errores = []
  const avisos = []
  if (!['vertical', 'horizontal'].includes(plan.formato || 'vertical')) errores.push(`formato «${plan.formato}» no es vertical ni horizontal.`)
  if (!plan.fuente?.video) errores.push('Falta fuente.video (la grabación del usuario).')
  else if (!existe(plan.fuente.video)) errores.push(`No existe la grabación ${plan.fuente.video}.`)
  if (plan.fuente?.voz && !existe(plan.fuente.voz)) errores.push(`No existe la voz limpia ${plan.fuente.voz}.`)
  if (!plan.palabras) avisos.push('Sin transcripción (palabras): no se cortan pausas ni hay subtítulos. Transcribe la voz limpia y pásala en "palabras".')
  if (!Array.isArray(plan.tramos) || !plan.tramos.length) errores.push('El plan no tiene tramos.')
  ;(plan.tramos || []).forEach((tr, i) => {
    const n = `Tramo ${i + 1}`
    if (!(Number(tr.hasta) > Number(tr.desde))) errores.push(`${n}: «hasta» debe ser mayor que «desde».`)
    if (!COMPOSICIONES.includes(tr.composicion)) errores.push(`${n}: composición «${tr.composicion}» no existe (${COMPOSICIONES.join(', ')}).`)
    if (['BROLL', 'PANTALLA', 'STICKER'].includes(tr.composicion) && !tr.recurso) errores.push(`${n}: ${tr.composicion} necesita «recurso».`)
    if (tr.composicion === 'CAM+TARJETA' && !tr.tarjeta && !tr.recurso) errores.push(`${n}: CAM+TARJETA necesita «tarjeta» o «recurso».`)
    if (tr.recurso && !existe(tr.recurso)) errores.push(`${n}: no existe el recurso ${tr.recurso}.`)
    if (tr.tarjeta && !TARJETAS.includes(tr.tarjeta.tipo)) errores.push(`${n}: tarjeta «${tr.tarjeta.tipo}» no existe (${TARJETAS.join(', ')}).`)
    if (tr.golpe && !GOLPES.includes(tr.golpe)) errores.push(`${n}: golpe «${tr.golpe}» no existe (${GOLPES.join(', ')}).`)
    if (tr.golpe === 'palabra' && !tr.palabraGolpe) errores.push(`${n}: el golpe «palabra» necesita «palabraGolpe».`)
    if (tr.golpe === 'polaroid' && !tr.recurso) errores.push(`${n}: el golpe «polaroid» necesita «recurso» (la foto).`)
    if (i > 0 && Number(tr.desde) < Number(plan.tramos[i - 1].hasta) - 0.01) avisos.push(`${n} empieza antes de que termine el anterior: se repetirá audio.`)
  })
  if (errores.length) return { errores, avisos, metricas: {} }

  // Gancho
  const primero = plan.tramos[0]
  const conGancho = Boolean(plan.gancho?.titulo) || primero.composicion !== 'CAM' || Boolean(primero.golpe)
  if (!conGancho) errores.push('Gancho: el primer cuadro es solo la cara. Pon «gancho.titulo» o empieza con STICKER/BROLL/PANTALLA/CAM+TARJETA.')
  if (plan.gancho?.titulo) {
    const n = plan.gancho.titulo.trim().split(/\s+/).length
    if (n > 6) avisos.push(`Título gancho de ${n} palabras: mejor 2–5.`)
  }
  const ev = eventosVisuales(tramosSalida, planos)
  const primerCambio = ev[0]?.t ?? total
  if (primerCambio > reglas.primerCambioMax) avisos.push(`Primer cambio visual en ${primerCambio.toFixed(2)} s (meta < ${reglas.primerCambioMax} s).`)
  const enGancho = ev.filter((e) => e.t < 3).length
  if (enGancho < reglas.ganchoCambiosMin && total > 4) avisos.push(`Solo ${enGancho} cambio(s) en los primeros 3 s (meta 2–4).`)

  // Cadencia: hueco máximo entre cambios
  const marcas = [0, ...ev.map((e) => e.t), total]
  let huecoMax = 0
  let huecoEn = 0
  for (let k = 1; k < marcas.length; k++) if (marcas[k] - marcas[k - 1] > huecoMax) { huecoMax = marcas[k] - marcas[k - 1]; huecoEn = marcas[k - 1] }
  if (huecoMax > reglas.sinCambioMax + 0.05) errores.push(`Cadencia: ${huecoMax.toFixed(2)} s sin cambio visual desde ${huecoEn.toFixed(2)} s (máx ${reglas.sinCambioMax} s). Parte ese tramo.`)
  tramosSalida.forEach((tr, i) => {
    const d = tr.t1 - tr.t0
    if (tr.composicion === 'BROLL' && d > reglas.brollMax + 0.05) avisos.push(`Tramo ${i + 1}: BROLL de ${d.toFixed(1)} s (máx ${reglas.brollMax} s; vuelve a la cara).`)
    if (!CON_CAMARA.has(tr.composicion) && d > 4.05) avisos.push(`Tramo ${i + 1}: ${tr.composicion} de ${d.toFixed(1)} s sin la cara (máx 4 s).`)
  })
  const golpes = tramosSalida.filter((t) => t.golpe).length
  if (total > 12 && golpes < Math.floor(total / 10)) avisos.push(`${golpes} golpe(s) de atención en ${total.toFixed(0)} s (meta: uno cada 6–10 s).`)
  for (let i = 1; i < tramosSalida.length; i++) if (tramosSalida[i].golpe && tramosSalida[i].golpe === tramosSalida[i - 1].golpe) avisos.push(`Tramos ${i} y ${i + 1} repiten el golpe «${tramosSalida[i].golpe}».`)

  return {
    errores,
    avisos,
    metricas: {
      duracion: r3(total),
      piezas: piezas.length,
      planos: planos.length,
      cambios: ev.length,
      cambioCadaSeg: r3(total / Math.max(1, ev.length + 1)),
      huecoMaxSinCambio: r3(huecoMax),
      primerCambio: r3(primerCambio),
      cambiosEnGancho: enGancho,
      golpes
    }
  }
}

/** Efectos en su momento: whoosh en cambios de composición, pop en stickers/tarjetas, golpe en golpes, clic en pantalla. */
export function planSonido(tramosSalida, plan, reglas = REGLAS) {
  const efectos = []
  tramosSalida.forEach((tr, i) => {
    let tipo = tr.sfx || null
    if (!tipo) {
      if (tr.golpe) tipo = 'golpe'
      else if (tr.composicion === 'PANTALLA') tipo = 'clic'
      else if (tr.composicion === 'STICKER' || tr.composicion === 'CAM+TARJETA') tipo = 'pop'
      else if (i > 0 && tr.composicion !== tramosSalida[i - 1].composicion) tipo = 'whoosh'
    }
    if (tipo && KIT[tipo]) efectos.push({ t: r3(tr.t0), tipo })
  })
  if (plan.gancho?.titulo) efectos.unshift({ t: 0, tipo: 'golpe' })
  const filtrados = []
  for (const e of efectos.sort((a, b) => a.t - b.t)) if (!filtrados.length || e.t - filtrados[filtrados.length - 1].t >= reglas.sfxSeparacion) filtrados.push(e)
  return filtrados
}

// ───────────────────────── Preparar (ffmpeg + datos) ─────────────────────────

const ruta = (dir, p) => (p ? (isAbsolute(p) ? p : join(dir, p)) : null)
async function duracion(p) {
  const { stdout } = await exec(ffmpegBin().replace(/ffmpeg$/, 'ffprobe'), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', p])
  return Number(stdout.trim())
}
const esVideo = (p) => ['.mp4', '.mov', '.m4v', '.webm', '.mkv'].includes(extname(p).toLowerCase())

/** Copia un archivo del usuario a public/ con prefijo propio (nunca enlaces: el disco no distingue mayúsculas). */
async function copiarAPublic(dir, origen, i) {
  const destino = join(dir, 'montaje', 'public', 'rec', `rec-${String(i).padStart(2, '0')}-${basename(origen).replace(/[^\w.-]+/g, '_')}`)
  await fs.mkdir(dirname(destino), { recursive: true })
  if (resolve(origen) === resolve(destino)) return destino
  await fs.copyFile(origen, destino)
  return destino
}

async function prepararCarpeta(dir, runtime) {
  const src = join(dir, 'montaje', 'src')
  await fs.mkdir(join(src, 'datos'), { recursive: true })
  await fs.cp(join(MOTOR_DIR, 'composicion'), src, { recursive: true, force: true })
  const fuentesDir = join(dir, 'montaje', 'public', 'fuentes')
  await fs.mkdir(fuentesDir, { recursive: true })
  for (const f of await fs.readdir(join(MOTOR_DIR, '..', 'flujo', 'fuentes'))) if (f.endsWith('.woff2')) await fs.copyFile(join(MOTOR_DIR, '..', 'flujo', 'fuentes', f), join(fuentesDir, f))
  await fs.writeFile(join(dir, 'montaje', 'package.json'), JSON.stringify({ name: 'trama-video-propio', private: true, type: 'module' }))
  // node_modules del runtime: enlace de solo lectura a una carpeta de dependencias, nunca a archivos del usuario.
  const deps = join(runtime, 'node_modules')
  const enlace = join(dir, 'montaje', 'node_modules')
  let rehacer = true
  try { const l = await fs.lstat(enlace); rehacer = l.isSymbolicLink() ? (await fs.readlink(enlace)) !== deps : false } catch {}
  if (rehacer) { await fs.rm(enlace, { force: true }).catch(() => {}); await fs.symlink(deps, enlace, 'dir') }
}

/** Lee el plan, lo afina y valida. No toca disco. */
export async function analizarPlan(dir, planPath = 'edicion/plan-montaje.json') {
  const plan = JSON.parse(await fs.readFile(ruta(dir, planPath), 'utf8'))
  plan.formato = plan.formato || 'vertical'
  plan.tramos = (plan.tramos || []).map((t) => ({ ...t, desde: Number(t.desde), hasta: Number(t.hasta) }))
  let palabras = []
  if (plan.palabras) {
    const p = ruta(dir, plan.palabras)
    if (existsSync(p)) palabras = normalizarPalabras(JSON.parse(await fs.readFile(p, 'utf8')))
  }
  const { piezas, total, avisos: avisosAfinado } = afinarTramos(plan.tramos, palabras)
  const planos = planosDeCamara(piezas, plan.tramos)
  const tramosSalida = plan.tramos.map((tr, i) => {
    const mias = piezas.filter((p) => p.tramo === i)
    return mias.length ? { ...tr, indice: i, t0: mias[0].t0, t1: mias[mias.length - 1].t1 } : null
  }).filter(Boolean)
  const v = validarPlan(plan, { piezas, planos, tramosSalida, total, existe: (p) => existsSync(ruta(dir, p)) })
  if (plan.palabras && !palabras.length) v.avisos.unshift(`No se pudieron leer palabras de ${plan.palabras}.`)
  return { plan, palabras, piezas, planos, tramosSalida, total, errores: v.errores, avisos: [...avisosAfinado, ...v.avisos], metricas: v.metricas }
}

/** Corta la voz por piezas con fundidos de 15 ms y la deja en edicion/voz-editada.wav (48 kHz estéreo). */
async function cortarVoz(origen, piezas, salida) {
  const f = 0.015
  const partes = piezas.map((p, i) => {
    const d = p.hasta - p.desde
    return `[0:a]atrim=${p.desde}:${p.hasta},asetpts=PTS-STARTPTS,afade=t=in:d=${f},afade=t=out:st=${r3(Math.max(0, d - f))}:d=${f}[a${i}]`
  })
  const filtro = `${partes.join(';')};${piezas.map((_, i) => `[a${i}]`).join('')}concat=n=${piezas.length}:v=0:a=1,aresample=48000,aformat=channel_layouts=stereo[out]`
  await exec(ffmpegBin(), ['-v', 'error', '-y', '-i', origen, '-filter_complex', filtro, '-map', '[out]', '-c:a', 'pcm_s16le', salida], { maxBuffer: 32 * 1024 * 1024 })
}

export async function prepararMontaje({ dir, planPath = 'edicion/plan-montaje.json', runtime, log = () => {} }) {
  const a = await analizarPlan(dir, planPath)
  if (a.errores.length) throw Object.assign(new Error(`El plan de montaje no pasa:\n- ${a.errores.join('\n- ')}`), { analisis: a })
  await prepararCarpeta(dir, runtime)
  const pub = join(dir, 'montaje', 'public')
  const { plan } = a
  const vertical = plan.formato !== 'horizontal'

  log('Cámara a 30 fps CFR…')
  const camara = join(pub, 'rec', 'rec-camara-30fps.mp4')
  await fs.mkdir(dirname(camara), { recursive: true })
  await exec(ffmpegBin(), ['-v', 'error', '-y', '-i', ruta(dir, plan.fuente.video), '-an', '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-g', '15', camara], { maxBuffer: 32 * 1024 * 1024 })

  log('Voz cortada sin pausas…')
  await fs.mkdir(join(dir, 'edicion'), { recursive: true })
  const voz = join(dir, 'edicion', 'voz-editada.wav')
  await cortarVoz(ruta(dir, plan.fuente.voz || plan.fuente.video), a.piezas, voz)

  // Recursos → public/rec con nombre propio
  const mapa = {}
  let n = 0
  for (const tr of plan.tramos) if (tr.recurso && !mapa[tr.recurso]) mapa[tr.recurso] = await copiarAPublic(dir, ruta(dir, tr.recurso), ++n)
  let fuenteMarca = null
  if (plan.marca?.fuente && existsSync(ruta(dir, plan.marca.fuente))) fuenteMarca = await copiarAPublic(dir, ruta(dir, plan.marca.fuente), ++n)
  const rel = (p) => p.slice(pub.length + 1)

  const datos = {
    formato: plan.formato,
    ancho: vertical ? 1080 : 1920,
    alto: vertical ? 1920 : 1080,
    fps: FPS,
    duracion: a.total,
    camara: rel(camara),
    cara: { x: plan.fuente.cara?.x ?? 0.5, y: plan.fuente.cara?.y ?? 0.38 },
    escalaCerrado: REGLAS.escalaCerrado,
    marca: { acento: plan.marca?.acento || '#FFD400', fuente: fuenteMarca ? rel(fuenteMarca) : null },
    gancho: plan.gancho?.titulo ? { titulo: plan.gancho.titulo, hasta: Math.min(Number(plan.gancho.hasta) || 2.2, a.total) } : null,
    planos: a.planos,
    tramos: a.tramosSalida.map((t) => ({
      indice: t.indice, composicion: t.composicion, t0: t.t0, t1: t.t1, golpe: t.golpe || null, palabraGolpe: t.palabraGolpe || null,
      tarjeta: t.tarjeta || null, zoom: t.zoom || null, posicion: t.posicion || null,
      recurso: t.recurso ? { src: rel(mapa[t.recurso]), video: esVideo(t.recurso) } : null
    })),
    subtitulos: bloquesSubtitulo(a.piezas, a.palabras)
  }
  await fs.writeFile(join(dir, 'montaje', 'src', 'datos', 'montaje.json'), JSON.stringify(datos, null, 2))
  return { ...a, datos, voz }
}

// ───────────────────────── Render + sonido + auditoría ─────────────────────────

const CHROME = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Volumes/Externo/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']

async function mezclar({ dir, voz, efectos, musica, total, salida }) {
  const entradas = ['-i', voz]
  const filtros = ['[0:a]aformat=sample_rates=48000:channel_layouts=stereo[voz]']
  const mezcla = ['[vozm]']
  let idx = 1
  const usados = []
  for (const e of efectos) {
    const [estilo, archivo, vol] = KIT[e.tipo]
    const p = join(MOTOR_DIR, '..', '..', 'skills', estilo, 'sfx', archivo)
    if (!existsSync(p)) continue
    entradas.push('-i', p)
    const ms = Math.max(0, Math.round(e.t * 1000))
    filtros.push(`[${idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=${vol},adelay=${ms}|${ms}[s${idx}]`)
    mezcla.push(`[s${idx}]`)
    usados.push(e)
    idx++
  }
  if (musica && existsSync(musica.src)) {
    entradas.push('-stream_loop', '-1', '-i', musica.src)
    const db = Number(musica.db ?? -21)
    filtros.push('[voz]asplit=2[vozm][vozsc]')
    filtros.push(`[${idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:${total},volume=${db}dB,afade=t=in:d=0.8,afade=t=out:st=${Math.max(0, total - 2)}:d=2[mus]`)
    filtros.push('[mus][vozsc]sidechaincompress=threshold=0.03:ratio=6:attack=60:release=450[musd]')
    mezcla.push('[musd]')
  } else {
    filtros.push('[voz]anull[vozm]')
  }
  filtros.push(`${mezcla.join('')}amix=inputs=${mezcla.length}:normalize=0:duration=first,atrim=0:${total}[out]`)
  await exec(ffmpegBin(), ['-v', 'error', '-y', ...entradas, '-filter_complex', filtros.join(';'), '-map', '[out]', '-c:a', 'pcm_s16le', salida], { maxBuffer: 32 * 1024 * 1024 })
  return usados
}

export async function renderizarMontaje({ dir, preparado, runtime, salida = join(dir, 'propio-salida', 'video.mp4'), log = () => {} }) {
  const req = createRequire(join(runtime, 'package.json'))
  const { bundle } = req('@remotion/bundler')
  const { renderMedia, selectComposition, openBrowser } = req('@remotion/renderer')
  const browserExecutable = CHROME.find(existsSync)
  if (!browserExecutable) throw new Error('Se requiere Google Chrome instalado para renderizar.')
  const trabajo = join(dir, 'montaje', 'trabajo')
  await fs.rm(trabajo, { recursive: true, force: true })
  await fs.mkdir(trabajo, { recursive: true })
  await fs.mkdir(dirname(salida), { recursive: true })

  log('Compilando composición…')
  const raiz = join(dir, 'montaje')
  const serveUrl = await bundle({ entryPoint: join(raiz, 'src', 'index.tsx'), rootDir: raiz, publicDir: join(raiz, 'public'), outDir: join(trabajo, 'bundle') })
  const chromiumOptions = { gl: 'angle' }
  const navegador = await openBrowser('chrome', { browserExecutable, chromiumOptions, logLevel: 'error' })
  const soloVideo = join(trabajo, 'video-solo.mp4')
  try {
    const composition = await selectComposition({ serveUrl, id: 'VideoPropio', browserExecutable, chromiumOptions, puppeteerInstance: navegador })
    const concurrency = Math.max(2, Math.min(8, Math.floor(os.cpus().length / 2)))
    log(`Renderizando ${composition.durationInFrames} cuadros (${concurrency} hilos)…`)
    await renderMedia({
      serveUrl, composition, browserExecutable, chromiumOptions, puppeteerInstance: navegador, codec: 'h264', crf: 17,
      pixelFormat: 'yuv420p', colorSpace: 'bt709', x264Preset: 'medium', muted: true, outputLocation: soloVideo, concurrency,
      timeoutInMilliseconds: 120000, logLevel: 'error'
    })
  } finally {
    await navegador.close({ silent: true }).catch(() => {})
  }

  log('Mezclando voz, efectos y música…')
  const { plan, total } = preparado
  const efectos = planSonido(preparado.tramosSalida, plan)
  const mezcla = join(trabajo, 'mezcla.wav')
  const musica = plan.musica?.src ? { src: ruta(dir, plan.musica.src), db: plan.musica.db } : null
  const usados = await mezclar({ dir, voz: preparado.voz, efectos, musica, total, salida: mezcla })
  const crudo = join(trabajo, 'video-crudo.mp4')
  await exec(ffmpegBin(), ['-v', 'error', '-y', '-i', soloVideo, '-i', mezcla, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', crudo])
  log('Masterizando a -14 LUFS…')
  const sonoridad = await masterVideo(crudo, salida, { lufs: REGLAS.lufs, peak: REGLAS.pico })

  log('Auditando…')
  const DURA_GOLPE = { palabra: 0.55, sacudida: 0.35, bn: 0.5, tachado: 0.5, polaroid: 0.4 }
  const intencionales = preparado.tramosSalida.filter((t) => t.golpe).map((t) => [t.t0, t.t0 + (DURA_GOLPE[t.golpe] || 0.4)])
  const auditoria = await comprobarVideoPropio(salida, { formato: plan.formato, hojaOut: join(dirname(salida), 'hoja-revision.png'), intencionales })
  const informe = {
    videoPath: salida,
    duracion: total,
    metricas: preparado.metricas,
    avisosPlan: preparado.avisos,
    efectos: usados,
    sonoridad,
    auditoria: { ok: auditoria.ok, errores: auditoria.errores, avisos: auditoria.avisos, hoja: auditoria.hojaPath }
  }
  await fs.writeFile(join(dir, 'edicion', 'informe-montaje.json'), JSON.stringify(informe, null, 2))
  return informe
}

function buscarRuntime() {
  const candidatos = [
    process.env.TRAMA_VIDEO_RUNTIME,
    join(MOTOR_DIR, '..', '..', 'video-runtime'),
    '/Volumes/Externo/Proyectos/trama-studio/resources/video-runtime',
    '/Volumes/Externo/Applications/TRAMA Studio.app/Contents/Resources/video-runtime'
  ].filter(Boolean)
  return candidatos.find((c) => existsSync(join(c, 'node_modules', 'remotion', 'package.json'))) || null
}

const esMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))
if (esMain) {
  const args = process.argv.slice(2)
  const pos = []
  let planPath = 'edicion/plan-montaje.json'
  let runtime = null
  let soloValidar = false
  let json = false
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--plan') planPath = args[++i]
    else if (args[i] === '--runtime') runtime = args[++i]
    else if (args[i] === '--validar') soloValidar = true
    else if (args[i] === '--json') json = true
    else pos.push(args[i])
  }
  const dir = resolve(pos[0] || '.')
  const salir = (obj, code) => { console.log(json ? JSON.stringify(obj, null, 2) : obj.texto); process.exit(code) }
  ;(async () => {
    const a = await analizarPlan(dir, planPath)
    const resumen = [
      `Plan: ${a.tramosSalida.length} tramos → ${a.piezas.length} piezas sin pausas, ${a.planos.length} planos · ${a.total.toFixed(1)} s`,
      a.metricas.cambios != null ? `Cadencia: cambio cada ${a.metricas.cambioCadaSeg} s · hueco máx ${a.metricas.huecoMaxSinCambio} s · ${a.metricas.cambiosEnGancho} cambios en 0–3 s · ${a.metricas.golpes} golpes` : '',
      ...a.errores.map((e) => `✘ ${e}`),
      ...a.avisos.map((e) => `⚠ ${e}`)
    ].filter(Boolean).join('\n')
    if (a.errores.length || soloValidar) salir({ ok: !a.errores.length, errores: a.errores, avisos: a.avisos, metricas: a.metricas, texto: resumen }, a.errores.length ? 1 : 0)
    runtime = runtime || buscarRuntime()
    if (!runtime) throw new Error('No encuentro el runtime de Remotion (video-runtime). Pásalo con --runtime.')
    if (!json) console.log(resumen)
    const preparado = await prepararMontaje({ dir, planPath, runtime, log: (m) => !json && console.log(`· ${m}`) })
    const informe = await renderizarMontaje({ dir, preparado, runtime, log: (m) => !json && console.log(`· ${m}`) })
    salir({ ok: informe.auditoria.ok, ...informe, texto: [
      `✔ ${informe.videoPath}`,
      `  Sonoridad ${informe.sonoridad.lufs} LUFS · pico ${informe.sonoridad.truePeak} dBTP · ${informe.efectos.length} efectos`,
      ...informe.auditoria.errores.map((e) => `✘ ${e}`),
      ...informe.auditoria.avisos.map((e) => `⚠ ${e}`),
      `  Hoja de revisión: ${informe.auditoria.hoja}`
    ].join('\n') }, informe.auditoria.ok ? 0 : 1)
  })().catch((err) => { console.error(json ? JSON.stringify({ ok: false, error: err.message }) : `✘ ${err.message}`); process.exit(1) })
}
