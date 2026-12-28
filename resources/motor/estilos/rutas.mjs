import { listarCatalogo } from './catalogo.mjs'
import { crearTaller, MAX_MUESTRAS, videosPorEstilo } from './muestras.mjs'

/**
 * Routes of the style engine. `raiz()` is the workspace, `leerProyectos()` the saved projects, `ffmpeg()` the binary
 * and `dirMuestras` where the preview clips are kept (outside the user's folder).
 */
export function registrarEstilos(app, { raiz, leerProyectos, ffmpeg, dirMuestras }) {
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
