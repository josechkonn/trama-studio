// The words of a film in sequence. «off» lines (a narrator, a thought, whoever holds the camera) are spoken by the studio's
// voice and laid over the picture; «camara» lines are said by someone whose lips are seen, so the clip itself brings them.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, promises as fs } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { resolverBinario } from '../plataforma.mjs'
import { escapar, tiempoAss } from '../montaje-material/acabado.mjs'

const exec = promisify(execFile)
const falla = (mensaje) => Object.assign(new Error(mensaje), { status: 400 })
const AIRE = 0.12, COLA = 0.3, PRISA = 1.15
/** Seconds that a sentence takes at a calm pace; only for lines that do not have their audio yet. */
export const duraDicho = (texto) => 0.25 + String(texto).trim().split(/\s+/).length / 2.7

/**
 * When each line is heard: at its moment, after the one before, and before the film ends. Lines are moved first and only then
 * hurried a little. `voces`: [{ t, dura }] in order. Returns null when they do not fit.
 */
export function colocarVoces(voces, total) {
  const suma = voces.reduce((s, v) => s + v.dura + AIRE, 0), sitio = total - COLA
  const prisa = Math.max(1, suma / sitio)
  if (prisa > PRISA) return null
  const r = []
  for (const v of voces) r.push({ ...v, prisa, dura: v.dura / prisa, t: Math.max(v.t, r.length ? r.at(-1).t + r.at(-1).dura + AIRE : 0) })
  let tope = sitio
  for (const v of [...r].reverse()) { v.t = Math.max(0, Math.min(v.t, tope - v.dura)); tope = v.t - AIRE }
  return r
}

const normal = (t) => String(t).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/[a-z0-9]+/g) || []

/**
 * Where to cut a take that says several lines: the middle of the longest silence between the last word recognised of a line
 * and the first of the next one. `oidas`: [{ text, start, end }]. Returns null when a border cannot be told.
 */
export function cortesDeToma(textos, oidas) {
  const a = textos.flatMap((t, linea) => normal(t).map((x) => ({ x, linea }))), b = oidas.flatMap((p, k) => normal(p.text).map((x) => ({ x, k })))
  const n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i].x === b[j].x ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const oida = textos.map(() => [])
  for (let i = 0, j = 0; i < n && j < m;) { if (a[i].x === b[j].x) { oida[a[i++].linea].push(b[j++].k) } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++ }
  const cortes = []
  for (let l = 1; l < textos.length; l++) {
    if (!oida[l - 1].length || !oida[l].length) return null
    let mejor = null
    for (let k = oida[l - 1].at(-1); k < oida[l][0]; k++) { const hueco = oidas[k + 1].start - oidas[k].end; if (!mejor || hueco > mejor.hueco) mejor = { hueco, t: (oidas[k + 1].start + oidas[k].end) / 2 } }
    if (!mejor || mejor.hueco < 0.12) return null
    cortes.push(mejor.t)
  }
  return cortes
}

/**
 * Speaks the «off» lines that are missing. All the lines of a person are recorded in one take, with one tone, and then cut:
 * asked for another emotion in each line, the same voice moves up to ten semitones and sounds like someone else. What was already spoken with the same words and voice is kept.
 */
