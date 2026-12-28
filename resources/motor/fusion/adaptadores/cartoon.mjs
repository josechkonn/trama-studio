import { prepararCartoon, renderizarCartoon } from '../../cartoon/montaje.mjs'

export const cartoon = {
  id: 'cartoon-3d', scripts: ['cartoon/montaje.mjs', 'cartoon/comprobar-historia.mjs', 'flujo/reparar-cuadros.mjs'], skill: 'video-cartoon-3d',
  async preparar({ dir, carpeta, local, formato, titulo, runtime, send, signal }) {
    const r = await prepararCartoon({ dir, investigacion: carpeta, formato, words: local.words, total: local.total, cortes: local.cortes, sinSubtitulos: true, titulo, runtime, send, signal })
    return { manifest: r.manifest, comprobaciones: [{ id: 'historia', pasa: !r.auditoria.errores.length, detalle: r.auditoria.errores }] }
  },
  async renderizar({ dir, preparado, local, motorDir, runtime, send, cancelado }) {
    const r = await renderizarCartoon({ dir, manifest: preparado.manifest, runtime, motorDir, send, cancelado, mudo: { cuadros: local.cuadros } })
    return {
      ...r, eventos: r.plan.eventos.map((e) => ({ ...e, ancla: e.t })),
      comprobaciones: [{ id: 'cuadros-rotos', pasa: !r.rotos.sinArreglo.length, detalle: r.rotos.sinArreglo }]
    }
  }
}
