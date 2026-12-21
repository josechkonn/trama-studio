/**
 * MCP `archivos-pc` de TRAMA Studio: le da a la IA ojos sobre los archivos del computador del usuario, con cualquier
 * motor (Claude, Codex, Antigravity). Además de archivos sueltos, investiga como lo haría un desarrollador: sus
 * proyectos de código, qué cambió en ellos, y lee o busca texto («hazme un video con lo nuevo de X»).
 * Sirve para lo que el usuario pide por nombre («usa a Bity, sus imágenes están en gifrey cat mascot»):
 * la IA busca la carpeta o los archivos, los mira y los trae al proyecto, en vez de adivinar rutas.
 *
 * Solo LEE el disco (excepto `copiar_a_proyecto`, que únicamente escribe dentro de la carpeta del proyecto,
 * `TRAMA_PROYECTO`). Rechaza ubicaciones sensibles (llaves, contraseñas, datos de otras apps) y nunca entra
 * en la instalación antigua de FOCAL Studio. JavaScript sin paquetes; habla MCP por stdio, un JSON por renglón.
 */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { promises as fs, existsSync } from 'node:fs'
import { homedir, platform } from 'node:os'
import { join, basename, resolve, dirname, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { servirMcp } from './mcp-stdio.mjs'
import { buscarTexto, leerTexto, novedadesProyecto, proyectosDeCodigo, real, rutaProhibida } from './investigar-pc.mjs'

const exec = promisify(execFile)
const IMAGEN = /\.(png|jpe?g|webp|gif|avif|bmp|tiff?|svg)$/i
const EXCLUIDAS = /(\/(FOCAL Studio|focal-studio|node_modules|\.git|\.Trash|\.cache|__pycache__)(\/|$))|(\/Library\/(Keychains|Cookies|Mail|Messages|Application Support\/(Google|Firefox|Arc|BraveSoftware|Microsoft Edge|com\.apple|1Password))(\/|$))|(\/\.(ssh|gnupg|aws|config\/gcloud)(\/|$))/i
const PROHIBIDAS = { test: rutaProhibida }

const norm = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '')

async function raices() {
  const r = [homedir()]
  if (platform() === 'darwin') {
    try {
      for (const v of await fs.readdir('/Volumes')) {
        const p = join('/Volumes', v)
        try { if ((await fs.lstat(p)).isSymbolicLink()) continue } catch {}
        r.push(p)
      }
    } catch {}
  }
  return r.filter(existsSync)
}

async function salida(cmd, args, timeout) {
  try { return (await exec(cmd, args, { timeout, maxBuffer: 16 * 1024 * 1024 })).stdout } catch (e) { return e.stdout || '' }
}

async function describir(p) {
  let st
  try { st = await fs.stat(p) } catch { return null }
  if (st.isDirectory()) {
    let nombres = []
    try { nombres = await fs.readdir(p) } catch {}
    const imgs = nombres.filter((n) => IMAGEN.test(n))
    return { ruta: p, tipo: 'carpeta', imagenes: imgs.length, entradas: nombres.length, muestra: imgs.slice(0, 12) }
  }
  return { ruta: p, tipo: IMAGEN.test(p) ? 'imagen' : 'archivo', bytes: st.size, modificado: new Date(st.mtimeMs).toISOString().slice(0, 10) }
}

async function buscar({ consulta, tipo = 'cualquiera', limite = 25, carpeta }) {
  const palabras = String(consulta || '').toLowerCase().split(/[^a-z0-9áéíóúñ]+/).filter((w) => w.length > 1)
  if (!palabras.length) throw new Error('Falta qué buscar.')
  const objetivo = palabras.map(norm)
  const guia = [...palabras].sort((a, b) => b.length - a.length)[0]
  const hallados = new Set()
  const bases = carpeta ? [resolve(carpeta)] : await raices()

  if (platform() === 'darwin') {
    for (const w of [guia, ...palabras.filter((p) => p !== guia).slice(0, 2)]) {
      const consultaSpot = `kMDItemFSName == "*${w}*"c`
      const out = await salida('mdfind', carpeta ? ['-onlyin', resolve(carpeta), consultaSpot] : [consultaSpot], 4000)
      for (const l of out.split('\n')) if (l.trim()) hallados.add(l.trim())
    }
  }
  for (const b of bases) {
    const out = await salida('find', [b, '-maxdepth', '7', '(', '-name', 'node_modules', '-o', '-name', '.git', '-o', '-name', 'Library', '-o', '-name', 'FOCAL Studio', ')', '-prune', '-o', '-iname', `*${guia}*`, '-print'], 9000)
    for (const l of out.split('\n')) if (l.trim()) hallados.add(l.trim())
  }

  const candidatos = []
  for (const p of hallados) {
    if (EXCLUIDAS.test(p) || PROHIBIDAS.test(p) || !existsSync(p)) continue
    const n = norm(p)
    const coincide = objetivo.filter((t) => n.includes(t)).length
    if (coincide < Math.min(objetivo.length, 2) && coincide < objetivo.length) continue
    candidatos.push({ p, coincide, enNombre: objetivo.filter((t) => norm(basename(p)).includes(t)).length })
  }
  candidatos.sort((a, b) => b.enNombre - a.enNombre || b.coincide - a.coincide || a.p.length - b.p.length)

  const salidaFinal = []
  for (const c of candidatos) {
    if (salidaFinal.length >= Math.min(limite, 60)) break
    const d = await describir(c.p)
    if (!d) continue
    if (tipo === 'carpeta' && d.tipo !== 'carpeta') continue
    if (tipo === 'imagen' && d.tipo !== 'imagen') continue
    salidaFinal.push(d)
  }
  // Carpetas con imágenes primero: casi siempre lo que se busca.
  salidaFinal.sort((a, b) => (b.imagenes || 0) > 0 && !(a.imagenes > 0) ? 1 : (a.imagenes > 0 && !(b.imagenes > 0) ? -1 : 0))
  if (!salidaFinal.length) return `No encontré nada que coincida con «${consulta}». Prueba con otra palabra del nombre o con \`carpeta\` para acotar la búsqueda.`
  return salidaFinal.map((d) => d.tipo === 'carpeta'
    ? `📁 ${d.ruta}  (${d.imagenes} imágenes de ${d.entradas} elementos${d.muestra.length ? `; p. ej. ${d.muestra.join(', ')}` : ''})`
    : `${d.tipo === 'imagen' ? '🖼' : '📄'} ${d.ruta}  (${Math.round(d.bytes / 1024)} KB, ${d.modificado})`).join('\n')
}

