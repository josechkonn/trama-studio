// What a style looks like: its own samples first, then short clips of the videos already made with it.
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { existsSync, promises as fs } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { estilosDe } from './proyecto.mjs'

const ejecutar = promisify(execFile)
export const MAX_MUESTRAS = 4
const SEGUNDOS = 5

/** Finished videos of the user, by style. A video made with several styles does not show how one of them looks. */
export function videosPorEstilo(proyectos) {
  const mapa = new Map()
  for (const p of proyectos || []) {
    const ruta = p.videoMetadata?.videoPath || p.renderPath
    const estilos = estilosDe(p)
    if (!p.videoGenerado || !ruta || estilos.length !== 1) continue
    const lista = mapa.get(estilos[0].id) || []
    lista.push({ ruta, titulo: p.titulo || '', duracion: Number(p.videoMetadata?.duration) || 0, fecha: String(p.videoMetadata?.exportedAt || '') })
    mapa.set(estilos[0].id, lista)
  }
  for (const l of mapa.values()) l.sort((a, b) => b.fecha.localeCompare(a.fecha))
  return mapa
}

/** Makes clips on demand, at most two at a time, and keeps them. */
export function crearTaller({ dir, ffmpeg }) {
  const fuentes = new Map(), enCurso = new Map(), cola = []
  let activos = 0
  const turno = async (fn) => {
    if (activos >= 2) await new Promise((r) => cola.push(r))
    activos++
    try { return await fn() } finally { activos--; cola.shift()?.() }
  }
  const correr = (args) => ejecutar(ffmpeg(), ['-v', 'error', '-y', ...args], { timeout: 60000 })
  const recorte = (f) => ['-ss', String(f.duracion > SEGUNDOS + 1 ? Math.round((f.duracion - SEGUNDOS) * 0.3 * 100) / 100 : 0), '-t', String(SEGUNDOS), '-i', f.ruta]
  return {
    /** Registers a file and returns the key it is served with. Only registered files can be asked for. */
    registrar(f) {
      const clave = createHash('sha1').update(`${f.ruta}|${f.marca || f.fecha || ''}`).digest('hex').slice(0, 20)
      fuentes.set(clave, f)
      return clave
    },
    async obtener(clave, foto = false) {
      const f = fuentes.get(clave)
      if (!f || !existsSync(f.ruta)) return null
      const salida = join(dir, `${clave}.${foto ? 'jpg' : 'mp4'}`)
      if (existsSync(salida)) return salida
      if (!enCurso.has(salida)) {
        enCurso.set(salida, turno(async () => {
          await fs.mkdir(dir, { recursive: true })
          const tmp = `${salida}.tmp.${foto ? 'jpg' : 'mp4'}`
          const escala = "scale='if(gt(iw,ih),640,360)':-2"
          await correr(foto
            ? ['-ss', String(f.duracion ? Math.round(f.duracion * 0.35 * 100) / 100 : 1), '-i', f.ruta, '-frames:v', '1', '-vf', escala, '-q:v', '4', tmp]
            : [...recorte(f), '-an', '-vf', `${escala},fps=30`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', tmp])
          await fs.rename(tmp, salida)
          return salida
        }).finally(() => enCurso.delete(salida)))
      }
      return enCurso.get(salida)
    }
  }
}
