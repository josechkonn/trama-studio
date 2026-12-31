// Configuración y persistencia del Modo Creador de Contenido en TRAMA Studio.
//
// Las claves (Apify, Scrape Creators, TikHub, TikTok token) se guardan solo en este Mac
// dentro de ~/Library/Application Support/TRAMA Studio/data/creador/config.json (permisos 600).
// Nunca se envían enteras al navegador ni aparecen en un prompt: solo el servidor de TRAMA
// y el MCP local `creador-trama` las leen desde aquí.
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs'
import { resolverBinario } from '../plataforma.mjs'
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import {
  CUENTA_PRINCIPAL,
  DEFAULT_CREADOR_DIR,
  conCuentaCreador,
  crearCuentaCreador,
  cuentaCreadorActual,
  dirCreador,
  dirCuentaCreador,
  leerRegistroCuentas,
  quitarCuentaCreador
} from './cuentas.mjs'

export { DEFAULT_CREADOR_DIR, dirCreador }

// Keys that identify one TikTok account; the other providers are shared by every account.
const CLAVES_DE_CUENTA = ['tiktokToken']

export const PROVEEDORES_CREADOR = [
  {
    id: 'apify',
    nombre: 'Apify (MCP / API)',
    para: 'TikTok Creative Center, tendencias globales/país, Explore Feed y scrapers por palabra clave o perfil.',
    donde: 'https://console.apify.com/account/integrations',
    campo: 'API Token (apify_api_…)'
  },
  {
    id: 'scrapeCreators',
    nombre: 'Scrape Creators (MCP / API)',
    para: 'Búsqueda granular en TikTok, perfiles de la Watchlist, comentarios de intención y transcripciones.',
    donde: 'https://app.scrapecreators.com/',
    campo: 'API Key'
  },
  {
    id: 'tikhub',
    nombre: 'TikHub (Respaldo)',
    para: 'Scraping rápido de respaldo para perfiles, métricas y videos de TikTok/Reels.',
    donde: 'https://user.tikhub.io/',
    campo: 'API Token'
  },
  {
    id: 'tiktokToken',
    nombre: 'TikTok Developer API (Opcional)',
    para: 'Token OAuth de tu propia app en TikTok Developers para leer tus estadísticas oficiales.',
    donde: 'https://developers.tiktok.com/',
    campo: 'Access Token'
  }
]

export const CONFIG_DEFECTO = {
  activoPorDefecto: false,
  recomendarAntesDeGenerar: true,
  deconstruirRitmo: true,
  cruzarSenalesExternas: true,
  nicho: {
    nombre: '',
    descripcion: '',
    audiencia: '',
    pais: 'ES',
    idioma: 'es',
    keywords: [],
    hashtags: [],
    watchlist: [],
    watchlistFijos: [],
    umbralOutlier: 3.0,
    cadenciaPulso: 'diario',
    relato: '', // what the creator says about the account, in their own words
    estrategia: [], // rules learned from the account's results
    evolucionAuto: true
  },
  tiktok: {
    conectado: false,
    metodo: null, // 'chrome' | 'handle' | 'api' | 'importado' | null
    handle: '',
    handleAnterior: '', // whose data stays here after disconnecting
    nombrePerfil: '',
    seguidores: 0,
    ultimaSincronizacion: null,
    conectadoDesde: null,
    error: null
  },
  claves: {}
}

/** Files of the account in use (see cuentas.mjs). */
export function rutasCreador(appSupport) {
  const base = dirCuentaCreador(appSupport)
  return {
    base,
    config: join(base, 'config.json'),
    snapshots: join(base, 'snapshots.json'),
    ultimoPulso: join(base, 'ultimo-pulso.json'),
    cuentaPropia: join(base, 'cuenta-propia.json'),
    auditoriasPropias: join(base, 'auditorias-propias.json'),
    dirAuditoriasPropias: join(base, 'auditorias-propias'),
    biblioteca: join(base, 'biblioteca-formulas.json'),
    analyticsStudio: join(base, 'analytics-studio.json'),
    grafo: join(base, 'grafo-memoria.json'),
    aprendizaje: join(base, 'aprendizaje.json'),
    perfilChrome: join(base, 'tiktok-chrome')
  }
}

export const enmascararClave = (v) => {
  const s = String(v || '').trim()
  if (!s) return ''
  return s.length <= 8 ? '••••' : `${s.slice(0, 4)}••••${s.slice(-4)}`
}