async function listar({ ruta, solo_imagenes = false }) {
  const p = await real(ruta)
  if (EXCLUIDAS.test(p + '/')) throw new Error('Esa ubicación no se puede leer.')
  const nombres = (await fs.readdir(p, { withFileTypes: true })).filter((e) => !e.name.startsWith('.'))
  const filas = []
  for (const e of nombres.slice(0, 300)) {
    if (solo_imagenes && !(e.isFile() && IMAGEN.test(e.name))) continue
    let kb = ''
    if (e.isFile()) { try { kb = ` (${Math.round((await fs.stat(join(p, e.name))).size / 1024)} KB)` } catch {} }
    filas.push(`${e.isDirectory() ? '📁' : IMAGEN.test(e.name) ? '🖼' : '📄'} ${e.name}${kb}`)
  }
  return `${p}\n${filas.join('\n') || '(vacía)'}${nombres.length > 300 ? `\n… y ${nombres.length - 300} más` : ''}`
}

async function copiar({ origen, destino }, PROYECTO) {
  if (!PROYECTO) throw new Error('No hay carpeta de proyecto a la que copiar.')
  let o
  try { o = await real(origen) } catch (e) { throw new Error(/no se puede/.test(e.message) ? 'Ese origen no se puede copiar.' : e.message) }
  if (EXCLUIDAS.test(o)) throw new Error('Ese origen no se puede copiar.')
  const d = resolve(PROYECTO, destino || basename(o))
  if (d !== PROYECTO && !d.startsWith(PROYECTO + sep)) throw new Error('El destino debe estar dentro de la carpeta del proyecto.')
  // The deepest existing folder of the destination, links resolved, must still be inside the project.
  const raizReal = await fs.realpath(PROYECTO).catch(() => PROYECTO)
  let existente = dirname(d)
  while (!existsSync(existente) && existente !== dirname(existente)) existente = dirname(existente)
  const padreReal = await fs.realpath(existente)
  if (padreReal !== raizReal && !padreReal.startsWith(raizReal + sep)) throw new Error('El destino debe estar dentro de la carpeta del proyecto.')
  // A destination that is already a link would make the copy write wherever it points.
  if (await fs.lstat(d).then((x) => x.isSymbolicLink(), () => false)) throw new Error('El destino debe estar dentro de la carpeta del proyecto.')
  const st = await fs.stat(o)
  await fs.mkdir(st.isDirectory() ? d : dirname(d), { recursive: true })
  if (st.isDirectory()) {
    // Links inside a copied folder are left out: they could point at anything on the disk.
    await fs.cp(o, d, { recursive: true, filter: async (s) => !EXCLUIDAS.test(s) && !PROHIBIDAS.test(s) && !(await fs.lstat(s)).isSymbolicLink() })
  } else {
    await fs.copyFile(o, d)
  }
  return `Copiado a ${d}`
}

