// Compiles a project for the live preview. The render (webpack) only warns about a missing export and leaves it
// undefined; esbuild refuses to build. The Cartoon 3D template's shared files name constants of the bridge short
// (FILES, ROW_GAP, SNAP…) that a story set anywhere else has no reason to define: here they are undefined too, in
// memory only, so the preview accepts exactly what the render accepts.
import { readFile } from 'node:fs/promises'
import { join, sep } from 'node:path'
import { compilarConAutoCorreccion } from './saneador-sintaxis.mjs'

const FALTA = /^No matching export in "(?:.*[\\/])?src[\\/]story\.ts" for import "([A-Za-z_$][\w$]*)"$/
const DE_PLANTILLA = /(?:^|[\\/])src[\\/](?:cast|build|world)\.ts$/

function constantesQueFaltan(error) {
  const errores = error?.errors || []
  const nombres = errores.map((e) => (DE_PLANTILLA.test(e.location?.file || '') ? FALTA.exec(e.text)?.[1] : null))
  return errores.length && nombres.every(Boolean) ? [...new Set(nombres)] : null
}

export async function compilarVistaPrevia(esbuild, config, folder) {
  try { return await compilarConAutoCorreccion(esbuild, config, folder) } catch (error) {
    const faltan = constantesQueFaltan(error)
    if (!faltan) throw error
    const completar = {
      name: 'trama-historia',
      setup(b) {
        b.onLoad({ filter: /[\\/]src[\\/]story\.ts$/ }, async ({ path }) => path.includes(`${sep}node_modules${sep}`) ? undefined : {
          contents: `${await readFile(path, 'utf8')}\n${faltan.map((n) => `export const ${n}: any = undefined;`).join('\n')}\n`,
          loader: 'ts', resolveDir: join(path, '..')
        })
      }
    }
    return compilarConAutoCorreccion(esbuild, { ...config, plugins: [completar, ...(config.plugins || [])] }, folder)
  }
}