export function normalizarListaTexto(entrada, { prefijo = '' } = {}) {
  const arr = Array.isArray(entrada)
    ? entrada
    : typeof entrada === 'string'
      ? entrada.split(/[\n,;]+/)
      : []
  const vistos = new Set()
  const out = []
  for (const raw of arr) {
    let item = String(raw || '').trim()
    if (!item) continue
    if (prefijo === '@') item = `@${item.replace(/^@+/, '').replace(/^https?:\/\/(?:www\.)?tiktok\.com\/@?/i, '').split(/[/?#]/)[0].trim()}`
    if (prefijo === '#') item = `#${item.replace(/^#+/, '').replace(/\s+/g, '')}`
    if (item === prefijo) continue
    const key = item.toLowerCase()
    if (vistos.has(key)) continue
    vistos.add(key)
    out.push(item)
  }
  return out
}

export function normalizarHandle(raw = '') {
  const limpio = String(raw || '')
    .trim()
    .replace(/^https?:\/\/(?:www\.)?tiktok\.com\/@?/i, '')
    .replace(/^@+/, '')
    .split(/[/?#\s]/)[0]
    .trim()
  return limpio ? `@${limpio}` : ''
}

function leerJsonSeguro(ruta, fallback) {
  try {
    if (!existsSync(ruta)) return fallback
    return JSON.parse(readFileSync(ruta, 'utf8')) ?? fallback
  } catch {
    return fallback
  }
}

function escribirJsonSeguro(ruta, datos, { privado = false } = {}) {
  mkdirSync(dirname(ruta), { recursive: true })
  const tmp = `${ruta}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(datos, null, 2), privado ? { mode: 0o600 } : undefined)
  if (privado) { try { chmodSync(tmp, 0o600) } catch {} }
  writeFileSync(ruta, readFileSync(tmp))
  if (privado) { try { chmodSync(ruta, 0o600) } catch {} }
  try { writeFileSync(tmp, '') } catch {}
  import('node:fs').then((f) => { try { f.unlinkSync(tmp) } catch {} }).catch(() => {})
}

export function leerConfigCreador(appSupport) {
  const { config } = rutasCreador(appSupport)
  // Preferences and provider keys are common; niche, TikTok connection and its own token belong to the account.
  const raw = leerJsonSeguro(join(dirCreador(appSupport), 'config.json'), {})
  const propio = cuentaCreadorActual(appSupport) === CUENTA_PRINCIPAL ? raw : leerJsonSeguro(config, {})
  const nichoRaw = propio.nicho || {}
  const tiktokRaw = propio.tiktok || {}
  const claves = { ...(raw.claves || {}) }
  for (const id of CLAVES_DE_CUENTA) {
    delete claves[id]
    if (propio.claves?.[id]) claves[id] = propio.claves[id]
  }
  return {
    activoPorDefecto: Boolean(raw.activoPorDefecto),
    recomendarAntesDeGenerar: raw.recomendarAntesDeGenerar !== false,
    deconstruirRitmo: raw.deconstruirRitmo !== false,
    cruzarSenalesExternas: raw.cruzarSenalesExternas !== false,
    nicho: {
      nombre: String(nichoRaw.nombre || '').trim(),
      descripcion: String(nichoRaw.descripcion || '').trim(),
      audiencia: String(nichoRaw.audiencia || '').trim(),
      pais: String(nichoRaw.pais || 'ES').trim().toUpperCase() || 'ES',
      idioma: String(nichoRaw.idioma || 'es').trim().toLowerCase() || 'es',
      keywords: normalizarListaTexto(nichoRaw.keywords),
      hashtags: normalizarListaTexto(nichoRaw.hashtags, { prefijo: '#' }),
      watchlist: normalizarListaTexto(nichoRaw.watchlist, { prefijo: '@' }),
      watchlistFijos: normalizarListaTexto(nichoRaw.watchlistFijos, { prefijo: '@' }),
      umbralOutlier: Number.isFinite(Number(nichoRaw.umbralOutlier))
        ? Math.min(20, Math.max(1.5, Number(nichoRaw.umbralOutlier)))
        : 3.0,
      cadenciaPulso: nichoRaw.cadenciaPulso === 'manual' ? 'manual' : 'diario',
      relato: String(nichoRaw.relato || '').trim(),
      estrategia: Array.isArray(nichoRaw.estrategia) ? normalizarListaTexto(nichoRaw.estrategia) : [],
      evolucionAuto: nichoRaw.evolucionAuto !== false
    },
    tiktok: {
      conectado: Boolean(tiktokRaw.conectado),
      metodo: tiktokRaw.metodo || null,
      handle: normalizarHandle(tiktokRaw.handle || ''),
      handleAnterior: normalizarHandle(tiktokRaw.handleAnterior || ''),
      nombrePerfil: String(tiktokRaw.nombrePerfil || '').trim(),
      seguidores: Number.isFinite(Number(tiktokRaw.seguidores)) ? Number(tiktokRaw.seguidores) : 0,
      ultimaSincronizacion: tiktokRaw.ultimaSincronizacion || null,
      conectadoDesde: tiktokRaw.conectadoDesde || null,
      error: tiktokRaw.error || null
    },
    claves
  }
}

export function guardarConfigCreador(parcial = {}, appSupport) {
  const actual = leerConfigCreador(appSupport)
  const next = {
    activoPorDefecto: 'activoPorDefecto' in parcial ? Boolean(parcial.activoPorDefecto) : actual.activoPorDefecto,
    recomendarAntesDeGenerar: 'recomendarAntesDeGenerar' in parcial ? Boolean(parcial.recomendarAntesDeGenerar) : actual.recomendarAntesDeGenerar,
    deconstruirRitmo: 'deconstruirRitmo' in parcial ? Boolean(parcial.deconstruirRitmo) : actual.deconstruirRitmo,
    cruzarSenalesExternas: 'cruzarSenalesExternas' in parcial ? Boolean(parcial.cruzarSenalesExternas) : actual.cruzarSenalesExternas,
    nicho: {
      ...actual.nicho,
      ...(parcial.nicho ? {
        ...(parcial.nicho.nombre !== undefined ? { nombre: String(parcial.nicho.nombre || '').trim() } : {}),
        ...(parcial.nicho.descripcion !== undefined ? { descripcion: String(parcial.nicho.descripcion || '').trim() } : {}),
        ...(parcial.nicho.audiencia !== undefined ? { audiencia: String(parcial.nicho.audiencia || '').trim() } : {}),
        ...(parcial.nicho.pais !== undefined ? { pais: String(parcial.nicho.pais || 'ES').trim().toUpperCase() || 'ES' } : {}),
        ...(parcial.nicho.idioma !== undefined ? { idioma: String(parcial.nicho.idioma || 'es').trim().toLowerCase() || 'es' } : {}),
        ...(parcial.nicho.keywords !== undefined ? { keywords: normalizarListaTexto(parcial.nicho.keywords) } : {}),
        ...(parcial.nicho.hashtags !== undefined ? { hashtags: normalizarListaTexto(parcial.nicho.hashtags, { prefijo: '#' }) } : {}),
        ...(parcial.nicho.watchlist !== undefined ? { watchlist: normalizarListaTexto(parcial.nicho.watchlist, { prefijo: '@' }) } : {}),
        ...(parcial.nicho.watchlistFijos !== undefined
          ? { watchlistFijos: normalizarListaTexto(parcial.nicho.watchlistFijos, { prefijo: '@' }) }
          : (parcial.nicho.watchlist !== undefined && !parcial._autoCuracion
              ? { watchlistFijos: normalizarListaTexto(parcial.nicho.watchlist, { prefijo: '@' }) }
              : {})),
        ...(parcial.nicho.umbralOutlier !== undefined && Number.isFinite(Number(parcial.nicho.umbralOutlier))
          ? { umbralOutlier: Math.min(20, Math.max(1.5, Number(parcial.nicho.umbralOutlier))) }
          : {}),
        ...(parcial.nicho.cadenciaPulso !== undefined
          ? { cadenciaPulso: parcial.nicho.cadenciaPulso === 'manual' ? 'manual' : 'diario' }
          : {}),
        ...(parcial.nicho.relato !== undefined ? { relato: String(parcial.nicho.relato || '').trim().slice(0, 3000) } : {}),
        ...(Array.isArray(parcial.nicho.estrategia) ? { estrategia: normalizarListaTexto(parcial.nicho.estrategia) } : {}),
        ...(parcial.nicho.evolucionAuto !== undefined ? { evolucionAuto: Boolean(parcial.nicho.evolucionAuto) } : {})
      } : {})
    },
    tiktok: {
      ...actual.tiktok,
      ...(parcial.tiktok ? {
        ...parcial.tiktok,
        ...(parcial.tiktok.handle !== undefined ? { handle: normalizarHandle(parcial.tiktok.handle) } : {})
      } : {})
    },
    claves: { ...actual.claves }
  }

  if (parcial.claves && typeof parcial.claves === 'object') {
    for (const { id } of PROVEEDORES_CREADOR) {
      if (!(id in parcial.claves)) continue
      const val = String(parcial.claves[id] ?? '').trim()
      if (val) next.claves[id] = val
      else delete next.claves[id]
    }
  }

  const { config } = rutasCreador(appSupport)
  if (cuentaCreadorActual(appSupport) === CUENTA_PRINCIPAL) {
    escribirJsonSeguro(config, next, { privado: true })
    return next
  }
  const rutaComun = join(dirCreador(appSupport), 'config.json')
  const comun = leerJsonSeguro(rutaComun, {})
  const { nicho, tiktok, claves, ...preferencias } = next
  const clavesComunes = { ...claves }
  const clavesPropias = {}
  for (const id of CLAVES_DE_CUENTA) {
    delete clavesComunes[id]
    if (comun.claves?.[id]) clavesComunes[id] = comun.claves[id]
    if (claves[id]) clavesPropias[id] = claves[id]
  }
  escribirJsonSeguro(config, { nicho, tiktok, claves: clavesPropias }, { privado: true })
  escribirJsonSeguro(rutaComun, { ...comun, ...preferencias, claves: clavesComunes }, { privado: true })
  return next
}

// ───────────────────────── Several TikTok accounts ─────────────────────────

const mismoHandle = (a, b) => normalizarHandle(a).toLowerCase() === normalizarHandle(b).toLowerCase()

/**
 * Starts an empty account; it inherits only country and language. A slot that never had a TikTok account is
 * reused, and one that was disconnected goes back only to its own @handle. `ocupada(id)` marks the slots that
 * are already waiting for another connection.
 */
export function prepararCuentaNueva(appSupport, { handle = '', ocupada = () => false } = {}) {
  const { nicho } = leerConfigCreador(appSupport)
  const libre = listarCuentasCreador(appSupport)
    .sort((a, b) => Number(b.activa) - Number(a.activa))
    .find((c) => !c.conectado && !ocupada(c.id) && (!c.handleAnterior || mismoHandle(c.handleAnterior, handle)))
  if (libre) return { id: libre.id, creada: false }
  const id = crearCuentaCreador(appSupport)
  conCuentaCreador(id, () => guardarConfigCreador({ nicho: { pais: nicho.pais, idioma: nicho.idioma } }, appSupport))
  return { id, creada: true }
}

/**
 * Refuses a @handle that would mix two TikTok accounts in the data of the one in use. `renombrar` accepts a
 * different one because the user typed it for this same account (a typo or a new username).
 */
export function comprobarHandleDeCuenta(handle, appSupport, { renombrar = false } = {}) {
  const nuevo = normalizarHandle(handle)
  if (!nuevo) return
  const actual = cuentaCreadorActual(appSupport)
  const { tiktok } = leerConfigCreador(appSupport)
  if (!renombrar && tiktok.conectado && tiktok.handle && !mismoHandle(tiktok.handle, nuevo)) {
    throw new Error(`Esa sesión es de ${nuevo}, pero aquí está la cuenta ${tiktok.handle}. Usa «Agregar cuenta» para conectar ${nuevo} por separado.`)
  }
  for (const { id } of leerRegistroCuentas(appSupport).cuentas) {
    if (id === actual) continue
    const otra = conCuentaCreador(id, () => leerConfigCreador(appSupport)).tiktok
    if (otra.conectado && mismoHandle(otra.handle, nuevo)) throw new Error(`${nuevo} ya está conectada: elígela en la lista de cuentas.`)
  }
}

/** Deletes everything the account in use learned: metrics, niche, references, memory and its TikTok session. */
export function eliminarCuentaCreador(appSupport) {
  const id = cuentaCreadorActual(appSupport)
  const { base, config, ...propios } = rutasCreador(appSupport)
  quitarCuentaCreador(appSupport, id, Object.values(propios))
  if (id !== CUENTA_PRINCIPAL) return
  const comun = leerJsonSeguro(config, {})
  delete comun.nicho
  delete comun.tiktok
  for (const clave of CLAVES_DE_CUENTA) if (comun.claves) delete comun.claves[clave]
  escribirJsonSeguro(config, comun, { privado: true })
}

/** The brand file is one for the whole studio (voice, way of speaking, character), but the niche is the one of the account in use. */
export function marcaDeCuenta(marca, appSupport) {
  const { nombre } = leerConfigCreador(appSupport).nicho
  return marca && nombre ? { ...marca, nicho: nombre, tema: nombre } : marca
}

/** Accounts for the selectors of the interface. */
export function listarCuentasCreador(appSupport) {
  const { cuentas, activa } = leerRegistroCuentas(appSupport)
  return cuentas.map(({ id }) => conCuentaCreador(id, () => {
    const { tiktok, nicho } = leerConfigCreador(appSupport)
    return {
      id,
      activa: id === activa,
      principal: id === CUENTA_PRINCIPAL,
      conectado: tiktok.conectado,
      handle: tiktok.handle,
      handleAnterior: tiktok.handleAnterior,
      nombrePerfil: tiktok.nombrePerfil,
      seguidores: tiktok.seguidores,
      nicho: nicho.nombre
    }
  }))
}

export function detectarBinariosLocales() {
  const buscar = (cmd, candidatos = []) => {
    for (const c of candidatos) {
      if (existsSync(c)) return c
    }
    try {
      const out = execFileSync(process.platform === 'win32' ? 'where' : 'which', [cmd], { encoding: 'utf8', timeout: 2500, stdio: ['ignore', 'pipe', 'ignore'] }).trim()
      return out || null
    } catch {
      return null
    }
  }
  return {
    ffmpeg: buscar('ffmpeg', [process.env.TRAMA_FFMPEG_BIN, resolverBinario('ffmpeg')].filter(Boolean)),
    ffprobe: buscar('ffprobe', [process.env.TRAMA_FFPROBE_BIN, resolverBinario('ffprobe')].filter(Boolean)),
    ytDlp: buscar('yt-dlp', [resolverBinario('yt-dlp')]),
    npx: buscar('npx', [resolverBinario(process.platform === 'win32' ? 'npx.cmd' : 'npx')])
  }
}

export async function probarProveedorCreador(id, clave, { fetchImpl = globalThis.fetch } = {}) {
  const token = String(clave || '').trim()
  if (!token) return { ok: false, error: 'Falta la clave o token.' }
  try {
    if (id === 'apify') {
      const r = await fetchImpl('https://api.apify.com/v2/users/me', {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15000)
      })
      if (r.ok) {
        const j = await r.json().catch(() => ({}))
        const user = j?.data?.username || j?.data?.email || ''
        return { ok: true, detalle: user ? `Cuenta Apify: ${user}` : 'Token Apify verificado.' }
      }
      return { ok: false, error: r.status === 401 || r.status === 403 ? 'Apify rechazó el token.' : `Apify respondió ${r.status}.` }
    }
    if (id === 'scrapeCreators') {
      const r = await fetchImpl('https://api.scrapecreators.com/v1/tiktok/profile?handle=tiktok', {
        headers: { 'x-api-key': token },
        signal: AbortSignal.timeout(15000)
      })
      if (r.ok) return { ok: true, detalle: 'Scrape Creators verificado.' }
      if (r.status === 401 || r.status === 403) return { ok: false, error: 'Scrape Creators rechazó la API Key.' }
      if (r.status === 402) return { ok: false, error: 'La cuenta de Scrape Creators no tiene créditos disponibles (402).' }
      return { ok: false, error: `Scrape Creators respondió ${r.status}.` }
    }
    if (id === 'tikhub') {
      const r = await fetchImpl('https://api.tikhub.io/api/v1/tikhub/user/get_user_info', {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15000)
      })
      if (r.ok) return { ok: true, detalle: 'TikHub verificado.' }
      return { ok: false, error: r.status === 401 || r.status === 403 ? 'TikHub rechazó el token.' : `TikHub respondió ${r.status}.` }
    }
    if (id === 'tiktokToken') {
      const r = await fetchImpl('https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,username,follower_count', {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15000)
      })
      if (r.ok) {
        const j = await r.json().catch(() => ({}))
        const u = j?.data?.user
        return {
          ok: true,
          detalle: u?.display_name ? `TikTok API: ${u.display_name}` : 'Token TikTok verificado.',
          perfil: u ? { handle: normalizarHandle(u.username || ''), nombrePerfil: u.display_name || '', seguidores: Number(u.follower_count || 0) } : null
        }
      }
      return { ok: false, error: r.status === 401 || r.status === 403 ? 'TikTok rechazó el Access Token (expirado o sin permisos).' : `TikTok API respondió ${r.status}.` }
    }
    return { ok: false, error: `Proveedor desconocido: ${id}` }
  } catch (e) {
    return { ok: false, error: `Sin conexión con ${id} (${e.message}).` }
  }
}

export function leerCuentaPropia(appSupport) {
  return leerJsonSeguro(rutasCreador(appSupport).cuentaPropia, null)
}

export function guardarCuentaPropia(datos, appSupport) {
  escribirJsonSeguro(rutasCreador(appSupport).cuentaPropia, datos)
  return datos
}

export function leerAuditoriasPropias(appSupport) {
  return leerJsonSeguro(rutasCreador(appSupport).auditoriasPropias, { porVideo: {} })
}

export function guardarAuditoriasPropias(datos, appSupport) {
  escribirJsonSeguro(rutasCreador(appSupport).auditoriasPropias, datos)
  return datos
}

export function leerSnapshots(appSupport) {
  return leerJsonSeguro(rutasCreador(appSupport).snapshots, { porVideo: {}, historialPulsos: [] })
}

export function guardarSnapshots(datos, appSupport) {
  escribirJsonSeguro(rutasCreador(appSupport).snapshots, datos)
  return datos
}

export function leerUltimoPulso(appSupport) {
  return leerJsonSeguro(rutasCreador(appSupport).ultimoPulso, null)
}

export function guardarUltimoPulso(datos, appSupport) {
  escribirJsonSeguro(rutasCreador(appSupport).ultimoPulso, datos)
  return datos
}

export function leerBibliotecaFormulas(appSupport) {
  return leerJsonSeguro(rutasCreador(appSupport).biblioteca, { formulas: [] })
}

export function guardarBibliotecaFormulas(datos, appSupport) {
  escribirJsonSeguro(rutasCreador(appSupport).biblioteca, datos)
  return datos
}

/** Estado seguro para la UI de Opciones y StudioDirector (nunca expone claves enteras). */
export function estadoPublicoCreador(appSupport) {
  const cfg = leerConfigCreador(appSupport)
  const proveedores = PROVEEDORES_CREADOR.map((p) => ({
    ...p,
    configurada: Boolean(cfg.claves[p.id]),
    muestra: cfg.claves[p.id] ? enmascararClave(cfg.claves[p.id]) : ''
  }))
  const binarios = detectarBinariosLocales()
  const cuentaPropia = leerCuentaPropia(appSupport)
  const ultimoPulso = leerUltimoPulso(appSupport)
  const biblioteca = leerBibliotecaFormulas(appSupport)
  const listo = Boolean(cfg.nicho.nombre || cfg.nicho.keywords.length || cfg.tiktok.conectado)

  return {
    listo,
    cuentaId: cuentaCreadorActual(appSupport),
    cuentas: listarCuentasCreador(appSupport),
    activoPorDefecto: cfg.activoPorDefecto,
    recomendarAntesDeGenerar: cfg.recomendarAntesDeGenerar,
    deconstruirRitmo: cfg.deconstruirRitmo,
    cruzarSenalesExternas: cfg.cruzarSenalesExternas,
    nicho: cfg.nicho,
    tiktok: cfg.tiktok,
    proveedores,
    binarios,
    rutaDatos: rutasCreador(appSupport).base,
    cuentaPropiaResumen: cuentaPropia ? {
      totalVideos: cuentaPropia.videos?.length || 0,
      actualizadoEn: cuentaPropia.actualizadoEn || null,
      analisis: cuentaPropia.analisis || null
    } : null,
    ultimoPulsoResumen: ultimoPulso ? {
      fecha: ultimoPulso.fecha,
      totalAnalizados: ultimoPulso.totalAnalizados || 0,
      fuentesUsadas: ultimoPulso.fuentesUsadas || [],
      tendenciasConfirmadas: ultimoPulso.tendencias?.confirmadas?.length || 0,
      cisnesNegros: ultimoPulso.tendencias?.cisnesNegros?.length || 0,
      topClusters: (ultimoPulso.tendencias?.confirmadas || []).slice(0, 5),
      topCisnes: (ultimoPulso.tendencias?.cisnesNegros || []).slice(0, 3),
      senalesExternas: (ultimoPulso.senalesExternas || []).slice(0, 5)
    } : null,
    totalFormulasGuardadas: biblioteca?.formulas?.length || 0
  }
}
