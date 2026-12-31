// What a finished film says, against its script: the words are listened to, and whoever speaks on camera in several clips
// must keep the same voice. It only warns: remaking a clip costs credits, and that is the user's decision.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { resolverBinario } from '../plataforma.mjs'

const exec = promisify(execFile)
const HZ = 16000, SEMITONOS = 4
const palabras = (t) => String(t).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/[a-z0-9]+/g) || []
/** Whoever says a line on camera: by name, or by how the voice was described. */
export const personajeDe = (v) => String(v.personaje || v.voz || 'main character').trim().toLowerCase()

/** The part of a line (0 to 1) that is heard, in order, among the words of its stretch. */
export function parteOida(texto, oidas) {
  const a = palabras(texto), b = oidas.flatMap(palabras)
  if (!a.length) return 1
  let fila = Array(b.length + 1).fill(0)
  for (const x of a) { const nueva = [0]; for (let j = 0; j < b.length; j++) nueva.push(x === b[j] ? fila[j] + 1 : Math.max(fila[j + 1], nueva[j])); fila = nueva }
  return fila.at(-1) / a.length
}

/** Median pitch in Hz of the voice in a stretch of a file, or null when there is not enough voice to tell. */
export async function tonoDeVoz(archivo, desde, dura) {
  const { stdout } = await exec(resolverBinario('ffmpeg'), ['-nostdin', '-v', 'error', '-ss', String(Math.max(0, desde)), '-t', String(dura), '-i', archivo, '-vn', '-ac', '1', '-ar', String(HZ), '-af', 'highpass=f=70,lowpass=f=900', '-f', 'f32le', '-'], { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 })
  const s = new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + (stdout.length & ~3)))
  const N = 800, MAX = Math.floor(HZ / 75), cuadros = []
  for (let i = 0; i + N + MAX < s.length; i += 320) { let e = 0; for (let k = 0; k < N; k++) e += s[i + k] ** 2; cuadros.push({ i, e }) }
  const fuerte = Math.max(0, ...cuadros.map((c) => c.e)) * 0.05, tonos = []
  for (const { i, e } of cuadros) {
    if (e <= fuerte || e < 1e-4) continue
    const parecido = []
    for (let d = Math.floor(HZ / 450); d <= MAX; d++) { let xy = 0, yy = 0; for (let k = 0; k < N; k++) { xy += s[i + k] * s[i + k + d]; yy += s[i + k + d] ** 2 } parecido.push([d, xy / Math.sqrt(e * yy || 1)]) }
    const mejor = Math.max(...parecido.map((p) => p[1]))
    // The first good peak: a longer lag repeats it an octave lower.
    const p = mejor > 0.6 && parecido.find(([, r], j) => r > mejor * 0.92 && r >= (parecido[j - 1]?.[1] ?? -1) && r >= (parecido[j + 1]?.[1] ?? -1))
    if (p) tonos.push(HZ / p[0])
  }
  return tonos.length < 10 ? null : tonos.sort((a, b) => a - b)[tonos.length >> 1]
}

/**
 * `frases`: [{ texto, desde, hasta, clip?, en?, dura?, personaje? }] in seconds of the film; the ones on camera carry their clip.
 * Returns the warnings, and `resumen` for the chat.
 */
export async function comprobarVoz({ video, frases, transcribe }) {
  const avisos = [], dichas = []
  let oido = null
  try { oido = transcribe ? await transcribe(video, { cifrasEnLetra: true }) : null }
  catch (e) { if (/no devolvi[oó] palabras/i.test(e.message)) oido = [] }
  if (!oido) avisos.push('No pude escuchar el video para comparar la voz con el guion: revísalo tú.')
  else for (const f of frases) {
    const parte = parteOida(f.texto, oido.filter((p) => p.end > f.desde - 0.6 && p.start < f.hasta + 0.6).map((p) => p.text))
    dichas.push(parte)
    if (parte < 0.6) avisos.push(`«${f.texto}» no se oye como está en el guion${f.clip ? ' (la dice un personaje a cámara: hay que volver a generar su clip)' : ''}.`)
  }
  const porPersonaje = Map.groupBy(frases.filter((f) => f.clip), (f) => f.personaje)
  let medidos = 0
  for (const [quien, suyas] of porPersonaje) {
    const clips = [...new Map(suyas.map((f) => [f.clip, f])).values()]
    if (clips.length < 2) continue
    const tonos = await Promise.all(clips.map((f) => tonoDeVoz(f.clip, f.en - 0.2, f.dura + 1)))
    if (tonos.some((t) => !t)) { avisos.push(`No pude medir la voz de «${quien}» en todos sus clips: escúchala tú.`); continue }
    const lejos = 12 * Math.log2(Math.max(...tonos) / Math.min(...tonos))
    if (lejos > SEMITONOS) avisos.push(`«${quien}» suena distinto entre clips (${tonos.map((t) => `${Math.round(t)} Hz`).join(', ')}): escúchalo, puede ser otra voz o una emoción muy distinta.`)
    else medidos++
  }
  const resumen = [dichas.length && `Guion: se oyen ${dichas.filter((p) => p >= 0.6).length} de ${frases.length} frases.`, medidos && `Tono de voz parecido entre clips en ${medidos} ${medidos === 1 ? 'personaje' : 'personajes'}.`].filter(Boolean).join(' ')
  return { avisos, resumen }
}
