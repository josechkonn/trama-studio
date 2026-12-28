// The only step that knows the whole video: cuts each style's silent picture at exact frames, joins the pieces with
// one single encode, and adds what is common (subtitles, colour, voice, music, effects, mastering).
import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { ffmpegBin, ffprobeBin, masterVideo } from '../medicion.mjs'
import { camaConPulso } from '../flujo/montaje.mjs'
import { mezclar as mezclarCartoon, planSonido } from '../cartoon/montaje.mjs'
import { leerPlan, mezclarSonido, resumirInforme } from '../sonido/motor.mjs'
import { documentoAss } from './subtitulos.mjs'
import { fueraDelAsar } from '../plataforma.mjs'

const exec = promisify(execFile)
const FUENTES = fueraDelAsar(resolve(import.meta.dirname, '..', 'montaje-material', 'fuentes'))
const LIENZO = { vertical: [1080, 1920], horizontal: [1920, 1080] }

export async function contarCuadros(video) {
  const { stdout } = await exec(ffprobeBin(), ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'default=nw=1:nk=1', video])
  return Number(stdout.trim())
}

/** ffmpeg filter graph that trims, normalises and joins the spans in the order of the finished video. */
export function grafoDeUnion(piezas, { ancho, alto, fps, color = null, conSubtitulos = false }) {
  const partes = piezas.map((p, i) => `[${p.entrada}:v]trim=start_frame=${p.inicio}:end_frame=${p.fin},setpts=PTS-STARTPTS,fps=${fps},scale=${ancho}:${alto}:flags=lanczos,setsar=1,format=yuv420p[p${i}]`)
  const acabado = [color, conSubtitulos ? 'ass=subtitulos.ass:fontsdir=fuentes' : null].filter(Boolean)
  partes.push(`${piezas.map((_, i) => `[p${i}]`).join('')}concat=n=${piezas.length}:v=1:a=0${acabado.length ? `,${acabado.join(',')}` : ''}[v]`)
  return partes.join(';')
}

const colorDe = (c) => {
  if (!c) return null
  const n = (v, min, max, def) => Math.min(max, Math.max(min, Number.isFinite(Number(v)) ? Number(v) : def))
  return `eq=contrast=${n(c.contraste, 0.8, 1.25, 1)}:saturation=${n(c.saturacion, 0, 1.6, 1)}:brightness=${n(c.brillo, -0.1, 0.1, 0)}`
}

/** @param {{tramos: Array, producciones: Map<string, {video: string, local: object}>}} opts */
export async function unirImagen({ linea, tramos, producciones, formato, subtitulos = null, color = null, trabajo, salida, signal }) {
  const [ancho, alto] = LIENZO[formato]
  const estilos = [...producciones.keys()]
  const piezas = tramos.map((t) => {
    const local = producciones.get(t.estiloId).local.partes.find((p) => p.tramoId === t.id).local
    return { entrada: estilos.indexOf(t.estiloId), inicio: local.inicio, fin: local.fin }
  })
  if (subtitulos?.activo) {
    await fs.writeFile(join(trabajo, 'subtitulos.ass'), documentoAss(linea.words, { ancho, alto, total: linea.cuadros / linea.fps, look: subtitulos, cortes: tramos.slice(1).map((t) => t.inicio / linea.fps) }))
    await fs.cp(FUENTES, join(trabajo, 'fuentes'), { recursive: true })
  }
  const grafo = grafoDeUnion(piezas, { ancho, alto, fps: linea.fps, color: colorDe(color), conSubtitulos: Boolean(subtitulos?.activo) })
  // Relative names inside the graph (cwd = trabajo): a Windows path would need escaping there.
  await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', ...estilos.flatMap((e) => ['-i', producciones.get(e).video]), '-filter_complex', grafo, '-map', '[v]', '-an',
    '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-r', String(linea.fps), salida], { cwd: trabajo, maxBuffer: 64 * 1024 * 1024, signal })
  const cuadros = await contarCuadros(salida)
  if (cuadros !== linea.cuadros) throw new Error(`El video unido tiene ${cuadros} cuadros y la voz pide ${linea.cuadros}.`)
}

