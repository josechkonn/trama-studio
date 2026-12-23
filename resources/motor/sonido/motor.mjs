// Motor sonoro común a los estilos que mezclan en TRAMA (Flujo, Tutorial web…):
//
//   1. lee el plan de sonido que dejó la IA (sonido/plan.json): si hay música y qué suena en cada categoría
//   2. mide cada efecto elegido (arranque, pico, duración) para que su golpe caiga en el cuadro de su evento
//   3. coloca los efectos en los momentos que da la línea de tiempo del estilo
//   4. hace la pista de música con «ducking»: baja bajo la voz, sube en los silencios largos, con fundidos
//   5. comprueba la mezcla REAL: cada efecto en su cuadro, el sonido que le toca, y la música a su nivel
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { isAbsolute, join, resolve, extname, relative } from 'node:path'
import { ffmpegBin, ffprobeBin } from '../medicion.mjs'
import { perfilDe } from './perfiles.mjs'

const exec = promisify(execFile)
const SR = 48000
const SR_MEDIR = 8000
const AUDIO = /\.(wav|mp3|m4a|aac|ogg|flac|aif|aiff)$/i
const r3 = (v) => Math.round(v * 1000) / 1000
const r1 = (v) => Math.round(v * 10) / 10
const db = (v) => 20 * Math.log10(Math.max(v, 1e-9))
const mediana = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }
const percentil = (a, p) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] }

export const rutaPlan = (proyecto) => join(proyecto, 'sonido', 'plan.json')

/** Cuántos canales tiene un audio (1 si no se sabe). */
export async function canales(archivo) {
  const ffprobe = ffprobeBin()
  try {
    const { stdout } = await exec(ffprobe, ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=channels', '-of', 'csv=p=0', archivo])
    return Number(stdout.trim()) || 1
  } catch { return 1 }
}

/**
 * Filtro a estéreo 48 kHz SIN perder nivel: `aformat` sube el mono a estéreo con -3 dB por canal, y eso
 * dejaría la voz (mono) 3 dB más baja que una música estéreo. El mono se duplica tal cual.
 */
export async function aEstereo(archivo) {
  return (await canales(archivo)) === 1
    ? `aresample=${SR},aformat=sample_fmts=flt,pan=stereo|c0=c0|c1=c0`
    : `aresample=${SR},aformat=sample_fmts=flt:channel_layouts=stereo`
}

// ───────────────────────── El plan ─────────────────────────

export async function leerPlan(proyecto) {
  if (!proyecto) return null
  try { return JSON.parse(await fs.readFile(rutaPlan(proyecto), 'utf8')) } catch { return null }
}

/**
 * Valida el plan contra el perfil del estilo. Forma:
 *   { estilo, musica: { usar, motivo, archivo?, titulo?, fuenteId?, licencia?, autor?, inicio? },
 *     efectos: { <categoria>: { archivo, titulo?, fuenteId?, licencia?, autor? } } }
 * Las rutas pueden ser relativas al proyecto.
 */
export function validarPlan(plan, estilo, proyecto) {
  const errores = []
  const avisos = []
  const perfil = perfilDe(estilo)
  if (!perfil) return { errores: [`El estilo «${estilo}» no tiene perfil sonoro.`], avisos, plan: null }
  if (!plan || typeof plan !== 'object') return { errores: ['El plan está vacío.'], avisos, plan: null }
  const abs = (p) => (p && !isAbsolute(p) && proyecto ? resolve(proyecto, p) : p)
  const dentro = (p) => !proyecto || !relative(resolve(proyecto), resolve(p)).startsWith('..')
  const salida = { estilo, musica: { usar: false, motivo: '' }, efectos: {} }

  const m = plan.musica || {}
  if (typeof m.usar !== 'boolean') errores.push('musica.usar debe ser true o false (decide si el video lleva música).')
  if (!String(m.motivo || '').trim()) errores.push('musica.motivo: explica en una frase por qué lleva o no lleva música.')
  salida.musica = { usar: m.usar === true, motivo: String(m.motivo || '').trim() }
  if (m.usar === true) {
    const a = abs(m.archivo)
    if (!a) errores.push('musica.archivo: falta la pista (descárgala con descargar_sonido o guardar_audio).')
    else if (!AUDIO.test(a)) errores.push(`musica.archivo no es audio: ${m.archivo}`)
    else if (!existsSync(a)) errores.push(`musica.archivo no existe: ${m.archivo}`)
    else if (!dentro(a)) errores.push('musica.archivo debe estar dentro de la carpeta del proyecto.')
    Object.assign(salida.musica, {
      archivo: a,
      titulo: m.titulo || null,
      fuenteId: m.fuenteId || m.epidemicId || null,
      licencia: m.licencia || null,
      autor: m.autor || null,
      inicio: Math.max(0, Number(m.inicio) || 0)
    })
  } else if (perfil.musica.politica === 'recomendada' && m.usar === false) {
    avisos.push(`Este estilo suele llevar música (${perfil.musica.criterio}); confirmaste que no: «${salida.musica.motivo}».`)
  }

  for (const [cat, e] of Object.entries(plan.efectos || {})) {
    if (!perfil.efectos[cat]) { errores.push(`Efecto «${cat}» no existe en ${perfil.nombre}. Categorías: ${Object.keys(perfil.efectos).join(', ')}.`); continue }
    const a = abs(e?.archivo)
    if (!a || !AUDIO.test(a) || !existsSync(a)) { errores.push(`efectos.${cat}.archivo no existe o no es audio: ${e?.archivo}`); continue }
    if (!dentro(a)) { errores.push(`efectos.${cat}.archivo debe estar dentro de la carpeta del proyecto.`); continue }
    salida.efectos[cat] = {
      archivo: a,
      titulo: e.titulo || null,
      fuenteId: e.fuenteId || e.epidemicId || null,
      licencia: e.licencia || null,
      autor: e.autor || null
    }
  }
  for (const [cat, e] of Object.entries(perfil.efectos)) if (!salida.efectos[cat] && !e.kit) avisos.push(`«${cat}» no tiene sonido elegido ni kit: esos momentos quedarán sin efecto.`)
  return { errores, avisos, plan: errores.length ? null : salida }
}

// ───────────────────────── Medir audio ─────────────────────────

export async function decodificar(archivo, { sr = SR_MEDIR, desde = 0, dur = null, bucle = false } = {}) {
  const args = ['-nostdin', '-v', 'error']
  if (bucle) args.push('-stream_loop', '-1')
  if (desde) args.push('-ss', String(desde))
  args.push('-i', archivo)
  if (dur) args.push('-t', String(dur))
  // A mono promediando (L+R)/2: el `-ac 1` de ffmpeg suma a -3 dB y un estéreo mediría 3 dB más fuerte que su mono.
  if ((await canales(archivo)) >= 2) args.push('-af', 'pan=mono|c0=0.5*c0+0.5*c1')
  args.push('-f', 'f32le', '-ac', '1', '-ar', String(sr), '-')
  const { stdout } = await exec(ffmpegBin(), args, { encoding: 'buffer', maxBuffer: 1024 * 1024 * 1024 })
  return new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + Math.floor(stdout.byteLength / 4) * 4))
}

