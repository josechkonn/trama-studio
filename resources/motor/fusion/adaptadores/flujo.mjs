import fs from 'node:fs/promises'
import { join } from 'node:path'
import { eventosFlujo, prepararFlujo, renderizarFlujo } from '../../flujo/montaje.mjs'

export const flujo = {
  fuente: join('guiones', 'flujo.json'),
  instrucciones: ({ motorDir, skillPath, encargo }) => {
    const skill = skillPath.replace(/[\\/]SKILL\.md$/, ''), f = encargo.formato
    return `LEE PRIMERO: ${skillPath}, ${skill}/TECNICAS.md, ${skill}/DIRECCION-MOTION.md, ${skill}/PARTITURA.md y los ejemplos de ${skill}/ejemplos/autor/.
1. IDENTIDAD Y CONCEPTO en fuentes/concepto.md: una identidad propia para este tema (tipografía, paleta, superficies, movimiento) y una idea visual por escena.
2. RECURSOS: íconos, logos, fotos y texturas reales con node ${skill}/scripts/buscar-recursos.mjs (RECURSOS.md). Abre cada imagen antes de usarla.
3. PARTITURA en guiones/flujo.json (PARTITURA.md), con los lienzos de autor en flujo/componentes/. Escenas de 1,5–4 s: una toma puede llevar varias. Las "locucion" de todas, en orden, son exactamente las de tus tomas, y cada corte obligado cae entre dos escenas.
4. AUDITA: node ${motorDir}/flujo/comprobar-partitura.mjs guiones/flujo.json --formato ${f} --voz voz/palabras.json --total ${encargo.total}
5. ENSAYA Y MIRA: node ${motorDir}/flujo/probar.mjs guiones/flujo.json ensayo --formato ${f}
   Abre ensayo/render-*/revision/escenas.png y corrige lo que no se entienda, se corte o quede vacío.`
  },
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
