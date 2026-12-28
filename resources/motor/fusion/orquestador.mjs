// Produces one video with several styles: each engine makes only its takes, one after another (they share the GPU), and
// the final step joins them. A failure keeps what is done in cache and never swaps a style on its own.
import fs from 'node:fs/promises'
import { join } from 'node:path'
import { ADAPTADORES, adaptadorDe } from './adaptadores/index.mjs'
import { ponerSonido, unirImagen } from './ensamblado.mjs'
import { aMaestro, agruparTramos, lineaDeEstilo } from './linea.mjs'

const guardar = async (ruta, valor) => { const tmp = `${ruta}.${process.pid}.tmp`; await fs.writeFile(tmp, JSON.stringify(valor, null, 2)); await fs.rename(tmp, ruta) }

/** Folder where one style works. Two styles never write the same file. */
export const carpetaDeEstilo = (dir, estiloId) => join(dir, 'estilos', String(estiloId).replace(/[^\w-]/g, '_'))

// Only Cartoon mixes with its own vocabulary; every other style uses the shared sound engine.
const sonidoDe = (estilo, adaptadores) => (adaptadorDe(estilo, adaptadores)?.id === 'obra' ? 'motion-flujo' : adaptadorDe(estilo, adaptadores)?.id || estilo.id)

/** Labels one style's events and turns its progress into its share of the whole video. */
export function avisarComo(send, estilo, { desde = 0, parte = 1 } = {}) {
  const id = (x) => `${estilo.id}:${x}`
  return (ev) => {
    if (ev.type === 'tool_start') return send({ ...ev, tool: { ...ev.tool, id: id(ev.tool.id), name: `${estilo.nombre || estilo.id} · ${ev.tool.name}` } })
    if (ev.toolId) return send({ ...ev, toolId: id(ev.toolId) })
    if (ev.type === 'progress') return ev.stage === 'render' ? send({ ...ev, progress: Math.min(0.99, desde + parte * (Number(ev.progress) || 0)) }) : undefined
    if (ev.type !== 'thinking_delta' && ev.type !== 'text_delta' && ev.type !== 'done' && ev.type !== 'error') send(ev)
  }
}

/**
 * @param {object} opts
 * @param {object} opts.linea master timeline (linea.mjs)
 * @param {Array<{id: string, version?: string, carpeta: string}>} opts.estilos active styles, main one first. `carpeta`
 *   holds what its author wrote for its takes
 * @param {Array} opts.reparto output of repartir()
 * @param {object} [opts.comun] subtitulos and color, from resolverComun()
 */
export async function producirFusion({ dir, linea, estilos, reparto, comun = {}, formato = 'vertical', audio = null, titulo = 'Video', motorDir, runtime, adaptadores = ADAPTADORES, ensamblar = { unirImagen, ponerSonido }, send = () => {}, cancelado = () => false, signal }) {
  const tramos = agruparTramos(linea, reparto)
  const usados = estilos.filter((e) => tramos.some((t) => t.estiloId === e.id))
  for (const e of usados) if (!adaptadorDe(e, adaptadores)) throw new Error(`El estilo «${e.nombre || e.id}» todavía no se puede combinar con otros.`)
  const principal = estilos[0]
  const trabajo = join(dir, 'ensamblado')
  await fs.rm(trabajo, { recursive: true, force: true })
  await fs.mkdir(trabajo, { recursive: true })

  // Prepare everything first: a broken script of the last style must not cost the render of the first one.
  const producciones = new Map()
  for (const e of usados) {
    if (cancelado()) throw new Error('Render cancelado.')
    const adaptador = adaptadorDe(e, adaptadores)
    const local = lineaDeEstilo(linea, tramos, e.id)
    const propio = carpetaDeEstilo(dir, e.id)
    await fs.mkdir(propio, { recursive: true })
    try {
      const preparado = await adaptador.preparar({ dir: propio, carpeta: e.carpeta, local, formato, titulo, motorDir, runtime, send: avisarComo(send, e), signal })
      producciones.set(e.id, { adaptador, estilo: e, local, propio, preparado })
    } catch (err) { throw Object.assign(new Error(`${e.nombre || e.id}: ${err.message}`), { status: err.status, estiloId: e.id }) }
  }

  const eventos = []
  const cuadrosAHacer = [...producciones.values()].reduce((n, p) => n + p.local.cuadros, 0)
  let hechos = 0
  for (const [id, p] of producciones) {
    if (cancelado()) throw new Error('Render cancelado.')
    send({ type: 'fusion', estado: 'renderizando', estiloId: id, tramos: p.local.partes.map((x) => x.tramoId) })
    const t0 = Date.now()
    try {
      Object.assign(p, await p.adaptador.renderizar({ dir: p.propio, preparado: p.preparado, local: p.local, formato, motorDir, runtime, send: avisarComo(send, p.estilo, { desde: hechos / cuadrosAHacer, parte: p.local.cuadros / cuadrosAHacer }), cancelado, signal }))
      hechos += p.local.cuadros
    } catch (err) { throw Object.assign(new Error(`${p.estilo.nombre || id}: ${err.message}`), { estiloId: id }) }
    p.segundos = Math.round((Date.now() - t0) / 100) / 10
    for (const ev of p.eventos || []) {
      const ancla = aMaestro(p.local.partes, ev.ancla)
      if (ancla !== null) eventos.push({ ...ev, ancla, estiloId: id, motor: p.adaptador.id })
    }
  }

  if (cancelado()) throw new Error('Render cancelado.')
  send({ type: 'tool_start', tool: { id: 't_unir', name: 'Unión', target: `${tramos.length} tramos sobre una sola voz`, status: 'running' } })
  const imagen = join(trabajo, 'imagen.mp4')
  await ensamblar.unirImagen({ linea, tramos, producciones, formato, subtitulos: comun.subtitulos, color: comun.color, trabajo, salida: imagen, signal })
  const video = join(trabajo, 'video.mp4')
  const sonido = await ensamblar.ponerSonido({ imagen, voz: audio, linea, eventos, principal: sonidoDe(principal, adaptadores), carpetaPrincipal: principal.carpeta, motorDir, trabajo, salida: video })

  send({ type: 'tool_complete', toolId: 't_unir', output: `${linea.cuadros} cuadros · ${sonido.lufs} LUFS (pico ${sonido.truePeak} dBTP)` })

  // The record of what really happened, not what the AI said it did.
  const registro = tramos.map((t) => {
    const p = producciones.get(t.estiloId)
    const suyos = reparto.filter((r) => t.tomas.includes(r.tomaId))
    return {
      tramo: t.id, tomas: t.tomas, cuadros: [t.inicio, t.fin - 1],
      estilo: { id: t.estiloId, ...(p.estilo.version ? { version: p.estilo.version } : {}) },
      decisiones: suyos.map(({ tomaId, origen, motivo }) => ({ tomaId, origen, motivo })),
      scripts: p.adaptador.scripts || [], skills: [p.adaptador.skill, ...(p.estilo.skills || [])].filter(Boolean), mcps: p.estilo.mcpsUsados || [],
      comprobaciones: [...(p.preparado.comprobaciones || []), ...(p.comprobaciones || [])], cache: Boolean(p.cache), segundos: p.segundos
    }
  })
  await guardar(join(dir, 'procedencia.json'), { version: 1, principal: principal.id, cuadros: linea.cuadros, fps: linea.fps, tramos: registro })
  return { video, imagen, tramos, registro, sonido }
}
