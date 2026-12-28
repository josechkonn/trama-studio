// Montaje del estilo «Flujo» (motion graphics): de la voz aprobada y la partitura al MP4 final.
//
//   preparar   1. acorta las pausas largas de la voz (el ritmo de un motion graphics no deja huecos)
//              2. la transcribe palabra por palabra
//              3. ancla cada entrada, acción, hilo y lectura de la partitura a la palabra que la nombra
//              4. copia los recursos (los de internet ya bajados, el personaje, los componentes propios) al proyecto
//              5. mide la amplitud de la voz cuadro a cuadro (la boca del personaje) y audita la partitura
//   renderizar 6. Remotion pinta el video (2D: CSS, SVG; sin WebGL), en paralelo
//              7. efectos (motor sonoro del estilo, sonido/): whoosh en cada transición orgánica, pop en lo que llega
//                 con rebote, golpe en los cortes; con los sonidos que eligió la IA (Epidemic Sound) o el kit
//              8. voz + efectos (+ música bajo la voz, con ducking) masterizados a -16 LUFS / -1,5 dBTP, y comprobados
//              9. portada, hoja de revisión, auditoría técnica y medición de movimiento
import fs from 'node:fs/promises'
import { existsSync, statSync } from 'node:fs'
import { perfilActual } from '../hardware.mjs'
import { candidatosNavegador, tipoEnlaceCarpeta } from '../plataforma.mjs'
import { resolverBinario } from '../plataforma.mjs'
import { basename, dirname, extname, isAbsolute, join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import os from 'node:os'
import { ffmpegBin, masterVideo } from '../medicion.mjs'
import { pintarMiniatura, tituloCorto } from '../miniatura.mjs'
import { recortarSilencios } from '../tutorial-web/montaje.mjs'
import { estiloUsuarioParaManifest } from '../estilo-usuario-runtime.mjs'
import { FPS, anclarPartitura, auditarPartitura, normalizarPartitura } from './partitura.mjs'
import { analizar, leerCuadros, medir } from './comprobar-movimiento.mjs'
import { comprobarLayout } from './comprobar-layout.mjs'
import { revisar } from './revisar.mjs'
import { repararCuadrosRotos } from './reparar-cuadros.mjs'
import { colocar, leerPlan, mezclarSonido, resumirInforme, sonidosKit } from '../sonido/motor.mjs'
import { firmaDirectorio, hashObjeto, renderIncremental } from '../render-incremental.mjs'

const exec = promisify(execFile)
const pythons = {}
/** Python con numpy y scipy (pulso.py) o además OpenCV (comprobar-estilo.py, medir-estilo.py). */
async function pythonParaPulso(extra = []) {
  const k = extra.join(',')
  if (k in pythons) return pythons[k]
  try { pythons[k] = await (await import('../cartoon/proyecto.mjs')).pythonConNumpy(extra) } catch { pythons[k] = null }
  return pythons[k]
}
const redondear = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d
const ffprobeBin = () => resolverBinario('ffprobe')
const hash = (v) => createHash('sha256').update(v).digest('hex').slice(0, 16)
async function digest(path) { return createHash('sha256').update(await fs.readFile(path)).digest('hex') }
async function duracion(path) {
  const { stdout } = await exec(ffprobeBin(), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', path])
  const d = Number(stdout.trim())
  if (!Number.isFinite(d) || d <= 0) throw new Error(`No se pudo medir ${basename(path)}.`)
  return d
}
async function atomico(path, valor) { const tmp = `${path}.${process.pid}.tmp`; await fs.writeFile(tmp, JSON.stringify(valor, null, 2)); await fs.rename(tmp, path) }
const herramienta = (send, id, name, target, input = {}) => send({ type: 'tool_start', tool: { id, name, target, status: 'running', input } })
const terminada = (send, id, output) => send({ type: 'tool_complete', toolId: id, output })
const CHROME = candidatosNavegador()

// ───────────────────────── Recursos ─────────────────────────

/** Todas las rutas de recursos de un elemento (y de sus hijos), para copiarlas y reescribirlas. */
function recorrerRecursos(partitura, fn) {
  const elemento = (el) => {
    if (el.src) el.src = fn(el.src)
    if (el.boca) { el.boca.abierta = fn(el.boca.abierta); el.boca.cerrada = fn(el.boca.cerrada) }
    if (el.poses && typeof el.poses === 'object') for (const k of Object.keys(el.poses)) el.poses[k] = fn(el.poses[k])
    for (const p of Array.isArray(el.partes) ? el.partes : []) p.src = fn(p.src)
    for (const f of Array.isArray(el.filas) ? el.filas : []) if (f?.icono) f.icono = fn(f.icono)
    for (const h of Array.isArray(el.hijos) ? el.hijos : []) elemento(h)
  }
  for (const e of partitura.escenas) {
    if (e.fondo?.src) e.fondo.src = fn(e.fondo.src)
    for (const el of e.elementos) elemento(el)
  }
}

/**
 * Lleva cada recurso a public/ del proyecto: los de recursos/ de la investigación tal cual, los de otras carpetas
 * (el personaje del usuario) a recursos/_ext/ y las URL, bajadas, a recursos/_web/. Devuelve los que faltan.
 */
async function copiarRecursos(partitura, investigacion, publico) {
  const faltan = []
  const pendientes = []
  await fs.mkdir(join(publico, 'recursos'), { recursive: true })
  if (investigacion && existsSync(join(investigacion, 'recursos'))) await fs.cp(join(investigacion, 'recursos'), join(publico, 'recursos'), { recursive: true, force: true })
  recorrerRecursos(partitura, (ref) => {
    if (!ref || typeof ref !== 'string' || ref.startsWith('data:')) return ref
    if (/^https?:/.test(ref)) {
      const nombre = `recursos/_web/${hash(ref)}${(extname(new URL(ref).pathname) || '.png').slice(0, 6)}`
      pendientes.push(async () => {
        if (existsSync(join(publico, nombre))) return
        try {
          const r = await fetch(ref, { headers: { 'User-Agent': 'TRAMA-Studio/1.0 (motion graphics)' }, signal: AbortSignal.timeout(15000) })
          if (!r.ok) throw new Error(String(r.status))
          await fs.mkdir(dirname(join(publico, nombre)), { recursive: true })
          await fs.writeFile(join(publico, nombre), Buffer.from(await r.arrayBuffer()))
        } catch (e) { faltan.push(`${ref} (no se pudo bajar: ${e.message})`) }
      })
      return nombre
    }
    const origen = isAbsolute(ref) ? ref : investigacion ? join(investigacion, ref) : null
    if (!isAbsolute(ref) && existsSync(join(publico, ref))) return ref
    if (!origen || !existsSync(origen)) { faltan.push(ref); return ref }
    const nombre = isAbsolute(ref) ? `recursos/_ext/${hash(ref)}${extname(ref).toLowerCase()}` : ref
    pendientes.push(async () => { await fs.mkdir(dirname(join(publico, nombre)), { recursive: true }); await fs.copyFile(origen, join(publico, nombre)) })
    return nombre
  })
  for (const p of pendientes) await p()
  return faltan
}

/** Los componentes propios de la IA (flujo/componentes/*.tsx) al proyecto, con su índice. */
async function copiarComponentes(investigacion, src) {
  const carpeta = investigacion ? join(investigacion, 'flujo', 'componentes') : null
  const destino = join(src, 'propios')
  await fs.mkdir(destino, { recursive: true })
  const nombres = []
  if (carpeta && existsSync(carpeta)) {
    for (const f of await fs.readdir(carpeta)) {
      if (!/^[A-Za-z][A-Za-z0-9_]*\.tsx$/.test(f)) continue
      await fs.copyFile(join(carpeta, f), join(destino, f))
      nombres.push(f.replace(/\.tsx$/, ''))
    }
  }
  await fs.writeFile(join(destino, 'index.ts'), indicePropios(nombres))
  return nombres
}

/** Índice de los componentes propios. La IA a veces exporta con nombre y no por defecto:
 *  se importa el módulo entero y se toma el que exista, para que un solo archivo no rompa el build. */
export function indicePropios(nombres) {
  return [
    '// Generado por montaje.mjs: los componentes propios de este video (flujo/componentes/*.tsx de la investigación).',
    ...nombres.map((n) => `import * as m_${n} from './${n}'`),
    `const propios: Record<string, unknown> = { ${nombres.map((n) => `${n}: (m_${n} as any).default ?? (m_${n} as any).${n}`).join(', ')} }`,
    'export default propios',
    ''
  ].join('\n')
}

// ───────────────────────── Voz ─────────────────────────

/** Amplitud de la voz por cuadro (0–1, normalizada al percentil 95): mueve la boca y el «habla» del personaje. */
export async function amplitudPorCuadro(audio, total, fps = FPS) {
  const sr = 16000
  const { stdout } = await exec(ffmpegBin(), ['-v', 'error', '-i', audio, '-f', 'f32le', '-ac', '1', '-ar', String(sr), '-'], { encoding: 'buffer', maxBuffer: 512 * 1024 * 1024 })
  const m = new Float32Array(stdout.buffer, stdout.byteOffset, Math.floor(stdout.byteLength / 4))
  const n = Math.ceil(total * fps)
  const paso = sr / fps
  const rms = new Array(n).fill(0)
  for (let f = 0; f < n; f++) {
    const a = Math.floor(f * paso), b = Math.min(m.length, Math.floor((f + 1) * paso))
    let s = 0
    for (let i = a; i < b; i++) s += m[i] * m[i]
    rms[f] = b > a ? Math.sqrt(s / (b - a)) : 0
  }
  const orden = rms.filter((v) => v > 0).sort((x, y) => x - y)
  const ref = orden[Math.floor(orden.length * 0.95)] || 1
  return rms.map((v, i) => redondear(Math.min(1, ((v + (rms[i - 1] ?? v)) / 2) / ref), 2))
}

// ───────────────────────── Sonido ─────────────────────────

/** Los momentos sonoros de la partitura: [{ancla, tipo, vol?}]. El motor sonoro (sonido/perfiles.mjs) decide qué suena. */
export function eventosFlujo(part) {
  const ev = []
  part.escenas.forEach((e, i) => {
    const tr = e.transicion
    if (tr && part.escenas[i + 1]) {
      if (tr.tipo === 'corte' || tr.tipo === 'color') ev.push({ ancla: e.fin, tipo: tr.tipo })
      else if (tr.tipo === 'barrido') ev.push({ ancla: e.fin, tipo: 'barrido' })
      else if (tr.tipo !== 'fundido') ev.push({ ancla: e.fin, tipo: 'transicion-organica' })
    }
    if (e.hilo) ev.push({ ancla: e.hilo.t + 0.24, tipo: 'hilo', vol: 0.35 })
    for (const el of e.elementos) {
      if (['escala', 'punto', 'rebote'].includes(el.entra.como)) ev.push({ ancla: el.entra.t, tipo: 'llegada' })
      for (const a of el.acciones) {
        if (a.hace === 'cuenta' || (el.tipo === 'contador' && a === el.acciones[0])) for (let k = 0; k < 10; k++) ev.push({ ancla: a.t + k * (0.05 + k * 0.012), tipo: 'conteo', vol: 0.5 * (1 - k / 12) })
        if (a.hace === 'pulso' || a.hace === 'salta') ev.push({ ancla: a.t, tipo: 'pulso', vol: 0.22 })
      }
    }
  })
  return ev
}

/** Los efectos del video: [{t, archivo, vol, categoria, ancla}] con el kit del estilo o los sonidos ya resueltos. */
export function planEfectos(part, sfxDir, sonidos = sonidosKit('motion-flujo', resolve(sfxDir, '..', '..'))) {
  return colocar(eventosFlujo(part), sonidos, 'motion-flujo')
}

// ───────────────────────── Proyecto ─────────────────────────

/** Copia la composición de Remotion al proyecto, enlaza node_modules del runtime y pone las fuentes. */
async function prepararCarpeta(dir, motorDir, runtime) {
  const src = join(dir, 'src')
  await fs.mkdir(join(src, 'datos'), { recursive: true })
  await fs.cp(join(motorDir, 'flujo', 'composicion'), src, { recursive: true, force: true })
  await fs.mkdir(join(dir, 'public', 'fuentes'), { recursive: true })
  for (const f of await fs.readdir(join(motorDir, 'flujo', 'fuentes'))) if (f.endsWith('.woff2')) await fs.copyFile(join(motorDir, 'flujo', 'fuentes', f), join(dir, 'public', 'fuentes', f))
  await fs.writeFile(join(dir, 'package.json'), JSON.stringify({ name: 'trama-flujo', private: true, type: 'module' }))
  const deps = join(runtime, 'node_modules')
  const enlace = join(dir, 'node_modules')
  let rehacer = true
  try { const l = await fs.lstat(enlace); rehacer = l.isSymbolicLink() ? (await fs.readlink(enlace)) !== deps : false } catch {}
  if (rehacer) { await fs.rm(enlace, { force: true, recursive: false }).catch(() => {}); await fs.symlink(deps, enlace, tipoEnlaceCarpeta()) }
}

/**
 * Prepara un proyecto Flujo en `dir`. `partituraJson` es lo que escribió la IA; `investigacion` su carpeta (recursos/,
 * flujo/componentes/); `audio` la voz aprobada (o null para una prueba sin voz, con `words`/`total` estimados).
 */
export async function prepararFlujo({ dir, partituraJson, investigacion = null, formato = 'vertical', audio = null, words = null, total = null, transcribe = null, cortes = null, motorDir, runtime, titulo = null, prior = null, estiloUsuario = null, send = () => {}, signal } = {}) {
  await fs.mkdir(join(dir, 'voz'), { recursive: true })
  const { partitura: norm, errores, avisos } = normalizarPartitura(partituraJson, { formato })
  if (errores.length) throw Object.assign(new Error(`La partitura no está completa:\n- ${errores.slice(0, 12).join('\n- ')}`), { status: 400 })

  let vozFinal = null
  let recorte = null
  if (audio) {
    herramienta(send, 't_recorte', 'Recorte de silencios', 'ffmpeg silencedetect → voz/voz-recortada.wav', { pausaMaxima: '0,32 s' })
    const huella = await digest(audio)
    vozFinal = join(dir, 'voz', 'voz-recortada.wav')
    recorte = prior?.recorte?.huella === huella && existsSync(vozFinal) ? prior.recorte : { ...(await recortarSilencios(audio, vozFinal, { minimo: 0.5, deja: 0.32, signal })), huella }
    terminada(send, 't_recorte', `${recorte.pausas} pausas acortadas: ${recorte.original}s → ${recorte.final}s.`)
    total = await duracion(vozFinal)
    herramienta(send, 't_transcribir', 'Transcripción palabra por palabra', 'Parakeet sobre la voz recortada')
    const huellaVoz = await digest(vozFinal)
    const cache = join(dir, 'voz', 'transcripcion.json')
    try { const c = JSON.parse(await fs.readFile(cache, 'utf8')); if (c.huella === huellaVoz) words = c.words } catch {}
    if (!words) {
      if (!transcribe) throw new Error('No hay transcriptor para medir la voz.')
      const terminos = [...new Set(norm.escenas.flatMap((e) => e.elementos.flatMap((el) => [el.entra.en, ...el.acciones.map((a) => a.en)]).filter(Boolean)))].slice(0, 200)
      words = await transcribe(vozFinal, { terminos, signal })
      await atomico(cache, { huella: huellaVoz, words })
    }
    terminada(send, 't_transcribir', `${words.length} palabras con tiempo.`)
  }
  if (!words || !total) throw new Error('Faltan las palabras con tiempo de la voz.')

  herramienta(send, 't_anclar', 'Partitura ↔ voz', 'cada entrada y acción en la palabra que la nombra')
  const { partitura, avisos: avisosAncla, coverage } = anclarPartitura(norm, words, total, { cortes })
  terminada(send, 't_anclar', `${partitura.escenas.length} escenas y ${partitura.escenas.reduce((s, e) => s + e.elementos.length, 0)} elementos anclados a la voz (coincidencia ${Math.round(coverage * 100)} %).${avisosAncla.length ? `\n⚠ ${avisosAncla.slice(0, 6).join('\n⚠ ')}` : ''}`)

  herramienta(send, 't_recursos', 'Recursos visuales', 'recursos/ de la investigación, personaje y componentes → public/')
  await prepararCarpeta(dir, motorDir, runtime)
  const faltan = await copiarRecursos(partitura, investigacion, join(dir, 'public'))
  if (faltan.length) throw Object.assign(new Error(`Faltan recursos de la partitura:\n- ${faltan.slice(0, 10).join('\n- ')}`), { status: 400 })
  const propios = await copiarComponentes(investigacion, join(dir, 'src'))
  terminada(send, 't_recursos', `Recursos copiados${propios.length ? `; componentes propios: ${propios.join(', ')}` : ''}.`)

  const amplitud = vozFinal ? await amplitudPorCuadro(vozFinal, partitura.duracion) : []
  const resuelta = { ...partitura, titulo: titulo || partitura.titulo, audio: vozFinal ? 'voz' : null, amplitud }
  await atomico(join(dir, 'src', 'datos', 'partitura.json'), resuelta)
  const auditoria = auditarPartitura(resuelta, { base: join(dir, 'public') })
  const manifest = {
    schema: 1, style: 'motion-flujo', projectDir: dir, revision: (prior?.revision || 0) + 1, title: resuelta.titulo,
    format: resuelta.formato, fps: FPS, width: resuelta.ancho, height: resuelta.alto, duration: resuelta.duracion,
    audio: vozFinal ? { path: vozFinal, sourcePath: audio, duration: total, sha256: await digest(vozFinal) } : null,
    recorte, timing: vozFinal ? 'phonetic-alignment' : 'estimated', coverage, avisos: [...avisos, ...avisosAncla],
    portada: partituraJson.portada || null, researchPath: investigacion,
    auditoria: { errores: auditoria.errores, avisos: auditoria.avisos, metricas: auditoria.metricas },
    scenes: resuelta.escenas.map((e) => ({ id: e.id, title: e.elementos.find((x) => x.tipo === 'texto')?.texto || e.id, text: e.locucion, duration: redondear(e.fin - e.inicio) })),
    character: null,
    production: { status: 'ready', engine: 'flujo' }
  }
  if (prior?.render) manifest.render = prior.render
  { const estilo = estiloUsuario ?? estiloUsuarioParaManifest(null, prior); if (estilo) manifest.estiloUsuario = estilo }
  await atomico(join(dir, 'manifest.json'), manifest)
  return { manifest, partitura: resuelta, auditoria }
}

async function construirSegmentosFlujo(dir, partitura, composition) {
  const totalFrames = composition.durationInFrames
  const fps = composition.fps
  const codeHash = await firmaDirectorio(join(dir, 'src'), { excluir: ['datos/partitura.json'] })
  const publicHash = await firmaDirectorio(join(dir, 'public'))
  const { escenas = [], ...globalPartitura } = partitura
  const baseGlobal = {
    v: 1,
    codeHash,
    publicHash,
    width: composition.width,
    height: composition.height,
    fps,
    crf: 17,
    x264Preset: 'medium',
    globalPartitura
  }
  if (!escenas.length) {
    return [{ id: 'completo', start: 0, end: totalFrames - 1, clave: hashObjeto({ baseGlobal, partitura }) }]
  }
  const segmentos = []
  let cursor = 0
  for (let i = 0; i < escenas.length && cursor < totalFrames; i++) {
    const e = escenas[i]
    const esUltima = i === escenas.length - 1
    const end = esUltima
      ? totalFrames - 1
      : Math.min(totalFrames - 1, Math.max(cursor, Math.round(e.fin * fps) - 1))
    const start = cursor
    cursor = end + 1
    const prev = i > 0 ? escenas[i - 1] : null
    const next = i < escenas.length - 1 ? escenas[i + 1] : null
    // Si hay transición orgánica (no corte duro), los bordes dependen de la escena adyacente.
    const prevAfecta = prev && prev.transicion && prev.transicion.tipo !== 'corte' ? prev : null
    const nextAfecta = next && e.transicion && e.transicion.tipo !== 'corte' ? next : null
    const clave = hashObjeto({
      baseGlobal,
      start,
      end,
      escena: e,
      prevAfecta,
      nextAfecta
    })
    segmentos.push({ id: e.id || `escena-${i}`, start, end, clave })
  }
  if (cursor < totalFrames && segmentos.length) {
    const ult = segmentos[segmentos.length - 1]
    ult.end = totalFrames - 1
    ult.clave = hashObjeto({ base: ult.clave, tailEnd: ult.end })
  }
  return segmentos
}

/** The music bed: its own pulse when nobody chose a track, or the best starting point of the chosen one. */
export async function camaConPulso({ eventos, plan, musicaLegada = null, investigacion, total, trabajo, motorDir }) {
  const PESO = { 'transicion-organica': 2, corte: 2, color: 2, barrido: 2, llegada: 1, hilo: 1, pulso: 0.5, conteo: 0.5 }
  const visuales = eventos.filter((e) => e.tipo !== 'conteo' || e.vol >= 0.45).map((e) => ({ t: e.ancla, peso: PESO[e.tipo] ?? 1 }))
  const listaEv = join(trabajo, 'eventos-visuales.json')
  await fs.writeFile(listaEv, JSON.stringify(visuales))
  let pulso = null, inicioMusica = null
  try {
    const py = await pythonParaPulso()
    if (!plan && !musicaLegada && py) {
      const r = JSON.parse((await exec(py, [join(motorDir, 'flujo', 'pulso.py'), 'generar', listaEv, String(total), join(trabajo, 'pulso.wav')], { maxBuffer: 16 * 1024 * 1024 })).stdout)
      pulso = r
    } else if (plan?.musica?.usar && plan.musica.archivo && !plan.musica.inicio && py) {
      const archivo = isAbsolute(plan.musica.archivo) ? plan.musica.archivo : join(investigacion, plan.musica.archivo)
      const r = JSON.parse((await exec(py, [join(motorDir, 'flujo', 'pulso.py'), 'alinear', listaEv, archivo], { maxBuffer: 16 * 1024 * 1024 })).stdout)
      inicioMusica = r.inicio; pulso = { alineada: true, ...r }
    }
  } catch (e) { console.warn('[flujo] pulso:', e.message) }
  return { pulso, inicioMusica }
}

/** Renderiza un proyecto ya preparado. Devuelve los datos del video (ruta, portada, hoja, auditorías). */
export async function renderizarFlujo({ dir, manifest, runtime, motorDir, send = () => {}, cancelado = () => false, mudo = null }) {
  const req = createRequire(join(runtime, 'package.json'))
  const { bundle } = req('@remotion/bundler')
  const { renderMedia, renderStill, selectComposition, openBrowser } = req('@remotion/renderer')
  const browserExecutable = CHROME.find(existsSync)
  if (!browserExecutable) throw new Error('Se requiere Google Chrome instalado para renderizar.')
  const trabajo = join(dir, `render-trabajo-r${manifest.revision}`)
  await fs.rm(trabajo, { recursive: true, force: true })
  await fs.mkdir(trabajo, { recursive: true })
  const partitura = JSON.parse(await fs.readFile(join(dir, 'src', 'datos', 'partitura.json'), 'utf8'))
  const chromiumOptions = { gl: perfilActual().remotion.gl }

  herramienta(send, 't_bundle', 'Remotion', 'bundle src/index.tsx (motor Flujo)')
  send({ type: 'progress', stage: 'bundle', progress: 0 })
  const serveUrl = await bundle({ entryPoint: join(dir, 'src', 'index.tsx'), rootDir: dir, publicDir: join(dir, 'public'), outDir: join(trabajo, 'bundle'), onProgress: (v) => send({ type: 'progress', stage: 'bundle', progress: v / 100 }) })
  terminada(send, 't_bundle', 'Composición compilada.')
  if (cancelado()) throw new Error('Render cancelado.')

  const navegador = await openBrowser('chrome', { browserExecutable, chromiumOptions, logLevel: 'error' })
  try {
    const composition = await selectComposition({ serveUrl, id: 'FlujoVideo', browserExecutable, chromiumOptions, puppeteerInstance: navegador })
    herramienta(send, 't_layout', 'Auditoría de layout', 'comprobar-layout.mjs: texto en contenedores, bordes y solapes en cada escena')
    let layout = { errores: [], avisos: [], metricas: null, detalles: [] }
    try {
      layout = await comprobarLayout({ serveUrl, composition, partitura, browserExecutable })
    } catch (e) {
      layout.avisos.push(`No se pudo comprobar el layout DOM: ${e.message}`)
    }
    terminada(send, 't_layout', [
      layout.metricas ? `${layout.metricas.escenasRevisadas} escenas revisadas · ${layout.metricas.problemasTotales} problema(s) de texto/contenedor.` : '',
      ...layout.errores.map((e) => `✘ ${e}`),
      ...layout.avisos.map((a) => `⚠ ${a}`)
    ].filter(Boolean).join('\n'))
    const concurrency = perfilActual().remotion.concurrencia
    const segmentos = await construirSegmentosFlujo(dir, partitura, composition)
    const cacheDir = join(dir, 'render-cache-flujo')
    herramienta(send, 't_render', 'Remotion', `${composition.durationInFrames} cuadros (${segmentos.length} escenas) a ${composition.fps} FPS · ${composition.width}×${composition.height} · ${concurrency} hilos`)
    const soloVideo = join(trabajo, 'video-solo.mp4')
    const rotos = { reparados: [], sinArreglo: [] }
    let ultimo = 0
    const resInc = await renderIncremental({
      cacheDir,
      segmentos,
      totalFrames: composition.durationInFrames,
      salida: soloVideo,
      cancelado,
      onProgress: (progress) => {
        if (Date.now() - ultimo > 250 || progress >= 1) {
          ultimo = Date.now()
          send({ type: 'progress', stage: 'render', progress })
        }
      },
      renderSegmento: async (seg, tmpPath, onSegProgress) => {
        await renderMedia({
          serveUrl, composition, browserExecutable, chromiumOptions, puppeteerInstance: navegador,
          codec: 'h264', crf: 17, pixelFormat: 'yuv420p', colorSpace: 'bt709', x264Preset: 'medium',
          muted: true, outputLocation: tmpPath, concurrency, timeoutInMilliseconds: 120000, logLevel: 'error',
          frameRange: [seg.start, seg.end],
          onProgress: ({ progress }) => { onSegProgress(progress); if (cancelado()) throw new Error('Render cancelado.') }
        })
      },
      verificarSegmento: async (seg, segPath) => {
        const r = await repararCuadrosRotos({
          video: segPath,
          trabajo: join(trabajo, `rotos-${seg.id}`),
          renderCuadro: (localF, output) => renderStill({
            serveUrl, composition, browserExecutable, chromiumOptions, puppeteerInstance: navegador,
            output, frame: seg.start + localF, imageFormat: 'png', overwrite: true
          })
        })
        rotos.reparados.push(...r.reparados.map((f) => seg.start + f))
        rotos.sinArreglo.push(...r.sinArreglo.map((f) => seg.start + f))
      }
    })
    terminada(
      send,
      't_render',
      resInc.reutilizados > 0
        ? `Render incremental: ${resInc.reutilizados}/${resInc.totalSegmentos} escenas reutilizadas del caché (${resInc.framesRenderizados} cuadros nuevos de ${resInc.framesTotales}).`
        : `${composition.durationInFrames} cuadros renderizados en ${resInc.totalSegmentos} escenas.`
    )

    // Cuadros rotos: ya se verificaron y repararon solo en las escenas nuevas antes de guardarlas en caché.
    herramienta(send, 't_rotos', 'Cuadros rotos', 'verificación en escenas recién renderizadas')
    terminada(send, 't_rotos', [
      rotos.reparados.length ? `${rotos.reparados.length} cuadro(s) roto(s) rehecho(s): ${rotos.reparados.map((f) => `${(f / composition.fps).toFixed(2)} s`).join(', ')}.` : 'Ningún cuadro roto.',
      ...(rotos.sinArreglo.length ? [`⚠ No se pudieron rehacer: ${rotos.sinArreglo.map((f) => `${(f / composition.fps).toFixed(2)} s`).join(', ')}.`] : [])
    ].join('\n'))
    if (cancelado()) throw new Error('Render cancelado.')
    // Fused videos only need the silent picture: subtitles, sound and cover belong to the whole video.
    if (mudo) {
      if (composition.durationInFrames < mudo.cuadros) throw new Error(`Flujo hizo ${composition.durationInFrames} cuadros y se necesitan ${mudo.cuadros}.`)
      const video = join(dir, 'mudo.mp4')
      await fs.rename(soloVideo, video)
      await fs.rm(trabajo, { recursive: true, force: true }).catch(() => {})
      return { video, cuadros: composition.durationInFrames, layout, rotos, cache: resInc.reutilizados === resInc.totalSegmentos }
    }

    // Portada: el cuadro donde la primera escena ya terminó de entrar (o el que pida la partitura).
    const vertical = manifest.format === 'vertical'
    const e0 = partitura.escenas[0]
    const tPortada = Number.isFinite(Number(manifest.portada?.t)) ? Number(manifest.portada.t)
      // Con todo ya entrado y antes de que empiece su transición de salida (nunca un cuadro a medio transformar).
      : Math.min(e0.fin - (e0.transicion ? e0.transicion.dura / 2 : 0) - 0.12, Math.max(...e0.elementos.map((el) => el.entra.t + 0.8), e0.inicio + 0.8))
    const fotoPortada = join(trabajo, 'portada-cuadro.png')
    await renderStill({ serveUrl, composition, browserExecutable, chromiumOptions, puppeteerInstance: navegador, output: fotoPortada, frame: Math.min(composition.durationInFrames - 1, Math.round(tPortada * composition.fps)), imageFormat: 'png' })

    // Sonido: el motor sonoro del estilo pone cada efecto en su cuadro, baja la música bajo la voz y lo comprueba.
    herramienta(send, 't_sonido', 'Diseño sonoro', 'efectos en su cuadro · música bajo la voz · comprobación de la mezcla')
    const total = composition.durationInFrames / composition.fps
    const musicaLegada = ['mp3', 'wav', 'm4a', 'aac', 'ogg'].map((x) => manifest.researchPath && join(manifest.researchPath, 'fuentes', `musica.${x}`)).find((p) => p && existsSync(p))
    const crudo = join(trabajo, 'video-crudo.mov')
    const voz = manifest.audio?.path && existsSync(manifest.audio.path) ? manifest.audio.path : null
    // Pulso (MEDIDAS.md: en las referencias los golpes visuales caen sobre los de la música): sin música elegida, una
    // cama propia con el tempo y la fase que ponen los eventos de la imagen sobre la rejilla; con música elegida y sin
    // punto de inicio, el inicio de la pista que mejor alinea sus golpes con la imagen.
    const plan = manifest.researchPath ? await leerPlan(manifest.researchPath).catch(() => null) : null
    const { pulso, inicioMusica } = await camaConPulso({ eventos: eventosFlujo(partitura), plan, musicaLegada, investigacion: manifest.researchPath, total, trabajo, motorDir })
    const sonido = await mezclarSonido({ estilo: 'motion-flujo', proyecto: manifest.researchPath, skillsDir: resolve(motorDir, '..', 'skills'), soloVideo, voz, eventos: eventosFlujo(partitura), total, trabajo, salida: crudo, musicaLegada: musicaLegada || pulso?.archivo || null, inicioMusica, fps: composition.fps })
    const videoPath = join(trabajo, 'video.mp4')
    // -2 dBTP en el limitador: el AAC sube el pico unas décimas y la auditoría pide ≤ -1,5.
    const sonoridad = await masterVideo(crudo, videoPath, { lufs: -16, peak: -2 })
    terminada(send, 't_sonido', `${sonido.errores.length ? `⚠ ${sonido.errores.join(' · ')}\n` : ''}${resumirInforme(sonido)}; masterizado a ${sonoridad.lufs} LUFS (pico ${sonoridad.truePeak} dBTP).${sonido.avisos.length ? `\nAvisos: ${sonido.avisos.join(' · ')}` : ''}`)

    herramienta(send, 't_portada', 'Portada', vertical ? 'primer fotograma 1080×1920' : 'miniatura 1280×720 para YouTube')
    const portada = join(trabajo, 'portada.png')
    // La miniatura llamativa: el cuadro y el título de portada de la partitura (o el del video), en el acento del tema.
    const tituloPortada = tituloCorto(manifest.portada?.titulo || manifest.title)
    let conTitulo = true
    try {
      await pintarMiniatura({ salida: portada, vertical, titulo: tituloPortada, destacado: manifest.portada?.destacado, acento: partitura.paleta?.acento,
        imagen: `data:image/png;base64,${(await fs.readFile(fotoPortada)).toString('base64')}` })
    } catch (e) {
      conTitulo = false
      console.warn('[flujo] Miniatura con título no salió, uso el cuadro:', e.message)
      if (vertical) await fs.copyFile(fotoPortada, portada)
      else await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-i', fotoPortada, '-vf', 'scale=1280:720:flags=lanczos', portada])
    }
    if (vertical) await exec(process.execPath, [join(motorDir, 'portada.mjs'), videoPath, portada], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
    const dicho = conTitulo ? `«${tituloPortada}»` : 'sin título'
    terminada(send, 't_portada', vertical ? `Portada ${dicho} puesta como primer fotograma.` : `Miniatura ${dicho} lista (no va dentro del video).`)

    herramienta(send, 't_auditoria', 'Auditoría', 'hoja de 16 cuadros · comprobar.mjs · movimiento cuadro a cuadro')
    const hoja = join(trabajo, 'hoja.png')
    await exec(process.execPath, [join(motorDir, 'hoja.mjs'), videoPath, hoja, '--n', '16'], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }).catch(() => {})
    let tecnica = ''
    try {
      const frames = composition.durationInFrames + (vertical ? 1 : 0)
      const r = await exec(process.execPath, [resolve(motorDir, '..', 'skills', 'video-base', 'scripts', 'comprobar.mjs'), videoPath, '--duracion', String(frames / composition.fps), '--fps', String(composition.fps), '--tamano', `${composition.width}x${composition.height}`, '--lufs', manifest.audio ? '-16' : String(sonoridad.lufs), '--pico', '-1.5', '--negro-ok'], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
      tecnica = r.stdout.trim()
    } catch (e) { throw new Error(`El video no pasó la auditoría técnica:\n${e.stdout || e.message}`) }
    const movimiento = analizar(medir(leerCuadros(soloVideo)), partitura)
    terminada(send, 't_auditoria', [tecnica || 'Auditoría técnica aprobada.', `Movimiento: medio ${movimiento.metricas.movimientoMedio}, quieto ${movimiento.metricas.quietoPorCiento} %, tramo quieto máx ${movimiento.metricas.tramoQuietoMax} s, cortes no declarados ${movimiento.metricas.cortesNoDeclarados}.`, ...movimiento.errores.map((e) => `✘ ${e}`), ...movimiento.avisos.map((a) => `⚠ ${a}`)].join('\n'))

    const salida = join(dir, `render-r${manifest.revision}-${Date.now()}`)
    await fs.mkdir(salida)
    const finalVideo = join(salida, 'video.mp4')
    await fs.rename(videoPath, finalVideo)
    await fs.rename(portada, join(salida, 'portada.png'))
    if (existsSync(hoja)) await fs.rename(hoja, join(salida, 'hoja.png'))
    // Los créditos de los recursos (fotos CC BY/BY-SA, íconos, logos) para la descripción del video.
    const creditosJson = manifest.researchPath && join(manifest.researchPath, 'recursos', 'creditos.json')
    if (creditosJson && existsSync(creditosJson)) {
      try {
        const lista = JSON.parse(await fs.readFile(creditosJson, 'utf8'))
        const usados = JSON.stringify(partitura)
        const lineas = lista.filter((c) => usados.includes(c.archivo)).map((c) => `- ${c.titulo || c.archivo.split('/').pop()}${c.autor ? `, de ${c.autor}` : ''} · ${c.licencia} · ${c.fuente}`)
        if (lineas.length) await fs.writeFile(join(salida, 'creditos.txt'), `Recursos usados en el video:\n${lineas.join('\n')}\n`)
      } catch {}
    }
    // Revisión visual por escena: la hoja con etiquetas para mirar y las medidas de lo que se ve igual o vacío.
    herramienta(send, 't_revision', 'Revisión visual', 'tres cuadros por escena · escenas que se ven iguales · pantallas vacías')
    let revision = { errores: [], avisos: [], metricas: null, hoja: null }
    try { revision = revisar({ video: finalVideo, partitura, salida }) } catch (e) { revision.avisos.push(`No se pudo hacer la revisión visual: ${e.message}`) }
    terminada(send, 't_revision', [revision.metricas ? `Diferencia entre escenas seguidas: media ${revision.metricas.distanciaMedia}, mínima ${revision.metricas.distanciaMinima}; vacías ${revision.metricas.vacias}.` : '', ...revision.errores.map((e) => `✘ ${e}`), ...revision.avisos.map((a) => `⚠ ${a}`)].filter(Boolean).join('\n'))
    // Estilo medido contra las referencias (MEDIDAS.md): movimiento, ritmo de escena, color, composición, tipografía, pulso.
    // Solo informativo: compara con los cuatro anuncios oscuros del estilo original. No es una meta (empujaba a hacer
    // todo pequeño, vacío y oscuro); no entra en los avisos ni se marca con ✘/⚠.
    herramienta(send, 't_estilo', 'Estilo (informativo)', 'comprobar-estilo.py: comparación con los anuncios de referencia del estilo original')
    let estilo = { errores: [], avisos: [] }
    try {
      const py = await pythonParaPulso(['cv2'])
      if (!py) estilo.avisos.push('No se pudo medir el estilo: falta un Python con OpenCV (pip install opencv-python).')
      if (py) {
        const r = await exec(py, [join(motorDir, 'flujo', 'comprobar-estilo.py'), finalVideo, join(salida, 'estilo')], { maxBuffer: 16 * 1024 * 1024 }).catch((e) => ({ stdout: e.stdout || '' }))
        const lineas = String(r.stdout).split('\n')
        estilo = { errores: lineas.filter((l) => l.startsWith('✘')).map((l) => l.slice(2)), avisos: lineas.filter((l) => l.startsWith('⚠')).map((l) => l.slice(2)) }
      }
    } catch (e) { estilo.avisos.push(`No se pudo medir el estilo: ${e.message}`) }
    terminada(send, 't_estilo', ['Solo como referencia, no como meta: el video no tiene que parecerse a los anuncios originales.', ...[...estilo.errores, ...estilo.avisos].map((x) => `· ${x.replace(/^Estilo · /, '')}`)].join('\n'))
    await fs.writeFile(join(salida, 'auditoria.json'), JSON.stringify({ partitura: manifest.auditoria, layout: { errores: layout.errores, avisos: layout.avisos, metricas: layout.metricas, detalles: layout.detalles }, movimiento: { errores: movimiento.errores, avisos: movimiento.avisos, metricas: movimiento.metricas }, revision: { errores: revision.errores, avisos: revision.avisos, metricas: revision.metricas }, estilo, pulso }, null, 2))
    await fs.rm(trabajo, { recursive: true, force: true }).catch(() => {})
    return {
      videoPath: finalVideo, videoUrl: `/api/workspace/file?path=${encodeURIComponent(finalVideo)}`,
      portadaPath: join(salida, 'portada.png'), hojaPath: join(salida, 'hoja.png'), hojaUrl: `/api/workspace/file?path=${encodeURIComponent(join(salida, 'hoja.png'))}`,
      duration: await duracion(finalVideo), engine: 'flujo', fps: composition.fps, width: composition.width, height: composition.height,
      sizeBytes: statSync(finalVideo).size, revision: manifest.revision, exportedAt: new Date().toISOString(), loudness: sonoridad,
      movimiento: movimiento.metricas, revisionVisual: revision.metricas, layout: layout.metricas, revisionPath: revision.hoja,
      avisos: [...layout.errores, ...movimiento.errores, ...revision.errores, ...layout.avisos, ...movimiento.avisos, ...revision.avisos], pulso, audioPath: manifest.audio?.path ?? null, previewOnly: false
    }
  } finally {
    await navegador.close({ silent: true }).catch(() => {})
  }
}

// ───────────────────────── El módulo para el servidor ─────────────────────────

/** Lee la partitura de la investigación: guiones/flujo.json (o la que mande el pedido). */
async function leerPartitura(body) {
  if (body.partitura && typeof body.partitura === 'object') return body.partitura
  for (const base of [body.researchPath, body.workspace].filter(Boolean)) {
    const p = join(base, 'guiones', 'flujo.json')
    if (existsSync(p)) return JSON.parse(await fs.readFile(p, 'utf8'))
  }
  throw Object.assign(new Error('No encuentro la partitura (guiones/flujo.json). Pídele al director que la escriba y la compruebe.'), { status: 400 })
}

export function crearFlujo({ dirFor, transcribe, motorDir, runtime }) {
  const ocupados = new Set()
  async function prepare(body = {}, { onEvent = () => {}, signal } = {}) {
    const dir = dirFor(body.projectId, body.workspace || body.customWorkspacePath)
    if (typeof body.audioPath !== 'string' || !isAbsolute(body.audioPath) || !existsSync(body.audioPath)) throw Object.assign(new Error('Se requiere la ruta absoluta de la locución aprobada.'), { status: 400 })
    if (ocupados.has(dir)) throw Object.assign(new Error('El proyecto tiene una operación en curso.'), { status: 409 })
    ocupados.add(dir)
    try {
      let prior = null
      try { prior = JSON.parse(await fs.readFile(join(dir, 'manifest.json'), 'utf8')) } catch {}
      const { manifest, auditoria } = await prepararFlujo({
        dir, partituraJson: await leerPartitura(body), investigacion: body.researchPath || null, formato: body.format, audio: body.audioPath,
        transcribe, motorDir, runtime: runtime(), titulo: body.title, prior, estiloUsuario: estiloUsuarioParaManifest(body, prior), send: onEvent, signal
      })
      if (auditoria.errores.length) onEvent({ type: 'tool_progress', toolId: 't_anclar', message: `Con la voz real la partitura tiene ${auditoria.errores.length} problema(s): ${auditoria.errores.slice(0, 3).join(' · ')}` })
      return { success: true, manifest, projectDir: dir }
    } finally { ocupados.delete(dir) }
  }
  async function render(req, res, { manifest, dir, onCancel } = {}) {
    if (ocupados.has(dir)) throw Object.assign(new Error('El video ya se está renderizando.'), { status: 409 })
    ocupados.add(dir)
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
      res.setHeader('Cache-Control', 'no-cache, no-transform')
      res.flushHeaders?.()
    }
    const send = (d) => { if (!res.destroyed) res.write(`data: ${JSON.stringify(d)}\n\n`) }
    let cortado = false
    if (typeof onCancel === 'function') onCancel(() => { cortado = true })
    res.on('close', () => { if (!res.writableEnded) cortado = true })
    try {
      if (manifest.audio && (!existsSync(manifest.audio.path) || await digest(manifest.audio.path) !== manifest.audio.sha256)) throw new Error('La voz cambió después de preparar el video. Vuelve a producirlo.')
      const data = await renderizarFlujo({ dir, manifest, runtime: runtime(), motorDir, send, cancelado: () => cortado })
      manifest.render = data
      await atomico(join(dir, 'manifest.json'), manifest)
      send({ type: 'done', ...data })
    } catch (e) {
      send({ type: 'error', message: e.message, cancelled: cortado })
    } finally {
      ocupados.delete(dir)
      res.end()
    }
  }
  return { prepare, render }
}

