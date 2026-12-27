// Independent TikTok accounts for the Modo Creador.
//
// Every account owns its niche, watchlist, metrics, trends, formulas, memory graph and Chrome session.
// The first account (`principal`) keeps living in data/creador itself, so data saved before multi-account
// support is never moved or rewritten; each extra account lives in data/creador/cuentas/<id>/.
//
// The account in use travels in an AsyncLocalStorage: a sync or a video that started with one account keeps
// writing to that account even if the user switches to another one halfway.
import { AsyncLocalStorage } from 'node:async_hooks'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { dirname, join } from 'node:path'
import { appDataDir } from '../plataforma.mjs'

export const CUENTA_PRINCIPAL = 'principal'
export const DEFAULT_CREADOR_DIR = join(appDataDir(), 'data', 'creador')

const contexto = new AsyncLocalStorage()

/** Shared Modo Creador folder (also the folder of the `principal` account). */
export function dirCreador(appSupport) {
  if (process.env.TRAMA_CREADOR_DIR) return process.env.TRAMA_CREADOR_DIR
  return appSupport ? join(appSupport, 'data', 'creador') : DEFAULT_CREADOR_DIR
}

const rutaRegistro = (appSupport) => join(dirCreador(appSupport), 'cuentas.json')
const rutaProyectos = (appSupport) => join(dirCreador(appSupport), 'proyectos-cuentas.json')

function leerJson(ruta, vacio) {
  if (!existsSync(ruta)) return vacio
  return JSON.parse(readFileSync(ruta, 'utf8')) ?? vacio
}

function escribirJson(ruta, datos) {
  mkdirSync(dirname(ruta), { recursive: true })
  const tmp = `${ruta}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(datos, null, 2), { mode: 0o600 })
  renameSync(tmp, ruta)
}

/** Registry of accounts. A damaged file throws instead of being silently replaced by an empty one. */
export function leerRegistroCuentas(appSupport) {
  const raw = leerJson(rutaRegistro(appSupport), {})
  const cuentas = Array.isArray(raw.cuentas) && raw.cuentas.length
    ? raw.cuentas.filter((c) => /^[a-z0-9_-]+$/.test(String(c?.id || '')))
    : [{ id: CUENTA_PRINCIPAL, puerto: 0 }]
  return { activa: cuentas.some((c) => c.id === raw.activa) ? raw.activa : cuentas[0].id, cuentas }
}

export const existeCuenta = (appSupport, id) => Boolean(id) && leerRegistroCuentas(appSupport).cuentas.some((c) => c.id === id)

/** Runs `fn` (and everything asynchronous it starts) as the given account. */
export const conCuentaCreador = (id, fn) => contexto.run(id, fn)

/** Account pinned by the current request, task or MCP process; null when nothing pinned one. */
export const cuentaEnContexto = () => contexto.getStore() || process.env.TRAMA_CREADOR_CUENTA || null

export const cuentaCreadorActual = (appSupport) => cuentaEnContexto() || leerRegistroCuentas(appSupport).activa

/** Folder with the data of the account in use. */
export function dirCuentaCreador(appSupport, id = cuentaCreadorActual(appSupport)) {
  return id === CUENTA_PRINCIPAL ? dirCreador(appSupport) : join(dirCreador(appSupport), 'cuentas', id)
}

/** Position of the account: gives each Chrome profile its own debugging port. */
export const desplazamientoPuerto = (appSupport) =>
  leerRegistroCuentas(appSupport).cuentas.find((c) => c.id === cuentaCreadorActual(appSupport))?.puerto || 0

export function crearCuentaCreador(appSupport) {
  const registro = leerRegistroCuentas(appSupport)
  const id = `tt_${Date.now().toString(36)}${randomBytes(3).toString('hex')}`
  const usados = new Set(registro.cuentas.map((c) => c.puerto || 0))
  let puerto = 1
  while (usados.has(puerto)) puerto++
  registro.cuentas.push({ id, puerto, creadaEn: new Date().toISOString() })
  mkdirSync(dirCuentaCreador(appSupport, id), { recursive: true })
  escribirJson(rutaRegistro(appSupport), registro)
  return id
}

export function activarCuentaCreador(appSupport, id) {
  const registro = leerRegistroCuentas(appSupport)
  if (!registro.cuentas.some((c) => c.id === id)) throw new Error('Esa cuenta ya no existe.')
  escribirJson(rutaRegistro(appSupport), { ...registro, activa: id })
}

/**
 * Forgets an account and deletes its data. `archivosPrincipal` are the files of the principal account, which
 * shares its folder with the common settings. There is always at least one account left.
 */
export function quitarCuentaCreador(appSupport, id, archivosPrincipal = []) {
  const registro = leerRegistroCuentas(appSupport)
  if (!registro.cuentas.some((c) => c.id === id)) throw new Error('Esa cuenta ya no existe.')
  if (registro.cuentas.length === 1) crearCuentaCreador(appSupport)
  const actual = leerRegistroCuentas(appSupport)
  const cuentas = actual.cuentas.filter((c) => c.id !== id)
  escribirJson(rutaRegistro(appSupport), { activa: actual.activa === id ? cuentas[0].id : actual.activa, cuentas })
  const borrar = id === CUENTA_PRINCIPAL ? archivosPrincipal : [dirCuentaCreador(appSupport, id)]
  for (const ruta of borrar) rmSync(ruta, { recursive: true, force: true, maxRetries: 3 })
}

const enUso = new Map()

/** Runs a long job (a whole video) that keeps the account in use from being removed until it ends. */
export async function usandoCuenta(appSupport, fn) {
  const id = cuentaCreadorActual(appSupport)
  enUso.set(id, (enUso.get(id) || 0) + 1)
  try { return await conCuentaCreador(id, fn) } finally { enUso.set(id, enUso.get(id) - 1) }
}
export const cuentaEnUso = (id) => (enUso.get(id) || 0) > 0

// ───────────────────────── Which account each video belongs to ─────────────────────────

const leerProyectos = (appSupport) => leerJson(rutaProyectos(appSupport), {})
const claveProyecto = (id) => String(id || '').replace(/[^a-zA-Z0-9_-]/g, '_')

export function asignarProyectoACuenta(appSupport, proyectoId, cuentaId = cuentaCreadorActual(appSupport)) {
  const clave = claveProyecto(proyectoId)
  if (!clave) return
  const proyectos = leerProyectos(appSupport)
  if (proyectos[clave] === cuentaId) return
  escribirJson(rutaProyectos(appSupport), { ...proyectos, [clave]: cuentaId })
}

/** Account explicitly recorded for a video, or null. */
export const cuentaAsignadaAProyecto = (appSupport, proyectoId) => leerProyectos(appSupport)[claveProyecto(proyectoId)] || null

/** Filter for "does this video belong to the account in use?". Older videos, with no record, are the principal's. */
export function filtroProyectosDeCuenta(appSupport) {
  const actual = cuentaCreadorActual(appSupport)
  const proyectos = leerProyectos(appSupport)
  return (proyectoId) => (proyectos[claveProyecto(proyectoId)] || CUENTA_PRINCIPAL) === actual
}

/** YouTube has a single channel: it informs the principal account (or the oldest one left). */
export const cuentaUsaYouTube = (appSupport) => leerRegistroCuentas(appSupport).cuentas[0].id === cuentaCreadorActual(appSupport)
