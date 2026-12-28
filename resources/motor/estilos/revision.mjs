// What must never travel in a style, and what would stop it from working on another video or another computer.
import { execFile } from 'node:child_process'
import { builtinModules } from 'node:module'
import fs from 'node:fs/promises'
import { basename, dirname, extname, join, relative } from 'node:path'
import { promisify } from 'node:util'
import { MCPS_TRAMA, validarMcps } from './contrato.mjs'

const exec = promisify(execFile)
const TEXTO = new Set(['.md', '.txt', '.json', '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.py', '.sh', '.html', '.css', '.svg', '.glsl', '.frag', '.vert', '.toml', '.yaml', '.yml', '.env', '.ini', '.cfg', '.csv', ''])
const CLAVES = [
  /\bsk-[A-Za-z0-9_-]{20,}/, /\bAIza[0-9A-Za-z_-]{35}/, /\bgh[pousr]_[A-Za-z0-9]{30,}/, /\bgithub_pat_[A-Za-z0-9_]{30,}/, /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
  /\bAKIA[0-9A-Z]{16}\b/, /\bya29\.[A-Za-z0-9_-]{20,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/, /\bBearer\s+[A-Za-z0-9._-]{24,}/,
  /(?:api[_-]?key|secret|token|password|contrase(?:ñ|n)a|clave)["']?\s*[:=]\s*["'][^"'\s$<{]{16,}["']/i
]
const PERSONAL = /(?:\/Users\/[^/\s"'`]+|\/home\/[^/\s"'`]+|\/Volumes\/[^/\s"'`]+|\b[A-Z]:\\+Users\\+[^\\\s"'`]+)/

export async function archivosDe(dir, base = dir) {
  const r = []
  for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const p = join(dir, e.name)
    if (e.isDirectory()) r.push(...await archivosDe(p, base))
    else if (e.isFile()) r.push(relative(base, p).replace(/\\/g, '/'))
  }
  return r.sort()
}

export const buscarClave = (texto) => CLAVES.some((c) => c.test(texto))

const raizDeModulo = (m) => (m.startsWith('@') ? m.split('/').slice(0, 2).join('/') : m.split('/')[0])
const NODE = new Set(builtinModules)

/** Modules a set of files needs that are neither theirs nor part of what TRAMA ships. */
async function dependenciasQueFaltan(dir, rutas, textos, { modulosNode, python }) {
  const faltan = new Set(), dePython = new Set()
  const propios = new Set(rutas.flatMap((r) => [basename(r, extname(r)), ...dirname(r).split('/')]))
  for (const r of rutas) {
    const t = textos.get(r)
    if (!t) continue
    if (/\.(?:[mc]?js|jsx|tsx?)$/.test(r)) {
      for (const m of t.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\(\s*)["']([^"'\n]+)["']/g)) {
        if (/^(?:[./]|node:|https?:|data:|#)/.test(m[1])) continue
        const raiz = raizDeModulo(m[1])
        if (!NODE.has(raiz) && !modulosNode.has(raiz)) faltan.add(raiz)
      }
    } else if (r.endsWith('.py')) {
      for (const m of t.matchAll(/^[ \t]*(?:from[ \t]+([A-Za-z_]\w*)[\w.]*[ \t]+import|import[ \t]+([^\n#]+))/gm)) {
        for (const n of (m[1] || m[2]).split(',')) { const raiz = n.trim().split(/[.\s]/)[0]; if (/^[A-Za-z_]\w*$/.test(raiz) && !propios.has(raiz)) dePython.add(raiz) }
      }
    }
  }
  if (dePython.size && python) {
    const codigo = 'import importlib.util,json,sys\nprint(json.dumps([m for m in sys.argv[1:] if importlib.util.find_spec(m) is None]))'
    try { for (const m of JSON.parse((await exec(python, ['-I', '-c', codigo, ...dePython], { timeout: 30000 })).stdout)) faltan.add(m) } catch {}
  }
  return [...faltan]
}

/**
 * @returns {{claves: string[], problemas: string[]}} `claves` blocks saving; `problemas` go back to whoever wrote the package
 */
export async function revisarPaquete(dir, { usados = {}, modulosNode = new Set(), python = null, teniaCodigo = false } = {}) {
  const rutas = await archivosDe(dir), textos = new Map(), claves = [], problemas = []
  for (const r of rutas) {
    if (!TEXTO.has(extname(r).toLowerCase())) continue
    const t = await fs.readFile(join(dir, r), 'utf8')
    textos.set(r, t)
    if (buscarClave(t)) claves.push(r)
    const p = PERSONAL.exec(t)
    if (p) problemas.push(`${r} apunta a una carpeta de este equipo (${p[0]}…): recíbela como parámetro o usa una ruta relativa.`)
  }
  for (const r of rutas) if (/(^|\/)\.env(\.|$)|\.(?:pem|key|p12)$/i.test(r) && !claves.includes(r)) claves.push(r)
  const faltan = await dependenciasQueFaltan(dir, rutas, textos, { modulosNode, python })
  if (faltan.length) problemas.push(`El código necesita ${faltan.join(', ')} y TRAMA no lo trae: usa otra cosa o incluye el código en el paquete.`)
  if (teniaCodigo && !rutas.some((r) => /^(?:scripts|plantillas)\/.+\.(?:[mc]?js|jsx|tsx?|py|sh|html)$/.test(r))) problemas.push('El video se hizo con código propio y el paquete no lo incluye en scripts/ ni plantillas/.')
  for (const r of rutas) if (/\.(?:mp4|mov|webm|wav|mp3|m4a)$/i.test(r) && !r.startsWith('recursos/') && !r.startsWith('muestras/')) problemas.push(`${r} es material de este video, no del estilo.`)

  let declarados = []
  if (textos.has('mcps.json')) { try { declarados = validarMcps(JSON.parse(textos.get('mcps.json'))).mcps.map((m) => m.id) } catch {} }
  const md = textos.get('SKILL.md') || ''
  // Only the servers the style itself talks about: the ones TRAMA gives to every project need no declaration.
  const citados = [...MCPS_TRAMA, ...(usados.mcps || [])].filter((id) => !['archivos-pc', 'omni'].includes(id) && new RegExp(`(?<![\\w-])${id.replace(/[^\w-]/g, '')}(?![\\w-])`).test(md))
  const sinDeclarar = [...new Set(citados)].filter((id) => !declarados.includes(id))
  if (sinDeclarar.length) problemas.push(`SKILL.md usa ${sinDeclarar.join(', ')} y mcps.json no lo declara.`)
  return { claves, problemas, rutas }
}
