// One list of styles for the whole app: factory ones, packages of the user and visual looks. The picker, the scene
// assignment and the fusion read from here and never need to know where a style came from.
import { existsSync, promises as fs } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { estiloDeMotor } from '../interfaz/capacidades.mjs'
import { CARPETA_ESTILOS_USUARIO, listarEstilosUsuario } from '../estilos-paquete.mjs'
import { listarEstilos } from '../estilos-propios.mjs'
import { fueraDelAsar } from '../plataforma.mjs'
import { completarContrato, validarMcps } from './contrato.mjs'
import { refPaquete, refVisual } from './proyecto.mjs'
import { puedeCombinarse } from '../fusion/adaptadores/index.mjs'

// Outside the app's archive: ffmpeg and the authors open these files with their own programs.
export const DIR_NATIVOS = fueraDelAsar(resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'estilos-nativos'))

const json = async (ruta) => { try { return JSON.parse(await fs.readFile(ruta, 'utf8')) } catch { return null } }

async function muestrasDe(dir) {
  try { return (await fs.readdir(join(dir, 'muestras'))).filter((n) => /\.mp4$/i.test(n)).sort().map((n) => join(dir, 'muestras', n)) } catch { return [] }
}

async function deCarpeta(dir, manifest, { ref, clase, motor }) {
  const m = completarContrato(manifest)
  const mcps = await json(join(dir, 'mcps.json'))
  return {
    ref, id: m.id, clase, motor, motorBase: m.motorBase, nombre: m.nombre, descripcion: m.descripcion, version: m.version, categoria: m.categoria,
    palabrasClave: m.palabrasClave, estado: m.estado, identidad: m.identidad, ficha: m.ficha, capacidades: m.capacidades, skills: m.skills || [],
    ...(m.reglas?.formatos ? { formatos: m.reglas.formatos } : {}),
    ...(m.produccion ? { produccion: m.produccion } : {}), ...(m.verificacion ? { verificacion: m.verificacion } : {}),
    mcps: mcps ? validarMcps(mcps).mcps : [], muestras: await muestrasDe(dir), carpeta: dir, actualizado: m.actualizado
  }
}

/** Every style, factory ones first. `motor` is the built-in engine that makes it (a VideoStyleId). */
export async function listarCatalogo(ws, { dirNativos = DIR_NATIVOS } = {}) {
  const nativos = []
  for (const n of (await fs.readdir(dirNativos).catch(() => [])).sort()) {
    const dir = join(dirNativos, n), m = await json(join(dir, 'manifest.json'))
    if (m) nativos.push(await deCarpeta(dir, m, { ref: m.id, clase: 'fabrica', motor: m.id }))
  }
  const paquetes = []
  for (const m of await listarEstilosUsuario(ws)) {
    if (m.activo === false) continue
    const dir = join(ws, CARPETA_ESTILOS_USUARIO, m.id)
    // `capacidades` in this list is what the studio shows; the contract's own ones come from the manifest.
    const crudo = await json(join(dir, 'manifest.json'))
    if (crudo) paquetes.push(await deCarpeta(dir, crudo, { ref: refPaquete(m.id), clase: 'paquete', motor: estiloDeMotor(m.motorBase) || 'libre' }))
  }
  const flujo = nativos.find((e) => e.id === 'motion-flujo')
  const visuales = (await listarEstilos(ws).catch(() => [])).map((e) => ({
    ref: refVisual(e.id), id: e.id, clase: 'visual', motor: 'motion-flujo', motorBase: 'flujo', nombre: e.nombre, descripcion: e.descripcion, version: String(e.version || 1),
    categoria: 'motion', palabrasClave: [], estado: e.estado === 'guardado' ? 'verificado' : 'borrador',
    identidad: { fondo: e.paleta?.fondo, texto: e.paleta?.texto, acento: e.paleta?.acento, tipografia: e.identidad?.tipografiaTitulos || e.identidad?.tipografia },
    ficha: { paraQue: e.descripcion, domina: flujo?.ficha?.domina || [], evita: flujo?.ficha?.evita || '' }, capacidades: flujo?.capacidades || [], skills: flujo?.skills || [], mcps: flujo?.mcps || [], muestras: [], actualizado: e.actualizado
  }))
  return [...nativos, ...paquetes, ...visuales].map((e) => ({ ...e, combinable: puedeCombinarse(e) }))
}

/** The active styles of a project, in order, with everything the catalogue knows. Missing ones come back in `faltan`. */
export async function resolverEstilos(ws, activos, opciones) {
  const catalogo = await listarCatalogo(ws, opciones)
  const estilos = [], faltan = []
  for (const a of activos || []) {
    const e = catalogo.find((x) => x.ref === a.id)
    if (e) estilos.push(e)
    else faltan.push(a.id)
  }
  return { estilos, faltan, catalogo }
}

const rutaFijado = (dirProyecto, id, version) => join(dirProyecto, 'estilos-fijados', `${id}@${String(version).replace(/[^\w.-]/g, '_')}`, CARPETA_ESTILOS_USUARIO, id)
/** The copy of a style this project already works with, or null. */
export const paqueteFijado = (dirProyecto, id, version) => { const r = rutaFijado(dirProyecto, id, version); return existsSync(join(r, 'manifest.json')) ? r : null }

/**
 * Freezes a package inside the project, so editing the style later never changes a video already started.
 * Returns the folder to use for it.
 */
export async function fijarPaquete(dirProyecto, estilo) {
  if (estilo.clase !== 'paquete') return estilo.carpeta
  // Same layout as the workspace, so the code that reads a style by workspace and id reads this frozen copy.
  const destino = rutaFijado(dirProyecto, estilo.id, estilo.version)
  if (!existsSync(destino)) {
    const tmp = `${destino}.${process.pid}.tmp`
    await fs.rm(tmp, { recursive: true, force: true })
    await fs.mkdir(dirname(destino), { recursive: true })
    await fs.cp(estilo.carpeta, tmp, { recursive: true, dereference: true })
    await fs.rename(tmp, destino)
  }
  return destino
}
