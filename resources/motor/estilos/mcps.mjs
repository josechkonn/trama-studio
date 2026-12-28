// External MCP servers of a style: permission, keys and connection. Nothing external runs until the user has seen what
// it is and accepted it. The AI engine never receives the command or the keys: it talks to `mcp-externo.mjs`, which
// starts the server with only its declared keys and lets through only its declared tools.
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolverMcps } from '../fusion/conflictos.mjs'

const fueraDelAsar = (p) => p.replace(/app\.asar(?=[\\/])/, 'app.asar.unpacked')
const estable = ({ comando, args, secretos, herramientas }) => JSON.stringify([comando, args || [], [...(secretos || [])].sort(), [...(herramientas || [])].sort()])

/** Any change in what runs, which keys it asks for or which tools it offers needs a new permission. */
export const huellaMcp = (mcp) => createHash('sha256').update(estable(mcp)).digest('hex').slice(0, 24)
const llave = (ref, mcp) => `${ref}|${mcp.id}`

export function crearAlmacenMcp(dir) {
  const ruta = join(dir, 'mcps-externos.json')
  const leer = () => { try { return { permisos: {}, claves: {}, ...JSON.parse(readFileSync(ruta, 'utf8')) } } catch { return { permisos: {}, claves: {} } } }
  const guardar = (d) => {
    mkdirSync(dir, { recursive: true })
    const tmp = `${ruta}.${process.pid}.tmp`
    writeFileSync(tmp, JSON.stringify(d), { mode: 0o600 })
    chmodSync(tmp, 0o600)
    renameSync(tmp, ruta)
  }
  return {
    ruta,
    permitido: (ref, version, mcp) => { const p = leer().permisos[llave(ref, mcp)]; return p?.huella === huellaMcp(mcp) && p.version === String(version) },
    // Keys belong to one server of one style: another style that declares the same name never gets them.
    claves: (ref, mcp) => { const c = leer().claves[llave(ref, mcp)] || {}; return Object.fromEntries((mcp.secretos || []).filter((k) => c[k]).map((k) => [k, c[k]])) },
    permitir(ref, version, mcp, claves = {}) {
      const d = leer(), k = llave(ref, mcp)
      d.permisos[k] = { version: String(version), huella: huellaMcp(mcp), fecha: new Date().toISOString() }
      const nuevas = Object.fromEntries((mcp.secretos || []).filter((n) => String(claves[n] || '').trim()).map((n) => [n, String(claves[n]).trim()]))
      d.claves[k] = { ...(d.claves[k] || {}), ...nuevas }
      guardar(d)
    },
    retirar(ref, id) { const d = leer(); for (const k of [d.permisos, d.claves]) delete k[`${ref}|${id}`]; guardar(d) }
  }
}

const externos = (estilo) => (estilo.mcps || []).filter((m) => m.tipo === 'externo')

/** What the user still has to accept or fill in, in the words the dialog shows. Never returns the value of a key. */
export function pendientesMcp(estilos, almacen) {
  return estilos.flatMap((e) => externos(e).flatMap((m) => {
    const tiene = almacen.claves(e.ref, m)
    const faltanClaves = (m.secretos || []).filter((k) => !tiene[k])
    const permitido = almacen.permitido(e.ref, e.version, m)
    if (permitido && !faltanClaves.length) return []
    return [{ ref: e.ref, estilo: e.nombre, version: String(e.version), id: m.id, programa: [m.comando, ...(m.args || [])].join(' '), herramientas: m.herramientas || [], paraQue: m.paraQue || '', obligatorio: Boolean(m.obligatorio), permitido, faltanClaves }]
  }))
}

/**
 * Servers ready to connect for a turn with these styles. A mandatory one without permission stops the turn; an optional
 * one is left out with a notice.
 */
export function conectarMcps(estilos, almacen, { cwd } = {}) {
  const pendientes = pendientesMcp(estilos, almacen)
  const falta = pendientes.find((p) => p.obligatorio)
  if (falta) throw Object.assign(new Error(falta.permitido ? `«${falta.estilo}» necesita ${falta.faltanClaves.join(' y ')} para usar ${falta.id}.` : `«${falta.estilo}» necesita tu permiso para usar ${falta.id}.`), { status: 409, code: 'MCP_PENDIENTE', pendientes })
  const listo = (e, m) => !pendientes.some((p) => p.ref === e.ref && p.id === m.id)
  const grupos = estilos.map((e) => ({ estiloId: e.ref, servidores: Object.fromEntries(externos(e).filter((m) => listo(e, m)).map((m) => [m.id, { comando: m.comando, args: m.args || [], secretos: m.secretos || [], herramientas: m.herramientas || [] }])) }))
  const { servidores, porEstilo, conflictos } = resolverMcps(grupos)
  const script = fueraDelAsar(fileURLToPath(new URL('./mcp-externo.mjs', import.meta.url)))
  const duenos = new Map()
  for (const [ref, nombres] of Object.entries(porEstilo)) for (const [id, final] of Object.entries(nombres)) if (!duenos.has(final)) duenos.set(final, { ref, id })
  return {
    mcpExtra: Object.keys(servidores).map((name) => {
      const { ref, id } = duenos.get(name), e = estilos.find((x) => x.ref === ref)
      const pedido = { almacen: dirname(almacen.ruta), ref, version: String(e.version), mcp: externos(e).find((m) => m.id === id), cwd: cwd || null }
      return { name, command: process.execPath, args: [script, Buffer.from(JSON.stringify(pedido)).toString('base64url')], env: { ELECTRON_RUN_AS_NODE: '1' } }
    }),
    porEstilo, conflictos,
    avisos: pendientes.map((p) => `${p.estilo}: sin ${p.id}, porque ${p.permitido ? 'falta su clave' : 'no tiene tu permiso'}.`)
  }
}

export const existeIntermediario = () => existsSync(fueraDelAsar(fileURLToPath(new URL('./mcp-externo.mjs', import.meta.url))))
