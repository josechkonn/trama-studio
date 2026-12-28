// Repara los cuadros rotos de un render: Chrome (con la GPU y varios hilos) a veces captura un cuadro a medio pintar
// —un mosaico de la escena en pequeño, casi siempre en una transición con desenfoque— y en el video se ve como un
// destello de un cuadro. No está en la composición: al volver a renderizar ese cuadro sale bien. Aquí se buscan
// (`cuadrosRotos`), se vuelven a renderizar uno a uno y se pegan en su sitio sin tocar el resto del video.
import fs from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { ffmpegBin } from '../medicion.mjs'
import { cuadro, cuadrosRotos, difCuadros, esMosaico, grisDeImagen, leerCuadros } from './comprobar-movimiento.mjs'

const exec = promisify(execFile)
const INTENTOS = 3
const MAXIMO = 40

/**
 * `renderCuadro(f, png)` renderiza el cuadro `f` de la composición a `png`. Escribe el video reparado en `salida`
 * (puede ser el mismo `video`; el audio, si lo hay, se copia tal cual). Devuelve los cuadros cambiados y los que no
 * se pudieron arreglar.
 */
export async function repararCuadrosRotos({ video, salida = video, trabajo, renderCuadro, crf = 17 }) {
  const m = leerCuadros(video)
  const tramos = cuadrosRotos(m)
  if (!tramos.length) return { reparados: [], sinArreglo: [] }
  const dir = join(trabajo, 'cuadros-rotos')
  await fs.mkdir(dir, { recursive: true })
  const parches = []
  const sinArreglo = []
  for (const tr of tramos.slice(0, MAXIMO)) {
    const antes = tr.mosaico ? null : cuadro(m, tr.antes), despues = tr.mosaico ? null : cuadro(m, tr.despues)
    for (let f = tr.desde; f <= tr.hasta; f++) {
      const png = join(dir, `cuadro-${f}.png`)
      let bueno = false, propio = false
      for (let i = 0; i < INTENTOS && !bueno && !propio; i++) {
        await renderCuadro(f, png)
        const g = grisDeImagen(png)
        // Un mosaico está arreglado cuando deja de serlo.
        if (esMosaico(g)) continue
        // Si sale igual que en el video, el destello está en la composición: no hay nada que arreglar.
        propio = !tr.mosaico && difCuadros(g, cuadro(m, f)) < 4
        // El cuadro sano cae entre sus vecinos sanos: ir de uno al otro pasando por él cuesta casi lo mismo que el salto directo.
        bueno = tr.mosaico || !propio && difCuadros(g, antes) + difCuadros(g, despues) <= 1.3 * tr.puente + 8
      }
      if (propio) continue
      if (bueno) parches.push({ f, png })
      else sinArreglo.push(f)
    }
  }
  // Los que pasan del máximo tampoco se callan.
  for (const tr of tramos.slice(MAXIMO)) for (let f = tr.desde; f <= tr.hasta; f++) sinArreglo.push(f)
  if (!parches.length) return { reparados: [], sinArreglo }

  // Cada PNG se convierte a yuv420p bt709 (como lo codifica Remotion) y se pone encima solo en su cuadro.
  const fps = m.fps
  const entradas = parches.flatMap((p) => ['-i', p.png])
  const grafo = []
  let base = '0:v'
  parches.forEach((p, i) => {
    const t = p.f / fps
    grafo.push(`[${i + 1}:v]scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[p${i}]`)
    grafo.push(`[${base}][p${i}]overlay=0:0:eof_action=repeat:enable='between(t,${(t - 0.4 / fps).toFixed(4)},${(t + 0.4 / fps).toFixed(4)})'[v${i}]`)
    base = `v${i}`
  })
  const tmp = join(trabajo, `reparado-${process.pid}.mp4`)
  await exec(ffmpegBin(), ['-v', 'error', '-y', '-i', video, ...entradas, '-filter_complex', grafo.join(';'), '-map', `[${base}]`, '-map', '0:a?',
    '-c:v', 'libx264', '-crf', String(crf), '-preset', 'medium', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:a', 'copy', '-movflags', '+faststart', tmp], { maxBuffer: 16 * 1024 * 1024 })
  // El video reparado tiene que tener los mismos cuadros y ya ningún roto de los que se arreglaron.
  const r = leerCuadros(tmp)
  if (r.n !== m.n) throw new Error(`La reparación cambió el número de cuadros (${m.n} → ${r.n}).`)
  await fs.rename(tmp, salida)
  return { reparados: parches.map((p) => p.f), sinArreglo }
}
