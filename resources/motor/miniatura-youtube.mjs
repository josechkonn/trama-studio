// The YouTube thumbnail of any style: looks at the finished video, thinks of one image and a hook of 2 to 4 words, has an
// image model paint it at wallpaper quality, and writes the words on top so they are always spelled right.
// A vertical video also gets a 9:16 cover: YouTube does not take a 16:9 thumbnail for a Short.
import { hayAntigravity, pintarConAntigravity } from './antigravity-imagen.mjs'
import { execFile } from 'node:child_process'
import { existsSync, promises as fs } from 'node:fs'
import os from 'node:os'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { promisify } from 'node:util'
import { pintarConCodex } from './cine/claves.mjs'
import { findCodexBinary } from './codex-engine.mjs'
import { generarImagenDemo } from './laboratorio/demos.mjs'
import { pintarMiniatura, tituloCorto } from './miniatura.mjs'
import { resolverBinario } from './plataforma.mjs'
import { LUZ_REAL } from './luz.mjs'
import { preguntarConImagenes } from './vision.mjs'

const exec = promisify(execFile)
const ff = (args) => exec(resolverBinario('ffmpeg'), ['-nostdin', '-v', 'error', '-y', ...args])
const CUADROS = 6
export const ARCHIVOS = { horizontal: 'miniatura-youtube.jpg', vertical: 'miniatura-vertical.jpg' }
const dicho = (v, max) => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

const pregunta = ({ titulo, guion, cambios }) => `Eres quien diseña las miniaturas de los canales de YouTube más vistos. Las ${CUADROS} imágenes son cuadros de un video, en orden (0 a ${CUADROS - 1}).
Título: ${titulo}
Guion: ${guion || 'sin palabras'}
${cambios ? `El usuario pide para esta miniatura: ${cambios}\n` : ''}
Piensa UNA miniatura que se entienda en un segundo en la pantalla de un teléfono y dé ganas de abrir el video:
- Un solo protagonista enorme con una emoción clarísima (o el objeto clave), y como mucho un segundo elemento que cuente el conflicto.
- El momento de más tensión o emoción, no un resumen. Honesta: solo cosas que pasan en el video.
- Contraste fuerte entre protagonista y fondo, colores complementarios y profundidad.
- El titular tiene de 2 a 4 palabras en español, no repite el título, abre una pregunta y suena a algo que diría una persona.
Responde SOLO este JSON: {"titular":"2 a 4 palabras","destacado":"la palabra más fuerte del titular","cuadros":[dos números de los cuadros que mejor muestran a los protagonistas],"escena":"in English, 60 to 110 words: the picture to paint — who, expression, pose, how close, where the key light comes from, what stays in shadow, colours and background; no text"}`

/** What the thumbnail shows. Without a Google key, or if it fails, the title and the middle of the video decide. */
export async function idearMiniatura({ cuadros, titulo, guion = '', cambios = '', apiKey, codex, signal, fetchImpl = fetch, ...con }) {
  const base = { titular: tituloCorto(titulo, 4), destacado: undefined, cuadros: [Math.floor(CUADROS / 2), 1], escena: cambios }
  let motivo
  try {
    const j = await preguntarConImagenes({ imagenes: cuadros, texto: pregunta({ titulo, guion, cambios }), apiKey, codex, signal, fetchImpl, ...con, valida: (x) => { if (!dicho(x.titular, 60)) throw new Error('sin titular') } })
    const elegidos = [...new Set((Array.isArray(j.cuadros) ? j.cuadros : []).filter((n) => Number.isInteger(n) && n >= 0 && n < cuadros.length))].slice(0, 2)
    return { titular: tituloCorto(dicho(j.titular, 60), 5), destacado: dicho(j.destacado, 30) || undefined, cuadros: elegidos.length ? elegidos : base.cuadros, escena: dicho(j.escena, 1200) || base.escena }
  } catch (e) { if (signal?.aborted) throw e; motivo = e.message }
  return { ...base, aviso: `No pude pensar un titular nuevo (${motivo}); usé el título del video.` }
}

export const promptDeMiniatura = ({ idea, titulo, vertical, originales = [], cuadros }) => [
  `Paint the picture of a YouTube ${vertical ? 'Shorts cover, portrait 9:16' : 'thumbnail, landscape 16:9'}: the quality of a film poster or a wallpaper, impossible to scroll past.`,
  ...originales.map((quien, i) => `Picture ${i + 1} is the ORIGINAL design of ${quien}: it must be recognized at first sight, with the same silhouette, eyes and colours.`),
  `The ${originales.length ? 'other' : ''} ${cuadros} picture${cuadros === 1 ? ' is a frame' : 's are frames'} of the video: keep exactly the same characters, clothes, place and kind of image (real stays real, drawn stays drawn). Do not copy the framing, and leave out any text in them.`.replace('  ', ' '),
  idea.escena ? `Scene: ${idea.escena}` : `Scene: the most emotional moment of a video called «${titulo}».`,
  vertical
    ? 'Composition: the main character is huge and close to the camera in the lower half, looking at us; the top 45% is calm, darker background with nothing important, kept for a title.'
    : 'Composition: the main character is huge and close to the camera, filling the right half from top to bottom, face and eyes large; the left 45% is calm, darker background with nothing important, kept for a title. Nothing important in the bottom right corner.',
  'One clear emotion that reads at the size of a stamp. Dramatic rim light separates the subject from the background, rich complementary colours, strong contrast, depth, tiny crisp details, sharp eyes.',
  `If the video looks real or 3D: ${LUZ_REAL}`,
  'No text, letters, numbers, logos, watermark, arrows, borders or frames.'
].join('\n')

