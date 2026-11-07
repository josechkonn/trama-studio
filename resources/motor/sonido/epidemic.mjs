// Conexión con Epidemic Sound por su servidor MCP oficial (beta).
//
//   https://www.epidemicsound.com/a/mcp-service/mcp · MCP sobre «Streamable HTTP»
//   Autenticación: «Authorization: Bearer <MCP Server API key>». La clave se crea en
//   https://www.epidemicsound.com/account/api-keys y vale un año.
//
// La clave vive en ~/Library/Application Support/TRAMA Studio/data/epidemic/cuenta.json (permisos 600) y nunca
// llega al navegador ni al modelo: el servidor de TRAMA la pasa como variable de entorno al MCP local
// `sonido-trama` (sonido-mcp.mjs), que habla con Epidemic Sound en nombre de la IA que esté dirigiendo el video
// (Claude Code, Codex o Antigravity), así las tres usan exactamente las mismas herramientas.
import { promises as fs, existsSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

export const EPIDEMIC_URL = 'https://www.epidemicsound.com/a/mcp-service/mcp'
export const EPIDEMIC_CLAVES_URL = 'https://www.epidemicsound.com/account/api-keys'
const PROTOCOLO = '2025-06-18'
const UN_ANO = 365 * 24 * 3600 * 1000

/** Cliente MCP mínimo sobre Streamable HTTP: initialize → tools/list / tools/call. Sin paquetes. */
export class ClienteEpidemic {
  constructor(apiKey, { url = EPIDEMIC_URL, fetchImpl = globalThis.fetch, timeoutMs = 90000 } = {}) {
    if (!apiKey) throw new Error('Falta la clave de Epidemic Sound.')
    this.apiKey = String(apiKey).trim()
    this.url = url
    this.fetch = fetchImpl
    this.timeoutMs = timeoutMs
    this.sesion = null
    this.listo = null
    this.n = 0
  }

  async #enviar(mensaje, { esperaRespuesta = true } = {}) {
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: `Bearer ${this.apiKey}`,
      'MCP-Protocol-Version': PROTOCOLO
    }
    if (this.sesion) headers['Mcp-Session-Id'] = this.sesion
    const r = await this.fetch(this.url, { method: 'POST', headers, body: JSON.stringify(mensaje), signal: AbortSignal.timeout(this.timeoutMs) })
    const sid = r.headers.get?.('mcp-session-id')
    if (sid) this.sesion = sid
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error('Epidemic Sound rechazó la clave (401). Revisa que esté bien copiada y que tenga menos de un año; si no, crea otra en Cuenta → API keys.'), { status: 401 })
    if (!r.ok && r.status !== 202) throw Object.assign(new Error(`Epidemic Sound respondió ${r.status}: ${(await r.text().catch(() => '')).slice(0, 300)}`), { status: r.status })
    if (!esperaRespuesta) return null
    const tipo = r.headers.get?.('content-type') || ''
    const texto = await r.text()
    const respuesta = tipo.includes('text/event-stream') ? leerSse(texto, mensaje.id) : JSON.parse(texto)
    if (!respuesta) throw new Error('Epidemic Sound no devolvió respuesta.')
    if (respuesta.error) throw new Error(`Epidemic Sound: ${respuesta.error.message || JSON.stringify(respuesta.error)}`)
    return respuesta.result
  }

  iniciar() {
    if (!this.listo) {
      this.listo = (async () => {
        const r = await this.#enviar({ jsonrpc: '2.0', id: ++this.n, method: 'initialize', params: { protocolVersion: PROTOCOLO, capabilities: {}, clientInfo: { name: 'trama-studio', version: '1.0.0' } } })
        await this.#enviar({ jsonrpc: '2.0', method: 'notifications/initialized' }, { esperaRespuesta: false }).catch(() => {})
        return r
      })()
      this.listo.catch(() => { this.listo = null })
    }
    return this.listo
  }

  async herramientas() {
    await this.iniciar()
    const todas = []
    let cursor
    do {
      const r = await this.#enviar({ jsonrpc: '2.0', id: ++this.n, method: 'tools/list', params: cursor ? { cursor } : {} })
      todas.push(...(r?.tools || []))
      cursor = r?.nextCursor
    } while (cursor)
    return todas
  }

  async llamar(nombre, args = {}) {
    await this.iniciar()
    return this.#enviar({ jsonrpc: '2.0', id: ++this.n, method: 'tools/call', params: { name: nombre, arguments: args } })
  }
}

