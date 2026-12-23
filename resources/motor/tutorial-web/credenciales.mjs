// Credenciales que el usuario le da a la IA para entrar a su propio sitio (p. ej. su panel de administración).
// Viven fuera del proyecto, en la carpeta de datos de la app, con permisos 600, una por proyecto de investigación.
// El guion nunca lleva los valores: lleva marcadores ({{usuario}}, {{clave}}) que el navegador cambia al escribir,
// y en el video el campo queda tapado con un cuadro negro.
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync, rmSync, readdirSync, statSync } from 'node:fs'
import { appDataDir } from '../plataforma.mjs'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'

const carpeta = () => join(appDataDir(), 'credenciales')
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

/**
 * Respaldo por origen (p. ej. http://localhost:3000): si este proyecto no guardó credenciales propias,
 * reutiliza las más recientes guardadas para el mismo sitio en otro proyecto del usuario.
 */
export function leerCredencialesPorSitio(url) {
  if (!url) return null
  let origen = null
  try { origen = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).origin.toLowerCase() } catch { return null }
  const dir = carpeta()
  if (!existsSync(dir)) return null
  const candidatos = []
  for (const nombre of readdirSync(dir)) {
    if (!/^[0-9a-f]{24}\.json$/i.test(nombre)) continue
    const ruta = join(dir, nombre)
    try {
      const datos = JSON.parse(readFileSync(ruta, 'utf8'))
      if (!datos?.usuario || !datos?.clave || !datos?.sitio) continue
      const sitioOrigen = new URL(/^https?:\/\//i.test(datos.sitio) ? datos.sitio : `https://${datos.sitio}`).origin.toLowerCase()
      if (sitioOrigen === origen) candidatos.push({ mtime: statSync(ruta).mtimeMs, datos })
    } catch {}
  }
  candidatos.sort((a, b) => b.mtime - a.mtime)
  return candidatos[0]?.datos || null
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

// Campos que el navegador usa tal cual: cambiar ahí el usuario rompe la ruta o el selector («/admin/resumen.php»).
const CAMPOS_TECNICOS = new Set(['url', 'sitio', 'selector', 'href', 'src', 'accion', 'rol'])
const CLAVES_TRIVIALES = new Set(['admin', 'administrador', 'administrator', 'root', 'user', 'usuario', 'demo', 'test', 'prueba', 'guest', 'invitado', 'password', 'clave'])
const literal = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const soloLetras = (v) => /^\p{L}+$/u.test(v)

/**
 * Los secretos que hay que buscar. `comun`: es una palabra corriente («admin»), que también aparece en rutas y frases
 * («administrador»); solo se oculta donde el texto la presenta como credencial («contraseña: admin»).
 */
function secretosDe(credenciales) {
  const { usuario, clave } = credenciales || {}
  return [
    { nombre: 'clave', v: clave, comun: CLAVES_TRIVIALES.has(String(clave ?? '').toLowerCase()) },
    { nombre: 'usuario', v: usuario, comun: soloLetras(String(usuario ?? '')) }
  ].filter(({ v }) => v && String(v).length >= 3).map((s) => ({ ...s, v: String(s.v) }))
}

const trasEtiqueta = (v) => new RegExp(`((?<!\\p{L})(?:usuario|user|correo|email|clave|contraseña|contrasena|password|pass)(?!\\p{L})[^\\p{L}\\p{N}\\n]{0,6}(?:es\\s+["'«\`]?)?)${literal(v)}(?![\\p{L}\\p{N}_/-])`, 'giu')

const ocultarEnTexto = (s, { v, comun }) => comun ? s.replace(trasEtiqueta(v), '$1[oculto]') : s.split(v).join('[oculto]')

/** Recorre los textos de un objeto y los cambia por lo que devuelva `fn(texto, campo)`. */
function transformarTextos(nodo, fn, campo = '') {
  if (typeof nodo === 'string') return fn(nodo, campo)
  if (Array.isArray(nodo)) { nodo.forEach((x, i) => { nodo[i] = transformarTextos(x, fn, campo) }); return nodo }
  if (nodo && typeof nodo === 'object') for (const k of Object.keys(nodo)) nodo[k] = transformarTextos(nodo[k], fn, k)
  return nodo
}

/**
 * Quita de un objeto (guion, escenas) los valores reales de las credenciales: en los pasos los cambia por su
 * marcador y en cualquier otro texto por «[oculto]». Las rutas y selectores conservan el usuario. Devuelve cuántos cambió.
 */
export function sanearCredenciales(objeto, credenciales) {
  const secretos = secretosDe(credenciales)
  if (!secretos.length) return 0
  let n = 0
  transformarTextos(objeto, (texto, campo) => {
    let s = texto
    for (const secreto of secretos) {
      const { nombre, v, comun } = secreto
      const antes = s
      if (campo === 'valor') s = comun ? (s === v ? `{{${nombre}}}` : s) : s.split(v).join(`{{${nombre}}}`)
      else if (CAMPOS_TECNICOS.has(campo)) { if (nombre === 'clave' && !comun && v !== credenciales.usuario) s = s.split(v).join('[oculto]') }
      else s = ocultarEnTexto(s, secreto)
      if (s !== antes) n++
    }
    return s
  })
  return n
}

/** El contenido de un archivo sin credenciales. Un JSON se limpia campo por campo para no romper sus rutas. */
export function sanearTexto(contenido, credenciales) {
  let datos = null
  try { datos = JSON.parse(contenido) } catch {}
  if (datos && typeof datos === 'object') return sanearCredenciales(datos, credenciales) ? JSON.stringify(datos, null, 2) : contenido
  const caja = { texto: contenido }
  sanearCredenciales(caja, credenciales)
  return caja.texto
}

/**
 * Repara guiones de versiones anteriores, que cambiaban por «[oculto]» el usuario también dentro de rutas y palabras
 * («/[oculto]/resumen.php», «[oculto]istrador»). Solo repone palabras corrientes, nunca una contraseña de verdad.
 */
export function restaurarOcultos(objeto, credenciales) {
  const secretos = secretosDe(credenciales)
  const usuario = secretos.find((s) => s.nombre === 'usuario')
  if (!usuario?.comun) return objeto
  const todoComun = secretos.every((s) => s.comun && s.v === usuario.v)
  return transformarTextos(objeto, (s, campo) => todoComun || CAMPOS_TECNICOS.has(campo) ? s.split('[oculto]').join(usuario.v) : s)
}

/** ¿El texto dice la contraseña? Una palabra corriente solo cuenta si se presenta como credencial. */
export function mencionaClave(texto, credenciales) {
  const clave = secretosDe(credenciales).find((s) => s.nombre === 'clave')
  return !!clave && ocultarEnTexto(String(texto || ''), clave) !== String(texto || '')
}