/** Makes the thumbnail next to the video. Returns { archivos: { horizontal, vertical? }, titular, pintada, avisos }. */
export async function crearMiniatura({ video, titulo, guion, cambios = '', originales = [], apiKey = '', codex = findCodexBinary(), signal, conCodex = pintarConCodex, antigravity = hayAntigravity(), conAntigravity = pintarConAntigravity, conGemini = generarImagenDemo, fetchImpl = fetch, pedirACodex }) {
  const { stdout } = await exec(resolverBinario('ffprobe'), ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', video])
  const info = JSON.parse(stdout), { width, height } = info.streams[0], dura = Number(info.format.duration) || 1
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'trama-miniatura-')), avisos = []
  try {
    const cuadros = Array.from({ length: CUADROS }, (_, i) => join(dir, `cuadro${i}.jpg`))
    await Promise.all(cuadros.map((f, i) => ff(['-ss', String((dura * (i + 0.5)) / CUADROS), '-i', video, '-frames:v', '1', '-vf', 'scale=640:640:force_original_aspect_ratio=decrease', '-q:v', '3', f])))
    const idea = await idearMiniatura({ cuadros, titulo, guion, cambios, apiKey, codex, antigravity, signal, fetchImpl, ...(pedirACodex ? { pedirACodex } : {}) })
    if (idea.aviso) avisos.push(idea.aviso)
    const suyos = originales.filter((o) => existsSync(o.imagen)).slice(0, 3), refs = idea.cuadros.map((n) => cuadros[n]), imagenes = [...suyos.map((o) => o.imagen), ...refs]
    const hacer = async (formato) => {
      const vertical = formato === 'vertical', propio = join(dir, formato), prompt = promptDeMiniatura({ idea, titulo, vertical, originales: suyos.map((o) => o.quien), cuadros: refs.length })
      await fs.mkdir(propio)
      let pintura = null
      // Codex sometimes answers without the picture: a second try usually brings it.
      for (let i = 0; codex && !pintura && i < 2; i++) try { pintura = await conCodex({ bin: codex, prompt, imagenes, dir: propio, signal }) } catch (e) { if (signal?.aborted) throw e; if (i) avisos.push(e.message) }
      if (!pintura && antigravity) try { pintura = await conAntigravity({ prompt, imagenes, dir: propio, signal }) } catch (e) { if (signal?.aborted) throw e; avisos.push(e.message) }
      if (!pintura && apiKey) try { pintura = (await conGemini({ apiKey, prompt, referencias: imagenes, literal: true, aspecto: vertical ? '9:16' : '16:9', salida: join(propio, 'gemini.png'), signal })).ruta } catch (e) { if (signal?.aborted) throw e; avisos.push(e.message) }
      const fondo = join(propio, 'fondo.jpg'), png = join(propio, 'miniatura.png'), listo = join(propio, 'lista.jpg')
      await ff(['-i', pintura || refs[0], '-frames:v', '1', '-vf', "scale='min(1920,iw)':-2", '-q:v', '2', fondo])
      await pintarMiniatura({ salida: png, vertical, lleno: Boolean(pintura), titulo: idea.titular, destacado: idea.destacado, imagen: `data:image/jpeg;base64,${(await fs.readFile(fondo)).toString('base64')}` })
      // YouTube takes up to 2 MB.
      for (const q of ['2', '5', '9']) { await ff(['-i', png, '-frames:v', '1', '-q:v', q, listo]); if ((await fs.stat(listo)).size < 1_900_000) break }
      const salida = join(dirname(video), ARCHIVOS[formato])
      await fs.copyFile(listo, salida)
      return [formato, salida, Boolean(pintura)]
    }
    const hechas = await Promise.all((height > width ? ['horizontal', 'vertical'] : ['horizontal']).map(hacer))
    const pintada = hechas.every(([, , p]) => p)
    if (!pintada) avisos.unshift('Alguna miniatura usa un cuadro del video: conecta Codex o Antigravity, o pon una clave de Google AI Studio en Opciones para que se pinte.')
    return { archivos: Object.fromEntries(hechas), titular: idea.titular, pintada, avisos }
  } finally { await fs.rm(dir, { recursive: true, force: true }) }
}

export function registrarMiniatura(app, { obtenerApiKey, raiz, crear = crearMiniatura }) {
  const enCurso = new Map()
  app.post('/api/miniatura', async (req, res) => {
    try {
      const { videoPath, titulo, guion, cambios, researchPath } = req.body || {}
      const base = await fs.realpath(raiz()), dentro = async (p) => { const f = p && await fs.realpath(resolve(String(p))).catch(() => null); return f && f.startsWith(base + sep) ? f : null }
      const video = await dentro(videoPath), carpeta = await dentro(researchPath)
      if (!video || !['.mp4', '.mov', '.webm', '.m4v'].includes(extname(video).toLowerCase())) throw new Error('Ese video no está en tu carpeta de trabajo.')
      if (!enCurso.has(video)) {
        // The characters the user knows from somewhere else keep their original design here too.
        const plan = carpeta && JSON.parse(await fs.readFile(join(carpeta, 'cine', 'secuencia.json'), 'utf8').catch(() => 'null'))
        const originales = (await Promise.all((Array.isArray(plan?.originales) ? plan.originales : []).map(async (o) => ({ quien: String(o?.quien || ''), imagen: await dentro(resolve(carpeta, String(o?.imagen || ''))) })))).filter((o) => o.quien && o.imagen)
        enCurso.set(video, crear({ video, titulo: dicho(titulo, 200) || 'Video', guion: dicho(guion, 2500), cambios: dicho(cambios, 500), originales, apiKey: obtenerApiKey() }).finally(() => enCurso.delete(video)))
      }
      res.json({ success: true, ...(await enCurso.get(video)) })
    } catch (e) { res.json({ success: false, error: e.message }) }
  })
}
