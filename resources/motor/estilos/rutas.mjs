import { randomUUID } from 'node:crypto'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { listarCatalogo } from './catalogo.mjs'
import { elegirEstilos } from './eleccion.mjs'
import { confirmarEstilo, proponerEstilo, verificarEstilo } from './guardar.mjs'
import { pendientesMcp } from './mcps.mjs'
import { crearTaller, MAX_MUESTRAS, videosPorEstilo } from './muestras.mjs'

/**
 * Routes of the style engine. `raiz()` is the workspace, `leerProyectos()` the saved projects, `ffmpeg()` the binary
 * `dirMuestras` where the preview clips are kept (outside the user's folder), `almacenMcp` the permissions and keys of
 * external servers, `preguntar` asks the AI of the turn for a short answer and `guardar` what saving a style needs from the server: its AI, its checks and its folders.
 */
export function registrarEstilos(app, { raiz, leerProyectos, ffmpeg, dirMuestras, almacenMcp, preguntar = null, guardar = null }) {
  const taller = crearTaller({ dir: dirMuestras, ffmpeg })

  app.get('/api/estilos/catalogo', async (_req, res) => {
    try {
      const [catalogo, proyectos] = await Promise.all([listarCatalogo(raiz()), leerProyectos().catch(() => [])])
      const videos = videosPorEstilo(proyectos)
      const estilos = catalogo.map(({ carpeta, muestras, ...e }) => {
        const fuentes = [...muestras.map((ruta) => ({ ruta, titulo: '', duracion: 0, marca: `${e.version}|${e.actualizado || ''}` })), ...(videos.get(e.ref) || [])].slice(0, MAX_MUESTRAS)
        return { ...e, muestras: fuentes.map((f) => { const k = taller.registrar(f); return { url: `/api/estilos/muestra/${k}.mp4`, foto: `/api/estilos/muestra/${k}.jpg`, titulo: f.titulo } }) }
      })
      res.json({ success: true, estilos })
    } catch (e) { res.status(500).json({ success: false, error: e.message }) }
  })

  // What the active styles still need from the user before an external program can run.
  app.get('/api/estilos/permisos', async (req, res) => {
    try {
      const refs = String(req.query.refs || '').split(',').filter(Boolean)
      res.json({ success: true, pendientes: pendientesMcp((await listarCatalogo(raiz())).filter((e) => refs.includes(e.ref)), almacenMcp) })
    } catch (e) { res.status(500).json({ success: false, error: e.message }) }
  })

  // The program is read again from the style: the request only says which one was accepted, never what to run.
  app.post('/api/estilos/permisos', async (req, res) => {
    try {
      const { ref, id, version, programa, claves } = req.body || {}
      const estilo = (await listarCatalogo(raiz())).find((e) => e.ref === ref)
      const mcp = estilo?.mcps.find((m) => m.id === id && m.tipo === 'externo')
      if (!mcp) return res.status(404).json({ success: false, error: 'Ese estilo no usa esa herramienta.' })
      if (String(estilo.version) !== String(version) || [mcp.comando, ...mcp.args].join(' ') !== programa) return res.status(409).json({ success: false, error: 'El estilo cambió. Revisa de nuevo lo que pide.' })
      almacenMcp.permitir(ref, estilo.version, mcp, claves && typeof claves === 'object' ? claves : {})
      res.json({ success: true, pendientes: pendientesMcp([estilo], almacenMcp) })
    } catch (e) { res.status(500).json({ success: false, error: e.message }) }
  })

  // A video was asked for with no style active: the AI the user has selected chooses them.
  if (preguntar) app.post('/api/estilos/elegir', async (req, res) => {
    const control = new AbortController()
    res.on('close', () => { if (!res.writableEnded) control.abort() })
    try {
      const { projectId, texto, historial, model, effort, formato, duracion, hayGrabacion } = req.body || {}
      const catalogo = await listarCatalogo(raiz())
      // A style that must wait for a permission would stop a video nobody is watching: only the user can choose it.
      const bloqueados = catalogo.filter((e) => e.mcps.some((m) => m.obligatorio) && pendientesMcp([e], almacenMcp).length).map((e) => e.ref)
      const r = await elegirEstilos({
        texto: String(texto || '').slice(0, 6000), historial: (Array.isArray(historial) ? historial : []).slice(-12), catalogo, bloqueados, hayGrabacion: Boolean(hayGrabacion),
        formato: formato === 'horizontal' ? 'horizontal' : 'vertical', duracion: Number(duracion) || 60,
        preguntar: (prompt) => preguntar({ prompt, projectId, model, effort, signal: control.signal })
      })
      res.json({ success: true, ...r })
    } catch (e) { if (!res.headersSent && !res.destroyed) res.status(e.status || 500).json({ success: false, error: e.message }) }
  })

  app.get('/api/estilos/muestra/:archivo', async (req, res) => {
    const m = /^([0-9a-f]{20})\.(mp4|jpg)$/.exec(req.params.archivo)
    if (!m) return res.status(404).end()
    try {
      const ruta = await taller.obtener(m[1], m[2] === 'jpg')
      if (!ruta) return res.status(404).end()
      res.sendFile(ruta, { maxAge: '1h', dotfiles: 'allow' })
    } catch { if (!res.headersSent) res.status(404).end() }
  })

  if (guardar) registrarGuardado(app, { raiz, ffmpeg, guardar })
}

