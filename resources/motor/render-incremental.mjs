// Motor compartido de render incremental (quirúrgico) por escenas/tramos.
//
// Cada escena o tramo se renderiza en su propio bloque H.264 con los mismos parámetros exactos
// (codec, crf, preset, yuv420p, bt709, fps y resolución) y se guarda en caché direccionada por
// contenido (`seg-<hash>.mp4`). En una corrección, los tramos intactos se reutilizan directo
// del caché y solo se re-renderizan los tramos modificados; al final se unen con
// `ffmpeg -f concat -c copy` sin recodificar (0% pérdida de calidad).
import { createHash, randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import { dirname, join, relative, sep } from 'node:path'
import { promisify } from 'node:util'
import { ffmpegBin } from './medicion.mjs'

const exec = promisify(execFile)
const MAX_FULL_HASH_BYTES = 12 * 1024 * 1024 // 12 MB
const SAMPLE_BYTES = 64 * 1024

/** Serializa JSON con claves ordenadas para hashes 100% deterministas. */
export function jsonEstable(valor) {
  if (valor === null || typeof valor !== 'object') return JSON.stringify(valor)
  if (Array.isArray(valor)) return `[${valor.map(jsonEstable).join(',')}]`
  const claves = Object.keys(valor).sort()
  return `{${claves.map((k) => `${JSON.stringify(k)}:${jsonEstable(valor[k])}`).join(',')}}`
}

/** SHA-256 hex determinista de cualquier objeto/valor JSON. */
export function hashObjeto(valor) {
  return createHash('sha256').update(jsonEstable(valor)).digest('hex')
}

/**
 * Huella rápida y fiable de un archivo.
 * - Archivos <= 12 MB: SHA-256 completo del contenido.
 * - Archivos > 12 MB (videos/grabaciones grandes): tamaño + mtime + SHA-256 de los primeros y últimos 64 KB.
 */
export async function firmaArchivoRapida(ruta) {
  if (!ruta || !existsSync(ruta)) return null
  const st = await fs.stat(ruta)
  if (!st.isFile()) return null
  const h = createHash('sha256')
  h.update(`size:${st.size}:`)
  if (st.size <= MAX_FULL_HASH_BYTES) {
    h.update(await fs.readFile(ruta))
  } else {
    h.update(`mtime:${Math.floor(st.mtimeMs)}:`)
    const fh = await fs.open(ruta, 'r')
    try {
      const head = Buffer.alloc(Math.min(SAMPLE_BYTES, st.size))
      await fh.read(head, 0, head.length, 0)
      h.update(head)
      const tailLen = Math.min(SAMPLE_BYTES, st.size)
      const tail = Buffer.alloc(tailLen)
      await fh.read(tail, 0, tailLen, Math.max(0, st.size - tailLen))
      h.update(tail)
    } finally {
      await fh.close()
    }
  }
  return h.digest('hex')
}

/**
 * Huella SHA-256 de un directorio completo, excluyendo rutas relativas específicas
 * (por ejemplo `datos/montaje.json` o `datos/partitura.json`, que se hashean por escena).
 */
export async function firmaDirectorio(dir, { excluir = [] } = {}) {
  const excluidos = new Set(excluir.map((p) => p.split('/').join(sep)))
  const h = createHash('sha256')
  async function caminar(actual) {
    if (!existsSync(actual)) return
    const entradas = (await fs.readdir(actual, { withFileTypes: true }))
      .sort((a, b) => a.name.localeCompare(b.name))
    for (const e of entradas) {
      const full = join(actual, e.name)
      const rel = relative(dir, full)
      if (excluidos.has(rel)) continue
      if (e.isDirectory()) {
        await caminar(full)
      } else if (e.isFile()) {
        h.update(rel)
        h.update('\0')
        h.update(await fs.readFile(full))
        h.update('\0')
      }
    }
  }
  await caminar(dir)
  return h.digest('hex')
}

/** Lee metadatos de caché auxiliar (p. ej. cámara CFR o voz editada) si el archivo destino existe. */
export async function leerMetaCache(metaPath, archivoObjetivo) {
  try {
    if (!existsSync(metaPath) || (archivoObjetivo && !existsSync(archivoObjetivo))) return null
    return JSON.parse(await fs.readFile(metaPath, 'utf8'))
  } catch {
    return null
  }
}

/** Escribe metadatos de caché auxiliar de forma atómica. */
export async function escribirMetaCache(metaPath, data) {
  await fs.mkdir(dirname(metaPath), { recursive: true })
  const tmp = `${metaPath}.${randomUUID()}.tmp`
  await fs.writeFile(tmp, JSON.stringify(data, null, 2))
  await fs.rename(tmp, metaPath)
}

/**
 * Divide segmentos que excedan `maxFrames` en sub-bloques contiguos <= `maxFrames`,
 * preservando la alineación con bordes de escena (útil para limitar sesiones WebGL/ANGLE).
 */
export function dividirSegmentosPorTope(segmentos, maxFrames) {
  if (!Number.isInteger(maxFrames) || maxFrames < 1) return segmentos
  const out = []
  for (const seg of segmentos) {
    const count = seg.end - seg.start + 1
    if (count <= maxFrames) {
      out.push(seg)
      continue
    }
    let parte = 0
    for (let s = seg.start; s <= seg.end; s += maxFrames) {
      const e = Math.min(seg.end, s + maxFrames - 1)
      out.push({
        ...seg,
        id: `${seg.id}#${parte}`,
        start: s,
        end: e,
        clave: hashObjeto({ base: seg.clave, subStart: s - seg.start, subEnd: e - seg.start })
      })
      parte++
    }
  }
  return out
}

/** Valida que los segmentos cubran [0, totalFrames - 1] de forma exacta y contigua. */
export function validarSegmentosContiguos(segmentos, totalFrames) {
  if (!Array.isArray(segmentos) || !segmentos.length) {
    throw new Error('renderIncremental: se requiere al menos un segmento.')
  }
  if (!Number.isInteger(totalFrames) || totalFrames < 1) {
    throw new Error(`renderIncremental: totalFrames inválido (${totalFrames}).`)
  }
  let esperado = 0
  for (let i = 0; i < segmentos.length; i++) {
    const seg = segmentos[i]
    if (!Number.isInteger(seg.start) || !Number.isInteger(seg.end) || seg.start > seg.end) {
      throw new Error(`renderIncremental: rango inválido en segmento ${i} (${seg.start}..${seg.end}).`)
    }
    if (seg.start !== esperado) {
      throw new Error(`renderIncremental: hueco o solape en segmento ${i} (esperado ${esperado}, recibido ${seg.start}).`)
    }
    if (!seg.clave || typeof seg.clave !== 'string') {
      throw new Error(`renderIncremental: falta clave en segmento ${i}.`)
    }
    esperado = seg.end + 1
  }
  if (esperado !== totalFrames) {
    throw new Error(`renderIncremental: los segmentos cubren ${esperado} cuadros, pero el video tiene ${totalFrames}.`)
  }
}

/** Concatena bloques MP4 sin recodificar (`-c copy`). */
export async function concatenarSinRecodificar(archivos, salida, { signal } = {}) {
  await fs.mkdir(dirname(salida), { recursive: true })
  if (archivos.length === 1) {
    await fs.copyFile(archivos[0], salida)
    return
  }
  const listaPath = `${salida}.concat-${randomUUID()}.txt`
  const contenido = archivos.map((p) => `file '${p.replaceAll("'", "'\\''")}'`).join('\n')
  await fs.writeFile(listaPath, contenido)
  try {
    await exec(
      ffmpegBin(),
      ['-nostdin', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', listaPath, '-c', 'copy', salida],
      { maxBuffer: 16 * 1024 * 1024, signal }
    )
  } finally {
    await fs.rm(listaPath, { force: true }).catch(() => {})
  }
}

/**
 * Limpia segmentos huérfanos en `cacheDir` manteniendo los activos + hasta `maxExtra` más recientes
 * (para que deshacer un cambio o alternar opciones siga siendo instantáneo).
 */
async function podarCache(cacheDir, nombresActivos, maxExtra = 40) {
  try {
    const entradas = await fs.readdir(cacheDir)
    const inactivos = []
    for (const nombre of entradas) {
      if (!nombre.startsWith('seg-') || !nombre.endsWith('.mp4')) continue
      if (nombresActivos.has(nombre)) continue
      const full = join(cacheDir, nombre)
      const st = await fs.stat(full).catch(() => null)
      if (st) inactivos.push({ full, mtimeMs: st.mtimeMs })
    }
    inactivos.sort((a, b) => b.mtimeMs - a.mtimeMs)
    for (const viejo of inactivos.slice(maxExtra)) {
      await fs.rm(viejo.full, { force: true }).catch(() => {})
    }
  } catch {
    // La poda nunca debe romper el render.
  }
}

/**
 * Ejecuta un render incremental por segmentos con caché en `cacheDir`.
 *
 * @param {object} opts
 * @param {string} opts.cacheDir Carpeta persistente de segmentos cacheados.
 * @param {Array<{id: string, start: number, end: number, clave: string}>} opts.segmentos
 * @param {number} opts.totalFrames
 * @param {string} opts.salida Ruta final del MP4 unido sin recodificar.
 * @param {(seg: object, tmpPath: string, onSegProgress: (p: number) => void) => Promise<void>} opts.renderSegmento
 * @param {(seg: object, segPath: string) => Promise<void>} [opts.verificarSegmento]
 * @param {(archivos: string[], salida: string) => Promise<void>} [opts.concatenar]
 * @param {(progress: number) => void} [opts.onProgress]
 * @param {() => boolean} [opts.cancelado]
 * @param {AbortSignal} [opts.signal]
 * @param {number} [opts.maxCacheExtra=40]
 */
export async function renderIncremental({
  cacheDir,
  segmentos,
  totalFrames,
  salida,
  renderSegmento,
  verificarSegmento = null,
  concatenar = null,
  onProgress = () => {},
  cancelado = () => false,
  signal,
  maxCacheExtra = 40
}) {
  validarSegmentosContiguos(segmentos, totalFrames)
  await fs.mkdir(cacheDir, { recursive: true })

  // Limpiar archivos temporales de renders abortados previamente
  for (const nombre of await fs.readdir(cacheDir).catch(() => [])) {
    if (nombre.startsWith('.tmp-')) {
      await fs.rm(join(cacheDir, nombre), { force: true }).catch(() => {})
    }
  }

  const activos = new Set()
  const rutas = []
  let framesCompletados = 0
  let reutilizados = 0
  let renderizados = 0
  let framesReutilizados = 0
  let framesRenderizados = 0

  // Primero contabilizar hits de caché para que la barra de progreso arranque desde el avance real
  const plan = await Promise.all(segmentos.map(async (seg) => {
    const nombre = `seg-${seg.clave.slice(0, 24)}.mp4`
    const ruta = join(cacheDir, nombre)
    const count = seg.end - seg.start + 1
    let hit = false
    if (existsSync(ruta)) {
      const st = await fs.stat(ruta).catch(() => null)
      if (st && st.isFile() && st.size > 1024) hit = true
    }
    activos.add(nombre)
    return { seg, nombre, ruta, count, hit }
  }))

  for (const item of plan) {
    if (item.hit) {
      reutilizados++
      framesReutilizados += item.count
      framesCompletados += item.count
    }
  }

  if (framesCompletados > 0) {
    onProgress(Math.min(0.99, framesCompletados / totalFrames))
  }

  for (const item of plan) {
    if (cancelado() || signal?.aborted) throw new Error('Render cancelado.')
    rutas.push(item.ruta)
    if (item.hit) {
      // Actualizar mtime para que la poda LRU sepa que este segmento se usó recientemente
      const ahora = new Date()
      await fs.utimes(item.ruta, ahora, ahora).catch(() => {})
      continue
    }
    const tmpPath = join(cacheDir, `.tmp-${item.seg.clave.slice(0, 24)}-${randomUUID()}.mp4`)
    try {
      await renderSegmento(item.seg, tmpPath, (segProg) => {
        const clamped = Math.max(0, Math.min(1, Number(segProg) || 0))
        onProgress(Math.min(0.99, (framesCompletados + clamped * item.count) / totalFrames))
      })
      if (cancelado() || signal?.aborted) throw new Error('Render cancelado.')
      if (verificarSegmento) {
        await verificarSegmento(item.seg, tmpPath)
      }
      await fs.rename(tmpPath, item.ruta)
      renderizados++
      framesRenderizados += item.count
      framesCompletados += item.count
      onProgress(Math.min(0.99, framesCompletados / totalFrames))
    } catch (err) {
      await fs.rm(tmpPath, { force: true }).catch(() => {})
      throw err
    }
  }

  if (cancelado() || signal?.aborted) throw new Error('Render cancelado.')
  if (concatenar) {
    await concatenar(rutas, salida)
  } else {
    await concatenarSinRecodificar(rutas, salida, { signal })
  }
  onProgress(1)
  await podarCache(cacheDir, activos, maxCacheExtra)

  return {
    totalSegmentos: segmentos.length,
    reutilizados,
    renderizados,
    framesTotales: totalFrames,
    framesReutilizados,
    framesRenderizados,
    cacheDir
  }
}
