// Integración oficial con YouTube (Google OAuth 2.0 Desktop + YouTube Data API v3 + YouTube Analytics API v2):
// - Guarda Client ID / Client Secret y tokens en APP_SUPPORT/credenciales/youtube.json (permisos 0600, fuera del repo).
// - Flujo OAuth loopback en 127.0.0.1 (funciona aunque Google Cloud esté en Cuenta A y el canal en Cuenta B / Brand Account).
// - Sincroniza videos, métricas de YouTube Analytics (% visto, duración media, suscriptores ganados, fuentes de tráfico,
//   términos de búsqueda, curva de retención segundo a segundo) y comentarios recientes, separando Shorts vs. Largo.
// - Sube videos con resumable upload + programación nativa (`publishAt`) + miniatura personalizada (`thumbnails.set`).
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync, chmodSync, renameSync } from 'node:fs'
import fs from 'node:fs/promises'
import http from 'node:http'
import crypto from 'node:crypto'
import { execFile } from 'node:child_process'
import { basename, extname, join } from 'node:path'
import os from 'node:os'

const DEFAULT_APP_SUPPORT = join(os.homedir(), 'Library', 'Application Support', 'TRAMA Studio')

export const YOUTUBE_SCOPES = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly'
]

const CRED_PATH = (appSupport = DEFAULT_APP_SUPPORT) => join(appSupport, 'credenciales', 'youtube.json')
const DATA_PATH = (appSupport = DEFAULT_APP_SUPPORT) => join(appSupport, 'data', 'creador', 'youtube-propio.json')