/** RMS por ventanas (en dB). */
export function rmsVentanas(x, sr, ventana) {
  const n = Math.max(1, Math.round(ventana * sr))
  const salida = new Float32Array(Math.ceil(x.length / n))
  for (let w = 0; w < salida.length; w++) {
    let s = 0
    const a = w * n, b = Math.min(x.length, a + n)
    for (let i = a; i < b; i++) s += x[i] * x[i]
    salida[w] = db(Math.sqrt(s / Math.max(1, b - a)))
  }
  return salida
}

/** Dónde arranca y dónde está la parte más fuerte de un efecto (en segundos desde el inicio del archivo). */
export function medirEfecto(x, sr = SR_MEDIR) {
  const v = 0.002
  const e = rmsVentanas(x, sr, v)
  let pico = -Infinity, iPico = 0
  for (let i = 0; i < e.length; i++) if (e[i] > pico) { pico = e[i]; iPico = i }
  const ataque = e.findIndex((d) => d > pico - 20)
  // el pico «percibido»: la ventana de 20 ms más fuerte
  const e20 = rmsVentanas(x, sr, 0.02)
  let p20 = -Infinity, i20 = 0
  for (let i = 0; i < e20.length; i++) if (e20[i] > p20) { p20 = e20[i]; i20 = i }
  return { dur: r3(x.length / sr), ataque: r3(Math.max(0, ataque) * v), pico: r3(i20 * 0.02 + 0.01), nivelPico: r1(pico), silencioso: pico < -50, iPico }
}

// ───────────────────────── Elegir y colocar efectos ─────────────────────────

/** Las tomas del kit de una categoría que existen en disco (una o varias para rotar). */
function tomasDelKit(def, skillsDir) {
  if (!skillsDir) return []
  const tomas = def.tomas?.length ? def.tomas : def.kit ? [def.kit] : []
  return tomas
    .map((t) => ({ ...t, archivo: join(skillsDir, t.estilo, 'sfx', t.archivo) }))
    .filter((t) => existsSync(t.archivo))
}

