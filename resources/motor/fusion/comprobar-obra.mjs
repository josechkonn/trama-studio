// node comprobar-obra.mjs imagen.mp4 --cuadros N --formato vertical|horizontal — the same check the engine will make.
import { resolve, dirname } from 'node:path'
import fs from 'node:fs/promises'
import { medirImagen, obra } from './adaptadores/obra.mjs'

const [archivo, ...resto] = process.argv.slice(2)
const opcion = (n) => resto[resto.indexOf(`--${n}`) + 1]
try {
  const ruta = resolve(archivo || 'imagen.mp4')
  if (!/imagen\.mp4$/.test(ruta)) throw new Error('El archivo debe llamarse imagen.mp4.')
  await fs.access(ruta)
  const m = await medirImagen(ruta), cuadros = Number(opcion('cuadros'))
  const r = await obra.preparar({ carpeta: dirname(ruta), local: { cuadros, fps: 30 }, formato: opcion('formato') || 'vertical' })
  const fallos = r.comprobaciones.flatMap((c) => c.detalle)
  if (fallos.length) throw new Error(fallos.join('\n✘ '))
  console.log(`✔ ${m.cuadros} cuadros · ${m.ancho}×${m.alto} · ${m.fps} fps`)
} catch (e) { console.error(`✘ ${e.message}`); process.exit(1) }