/** De un cuerpo SSE, el mensaje JSON-RPC con ese id (o el último que traiga result/error). */
export function leerSse(texto, id) {
  let ultimo = null
  for (const bloque of String(texto).split(/\r?\n\r?\n/)) {
    const datos = bloque.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n')
    if (!datos) continue
    let m
    try { m = JSON.parse(datos) } catch { continue }
    if (m && (m.result !== undefined || m.error !== undefined)) {
      if (id === undefined || m.id === id) return m
      ultimo = m
    }
  }
  return ultimo
}

// ───────────────────────── La cuenta ─────────────────────────

export function crearCuentaEpidemic(appSupport, { fetchImpl } = {}) {
  const archivo = join(appSupport, 'data', 'epidemic', 'cuenta.json')
  const leer = () => { try { return JSON.parse(readFileSync(archivo, 'utf8')) } catch { return null } }
  const enmascarar = (k) => k ? `${k.slice(0, 4)}…${k.slice(-4)}` : ''

  async function escribir(datos) {
    await fs.mkdir(dirname(archivo), { recursive: true })
    await fs.writeFile(archivo, JSON.stringify(datos, null, 2), { mode: 0o600 })
    await fs.chmod(archivo, 0o600).catch(() => {})
  }

  /** Lo que ve la pantalla de Opciones (nunca la clave entera). */
  function estado() {
    const c = leer()
    if (!c?.apiKey) return { conectada: false, activa: false }
    const vence = c.guardada ? c.guardada + UN_ANO : null
    return {
      conectada: true,
      activa: c.activa !== false,
      clave: enmascarar(c.apiKey),
      guardada: c.guardada || null,
      vence,
      porVencer: vence ? vence - Date.now() < 30 * 24 * 3600 * 1000 : false,
      verificada: c.verificada || null,
      herramientas: c.herramientas || [],
      error: c.error || null
    }
  }

  async function probar(apiKey) {
    const cliente = new ClienteEpidemic(apiKey, { fetchImpl })
    const lista = await cliente.herramientas()
    return lista.map((t) => t.name)
  }

  async function guardar(apiKey) {
    const clave = String(apiKey || '').trim()
    if (!/^[\w.\-~+/=]{16,}$/.test(clave)) throw Object.assign(new Error('Esa no parece una clave de Epidemic Sound. Cópiala entera desde Cuenta → API keys.'), { status: 400 })
    const herramientas = await probar(clave)
    await escribir({ apiKey: clave, guardada: Date.now(), verificada: Date.now(), herramientas, activa: true })
    return estado()
  }

  async function verificar() {
    const c = leer()
    if (!c?.apiKey) throw Object.assign(new Error('No hay cuenta de Epidemic Sound conectada.'), { status: 400 })
    try {
      const herramientas = await probar(c.apiKey)
      await escribir({ ...c, verificada: Date.now(), herramientas, error: null })
    } catch (e) {
      await escribir({ ...c, error: e.message })
      throw e
    }
    return estado()
  }

  async function activar(activa) {
    const c = leer()
    if (!c?.apiKey) throw Object.assign(new Error('No hay cuenta de Epidemic Sound conectada.'), { status: 400 })
    await escribir({ ...c, activa: !!activa })
    return estado()
  }

  async function borrar() { await fs.rm(archivo, { force: true }); return estado() }

  /** La clave para el MCP local, solo si está conectada y activa. */
  const clave = () => { const c = leer(); return c?.apiKey && c.activa !== false ? c.apiKey : null }

  return { estado, guardar, verificar, activar, borrar, clave, archivo }
}

// ───────────────────────── El MCP para las IA ─────────────────────────

/**
 * El MCP `sonido-trama` para una sesión de IA (formato de mcpExtra: Claude Code, Codex y ACP lo aceptan).
 * Se da siempre que el estilo tenga perfil sonoro: sin cuenta de Epidemic Sound igual ofrece el perfil, el kit
 * propio del estilo y el plan; con cuenta añade la búsqueda y la descarga del catálogo.
 */
export function mcpSonido({ proyecto, estilo, apiKey = null }) {
  let script = fileURLToPath(new URL('./sonido-mcp.mjs', import.meta.url))
  if (script.includes('app.asar/') && !script.includes('app.asar.unpacked')) script = script.replace('app.asar/', 'app.asar.unpacked/')
  if (!existsSync(script)) return []
  const env = { ELECTRON_RUN_AS_NODE: '1', TRAMA_PROYECTO: String(proyecto), TRAMA_ESTILO: String(estilo || '') }
  if (apiKey) env.EPIDEMIC_SOUND_MCP_API_KEY = apiKey
  return [{ name: 'sonido-trama', command: process.execPath, args: [script], env }]
}