/** categoría → { archivo, offset, vol, alinear, origen } (y `tomas` solo cuando de verdad hay varias tomas). */
export async function resolverSonidos(estilo, plan, { skillsDir } = {}) {
  const perfil = perfilDe(estilo)
  const sonidos = {}
  for (const [cat, def] of Object.entries(perfil?.efectos || {})) {
    const elegido = plan?.efectos?.[cat]
    // Lo elegido en el plan manda: una sola toma, sin rotación. Si no, las tomas grabadas del kit del estilo.
    const tomas = elegido ? [{ archivo: elegido.archivo }] : tomasDelKit(def, skillsDir)
    if (!tomas.length) continue
    const origen = elegido ? 'elegido' : 'kit'
    const resueltas = []
    let error = null
    for (const [i, toma] of tomas.entries()) {
      let medida = null
      try { medida = medirEfecto(await decodificar(toma.archivo, { dur: Math.max(def.maxDur * 2, 6) })) } catch (e) { error = `no se pudo leer: ${e.message}`; continue }
      // El kit puede traer su desfase afinado a mano para su toma base; las demás se miden una por una.
      const offset = i === 0 && origen === 'kit' && Number.isFinite(def.kitOffset) ? def.kitOffset : def.alinear === 'pico' ? medida.pico : medida.ataque
      resueltas.push({ archivo: toma.archivo, offset, ganancia: toma.ganancia ?? 1, medida })
    }
    if (!resueltas.length) { sonidos[cat] = { archivo: tomas[0].archivo, origen, error }; continue }
    const base = resueltas[0]
    // Una sola toma es el caso de siempre: mismo objeto que antes, sin el campo de variantes.
    sonidos[cat] = {
      archivo: base.archivo, origen, offset: base.offset, vol: def.vol, alinear: def.alinear, maxDur: def.maxDur, medida: base.medida, titulo: elegido?.titulo || null,
      ...(resueltas.length > 1 ? { tomas: resueltas } : {})
    }
  }
  return sonidos
}

/** Los sonidos del kit sin medir (síncrono): para planificar sin tocar el disco. */
export function sonidosKit(estilo, skillsDir) {
  const perfil = perfilDe(estilo)
  const s = {}
  for (const [cat, def] of Object.entries(perfil?.efectos || {})) {
    const tomas = tomasDelKit(def, skillsDir).map((t) => ({ archivo: t.archivo, offset: def.kitOffset || 0, ganancia: t.ganancia ?? 1 }))
    if (!tomas.length) continue
    s[cat] = {
      archivo: tomas[0].archivo, origen: 'kit', offset: tomas[0].offset, vol: def.vol, alinear: def.alinear, maxDur: def.maxDur,
      ...(tomas.length > 1 ? { tomas } : {})
    }
  }
  return s
}

/**
 * Pone cada evento del estilo en su sonido: [{ancla, tipo, vol?}] → [{t, archivo, vol, categoria, ancla, tipo}].
 * `t` es cuándo empieza el ARCHIVO: el ancla menos su desfase, así el golpe cae en el cuadro del evento. Las tomas de
 * una categoría rotan en el orden en que sus eventos realmente suenan, así un montaje largo no repite el mismo sample.
 * Como mucho un efecto cada 0,12 s (salvo los ticks de un contador).
 */
export function colocar(eventos, sonidos, estilo) {
  const perfil = perfilDe(estilo)
  const salida = []
  const vueltas = new Map()
  for (const ev of [...eventos].sort((a, b) => a.ancla - b.ancla)) {
    const categoria = perfil?.eventos?.[ev.tipo]
    const s = categoria && sonidos[categoria]
    if (!s || s.error) continue
    const tomas = s.tomas?.length > 1 ? s.tomas : null
    const vuelta = tomas ? vueltas.get(categoria) || 0 : 0
    const toma = tomas ? tomas[vuelta % tomas.length] : null
    const t = ev.ancla - (toma ? toma.offset : s.offset || 0)
    const previo = salida.at(-1)
    if (previo && t - previo.t < 0.12 && categoria !== 'tick') continue
    // La vuelta avanza solo cuando el evento suena de verdad (los que caen antes de cero se descartan abajo).
    if (tomas && t >= 0) vueltas.set(categoria, vuelta + 1)
    const volumen = ev.vol ?? s.vol
    salida.push({
      t: r3(t), archivo: toma ? toma.archivo : s.archivo,
      vol: toma && toma.ganancia !== 1 ? r3(volumen * toma.ganancia) : volumen,
      categoria, ancla: r3(ev.ancla), tipo: ev.tipo
    })
  }
  return salida.filter((e) => e.t >= 0)
}

