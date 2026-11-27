// Biblioteca abierta de música y efectos sin copyright para TRAMA Studio.
//
// Usa la API abierta de Openverse (WordPress / Creative Commons), que indexa millones de audios libres de:
//   - Freesound (efectos de sonido SFX y atmósferas CC0 / Dominio Público)
//   - Jamendo (música instrumental Creative Commons apta para uso comercial)
//   - Wikimedia Commons (audio en dominio público)
//
// 100% gratis, abierta y sin suscripción ni API key obligatoria.
// La configuración vive en ~/Library/Application Support/TRAMA Studio/data/sonido/config.json.
import { promises as fs, existsSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

export const OPENVERSE_API_URL = 'https://api.openverse.org/v1/audio/'
export const OPENVERSE_WEB_URL = 'https://openverse.org/search/audio'
const USER_AGENT = 'TRAMA-Studio/1.0 (Open Audio Library; +https://openverse.org)'

const LICENCIAS_VALIDAS = new Set(['comercial', 'cc0'])

/** Normaliza un resultado de Openverse a un formato limpio para la IA. */
function normalizarItem(r) {
  if (!r?.url) return null
  const durMs = Number(r.duration)
  return {
    id: String(r.id || ''),
    titulo: String(r.title || 'Sin título').trim(),
    autor: String(r.creator || 'Desconocido').replace(/&amp;/g, '&').trim(),
    fuente: String(r.source || r.provider || 'openverse'),
    licencia: String(r.license || 'cc0').toUpperCase(),
    licenciaUrl: r.license_url || null,
    paginaUrl: r.foreign_landing_url || null,
    url: String(r.url),
    formato: String(r.filetype || 'mp3').toLowerCase(),
    duracionSeg: Number.isFinite(durMs) && durMs > 0 ? Math.round(durMs / 100) / 10 : null,
    generos: Array.isArray(r.genres) ? r.genres : [],
    etiquetas: Array.isArray(r.tags) ? r.tags.slice(0, 8).map((t) => (typeof t === 'string' ? t : t?.name)).filter(Boolean) : []
  }
}

/** Cliente HTTP sin dependencias para la API abierta de Openverse Audio. */
export class ClienteAudioLibre {
  constructor({ url = OPENVERSE_API_URL, licencia = 'comercial', fetchImpl = globalThis.fetch, timeoutMs = 25000 } = {}) {
    this.url = url
    this.licencia = LICENCIAS_VALIDAS.has(licencia) ? licencia : 'comercial'
    this.fetch = fetchImpl
    this.timeoutMs = timeoutMs
  }

  async #consultar(params) {
    const qs = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && String(v).trim() !== '') qs.set(k, String(v).trim())
    }
    const endpoint = `${this.url}?${qs.toString()}`
    const r = await this.fetch(endpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT
      },
      signal: AbortSignal.timeout(this.timeoutMs)
    })
    if (r.status === 429) {
      throw Object.assign(new Error('Openverse limitó temporalmente las peticiones (429). Reintenta en unos segundos.'), { status: 429 })
    }
    if (!r.ok) {
      const cuerpo = (await r.text().catch(() => '')).slice(0, 240)
      throw Object.assign(new Error(`Openverse respondió ${r.status}: ${cuerpo || 'error de red'}`), { status: r.status })
    }
    const json = await r.json()
    return {
      total: Number(json.result_count || 0),
      resultados: (Array.isArray(json.results) ? json.results : []).map(normalizarItem).filter(Boolean)
    }
  }

  #filtroLicencia(tipo) {
    if (this.licencia === 'cc0' || tipo === 'efecto') {
      return { license: 'cc0,pdm' }
    }
    return { license_type: 'commercial' }
  }

  /** Busca música instrumental libre de derechos (Jamendo + Freesound + Wikimedia vía Openverse). */
  async buscarMusica(query, { limite = 8, duracion = 'medium,long', pagina = 1 } = {}) {
    const q = String(query || '').trim()
    if (!q) throw new Error('Indica qué tipo de música buscar (p. ej. "ambient electronic", "lofi chill", "cinematic").')
    const pageSize = Math.max(1, Math.min(20, Number(limite) || 8))
    const lic = this.#filtroLicencia('musica')

    // 1. Intento principal: categoría música (Jamendo + pistas etiquetadas como música)
    let res = await this.#consultar({
      q,
      category: 'music',
      ...lic,
      page_size: pageSize,
      page: pagina
    })

    // 2. Respaldo: si la query combinada con category=music devolvió 0, abrir a pistas medianas/largas CC0/comercial
    if (!res.resultados.length) {
      res = await this.#consultar({
        q,
        length: duracion,
        ...lic,
        page_size: pageSize,
        page: pagina
      })
    }

    // 3. Segundo respaldo: si aún es 0 y la query tenía muchas palabras, probar con las 2 palabras principales
    if (!res.resultados.length && q.split(/\s+/).length > 2) {
      const corta = q.split(/\s+/).slice(0, 2).join(' ')
      res = await this.#consultar({
        q: corta,
        category: 'music',
        ...lic,
        page_size: pageSize,
        page: 1
      })
    }

    return res
  }

  /** Busca efectos de sonido (SFX) en dominio público / CC0 (Freesound + Wikimedia vía Openverse). */
  async buscarEfectos(query, { limite = 8, pagina = 1 } = {}) {
    const q = String(query || '').trim()
    if (!q) throw new Error('Indica qué efecto buscar (p. ej. "whoosh", "pop ui", "mouse click", "impact").')
    const pageSize = Math.max(1, Math.min(20, Number(limite) || 8))

    // Preferir CC0 / Dominio Público y duración corta (SFX)
    let res = await this.#consultar({
      q,
      license: 'cc0,pdm',
      length: 'shortest,short',
      page_size: pageSize,
      page: pagina
    })

    if (!res.resultados.length) {
      res = await this.#consultar({
        q,
        license: 'cc0,pdm',
        page_size: pageSize,
        page: pagina
      })
    }

    if (!res.resultados.length && this.licencia === 'comercial') {
      res = await this.#consultar({
        q,
        license_type: 'commercial',
        length: 'shortest,short',
        page_size: pageSize,
        page: pagina
      })
    }

    return res
  }

  /** Comprueba conectividad real con Openverse. */
  async probar() {
    const [sfx, mus] = await Promise.all([
      this.buscarEfectos('whoosh', { limite: 2 }),
      this.buscarMusica('ambient', { limite: 2 })
    ])
    return {
      ok: sfx.resultados.length > 0 || mus.resultados.length > 0,
      sfxDisponibles: sfx.total,
      musicaDisponible: mus.total
    }
  }
}