export async function decirVoces({ carpeta, voces, voz = {}, sintetizar, transcribe = null }) {
  if (!voces.length) return []
  if (!sintetizar) throw falla('La escena lleva voz y no hay ningún motor de voz conectado. Configúralo en Opciones → Voz.')
  const dir = join(carpeta, 'cine', 'voz'), dichas = []
  await fs.mkdir(dir, { recursive: true })
  for (const [quien, suyas] of Map.groupBy(voces.map((v, i) => ({ ...v, i, texto: v.texto.trim() })), (v) => v.voz || '')) {
    const pedido = {
      ...voz, texto: suyas.map((v) => v.texto).join('\n\n'), ...(quien ? { selectedVoice: quien, elevenLabsVoiceId: '', voiceStudioVoiceId: '' } : {}),
      estiloInstruccion: [suyas.length > 1 && 'La misma persona y el mismo timbre de principio a fin, con una pausa clara entre párrafos', suyas.find((v) => v.tono?.trim())?.tono.trim(), voz.estiloInstruccion].filter(Boolean).join('. ')
    }
    const base = join(dir, createHash('sha256').update(JSON.stringify(pedido)).digest('hex').slice(0, 16)), archivo = (k) => `${base}_${k}.wav`
    if (!suyas.every((_, k) => existsSync(archivo(k)))) await grabar({ base, archivo, pedido, textos: suyas.map((v) => v.texto), sintetizar, transcribe })
    for (const [k, v] of suyas.entries()) {
      const { stdout } = await exec(resolverBinario('ffprobe'), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', archivo(k)])
      const dura = Number(stdout.trim())
      if (!(dura > 0.1)) { await fs.rm(archivo(k), { force: true }); throw falla(`La voz de «${v.texto}» salió vacía. Vuelve a intentarlo.`) }
      dichas[v.i] = { texto: v.texto, archivo: archivo(k), dura }
    }
  }
  return dichas
}

async function grabar({ base, archivo, pedido, textos, sintetizar, transcribe }) {
  const crudos = []
  const pide = async (p) => { const salida = `${base}.crudo${crudos.length}.wav`; crudos.push(salida); const r = await sintetizar({ ...p, salida }); return { audio: r?.audioPath || salida, motor: r?.provider } }
  try {
    const { audio, motor } = await pide(pedido)
    let partes = [{ audio }]
    if (textos.length > 1) {
      const cortes = transcribe ? cortesDeToma(textos, await transcribe(audio, { cifrasEnLetra: true }).catch(() => [])) : null
      if (cortes) partes = textos.map((_, k) => ({ audio, desde: cortes[k - 1] ?? 0, hasta: cortes[k] }))
      else {
        // The take could not be cut: line by line, but always with the engine that spoke first.
        partes = []
        for (const texto of textos) {
          const r = await pide({ ...pedido, texto, ...(motor ? { voiceProvider: motor } : {}) })
          if (r.motor !== motor) throw falla('El motor de voz cambió a mitad de la escena y la misma persona sonaría con dos voces. Vuelve a intentarlo o elige otra voz en Opciones → Voz. No gasté créditos.')
          partes.push(r)
        }
      }
    }
    // Without the silence around it, the line starts exactly where the sequence says.
    const calla = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03'
    for (const [k, p] of partes.entries()) {
      const tramo = p.desde === undefined ? '' : `atrim=${p.desde}${p.hasta === undefined ? '' : `:${p.hasta}`},asetpts=PTS-STARTPTS,`
      await exec(resolverBinario('ffmpeg'), ['-nostdin', '-v', 'error', '-y', '-i', p.audio, '-af', `${tramo}${calla},areverse,${calla},areverse`, '-ar', '48000', '-ac', '1', `${base}_${k}.tmp.wav`])
    }
    for (const k of partes.keys()) await fs.rename(`${base}_${k}.tmp.wav`, archivo(k))
  } finally { for (const c of crudos) for (const f of [c, `${c}.huella`]) await fs.rm(f, { force: true }) }
}

/** All the lines in one track as long as the film, each at the same loudness. */
export async function pistaDeVoz(voces, total, salida, sonoridad) {
  const ganas = await Promise.all(voces.map(async (v) => { const l = await sonoridad(v.archivo); return Number.isFinite(l) && l > -60 ? Math.max(-12, Math.min(20, -15 - l)) : 0 }))
  await exec(resolverBinario('ffmpeg'), ['-nostdin', '-v', 'error', '-y', ...voces.flatMap((v) => ['-i', v.archivo]), '-filter_complex', [
    ...voces.map((v, i) => `[${i}:a]aresample=48000,atempo=${v.prisa.toFixed(4)},highpass=f=70,volume=${ganas[i].toFixed(2)}dB,alimiter=limit=.7:level=false,aformat=channel_layouts=stereo,adelay=${Math.round(v.t * 1000)}:all=1[v${i}]`),
    `${voces.map((_, i) => `[v${i}]`).join('')}amix=inputs=${voces.length}:normalize=0,apad=whole_dur=${total.toFixed(3)}[o]`
  ].join(';'), '-map', '[o]', '-t', total.toFixed(3), salida])
}

/** Short white captions, a few words at a time, over the time each line is heard. */
export function subtitulosDeVoz(voces, { ancho, alto }) {
  const vertical = alto > ancho, porLinea = vertical ? 4 : 7
  const eventos = voces.flatMap((v) => {
    // A caption never mixes the end of a sentence with the start of the next one.
    const trozos = v.texto.split(/(?<=[.?!…])\s+/).flatMap((frase) => {
      const palabras = frase.split(/\s+/), n = Math.ceil(palabras.length / porLinea)
      return Array.from({ length: n }, (_, i) => palabras.slice(Math.round((i * palabras.length) / n), Math.round(((i + 1) * palabras.length) / n)).join(' '))
    })
    const letras = trozos.reduce((s, x) => s + x.length, 0)
    let van = 0
    return trozos.map((x) => { const a = v.t + (v.dura * van) / letras; van += x.length; return `Dialogue: 0,${tiempoAss(a)},${tiempoAss(v.t + (v.dura * van) / letras)},Voz,,0,0,0,,{\\fad(60,60)}${escapar(x)}` })
  })
  return `[Script Info]\nScriptType: v4.00+\nPlayResX: ${ancho}\nPlayResY: ${alto}\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Voz,Poppins SemiBold,${vertical ? 62 : 48},&H00FFFFFF,&H00FFFFFF,&H64000000,&H78000000,0,0,0,0,100,100,0,0,1,2,2,2,${Math.round(ancho * 0.1)},${Math.round(ancho * 0.1)},${vertical ? 460 : 165},1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${eventos.join('\n')}\n`
}

/** The script the studio shows says what the sequence says: each scene is a clip, with the words heard in it. */
export function vocesEnGuion(guion, plan) {
  const tramos = (plan?.tomas || []).flatMap((t) => t?.tramos || []), voces = Array.isArray(plan?.voces) ? plan.voces : []
  if (!guion || !Array.isArray(guion.escenas) || guion.escenas.length !== tramos.length) return guion
  const cuenta = (t) => t.split(/\s+/).filter(Boolean).length
  const escenas = guion.escenas.map((e, i) => { const locucion = voces.filter((v) => v?.tramo === tramos[i].id).map((v) => String(v.texto || '').trim()).join(' '); return { ...e, locucion, palabras: cuenta(locucion) } })
  const palabrasTotales = escenas.reduce((s, e) => s + e.palabras, 0)
  return { ...guion, escenas, palabrasTotales, ppm: Math.round((palabrasTotales * 60) / (Number(guion.duracionEstimada) || 60)) }
}