/** Limita el RMS y pico de un efecto para que ningún archivo suene estridente frente a los demás. */
function nivelarEfecto(m) {
  let sumSq = 0, peak = 0
  for (let i = 0; i < m.length; i++) {
    const a = Math.abs(m[i])
    sumSq += m[i] * m[i]
    if (a > peak) peak = a
  }
  const rms = Math.sqrt(sumSq / Math.max(1, m.length))
  const maxRms = 0.251 // -12 dBFS
  const maxPeak = 0.891 // -1 dBFS
  const gain = Math.min(1, rms > maxRms ? maxRms / rms : 1, peak > maxPeak ? maxPeak / peak : 1)
  if (gain >= 0.99) return m
  const out = new Float32Array(m.length)
  for (let i = 0; i < m.length; i++) out[i] = m[i] * gain
  return out
}

/** La pista de efectos (mono 48 kHz, WAV 16 bits). Corta cada efecto a su duración máxima con un fundido. */
export async function pistaEfectos(eventos, total, salida, { sonidos = {} } = {}) {
  const pista = new Float32Array(Math.ceil((total + 1) * SR))
  const cache = new Map()
  for (const e of eventos) {
    if (!cache.has(e.archivo)) cache.set(e.archivo, nivelarEfecto(await decodificar(e.archivo, { sr: SR })))
    const m = cache.get(e.archivo)
    const max = Math.min(m.length, Math.round((sonidos[e.categoria]?.maxDur || 30) * SR))
    const cola = Math.min(max, Math.round(0.05 * SR))
    const i0 = Math.round(e.t * SR)
    for (let i = 0; i < max && i0 + i < pista.length; i++) {
      if (i0 + i < 0) continue
      const f = i > max - cola ? (max - i) / cola : 1
      pista[i0 + i] += m[i] * e.vol * f
    }
  }
  const crudo = `${salida}.f32`
  await fs.writeFile(crudo, Buffer.from(pista.buffer))
  try { await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', crudo, '-t', total.toFixed(3), '-c:a', 'pcm_s16le', salida]) }
  finally { await fs.rm(crudo, { force: true }) }
  return salida
}

// ───────────────────────── Música con ducking ─────────────────────────

const VENTANA = 0.01

/** Qué ventanas de 10 ms tienen voz, y el nivel de referencia de la voz (dB). */
export function actividadVoz(voz, sr = SR_MEDIR) {
  const e = rmsVentanas(voz, sr, VENTANA)
  const sonando = [...e].filter((d) => d > -50)
  const ref = sonando.length ? mediana(sonando) : NaN
  const umbral = Number.isFinite(ref) ? Math.max(-55, ref - 18) : Infinity
  return { e, ref, activa: Uint8Array.from(e, (d) => (d > umbral ? 1 : 0)) }
}

/**
 * La envolvente de ganancia de la música, una por cada 10 ms (lineal).
 * Retención tras cada palabra, huecos cortos siguen abajo, anticipa la bajada (`ataque`) y sube despacio.
 */
export function envolvente({ activa, n, gBase, perfil, direccion = [] }) {
  const m = perfil.musica
  const paso = VENTANA
  const ducha = new Uint8Array(n)
  for (let i = 0; i < n; i++) ducha[i] = activa?.[i] || 0
  // retención: sigue abajo un rato después de cada palabra
  const ret = Math.round(m.retencion / paso)
  for (let i = 0, ultimo = -1e9; i < n; i++) { if (activa?.[i]) ultimo = i; else if (i - ultimo <= ret) ducha[i] = 1 }
  // huecos más cortos que huecoMin no suben
  const min = Math.round(m.huecoMin / paso)
  for (let i = 0; i < n;) {
    if (ducha[i]) { i++; continue }
    let j = i
    while (j < n && !ducha[j]) j++
    const borde = i === 0 || j === n
    if (!borde && j - i < min) ducha.fill(1, i, j)
    i = j
  }
  // anticipación: ya está abajo cuando entra la voz
  const ant = Math.round(m.ataque / paso)
  for (let i = 0; i < n; i++) if (ducha[i] && !ducha[i - 1]) for (let k = Math.max(0, i - ant); k < i; k++) ducha[k] = 2
  const arriba = gBase + (m.hueco - m.bajoVoz)
  const rango = Math.abs(arriba - gBase) || 1
  const bajar = rango * paso / Math.max(m.ataque, paso)
  const subir = rango * paso / Math.max(m.liberacion, paso)
  const g = new Float32Array(n)
  let actual = ducha[0] ? gBase : arriba
  for (let i = 0; i < n; i++) {
    const objetivo = ducha[i] ? gBase : arriba
    actual = objetivo < actual ? Math.max(objetivo, actual - bajar) : Math.min(objetivo, actual + subir)
    g[i] = actual
  }
  // fundidos de entrada y salida
  const entrada = Math.round(m.entrada / paso), salida = Math.round(m.salida / paso)
  const lineal = Float32Array.from(g, (d) => 10 ** (d / 20))
  for (let i = 0; i < Math.min(entrada, n); i++) lineal[i] *= i / entrada
  for (let i = 0; i < Math.min(salida, n); i++) lineal[n - 1 - i] *= i / salida
  // Fade down before a cut and recover after it. Short shots share the available ramp time.
  for (const [i, tramo] of direccion.entries()) {
    const desde = Math.max(0, Math.round(tramo.inicio / paso))
    const hasta = Math.min(n, Math.round(tramo.fin / paso))
    const entrada = Math.min(0.4 / paso, (hasta - desde) / 2)
    const salida = Math.min(0.22 / paso, (hasta - desde) / 2)
    const antes = Math.min(tramo.nivel, direccion[i - 1]?.nivel ?? tramo.nivel)
    const despues = Math.min(tramo.nivel, direccion[i + 1]?.nivel ?? tramo.nivel)
    for (let j = desde; j < hasta; j++) {
      const subir = antes + (tramo.nivel - antes) * (j - desde) / entrada
      const bajar = despues + (tramo.nivel - despues) * (hasta - j) / salida
      lineal[j] *= Math.min(tramo.nivel, subir, bajar)
    }
  }
  return { lineal, dB: g, ducha }
}

/**
 * Hace la pista de música ya mezclada (estéreo 48 kHz) a partir de la voz.
 * Devuelve { archivo, gBase, vozRef, musicaRef } o null si no hay música.
 */
export async function mezclarMusica({ voz, musica, inicio = 0, total, perfil, salida, direccion = [] }) {
  if (!musica || !existsSync(musica)) return null
  const n = Math.ceil(total / VENTANA)
  const vozPcm = voz && existsSync(voz) ? await decodificar(voz, { dur: total }) : null
  const act = vozPcm ? actividadVoz(vozPcm) : { ref: NaN, activa: null }
  const vozRef = Number.isFinite(act.ref) ? act.ref : -20
  const crudo = await decodificar(musica, { desde: inicio, dur: total, bucle: true })
  const eMus = [...rmsVentanas(crudo, SR_MEDIR, 0.05)].filter((d) => d > -60)
  if (!eMus.length) throw new Error('La pista de música está en silencio.')
  const musicaRef = mediana(eMus)
  const gBase = vozRef + perfil.musica.bajoVoz - musicaRef
  const { lineal } = envolvente({ activa: act.activa, n, gBase, perfil, direccion })
  // la envolvente a 1 kHz (interpolada) y ffmpeg la multiplica por la música
  const k = 10
  const env = new Float32Array(n * k)
  for (let i = 0; i < n; i++) { const a = lineal[i], b = lineal[Math.min(n - 1, i + 1)]; for (let j = 0; j < k; j++) env[i * k + j] = a + (b - a) * j / k }
  const envArchivo = `${salida}.env.f32`
  await fs.writeFile(envArchivo, Buffer.from(env.buffer))
  const eqMusica = perfil.musica.realceBajos ? ',equalizer=f=80:width_type=o:width=1.2:g=5,equalizer=f=2800:width_type=o:width=1.4:g=-2' : ''
  try {
    await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y',
      '-stream_loop', '-1', ...(inicio ? ['-ss', String(inicio)] : []), '-i', musica,
      '-f', 'f32le', '-ar', '1000', '-ac', '1', '-i', envArchivo,
      '-filter_complex', `[0:a]${await aEstereo(musica)}${eqMusica},atrim=0:${total.toFixed(3)},asetpts=N/SR/TB[m];[1:a]aresample=${SR},aformat=sample_fmts=flt,pan=stereo|c0=c0|c1=c0,apad[e];[m][e]amultiply,atrim=0:${total.toFixed(3)}[o]`,
      '-map', '[o]', '-c:a', 'pcm_s24le', '-t', total.toFixed(3), salida], { maxBuffer: 64 * 1024 * 1024 })
  } finally { await fs.rm(envArchivo, { force: true }) }
  return { archivo: salida, gBase: r1(gBase), vozRef: r1(vozRef), musicaRef: r1(musicaRef) }
}