const HERRAMIENTAS = [
  {
    name: 'buscar_archivos',
    description: 'Busca archivos o carpetas por nombre en el computador del usuario (su carpeta personal y los discos externos). Úsala cuando el usuario pida algo que está en su equipo —un personaje o mascota, un logo, fotos, un modelo— y no sepas la ruta: «gifrey cat mascot», «Bity», «logo». Devuelve rutas absolutas; las carpetas dicen cuántas imágenes tienen y dan ejemplos de nombres. Acepta varias palabras del nombre; no distingue mayúsculas, espacios, guiones ni acentos.',
    inputSchema: { type: 'object', properties: { consulta: { type: 'string', description: 'Palabras del nombre buscado, tal como las dijo el usuario' }, tipo: { type: 'string', enum: ['cualquiera', 'carpeta', 'imagen'], description: 'Limita el resultado' }, carpeta: { type: 'string', description: 'Opcional: busca solo dentro de esta ruta absoluta' }, limite: { type: 'number' } }, required: ['consulta'] }
  },
  {
    name: 'listar_carpeta',
    description: 'Lista el contenido de una carpeta del computador del usuario (nombre y tamaño). Úsala para ver qué imágenes o poses tiene una carpeta antes de copiarlas.',
    inputSchema: { type: 'object', properties: { ruta: { type: 'string', description: 'Ruta absoluta' }, solo_imagenes: { type: 'boolean' } }, required: ['ruta'] }
  },
  {
    name: 'copiar_a_proyecto',
    description: 'Copia un archivo o una carpeta del computador del usuario a la carpeta del proyecto actual (p. ej. destino «public/character»). Es lo único que escribe, y solo dentro del proyecto.',
    inputSchema: { type: 'object', properties: { origen: { type: 'string', description: 'Ruta absoluta del archivo o carpeta' }, destino: { type: 'string', description: 'Ruta relativa dentro del proyecto' } }, required: ['origen'] }
  }
]

HERRAMIENTAS.push(
  {
    name: 'proyectos_de_codigo',
    description: 'Lista los proyectos de código del usuario (carpetas con historial git) en su carpeta personal y discos, del más reciente al más antiguo, con su descripción. Úsala SIEMPRE que el usuario hable de algo suyo («mi app», «lo nuevo de X», «el proyecto Y») antes de preguntarle: así sabes de qué habla.',
    inputSchema: { type: 'object', properties: { consulta: { type: 'string', description: 'Palabras del nombre o de lo que hace; vacío para ver todos' }, raices: { type: 'array', items: { type: 'string' }, description: 'Opcional: carpetas donde buscar' } } }
  },
  {
    name: 'novedades_proyecto',
    description: 'Qué cambió en un proyecto de código: los cambios guardados desde una fecha (con los archivos que tocan), las versiones y el trabajo sin guardar. Es la base de un video sobre «lo nuevo». Luego lee los archivos que importen para entender qué hace cada cambio y cuéntalo en palabras de cualquiera.',
    inputSchema: { type: 'object', properties: { ruta: { type: 'string', description: 'Ruta absoluta del proyecto' }, desde: { type: 'string', description: 'Fecha (2026-11-01) o «30 days ago». Por defecto, 30 días.' }, max: { type: 'number' } }, required: ['ruta'] }
  },
  {
    name: 'leer_archivo',
    description: 'Lee un archivo de texto del computador del usuario (código, notas, README, guiones), por tramos de líneas. No lee llaves, contraseñas ni datos de otras apps.',
    inputSchema: { type: 'object', properties: { ruta: { type: 'string', description: 'Ruta absoluta' }, desde: { type: 'number', description: 'Primera línea (1 por defecto)' }, lineas: { type: 'number', description: 'Cuántas (400 por defecto)' } }, required: ['ruta'] }
  },
  {
    name: 'buscar_texto',
    description: 'Busca un texto dentro de los archivos de una carpeta (sin dependencias ni archivos binarios) y devuelve archivo, línea y contenido.',
    inputSchema: { type: 'object', properties: { carpeta: { type: 'string', description: 'Ruta absoluta' }, texto: { type: 'string' }, max: { type: 'number' } }, required: ['carpeta', 'texto'] }
  }
)

/** Tool handlers bound to one project folder (the only place `copiar_a_proyecto` writes to). */
export function crearManejadorArchivos({ proyecto } = {}) {
  const PROYECTO = proyecto ? resolve(proyecto) : null
  const llamadas = { buscar_archivos: buscar, listar_carpeta: listar, copiar_a_proyecto: (a) => copiar(a, PROYECTO), proyectos_de_codigo: proyectosDeCodigo, novedades_proyecto: novedadesProyecto, leer_archivo: leerTexto, buscar_texto: buscarTexto }
  return { tools: HERRAMIENTAS, call: async (nombre, args) => { const f = llamadas[nombre]; if (!f) throw new Error(`No existe la herramienta ${nombre}`); return f(args || {}) } }
}

/** The MCP server entry every engine receives (same shape as the other TRAMA MCP servers). */
export function mcpArchivos({ proyecto } = {}) {
  let script = fileURLToPath(import.meta.url)
  if (script.includes('app.asar' + '/') && !script.includes('app.asar.unpacked')) script = script.replace('app.asar' + '/', 'app.asar.unpacked/')
  return [{ name: 'archivos-pc', command: process.execPath, args: [script], env: { ELECTRON_RUN_AS_NODE: '1', ...(proyecto ? { TRAMA_PROYECTO: String(proyecto) } : {}) } }]
}

const esPrincipal = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (esPrincipal) servirMcp({ nombre: 'archivos-pc', manejador: crearManejadorArchivos({ proyecto: process.env.TRAMA_PROYECTO }) })
