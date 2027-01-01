// Hears the music of a reference with the user's Google key: the AI that directs only reads text and pictures.
import { execFile } from 'node:child_process'
import { promises as fs } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import { promisify } from 'node:util'
import { resolverBinario } from '../plataforma.mjs'
import { MELODIAS } from './melodia.mjs'

// Google retires models: when one is gone or busy, the next one listens.
const OYENTES = ['gemini-helium', 'gemini-3.8-flash', 'gemini-4-neon']
const PREGUNTA = `Escucha SOLO la música de fondo, ignora la voz y los ruidos. Responde en español, en 5 líneas cortas: 1) género y ambiente; 2) instrumentos; 3) tempo aproximado y si tiene percusión; 4) cómo cambia y cuándo entra; 5) «animo:» el que más se parece de: tenso, ${Object.keys(MELODIAS).join(', ')}. Añade una línea «busqueda:» con 3 a 6 palabras en inglés para encontrar una pista instrumental parecida. No digas el nombre de la canción si no estás seguro. Si no hay música, dilo.`

export async function escucharMusica({ carpeta, archivo, apiKey, signal, fetchImpl = fetch }) {
  const raiz = await fs.realpath(carpeta), ruta = await fs.realpath(resolve(carpeta, String(archivo || ''))).catch(() => null)
  if (!ruta || !ruta.startsWith(raiz + sep) || !/^\.(mp4|mov|m4v|webm|mkv|mp3|m4a|wav|aac|ogg|flac)$/i.test(extname(ruta))) throw new Error('Ese archivo no es un audio o video de este proyecto.')
  if (!apiKey) throw new Error('Para escuchar la música hace falta la clave de Google AI Studio (Opciones). Sin ella, usa lo que el usuario cuente o el nombre de la música que da buscar_en_tiktok.')
  const { stdout } = await promisify(execFile)(resolverBinario('ffmpeg'), ['-nostdin', '-v', 'error', '-i', ruta, '-t', '90', '-vn', '-ac', '1', '-b:a', '96k', '-f', 'mp3', '-'], { encoding: 'buffer', maxBuffer: 1 << 25 }).catch(() => { throw new Error('Ese archivo no tiene sonido que se pueda leer.') })
  let r
  for (const modelo of OYENTES) {
    r = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
      method: 'POST', signal: signal || AbortSignal.timeout(90_000), headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'audio/mp3', data: stdout.toString('base64') } }, { text: PREGUNTA }] }] })
    })
    if (r.ok || ![400, 404, 429, 503].includes(r.status)) break
  }
  if (!r.ok) throw new Error(`Google no pudo escuchar la música (${r.status}).`)
  const dice = ((await r.json()).candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim()
  if (!dice) throw new Error('Google no devolvió nada sobre la música.')
  return dice.slice(0, 1500)
}