// ───────────────────────── Comprobar ─────────────────────────

/** Cada efecto en su cuadro (medido en la pista de efectos real), con el sonido de su categoría. */
export async function comprobarEfectos({ eventos, sonidos, pista, estilo, fps = 30 }) {
  const errores = [], avisos = []
  const perfil = perfilDe(estilo)
  const enLaCategoria = (s, archivo) => s.archivo === archivo || Boolean(s.tomas?.some((t) => t.archivo === archivo))
  for (const [cat, s] of Object.entries(sonidos)) {
    if (s.error) { errores.push(`«${cat}»: ${s.error}`); continue }
    for (const medida of s.tomas?.length ? s.tomas.map((t) => t.medida) : [s.medida]) {
      if (medida?.silencioso) errores.push(`«${cat}» (${s.titulo || s.archivo}) está en silencio.`)
    }
    if (s.medida && s.medida.dur > s.maxDur * 1.5 && s.origen === 'elegido') avisos.push(`«${cat}» dura ${s.medida.dur} s (máx. ${s.maxDur} s): se recorta con un fundido.`)
    if (s.origen === 'elegido' && s.alinear === 'ataque' && s.medida?.ataque > 0.25) avisos.push(`«${cat}» tarda ${s.medida.ataque} s en sonar; se adelanta para que caiga en su cuadro.`)
  }
  // el sonido que le toca a cada evento (cualquiera de las tomas de su categoría)
  for (const e of eventos) {
    const esperado = perfil?.eventos?.[e.tipo]
    if (e.categoria !== esperado) errores.push(`${e.tipo} en ${e.ancla} s suena como «${e.categoria}» y le toca «${esperado}».`)
    else if (sonidos[esperado] && !enLaCategoria(sonidos[esperado], e.archivo)) errores.push(`${e.tipo} en ${e.ancla} s no usa el sonido elegido para «${esperado}».`)
  }
  // dónde suena de verdad: en la pista ya hecha, cada efecto aislado (sin vecinos a menos de 0,3 s)
  const x = await decodificar(pista, { sr: SR_MEDIR })
  const tol = { ataque: Math.max(0.035, 1.2 / fps), pico: 0.09 }
  let medidos = 0, enSuCuadro = 0
  const fuera = []
  eventos.forEach((e, i) => {
    if (e.categoria === 'tick') return
    const aislado = (!eventos[i - 1] || e.ancla - eventos[i - 1].ancla > 0.3) && (!eventos[i + 1] || eventos[i + 1].ancla - e.ancla > 0.3)
    if (!aislado) return
    const s = sonidos[e.categoria]
    const v = s.alinear === 'pico' ? 0.3 : 0.12
    // hacia adelante se mira hasta 0,6 s (un efecto atrasado tiene que verse), sin llegar al siguiente evento
    const hasta = Math.min(e.ancla + 0.6, eventos[i + 1] ? eventos[i + 1].ancla - 0.05 : Infinity)
    const a = Math.max(0, Math.round((e.ancla - v) * SR_MEDIR)), b = Math.min(x.length, Math.round(Math.max(e.ancla + v, hasta) * SR_MEDIR))
    if (b - a < 16) return
    const m = medirEfecto(x.subarray(a, b))
    if (m.silencioso) { fuera.push(`${e.tipo} en ${e.ancla} s: no suena nada`); medidos++; return }
    const real = a / SR_MEDIR + (s.alinear === 'pico' ? m.pico : m.ataque)
    const desfase = real - e.ancla
    medidos++
    if (Math.abs(desfase) <= tol[s.alinear]) enSuCuadro++
    else fuera.push(`${e.tipo} («${e.categoria}») en ${e.ancla} s suena ${desfase > 0 ? 'tarde' : 'antes'} por ${Math.round(Math.abs(desfase) * 1000)} ms`)
  })
  if (fuera.length) errores.push(...fuera.slice(0, 8), ...(fuera.length > 8 ? [`… y ${fuera.length - 8} más fuera de su cuadro`] : []))
  return { errores, avisos, medidos, enSuCuadro }
}

