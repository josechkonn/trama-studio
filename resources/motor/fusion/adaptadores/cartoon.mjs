import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import { join } from 'node:path'
import { prepararCartoon, renderizarCartoon } from '../../cartoon/montaje.mjs'

export const cartoon = {
  fuente: join('cartoon', 'story.ts'),
  // The bridge template is only a starting point: story.ts must be written, so it is left out of the copy.
  async sembrar({ carpeta, motorDir }) {
    const destino = join(carpeta, 'cartoon')
    if (!existsSync(destino)) await fs.cp(join(motorDir, 'cartoon', 'plantilla'), destino, { recursive: true, filter: (p) => !/[\\/]story\.ts$/.test(p) })
  },
  instrucciones: ({ motorDir, skillPath, encargo }) => {
    const skill = skillPath.replace(/[\\/]SKILL\.md$/, ''), f = encargo.formato
    return `LEE PRIMERO: ${skillPath}, ${skill}/HISTORIA.md, ${motorDir}/cartoon/plantilla/story.ts (el formato) y los ejemplos ${skill}/ejemplos/puente/ y ${skill}/ejemplos/pisa/.
1. La plantilla ya está copiada en cartoon/ menos story.ts. Escribe cartoon/story.ts (SHOTS, XFADE, FLASH_AT, CAMS, KICKS, DOF, FOREGROUND) anclado a las palabras con pal("palabra") / seg("palabra"), nunca a cuadros a mano.
   Si no es el pueblo del puente, escribe cartoon/escena.ts y cambia world.ts. Escenas ricas en todas las tomas. Una toma larga puede llevar varios planos; cada corte obligado cae en el borde de un plano.
2. cartoon/sonido.json (música, efectos y ambientes anclados a palabras).
3. AUDITA: node ${motorDir}/cartoon/comprobar-historia.mjs . --formato ${f}   (hasta que no quede ningún ✘)
4. MIRA: node ${motorDir}/cartoon/fotos.mjs . out/fotos/x_ <un cuadro por plano, separados por comas> 0.5 --formato ${f}
   Abre cada foto y corrige cámaras dentro de casas, objetos gigantes, caras tapadas y gente fuera de cuadro. Mide el look con python3 ${motorDir}/cartoon/comprobar-look.py out/fotos/x_*.jpg`
  },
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
