// «Realista»: makes the missing clips one after another, each on the real last frame of the previous one, joins them
// as continuous takes and finishes the film (hand-held camera, hits, halation, grain, score).
import { FILMADO, textoDeLuz } from '../luz.mjs'
import { execFile } from 'node:child_process'
import { measureLoudness } from '../medicion.mjs'
import { createHash } from 'node:crypto'
import { existsSync, promises as fs, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { promisify } from 'node:util'
import { fueraDelAsar, resolverBinario } from '../plataforma.mjs'
import { MODELO_FLOW } from '../omni/costos.mjs'
import { FPS, costeDePasos, lineaDeTiempo, pasosDe, pendientesDe, revisarSecuencia, lentosDe } from './secuencia.mjs'
import { comprobarVoz, personajeDe } from './comprobar-voz.mjs'
import { colocarVoces, decirVoces, duraDicho, pistaDeVoz, subtitulosDeVoz } from './voz.mjs'
import { MELODIAS } from './melodia.mjs'
import { FRENADA, igualarColor, inerciaDe, solapesDe } from './igualar.mjs'
import { esLugar, originalesDe, revisarClave, revisarClip, revisarLugar, yaAvisado } from './comprobar-personajes.mjs'
import { PROPIOS, componer, efectosPropios, respiros } from './sonido.mjs'
import { colocar, leerPlan, pistaEfectos, resolverSonidos, validarPlan } from '../sonido/motor.mjs'

const exec = promisify(execFile)
const ff = (args, opciones = {}) => exec(resolverBinario('ffmpeg'), ['-nostdin', '-hide_banner', ...args], { maxBuffer: 32 * 1024 * 1024, ...opciones })
const falla = (mensaje, status = 400) => Object.assign(new Error(mensaje), { status })
const leer = async (ruta) => { try { return JSON.parse(await fs.readFile(ruta, 'utf8')) } catch { return null } }
async function guardar(ruta, valor) { const tmp = `${ruta}.${process.pid}.tmp`; await fs.writeFile(tmp, JSON.stringify(valor, null, 2)); await fs.rename(tmp, ruta) }
const digest = async (ruta) => createHash('sha256').update(await fs.readFile(ruta)).digest('hex')
const abre = (send, id, name, target) => send({ type: 'tool_start', tool: { id, name, target, status: 'running', input: {} } })
const cierra = (send, id, output, images) => send({ type: 'tool_complete', toolId: id, output, ...(images ? { images } : {}) })
const url = (ruta) => `/api/workspace/file?path=${encodeURIComponent(ruta)}`
const FUENTES = fueraDelAsar(resolve(import.meta.dirname, '..', 'montaje-material', 'fuentes'))
export const claveDe = (carpeta, id) => join(carpeta, 'cine', 'claves', `${id}.png`)

/** Everything that can be known before spending: what is wrong, which clips are missing and what they cost. */
export async function estadoDeCine(carpeta, formato = 'horizontal') {
  const plan = await leer(join(carpeta, 'cine', 'secuencia.json'))
  const { errores, avisos } = revisarSecuencia(plan)
  if (errores.length) return { plan, errores, avisos, pendientes: [], creditos: 0, clips: {} }
  const sha = {}
  for (const id of new Set(pasosDe(plan).flatMap((p) => [p.desde, p.hasta, ...(p.referencias || [])]).filter(Boolean))) {
    if (existsSync(claveDe(carpeta, id))) sha[id] = await digest(claveDe(carpeta, id))
    else errores.push(`Falta la imagen de la clave «${id}»: píntala con pintar_clave.`)
  }
  for (const o of Array.isArray(plan.originales) ? plan.originales : []) if (o?.imagen && !existsSync(join(carpeta, String(o.imagen)))) errores.push(`Falta la imagen original de ${o.quien}: ${o.imagen}. Guárdala con guardar_imagen.`)
  const sonido = await leerPlan(carpeta)
  if (sonido) errores.push(...validarPlan(sonido, 'cine-secuencia', carpeta).errores.map((e) => `Sonido: ${e}`))
  if (plan.musica === 'biblioteca' && !sonido?.musica?.usar) errores.push('«musica» es biblioteca y falta elegir la pista con escribir_plan_sonido.')
  const clips = Object.fromEntries(Object.entries(await leer(join(carpeta, 'cine', 'clips.json')) || {}).filter(([, c]) => existsSync(join(carpeta, c.archivo))))
  const pendientes = pendientesDe(plan, clips, (id) => sha[id] || '', formato)
  return { plan, errores, avisos, pendientes, creditos: costeDePasos(pendientes), clips }
}

/** The figure the user approved. The render never spends above it. */
export const anotarPresupuesto = (carpeta, creditos) => guardar(join(carpeta, 'cine', 'presupuesto.json'), { creditos })

const contarCuadros = async (video) => Number((await exec(resolverBinario('ffprobe'), ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', video])).stdout.replace(/\D/g, ''))
const tieneSonido = async (video) => Boolean((await exec(resolverBinario('ffprobe'), ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', video])).stdout.trim())

/** How much each frame changes from the one before (0 to 255), on a tiny picture where rain and grain average out. */
export async function medirMovimiento(video) {
  const w = 32, h = 18, { stdout: b } = await exec(resolverBinario('ffmpeg'), ['-nostdin', '-v', 'error', '-i', video, '-vf', `scale=${w}:${h}:flags=area,format=gray`, '-an', '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 32 * 1024 * 1024 })
  return Array.from({ length: Math.max(0, b.length / (w * h) - 1) }, (_, f) => { let s = 0; for (let i = f * w * h; i < (f + 1) * w * h; i++) s += Math.abs(b[i + w * h] - b[i]); return s / (w * h) })
}

/** How different two pictures are, 0 to 255. */
async function salto(a, b) {
  const { stdout } = await ff(['-v', 'error', '-i', a, '-i', b, '-filter_complex', '[0:v]scale=320:180,format=yuv420p[a];[1:v]scale=320:180,format=yuv420p[b];[a][b]blend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-', '-frames:v', '1', '-f', 'null', '-'])
  return Number(/YAVG=([\d.]+)/.exec(stdout)?.[1] || 0)
}

export const promptDe = (plan, p) => [
  p.referencias ? `Reference images, all of the same place and the same characters: the first one is how the shot opens (same camera, light and position of everyone); ${p.referencias.length > 2 ? 'the second one is exactly how the characters look from the front, copy their design faithfully; the third one' : 'the second one shows exactly how the characters look, copy their design faithfully, and'} is how the shot ends.` : '',
  p.previo ? 'The shot continues without a cut from the first frame.' : '', p.hasta ? 'It reaches the last frame only at the very end and still in motion: steady speed all the way, never arriving early, settling or holding a pose. The camera travels there; it never jumps.' : '', p.prompt.trim(),
  p.modelo === MODELO_FLOW ? 'One continuous shot, no cuts, real time, no slow motion, natural motion blur.' : 'One single shot, no cuts.',
  (plan.acabado?.camara ?? 1) > 1 ? '' : 'Steady, stabilised camera with smooth movement and no shaking or jitter.',
  p.previo || p.desde ? 'Keep the same characters, clothes, light, colour and film texture as the first frame.' : '',
  // The first frame may not show a face: without the description the model invents it when the character turns around.
  `Characters, with exactly this design whenever they are seen: ${plan.reparto.trim()}`,
  p.decorado ? `The set, identical in every shot: ${p.decorado.trim()} It is fixed to the ground: only the camera travels past it. Nothing in it appears, disappears, moves by itself or changes shape or number; what leaves the frame comes back the same.` : '',
  // The lines go before the look: they are what cannot be lost if the prompt is cut.
  ...p.dice.map((v) => `Around second ${v.en}, ${[v.personaje?.trim(), v.voz?.trim()].filter(Boolean).join(', ') || 'the main character'} says on camera, clearly, in neutral Latin American Spanish, lips in sync: "${v.texto.trim()}"${v.tono ? ` (${v.tono.trim()})` : ''}.`),
  textoDeLuz(plan.iluminacion, p.luz),
  `Look: ${plan.look.trim()}. ${FILMADO}`, p.dice.length ? 'Nobody says anything else. No music, no narrator, no subtitles, no on-screen text, no logos.' : 'No music, no voices, no on-screen text, no logos.'
].filter(Boolean).join(' ').slice(0, 6000)

/**
 * Makes the missing clips in order. `pedirClip({ nombre, prompt, segundos, modelo, primerCuadro, ultimoCuadro }, alAvanzar)`
 * returns { archivo, creditos } with the file inside the project. What is already paid is written down after every clip.
 */
export async function generarClips({ carpeta, estado, pedirClip, send = () => {}, cancelado = () => false, apiKey = '', vision = {}, comparar = false }) {
  const { plan, pendientes, clips } = estado, avisos = [], archivoClips = join(carpeta, 'cine', 'clips.json')
  const presupuesto = await leer(join(carpeta, 'cine', 'presupuesto.json'))
  if (estado.creditos > (presupuesto?.creditos ?? 0)) throw falla(`Faltan ${pendientes.length} clips que cuestan unos ${estado.creditos} créditos de Flow y aprobaste ${presupuesto?.creditos ?? 0}. No gasté nada: pídele al director la cifra nueva y apruébala.`, 409)
  let quedan = presupuesto?.creditos ?? 0
  await fs.mkdir(join(carpeta, 'cine', 'cuadros'), { recursive: true })
  const originales = originalesDe(plan, carpeta), ver = { originales, apiKey, ...vision }, pasos = pasosDe(plan), personajes = originales.filter((o) => !esLugar(o)), lugares = originales.filter(esLugar)
  // Every image the model starts from or travels to shows the set: all of them have to be the real place.
  const vistas = lugares.length ? [...new Set(pendientes.flatMap((p) => [p.desde, p.hasta, ...(p.referencias || [])]).filter(Boolean))] : []
  if (vistas.length) {
    abre(send, 't_lugares', 'Escenario', `${vistas.length} imágenes contra el lugar original`)
    const miradas = await Promise.all(vistas.map(async (v) => {
      try { return { v, problema: await revisarLugar({ ...ver, originales: lugares, clave: claveDe(carpeta, v) }) } } catch (e) { avisos.push(`No pude comparar el lugar de «${v}» con su original (${e.message}).`); return { v, ciega: true } }
    }))
    const ciegas = miradas.filter((x) => x.ciega).map((x) => `«${x.v}»`), fallos = miradas.filter((x) => x.problema)
    const dicho = fallos.map((f) => `«${f.v}»: ${f.problema}`).join(' ')
    cierra(send, 't_lugares', fallos.length ? `⚠ ${dicho}` : ciegas.length ? `⚠ Sin comparar: ${ciegas.join(', ')}. Ninguna IA pudo mirar las imágenes.` : 'Comparado con el lugar original.')
    if (fallos.length && !(await yaAvisado(carpeta, ['lugar', ...(await Promise.all(fallos.map((f) => digest(claveDe(carpeta, f.v)))))]))) throw falla(`No gasté nada: el lugar no se parece al original. ${dicho} Pídele al director que lo corrija. Si aun así lo quieres, vuelve a aprobar el gasto.`, 409)
    if (fallos.length) avisos.push(`El lugar no coincide con el original en ${dicho}`)
  }
  // The characters are checked against their originals before the first credit: the model only knows what the first frame shows.
  for (const p of personajes.length ? pendientes.filter((x) => x.desde || x.referencias) : []) {
    const abre1 = p.desde || p.referencias[0], id = `t_fieles_${p.id}`, clave = claveDe(carpeta, abre1), acciones = pasos.filter((x) => x.toma === p.toma).map((x) => x.prompt).join(' ')
    // A clip that travels to an image gets the faces from it: that is the one that has to be right.
    const llega = pasos.find((x) => x.toma === p.toma && x.hasta)?.hasta || p.referencias?.[1]
    abre(send, id, 'Personajes', `la imagen «${llega || abre1}» contra sus originales`)
    let problema = '', ciega = false
    try { problema = await revisarClave({ ...ver, originales: personajes, clave: llega ? claveDe(carpeta, llega) : clave, acciones, llega: Boolean(llega) }) } catch (e) { ciega = true; avisos.push(`No pude comparar los personajes de «${abre1}» con sus originales (${e.message}).`) }
    cierra(send, id, problema ? `⚠ En «${llega || abre1}», ${problema}.` : ciega ? '⚠ Sin comparar: ninguna IA pudo mirar las imágenes.' : 'Comparados con sus originales.')
    if (problema && !(await yaAvisado(carpeta, [await digest(llega ? claveDe(carpeta, llega) : clave), acciones]))) throw falla(`No gasté nada: en la imagen «${llega || abre1}» los personajes ${problema.startsWith('no se') ? '' : 'fallarían: '}${problema}. Pídele al director que la corrija. Si aun así la quieres, vuelve a aprobar el gasto.`, 409)
    if (problema) avisos.push(`Personajes en «${llega || abre1}»: ${problema}.`)
  }
  for (const [i, p] of pendientes.entries()) {
    if (cancelado()) throw new Error('Producción cancelada. Los clips ya hechos se conservan.')
    const id = `t_clip_${p.id}`
    abre(send, id, `Clip ${i + 1} de ${pendientes.length} · ${p.modelo}`, p.previo ? `${p.id}: sigue desde el último cuadro de ${p.previo}` : `${p.id}: empieza la toma ${p.toma}`)
    const fin = (de) => join('cine', 'cuadros', `${de}_fin.png`)
    const primero = p.previo ? fin(p.previo) : p.desde && relative(carpeta, claveDe(carpeta, p.desde))
    const r = await pedirClip({
      nombre: `${p.id}_${p.firma.slice(0, 8)}`, prompt: promptDe(plan, p), segundos: p.segundos, modelo: p.modelo,
      ...(primero ? { primerCuadro: primero } : p.referencias ? { referencias: p.referencias.map((x) => relative(carpeta, claveDe(carpeta, x))) } : {}), ...(p.hasta ? { ultimoCuadro: relative(carpeta, claveDe(carpeta, p.hasta)) } : {})
    }, (message) => send({ type: 'tool_progress', toolId: id, message }))
    const video = join(carpeta, r.archivo), cuadros = await contarCuadros(video)
    await ff(['-v', 'error', '-y', '-i', video, '-vf', `select=eq(n\\,${cuadros - 1})`, '-frames:v', '1', join(carpeta, fin(p.id))])
    clips[p.id] = { firma: p.firma, archivo: r.archivo, cuadros, creditos: r.creditos }
    quedan = Math.max(0, quedan - (r.creditos ?? costeDePasos([p])))
    await guardar(archivoClips, clips); await anotarPresupuesto(carpeta, quedan)
    // Flow sometimes charges the whole length and gives back a shorter clip: the end of the story is missing.
    if (cuadros < (p.segundos - 0.6) * FPS) avisos.push(`Flow entregó ${(cuadros / FPS).toFixed(1)} s de los ${p.segundos} s pedidos en ${p.id}: revisa que la escena esté completa.`)
    const union = p.previo ? await salto(join(carpeta, primero), video) : 0
    if (union > 12) avisos.push(`La unión de ${p.previo} con ${p.id} se nota: el clip no empezó en el cuadro anterior.`)
    if (p.hasta && pasos[pasos.findIndex((x) => x.id === p.id) + 1]?.unida && await salto(claveDe(carpeta, p.hasta), join(carpeta, fin(p.id))) > 12) avisos.push(`${p.id} no terminó en la imagen «${p.hasta}»: la unión con lo que sigue puede notarse.`)
    let cambio = ''
    // Invented characters have no original: the painted frame that opens their take is the design to keep.
    const inicio = pasos.find((x) => x.toma === p.toma && x.desde)?.desde || p.referencias?.[1]
    const modelos = [...(personajes.length ? personajes : comparar && inicio ? [{ quien: 'los personajes de la película', imagen: claveDe(carpeta, inicio) }] : []), ...lugares]
    if (modelos.length) {
      const muestras = await Promise.all([0.35, 0.65, 0.98].map(async (x, k) => { const f = join(carpeta, 'cine', 'cuadros', `${p.id}_ver${k}.jpg`); await ff(['-v', 'error', '-y', '-i', video, '-vf', `select=eq(n\\,${Math.floor((cuadros - 1) * x)}),scale=640:640:force_original_aspect_ratio=decrease`, '-frames:v', '1', f]); return f }))
      try { cambio = await revisarClip({ ...ver, originales: modelos, cuadros: muestras }) } catch (e) { avisos.push(`No pude comparar los personajes de ${p.id} con su diseño (${e.message}).`) }
      await Promise.all(muestras.map((f) => fs.rm(f, { force: true })))
      if (cambio) avisos.push(`En ${p.id} cambió ${lugares.length ? 'algo que tenía que ser fiel' : 'el aspecto de los personajes'}: ${cambio}`)
    }
    cierra(send, id, `${r.archivo} · ${r.creditos ?? '?'} créditos${p.previo ? ` · unión ${union > 12 ? 'con salto' : 'limpia'}` : ''}${cambio ? ` · ⚠ ${cambio}` : ''}`)
    // The next clip would start from the wrong faces: better to stop with those credits unspent.
    if (cambio && pendientes[i + 1]?.previo === p.id) throw falla(`Paré antes del siguiente clip para no gastar más: ${p.id} dejó de parecerse al diseño original (${cambio}). Pídele al director que lo corrija; si te gusta así, dile que prosiga.`, 409)
  }
  return avisos
}

/** Colour of each look; grain, halation, vignette and hand-held camera are multipliers on top. */
const COLOR = {
  pelicula: { filtro: 'colorbalance=bs=.03:gs=.01:rh=.03:bh=-.03', contraste: 1.05, saturacion: 0.92, grano: 13, halos: 0.5, vineta: 1, destellos: 0.5, barras: true },
  limpio: { filtro: 'null', contraste: 1.02, saturacion: 1, grano: 0, halos: 0.15, vineta: 0 },
  calido: { filtro: 'colorbalance=rs=.05:bs=-.05:rm=.03:bm=-.03:rh=.04:bh=-.06', contraste: 1.03, saturacion: 1.04, grano: 9, halos: 0.6, vineta: 0.8 },
  noir: { filtro: 'hue=s=0', contraste: 1.2, saturacion: 0, grano: 16, halos: 0.4, vineta: 1.4 }
}

/** Half speed between two seconds of a clip, with the frames in between drawn; the rest plays as it came. */
export async function prepararLento(video, lento, salida) {
  const n = await contarCuadros(video), son = await tieneSonido(video), partes = []
  let va = 0
  for (const [de, a] of lentosDe(lento)) { const x = Math.round(de * FPS), y = Math.min(n, Math.round(a * FPS)); if (y <= x) continue; if (x > va) partes.push([va, x]); partes.push([x, y, true]); va = y }
  if (va < n) partes.push([va, n])
  const lenta = (p) => p[2]
  const imagen = partes.map((p, i) => `[0:v]trim=start_frame=${p[0]}:end_frame=${lenta(p) ? Math.min(n, p[1] + 2) : p[1]},setpts=${lenta(p) ? 2 : 1}*(PTS-STARTPTS)${lenta(p) ? `,minterpolate=fps=${FPS}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1:scd=none,tpad=stop_mode=clone:stop=8,trim=end_frame=${2 * (p[1] - p[0])}` : ''},setpts=N/${FPS}/TB[v${i}]`)
  const audio = son ? partes.map((p, i) => `[0:a]atrim=${p[0] / FPS}:${p[1] / FPS},asetpts=PTS-STARTPTS${lenta(p) ? ',atempo=0.5' : ''}[a${i}]`) : []
  await ff(['-v', 'error', '-y', '-i', video, '-filter_complex', [...imagen, ...audio, `${partes.map((_, i) => `[v${i}]${son ? `[a${i}]` : ''}`).join('')}concat=n=${partes.length}:v=1:a=${son ? 1 : 0}[v]${son ? '[a]' : ''}`].join(';'), '-map', '[v]', ...(son ? ['-map', '[a]', '-c:a', 'aac', '-b:a', '192k'] : []), '-c:v', 'libx264', '-crf', '12', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-r', String(FPS), salida])
}

/** The framing of a clip as a moving window on the picture: eased between its marks, held before the first and after the last. */
function ventanaDe(marcas, t0, W, H, margen, inercia = []) {
  if (!marcas.length && !inercia.length) return ''
  if (!marcas.length) marcas = [{ t: t0, zoom: 1, x: 0.5, y: 0.5 }]
  // What is left of the speed of the clip before: it starts at that speed and dies away.
  const queda = (k) => inercia.filter((x) => Math.abs(x[k]) > 0.0005).map((x) => { const u = `clip((on-${Math.round((x.t - t0) * FPS)})/${Math.round(FRENADA * FPS)},0,1)`; return `+${x[k].toFixed(4)}*${u}*(2-${u})` }).join('')
  const tramo = (k) => {
    const v = marcas.map((m) => m[k]), f = marcas.map((m) => Math.round((m.t - t0) * FPS))
    return [`${n3(v[0])}*lt(on,${f[0]})`, ...v.slice(1).map((b, i) => { const u = `((on-${f[i]})/${Math.max(1, f[i + 1] - f[i])})`; return `gte(on,${f[i]})*lt(on,${f[i + 1]})*(${n3(v[i])}+${n3(b - v[i])}*${u}*${u}*(3-2*${u}))` }), `${n3(v.at(-1))}*gte(on,${f.at(-1)})`].join('+')
  }
  const lado = `(1/((${tramo('zoom')})*(1${queda('zoom')})))`, x = `(max(${lado}/2,min(1-${lado}/2,${tramo('x')}${queda('x')}))`, y = `(max(${lado}/2-${margen},min(1-${lado}/2+${margen},${tramo('y')}${queda('y')}))`
  const p = (c, s, L) => `'${L}*${c}${s}${lado}/2)'`
  return `,perspective=x0=${p(x, '-', W)}:y0=${p(y, '-', H)}:x1=${p(x, '+', W)}:y1=${p(y, '-', H)}:x2=${p(x, '-', W)}:y2=${p(y, '+', H)}:x3=${p(x, '+', W)}:y3=${p(y, '+', H)}:sense=source:interpolation=cubic:eval=frame`
}

const n3 = (v) => String(Math.round(v * 1000) / 1000)

/** Puts a clip over the other one during their overlap. `parte(k)`: how much of the difference this clip takes, 0 to 1. */
function encimaDe(marcas, W, H, signo, parte) {
  const v = marcas.map((m, k) => { const s = signo * parte(k); return { zoom: 1 + s * m.zoom, x: s * m.x, y: s * m.y } })
  const e = (f) => `(${v.map((m, k) => `${(f(m)).toFixed(5)}*${k < v.length - 1 ? `eq(on,${k})` : `gte(on,${k})`}`).join('+')})`
  const p = (c, s, L) => `'${L}*${e((m) => 0.5 + (s * 0.5 - m[c]) / m.zoom)}'`
  return `,perspective=x0=${p('x', -1, W)}:y0=${p('y', -1, H)}:x1=${p('x', 1, W)}:y1=${p('y', -1, H)}:x2=${p('x', -1, W)}:y2=${p('y', 1, H)}:x3=${p('x', 1, W)}:y3=${p('y', 1, H)}:sense=source:interpolation=cubic:eval=frame`
}

/** The filter that joins the clips and finishes the picture. `luz`: mean brightness of the clips (0-255). */
export function filtroDeImagen(plan, linea, { vertical = false, luz = 60, tonos = [], inercia = [], solapes = {} } = {}) {
  const [w, h] = vertical ? [1080, 1920] : [1920, 1080], [W, H] = vertical ? [1170, 2080] : [2080, 1170]
  const a = plan.acabado || {}, color = COLOR[a.estilo || 'pelicula'], por = (k) => a[k] ?? 1, mov = por('camara')
  // Behind the bars of the wide format there is picture left: the framing can look a little higher or lower without getting closer.
  const barras = !vertical && (a.barras ?? color.barras ?? false)
  // The colour of the clip before is kept for the whole clip; what differs only in one area fades away after the join.
  const mapas = tonos.filter((x) => x?.mapa), conTono = (i) => {
    const t = tonos[i]
    if (!t) return ''
    if (!t.mapa) return lut(t)
    const n = linea.tramos.length + mapas.indexOf(t)
    // A still picture comes in its own time base: counted in frames of the film, or the last one of the clip is lost.
    return `${lut(t)}[c${i}];[${n}:v]settb=1/${FPS},loop=loop=${linea.tramos[i].cuadros + FPS}:size=1,setpts=N,scale=${W}:${H}:flags=bicubic,setsar=1,format=gbrp,fade=t=out:st=0:d=1.5:color=0x808080[m${i}];[c${i}][m${i}]blend=all_mode=grainmerge:shortest=0:repeatlast=1,trim=end_frame=${linea.tramos[i].cuadros},setpts=N/${FPS}/TB`
  }
  const lut = (t) => (t ? `,lutrgb=${['r', 'g', 'b'].map((c, k) => `${c}='clip(val*${t.ganancia[k].toFixed(4)}+${t.suma[k].toFixed(2)},0,255)'`).join(':')}` : '')
  const llena = `scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H},setsar=1,format=gbrp`
  // The clip before, still playing under this one: without its own frames after the cut both meet halfway, so neither jumps.
  const conSolape = (i) => {
    const s = solapes[linea.tramos[i].id]
    if (!s) return ''
    const suave = (k) => { const u = (k + 1) / (s.n + 1); return u * u * (3 - 2 * u) }, mitad = s.quita > 0
    const nuevo = mitad ? encimaDe([...s.marcas, { zoom: 0, x: 0, y: 0 }], W, H, -1, (k) => (k < s.n ? 1 - suave(k) : 0)) : ''
    return `${nuevo},settb=1/${FPS},fps=${FPS}[n${i}];[${i - 1}:v]select='between(n,${s.desde},${s.desde + s.n - 1})',setpts=N/${FPS}/TB,${llena}${lut(tonos[i - 1])}${encimaDe(s.marcas, W, H, 1, mitad ? suave : () => 1)},settb=1/${FPS},fps=${FPS}[a${i}];[a${i}][n${i}]xfade=transition=fade:duration=${(s.n / FPS).toFixed(4)}:offset=0,trim=end_frame=${linea.tramos[i].cuadros},setpts=N/${FPS}/TB`
  }
  const usados = linea.tramos.map((t, i) => `[${i}:v]select='${t.rangos.map(([a, b, paso]) => `between(n,${a},${b})${paso > 1 ? `*not(mod(n-${a},${paso}))` : ''}`).join('+')}',setpts=N/${FPS}/TB,${llena}${conTono(i)}${conSolape(i)}${ventanaDe((linea.encuadres || []).filter((e) => e.toma === (t.plano ?? t.toma)), t.t0, W, H, barras ? 0.1 : 0, inercia.filter((x) => x.plano === (t.plano ?? t.toma) && (x.desde ?? x.t) <= t.t0 + 0.001))}[v${i}]`)
  const grano = Math.round(color.grano * por('grano')), halos = Math.min(1, color.halos * por('halos')), vineta = color.vineta * por('vineta')
  // Fast shaking is only for a film that asks for it («camara» above 1) and for the hits of an action scene.
  const golpes = (fuerte, suave) => (plan.animo in MELODIAS && plan.animo !== 'epico' ? [] : golpe(n3(fuerte * Math.min(1, mov)), n3(suave * Math.min(1, mov))))
  const golpe = (fuerte, suave) => linea.eventos.filter((e) => e.tipo === 'impacto' || e.tipo === 'golpe').map((e) => `${e.tipo === 'impacto' ? fuerte : suave}*exp(-${e.tipo === 'impacto' ? 6 : 5}*max(t-${n3(e.t)},0))*gt(t,${n3(e.t)})`)
  // A still take only breathes; in an action take the operator runs after it.
  const quieta = new Set((plan.tomas || []).filter((t) => t.camara === 'quieta').map((t) => t.id))
  const mano = (accion) => linea.tramos.map((t) => `${n3(quieta.has(t.toma) ? 0 : accion * Math.max(0, mov - 1))}*between(t,${n3(t.t0)},${n3(t.t0 + t.cuadros / FPS - 0.001)})`)
  const impactos = linea.eventos.filter((e) => e.tipo === 'impacto')
  // Light is raised with gamma, so the blacks stay black: a flash, or lightning that flickers twice.
  const pulso = (t, g, cae) => `${g}*exp(-${cae}*max(t-${n3(t)},0))*gte(t,${n3(t)})`
  const luces = [...impactos.map((e) => pulso(e.t, 0.7, 11)), ...linea.eventos.filter((e) => e.tipo === 'relampago').flatMap((e) => [pulso(e.t, 0.45, 26), pulso(e.t + 0.13, 0.6, 8)])]
  const brillo = Math.min(1, (color.destellos || 0) * por('destellos')), banda = Math.round((h - w / 2.39) / 2)
  // Walking: the head drops on every step and sways from one foot to the other. Outside of it the operator only breathes.
  const anda = (f) => (linea.pasos || []).map(([a, b]) => `max(0,min(1,min((t-${n3(a)})/0.35,(${n3(b)}-t)/0.6)))*${f(`(${n3(Math.PI * 1.75)}*(t-${n3(a)}))`)}`)
  const andaX = anda((u) => `20*sin(${u})`), andaY = anda((u) => `34*(abs(cos(${u}))-0.5)`), mas = (l) => l.map((x) => `+${x}`).join('')
  const giro = [`${n3(0.18 * mov)}*sin(t*1.1)`, ...anda((u) => `0.45*sin(${u})`), ...impactos.map((e) => `${n3(mov)}*exp(-4*max(t-${n3(e.t)},0))*gt(t,${n3(e.t)})*sin((t-${n3(e.t)})*22)`)].join('+')
  // Where the model cut on its own, a whip of the camera hides the jump.
  const saltos = (linea.saltos || []).map((x) => x.t), ventana = (a, b) => saltos.map((t) => `between(t,${n3(t - a)},${n3(t + b)})`).join('+')
  const barrido = saltos.length ? `gblur=sigma=14:sigmaV=3:enable='${ventana(0.13, 0.2)}',gblur=sigma=34:sigmaV=5:enable='${ventana(0.05, 0.11)}',` : ''
  // A common blink, a quarter of a second: two soft lids that close fast, meet a little below the middle and open a bit slower.
  const cierra = (linea.parpadeos || []).map((t) => `max(0,min(1,min((t-${n3(t - 0.1)})/0.08,(${n3(t + 0.18)}-t)/0.13)))`).join('+')
  const parpados = cierra ? `[ojo];color=black:s=${w + 80}x${h}:r=${FPS}:d=${n3(linea.total + 1)},format=yuva420p,pad=iw:ih+160:0:80:color=black@0,gblur=sigma=24:planes=8,split[p1][p2];[ojo][p1]overlay=x=-40:y='-H-90+(H*0.58+100)*(${cierra})':eval=frame:shortest=1[ojo2];[ojo2][p2]overlay=x=-40:y='H+10-(H*0.46+180)*(${cierra})':eval=frame:shortest=1` : ''
  // A scene lit dark on purpose stays dark.
  const gamma = plan.iluminacion ? 1 : n3(1 + 0.17 * Math.min(1, Math.max(0, (90 - luz) / 45)))
  return [
    ...usados,
    `${linea.tramos.map((_, i) => `[v${i}]`).join('')}concat=n=${linea.tramos.length}:v=1:a=0,fps=${FPS},${barrido}${color.filtro},eq=contrast=${color.contraste}:gamma=${gamma}:saturation=${color.saturacion}${grano ? `,noise=alls=${grano}:allf=t` : ''},rotate='(${giro})*PI/180':c=black:ow=iw:oh=ih,crop=${w}:${h}:x='${(W - w) / 2}+${n3(9 * Math.min(1.6, mov))}*sin(t*.8)${mas(andaX)}+(${[...mano(7), ...golpes(34, 18)].join('+')})*(sin(t*31)*.6+sin(t*53+1)*.4)':y='${(H - h) / 2}+${n3(6 * Math.min(1.6, mov))}*sin(t*.61+1)${mas(andaY)}+(${[...mano(5), ...golpes(24, 16)].join('+')})*(sin(t*37+2)*.6+sin(t*61)*.4)',format=gbrp,split[x][y]`,
    `[y]lutrgb=r='max(val-165,0)*2.2':g='max(val-190,0)*1.3':b='max(val-205,0)*.8',scale=${w / 4}:${h / 4},${brillo ? `split[h1][h2];[h2]gblur=sigma=46:sigmaV=0.8,lutrgb=r='val*${n3(1.2 * brillo)}':g='val*${n3(3.6 * brillo)}':b='val*${n3(9 * brillo)}'[raya];[h1]gblur=sigma=9[bola];[bola][raya]blend=all_mode=screen` : 'gblur=sigma=9'},scale=${w}:${h}:flags=bicubic,format=gbrp[halo]`,
    `[x][halo]blend=all_mode=screen:all_opacity=${n3(brillo ? Math.max(halos, 0.4) : halos)}${vineta ? `,vignette=${n3((Math.PI / 6) * vineta)}` : ''}${impactos.length ? `,rgbashift=rh=-5:bh=5:enable='${impactos.map((e) => `between(t,${n3(e.t)},${n3(e.t + 0.21)})`).join('+')}'` : ''}${luces.length ? `,eq=gamma='1+${luces.join('+')}':eval=frame` : ''}${plan.fundido === false ? '' : `,fade=t=out:st=${n3(linea.total - 0.55)}:d=0.5`}${parpados}${barras ? `,drawbox=y=0:h=${banda}:c=black:t=fill,drawbox=y=${h - banda}:h=${banda}:c=black:t=fill` : ''},format=yuv420p[v]`
  ].join(';')
}

async function medir(video, filtro, patron) { const { stderr } = await ff(['-i', video, '-af', filtro, '-vn', '-f', 'null', '-']); return Number(patron.exec(stderr)?.[1]) }

/** Score, clip sound and effects. The arc is what makes the hit big: held back, sunk, silent, released. */
export function mezclaDe(linea, ganaPista, { voz = null, habla = [] } = {}) {
  const fin = `afade=t=out:st=${n3(linea.total - 0.9)}:d=0.88`, momentos = respiros(linea.eventos)
  // Learnt from the reference film: 1.5 s before the hit the highs go and the stereo opens, then a quarter of a second of almost nothing.
  const hunde = momentos.map((t) => `between(t,${n3(t - 1.5)},${n3(t)})*min(1,(t-${n3(t - 1.5)})/0.6)`).join('+') || '0'
  const calla = momentos.map((t) => `between(t,${n3(t - 0.24)},${n3(t)})`).join('+') || '0'
  // While someone in the picture speaks, the score steps back; a voice over the picture pushes everything down by itself.
  const baja = habla.length ? `,volume='1-0.75*min(1,${habla.map(([a, b]) => `max(0,min(1,min((t-${n3(a - 0.25)})/0.25,(${n3(b + 0.35)}-t)/0.35)))`).join('+')})':eval=frame` : ''
  const cama = ganaPista === null ? '' : `[5:a]aresample=48000,aformat=channel_layouts=stereo,volume='${n3(10 ** (ganaPista / 20))}*if(lt(t,${n3(momentos[0] ?? 0)}),0.56,1)':eval=frame${baja},afade=t=in:d=0.4,${fin}[p];`
  // The hits of a film without original score stay out of the breath: nothing else is in that track.
  return `[1:a]aresample=48000,volume=1dB${baja},${fin}[m];[3:a]${fin}[lugar];${cama}[0:a][m][lugar]${cama ? '[p]' : ''}amix=inputs=${cama ? 4 : 3}:normalize=0:duration=first,asplit[c][d];`
    + `[c]volume='1-min(1,${hunde})':eval=frame[seco];[d]lowpass=f=700,extrastereo=m=1.7:c=0,volume='min(1,${hunde})':eval=frame[hondo];`
    + `[seco][hondo]amix=inputs=2:normalize=0,volume='1-0.8*min(1,${calla})':eval=frame[cuerpo];[2:a]aresample=48000,aformat=channel_layouts=stereo[fx];`
    + (voz === null ? `[cuerpo][fx][4:a]amix=inputs=3:normalize=0:duration=first,alimiter=limit=.8:level=false[o]`
      : `[cuerpo][fx][4:a]amix=inputs=3:normalize=0:duration=first,aformat=channel_layouts=stereo[todo];[${voz}:a]aresample=48000,aformat=channel_layouts=stereo,asplit[dice][llave];`
        + `[todo][llave]sidechaincompress=threshold=0.02:ratio=4:attack=40:release=400[bajo];[bajo][dice]amix=inputs=2:normalize=0:duration=first,alimiter=limit=.8:level=false[o]`)
}

const sonoridad = (f) => medir(f, 'ebur128', /Integrated loudness:\s+I:\s+(-?[\d.]+) LUFS/)

/** The sound of each clip in its place. Inside a take it crosses over the join; it only stops at a cut. `ganas`: dB, null = silent clip. */
export const pistasDeClips = (linea, ganas) => linea.tramos.map((t, i) => {
  const dura = t.cuadros / FPS, cola = linea.tramos[i + 1] && !linea.tramos[i + 1].corte ? 0.35 : 0, entra = i && !t.corte ? 0.3 : 0.04
  const lugar = `adelay=${Math.round(t.t0 * 1000)}:all=1[s${i}]`
  if (ganas[i] === null) return `anullsrc=r=48000:cl=stereo,atrim=0:${n3(dura)},${lugar}`
  return `[${i}:a]atrim=${n3(t.rangos[0][0] / FPS)},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,atrim=0:${n3(dura + cola)},apad=whole_dur=${n3(dura + cola)},volume=${n3(ganas[i])}dB,afade=t=in:d=${entra},afade=t=out:st=${n3(cola ? dura : dura - 0.08)}:d=${cola || 0.08},${lugar}`
})

/** Joins, grades and mixes. Returns the loudness of the result. */
export async function montar({ plan, linea, videos, solapes = {}, formato, trabajo, salida, sonido = null, voces = [], skillsDir }) {
  const vertical = formato === 'vertical'
  const luces = await Promise.all(videos.map(async (v) => Number(/YAVG=([\d.]+)/.exec((await ff(['-v', 'error', '-i', v, '-vf', 'fps=1,tile=4x3,scale=320:-2,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-', '-frames:v', '1', '-an', '-f', 'null', '-'])).stdout)?.[1] || 60)))
  const pasos = pasosDe(plan), hablan = new Set(pasos.filter((p) => p.dice.length).map((p) => p.id))
  const ganas = await Promise.all(videos.map(async (v, i) => {
    if (!await tieneSonido(v)) return null
    const media = await medir(v, 'volumedetect', /mean_volume: (-?[\d.]+) dB/)
    return Number.isFinite(media) ? Math.max(-12, Math.min(hablan.has(linea.tramos[i].id) ? 14 : 9, (hablan.has(linea.tramos[i].id) ? -18 : -25) - media)) : 0
  })), pistas = pistasDeClips(linea, ganas)
  const habla = linea.tramos.flatMap((t) => (pasos.find((p) => p.id === t.id)?.dice || []).map((v) => [t.t0 + v.en, Math.min(t.t0 + t.cuadros / FPS, t.t0 + v.en + duraDicho(v.texto) + 0.6)]))
  const dicho = join(trabajo, 'voz.wav'), escrito = voces.length > 0 && plan.subtitulos !== false
  if (voces.length) await pistaDeVoz(voces, linea.total, dicho, sonoridad)
  if (escrito) {
    await fs.writeFile(join(trabajo, 'subtitulos.ass'), subtitulosDeVoz(voces, vertical ? { ancho: 1080, alto: 1920 } : { ancho: 1920, alto: 1080 }))
    await fs.cp(FUENTES, join(trabajo, 'fuentes'), { recursive: true })
  }
  const [tonos, inercia] = await Promise.all([igualarColor({ linea, videos, vertical, carpeta: trabajo }), inerciaDe({ linea, videos, vertical, solapes })]), mapas = tonos.filter((x) => x?.mapa).map((x) => x.mapa)
  const base = join(trabajo, 'base.mov'), wav = join(trabajo, 'musica.wav'), mezcla = join(trabajo, 'mezcla.wav')
  const pista = plan.musica === 'biblioteca' ? sonido.musica : null
  // Holding the breath before a hit belongs to tension; in a tender scene it sounds like a fault.
  const blanda = plan.animo in MELODIAS && plan.animo !== 'epico'
  await fs.writeFile(wav, componer({ total: linea.total, eventos: linea.eventos, cortes: linea.cortes, animo: plan.animo, musica: (plan.musica || 'original') === 'original' }))
  // The heart is heard through the breath; the rest belongs to the place and sinks with it.
  const suyos = (en) => efectosPropios(linea.total, linea.eventos.filter((e) => PROPIOS[e.tipo] && (e.tipo === 'latido') === en))
  const lugar = join(trabajo, 'lugar.wav'), latidos = join(trabajo, 'latidos.wav')
  await fs.writeFile(lugar, suyos(false)); await fs.writeFile(latidos, suyos(true))
  const sonidos = await resolverSonidos('cine-secuencia', sonido, { skillsDir }), sueltos = join(trabajo, 'efectos.wav')
  await pistaEfectos(colocar(linea.eventos.filter((e) => !PROPIOS[e.tipo]).map((e) => ({ ancla: e.t, tipo: e.tipo, ...(e.vol === undefined ? {} : { vol: e.vol }) })), sonidos, 'cine-secuencia'), linea.total, sueltos, { sonidos })
  await ff(['-v', 'error', '-y', ...[...videos, ...mapas].flatMap((v) => ['-i', v]), '-filter_complex', [filtroDeImagen(plan, linea, { vertical, tonos, inercia, solapes, luz: luces.reduce((a, b) => a + b, 0) / luces.length }) + (escrito ? ';[v]ass=subtitulos.ass:fontsdir=fuentes,format=yuv420p[vs]' : ''), ...pistas, `${pistas.map((_, i) => `[s${i}]`).join('')}amix=inputs=${pistas.length}:normalize=0,apad=whole_dur=${n3(linea.total)}[fx]`].join(';'), '-map', escrito ? '[vs]' : '[v]', '-map', '[fx]', '-c:v', 'libx264', '-preset', 'fast', '-crf', '20', '-maxrate', '24M', '-bufsize', '36M', '-r', String(FPS), '-c:a', 'pcm_s16le', '-t', n3(linea.total), base], { cwd: trabajo })
  await ff(['-v', 'error', '-y', '-i', base, '-i', wav, '-i', sueltos, '-i', lugar, '-i', latidos, ...(pista ? ['-stream_loop', '-1', '-ss', n3(pista.inicio || 0), '-i', pista.archivo] : []), ...(voces.length ? ['-i', dicho] : []), '-filter_complex', mezclaDe(blanda ? { ...linea, eventos: [] } : linea, pista ? -17 - await sonoridad(pista.archivo) : null, { voz: voces.length ? (pista ? 6 : 5) : null, habla }), '-map', '[o]', '-t', n3(linea.total), mezcla])
  const terminar = (gana) => ff(['-v', 'error', '-y', '-i', base, '-i', mezcla, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', `volume=${n3(gana)}dB,aresample=192000,alimiter=limit=.8:level=false,aresample=48000`, '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', salida])
  let gana = -14 - await sonoridad(mezcla)
  await terminar(gana)
  // The limiter eats part of the gain in a loud mix: one correction leaves it at the target.
  let lufs = await sonoridad(salida)
  if (Math.abs(lufs + 14) > 0.5) { gana += -14 - lufs; await terminar(gana); lufs = await sonoridad(salida) }
  for (const f of mapas) await fs.rm(f, { force: true })
  return { lufs }
}

/** The queue of Flow as `pedirClip`. */
export function pedirAFlow({ cola, carpeta, formato, cancelado = () => false }) {
  return async (pedido, alAvanzar) => {
    let t = cola.pedir({ ...pedido, tarea: 'generar', proyecto: carpeta, formato, resolucion: '720p' })
    while (!['lista', 'error'].includes(t.estado)) {
      if (cancelado() && cola.cancelar(t.id)) throw new Error('Producción cancelada. Los clips ya hechos se conservan.')
      alAvanzar(t.paso === 'permiso' ? 'Flow pide que aceptes un aviso en la ventana de Chrome que se abrió' : t.estado === 'en-fila' ? 'en la fila de Flow' : `Flow: ${t.paso || 'generando'}`)
      t = await cola.esperar(t.id, 5000)
    }
    if (t.estado === 'error') throw new Error(`El clip ${pedido.nombre} no salió: ${t.error}`)
    return { archivo: t.archivo, creditos: t.coste?.creditos ?? null }
  }
}

/** A change asked in the chat goes into the plan first. If the AI leaves it broken, everything goes back to how it was. */
export async function aplicarCambioCine({ carpeta, formato, editar }) {
  if (!editar) throw falla('No hay una IA conectada para aplicar ese cambio.')
  const actual = join(carpeta, 'cine'), copia = join(carpeta, '.cine-antes')
  await fs.rm(copia, { recursive: true, force: true }); await fs.cp(actual, copia, { recursive: true })
  try {
    await editar()
    const { errores } = await estadoDeCine(carpeta, formato === 'vertical' ? 'vertical' : 'horizontal')
    if (errores.length) throw falla(`El cambio dejó la secuencia incompleta y lo deshice:\n- ${errores.slice(0, 6).join('\n- ')}`)
  } catch (e) { await fs.rm(actual, { recursive: true, force: true }); await fs.rename(copia, actual); throw e }
  finally { await fs.rm(copia, { recursive: true, force: true }) }
}

export function crearCine({ dirFor, motorDir, flow, sintetizarVoz = null, transcribe = null, obtenerApiKey = () => '', comparar = false }) {
  const ocupados = new Set()
  const carpetaDe = (body) => [body.researchPath, body.workspace].filter(Boolean).find((p) => existsSync(join(p, 'cine', 'secuencia.json')))

  async function prepare(body = {}, { onEvent = () => {} } = {}) {
    const dir = dirFor(body.projectId, body.workspace || body.customWorkspacePath), carpeta = carpetaDe(body)
    if (!carpeta) throw falla('No encuentro la secuencia (cine/secuencia.json). Pídele al director que la escriba.')
    if (ocupados.has(dir)) throw falla('El proyecto tiene una operación en curso.', 409)
    const formato = body.format === 'vertical' ? 'vertical' : 'horizontal'
    abre(onEvent, 't_secuencia', 'Revisión de la secuencia', 'tomas, uniones, imágenes clave y créditos')
    const e = await estadoDeCine(carpeta, formato)
    if (e.errores.length) throw falla(`La secuencia no está lista:\n- ${e.errores.slice(0, 10).join('\n- ')}`)
    const previo = await leer(join(dir, 'manifest.json')), pasos = pasosDe(e.plan), linea = lineaDeTiempo(e.plan, (id) => e.clips[id]?.cuadros || pasos.find((p) => p.id === id).segundos * FPS)
    cierra(onEvent, 't_secuencia', [`${e.plan.tomas.length} tomas, ${pasos.length} clips, unos ${linea.total.toFixed(1)} s.`, e.pendientes.length ? `Faltan ${e.pendientes.length} clips: ${e.creditos} créditos.` : 'Todos los clips están hechos: solo se vuelve a montar.', ...e.avisos.map((a) => `⚠ ${a}`)].join('\n'))
    // Credits are only spent with a yes that names the figure: a retry or an edit that costs more comes back here to ask.
    const aprobados = (await leer(join(carpeta, 'cine', 'presupuesto.json')))?.creditos ?? 0
    if (e.creditos > Math.max(aprobados, Number(body.creditosAprobados) || 0)) return { success: true, necesitaAprobacion: { creditos: e.creditos, clips: e.pendientes.length } }
    // The words are spoken before any credit is spent: if the voice fails or does not fit, nothing was paid.
    let voces = []
    if (linea.voces.length) {
      abre(onEvent, 't_voz', 'Voz', `${linea.voces.length} ${linea.voces.length === 1 ? 'frase' : 'frases'}`)
      voces = await decirVoces({ carpeta, voces: linea.voces, voz: body.vozCine || {}, sintetizar: sintetizarVoz, transcribe })
      if (!colocarVoces(voces.map((v, i) => ({ ...v, t: linea.voces[i].t })), linea.total)) throw falla(`La voz dura ${voces.reduce((s, v) => s + v.dura, 0).toFixed(1)} s y no cabe en la escena, que dura ${linea.total.toFixed(1)} s. Pídele al director que quite palabras. No gasté créditos.`)
      cierra(onEvent, 't_voz', voces.map((v) => `«${v.texto}» · ${v.dura.toFixed(1)} s`).join('\n'))
    }
    if (e.creditos > aprobados) await anotarPresupuesto(carpeta, e.creditos)
    const manifest = {
      schema: 1, style: 'cine-secuencia', projectDir: dir, revision: (previo?.revision || 0) + 1, title: body.title || e.plan.titulo || 'Realista',
      format: formato, fps: FPS, width: formato === 'vertical' ? 1080 : 1920, height: formato === 'vertical' ? 1920 : 1080, duration: linea.total, audio: null, timing: 'sequence', researchPath: carpeta,
      scenes: e.plan.tomas.map((t) => ({ id: `toma-${t.id}`, title: `Toma ${t.id}`, text: (Array.isArray(e.plan.voces) ? e.plan.voces : []).filter((v) => t.tramos.some((x) => x.id === v.tramo)).map((v) => v.texto).join(' '), duration: linea.tramos.filter((x) => x.toma === t.id).reduce((s, x) => s + x.cuadros, 0) / FPS })),
      character: null, voces, production: { status: 'ready', engine: 'cine' }, ...(previo?.render ? { render: previo.render } : {})
    }
    await fs.mkdir(dir, { recursive: true })
    await guardar(join(dir, 'manifest.json'), manifest)
    return { success: true, manifest, projectDir: dir }
  }

  async function producir({ dir, manifest, send, cancelado, pedirClip }) {
    const carpeta = manifest.researchPath, formato = manifest.format
    const estado = await estadoDeCine(carpeta, formato)
    if (estado.errores.length) throw falla(`La secuencia no está lista:\n- ${estado.errores.join('\n- ')}`)
    const avisos = [...estado.avisos, ...(estado.pendientes.length ? await generarClips({ carpeta, estado, comparar, apiKey: obtenerApiKey() || '', pedirClip: pedirClip || pedirAFlow({ cola: flow().cola, carpeta, formato, cancelado }), send, cancelado }) : [])]
    if (cancelado()) throw new Error('Producción cancelada. Los clips ya hechos se conservan.')
    const pasos = pasosDe(estado.plan), videos = {}, mueve = {}
    const lentos = await fs.mkdtemp(join(tmpdir(), 'trama-cine-'))
    try {
    await Promise.all(pasos.map(async (p) => {
      videos[p.id] = join(carpeta, estado.clips[p.id].archivo)
      if (p.lento) { const f = join(lentos, `${p.id}.mp4`); await prepararLento(videos[p.id], p.lento, f); videos[p.id] = f }
      mueve[p.id] = await medirMovimiento(videos[p.id])
    }))
    const linea0 = lineaDeTiempo(estado.plan, (id) => estado.clips[id].cuadros, (id) => mueve[id])
    const solapes = await solapesDe({ linea: linea0, videos: pasos.map((p) => videos[p.id]), cuadros: pasos.map((p) => mueve[p.id].length + 1), vertical: formato === 'vertical', hablan: new Set(pasos.filter((p) => p.dice.length).map((p) => p.id)) })
    const quita = Object.fromEntries(linea0.tramos.slice(1).map((t, i) => [linea0.tramos[i].id, solapes[t.id]?.quita || 0]))
    const linea = lineaDeTiempo(estado.plan, (id) => estado.clips[id].cuadros, (id) => mueve[id], (id) => quita[id] || 0)
    // The real clips move the marks a little, so the lines are placed again on the finished timeline.
    const dichas = linea.voces.map((v) => ({ ...(manifest.voces || []).find((d) => d.texto === v.texto.trim()), t: v.t }))
    if (dichas.some((v) => !v.archivo || !existsSync(v.archivo))) throw falla('Las frases cambiaron desde la última preparación: vuelve a preparar el video.')
    const voces = colocarVoces(dichas, linea.total)
    if (!voces) throw falla('La voz ya no cabe en la escena montada: pídele al director que quite palabras. Los clips ya hechos se conservan.')
    for (const x of linea.saltos.filter((y) => !y.pedido)) avisos.push(`El clip ${x.tramo} trae un salto propio en el segundo ${x.t.toFixed(1)}: lo tapé con un barrido. Para quitarlo del todo hay que volver a generarlo con más segundos o una clave más cercana.`)
    abre(send, 't_montaje', 'Montaje', voces.length ? 'uniones, cámara en mano, color, voz, subtítulos y música' : 'uniones, cámara en mano, color, grano, halos y música')
    const salida = join(dir, `render-r${manifest.revision}-${Date.now()}`), trabajo = `${salida}.tmp`
    await fs.mkdir(trabajo, { recursive: true })
    try {
      const video = join(trabajo, 'video.mp4')
      const { lufs } = await montar({ plan: estado.plan, linea, solapes, videos: pasos.map((p) => videos[p.id]), formato, trabajo, salida: video, sonido: validarPlan(await leerPlan(carpeta), 'cine-secuencia', carpeta).plan, voces, skillsDir: join(motorDir, '..', 'skills') })
      cierra(send, 't_montaje', `${linea.total.toFixed(1)} s, ${linea.cortes.length} cortes, ${lufs} LUFS.`)
      abre(send, 't_auditoria', 'Comprobaciones', 'duración, tamaño, volumen y hoja de fotogramas')
      const nodo = (args) => exec(process.execPath, args, { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
      const instante = Math.min(linea.total - 0.6, (linea.eventos.find((x) => x.tipo === 'impacto')?.t ?? linea.total * 0.35) + 0.5)
      await ff(['-v', 'error', '-y', '-ss', n3(instante), '-i', video, '-frames:v', '1', join(trabajo, 'portada.png')])
      await nodo([join(motorDir, 'hoja.mjs'), video, join(trabajo, 'hoja.png'), '--n', '16'])
      try { await nodo([join(motorDir, 'comprobar.mjs'), video, '--duracion', String(linea.total), '--fps', String(FPS), '--tamano', `${manifest.width}x${manifest.height}`, '--lufs', '-14', '--pico', '-1', '--negro-ok']) }
      catch (e) { throw new Error(`El video no pasó la auditoría técnica:\n${e.stdout || e.message}`) }
      // The closing fade is black on purpose; black anywhere else comes from a clip that went wrong.
      const negro = /black_start:([\d.]+)/.exec((await ff(['-t', n3(linea.total - 0.6), '-i', video, '-vf', 'blackdetect=d=0.3:pic_th=0.99', '-an', '-f', 'null', '-'])).stderr)?.[1]
      if (negro) avisos.push(`Hay cuadros negros en el segundo ${negro}.`)
      // What is heard is compared with the script, and whoever speaks in several clips with themselves.
      const camara = linea.tramos.flatMap((t) => pasos.find((p) => p.id === t.id).dice.map((v) => ({ texto: v.texto, desde: t.t0, hasta: t.t0 + t.cuadros / FPS, clip: videos[t.id], en: v.en, dura: duraDicho(v.texto), personaje: personajeDe(v) })))
      const frases = [...voces.map((v) => ({ texto: v.texto, desde: v.t, hasta: v.t + v.dura })), ...camara]
      const oido = frases.length ? await comprobarVoz({ video, frases, transcribe }) : { avisos: [], resumen: '' }
      avisos.push(...oido.avisos)
      cierra(send, 't_auditoria', ['Auditoría técnica aprobada.', ...(oido.resumen ? [oido.resumen] : []), ...avisos.map((a) => `⚠ ${a}`)].join('\n'))
      for (const f of ['base.mov', 'mezcla.wav', 'musica.wav', 'efectos.wav', 'lugar.wav', 'latidos.wav', 'voz.wav', 'subtitulos.ass', 'fuentes']) await fs.rm(join(trabajo, f), { recursive: true, force: true })
      await fs.rename(trabajo, salida)
      const en = (f) => join(salida, f)
      return {
        videoPath: en('video.mp4'), videoUrl: url(en('video.mp4')), portadaPath: en('portada.png'), hojaPath: en('hoja.png'), hojaUrl: url(en('hoja.png')),
        duration: linea.total, engine: 'cine', fps: FPS, width: manifest.width, height: manifest.height, sizeBytes: statSync(en('video.mp4')).size, revision: manifest.revision,
        exportedAt: new Date().toISOString(), loudness: { lufs, truePeak: Math.round((await measureLoudness(en('video.mp4'))).truePeak * 10) / 10 }, avisos, audioPath: null, previewOnly: false
      }
    } catch (e) { await fs.rm(trabajo, { recursive: true, force: true }); throw e }
    } finally { await fs.rm(lentos, { recursive: true, force: true }) }
  }

  async function render(req, res, { manifest, dir, onCancel } = {}) {
    if (ocupados.has(dir)) throw falla('El video ya se está produciendo.', 409)
    ocupados.add(dir)
    if (!res.headersSent) { res.setHeader('Content-Type', 'text/event-stream; charset=utf-8'); res.setHeader('Cache-Control', 'no-cache, no-transform'); res.flushHeaders?.() }
    const send = (d) => { if (!res.destroyed) res.write(`data: ${JSON.stringify(d)}\n\n`) }
    let cortado = false
    onCancel?.(() => { cortado = true })
    res.on('close', () => { if (!res.writableEnded) cortado = true })
    try {
      const data = await producir({ dir, manifest, send, cancelado: () => cortado })
      manifest.render = data
      await guardar(join(dir, 'manifest.json'), manifest)
      send({ type: 'done', ...data })
    } catch (e) { send({ type: 'error', message: e.message, cancelled: cortado }) } finally { ocupados.delete(dir); res.end() }
  }
  return { prepare, render, producir }
}