/** La música baja bajo la voz, sube en los silencios y nunca tapa la voz. Medido en las pistas reales. */
export async function comprobarMusica({ voz, musicaOriginal, inicio = 0, musicaMezcla, total, perfil, direccion = [] }) {
  const errores = [], avisos = []
  const m = perfil.musica
  const mezcla = await decodificar(musicaMezcla, { dur: total })
  const original = await decodificar(musicaOriginal, { desde: inicio, dur: total, bucle: true })
  const vozPcm = voz && existsSync(voz) ? await decodificar(voz, { dur: total }) : null
  const w = 0.05
  const eMez = rmsVentanas(mezcla, SR_MEDIR, w)
  const eOri = rmsVentanas(original, SR_MEDIR, w)
  const nW = Math.min(eMez.length, eOri.length)
  const borde = (i) => i * w < m.entrada + 0.3 || i * w > total - m.salida - 0.3
  if (!vozPcm) {
    const nivel = mediana([...eMez].filter((d) => d > -70))
    return { errores, avisos, metricas: { sinVoz: true, nivelMusica: r1(nivel) } }
  }
  const act = actividadVoz(vozPcm)
  const eVoz = rmsVentanas(vozPcm, SR_MEDIR, w)
  // por ventana de 50 ms: ¿hay voz? ¿es un hueco largo (ya subida)?
  const k = Math.round(w / VENTANA)
  const conVoz = (i) => { for (let j = i * k; j < (i + 1) * k; j++) if (act.activa[j]) return true; return false }
  const largo = Math.round((m.huecoMin + m.liberacion + 0.3) / w)
  const enHueco = new Uint8Array(nW)
  for (let i = 0; i < nW;) {
    if (conVoz(i)) { i++; continue }
    let j = i
    while (j < nW && !conVoz(j)) j++
    if (j - i >= largo) for (let q = i + Math.round((m.liberacion + 0.2) / w); q < j - Math.round(m.ataque / w) - 1; q++) enHueco[q] = 1
    i = j
  }
  // Compare ducking at equal score gain. The masking check still uses the actual mix.
  const curva = direccion.length ? envolvente({ activa: null, n: Math.ceil(total / VENTANA), gBase: 0,
    perfil: { musica: { ...m, hueco: m.bajoVoz, entrada: 0, salida: 0 } }, direccion }).lineal : null
  const objetivos = []
  const gananciaVoz = [], gananciaHueco = [], relVoz = [], encima = [], relHueco = []
  for (let i = 0; i < nW; i++) {
    if (borde(i) || eOri[i] < -55) continue
    const nivel = curva ? curva[i * k + Math.floor(k / 2)] : 1
    if (!(nivel > 0.05)) continue
    const g = eMez[i] - eOri[i] - 20 * Math.log10(nivel)
    if (conVoz(i) && eVoz[i] > act.ref - 10) { objetivos.push(m.bajoVoz + 20 * Math.log10(nivel)); gananciaVoz.push(g); relVoz.push(eMez[i] - act.ref); encima.push(eMez[i] - eVoz[i]) }
    else if (enHueco[i]) { gananciaHueco.push(g); relHueco.push(eMez[i] - act.ref) }
  }
  const met = { vozRef: r1(act.ref), ventanasConVoz: relVoz.length, ventanasHueco: relHueco.length }
  if (relVoz.length < 10) { avisos.push('Muy poca voz para medir la música bajo la voz.'); return { errores, avisos, metricas: met } }
  met.bajoVoz = r1(mediana(relVoz))
  met.bajoVozObjetivo = r1(mediana(objetivos))
  met.musicaSobreVozP90 = r1(percentil(encima, 0.9))
  if (met.musicaSobreVozP90 > -6) errores.push(`La música tapa la voz: en el 10 % más fuerte queda a ${met.musicaSobreVozP90} dB de la voz (debe quedar al menos 6 dB por debajo).`)
  if (Math.abs(met.bajoVoz - met.bajoVozObjetivo) > 4) avisos.push(`Bajo la voz la música queda a ${met.bajoVoz} dB (objetivo ${met.bajoVozObjetivo} dB): la pista cambia mucho de intensidad.`)
  if (gananciaHueco.length >= 6) {
    met.subidaEnHuecos = r1(mediana(gananciaHueco) - mediana(gananciaVoz))
    met.subidaObjetivo = r1(m.hueco - m.bajoVoz)
    met.enHuecos = r1(mediana(relHueco))
    if (Math.abs(met.subidaEnHuecos - met.subidaObjetivo) > 2) errores.push(`La música no sube lo que debe en los silencios: sube ${met.subidaEnHuecos} dB y debía subir ${met.subidaObjetivo} dB.`)
  } else met.subidaEnHuecos = null
  return { errores, avisos, metricas: met }
}

