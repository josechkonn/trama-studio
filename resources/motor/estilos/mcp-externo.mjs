// Stands between the AI and an external MCP server (stdio). Checks the permission again, starts the server with only its
// own keys, shows only the declared tools and hides the keys in everything that comes back.
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { crearAlmacenMcp } from './mcps.mjs'

const NECESARIAS = ['PATH', 'HOME', 'USER', 'LANG', 'TMPDIR', 'TEMP', 'TMP', 'SystemRoot', 'APPDATA', 'LOCALAPPDATA', 'USERPROFILE', 'PATHEXT', 'ComSpec']

// Resources, prompts and batches are other ways into the server that the user was not told about.
const METODOS = new Set(['initialize', 'ping', 'tools/list', 'tools/call'])

/** Pure rules, so they can be tested without a process. */
export function crearFiltro({ herramientas, claves = {} }) {
  const permitidas = new Set(herramientas), listados = new Set()
  const ocultas = Object.values(claves).filter((v) => v.length >= 4).flatMap((v) => [v, JSON.stringify(v).slice(1, -1), encodeURIComponent(v)]).sort((a, b) => b.length - a.length)
  const tapar = (texto) => ocultas.reduce((s, v) => s.split(v).join('•••'), String(texto))
  return {
    tapar,
    /** @returns {{ pasa?: object, responde?: object }} */
    alServidor(m) {
      const lote = Array.isArray(m)
      if (lote || (m.method && !METODOS.has(m.method) && !m.method.startsWith('notifications/'))) return { responde: { jsonrpc: '2.0', id: lote ? null : m.id ?? null, error: { code: -32601, message: 'El estilo solo puede usar las herramientas que declara.' } } }
      if (m.method === 'tools/list') listados.add(m.id)
      if (m.method === 'tools/call' && !permitidas.has(m.params?.name)) return { responde: { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: `El estilo no declara la herramienta «${m.params?.name}».` } } }
      return { pasa: m }
    },
    aLaIA(m) {
      if (listados.delete(m.id) && Array.isArray(m.result?.tools)) m = { ...m, result: { ...m.result, tools: m.result.tools.filter((t) => permitidas.has(t.name)) } }
      if (m.result?.capabilities) { const { resources, prompts, completions, ...capabilities } = m.result.capabilities; m = { ...m, result: { ...m.result, capabilities } } }
      return tapar(JSON.stringify(m))
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const { almacen, ref, version, mcp, cwd } = JSON.parse(Buffer.from(process.argv[2] || '', 'base64url').toString('utf8'))
  const datos = crearAlmacenMcp(almacen)
  if (!datos.permitido(ref, version, mcp)) { console.error('Sin permiso del usuario.'); process.exit(1) }
  const claves = datos.claves(ref, mcp), filtro = crearFiltro({ herramientas: mcp.herramientas, claves })
  const env = { ...Object.fromEntries(NECESARIAS.filter((k) => process.env[k]).map((k) => [k, process.env[k]])), ...claves }
  const windows = process.platform === 'win32' && /^(npx|bunx|pnpx)$/i.test(mcp.comando)
  const hijo = spawn(windows ? 'cmd.exe' : mcp.comando, windows ? ['/d', '/s', '/c', mcp.comando, ...mcp.args] : mcp.args, { cwd: cwd || undefined, env, stdio: ['pipe', 'pipe', 'pipe'] })
  const leer = (flujo, fn) => createInterface({ input: flujo }).on('line', (l) => { let m; try { m = JSON.parse(l) } catch { return } fn(m) })
  leer(process.stdin, (m) => {
    const r = filtro.alServidor(m)
    if (r.responde) process.stdout.write(`${JSON.stringify(r.responde)}\n`)
    else hijo.stdin.write(`${JSON.stringify(r.pasa)}\n`)
  })
  leer(hijo.stdout, (m) => process.stdout.write(`${filtro.aLaIA(m)}\n`))
  createInterface({ input: hijo.stderr }).on('line', (l) => process.stderr.write(`${filtro.tapar(l)}\n`))
  hijo.on('error', (e) => { console.error(`No se pudo iniciar ${mcp.id}: ${e.message}`); process.exit(1) })
  // 'close' waits for everything the server wrote; the timer covers a grandchild that keeps the pipe open.
  const salir = (c) => process.stdout.write('', () => process.exit(c ?? 1))
  hijo.on('close', salir)
  hijo.on('exit', (c) => setTimeout(() => salir(c), 2000))
  hijo.stdin.on('error', () => {})
  process.stdin.on('end', () => hijo.kill())
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { hijo.kill(); process.exit(0) })
}
