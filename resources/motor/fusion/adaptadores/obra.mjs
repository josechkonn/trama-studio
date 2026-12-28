// Any style that has no engine able to make single takes: its author builds them with the style's own skill, scripts and
// tools and delivers the picture finished. TRAMA only accepts it if it is exact to the frame.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { ffmpegBin, ffprobeBin } from '../../medicion.mjs'
import { auditarParpadeoVideo } from '../../verificar-parpadeo.mjs'

const exec = promisify(execFile)
const LIENZO = { vertical: [1080, 1920], horizontal: [1920, 1080] }
const EVENTOS = ['corte', 'transicion-organica', 'barrido']

const PROPIO = {
  'explicativo-3d': 'Tu estilo es un mundo 3D continuo que la cámara recorre sin cortes dentro de cada tramo. Usa Three.js con Remotion y los modelos de la biblioteca.',
  'tutorial-web': 'Graba la web de verdad con el MCP navegador-trama (abre, ensaya y graba cada acción) y monta esos clips: cada clic cae en la palabra que lo nombra. Nunca dibujes una web que puedas grabar. No entres datos personales ni contraseñas.',
  'video-propio': 'Tu material son las grabaciones del usuario (en encargo.json, "grabaciones"). Úsalas de verdad: encuadre, corrección de color, recortes y gráficos encima. No inventes planos de la persona.'
}

export async function medirImagen(ruta) {
  const { stdout } = await exec(ffprobeBin(), ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=width,height,avg_frame_rate,nb_read_packets', '-of', 'json', ruta])
  const v = JSON.parse(stdout).streams?.[0]
  if (!v) throw new Error('imagen.mp4 no tiene video.')
  const [a, b] = String(v.avg_frame_rate).split('/').map(Number)
  return { ancho: v.width, alto: v.height, fps: b ? a / b : a, cuadros: Number(v.nb_read_packets) }
}

/** Seconds of black or of a still picture, which nobody asked for. */
async function tramosMuertos(ruta) {
  const { stderr } = await exec(ffmpegBin(), ['-nostdin', '-hide_banner', '-i', ruta, '-vf', 'scale=270:-2,blackdetect=d=0.5:pix_th=0.05,freezedetect=n=0.0005:d=2', '-an', '-f', 'null', '-'], { maxBuffer: 32 * 1024 * 1024 })
  const negros = [...stderr.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => `Pantalla en negro de ${Number(m[1]).toFixed(1)} a ${Number(m[2]).toFixed(1)} s.`)
  const quietos = [...stderr.matchAll(/freeze_start: ([\d.]+)/g)].map((m) => `Imagen congelada 2 s o más desde ${Number(m[1]).toFixed(1)} s.`)
  return [...negros, ...quietos]
}

/** What is wrong with a finished picture, in words for the user; empty when it is fine. */
export async function revisarImagen(ruta) {
  const m = await medirImagen(ruta)
  if (m.cuadros < m.fps * 3) return ['El video dura menos de 3 segundos.']
  const parpadeo = await auditarParpadeoVideo(ruta, { fps: m.fps }).catch(() => null)
  return [...await tramosMuertos(ruta), ...(parpadeo && !parpadeo.ok ? parpadeo.parpadeos.slice(0, 5).map((p) => `Un cuadro parpadea en ${p.segundo} s.`) : [])]
}

export const obra = {
  id: 'obra', scripts: [], skill: null, fuente: 'imagen.mp4',
  instrucciones: ({ motorDir, skillPath, encargo, runtime, estilo = {}, python = 'python3' }) => {
    const [w, h] = LIENZO[encargo.formato]
    return `${PROPIO[estilo.motor] || 'Sigue las reglas de tu estilo y usa sus scripts; no los sustituyas por una versión genérica.'}

LEE PRIMERO: ${skillPath}${estilo.carpeta ? ` y el paquete del estilo en "${estilo.carpeta}" (SKILL.md, scripts/, recursos/, plantillas/). Copia aquí lo que necesites; el paquete no se modifica` : ''}. De esa skill te sirven su lenguaje visual y sus técnicas; el guion, la voz, los subtítulos y la entrega ya están resueltos.
ENTREGA imagen.mp4 en la raíz de tu carpeta: ${encargo.cuadros} cuadros EXACTOS a ${encargo.fps} fps constantes, ${w}×${h}, H.264 yuv420p, SIN audio.
1. Planifica cada toma con su idea visual y ancla lo que entra a la palabra que lo nombra (voz/palabras.json).
2. Construye con lo que mejor sirva al estilo: Remotion, Three.js o Canvas (runtime de video en "${runtime || 'el de TRAMA'}"), HTML con Chrome, Python (${python}) o FFmpeg (${ffmpegBin()}). Deja el código en src/ y reutilízalo en los cambios: rehaz solo lo que cambie.
3. Si algo suena (un corte, una transición), anótalo en eventos.json: [{"t": 1.2, "tipo": "${EVENTOS.join('" | "')}"}]. No mezcles audio.
4. COMPRUEBA: node "${motorDir}/fusion/comprobar-obra.mjs" imagen.mp4 --cuadros ${encargo.cuadros} --formato ${encargo.formato}
5. MIRA al menos un fotograma por toma y corrige texto cortado, solapes, bajo contraste y planos vacíos.${encargo.formato === 'vertical' ? ' Deja libres el 12 % de arriba, el 18 % de abajo y el 10 % de la derecha para la interfaz de la red.' : ''}`
  },
  async preparar({ carpeta, local, formato }) {
    const ruta = join(carpeta, 'imagen.mp4')
    if (!existsSync(ruta)) throw new Error('Falta imagen.mp4.')
    const m = await medirImagen(ruta), [w, h] = LIENZO[formato]
    const mal = []
    if (m.cuadros !== local.cuadros) mal.push(`imagen.mp4 tiene ${m.cuadros} cuadros y deben ser ${local.cuadros}`)
    if (Math.abs(m.fps - local.fps) > 0.01) mal.push(`va a ${m.fps.toFixed(2)} fps y deben ser ${local.fps}`)
    if (m.ancho !== w || m.alto !== h) mal.push(`mide ${m.ancho}×${m.alto} y debe medir ${w}×${h}`)
    if (mal.length) throw new Error(`${mal.join('; ')}.`)
    const parpadeo = await auditarParpadeoVideo(ruta, { fps: local.fps }).catch(() => null)
    const muertos = await tramosMuertos(ruta)
    return { ruta, comprobaciones: [
      { id: 'imagen-viva', pasa: !muertos.length, detalle: muertos },
      ...(parpadeo ? [{ id: 'parpadeo', pasa: parpadeo.ok !== false, detalle: parpadeo.parpadeos.slice(0, 5).map((p) => `Un cuadro parpadea en ${p.segundo} s.`) }] : [])
    ] }
  },
  async renderizar({ dir, preparado, local }) {
    const video = join(dir, 'imagen-final.mp4')
    await fs.copyFile(preparado.ruta, video)
    let eventos = []
    try {
      eventos = JSON.parse(await fs.readFile(join(preparado.ruta, '..', 'eventos.json'), 'utf8')).filter((e) => EVENTOS.includes(e?.tipo) && e.t >= 0 && e.t <= local.total).map((e) => ({ ancla: Number(e.t), t: Number(e.t), tipo: e.tipo }))
    } catch {}
    return { video, cuadros: local.cuadros, eventos, comprobaciones: [], cache: true }
  }
}
