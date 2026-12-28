// The production of a video with several styles, seen from the server: same prepare/render contract as every other
// engine. Prepare fixes the timeline with the approved voice and gets each style to write its takes; render makes them.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, statSync } from 'node:fs'
import fs from 'node:fs/promises'
import { isAbsolute, join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { ffmpegBin, ffprobeBin } from '../medicion.mjs'
import { pintarMiniatura, tituloCorto } from '../miniatura.mjs'
import { crearRegistro, unirRegistros } from '../estilos/registro.mjs'
import { ADAPTADORES, adaptadorDe } from './adaptadores/index.mjs'
import { autorarEstilo, crearEncargo } from './autoria.mjs'
import { resolverComun } from './conflictos.mjs'
import { agruparTramos, crearLinea, lineaDeEstilo } from './linea.mjs'
import { avisarComo, carpetaDeEstilo, producirFusion } from './orquestador.mjs'
import { idEscena, repartoDeGuion } from './tomas.mjs'

const exec = promisify(execFile)
const fallo = (mensaje, status = 400) => Object.assign(new Error(mensaje), { status })
const leer = async (ruta) => { try { return JSON.parse(await fs.readFile(ruta, 'utf8')) } catch { return null } }
const guardar = async (ruta, valor) => { const tmp = `${ruta}.${process.pid}.tmp`; await fs.writeFile(tmp, JSON.stringify(valor, null, 2)); await fs.rename(tmp, ruta) }
const digest = async (ruta) => createHash('sha256').update(await fs.readFile(ruta)).digest('hex')
async function duracion(ruta) {
  const { stdout } = await exec(ffprobeBin(), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', ruta])
  const d = Number(stdout.trim())
  if (!(d > 0)) throw fallo('No se pudo medir la voz aprobada.')
  return d
}

export const esFusion = (body) => Array.isArray(body?.estilos) && body.estilos.length > 1

/** Which styles a change asked in the chat touches: the ones of the scenes or styles it names, or all of them. */
export function estilosDelCambio(nota, { estilos, reparto, escenas }) {
  const t = String(nota).toLowerCase()
  const ids = new Set([...t.matchAll(/\b(?:escenas?|tomas?)\s+((?:\d+\s*(?:,|y)?\s*)+)/g)].flatMap((m) => m[1].match(/\d+/g)).map((n) => `e${Number(n)}`))
  if (/\bgancho\b/.test(t)) ids.add(idEscena(escenas[0], 0))
  const porEscena = reparto.filter((r) => ids.has(r.escenaId)).map((r) => r.estiloId)
  if (porEscena.length) return new Set(porEscena)
  const nombrados = estilos.filter((e) => t.includes(String(e.nombre).toLowerCase())).map((e) => e.ref)
  return new Set(nombrados.length ? nombrados : reparto.map((r) => r.estiloId))
}

/**
 * @param {object} deps
 * @param {(body: object) => Promise<{estilos: Array, faltan: string[]}>} deps.resolver active styles from the catalogue,
 *   each with its frozen folder in `fijado`
 * @param {(o: object) => Promise<void>} deps.escribir runs the AI author of one style
 */
export function crearFusion({ dirFor, motorDir, runtime, transcribe, resolver, escribir, promptBase = async () => ({}), materialDe = async () => [], adaptadores = ADAPTADORES }) {
  const ocupados = new Set()
  const enExclusiva = async (dir, fn) => {
    if (ocupados.has(dir)) throw fallo('El proyecto tiene una operación en curso.', 409)
    ocupados.add(dir)
    try { return await fn() } finally { ocupados.delete(dir) }
  }

  async function palabrasDe({ dir, audio, sha256, escenas, signal }) {
    const cache = join(dir, 'transcripcion.json'), previa = await leer(cache)
    if (previa?.sha256 === sha256 && previa.words?.length) return previa.words
    const terminos = [...new Set(escenas.flatMap((e) => String(e.locucion || '').split(/\s+/)).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter((w) => w.length > 3))].slice(0, 200)
    const words = await transcribe(audio, { terminos, signal })
    if (!words?.length) throw fallo('No se pudo leer la voz palabra por palabra.', 422)
    await guardar(cache, { sha256, words })
    return words
  }

  const contexto = (dir, estilos, usados) => new Map(estilos.map((e) => {
    const propio = carpetaDeEstilo(dir, e.ref)
    return [e.ref, { id: e.ref, nombre: e.nombre, version: e.version, motor: e.motor, carpeta: join(propio, 'autor'), propio, adaptador: usados.has(e.ref) ? adaptadorDe({ id: e.ref, motor: e.motor }, adaptadores) : null }]
  }))

  async function prepare(body, { onEvent = () => {}, signal } = {}) {
    const dir = dirFor(body.projectId, body.workspace || body.customWorkspacePath)
    return enExclusiva(dir, async () => {
      const audio = body.audioPath
      if (typeof audio !== 'string' || !isAbsolute(audio) || !existsSync(audio)) throw fallo('Se requiere la ruta absoluta de la locución aprobada.')
      const escenas = Array.isArray(body.guionEscenas) ? body.guionEscenas : []
      if (!escenas.length) throw fallo('El guion aprobado no contiene escenas.')
      const { estilos, faltan } = await resolver({ ...body, dir })
      if (faltan.length) throw fallo(`Ya no existe el estilo «${faltan[0]}». Quítalo o elige otro.`, 409)
      const formato = body.format === 'horizontal' ? 'horizontal' : 'vertical'
      await fs.mkdir(dir, { recursive: true })
      const prior = await leer(join(dir, 'manifest.json'))

      const { tomas, reparto, avisos } = repartoDeGuion({ escenas, estilos, previo: body.repartoEstilos || [], formato })
      const usados = new Set(reparto.map((r) => r.estiloId))
      const contextos = contexto(dir, estilos, usados)
      for (const id of usados) if (!contextos.get(id).adaptador) throw fallo(`«${contextos.get(id).nombre}» todavía no se puede combinar con otros estilos.`)

      onEvent({ type: 'tool_start', tool: { id: 't_linea', name: 'Línea de tiempo', target: 'La voz aprobada fija cada toma', status: 'running' } })
      const sha256 = await digest(audio), voz = await duracion(audio)
      const words = await palabrasDe({ dir, audio, sha256, escenas, signal })
      const linea = crearLinea({ tomas: tomas.map((t) => ({ id: t.id, texto: t.texto })), words, total: voz })
      const tramos = agruparTramos(linea, reparto)
      onEvent({ type: 'tool_complete', toolId: 't_linea', output: tramos.map((t) => `${(t.inicio / linea.fps).toFixed(1)}–${(t.fin / linea.fps).toFixed(1)} s · ${contextos.get(t.estiloId).nombre} (${t.tomas.join(', ')})`).join('\n') })
      for (const a of avisos) onEvent({ type: 'tool_progress', toolId: 't_linea', message: a.mensaje })

      const titulo = String(body.title || 'Video').slice(0, 200)
      const nombres = Object.fromEntries(estilos.map((e) => [e.ref, e.nombre]))
      const notas = body.regenerate && Array.isArray(body.steeredNotes) ? body.steeredNotes.filter(Boolean) : []
      // One style that cannot finish means no video: the others stop instead of working for nothing.
      const parar = new AbortController(), comunSignal = AbortSignal.any([signal, parar.signal].filter(Boolean))
      let causa = null
      const base = { motorDir, runtime: runtime(), formato, titulo, signal: comunSignal }
      const hechos = await Promise.allSettled([...usados].map((id) => (async () => {
        const c = contextos.get(id), estilo = estilos.find((e) => e.ref === id)
        const local = lineaDeEstilo(linea, tramos, id)
        const encargo = crearEncargo({ estilo: c, local, tomas, reparto, formato, titulo, nombres, grabaciones: await materialDe({ estilo, body }) })
        const aviso = avisarComo(onEvent, c), registro = crearRegistro({ servidores: (estilo.mcps || []).map((m) => m.nombre || m.name || m.id) })
        await fs.mkdir(c.carpeta, { recursive: true })
        const suyas = notas.filter((n) => estilosDelCambio(n, { estilos, reparto, escenas }).has(id))
        const r = await autorarEstilo({
          estilo, adaptador: c.adaptador, encargo, local, carpeta: c.carpeta, motorDir, notas: suyas, investigacion: body.researchPath || null, signal: comunSignal,
          promptBase: await promptBase({ estilo, body }),
          escribir: ({ prompt, carpeta }) => escribir({ estilo, prompt, carpeta, body, signal: comunSignal, onEvent: (ev) => { registro.ver(ev); aviso(ev) } }),
          probar: () => c.adaptador.preparar({ dir: c.propio, carpeta: c.carpeta, local, send: aviso, ...base })
        })
        const archivo = join(c.propio, 'herramientas.json')
        const uso = unirRegistros(await leer(archivo), registro.resumen())
        await guardar(archivo, uso)
        if (r.avisos.length) onEvent({ type: 'tool_progress', toolId: 't_linea', message: `${c.nombre}: ${r.avisos.slice(0, 3).join(' · ')}` })
        return { id, uso, avisos: r.avisos }
      })().catch((e) => { causa ??= e; parar.abort(); throw e })))
      if (causa) throw causa

      const comun = resolverComun({ estilos: estilos.map((e) => ({ id: e.ref, comun: e.comun })), proyecto: body.subtitulos ? { subtitulos: { activo: true, ...(typeof body.subtitulos === 'object' ? body.subtitulos : {}) } } : {} })
      const manifest = {
        schema: 1, style: 'fusion', projectId: body.projectId, projectDir: dir, revision: (prior?.revision || 0) + 1, title: titulo, format: formato,
        fps: linea.fps, width: formato === 'horizontal' ? 1920 : 1080, height: formato === 'horizontal' ? 1080 : 1920, duration: linea.cuadros / linea.fps,
        audio: { path: audio, sourcePath: audio, duration: voz, sha256 }, words: linea.words.length, voz, timing: 'phonetic-alignment', researchPath: body.researchPath || null,
        scenes: linea.tomas.map((t) => {
          const g = tomas.find((x) => x.id === t.id), r = reparto.find((x) => x.tomaId === t.id)
          return { id: t.id, title: `${g.nombre} · ${nombres[r.estiloId]}`, text: t.texto, visual: g.visual, duration: (t.fin - t.inicio) / linea.fps }
        }),
        character: null, estilos: [...contextos.values()].map((c) => ({ id: c.id, nombre: c.nombre, version: c.version, motor: c.motor, carpeta: c.carpeta, uso: hechos.find((h) => h.value?.id === c.id)?.value.uso || null })),
        reparto, comun, linea, portada: escenas[0]?.portada || null, avisos: [...avisos.map((a) => a.mensaje), ...hechos.flatMap((h) => h.value.avisos)],
        production: { status: 'ready', engine: 'fusion' }, ...(prior?.style === 'fusion' && prior.render ? { render: prior.render } : {})
      }
      await guardar(join(dir, 'manifest.json'), manifest)
      return { success: true, manifest, projectDir: dir }
    })
  }

  async function exportar({ dir, manifest, send, cancelado, signal }) {
    const estilos = manifest.estilos.map((e) => ({ ...e, skills: e.uso?.skills || [], mcpsUsados: e.uso?.mcps || [] }))
    const r = await producirFusion({ dir, linea: manifest.linea, estilos, reparto: manifest.reparto, comun: manifest.comun, formato: manifest.format, audio: manifest.audio.path, titulo: manifest.title, motorDir, runtime: runtime(), adaptadores, send, cancelado, signal })
    const vertical = manifest.format !== 'horizontal', nodo = { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, signal }
    const salida = join(dir, `render-r${manifest.revision}-${Date.now()}`)
    await fs.mkdir(salida)
    const portada = join(salida, 'portada.png'), cuadro = join(salida, 'cuadro.png'), video = join(salida, 'video.mp4')
    send({ type: 'tool_start', tool: { id: 't_portada', name: 'Portada y comprobaciones', target: 'miniatura · duración, tamaño y sonido', status: 'running' } })
    // Cover from the end of the first scene: everything has entered and nothing has started to leave.
    const primera = manifest.linea.tomas[0]
    await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-ss', String(Math.max(0, (primera.fin / manifest.fps) * 0.7)), '-i', r.imagen, '-frames:v', '1', cuadro], { signal })
    const tituloPortada = tituloCorto(manifest.portada?.titulo || manifest.title)
    try {
      await pintarMiniatura({ salida: portada, vertical, titulo: tituloPortada, destacado: manifest.portada?.destacado, imagen: `data:image/png;base64,${(await fs.readFile(cuadro)).toString('base64')}` })
    } catch (e) {
      console.warn('[fusion] Miniatura con título no salió, uso el cuadro:', e.message)
      await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-i', cuadro, '-vf', vertical ? 'null' : 'scale=1280:720:flags=lanczos', portada])
    }
    await fs.rm(cuadro, { force: true })
    if (vertical) await exec(process.execPath, [join(motorDir, 'portada.mjs'), r.video, portada], nodo)
    const lufs = adaptadorDe(estilos[0], adaptadores)?.id === 'cartoon-3d' ? '-15' : '-16'
    let tecnica = ''
    try {
      const cuadros = manifest.linea.cuadros + (vertical ? 1 : 0)
      tecnica = (await exec(process.execPath, [resolve(motorDir, '..', 'skills', 'video-base', 'scripts', 'comprobar.mjs'), r.video, '--duracion', String(cuadros / manifest.fps), '--fps', String(manifest.fps), '--tamano', `${manifest.width}x${manifest.height}`, '--lufs', lufs, '--pico', '-1'], nodo)).stdout.trim()
    } catch (e) { throw new Error(`El video no pasó la auditoría técnica:\n${e.stdout || e.message}`) }
    await fs.rename(r.video, video)
    const hoja = join(salida, 'hoja.png')
    await exec(process.execPath, [join(motorDir, 'hoja.mjs'), video, hoja, '--n', '16'], nodo).catch(() => {})
    await fs.copyFile(join(dir, 'procedencia.json'), join(salida, 'procedencia.json'))
    send({ type: 'tool_complete', toolId: 't_portada', output: tecnica || 'Duración, tamaño y sonido correctos.' })
    const url = (p) => `/api/workspace/file?path=${encodeURIComponent(p)}`
    const fallidas = r.registro.flatMap((t) => t.comprobaciones.filter((c) => !c.pasa).flatMap((c) => c.detalle.map((d) => `${manifest.estilos.find((e) => e.id === t.estilo.id)?.nombre}: ${d}`)))
    return {
      videoPath: video, videoUrl: url(video), portadaPath: portada, ...(existsSync(hoja) ? { hojaPath: hoja, hojaUrl: url(hoja) } : {}), duration: await duracion(video), engine: 'fusion',
      fps: manifest.fps, width: manifest.width, height: manifest.height, sizeBytes: statSync(video).size, revision: manifest.revision, exportedAt: new Date().toISOString(),
      loudness: { lufs: r.sonido.lufs, truePeak: r.sonido.truePeak }, avisos: [...new Set([...fallidas, ...(r.sonido.avisos || [])])], procedencia: r.registro, audioPath: manifest.audio.path, previewOnly: false
    }
  }

  async function render(req, res, { manifest, dir, onCancel } = {}) {
    if (ocupados.has(dir)) throw fallo('El video ya se está renderizando.', 409)
    ocupados.add(dir)
    if (!res.headersSent) { res.setHeader('Content-Type', 'text/event-stream; charset=utf-8'); res.setHeader('Cache-Control', 'no-cache, no-transform'); res.flushHeaders?.() }
    const send = (d) => { if (!res.destroyed) res.write(`data: ${JSON.stringify(d)}\n\n`) }
    const control = new AbortController()
    if (typeof onCancel === 'function') onCancel(() => control.abort())
    res.on('close', () => { if (!res.writableEnded) control.abort() })
    try {
      if (!existsSync(manifest.audio.path) || await digest(manifest.audio.path) !== manifest.audio.sha256) throw new Error('La voz cambió después de preparar el video. Vuelve a producirlo.')
      const data = await exportar({ dir, manifest, send, cancelado: () => control.signal.aborted, signal: control.signal })
      manifest.render = data
      await guardar(join(dir, 'manifest.json'), manifest)
      send({ type: 'done', ...data })
    } catch (e) {
      send({ type: 'error', message: control.signal.aborted ? 'Render cancelado.' : e.message, cancelled: control.signal.aborted })
    } finally {
      ocupados.delete(dir)
      res.end()
    }
  }
  return { prepare, render }
}