/** Long jobs of the AI (writing a style, making its sample): one per project or style, followed by asking for its state. */
function registrarGuardado(app, { raiz, ffmpeg, guardar }) {
  const trabajos = new Map()
  const visible = ({ id, tipo, clave, fase, actividad, propuesta, avisos, resultado, error }) => ({ id, tipo, clave, fase, actividad, propuesta, avisos, resultado, error })
  const responder = (res, fn) => Promise.resolve().then(fn).then((r) => res.json({ success: true, ...r })).catch((e) => res.status(e.status || 500).json({ success: false, error: e.message }))
  const activo = (clave) => [...trabajos.values()].find((t) => t.clave === clave && ['trabajando', 'propuesta'].includes(t.fase))
  const buscar = (id) => trabajos.get(id) || (() => { throw Object.assign(new Error('Ese trabajo ya no existe.'), { status: 404 }) })()
  const lanzar = (datos, fn) => {
    const t = { id: randomUUID(), fase: 'trabajando', actividad: '', control: new AbortController(), ...datos }
    trabajos.set(t.id, t)
    fn(t).catch((e) => { if (t.fase !== 'cancelado') { t.fase = 'error'; t.error = e.message } })
    return { trabajo: visible(t) }
  }

  app.post('/api/estilos/guardar', (req, res) => responder(res, () => {
    const { projectId, model, effort, conversacion } = req.body || {}
    if (!projectId) throw Object.assign(new Error('Falta el proyecto.'), { status: 400 })
    const previo = activo(`proyecto:${projectId}`)
    if (previo) return { trabajo: visible(previo) }
    const proyecto = guardar.proyectoDe(projectId)
    return lanzar({ tipo: 'guardar', clave: `proyecto:${projectId}`, proyecto }, async (t) => {
      t.carpeta = join(proyecto, 'estilo-nuevo', t.id)
      const r = await proponerEstilo({
        proyecto, carpeta: t.carpeta, instrucciones: guardar.instrucciones, revisar: await guardar.revisar(),
        conversacion: (Array.isArray(conversacion) ? conversacion : []).filter((x) => typeof x === 'string').slice(-12),
        avisar: (a) => { t.actividad = a },
        escribir: ({ carpeta, prompt }) => guardar.escribir({ id: t.id, carpeta, prompt, model, effort, signal: t.control.signal })
      })
      if (t.fase === 'cancelado') return
      Object.assign(t, { fase: 'propuesta', propuesta: r.propuesta, avisos: r.avisos, fuentes: r.fuentes })
    })
  }))

  app.post('/api/estilos/guardar/:id/confirmar', (req, res) => responder(res, async () => {
    const t = buscar(req.params.id)
    if (t.fase !== 'propuesta') throw Object.assign(new Error('Ese estilo todavía no está listo para guardar.'), { status: 409 })
    t.fase = 'guardando'
    try {
      const { nombre, categoria, descripcion, portada } = req.body || {}
      const m = await confirmarEstilo({ ws: raiz(), carpeta: t.carpeta, fuentes: t.fuentes, nombre, categoria, descripcion, portada, ffmpeg: ffmpeg(), revisar: await guardar.revisar() })
      Object.assign(t, { fase: 'listo', resultado: { ref: `paquete:${m.id}`, nombre: m.nombre, version: m.version } })
      return { estilo: t.resultado }
    } catch (e) { t.fase = 'propuesta'; throw e }
  }))

  app.post('/api/estilos/probar', (req, res) => responder(res, async () => {
    const { ref, model, effort } = req.body || {}
    const previo = activo(`estilo:${ref}`)
    if (previo) return { trabajo: visible(previo) }
    const estilo = (await listarCatalogo(raiz())).find((e) => e.ref === ref && e.clase === 'paquete')
    if (!estilo) throw Object.assign(new Error('Solo se puede crear la muestra de un estilo tuyo.'), { status: 404 })
    return lanzar({ tipo: 'probar', clave: `estilo:${ref}` }, async (t) => {
      const r = await verificarEstilo({
        ws: raiz(), id: estilo.id, trabajo: join(raiz(), 'laboratorio', 'muestras', estilo.id), ffmpeg: ffmpeg(), medir: guardar.medir,
        producir: (o) => guardar.producir({ ...o, id: t.id, estilo, model, effort, signal: t.control.signal, avisar: (a) => { t.actividad = a } })
      })
      if (t.fase !== 'cancelado') Object.assign(t, { fase: 'listo', resultado: { ref, nombre: estilo.nombre, pasa: r.pasa, motivo: r.motivo } })
    })
  }))

  app.get('/api/estilos/trabajos', (_req, res) => res.json({ success: true, trabajos: [...trabajos.values()].map(visible) }))
  app.get('/api/estilos/trabajos/:id', (req, res) => responder(res, () => ({ trabajo: visible(buscar(req.params.id)) })))
  app.delete('/api/estilos/trabajos/:id', (req, res) => responder(res, async () => {
    const t = buscar(req.params.id)
    if (['trabajando', 'propuesta'].includes(t.fase)) {
      t.fase = 'cancelado'
      t.control.abort()
      if (t.carpeta) await rm(t.carpeta, { recursive: true, force: true })
    }
    return { trabajo: visible(t) }
  }))
}