function escribirJsonSeguro(ruta, valor, modo = 0o600) {
  mkdirSync(join(ruta, '..'), { recursive: true })
  const tmp = `${ruta}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(tmp, JSON.stringify(valor, null, 2), { encoding: 'utf8', mode: modo })
  try { chmodSync(tmp, modo) } catch {}
  renameSync(tmp, ruta)
  try { chmodSync(ruta, modo) } catch {}
}

function leerJson(ruta, fallback = null) {
  try {
    if (!existsSync(ruta)) return fallback
    return JSON.parse(readFileSync(ruta, 'utf8'))
  } catch {
    return fallback
  }
}

export function leerCredencialesYouTube(appSupport = DEFAULT_APP_SUPPORT) {
  return leerJson(CRED_PATH(appSupport), {}) || {}
}

export function guardarCredencialesYouTube(parche = {}, appSupport = DEFAULT_APP_SUPPORT) {
  const actual = leerCredencialesYouTube(appSupport)
  const siguiente = { ...actual }
  if (parche.clientId !== undefined) siguiente.clientId = String(parche.clientId || '').trim()
  if (parche.clientSecret !== undefined) siguiente.clientSecret = String(parche.clientSecret || '').trim()
  if (parche.tokens !== undefined) siguiente.tokens = parche.tokens
  if (parche.canal !== undefined) siguiente.canal = parche.canal
  if (parche.ultimaSincronizacion !== undefined) siguiente.ultimaSincronizacion = parche.ultimaSincronizacion
  siguiente.actualizadoEn = new Date().toISOString()
  escribirJsonSeguro(CRED_PATH(appSupport), siguiente, 0o600)
  return siguiente
}

export function desconectarYouTube(appSupport = DEFAULT_APP_SUPPORT) {
  const actual = leerCredencialesYouTube(appSupport)
  const siguiente = {
    clientId: actual.clientId || '',
    clientSecret: actual.clientSecret || '',
    tokens: null,
    canal: null,
    actualizadoEn: new Date().toISOString()
  }
  escribirJsonSeguro(CRED_PATH(appSupport), siguiente, 0o600)
  return siguiente
}

export function leerCuentaYouTube(appSupport = DEFAULT_APP_SUPPORT) {
  return leerJson(DATA_PATH(appSupport), null)
}

export function guardarCuentaYouTube(datos, appSupport = DEFAULT_APP_SUPPORT) {
  escribirJsonSeguro(DATA_PATH(appSupport), datos, 0o644)
  return datos
}

const enmascarar = (s = '') => {
  const v = String(s || '')
  if (!v) return ''
  if (v.length <= 10) return '•'.repeat(v.length)
  return `${v.slice(0, 8)}…${v.slice(-6)}`
}

/** Convierte duración ISO 8601 de YouTube (PT1M24S, PT28S, PT1H2M3S) a segundos. */
export function parseDuracionIso8601(iso = '') {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i.exec(String(iso || '').trim())
  if (!m) return 0
  return (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Math.round(Number(m[3] || 0))
}

const mediana = (nums = []) => {
  const arr = nums.filter((n) => Number.isFinite(n)).sort((a, b) => a - b)
  if (!arr.length) return 0
  const m = Math.floor(arr.length / 2)
  return arr.length % 2 ? arr[m] : (arr[m - 1] + arr[m]) / 2
}

const promedio = (nums = []) => {
  const arr = nums.filter((n) => Number.isFinite(n))
  if (!arr.length) return 0
  return arr.reduce((a, b) => a + b, 0) / arr.length
}

const redondear = (v, d = 1) => Math.round(Number(v || 0) * 10 ** d) / 10 ** d

/** Analiza los videos de YouTube separando Shorts (<= 180 s o #shorts) de Videos Largos. */
export function analizarCuentaYouTube(videos = []) {
  const lista = Array.isArray(videos) ? videos : []
  const publicados = lista.filter((v) => v.privacidad === 'public' || (!v.publishAt && v.vistas > 0))
  const programados = lista
    .filter((v) => Boolean(v.publishAt) && v.privacidad === 'private')
    .sort((a, b) => String(a.publishAt).localeCompare(String(b.publishAt)))

  const resumirGrupo = (grupo) => {
    if (!grupo.length) return null
    const vistas = grupo.map((v) => Number(v.vistas || 0))
    const medVistas = Math.round(mediana(vistas))
    const conPct = grupo.filter((v) => Number.isFinite(v.analytics?.porcentajeMedioVisto))
    const conDur = grupo.filter((v) => Number.isFinite(v.analytics?.duracionMediaSeg))
    const subsTot = grupo.reduce((s, v) => s + Number(v.analytics?.suscriptoresGanados || 0), 0)
    const ordenados = [...grupo].sort((a, b) => (b.vistas || 0) - (a.vistas || 0))
    return {
      totalVideos: grupo.length,
      medianaVistas: medVistas,
      vistasTotales: vistas.reduce((a, b) => a + b, 0),
      porcentajeMedioVisto: conPct.length ? redondear(promedio(conPct.map((v) => v.analytics.porcentajeMedioVisto)), 1) : null,
      duracionMediaVistaSeg: conDur.length ? redondear(promedio(conDur.map((v) => v.analytics.duracionMediaSeg)), 1) : null,
      suscriptoresGanados: subsTot,
      topVideos: ordenados.slice(0, 3).map((v) => ({
        id: v.id,
        titulo: v.titulo,
        vistas: v.vistas,
        duracionSeg: v.duracionSeg,
        porcentajeMedioVisto: v.analytics?.porcentajeMedioVisto ?? null,
        suscriptoresGanados: v.analytics?.suscriptoresGanados ?? null,
        url: v.url
      })),
      videosFlojos: [...ordenados].reverse().slice(0, 3).map((v) => ({
        id: v.id,
        titulo: v.titulo,
        vistas: v.vistas,
        duracionSeg: v.duracionSeg,
        porcentajeMedioVisto: v.analytics?.porcentajeMedioVisto ?? null,
        url: v.url
      }))
    }
  }

  const shorts = publicados.filter((v) => v.esShort)
  const largos = publicados.filter((v) => !v.esShort)

  return {
    tieneDatos: lista.length > 0,
    totalVideos: lista.length,
    totalPublicados: publicados.length,
    totalProgramados: programados.length,
    shorts: resumirGrupo(shorts),
    largos: resumirGrupo(largos),
    programados: programados.map((v) => ({
      id: v.id,
      titulo: v.titulo,
      publishAt: v.publishAt,
      esShort: v.esShort,
      url: v.url
    }))
  }
}

/**
 * Empareja videos de TikTok y YouTube Shorts por similitud de título para mostrar comparativa cruzada
 * en el Laboratorio y el Modo Creador.
 */
export function cruzarTikTokYYouTube(videosTikTok = [], videosYouTube = []) {
  const norm = (s = '') => String(s || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/#\w+/g, ' ')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['para', 'como', 'este', 'esta', 'esto', 'pero', 'solo', 'todo', 'toda', 'con', 'sin', 'por', 'que', 'los', 'las', 'una', 'unos', 'del', 'tus', 'mas'].includes(w))

  const ytShorts = (Array.isArray(videosYouTube) ? videosYouTube : []).filter((v) => v.esShort)
  const ttList = Array.isArray(videosTikTok) ? videosTikTok : []
  const cruces = []
  const ytUsados = new Set()

  for (const tt of ttList) {
    const setT = new Set(norm(tt.titulo))
    if (setT.size < 2) continue
    let mejor = null
    let mejorScore = 0
    for (const yt of ytShorts) {
      if (ytUsados.has(yt.id)) continue
      const setY = new Set(norm(yt.titulo))
      if (!setY.size) continue
      let inter = 0
      for (const w of setT) if (setY.has(w)) inter++
      const score = inter / Math.min(setT.size, setY.size)
      if (score >= 0.45 && inter >= 2 && score > mejorScore) {
        mejorScore = score
        mejor = yt
      }
    }
    if (mejor) {
      ytUsados.add(mejor.id)
      cruces.push({
        titulo: mejor.titulo || tt.titulo,
        tiktok: { vistas: tt.vistas || 0, guardados: tt.guardados || 0, compartidos: tt.compartidos || 0, duracionSeg: tt.duracionSeg || null },
        youtube: {
          vistas: mejor.vistas || 0,
          porcentajeMedioVisto: mejor.analytics?.porcentajeMedioVisto ?? null,
          duracionMediaSeg: mejor.analytics?.duracionMediaSeg ?? null,
          suscriptoresGanados: mejor.analytics?.suscriptoresGanados ?? null,
          duracionSeg: mejor.duracionSeg || null
        }
      })
    }
  }
  return cruces
}

/**
 * Sugiere la próxima fecha/hora óptima para programar un video en YouTube, respetando:
 * - Ventana horaria local preferida (por defecto 16:30 hora local, entre 4:00 y 5:00 PM).
 * - Cadencia mínima entre publicaciones (por defecto 2 días después del último video publicado o programado).
 */
export function sugerirProximoHorarioYouTube(cuentaYouTube = null, { horaLocal = 16, minutoLocal = 30, diasCadencia = 2 } = {}) {
  const ahora = new Date()
  const videos = cuentaYouTube?.videos || []
  const fechas = videos
    .map((v) => v.publishAt || v.publicadoEn)
    .filter(Boolean)
    .map((iso) => new Date(iso))
    .filter((d) => Number.isFinite(d.getTime()))
    .sort((a, b) => b.getTime() - a.getTime())

  let base = new Date(ahora.getTime())
  if (fechas.length) {
    const ultima = fechas[0]
    const siguientePorCadencia = new Date(ultima.getTime() + diasCadencia * 24 * 3600 * 1000)
    if (siguientePorCadencia > base) base = siguientePorCadencia
  }

  const propuesta = new Date(base.getFullYear(), base.getMonth(), base.getDate(), horaLocal, minutoLocal, 0, 0)
  // Si la hora de hoy ya pasó (o falta menos de 30 min), empujar al día siguiente
  if (propuesta.getTime() < ahora.getTime() + 30 * 60 * 1000) {
    propuesta.setDate(propuesta.getDate() + 1)
  }

  const pad = (n) => String(n).padStart(2, '0')
  const localInput = `${propuesta.getFullYear()}-${pad(propuesta.getMonth() + 1)}-${pad(propuesta.getDate())}T${pad(propuesta.getHours())}:${pad(propuesta.getMinutes())}`
  return {
    isoUtc: propuesta.toISOString(),
    localInput,
    motivo: fechas.length
      ? `Respetando ${diasCadencia} días desde tu último video (${fechas[0].toISOString().slice(0, 10)}) en ventana ${horaLocal}:${pad(minutoLocal)}.`
      : `Próxima ventana óptima a las ${horaLocal}:${pad(minutoLocal)} hora local.`
  }
}

// ───────────────────────── OAuth 2.0 + Fetch autenticado ─────────────────────────

async function fetchJson(url, opts = {}) {
  const r = await fetch(url, opts)
  const txt = await r.text()
  let data = null
  try { data = txt ? JSON.parse(txt) : null } catch {}
  if (!r.ok) {
    const msg = data?.error?.message || data?.error_description || data?.error || txt.slice(0, 260) || `HTTP ${r.status}`
    const err = new Error(msg)
    err.status = r.status
    err.data = data
    throw err
  }
  return data
}

export async function obtenerAccessTokenYouTube(appSupport = DEFAULT_APP_SUPPORT) {
  const cred = leerCredencialesYouTube(appSupport)
  if (!cred.clientId || !cred.clientSecret) {
    throw Object.assign(new Error('Faltan Client ID y Client Secret de Google Cloud para YouTube.'), { status: 400 })
  }
  const tk = cred.tokens
  if (!tk?.access_token && !tk?.refresh_token) {
    throw Object.assign(new Error('Tu canal de YouTube aún no está conectado. Pulsa «Conectar YouTube».'), { status: 401 })
  }
  const expiraPronto = !tk.access_token || !tk.expiry_date || (Date.now() > tk.expiry_date - 120_000)
  if (!expiraPronto) return tk.access_token

  if (!tk.refresh_token) {
    throw Object.assign(new Error('Tu sesión de YouTube caducó y no hay refresh token. Vuelve a pulsar «Conectar YouTube».'), { status: 401 })
  }
  const body = new URLSearchParams({
    client_id: cred.clientId,
    client_secret: cred.clientSecret,
    refresh_token: tk.refresh_token,
    grant_type: 'refresh_token'
  })
  let renovado
  try {
    renovado = await fetchJson('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString()
    })
  } catch (e) {
    if (String(e.message).includes('invalid_grant')) {
      throw Object.assign(new Error('El token de YouTube caducó (en modo Testing de Google caduca cada 7 días). Vuelve a pulsar «Conectar YouTube».'), { status: 401 })
    }
    throw e
  }
  const nuevosTokens = {
    ...tk,
    access_token: renovado.access_token,
    expiry_date: Date.now() + Number(renovado.expires_in || 3500) * 1000,
    scope: renovado.scope || tk.scope
  }
  guardarCredencialesYouTube({ tokens: nuevosTokens }, appSupport)
  return nuevosTokens.access_token
}

async function apiGet(url, token) {
  return fetchJson(url, { headers: { Authorization: `Bearer ${token}` } })
}

async function obtenerInfoCanal(token) {
  const data = await apiGet('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true', token)
  const ch = data?.items?.[0]
  if (!ch) throw new Error('Esta cuenta de Google no tiene un canal de YouTube activo (o elegiste un perfil sin canal).')
  return {
    id: ch.id,
    titulo: ch.snippet?.title || 'Canal de YouTube',
    handle: ch.snippet?.customUrl || '',
    thumbnail: ch.snippet?.thumbnails?.default?.url || '',
    suscriptores: Number(ch.statistics?.subscriberCount || 0),
    vistasTotales: Number(ch.statistics?.viewCount || 0),
    videosTotales: Number(ch.statistics?.videoCount || 0),
    uploadsPlaylistId: ch.contentDetails?.relatedPlaylists?.uploads || ''
  }
}

function abrirEnNavegador(url) {
  if (process.platform === 'darwin') {
    execFile('open', [url], () => {})
  } else if (process.platform === 'win32') {
    execFile('cmd', ['/c', 'start', '', url], () => {})
  } else {
    execFile('xdg-open', [url], () => {})
  }
}

// ───────────────────────── Motor stateful (OAuth + Sync + Upload) ─────────────────────────

export function crearMotorYouTube(appSupport = DEFAULT_APP_SUPPORT) {
  let oauthActivo = null // { server, timer, authUrl, iniciadoEn }
  const syncEstado = { activo: false, fase: '', error: '', aviso: '', terminado: null }
  const uploadEstado = { activo: false, progreso: 0, fase: '', error: '', ultimo: null }

  function cancelarOAuthActivo() {
    if (!oauthActivo) return
    try { clearTimeout(oauthActivo.timer) } catch {}
    try { oauthActivo.server.close() } catch {}
    oauthActivo = null
  }

  function estadoPublico() {
    const cred = leerCredencialesYouTube(appSupport)
    const cuenta = leerCuentaYouTube(appSupport)
    const analisis = cuenta?.videos ? analizarCuentaYouTube(cuenta.videos) : null
    const tieneCredenciales = Boolean(cred.clientId && cred.clientSecret)
    const conectado = Boolean(tieneCredenciales && (cred.tokens?.refresh_token || cred.tokens?.access_token))
    return {
      tieneCredenciales,
      clientIdMask: enmascarar(cred.clientId),
      conectado,
      conectando: Boolean(oauthActivo),
      authUrl: oauthActivo?.authUrl || null,
      canal: cred.canal || cuenta?.canal || null,
      ultimaSincronizacion: cuenta?.actualizadoEn || cred.ultimaSincronizacion || null,
      totalVideos: cuenta?.videos?.length || 0,
      analyticsDisponible: Boolean(cuenta?.analyticsOk),
      resumen28d: cuenta?.resumen28d || null,
      analisis,
      proximoHorarioSugerido: sugerirProximoHorarioYouTube(cuenta),
      sync: { ...syncEstado },
      upload: { ...uploadEstado }
    }
  }

  /** Abre el flujo OAuth 2.0 loopback en 127.0.0.1 y espera a que el usuario autorice su canal. */
  async function iniciarConexionOAuth({ onFin = () => {} } = {}) {
    const cred = leerCredencialesYouTube(appSupport)
    if (!cred.clientId || !cred.clientSecret) {
      throw Object.assign(new Error('Primero guarda tu Client ID y Client Secret de Google Cloud.'), { status: 400 })
    }
    cancelarOAuthActivo()

    const state = crypto.randomBytes(16).toString('hex')
    const server = http.createServer(async (req, res) => {
      try {
        const u = new URL(req.url || '/', 'http://127.0.0.1')
        if (u.pathname !== '/oauth2callback') {
          res.writeHead(404)
          res.end('Not found')
          return
        }
        const errParam = u.searchParams.get('error')
        const code = u.searchParams.get('code')
        const st = u.searchParams.get('state')
        if (errParam || !code || st !== state) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end(`<html><body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:40px"><h2>No se pudo conectar YouTube</h2><p>${errParam || 'Autorización cancelada o estado inválido.'}</p><p>Puedes cerrar esta pestaña.</p></body></html>`)
          cancelarOAuthActivo()
          onFin({ ok: false, error: errParam || 'cancelado' })
          return
        }
        const port = server.address().port
        const redirectUri = `http://127.0.0.1:${port}/oauth2callback`
        const tokenBody = new URLSearchParams({
          code,
          client_id: cred.clientId,
          client_secret: cred.clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code'
        })
        const tok = await fetchJson('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: tokenBody.toString()
        })
        const tokens = {
          access_token: tok.access_token,
          refresh_token: tok.refresh_token || cred.tokens?.refresh_token || '',
          expiry_date: Date.now() + Number(tok.expires_in || 3500) * 1000,
          scope: tok.scope || YOUTUBE_SCOPES.join(' ')
        }
        const canal = await obtenerInfoCanal(tokens.access_token)
        guardarCredencialesYouTube({ tokens, canal }, appSupport)
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(`<html><body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:48px;text-align:center"><h1 style="color:#34d399">✓ YouTube conectado</h1><p style="font-size:18px">Canal: <strong>${canal.titulo}</strong> ${canal.handle ? `(${canal.handle})` : ''}</p><p style="color:#94a3b8">TRAMA Studio ya está sincronizando tus métricas. Puedes cerrar esta pestaña.</p></body></html>`)
        cancelarOAuthActivo()
        // Lanzar sincronización inicial automáticamente
        sincronizarTodo({ onFin: () => onFin({ ok: true, canal }) }).catch(() => onFin({ ok: true, canal }))
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(`<html><body style="font-family:system-ui;background:#0f172a;color:#fca5a5;padding:40px"><h2>Error conectando YouTube</h2><pre>${String(e.message)}</pre></body></html>`)
        cancelarOAuthActivo()
        onFin({ ok: false, error: e.message })
      }
    })

    await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
    const { port } = server.address()
    const redirectUri = `http://127.0.0.1:${port}/oauth2callback`
    const params = new URLSearchParams({
      client_id: cred.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: YOUTUBE_SCOPES.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state
    })
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
    const timer = setTimeout(() => { cancelarOAuthActivo() }, 5 * 60 * 1000)
    oauthActivo = { server, timer, authUrl, iniciadoEn: new Date().toISOString() }
    abrirEnNavegador(authUrl)
    return { authUrl, redirectUri }
  }

  /** Sincroniza canal, últimos 50 videos, Analytics (28d + por video + retención + tráfico + búsquedas) y comentarios. */
  async function sincronizarTodo({ onFin = () => {} } = {}) {
    if (syncEstado.activo) return leerCuentaYouTube(appSupport)
    syncEstado.activo = true
    syncEstado.fase = 'Renovando sesión de Google…'
    syncEstado.error = ''
    syncEstado.aviso = ''

    try {
      const token = await obtenerAccessTokenYouTube(appSupport)

      syncEstado.fase = 'Leyendo canal y lista de videos…'
      const canal = await obtenerInfoCanal(token)

      let videoIds = []
      if (canal.uploadsPlaylistId) {
        const pl = await apiGet(`https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&playlistId=${encodeURIComponent(canal.uploadsPlaylistId)}&maxResults=50`, token)
        videoIds = (pl?.items || []).map((it) => it.contentDetails?.videoId).filter(Boolean)
      }

      const videos = []
      for (let i = 0; i < videoIds.length; i += 50) {
        const lote = videoIds.slice(i, i + 50)
        const det = await apiGet(`https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics,status&id=${lote.join(',')}`, token)
        for (const it of det?.items || []) {
          const dur = parseDuracionIso8601(it.contentDetails?.duration)
          const titulo = it.snippet?.title || ''
          const desc = it.snippet?.description || ''
          const esShort = dur > 0 && dur <= 180 && (dur <= 65 || /#shorts?\b/i.test(`${titulo} ${desc}`) || true)
          // Nota: en YouTube, los videos <= 180 s verticales son Shorts; si es > 180 s siempre es video largo.
          const formatoShort = dur > 0 && dur <= 180
          videos.push({
            id: it.id,
            titulo,
            descripcion: desc.slice(0, 600),
            publicadoEn: it.snippet?.publishedAt || '',
            publishAt: it.status?.publishAt || null,
            privacidad: it.status?.privacyStatus || 'public',
            duracionSeg: dur,
            esShort: formatoShort && esShort,
            vistas: Number(it.statistics?.viewCount || 0),
            likes: Number(it.statistics?.likeCount || 0),
            comentarios: Number(it.statistics?.commentCount || 0),
            thumbnail: it.snippet?.thumbnails?.medium?.url || it.snippet?.thumbnails?.default?.url || '',
            url: formatoShort ? `https://www.youtube.com/shorts/${it.id}` : `https://www.youtube.com/watch?v=${it.id}`,
            studioUrl: `https://studio.youtube.com/video/${it.id}/edit`,
            analytics: null,
            comentariosTop: []
          })
        }
      }

      // ───── YouTube Analytics API v2 ─────
      syncEstado.fase = 'Leyendo YouTube Analytics (retención, tráfico y suscriptores)…'
      const hoy = new Date().toISOString().slice(0, 10)
      const hace28 = new Date(Date.now() - 28 * 86400e3).toISOString().slice(0, 10)
      const hace90 = new Date(Date.now() - 90 * 86400e3).toISOString().slice(0, 10)
      const anaBase = 'https://youtubeanalytics.googleapis.com/v2/reports'
      let analyticsOk = false
      let resumen28d = null
      let fuentesTrafico28d = []
      let terminosBusqueda28d = []

      try {
        // 1. Resumen general 28 días
        const rGen = await apiGet(`${anaBase}?ids=channel==MINE&startDate=${hace28}&endDate=${hoy}&metrics=views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost,likes,shares,comments`, token)
        const fila = rGen?.rows?.[0]
        if (fila) {
          analyticsOk = true
          resumen28d = {
            desde: hace28,
            hasta: hoy,
            vistas: Number(fila[0] || 0),
            minutosVistos: Number(fila[1] || 0),
            duracionMediaSeg: redondear(fila[2], 1),
            porcentajeMedioVisto: redondear(fila[3], 1),
            suscriptoresGanados: Number(fila[4] || 0),
            suscriptoresPerdidos: Number(fila[5] || 0),
            likes: Number(fila[6] || 0),
            compartidos: Number(fila[7] || 0),
            comentarios: Number(fila[8] || 0)
          }
        }

        // 2. Métricas por video (últimos 90 días, hasta 50 videos)
        const rVid = await apiGet(`${anaBase}?ids=channel==MINE&startDate=${hace90}&endDate=${hoy}&dimensions=video&metrics=views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,likes,comments,shares&sort=-views&maxResults=50`, token)
        const porId = new Map()
        for (const row of rVid?.rows || []) {
          porId.set(row[0], {
            vistas: Number(row[1] || 0),
            minutosVistos: Number(row[2] || 0),
            duracionMediaSeg: redondear(row[3], 1),
            porcentajeMedioVisto: redondear(row[4], 1),
            suscriptoresGanados: Number(row[5] || 0),
            likes: Number(row[6] || 0),
            comentarios: Number(row[7] || 0),
            compartidos: Number(row[8] || 0),
            curvaRetencion: []
          })
        }
        for (const v of videos) {
          if (porId.has(v.id)) v.analytics = porId.get(v.id)
        }

        // 3. Fuentes de tráfico (28d)
        try {
          const rTr = await apiGet(`${anaBase}?ids=channel==MINE&startDate=${hace28}&endDate=${hoy}&dimensions=insightTrafficSourceType&metrics=views,estimatedMinutesWatched&sort=-views&maxResults=10`, token)
          fuentesTrafico28d = (rTr?.rows || []).map(([fuente, vistas, min]) => ({ fuente, vistas: Number(vistas || 0), minutosVistos: Number(min || 0) }))
        } catch {}

        // 4. Términos de búsqueda (28d)
        try {
          const rBusq = await apiGet(`${anaBase}?ids=channel==MINE&startDate=${hace28}&endDate=${hoy}&dimensions=insightTrafficSourceDetail&filters=insightTrafficSourceType==YT_SEARCH&metrics=views&sort=-views&maxResults=10`, token)
          terminosBusqueda28d = (rBusq?.rows || []).map(([termino, vistas]) => ({ termino, vistas: Number(vistas || 0) }))
        } catch {}

        // 5. Curva de retención segundo a segundo para los 8 videos públicos más recientes
        syncEstado.fase = 'Leyendo curvas de retención de tus videos recientes…'
        const recientesPublicos = videos.filter((v) => v.privacidad === 'public' && v.vistas > 0).slice(0, 8)
        for (const v of recientesPublicos) {
          try {
            const rRet = await apiGet(`${anaBase}?ids=channel==MINE&startDate=${hace90}&endDate=${hoy}&dimensions=elapsedVideoTimeRatio&metrics=audienceWatchRatio,relativeRetentionPerformance&filters=video==${v.id}`, token)
            const filas = rRet?.rows || []
            if (filas.length) {
              // Muestreamos hitos clave (5%, 10%, 25%, 50%, 75%, 100%) para tener diagnóstico compacto
              const hitos = [0.05, 0.10, 0.25, 0.50, 0.75, 0.95]
              const curva = hitos.map((target) => {
                const cercano = filas.reduce((a, b) => Math.abs(b[0] - target) < Math.abs(a[0] - target) ? b : a, filas[0])
                return {
                  pctVideo: Math.round(Number(cercano[0]) * 100),
                  retencionPct: redondear(Number(cercano[1]) * 100, 1),
                  relativaPct: cercano[2] != null ? redondear(Number(cercano[2]) * 100, 1) : null
                }
              })
              if (!v.analytics) v.analytics = { vistas: v.vistas, curvaRetencion: curva }
              else v.analytics.curvaRetencion = curva
            }
          } catch {}
        }
      } catch (e) {
        syncEstado.aviso = `YouTube Analytics no respondió aún (${e.message}). Verifica que «YouTube Analytics API» esté habilitada en Google Cloud.`
      }

      // 6. Comentarios recientes (últimos 5 videos públicos con comentarios)
      for (const v of videos.filter((x) => x.privacidad === 'public' && x.comentarios > 0).slice(0, 5)) {
        try {
          const rCom = await apiGet(`https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&videoId=${v.id}&order=relevance&maxResults=5`, token)
          v.comentariosTop = (rCom?.items || []).map((c) => ({
            autor: c.snippet?.topLevelComment?.snippet?.authorDisplayName || '',
            texto: String(c.snippet?.topLevelComment?.snippet?.textOriginal || '').slice(0, 220),
            likes: Number(c.snippet?.topLevelComment?.snippet?.likeCount || 0)
          }))
        } catch {}
      }

      const actualizadoEn = new Date().toISOString()
      const analisis = analizarCuentaYouTube(videos)
      const cuenta = {
        actualizadoEn,
        canal,
        analyticsOk,
        resumen28d,
        fuentesTrafico28d,
        terminosBusqueda28d,
        analisis,
        videos
      }
      guardarCuentaYouTube(cuenta, appSupport)
      guardarCredencialesYouTube({ canal, ultimaSincronizacion: actualizadoEn }, appSupport)
      syncEstado.terminado = actualizadoEn
      syncEstado.fase = ''
      onFin({ ok: true, cuenta })
      return cuenta
    } catch (e) {
      syncEstado.error = e.message
      onFin({ ok: false, error: e.message })
      throw e
    } finally {
      syncEstado.activo = false
    }
  }

  /**
   * Sube un MP4 local a YouTube usando el protocolo oficial Resumable Upload.
   * Si se indica `publishAt` (ISO-8601), YouTube exige `privacyStatus: 'private'` y lo publica automáticamente a esa hora.
   */
  async function subirVideo({
    videoPath,
    titulo,
    descripcion = '',
    etiquetas = [],
    categoriaId = '28',
    privacidad = 'private',
    publishAt = null,
    madeForKids = false,
    miniaturaPath = null,
    subirMiniatura = false,
    onProgreso = () => {}
  }) {
    if (!videoPath || !existsSync(videoPath)) {
      throw Object.assign(new Error('No se encontró el archivo MP4 del video.'), { status: 400 })
    }
    const cleanTitle = String(titulo || basename(videoPath, extname(videoPath))).trim().slice(0, 100)
    if (!cleanTitle) throw Object.assign(new Error('El título es obligatorio.'), { status: 400 })

    const token = await obtenerAccessTokenYouTube(appSupport)
    uploadEstado.activo = true
    uploadEstado.progreso = 5
    uploadEstado.fase = 'Iniciando subida oficial a YouTube…'
    uploadEstado.error = ''

    try {
      const stat = statSync(videoPath)
      const tags = (Array.isArray(etiquetas) ? etiquetas : String(etiquetas || '').split(','))
        .map((t) => String(t).replace(/^#/, '').trim())
        .filter(Boolean)
        .slice(0, 25)

      let publishIso = null
      if (publishAt) {
        const d = new Date(publishAt)
        if (!Number.isFinite(d.getTime()) || d.getTime() < Date.now() + 60_000) {
          throw Object.assign(new Error('La fecha/hora de programación debe ser al menos 1 minuto en el futuro.'), { status: 400 })
        }
        publishIso = d.toISOString()
      }

      // YouTube exige privacyStatus='private' cuando se especifica publishAt
      const privacyStatus = publishIso ? 'private' : (['public', 'unlisted', 'private'].includes(privacidad) ? privacidad : 'private')

      const metadata = {
        snippet: {
          title: cleanTitle,
          description: String(descripcion || '').slice(0, 5000),
          tags,
          categoryId: String(categoriaId || '28'),
          defaultLanguage: 'es',
          defaultAudioLanguage: 'es'
        },
        status: {
          privacyStatus,
          selfDeclaredMadeForKids: Boolean(madeForKids),
          ...(publishIso ? { publishAt: publishIso } : {})
        }
      }

      // 1. Iniciar sesión de subida resumable
      const initRes = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Length': String(stat.size),
          'X-Upload-Content-Type': 'video/mp4'
        },
        body: JSON.stringify(metadata)
      })
      if (!initRes.ok) {
        const errTxt = await initRes.text()
        let msg = errTxt
        try { msg = JSON.parse(errTxt)?.error?.message || msg } catch {}
        throw new Error(`YouTube rechazó el inicio de subida: ${msg}`)
      }
      const uploadUrl = initRes.headers.get('location')
      if (!uploadUrl) throw new Error('YouTube no devolvió URL de subida resumable.')

      // 2. Subir el MP4 en bloque (los Shorts/videos de TRAMA suelen pesar 10–150 MB)
      uploadEstado.progreso = 25
      uploadEstado.fase = `Subiendo ${(stat.size / 1048576).toFixed(1)} MB a YouTube…`
      onProgreso(25)

      const buffer = await fs.readFile(videoPath)
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Length': String(buffer.length),
          'Content-Type': 'video/mp4'
        },
        body: buffer
      })
      const putTxt = await putRes.text()
      let videoCreado = null
      try { videoCreado = putTxt ? JSON.parse(putTxt) : null } catch {}
      if (!putRes.ok || !videoCreado?.id) {
        const msg = videoCreado?.error?.message || putTxt.slice(0, 260) || `HTTP ${putRes.status}`
        throw new Error(`Error subiendo el archivo a YouTube: ${msg}`)
      }

      uploadEstado.progreso = 85
      onProgreso(85)

      // 3. Subir miniatura personalizada (opcional, útil en 16:9)
      let miniaturaSubida = false
      let avisoMiniatura = ''
      if (subirMiniatura && miniaturaPath && existsSync(miniaturaPath)) {
        uploadEstado.fase = 'Subiendo miniatura personalizada…'
        try {
          const imgBuf = await fs.readFile(miniaturaPath)
          const mime = extname(miniaturaPath).toLowerCase() === '.jpg' || extname(miniaturaPath).toLowerCase() === '.jpeg' ? 'image/jpeg' : 'image/png'
          const thRes = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoCreado.id)}&uploadType=media`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': mime },
            body: imgBuf
          })
          if (thRes.ok) miniaturaSubida = true
          else avisoMiniatura = `No se pudo subir la miniatura (${thRes.status}; requiere canal verificado por teléfono y no aplica a Shorts).`
        } catch (e) {
          avisoMiniatura = `Miniatura omitida: ${e.message}`
        }
      }

      const resultado = {
        videoId: videoCreado.id,
        titulo: videoCreado.snippet?.title || cleanTitle,
        privacidad: videoCreado.status?.privacyStatus || privacyStatus,
        publishAt: videoCreado.status?.publishAt || publishIso,
        url: `https://www.youtube.com/watch?v=${videoCreado.id}`,
        studioUrl: `https://studio.youtube.com/video/${videoCreado.id}/edit`,
        miniaturaSubida,
        avisoMiniatura,
        notaAuditoria: 'Si tu proyecto de Google Cloud aún está en modo Testing (sin auditoría de YouTube API), Google mantiene los videos subidos por API en Privado hasta aprobar la verificación; puedes revisarlo o ajustarlo en YouTube Studio.',
        subidoEn: new Date().toISOString()
      }
      uploadEstado.progreso = 100
      uploadEstado.fase = ''
      uploadEstado.ultimo = resultado
      onProgreso(100)
      // Refrescar lista local en segundo plano
      sincronizarTodo().catch(() => {})
      return resultado
    } catch (e) {
      uploadEstado.error = e.message
      throw e
    } finally {
      uploadEstado.activo = false
    }
  }

  return {
    estadoPublico,
    iniciarConexionOAuth,
    cancelarOAuthActivo,
    sincronizarTodo,
    subirVideo,
    leerCuenta: () => leerCuentaYouTube(appSupport),
    guardarCredenciales: (p) => guardarCredencialesYouTube(p, appSupport),
    desconectar: () => desconectarYouTube(appSupport)
  }
}
