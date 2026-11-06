/**
 * MCP `archivos-pc` de TRAMA Studio: le da a la IA ojos sobre los archivos del computador del usuario.
 * Sirve para lo que el usuario pide por nombre («usa a Bity, sus imágenes están en gifrey cat mascot»):
 * la IA busca la carpeta o los archivos, los mira y los trae al proyecto, en vez de adivinar rutas.
 *
 * Solo LEE el disco (excepto `copiar_a_proyecto`, que únicamente escribe dentro de la carpeta del proyecto,
 * `TRAMA_PROYECTO`). Rechaza ubicaciones sensibles (llaves, contraseñas, datos de otras apps) y nunca entra
 * en la instalación antigua de FOCAL Studio. JavaScript sin paquetes; habla MCP por stdio, un JSON por renglón.
 */
import { createInterface } from 'node:readline'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { promises as fs, existsSync } from 'node:fs'
import { homedir, platform } from 'node:os'
import { join, basename, extname, resolve, dirname, sep } from 'node:path'

const exec = promisify(execFile)
const PROYECTO = process.env.TRAMA_PROYECTO ? resolve(process.env.TRAMA_PROYECTO) : null
const IMAGEN = /\.(png|jpe?g|webp|gif|avif|bmp|tiff?|svg)$/i
const EXCLUIDAS = /(\/(FOCAL Studio|focal-studio|node_modules|\.git|\.Trash|\.cache|__pycache__)(\/|$))|(\/Library\/(Keychains|Cookies|Mail|Messages|Application Support\/(Google|Firefox|Arc|BraveSoftware|Microsoft Edge|com\.apple|1Password))(\/|$))|(\/\.(ssh|gnupg|aws|config\/gcloud)(\/|$))/i
const PROHIBIDAS = /(\/\.ssh|\/\.gnupg|\/\.aws|\/Library\/Keychains|\/Library\/Cookies|\/Library\/Messages|\/Library\/Mail)(\/|$)|(^|\/)(id_rsa|id_ed25519)[^/]*$|\.(pem|key|keychain|p12)$/i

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
  const p = resolve(ruta || '')
  if (EXCLUIDAS.test(p + '/') || PROHIBIDAS.test(p)) throw new Error('Esa ubicación no se puede leer.')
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

async function copiar({ origen, destino }) {
  if (!PROYECTO) throw new Error('No hay carpeta de proyecto a la que copiar.')
  const o = resolve(origen || '')
  if (EXCLUIDAS.test(o) || PROHIBIDAS.test(o)) throw new Error('Ese origen no se puede copiar.')
  if (!existsSync(o)) throw new Error(`No existe: ${o}`)
  const d = resolve(PROYECTO, destino || basename(o))
  if (d !== PROYECTO && !d.startsWith(PROYECTO + sep)) throw new Error('El destino debe estar dentro de la carpeta del proyecto.')
  const st = await fs.stat(o)
  await fs.mkdir(st.isDirectory() ? d : dirname(d), { recursive: true })
  if (st.isDirectory()) {
    await fs.cp(o, d, { recursive: true, filter: (s) => !EXCLUIDAS.test(s) && !PROHIBIDAS.test(s) })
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

const LLAMADAS = { buscar_archivos: buscar, listar_carpeta: listar, copiar_a_proyecto: copiar }

function responder(id, result) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n') }
function fallar(id, code, message) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n') }

createInterface({ input: process.stdin }).on('line', async (linea) => {
  let m
  try { m = JSON.parse(linea) } catch { return }
  if (m.id === undefined) return
  try {
    if (m.method === 'initialize') {
      return responder(m.id, { protocolVersion: m.params?.protocolVersion || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'archivos-pc', version: '1.0.0' } })
    }
    if (m.method === 'ping') return responder(m.id, {})
    if (m.method === 'tools/list') return responder(m.id, { tools: HERRAMIENTAS })
    if (m.method === 'tools/call') {
      const f = LLAMADAS[m.params?.name]
      if (!f) return fallar(m.id, -32602, `No existe la herramienta ${m.params?.name}`)
      try {
        const texto = await f(m.params.arguments || {})
        return responder(m.id, { content: [{ type: 'text', text: texto }] })
      } catch (e) {
        return responder(m.id, { content: [{ type: 'text', text: `Error: ${e.message}` }], isError: true })
      }
    }
    fallar(m.id, -32601, `Método no soportado: ${m.method}`)
  } catch (e) {
    fallar(m.id, -32603, e.message)
  }
})
