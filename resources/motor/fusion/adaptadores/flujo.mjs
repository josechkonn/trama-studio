import fs from 'node:fs/promises'
import { join } from 'node:path'
import { eventosFlujo, prepararFlujo, renderizarFlujo } from '../../flujo/montaje.mjs'

export const flujo = {
  id: 'motion-flujo', scripts: ['flujo/montaje.mjs', 'flujo/comprobar-layout.mjs', 'flujo/reparar-cuadros.mjs'], skill: 'video-flujo',
  async preparar({ dir, carpeta, local, formato, titulo, motorDir, runtime, send, signal }) {
    const partituraJson = JSON.parse(await fs.readFile(join(carpeta, 'guiones', 'flujo.json'), 'utf8'))
    const r = await prepararFlujo({ dir, partituraJson, investigacion: carpeta, formato, words: local.words, total: local.total, cortes: local.cortes, titulo, motorDir, runtime, send, signal })
    return { manifest: r.manifest, partitura: r.partitura, comprobaciones: [{ id: 'partitura', pasa: !r.auditoria.errores.length, detalle: r.auditoria.errores }] }
  },
  async renderizar({ dir, preparado, local, motorDir, runtime, send, cancelado }) {
    const r = await renderizarFlujo({ dir, manifest: preparado.manifest, runtime, motorDir, send, cancelado, mudo: { cuadros: local.cuadros } })
    return {
      ...r, eventos: eventosFlujo(preparado.partitura),
      comprobaciones: [{ id: 'layout', pasa: !r.layout.errores.length, detalle: r.layout.errores }, { id: 'cuadros-rotos', pasa: !r.rotos.sinArreglo.length, detalle: r.rotos.sinArreglo }]
    }
  }
}
