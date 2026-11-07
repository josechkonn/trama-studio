// Credenciales que el usuario le da a la IA para entrar a su propio sitio (p. ej. su panel de administración).
// Viven fuera del proyecto, en la carpeta de datos de la app, con permisos 600, una por proyecto de investigación.
// El guion nunca lleva los valores: lleva marcadores ({{usuario}}, {{clave}}) que el navegador cambia al escribir,
// y en el video el campo queda tapado con un cuadro negro.
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'

const carpeta = () => join(process.platform === 'darwin' ? join(homedir(), 'Library', 'Application Support', 'TRAMA Studio') : join(homedir(), '.trama-studio'), 'credenciales')
const archivo = (proyecto) => join(carpeta(), createHash('sha256').update(resolve(String(proyecto))).digest('hex').slice(0, 24) + '.json')

/** Nombres aceptados de cada marcador: {{usuario}} {{correo}} {{clave}} {{contraseña}} {{password}}. */
const ALIAS = { usuario: 'usuario', user: 'usuario', correo: 'usuario', email: 'usuario', clave: 'clave', contrasena: 'clave', 'contraseña': 'clave', password: 'clave', pass: 'clave' }
const MARCADOR = /\{\{\s*([a-zñ]+)\s*\}\}/gi

export function guardarCredenciales(proyecto, { usuario, clave, sitio } = {}) {
  if (!proyecto) throw new Error('No hay proyecto al que asociar las credenciales.')
  if (!usuario && !clave) throw new Error('Faltan el usuario o la contraseña.')
  mkdirSync(carpeta(), { recursive: true, mode: 0o700 })
  const previas = leerCredenciales(proyecto) || {}
  const datos = { ...previas, ...(usuario ? { usuario: String(usuario) } : {}), ...(clave ? { clave: String(clave) } : {}), ...(sitio ? { sitio: String(sitio) } : {}) }
  const ruta = archivo(proyecto)
  writeFileSync(ruta, JSON.stringify(datos), { mode: 0o600 })
  chmodSync(ruta, 0o600)
  return datos
}

export function leerCredenciales(proyecto) {
  if (!proyecto) return null
  const ruta = archivo(proyecto)
  if (!existsSync(ruta)) return null
  try { return JSON.parse(readFileSync(ruta, 'utf8')) } catch { return null }
}

export function borrarCredenciales(proyecto) { rmSync(archivo(proyecto), { force: true }) }

export const tieneMarcador = (valor) => typeof valor === 'string' && /\{\{\s*[a-zñ]+\s*\}\}/i.test(valor)

/** Cambia los marcadores por los valores guardados. Un marcador sin valor guardado es un error claro. */
export function resolverMarcadores(valor, credenciales) {
  if (!tieneMarcador(valor)) return valor
  return valor.replace(MARCADOR, (_, nombre) => {
    const clave = ALIAS[nombre.toLowerCase().normalize('NFC')] || ALIAS[nombre.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')]
    const v = clave && credenciales?.[clave]
    if (!v) throw new Error(`El paso usa {{${nombre}}} pero no hay credenciales guardadas para este proyecto (guardar_credenciales).`)
    return v
  })
}

/**
 * Quita de un objeto (guion, escenas) los valores reales de las credenciales: en los pasos los cambia por su
 * marcador y en cualquier otro texto por «[oculto]». Devuelve cuántos encontró.
 */
export function sanearCredenciales(objeto, credenciales) {
  const secretos = [['clave', credenciales?.clave], ['usuario', credenciales?.usuario]].filter(([, v]) => v && String(v).length >= 3)
  if (!secretos.length) return 0
  let n = 0
  const visitar = (nodo, esValorDePaso) => {
    if (Array.isArray(nodo)) return nodo.map((x) => visitar(x, false))
    if (nodo && typeof nodo === 'object') {
      for (const k of Object.keys(nodo)) nodo[k] = visitar(nodo[k], k === 'valor')
      return nodo
    }
    if (typeof nodo !== 'string') return nodo
    let s = nodo
    for (const [nombre, v] of secretos) {
      if (!s.includes(v)) continue
      n++
      s = s.split(v).join(esValorDePaso ? `{{${nombre}}}` : '[oculto]')
    }
    return s
  }
  visitar(objeto, false)
  return n
}
