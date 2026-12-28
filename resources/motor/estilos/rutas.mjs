import { listarCatalogo } from './catalogo.mjs'
import { pendientesMcp } from './mcps.mjs'
import { crearTaller, MAX_MUESTRAS, videosPorEstilo } from './muestras.mjs'

/**
 * Routes of the style engine. `raiz()` is the workspace, `leerProyectos()` the saved projects, `ffmpeg()` the binary
 * `dirMuestras` where the preview clips
 * are kept (outside the user's folder) and `almacenMcp` the permissions and keys of external servers.
 */
export function registrarEstilos(app, { raiz, leerProyectos, ffmpeg, dirMuestras, almacenMcp }) {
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

  app.get('/api/estilos/muestra/:archivo', async (req, res) => {
    const m = /^([0-9a-f]{20})\.(mp4|jpg)$/.exec(req.params.archivo)
    if (!m) return res.status(404).end()
    try {
      const ruta = await taller.obtener(m[1], m[2] === 'jpg')
      if (!ruta) return res.status(404).end()
      res.sendFile(ruta, { maxAge: '1h', dotfiles: 'allow' })
    } catch { if (!res.headersSent) res.status(404).end() }
  })
}