// ───────────────────────── Todo junto ─────────────────────────

/**
 * La mezcla completa de un estilo que monta en TRAMA: efectos en su cuadro, música (si el plan la pide) con
 * ducking, voz; y la comprobación de todo. Devuelve el WAV/MOV crudo listo para masterizar y el informe.
 *
 *   eventos: [{ancla, tipo, vol?}] de la línea de tiempo del estilo
 *   musicaLegada: la pista que se dejaba antes en fuentes/musica.* (se usa si no hay plan)
 */
export async function mezclarSonido({ estilo, proyecto, skillsDir, soloVideo, voz, eventos, total, trabajo, salida, musicaLegada = null, inicioMusica = null, fps = 30, direccion = [] }) {
  const base = perfilDe(estilo)
  if (!base) throw new Error(`El estilo «${estilo}» no tiene perfil sonoro.`)
  // Leave headroom for the loudest parts of a song, even at a reveal.
  const perfil = direccion.length ? { ...base, musica: { ...base.musica,
    bajoVoz: Math.min(-12.25, base.musica.bajoVoz), hueco: Math.min(-3, base.musica.hueco),
    entrada: Math.min(0.08, base.musica.entrada), salida: Math.min(0.65, base.musica.salida) } } : base
  const planCrudo = await leerPlan(proyecto)
  const validado = planCrudo ? validarPlan(planCrudo, estilo, proyecto) : { errores: [], avisos: [], plan: null }
  const avisos = [...validado.avisos]
  if (validado.errores.length) avisos.push(`El plan de sonido tiene errores y se usa el kit del estilo: ${validado.errores.join(' · ')}`)
  const plan = validado.plan
  const sonidos = await resolverSonidos(estilo, plan, { skillsDir })
  const colocados = colocar(eventos, sonidos, estilo)
  const pista = join(trabajo, 'efectos.wav')
  await pistaEfectos(colocados, total, pista, { sonidos })

  const usarMusica = plan ? plan.musica.usar : !!musicaLegada
  const musica = plan?.musica.usar ? plan.musica.archivo : !plan ? musicaLegada : null
  const inicio = plan?.musica.inicio || inicioMusica || 0
  let mus = null
  if (usarMusica && musica) mus = await mezclarMusica({ voz, musica, inicio, total, perfil, direccion, salida: join(trabajo, 'musica-mezcla.wav') })

  const entradas = ['-i', soloVideo, '-i', pista]
  const fuentes = ['[sfx]']
  let grafo = `[1:a]${await aEstereo(pista)}[sfx]`
  if (voz && existsSync(voz)) { entradas.push('-i', voz); grafo += `;[${entradas.length / 2 - 1}:a]${await aEstereo(voz)},apad[voz]`; fuentes.unshift('[voz]') }
  if (mus) { entradas.push('-i', mus.archivo); grafo += `;[${entradas.length / 2 - 1}:a]${await aEstereo(mus.archivo)},apad[mus]`; fuentes.push('[mus]') }
  grafo += `;${fuentes.join('')}amix=inputs=${fuentes.length}:normalize=0:duration=longest,atrim=0:${total.toFixed(3)}[aout]`
  await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', ...entradas, '-filter_complex', grafo, '-map', '0:v:0', '-map', '[aout]', '-c:v', 'copy', '-c:a', 'pcm_s16le', '-t', total.toFixed(3), salida], { maxBuffer: 64 * 1024 * 1024 })

  const ef = await comprobarEfectos({ eventos: colocados, sonidos, pista, estilo, fps })
  const mu = mus ? await comprobarMusica({ voz, musicaOriginal: musica, inicio, musicaMezcla: mus.archivo, total, perfil, direccion }) : { errores: [], avisos: [], metricas: null }
  const informe = {
    estilo,
    plan: plan ? 'sonido/plan.json' : null,
    musica: mus ? { ...(direccion.length ? { direccion } : {}), archivo: musica, titulo: plan?.musica.titulo || null, motivo: plan?.musica.motivo || 'música de fuentes/', ...mus, ...mu.metricas } : { usar: false, motivo: plan?.musica.motivo || 'sin música' },
    // Las tomas que de verdad sonaron, cada una con su desfase y su ganancia (no solo la primera de la categoría).
    efectos: Object.fromEntries(Object.entries(sonidos).map(([c, s]) => [c, {
      origen: s.origen, titulo: s.titulo, archivo: s.archivo, desfase: s.offset, alinear: s.alinear,
      usos: colocados.filter((e) => e.categoria === c).length,
      ...(s.tomas?.length > 1 ? { tomas: s.tomas.map((t) => ({ archivo: t.archivo, desfase: t.offset, ganancia: t.ganancia ?? 1, usos: colocados.filter((e) => e.categoria === c && e.archivo === t.archivo).length })) } : {})
    }])),
    colocados: colocados.length,
    medidos: ef.medidos,
    enSuCuadro: ef.enSuCuadro,
    errores: [...ef.errores, ...mu.errores],
    avisos: [...avisos, ...ef.avisos, ...mu.avisos]
  }
  await fs.writeFile(join(trabajo, 'sonido-informe.json'), JSON.stringify({ ...informe, eventos: colocados }, null, 1))
  return informe
}

/** Una línea para el chat. */
export function resumirInforme(inf) {
  const partes = [`${inf.colocados} efectos (${inf.enSuCuadro}/${inf.medidos} medidos en su cuadro)`]
  const elegidos = Object.entries(inf.efectos).filter(([, s]) => s.origen === 'elegido').map(([c]) => c)
  if (elegidos.length) partes.push(`elegidos: ${elegidos.join(', ')}`)
  if (inf.musica?.archivo) partes.push(`música${inf.musica.titulo ? ` «${inf.musica.titulo}»` : ''} a ${inf.musica.bajoVoz ?? '?'} dB bajo la voz${inf.musica.subidaEnHuecos != null ? `, +${inf.musica.subidaEnHuecos} dB en silencios` : ''}`)
  else partes.push(`sin música (${inf.musica?.motivo || '—'})`)
  return partes.join(' · ')
}
