// The video runtime (Remotion, three.js… about 22,000 files) travels as ONE compressed package instead of loose
// files inside the installer: installing or updating TRAMA Studio writes a handful of files (fast even while
// Windows Defender scans each one), and the package is unpacked into app data only when its content changes.
//
// Package format (.trpk, gzip-compressed): "TRPK1\n", then per file
//   [u32 path length][utf-8 path with "/"][u32 mode][u64 size][bytes]
// and a final [u32 0]. The hash is the sha256 of the uncompressed stream, so the same files always give the
// same hash and an unchanged runtime is never unpacked again.
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync, lstatSync } from 'node:fs'
import fs from 'node:fs/promises'
import { createGzip, createGunzip } from 'node:zlib'
import { createHash } from 'node:crypto'
import { dirname, join, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { appDataDir } from './plataforma.mjs'

const MAGIA = Buffer.from('TRPK1\n')
export const MANIFIESTO = 'video-runtime.json'
const LISTO = '.trama-runtime.json'
const RELEASES = 'https://github.com/josechkonn/trama-studio/releases/download'
// Not needed to render: build caches, downloaded browsers, CLI links, source maps and docs.
const CARPETAS_FUERA = new Set(['.bin', '.cache', '.remotion'])
const fuera = (nombre) => /\.(map|md|markdown)$/i.test(nombre)

function listar(raiz) {
  const archivos = []
  const recorrer = (rel) => {
    const entradas = readdirSync(join(raiz, rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    for (const e of entradas) {
      const r = rel ? `${rel}/${e.name}` : e.name
      if (e.isSymbolicLink()) continue
      if (e.isDirectory()) { if (!CARPETAS_FUERA.has(e.name)) recorrer(r); continue }
      if (e.isFile() && !fuera(e.name)) archivos.push(r)
    }
  }
  recorrer('')
  return archivos
}

// Packages with one native build per platform: npm installs only the host's, so a runtime packed on macOS for
// Windows would carry macOS binaries ("You installed esbuild for another platform").
const NATIVOS = [
  { padre: 'esbuild', prefijo: '@esbuild/' },
  { padre: '@remotion/renderer', prefijo: '@remotion/compositor-' },
  { padre: '@rspack/binding', prefijo: '@rspack/binding-' }
]
const ETIQUETA_PLATAFORMA = /^(darwin|win32|linux|android|freebsd|openbsd|netbsd|sunos|aix|wasm32|openharmony)-/
const esDelDestino = (etiqueta, plataforma, arch) =>
  etiqueta.startsWith(`${plataforma}-${arch}`) && !(plataforma === 'linux' && etiqueta.includes('musl'))

/** The native packages `plataforma`-`arch` needs, one per installed copy of each parent package (a dependency
 * may carry its own esbuild in a nested node_modules, and that copy only accepts a binary of its own version).
 * `ruta` is where the native package goes: next to its parent, in the same node_modules. */
export function nativosDelRuntime(origen, plataforma, arch, archivos = listar(origen)) {
  const nativos = []
  for (const rel of archivos) {
    for (const { padre, prefijo } of NATIVOS) {
      const sufijo = `node_modules/${padre}/package.json`
      if (rel !== sufijo && !rel.endsWith(`/${sufijo}`)) continue
      const base = rel.slice(0, rel.length - sufijo.length) + 'node_modules'
      const opcionales = JSON.parse(readFileSync(join(origen, ...rel.split('/')), 'utf8')).optionalDependencies || {}
      for (const [nombre, version] of Object.entries(opcionales)) {
        if (nombre.startsWith(prefijo) && esDelDestino(nombre.slice(prefijo.length), plataforma, arch)) nativos.push({ nombre, version, ruta: `${base}/${nombre}` })
      }
    }
  }
  return nativos
}

/** True for a file inside another platform's native package (`.../node_modules/@esbuild/darwin-arm64/...`). */
function esNativoAjeno(rel, plataforma, arch) {
  const partes = rel.split('/')
  for (let k = 0; k + 2 < partes.length; k++) {
    if (partes[k] !== 'node_modules') continue
    const paquete = `${partes[k + 1]}/${partes[k + 2]}`
    for (const { prefijo } of NATIVOS) {
      if (!paquete.startsWith(prefijo)) continue
      const etiqueta = paquete.slice(prefijo.length)
      if (ETIQUETA_PLATAFORMA.test(etiqueta) && !esDelDestino(etiqueta, plataforma, arch)) return true
    }
  }
  return false
}

/** Packs `origen` (package.json + node_modules) into `<destinoDir>/<archivo>` and writes the manifest next to it. */
export async function empaquetarRuntime({ origen, destinoDir, plataforma = process.platform, arch = process.arch }) {
  const todos = listar(origen)
  const faltan = nativosDelRuntime(origen, plataforma, arch, todos)
    .filter(n => !existsSync(join(origen, ...n.ruta.split('/'))))
    .map(n => n.ruta)
  if (faltan.length) throw new Error(`Faltan los binarios de ${plataforma}-${arch} del motor de video: ${faltan.join(', ')}.`)
  const archivos = todos.filter(rel => !esNativoAjeno(rel, plataforma, arch))
  mkdirSync(destinoDir, { recursive: true })
  const temporal = join(destinoDir, `video-runtime-${plataforma}-${arch}.trpk.gz.parcial`)
  const hash = createHash('sha256')
  async function* contenido() {
    const emitir = (b) => { hash.update(b); return b }
    yield emitir(MAGIA)
    for (const rel of archivos) {
      const ruta = join(origen, ...rel.split('/'))
      const { mode, size } = lstatSync(ruta)
      const nombre = Buffer.from(rel, 'utf8')
      const cab = Buffer.alloc(4 + nombre.length + 12)
      cab.writeUInt32BE(nombre.length, 0)
      nombre.copy(cab, 4)
      cab.writeUInt32BE(mode & 0o777, 4 + nombre.length)
      cab.writeBigUInt64BE(BigInt(size), 8 + nombre.length)
      yield emitir(cab)
      if (size) yield emitir(readFileSync(ruta))
    }
    yield emitir(Buffer.alloc(4))
  }
  await pipeline(contenido, createGzip({ level: 9 }), createWriteStream(temporal))
  const digest = hash.digest('hex')
  const archivo = `video-runtime-${plataforma}-${arch}-${digest.slice(0, 16)}.trpk.gz`
  renameSync(temporal, join(destinoDir, archivo))
  const gz = readFileSync(join(destinoDir, archivo))
  const manifiesto = {
    formato: 1, hash: digest, archivo, archivos: archivos.length, bytes: gz.length,
    sha256: createHash('sha256').update(gz).digest('hex'), plataforma, arch
  }
  writeFileSync(join(destinoDir, MANIFIESTO), JSON.stringify(manifiesto, null, 2))
  return manifiesto
}

/** Reads exact byte counts from an async chunk iterator without re-copying big files chunk by chunk. */
class Lector {
  constructor(it) { this.it = it; this.trozos = []; this.largo = 0 }
  async tomar(n) {
    while (this.largo < n) {
      const { value, done } = await this.it.next()
      if (done) throw new Error('El paquete del motor de video está incompleto.')
      this.trozos.push(value)
      this.largo += value.length
    }
    const out = Buffer.allocUnsafe(n)
    let off = 0
    while (off < n) {
      const t = this.trozos[0]
      const k = Math.min(t.length, n - off)
      t.copy(out, off, 0, k)
      off += k
      if (k === t.length) this.trozos.shift(); else this.trozos[0] = t.subarray(k)
    }
    this.largo -= n
    return out
  }
}

/** Unpacks a .trpk.gz into `destino` (which must not exist yet), writing many files at once. */
export async function extraerRuntime({ archivo, destino, onProgreso = () => {}, paralelo = 24, esperados = null }) {
  const total = (await fs.stat(archivo)).size || 1
  const entrada = createReadStream(archivo, { highWaterMark: 1 << 20 })
  const gunzip = createGunzip()
  entrada.on('error', (e) => gunzip.destroy(e))
  entrada.pipe(gunzip)
  const lector = new Lector(gunzip[Symbol.asyncIterator]())
  let ultimo = -1
  const avisar = (fin = false) => {
    const porcentaje = fin ? 100 : Math.min(99, Math.floor((100 * entrada.bytesRead) / total))
    if (porcentaje !== ultimo) { ultimo = porcentaje; onProgreso({ fase: 'extrayendo', porcentaje }) }
  }
  const raiz = destino.endsWith(sep) ? destino : destino + sep
  const carpetas = new Set()
  const pendientes = new Set()
  let escritos = 0
  let fallo = null
  const escribir = async (ruta, datos, modo) => {
    const dir = dirname(ruta)
    if (!carpetas.has(dir)) { await fs.mkdir(dir, { recursive: true }); carpetas.add(dir) }
    await fs.writeFile(ruta, datos, { mode: modo || 0o644 })
  }
  try {
    if (!(await lector.tomar(MAGIA.length)).equals(MAGIA)) throw new Error('El paquete del motor de video no tiene el formato esperado.')
    await fs.mkdir(destino, { recursive: true })
    for (;;) {
      const largo = (await lector.tomar(4)).readUInt32BE(0)
      if (largo === 0) break
      const rel = (await lector.tomar(largo)).toString('utf8')
      const meta = await lector.tomar(12)
      const modo = meta.readUInt32BE(0)
      const tamano = Number(meta.readBigUInt64BE(4))
      const ruta = join(destino, ...rel.split('/'))
      if (!ruta.startsWith(raiz) || rel.split('/').includes('..')) throw new Error(`Ruta no válida en el paquete: ${rel}`)
      const datos = tamano ? await lector.tomar(tamano) : Buffer.alloc(0)
      escritos++
      const p = escribir(ruta, datos, modo).catch((e) => { fallo ||= e }).finally(() => pendientes.delete(p))
      pendientes.add(p)
      if (pendientes.size >= paralelo) await Promise.race(pendientes)
      if (fallo) throw fallo
      avisar()
    }
    await Promise.all(pendientes)
    if (fallo) throw fallo
    if (Number.isFinite(esperados) && escritos !== esperados) throw new Error(`El paquete del motor de video está incompleto (${escritos} de ${esperados} archivos).`)
    avisar(true)
  } finally {
    entrada.destroy()
    gunzip.destroy()
  }
}

// On Windows an antivirus scan can hold a just-written folder for a moment (EBUSY / EPERM): try again briefly.
async function renombrarConReintentos(de, a, intentos = 8) {
  for (let i = 0; ; i++) {
    try { return renameSync(de, a) } catch (e) {
      if (i >= intentos || !['EBUSY', 'EPERM', 'EACCES'].includes(e?.code)) throw e
      await new Promise((ok) => setTimeout(ok, 250 * (i + 1)))
    }
  }
}

/**
 * Keeps the packaged app's video runtime unpacked in `<baseDir>/<hash16>`. In development (no manifest next to the
 * app) it does nothing and the code keeps using resources/video-runtime.
 */
export function crearRuntimeVideo({
  resourcesPath = process.resourcesPath,
  baseDir = join(appDataDir(), 'runtime-video'),
  version = '',
  descargar,
  urlBase = process.env.TRAMA_VIDEO_RUNTIME_URL || ''
} = {}) {
  let manifiesto = null
  try { manifiesto = resourcesPath ? JSON.parse(readFileSync(join(resourcesPath, MANIFIESTO), 'utf8')) : null } catch {}
  const dirFinal = manifiesto ? join(baseDir, manifiesto.hash.slice(0, 16)) : null
  const estaListo = () => Boolean(dirFinal && existsSync(join(dirFinal, LISTO)))
  let promesa = null
  let progreso = null
  const oyentes = new Set()
  const avisar = (p) => { progreso = p; for (const o of oyentes) { try { o(p) } catch {} } }

  if (estaListo()) process.env.TRAMA_VIDEO_RUNTIME = dirFinal
  else if (dirFinal) {
    // After an update the new runtime may still be unpacking or waiting for a connection: the previous one keeps
    // rendering meanwhile and remains available to existing projects and active renders.
    const previo = runtimesListos().find((d) => d !== dirFinal)
    if (previo) process.env.TRAMA_VIDEO_RUNTIME = previo
  }

  function runtimesListos() {
    try {
      return readdirSync(baseDir)
        .filter((n) => /^[0-9a-f]{16}$/.test(n) && existsSync(join(baseDir, n, LISTO)))
        .map((n) => join(baseDir, n))
        .sort((a, b) => lstatSync(join(b, LISTO)).mtimeMs - lstatSync(join(a, LISTO)).mtimeMs)
    } catch { return [] }
  }

  function limpiarViejos() {
    for (const nombre of readdirSync(baseDir)) {
      if (nombre === manifiesto.hash.slice(0, 16)) continue
      // Keep extracted runtimes: existing projects and active renders may still reference their dependencies.
      if (!/^[0-9a-f]{16}\.parcial$/.test(nombre) && !/\.trpk\.gz(\.part)?$/.test(nombre)) continue
      const ruta = join(baseDir, nombre)
      try { if (!lstatSync(ruta).isSymbolicLink()) rmSync(ruta, { recursive: true, force: true }) } catch {}
    }
  }

  async function preparar() {
    mkdirSync(baseDir, { recursive: true })
    let archivo = join(resourcesPath, manifiesto.archivo)
    let descargado = false
    if (!existsSync(archivo)) {
      if (typeof descargar !== 'function') throw new Error('No hay forma de descargar el motor de video.')
      archivo = join(baseDir, manifiesto.archivo)
      const url = `${urlBase || `${RELEASES}/v${version}`}/${manifiesto.archivo}`
      await descargar(url, archivo, { sha256: manifiesto.sha256, onProgreso: (p) => avisar({ fase: 'descargando', bajados: p.bajados, total: p.total || manifiesto.bytes }) })
      descargado = true
    }
    const parcial = `${dirFinal}.parcial`
    rmSync(parcial, { recursive: true, force: true })
    avisar({ fase: 'extrayendo', porcentaje: 0 })
    await extraerRuntime({ archivo, destino: parcial, onProgreso: avisar, esperados: manifiesto.archivos })
    writeFileSync(join(parcial, LISTO), JSON.stringify({ hash: manifiesto.hash, archivos: manifiesto.archivos }))
    rmSync(dirFinal, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    await renombrarConReintentos(parcial, dirFinal)
    if (descargado) rmSync(archivo, { force: true })
    limpiarViejos()
    process.env.TRAMA_VIDEO_RUNTIME = dirFinal
    return dirFinal
  }

  return {
    necesario: Boolean(manifiesto),
    progreso: () => progreso,
    async estado() {
      if (!manifiesto) return { necesario: false, listo: true, dir: null, bytes: 0 }
      const listo = estaListo()
      return { necesario: true, listo, dir: listo ? dirFinal : null, bytes: manifiesto.bytes }
    },
    /** Unpacks (downloading first if needed) once; concurrent callers share the same run. */
    asegurar(onProgreso) {
      if (!manifiesto) return Promise.resolve(null)
      if (estaListo()) { process.env.TRAMA_VIDEO_RUNTIME = dirFinal; return Promise.resolve(dirFinal) }
      if (onProgreso) { oyentes.add(onProgreso); if (progreso) onProgreso(progreso) }
      promesa ||= preparar().finally(() => { promesa = null; progreso = null })
      return promesa.finally(() => onProgreso && oyentes.delete(onProgreso))
    }
  }
}