// ───────────────────────── Configuración local ─────────────────────────

/**
 * Config local de la Biblioteca de Sonido Libre.
 * Viene ACTIVA por defecto (sin registro ni suscripción) usando Openverse (Freesound CC0 + Jamendo + Wikimedia).
 */
export function crearConfigSonidoLibre(appSupport, { fetchImpl } = {}) {
  const archivo = join(appSupport, 'data', 'sonido', 'config.json')
  const leer = () => {
    try { return JSON.parse(readFileSync(archivo, 'utf8')) } catch { return {} }
  }

  async function escribir(datos) {
    await fs.mkdir(dirname(archivo), { recursive: true })
    await fs.writeFile(archivo, JSON.stringify(datos, null, 2), { mode: 0o600 })
  }

  function estado() {
    const c = leer()
    return {
      conectada: true,
      activa: c.activa !== false,
      proveedor: 'Openverse (Freesound CC0 + Jamendo + Wikimedia)',
      licencia: LICENCIAS_VALIDAS.has(c.licencia) ? c.licencia : 'comercial',
      verificada: c.verificada || null,
      herramientas: ['buscar_musica', 'buscar_efectos', 'descargar_sonido', 'medir_audio', 'escribir_plan_sonido'],
      error: c.error || null
    }
  }

  async function verificar() {
    const c = leer()
    const lic = LICENCIAS_VALIDAS.has(c.licencia) ? c.licencia : 'comercial'
    const cliente = new ClienteAudioLibre({ licencia: lic, fetchImpl })
    try {
      const info = await cliente.probar()
      if (!info.ok) throw new Error('Openverse no devolvió resultados de prueba.')
      await escribir({ ...c, activa: c.activa !== false, licencia: lic, verificada: Date.now(), error: null })
    } catch (e) {
      await escribir({ ...c, error: e.message })
      throw e
    }
    return estado()
  }

  async function activar(activa) {
    const c = leer()
    await escribir({ ...c, activa: !!activa })
    return estado()
  }

  async function cambiarLicencia(licencia) {
    if (!LICENCIAS_VALIDAS.has(licencia)) {
      throw Object.assign(new Error('Licencia inválida. Usa "comercial" (CC0 + CC-BY) o "cc0" (solo dominio público).'), { status: 400 })
    }
    const c = leer()
    await escribir({ ...c, licencia })
    return estado()
  }

  const activo = () => leer().activa !== false
  const licenciaActual = () => {
    const l = leer().licencia
    return LICENCIAS_VALIDAS.has(l) ? l : 'comercial'
  }

  return { estado, verificar, activar, cambiarLicencia, activo, licenciaActual, archivo }
}

// ───────────────────────── El MCP para las IA ─────────────────────────

/**
 * El MCP `sonido-trama` para una sesión de IA (Claude Code, Codex o Antigravity).
 * Ofrece siempre el perfil sonoro, el kit y el plan; y cuando la biblioteca libre está activa
 * (por defecto), expone búsqueda y descarga directa de música y efectos sin copyright vía Openverse.
 */
export function mcpSonido({ proyecto, estilo, libreActivo = true, licencia = 'comercial' }) {
  let script = fileURLToPath(new URL('./sonido-mcp.mjs', import.meta.url))
  if (script.includes('app.asar/') && !script.includes('app.asar.unpacked')) script = script.replace('app.asar/', 'app.asar.unpacked/')
  if (!existsSync(script)) return []
  const env = {
    ELECTRON_RUN_AS_NODE: '1',
    TRAMA_PROYECTO: String(proyecto),
    TRAMA_ESTILO: String(estilo || ''),
    TRAMA_SONIDO_LIBRE: libreActivo ? '1' : '0',
    TRAMA_SONIDO_LICENCIA: LICENCIAS_VALIDAS.has(licencia) ? licencia : 'comercial'
  }
  return [{ name: 'sonido-trama', command: process.execPath, args: [script], env }]
}