// Each engine names its moments its own way; the main style plays them with its own sounds.
const A_FLUJO = { flash: 'corte', golpe: 'corte', whoosh: 'transicion-organica', 'whoosh-corto': 'barrido' }
const A_CARTOON = { corte: 'golpe', color: 'golpe', 'transicion-organica': 'whoosh', barrido: 'whoosh-corto', hilo: 'whoosh-corto' }

/** Sound events of every style on the clock of the finished video, translated to the main style's vocabulary. */
export function eventosComunes(eventos, principal) {
  return eventos.flatMap((e) => {
    if ((e.motor || e.estiloId) === principal) return [e]
    if (principal === 'cartoon-3d') return A_CARTOON[e.tipo] ? [{ ancla: e.ancla, t: e.ancla, tipo: A_CARTOON[e.tipo] }] : []
    return A_FLUJO[e.tipo] ? [{ ancla: e.ancla, tipo: A_FLUJO[e.tipo] }] : [{ ancla: e.ancla, tipo: e.tipo }]
  }).sort((a, b) => a.ancla - b.ancla)
}

/** Voice, music, effects and mastering, following the main style. Returns { lufs, truePeak, resumen }. */
export async function ponerSonido({ imagen, voz, linea, eventos, principal, carpetaPrincipal, motorDir, trabajo, salida }) {
  const total = linea.cuadros / linea.fps
  const comunes = eventosComunes(eventos, principal)
  if (principal === 'cartoon-3d') {
    let propio = null
    try { propio = JSON.parse(await fs.readFile(join(carpetaPrincipal, 'cartoon', 'sonido.json'), 'utf8')) } catch {}
    // Its music sections are anchored to its own words; in a fused video the first one plays through.
    const musica = [{ desde: 0, estilo: propio?.musica?.[0]?.estilo || 'marcha' }]
    const { plan } = planSonido({ historia: {}, sonido: { musica, ambiente: [{ desde: 0, tipo: 'dia', nivel: -40 }], tono: propio?.tono, bpm: propio?.bpm }, words: linea.words.map((w) => ({ w: w.text, s: w.start, e: w.end })), total, voz, salida: join(trabajo, 'sonido') })
    plan.eventos = comunes.map(({ ancla, estiloId, motor, ...e }) => ({ ...e, t: ancla }))
    const inf = await mezclarCartoon(plan, trabajo)
    await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-i', imagen, '-i', join(trabajo, 'sonido', 'mezcla.wav'), '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-movflags', '+faststart', salida])
    return { lufs: inf.lufs, truePeak: inf.picoReal, resumen: `${plan.eventos.length} efectos · música ${musica[0].estilo}` }
  }
  const plan = await leerPlan(carpetaPrincipal).catch(() => null)
  const musicaLegada = ['mp3', 'wav', 'm4a', 'aac', 'ogg'].map((x) => join(carpetaPrincipal, 'fuentes', `musica.${x}`)).find(existsSync) || null
  const { pulso, inicioMusica } = await camaConPulso({ eventos: comunes, plan, musicaLegada, investigacion: carpetaPrincipal, total, trabajo, motorDir })
  const crudo = join(trabajo, 'crudo.mov')
  const inf = await mezclarSonido({ estilo: principal, proyecto: carpetaPrincipal, skillsDir: resolve(motorDir, '..', 'skills'), soloVideo: imagen, voz, eventos: comunes, total, trabajo, salida: crudo, musicaLegada: musicaLegada || pulso?.archivo || null, inicioMusica, fps: linea.fps })
  const son = await masterVideo(crudo, salida, { lufs: -16, peak: -2 })
  return { lufs: son.lufs, truePeak: son.truePeak, resumen: resumirInforme(inf), avisos: [...inf.errores, ...inf.avisos] }
}
