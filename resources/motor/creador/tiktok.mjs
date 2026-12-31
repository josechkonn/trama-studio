// Motor de conexión con TikTok (cuenta propia + pulso multi-fuente de tendencias).
//
// Soporta múltiples caminos reales sin bloquear al usuario por falta de APIs de pago:
//   1. Cuenta propia de TikTok:
//      - Conexión directa por navegador Chrome persistente (Playwright CDP) donde el usuario inicia sesión
//        en tiktok.com / studio.tiktok.com (si sale CAPTCHA lo resuelve el usuario en su ventana visible).
//      - Sincronización vía Scrape Creators, Apify, TikHub o TikTok Display API si están configurados.
//      - Importación directa de métricas (JSON o CSV exportado de TikTok Studio) como respaldo universal.
//   2. Pulso de Tendencias del Nicho:
//      - Apify (TikTok Creative Center / Keyword / Watchlist)
//      - Scrape Creators (Search / Watchlist / Comments)
//      - TikHub (respaldo)
//      - Señales externas cross-platform gratuitas (Reddit + Google News RSS) siempre disponibles.
import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { copyFileSync, existsSync, mkdirSync, rmSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { comandoBuscarProcesos, navegadoresSistema } from '../plataforma.mjs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import {
  leerConfigCreador,
  guardarConfigCreador,
  rutasCreador,
  leerCuentaPropia,
  guardarCuentaPropia,
  leerAuditoriasPropias,
  guardarAuditoriasPropias,
  leerSnapshots,
  guardarSnapshots,
  guardarUltimoPulso,
  normalizarHandle,
  comprobarHandleDeCuenta,
  detectarBinariosLocales
} from './config.mjs'
import {
  conCuentaCreador,
  cuentaCreadorActual,
  desplazamientoPuerto,
  filtroProyectosDeCuenta
} from './cuentas.mjs'

const execFileAsync = promisify(execFile)
import {
  puntuarVideos,
  agruparTendencias,
  analizarCuentaPropia,
  coincidenciaTexto,
  compararGanchosPropios,
  creadorAlineado,
  verificarAlineacionNicho
} from './algoritmo.mjs'
import {
  descargarVideoReferencia,
  analizarRitmoVideo
} from './deconstructor.mjs'

const PUERTO_CDP_TIKTOK = Number(process.env.TRAMA_TIKTOK_CDP_PORT || 9355)

export const NAVEGADORES = navegadoresSistema()

const espera = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * TikTok session cookies (names only, never values) in a copy of Chrome's Cookies database.
 * Uses Node's built-in SQLite (Node 22.5+; Electron 45 ships Node 24), so it works where the
 * `sqlite3` command does not exist, such as stock Windows. Loaded lazily to keep startup quiet.
 */
export function contarCookiesSesion(archivo) {
  if (!existsSync(archivo)) return 0
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite')
  const db = new DatabaseSync(archivo)
  try {
    const fila = db.prepare("select count(*) as n from cookies where host_key like '%tiktok.com' and name in ('sessionid','sessionid_ss','sid_tt') and expires_utc > 0").get()
    return Number(fila?.n) || 0
  } finally {
    db.close()
  }
}

/**
 * Lee los últimos proyectos guardados en el workspace de TRAMA para cruzar fórmulas/estilos repetidos.
 * `incluir(proyectoId)` deja solo los de una cuenta (ver filtroProyectosDeCuenta).
 */
export function leerHistorialTrama(workspaceRoot, incluir = () => true) {
  if (!workspaceRoot) return []
  const out = []
  try {
    const archivo = join(workspaceRoot, 'trama-proyectos.json')
    if (existsSync(archivo)) {
      const parsed = JSON.parse(readFileSync(archivo, 'utf8'))
      const lista = (Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.proyectos) ? parsed.proyectos : [])).filter((p) => incluir(p?.id))
      if (lista.length) {
        for (const p of lista.slice(0, 15)) {
          out.push({
            id: p.id,
            titulo: p.titulo || '',
            estilo: p.estilo || '',
            formato: p.formato || 'vertical',
            duracionSeg: Number(p.duracionSegundos || 0),
            hook: p.ideaData?.hook || p.creadorRecomendacion?.hookPropuesto || '',
            videoGenerado: Boolean(p.videoGenerado)
          })
        }
      }
    }
  } catch {}
  if (!out.length) {
    try {
      const dir = join(workspaceRoot, 'research-projects')
      if (existsSync(dir)) {
        const carpetas = readdirSync(dir)
          .filter((n) => incluir(n))
          .map((n) => ({ n, t: statSync(join(dir, n)).mtimeMs }))
          .sort((a, b) => b.t - a.t)
          .slice(0, 12)
        for (const { n } of carpetas) {
          const seg = join(dir, n, 'guiones', 'segments.json')
          if (!existsSync(seg)) continue
          try {
            const j = JSON.parse(readFileSync(seg, 'utf8'))
            out.push({ id: n, titulo: j?.titulo || n, estilo: j?.estilo || '', hook: j?.escenas?.[0]?.locucion || '' })
          } catch {}
        }
      }
    } catch {}
  }
  return out
}

/** Normaliza un video de TikTok proveniente de cualquier scraper/API/DOM a un esquema común. */
export function normalizarVideoTikTok(raw = {}, fuente = 'desconocida') {
  const stats = raw.stats || raw.statistics || raw
  const author = raw.author || raw.authorMeta || {}
  const music = raw.music || raw.musicMeta || {}
  const id = String(raw.id || raw.aweme_id || raw.video_id || raw.url || raw.webVideoUrl || Math.random().toString(36).slice(2))
  const handleRaw = author.uniqueId || author.unique_id || author.name || raw.autor || raw.handle || ''
  const handle = normalizarHandle(handleRaw)
  const url = raw.url || raw.webVideoUrl || raw.share_url || (handle && /^\d+$/.test(id) ? `https://www.tiktok.com/${handle}/video/${id}` : '')
  const desc = String(raw.desc || raw.text || raw.descripcion || raw.description || raw.title || raw.titulo || '').trim()
  const tsRaw = raw.createTime || raw.create_time || raw.createTimeISO || raw.publicadoEn || raw.publishedAt
  let publicadoEn = null
  if (typeof tsRaw === 'number' && Number.isFinite(tsRaw)) {
    publicadoEn = new Date(tsRaw > 1e12 ? tsRaw : tsRaw * 1000).toISOString()
  } else if (typeof tsRaw === 'string' && tsRaw.trim()) {
    const parsed = Date.parse(tsRaw)
    if (Number.isFinite(parsed)) publicadoEn = new Date(parsed).toISOString()
  }
  const hashtags = Array.isArray(raw.hashtags)
    ? raw.hashtags.map((h) => `#${String(typeof h === 'string' ? h : (h?.name || h?.title || '')).replace(/^#+/, '')}`).filter((h) => h.length > 1)
    : (desc.match(/#[\p{L}\p{N}_]+/gu) || [])

  return {
    id,
    fuente,
    url,
    autor: handle || String(handleRaw || ''),
    seguidores: Number(author.followerCount || author.fans || author.followers || raw.seguidores || 0),
    titulo: desc.split(/\n/)[0].slice(0, 120) || String(raw.titulo || 'Video TikTok'),
    descripcion: desc.slice(0, 500),
    hashtags,
    publicadoEn,
    duracionSeg: Number(raw.video?.duration || raw.videoMeta?.duration || raw.duracionSeg || raw.duration || 0),
    vistas: Number(stats.playCount ?? stats.play_count ?? stats.views ?? stats.vistas ?? 0),
    likes: Number(stats.diggCount ?? stats.digg_count ?? stats.likes ?? 0),
    comentarios: Number(stats.commentCount ?? stats.comment_count ?? stats.comments ?? stats.comentarios ?? 0),
    compartidos: Number(stats.shareCount ?? stats.share_count ?? stats.shares ?? stats.compartidos ?? 0),
    guardados: Number(stats.collectCount ?? stats.collect_count ?? stats.saves ?? stats.bookmarks ?? stats.guardados ?? 0),
    audioId: String(music.id || music.musicId || raw.audioId || ''),
    audioNombre: String(music.title || music.musicName || raw.audioNombre || ''),
    formula: raw.formula || undefined,
    comentariosLista: Array.isArray(raw.comentariosLista) ? raw.comentariosLista : []
  }
}

/** Parsea CSV o JSON exportado/pegado manualmente con métricas de videos propios de TikTok. */
export function parsearVideosImportados(contenido) {
  if (Array.isArray(contenido)) return contenido.map((v) => normalizarVideoTikTok(v, 'importado'))
  const texto = String(contenido || '').trim()
  if (!texto) return []
  if (texto.startsWith('[') || texto.startsWith('{')) {
    const parsed = JSON.parse(texto)
    const arr = Array.isArray(parsed) ? parsed : (parsed.videos || parsed.items || parsed.data || [])
    return arr.map((v) => normalizarVideoTikTok(v, 'importado'))
  }
  // Parseo CSV básico (compatible con exportaciones de TikTok Studio / hojas de cálculo)
  const lineas = texto.split(/\r?\n/).filter((l) => l.trim())
  if (lineas.length < 2) return []
  const sep = lineas[0].includes(';') && !lineas[0].includes(',') ? ';' : ','
  const splitRow = (line) => {
    const out = []
    let cur = '', inQ = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (ch === '"') { inQ = !inQ; continue }
      if (ch === sep && !inQ) { out.push(cur.trim()); cur = ''; continue }
      cur += ch
    }
    out.push(cur.trim())
    return out
  }
  const headers = splitRow(lineas[0]).map((h) => h.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
  const col = (...aliases) => headers.findIndex((h) => aliases.some((a) => h.includes(a)))
  const iTitulo = col('titulo', 'title', 'caption', 'descrip', 'video')
  const iUrl = col('url', 'link', 'enlace')
  const iVistas = col('vista', 'view', 'play', 'reproducc')
  const iLikes = col('like', 'me gusta', 'digg')
  const iCom = col('coment', 'comment')
  const iComp = col('compart', 'share')
  const iGuard = col('guardad', 'save', 'bookmark', 'favorit', 'collect')
  const iDur = col('durac', 'duration', 'seg', 'length')
  const iFecha = col('fecha', 'date', 'time', 'publicad')
  const iFormula = col('formula', 'estilo', 'formato')

  const num = (v) => Number(String(v || '0').replace(/[^\d.]/g, '')) || 0
  return lineas.slice(1).map((l, idx) => {
    const c = splitRow(l)
    return normalizarVideoTikTok({
      id: `imp_${idx + 1}_${Date.now()}`,
      titulo: iTitulo >= 0 ? c[iTitulo] : `Video ${idx + 1}`,
      url: iUrl >= 0 ? c[iUrl] : '',
      vistas: iVistas >= 0 ? num(c[iVistas]) : 0,
      likes: iLikes >= 0 ? num(c[iLikes]) : 0,
      comentarios: iCom >= 0 ? num(c[iCom]) : 0,
      compartidos: iComp >= 0 ? num(c[iComp]) : 0,
      guardados: iGuard >= 0 ? num(c[iGuard]) : 0,
      duracionSeg: iDur >= 0 ? num(c[iDur]) : 0,
      publicadoEn: iFecha >= 0 ? c[iFecha] : undefined,
      formula: iFormula >= 0 ? c[iFormula] : undefined
    }, 'importado')
  }).filter((v) => v.vistas > 0 || v.titulo)
}

// ───────────────────────── Proveedores Remotos (Scrape Creators / Apify / TikHub / TikTok API / Web) ─────────────────────────

async function fetchScrapeCreatorsPerfil(handle, apiKey, fetchImpl = globalThis.fetch) {
  const clean = handle.replace(/^@+/, '')
  const r = await fetchImpl(`https://api.scrapecreators.com/v1/tiktok/profile/videos?handle=${encodeURIComponent(clean)}`, {
    headers: { 'x-api-key': apiKey },
    signal: AbortSignal.timeout(30000)
  })
  if (!r.ok) throw new Error(`Scrape Creators perfil (${r.status})`)
  const j = await r.json()
  const lista = j?.aweme_list || j?.videos || j?.data || []
  return lista.map((v) => normalizarVideoTikTok({ ...v, handle }, 'scrape-creators'))
}

async function fetchScrapeCreatorsKeyword(keyword, apiKey, fetchImpl = globalThis.fetch) {
  const r = await fetchImpl(`https://api.scrapecreators.com/v1/tiktok/search/keyword?query=${encodeURIComponent(keyword)}`, {
    headers: { 'x-api-key': apiKey },
    signal: AbortSignal.timeout(30000)
  })
  if (!r.ok) throw new Error(`Scrape Creators búsqueda (${r.status})`)
  const j = await r.json()
  const lista = j?.search_item_list?.map((x) => x.aweme_info || x) || j?.data || j?.videos || []
  return lista.map((v) => normalizarVideoTikTok(v, 'scrape-creators'))
}

async function fetchScrapeCreatorsComentarios(videoUrl, apiKey, fetchImpl = globalThis.fetch) {
  try {
    const r = await fetchImpl(`https://api.scrapecreators.com/v1/tiktok/video/comments?url=${encodeURIComponent(videoUrl)}`, {
      headers: { 'x-api-key': apiKey },
      signal: AbortSignal.timeout(20000)
    })
    if (!r.ok) return []
    const j = await r.json()
    return (j?.comments || j?.data || []).slice(0, 30).map((c) => c?.text || c?.comment || '').filter(Boolean)
  } catch {
    return []
  }
}

async function fetchApifyActorSync(actorId, input, token, fetchImpl = globalThis.fetch) {
  const r = await fetchImpl(`https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/run-sync-get-dataset-items?timeout=45&memory=512`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(55000)
  })
  if (!r.ok) throw new Error(`Apify ${actorId} (${r.status})`)
  const arr = await r.json()
  return Array.isArray(arr) ? arr : []
}

async function fetchTikHubPerfil(handle, token, fetchImpl = globalThis.fetch) {
  const clean = handle.replace(/^@+/, '')
  const r = await fetchImpl(`https://api.tikhub.io/api/v1/tiktok/web/fetch_user_post?unique_id=${encodeURIComponent(clean)}&count=25`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(30000)
  })
  if (!r.ok) throw new Error(`TikHub perfil (${r.status})`)
  const j = await r.json()
  const lista = j?.data?.itemList || j?.data?.aweme_list || []
  return lista.map((v) => normalizarVideoTikTok({ ...v, handle }, 'tikhub'))
}

/**
 * Lee videos públicos recientes de un perfil de TikTok usando yt-dlp (--flat-playlist --dump-json).
 * Gratuito, sin API key y sin abrir Chrome ni disparar CAPTCHAs de navegador.
 */
async function fetchYtDlpPerfil(handle, { maxVideos = 15 } = {}) {
  const limpio = normalizarHandle(handle)
  if (!limpio) return []
  const ytDlp = detectarBinariosLocales().ytDlp
  if (!ytDlp) return []
  const url = `https://www.tiktok.com/${limpio}`
  const { stdout } = await execFileAsync(ytDlp, [
    '--flat-playlist',
    '--playlist-end', String(maxVideos),
    '--dump-json',
    '--no-warnings',
    url
  ], { timeout: 35000, maxBuffer: 16 * 1024 * 1024 })
  const out = []
  for (const linea of String(stdout || '').split('\n')) {
    const t = linea.trim()
    if (!t || !t.startsWith('{')) continue
    try {
      const d = JSON.parse(t)
      const vidId = String(d.id || '')
      out.push(normalizarVideoTikTok({
        id: vidId || d.url || d.webpage_url,
        url: d.url || d.webpage_url || (vidId ? `https://www.tiktok.com/${limpio}/video/${vidId}` : ''),
        handle: limpio,
        desc: d.description || d.title || '',
        createTime: Number(d.timestamp || 0) || undefined,
        duration: Number(d.duration || 0),
        vistas: Number(d.view_count || 0),
        likes: Number(d.like_count || 0),
        comentarios: Number(d.comment_count || 0),
        compartidos: Number(d.repost_count || 0),
        guardados: Number(d.save_count || 0),
        audioNombre: d.track || ''
      }, 'yt-dlp'))
    } catch {}
  }
  return out
}

/**
 * Looks at any TikTok channel (free, yt-dlp) or searches by words (needs a Scrape Creators or Apify key).
 * Independent of the niche and the connected account, so it also serves chats outside Creator Mode.
 */
export async function buscarEnTikTok({ cuentas = [], palabras = '', maximo = 12 } = {}, { claves = {}, fetchImpl = globalThis.fetch, leerPerfil = fetchYtDlpPerfil } = {}) {
  const handles = [...new Set([].concat(cuentas || []).map(normalizarHandle).filter(Boolean))].slice(0, 5)
  const consulta = String(palabras || '').trim()
  if (!handles.length && !consulta) throw new Error('Indica cuentas o palabras para buscar en TikTok.')
  const tope = Math.min(30, Math.max(1, Math.round(Number(maximo)) || 12))
  const videos = [], avisos = []
  const motivo = (e) => String(e?.stderr || e?.message || e).trim().split('\n').pop().slice(0, 200)

  await Promise.all(handles.map(async (h) => {
    try {
      const items = await leerPerfil(h, { maxVideos: tope })
      if (items.length) videos.push(...items)
      else avisos.push(`${h}: sin videos públicos (o falta yt-dlp en este equipo).`)
    } catch (e) { avisos.push(`${h}: ${motivo(e)}`) }
  }))

  if (consulta) {
    let encontrados = []
    if (claves.scrapeCreators) {
      try { encontrados = await fetchScrapeCreatorsKeyword(consulta, claves.scrapeCreators, fetchImpl) }
      catch (e) { avisos.push(motivo(e)) }
    }
    if (!encontrados.length && claves.apify) {
      try {
        encontrados = (await fetchApifyActorSync('clockworks/tiktok-scraper', { searchQueries: [consulta], resultsPerPage: tope }, claves.apify, fetchImpl))
          .map((v) => normalizarVideoTikTok(v, 'apify'))
      } catch (e) { avisos.push(motivo(e)) }
    }
    videos.push(...encontrados.slice(0, tope))
    if (!encontrados.length) avisos.push(`La búsqueda por palabras no devolvió videos (necesita una clave de Scrape Creators o Apify). Busca en la web «site:tiktok.com ${consulta}» y vuelve a llamar con las cuentas que encuentres.`)
  }
  return { videos: videos.map(({ comentariosLista, ...v }) => v), avisos }
}

async function fetchTikTokApiPropia(accessToken, fetchImpl = globalThis.fetch) {
  const r = await fetchImpl('https://open.tiktokapis.com/v2/video/list/?fields=id,title,video_description,duration,create_time,share_url,view_count,like_count,comment_count,share_count', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ max_count: 20 }),
    signal: AbortSignal.timeout(25000)
  })
  if (!r.ok) throw new Error(`TikTok API (${r.status})`)
  const j = await r.json()
  const lista = j?.data?.videos || []
  return lista.map((v) => normalizarVideoTikTok({
    id: v.id,
    titulo: v.title || v.video_description || '',
    descripcion: v.video_description || v.title || '',
    url: v.share_url || '',
    duracionSeg: Number(v.duration || 0),
    publicadoEn: v.create_time,
    vistas: Number(v.view_count || 0),
    likes: Number(v.like_count || 0),
    comentarios: Number(v.comment_count || 0),
    compartidos: Number(v.share_count || 0)
  }, 'tiktok-api'))
}

/** Señales externas gratuitas cross-platform (Reddit + Google News RSS) que no requieren API key. */
async function fetchSenalesExternas(keywords = [], idioma = 'es', fetchImpl = globalThis.fetch) {
  const consulta = keywords.slice(0, 3).join(' OR ')
  if (!consulta.trim()) return []
  const senales = []

  // 1. Reddit (tendencias y preguntas reales de la comunidad en la última semana)
  try {
    const r = await fetchImpl(`https://www.reddit.com/search.json?q=${encodeURIComponent(keywords[0])}&sort=hot&t=week&limit=8`, {
      headers: { 'User-Agent': 'TRAMA-Studio-TrendRadar/1.0' },
      signal: AbortSignal.timeout(12000)
    })
    if (r.ok) {
      const j = await r.json()
      for (const child of (j?.data?.children || []).slice(0, 6)) {
        const d = child?.data
        if (!d?.title) continue
        senales.push({
          fuente: `Reddit r/${d.subreddit}`,
          titulo: d.title,
          url: `https://www.reddit.com${d.permalink}`,
          score: Number(d.score || 0),
          comentarios: Number(d.num_comments || 0),
          fecha: d.created_utc ? new Date(d.created_utc * 1000).toISOString() : null
        })
      }
    }
  } catch {}

  // 2. Google News RSS (picos de interés mediático y noticias recientes del nicho)
  try {
    const hl = idioma === 'en' ? 'en-US' : 'es-419'
    const r = await fetchImpl(`https://news.google.com/rss/search?q=${encodeURIComponent(keywords[0])}&hl=${hl}`, {
      signal: AbortSignal.timeout(12000)
    })
    if (r.ok) {
      const xml = await r.text()
      const matches = [...xml.matchAll(/<item>[\s\S]*?<title><!\[CDATA\[(.*?)\]\]><\/title>[\s\S]*?<link>(.*?)<\/link>[\s\S]*?<pubDate>(.*?)<\/pubDate>[\s\S]*?<\/item>/gi)]
        .concat([...xml.matchAll(/<item>[\s\S]*?<title>(.*?)<\/title>[\s\S]*?<link>(.*?)<\/link>[\s\S]*?<pubDate>(.*?)<\/pubDate>[\s\S]*?<\/item>/gi)])
      const vistos = new Set()
      for (const m of matches.slice(0, 6)) {
        const titulo = String(m[1] || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').trim()
        if (!titulo || vistos.has(titulo)) continue
        vistos.add(titulo)
        senales.push({
          fuente: 'Google News',
          titulo,
          url: String(m[2] || '').trim(),
          fecha: m[3] ? new Date(m[3]).toISOString() : null
        })
      }
    }
  } catch {}

  return senales.slice(0, 10)
}

// ───────────────────────── Conexión de TikTok vía Chrome persistente ─────────────────────────

const PUBLICANDO = /tiktokstudio\/upload|instagram\.com/
const MEDIA_HORA = 30 * 60 * 1000
/** Whether the user may still be finishing a post in the window: one of its pages is open and it was prepared a short time ago. */
export const publicandoAhora = (urls, desde, ahora = Date.now()) => Boolean(desde) && ahora - desde < MEDIA_HORA && urls.some((u) => PUBLICANDO.test(u))
/** A page to read the account with, never the one of a post. */
export async function paginaLibre(ctx) {
  const libres = ctx.pages().filter((p) => !PUBLICANDO.test(p.url()))
  return libres.find((p) => p.url().includes('tiktok.com')) || libres[0] || await ctx.newPage()
}

/**
 * Adds what was just read of TikTok Studio to what was already saved. A page that did not load this time keeps its
 * last text and the date it was read. `publicados`: ids still on the profile, to forget deleted videos.
 */
export function unirAnalytics(previo, { paneles = {}, videos = [], publicados = [] } = {}, ahora = new Date().toISOString()) {
  const antes = previo?.actualizadoEn || null
  const leidos = Object.fromEntries(Object.keys(previo?.paneles || {}).map((k) => [k, previo.leidos?.[k] || antes]))
  for (const k of Object.keys(paneles)) leidos[k] = ahora
  const nuevos = new Set(videos.map((v) => v.id))
  const vigentes = new Set(publicados.map(String))
  const guardados = (previo?.videos || []).filter((v) => !nuevos.has(v.id) && (!vigentes.size || vigentes.has(v.id)))
  return {
    actualizadoEn: ahora,
    paneles: { ...(previo?.paneles || {}), ...paneles },
    leidos,
    videos: [...videos.map((v) => ({ ...v, leidoEn: ahora })), ...guardados.map((v) => ({ ...v, leidoEn: v.leidoEn || antes }))]
      .sort((a, b) => String(b.publicadoEn || '').localeCompare(String(a.publicadoEn || '')))
      .slice(0, 25)
  }
}

export function crearMotorCreador(appSupport, { workspaceRoot = () => '' } = {}) {
  const rutas = () => rutasCreador(appSupport)
  const puertoCDP = () => PUERTO_CDP_TIKTOK + desplazamientoPuerto(appSupport)
  const historialPropio = () => leerHistorialTrama(workspaceRoot(), filtroProyectosDeCuenta(appSupport))

  // Each account has its own progress, so one can sync while another connects.
  const estados = new Map()
  const estadoCuenta = () => {
    const id = cuentaCreadorActual(appSupport)
    if (!estados.has(id)) {
      estados.set(id, {
        conectandoChrome: false,
        leyendoAnalytics: false,
        conectandoStudio: false,
        enCurso: 0,
        sync: { activo: false, fase: '', error: '', aviso: '', terminado: null }
      })
    }
    return estados.get(id)
  }
  // Pins the account when the task starts: everything it writes later goes to that account even if the user switches.
  const enSuCuenta = (fn) => (...args) => conCuentaCreador(cuentaCreadorActual(appSupport), () => {
    const r = fn(...args)
    if (typeof r?.then !== 'function') return r
    const e = estadoCuenta()
    e.enCurso++
    return r.finally(() => { e.enCurso-- })
  })

  const respondeCDP = () =>
    fetch(`http://127.0.0.1:${puertoCDP()}/json/version`).then((r) => r.ok, () => false)

  async function abrirChromeTikTok(urlInicial, visible = true, { conectar = true } = {}) {
    if (conectar && await respondeCDP()) {
      const existente = await chromium.connectOverCDP(`http://127.0.0.1:${puertoCDP()}`).catch(() => null)
      if (existente) return existente
    }
    const exe = NAVEGADORES.find((p) => existsSync(p))
    if (!exe) throw new Error('No se encontró Google Chrome instalado para conectar tu cuenta de TikTok.')
    const perfil = rutas().perfilChrome
    mkdirSync(perfil, { recursive: true })
    for (const lock of ['SingletonLock', 'SingletonCookie', 'SingletonSocket']) {
      try { rmSync(join(perfil, lock), { force: true }) } catch {}
    }

    const args = [
      `--remote-debugging-port=${puertoCDP()}`,
      `--user-data-dir=${perfil}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-blink-features=AutomationControlled',
      ...(visible ? [urlInicial] : ['--headless=new', '--window-size=1280,860', urlInicial])
    ]
    if (process.platform === 'darwin' && visible) {
      spawn('open', ['-na', exe.replace(/\/Contents\/MacOS\/.*$/, ''), '--args', ...args], { detached: true, stdio: 'ignore' }).unref()
    } else {
      spawn(exe, args, { detached: true, stdio: 'ignore' }).unref()
    }

    for (let i = 0; i < 40; i++) {
      await espera(500)
      if (await respondeCDP()) {
        if (!conectar) return null
        const b = await chromium.connectOverCDP(`http://127.0.0.1:${puertoCDP()}`).catch(() => null)
        if (b) return b
      }
    }
    throw new Error('No se pudo establecer conexión con Chrome para TikTok.')
  }

  /** The visible browser with the sessions of the current account, to publish. */
  async function abrirNavegador(url) {
    const e = estadoCuenta()
    if (e.enCurso || e.conectandoChrome || e.conectandoStudio) throw new Error('TRAMA está leyendo tu cuenta de TikTok. Espera a que termine y vuelve a intentarlo.')
    e.publicandoDesde = Date.now()
    return abrirChromeTikTok(url, true)
  }

  /** Cierra limpiamente el Chrome dedicado de TikTok (tanto oculto como visible) y espera a liberar el perfil. */
  async function cerrarChromeTikTok(browser) {
    if (!browser) return
    // The user may be finishing a post in the same window: then only let go of it.
    if (publicandoAhora((browser.contexts()[0]?.pages() || []).map((p) => p.url()), estadoCuenta().publicandoDesde)) {
      await browser.close().catch(() => {})
      return
    }
    try {
      const cdp = await browser.newBrowserCDPSession().catch(() => null)
      if (cdp) await cdp.send('Browser.close').catch(() => {})
    } catch {}
    try { await browser.close().catch(() => {}) } catch {}
    for (let i = 0; i < 12; i++) {
      if (!(await respondeCDP())) break
      await espera(250)
    }
  }

  /**
   * Cuando TikTok pide CAPTCHA en modo oculto, cierra el Chrome oculto, abre la ventana visible
   * directamente en TikTok para que el usuario complete la verificación manualmente y devuelve
   * la sesión ya verificada junto con el perfil leído (luego el llamador cierra la ventana al terminar).
   */
  async function verificarCaptchaConUsuario(browserOculto, handle) {
    const limpio = normalizarHandle(handle)
    const urlObjetivo = limpio ? `https://www.tiktok.com/${limpio}` : 'https://www.tiktok.com/foryou'
    await cerrarChromeTikTok(browserOculto)
    const browserVisible = await abrirChromeTikTok(urlObjetivo, true)
    const ctx = browserVisible.contexts()[0]
    const page = await paginaLibre(ctx)
    const capturados = []
    const onResp = async (res) => {
      if (!res.url().includes('/api/post/item_list')) return
      try {
        const j = await res.json()
        if (Array.isArray(j?.itemList)) capturados.push(...j.itemList)
      } catch {}
    }
    page.on('response', onResp)
    try {
      if (!page.url().includes('tiktok.com')) {
        await page.goto(urlObjetivo, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {})
      }
      // Esperar hasta 2 minutos a que el usuario complete el CAPTCHA manualmente en la ventana visible.
      for (let i = 0; i < 80; i++) {
        await espera(1500)
        if (!browserVisible.isConnected() || page.isClosed()) {
          return { browser: null, info: null, cancelado: true }
        }
        const domInfo = await extraerVideosDesdePagina(page, limpio).catch(() => null)
        if (!domInfo) continue
        if (domInfo.cuentaNoEncontrada && !domInfo.captchaDetectado) {
          return {
            browser: browserVisible,
            info: { handle: limpio, nombrePerfil: '', seguidores: 0, videos: [], captchaDetectado: false, cuentaNoEncontrada: true }
          }
        }
        if (!domInfo.captchaDetectado && (capturados.length > 0 || (domInfo.videos || []).length > 0 || i >= 4)) {
          // Dar un breve respiro por si /api/post/item_list termina de llegar justo tras resolver el puzzle.
          if (capturados.length === 0) await espera(2000)
          const domFinal = await extraerVideosDesdePagina(page, limpio).catch(() => domInfo)
          if (domFinal?.captchaDetectado && capturados.length === 0) continue
          const videos = capturados.length
            ? capturados.map((item) => normalizarVideoTikTok({
                ...item,
                handle: domFinal?.handle || limpio,
                seguidores: domFinal?.seguidores || item?.authorStats?.followerCount || 0
              }, 'chrome'))
            : (domFinal?.videos || []).map((v) => normalizarVideoTikTok(v, 'chrome'))
          return {
            browser: browserVisible,
            info: {
              handle: normalizarHandle(domFinal?.handle || limpio),
              nombrePerfil: domFinal?.nombrePerfil || limpio,
              seguidores: Number(domFinal?.seguidores || 0),
              videos,
              captchaDetectado: false,
              cuentaNoEncontrada: Boolean(domFinal?.cuentaNoEncontrada)
            }
          }
        }
      }
      return { browser: browserVisible, info: { handle: limpio, videos: [], captchaDetectado: true }, timeout: true }
    } finally {
      try { page.off('response', onResp) } catch {}
    }
  }

  /** Extrae videos e info de perfil desde la página abierta de TikTok (hidratación JSON o DOM). */
  async function extraerVideosDesdePagina(page, handleFallback = '') {
    return page.evaluate((fallbackHandle) => {
      const textoPag = (document.body?.innerText || '').slice(0, 1200)
      const captchaDetectado = Boolean(
        document.querySelector('[id*="captcha"], [class*="captcha"], iframe[src*="captcha"]') ||
        /drag the slider|fit the puzzle|verify to continue|verifica para continuar/i.test(textoPag)
      )
      const cuentaNoEncontrada = /couldn['’]t find this account|no se pudo encontrar esta cuenta/i.test(`${document.title} ${textoPag}`)
      const result = { handle: fallbackHandle || '', nombrePerfil: '', seguidores: 0, videos: [], captchaDetectado, cuentaNoEncontrada }
      try {
        const el = document.getElementById('__UNIVERSAL_DATA_FOR_REHYDRATION__')
        if (el?.textContent) {
          const data = JSON.parse(el.textContent)
          const scope = data?.__DEFAULT_SCOPE__ || {}
          const userDetail = scope['webapp.user-detail']?.userInfo
          if (userDetail?.user) {
            result.handle = userDetail.user.uniqueId ? `@${userDetail.user.uniqueId}` : result.handle
            result.nombrePerfil = userDetail.user.nickname || ''
            result.seguidores = Number(userDetail.stats?.followerCount || 0)
          }
          const appCtx = scope['webapp.app-context']?.user
          if (appCtx?.uniqueId && !result.handle) {
            result.handle = `@${appCtx.uniqueId}`
            result.nombrePerfil = appCtx.nickName || appCtx.nickname || ''
          }
        }
      } catch {}

      if (!result.handle) {
        const navHref = document.querySelector('[data-e2e="nav-profile"]')?.getAttribute('href') || ''
        const mHandle = /\/@([^/?#]+)/.exec(navHref)
        if (mHandle) result.handle = `@${mHandle[1]}`
      }

      // Extraer tarjetas visibles de videos del perfil si están renderizadas
      const cards = document.querySelectorAll('[data-e2e="user-post-item"], [data-e2e="user-post-item-list"] > div')
      const vistos = new Set()
      for (const card of cards) {
        const a = card.querySelector('a[href*="/video/"]')
        const href = a?.getAttribute('href') || ''
        if (!href || vistos.has(href)) continue
        vistos.add(href)
        const url = href.startsWith('http') ? href : `https://www.tiktok.com${href}`
        const mId = /\/video\/(\d+)/.exec(url)
        const viewsEl = card.querySelector('[data-e2e="video-views"], strong')
        const viewsTxt = (viewsEl?.textContent || '').trim().toUpperCase()
        let vistas = 0
        const mNum = /([0-9]+(?:[.,][0-9]+)?)\s*([KMB])?/.exec(viewsTxt)
        if (mNum) {
          const base = parseFloat(mNum[1].replace(',', '.'))
          const mult = mNum[2] === 'B' ? 1e9 : mNum[2] === 'M' ? 1e6 : mNum[2] === 'K' ? 1e3 : 1
          vistas = Math.round(base * mult)
        }
        const img = card.querySelector('img')
        const desc = (img?.getAttribute('alt') || card.textContent || '').trim().slice(0, 220)
        result.videos.push({
          id: mId ? mId[1] : url,
          url,
          autor: result.handle,
          seguidores: result.seguidores,
          titulo: desc.split(/\n/)[0].slice(0, 110) || 'Video propio',
          descripcion: desc,
          vistas
        })
      }
      return result
    }, handleFallback)
  }

  /**
   * Lee un perfil de TikTok desde la sesión autenticada de Chrome interceptando las respuestas
   * reales de /api/post/item_list (vistas, likes, guardados, compartidos, comentarios, duración y fecha).
   */
  async function leerPerfilConChrome(browser, handle) {
    const limpio = normalizarHandle(handle)
    if (!limpio) return { handle: '', nombrePerfil: '', seguidores: 0, videos: [] }
    const ctx = browser.contexts()[0]
    const page = await paginaLibre(ctx)
    const capturados = []
    const onResp = async (res) => {
      if (!res.url().includes('/api/post/item_list')) return
      try {
        const j = await res.json()
        if (Array.isArray(j?.itemList)) capturados.push(...j.itemList)
      } catch {}
    }
    page.on('response', onResp)
    try {
      await page.goto(`https://www.tiktok.com/${limpio}`, { waitUntil: 'domcontentloaded', timeout: 30000 })
      for (let i = 0; i < 14; i++) {
        await espera(500)
        if (capturados.length > 0 && i >= 4) break
      }
      const domInfo = await extraerVideosDesdePagina(page, limpio).catch(() => ({ handle: limpio, nombrePerfil: '', seguidores: 0, videos: [] }))
      const videos = capturados.length
        ? capturados.map((item) => normalizarVideoTikTok({
            ...item,
            handle: domInfo.handle || limpio,
            seguidores: domInfo.seguidores || item?.authorStats?.followerCount || 0
          }, 'chrome'))
        : (domInfo.videos || []).map((v) => normalizarVideoTikTok(v, 'chrome'))
      return {
        handle: normalizarHandle(domInfo.handle || limpio),
        nombrePerfil: domInfo.nombrePerfil || limpio,
        seguidores: Number(domInfo.seguidores || 0),
        videos,
        captchaDetectado: Boolean(domInfo.captchaDetectado),
        cuentaNoEncontrada: Boolean(domInfo.cuentaNoEncontrada)
      }
    } finally {
      page.off('response', onResp)
    }
  }

  /** Abre Chrome para iniciar sesión en TikTok (el usuario completa login/CAPTCHA manualmente). */
  async function conectarConChrome({ handle = '', onFin = () => {} } = {}) {
    const estado = estadoCuenta()
    if (estado.conectandoChrome) return { conectando: true, mensaje: 'Ya se está abriendo Chrome para conectar TikTok.' }
    comprobarHandleDeCuenta(handle, appSupport)
    estado.conectandoChrome = true
    const handleLimpio = normalizarHandle(handle)
    const urlInicio = handleLimpio ? `https://www.tiktok.com/${handleLimpio}` : 'https://www.tiktok.com/login'

    // Lanzamos la espera en segundo plano para responder rápido a la UI (igual que AI Studio Voz)
    ;(async () => {
      let browser = null
      let resultado = { ok: false, error: 'No se detectó la sesión de TikTok a tiempo. Vuelve a intentarlo.' }
      try {
        browser = await abrirChromeTikTok(urlInicio, true)
        const ctx = browser.contexts()[0]
        const page = await paginaLibre(ctx)

        // Esperar hasta 4 minutos a que el usuario inicie sesión y aparezca cookie sessionid + @handle real
        let handleFinal = handleLimpio
        let sesionActiva = false
        for (let i = 0; i < 120; i++) {
          await espera(2000)
          if (!browser.isConnected()) throw new Error('Se cerró la ventana antes de conectar la cuenta.')
          const cookies = await ctx.cookies('https://www.tiktok.com').catch(() => [])
          const tieneSesion = cookies.some((c) => ['sessionid', 'sessionid_ss', 'sid_tt'].includes(c.name) && c.value)
          if (!tieneSesion && !handleLimpio) continue
          sesionActiva = tieneSesion
          const urlActual = page.url()
          if (tieneSesion && /\/login/i.test(urlActual)) {
            // Esperar que termine la redirección post-login o abrir /foryou
            await espera(2500)
            if (/\/login/i.test(page.url())) {
              await page.goto('https://www.tiktok.com/foryou', { waitUntil: 'domcontentloaded', timeout: 25000 }).catch(() => {})
              await espera(2500)
            }
          }
          const info = await extraerVideosDesdePagina(page, handleLimpio).catch(() => null)
          if (info?.handle) handleFinal = normalizarHandle(info.handle)
          if (handleFinal || !tieneSesion) break
        }

        if (sesionActiva || handleFinal) {
          const perfil = handleFinal ? await leerPerfilConChrome(browser, handleFinal) : { handle: '', nombrePerfil: '', seguidores: 0, videos: [] }
          const h = normalizarHandle(perfil.handle || handleFinal)
          comprobarHandleDeCuenta(h, appSupport)
          guardarConfigCreador({
            tiktok: {
              conectado: true,
              metodo: 'chrome',
              handle: h,
              nombrePerfil: perfil.nombrePerfil || h,
              seguidores: perfil.seguidores || 0,
              conectadoDesde: new Date().toISOString(),
              ultimaSincronizacion: new Date().toISOString(),
              error: null
            }
          }, appSupport)

          if (perfil.videos.length) {
            const historial = historialPropio()
            const analisis = analizarCuentaPropia(perfil.videos, historial)
            guardarCuentaPropia({ actualizadoEn: new Date().toISOString(), handle: h, metodoUsado: 'chrome', videos: perfil.videos, analisis }, appSupport)
          }
          resultado = { ok: true, handle: h }
        }
      } catch (e) {
        resultado = { ok: false, error: e.message }
      } finally {
        if (!resultado.ok) {
          guardarConfigCreador({ tiktok: { error: resultado.error } }, appSupport)
          if (browser) await cerrarChromeTikTok(browser)
        }
        estado.conectandoChrome = false
        try { onFin(resultado) } catch {}
      }
    })()

    return {
      conectando: true,
      mensaje: 'Se abrió Chrome en TikTok. Inicia sesión (y completa cualquier verificación si aparece) y TRAMA detectará tu cuenta automáticamente.'
    }
  }

  /** Conecta por @handle (sin abrir Chrome) e intenta sincronizar con los proveedores configurados. */
  async function conectarHandle(handle, { sincronizar = true } = {}) {
    const limpio = normalizarHandle(handle)
    if (!limpio) throw new Error('Escribe tu usuario de TikTok (ej. @tu_cuenta).')
    comprobarHandleDeCuenta(limpio, appSupport, { renombrar: true })
    guardarConfigCreador({
      tiktok: {
        conectado: true,
        metodo: 'handle',
        handle: limpio,
        conectadoDesde: new Date().toISOString(),
        error: null
      }
    }, appSupport)
    if (!sincronizar) return { ok: true, handle: limpio }
    try {
      return await sincronizarCuentaPropia()
    } catch (e) {
      return {
        sincronizado: false,
        aviso: `Cuenta ${limpio} guardada. Para leer tus métricas automáticamente añade una clave de Scrape Creators/Apify, conecta con Chrome o importa el CSV de TikTok Studio. (${e.message})`
      }
    }
  }

  /** Sincroniza los videos propios de TikTok usando la mejor fuente disponible y recalcula analítica propia. */
  async function sincronizarCuentaPropia({ fetchImpl = globalThis.fetch } = {}) {
    const cfg = leerConfigCreador(appSupport)
    const handle = cfg.tiktok.handle
    const claves = cfg.claves || {}
    let videos = []
    let metodoUsado = null
    const errores = []

    if (claves.tiktokToken) {
      try {
        videos = await fetchTikTokApiPropia(claves.tiktokToken, fetchImpl)
        if (videos.length) metodoUsado = 'api'
      } catch (e) { errores.push(e.message) }
    }
    if (!videos.length && handle && claves.scrapeCreators) {
      try {
        videos = await fetchScrapeCreatorsPerfil(handle, claves.scrapeCreators, fetchImpl)
        if (videos.length) metodoUsado = 'scrape-creators'
      } catch (e) { errores.push(e.message) }
    }
    if (!videos.length && handle && claves.apify) {
      try {
        const items = await fetchApifyActorSync('clockworks/tiktok-profile-scraper', {
          profiles: [handle.replace(/^@/, '')],
          resultsPerPage: 25
        }, claves.apify, fetchImpl)
        videos = items.map((v) => normalizarVideoTikTok({ ...v, handle }, 'apify'))
        if (videos.length) metodoUsado = 'apify'
      } catch (e) { errores.push(e.message) }
    }
    if (!videos.length && handle && claves.tikhub) {
      try {
        videos = await fetchTikHubPerfil(handle, claves.tikhub, fetchImpl)
        if (videos.length) metodoUsado = 'tikhub'
      } catch (e) { errores.push(e.message) }
    }
    if (!videos.length && handle) {
      try {
        videos = await fetchYtDlpPerfil(handle, { maxVideos: 25 })
        if (videos.length) metodoUsado = 'yt-dlp'
      } catch (e) { errores.push(`yt-dlp ${handle}: ${String(e.message || e).split('\n')[0].slice(0, 140)}`) }
    }
    if (!videos.length && existsSync(rutas().perfilChrome)) {
      let browser = null
      try {
        browser = await abrirChromeTikTok(handle ? `https://www.tiktok.com/${handle}` : 'https://www.tiktok.com/foryou', false)
        const ctx = browser.contexts()[0]
        const page = await paginaLibre(ctx)
        let handleDetectado = handle
        if (!handleDetectado) {
          if (!page.url().includes('tiktok.com')) {
            await page.goto('https://www.tiktok.com/foryou', { waitUntil: 'domcontentloaded', timeout: 25000 })
            await espera(3000)
          }
          const det = await extraerVideosDesdePagina(page, '').catch(() => null)
          if (det?.handle) handleDetectado = normalizarHandle(det.handle)
        }
        if (handleDetectado) {
          let info = await leerPerfilConChrome(browser, handleDetectado)
          if (info?.captchaDetectado && !info?.videos?.length) {
            const verif = await verificarCaptchaConUsuario(browser, handleDetectado)
            browser = verif.browser
            info = verif.info
            if (verif.cancelado) errores.push('Se cerró la ventana de verificación de TikTok antes de completarla.')
            else if (verif.timeout) errores.push('Tiempo agotado esperando la verificación humana (CAPTCHA) de TikTok.')
          }
          if (info?.videos?.length) {
            videos = info.videos
            metodoUsado = 'chrome'
            guardarConfigCreador({
              tiktok: {
                handle: info.handle || handleDetectado,
                seguidores: info.seguidores || 0,
                nombrePerfil: info.nombrePerfil || handleDetectado
              }
            }, appSupport)
          }
        }
      } catch (e) { errores.push(e.message) }
      finally {
        if (browser && !estadoCuenta().conectandoChrome) await cerrarChromeTikTok(browser)
      }
    }

    const previo = leerCuentaPropia(appSupport)
    if (!videos.length && previo?.videos?.length) {
      // Recalcular análisis propio sobre los videos ya guardados + nuevo historial de TRAMA
      const historial = historialPropio()
      const analisis = analizarCuentaPropia(previo.videos, historial)
      const actualizado = { ...previo, actualizadoEn: new Date().toISOString(), analisis }
      guardarCuentaPropia(actualizado, appSupport)
      return { sincronizado: true, reutilizado: true, totalVideos: previo.videos.length, analisis, avisos: errores }
    }

    if (!videos.length) {
      throw new Error(errores.length ? `No se pudieron leer tus videos (${errores.join(' · ')})` : 'Conecta tu cuenta con Chrome, añade una API de scraping o importa tus métricas de TikTok Studio.')
    }

    // Fusionar con videos previos por id para no perder etiquetas de fórmula manuales
    const previosPorId = new Map((previo?.videos || []).map((v) => [v.id, v]))
    const fusionados = videos.map((v) => {
      const old = previosPorId.get(v.id)
      return old?.formula && !v.formula ? { ...v, formula: old.formula } : v
    })
    const historial = historialPropio()
    const analisis = analizarCuentaPropia(fusionados, historial)
    const guardado = {
      actualizadoEn: new Date().toISOString(),
      handle,
      metodoUsado,
      videos: fusionados,
      analisis
    }
    guardarCuentaPropia(guardado, appSupport)
    guardarConfigCreador({
      tiktok: {
        conectado: true,
        metodo: metodoUsado || cfg.tiktok.metodo || 'handle',
        ultimaSincronizacion: guardado.actualizadoEn,
        error: null
      }
    }, appSupport)
    return { sincronizado: true, metodoUsado, totalVideos: fusionados.length, analisis }
  }

  /** Importa métricas propias desde JSON o CSV (ej. exportación de TikTok Studio). */
  function importarVideosPropios(contenido, { handle = '' } = {}) {
    const videos = parsearVideosImportados(contenido)
    if (!videos.length) throw new Error('No se reconocieron videos válidos. Usa formato JSON o CSV con columnas como título, vistas, likes, compartidos y guardados.')
    const cfg = leerConfigCreador(appSupport)
    comprobarHandleDeCuenta(handle, appSupport)
    const handleFinal = normalizarHandle(handle || cfg.tiktok.handle || '@mi_cuenta')
    const historial = historialPropio()
    const analisis = analizarCuentaPropia(videos, historial)
    const guardado = {
      actualizadoEn: new Date().toISOString(),
      handle: handleFinal,
      metodoUsado: 'importado',
      videos,
      analisis
    }
    guardarCuentaPropia(guardado, appSupport)
    guardarConfigCreador({
      tiktok: {
        conectado: true,
        metodo: cfg.tiktok.metodo || 'importado',
        handle: handleFinal,
        conectadoDesde: cfg.tiktok.conectadoDesde || guardado.actualizadoEn,
        ultimaSincronizacion: guardado.actualizadoEn,
        error: null
      }
    }, appSupport)
    return { importados: videos.length, analisis }
  }

  function desconectarTikTok() {
    const { handle, handleAnterior } = leerConfigCreador(appSupport).tiktok
    guardarConfigCreador({
      tiktok: {
        conectado: false,
        metodo: null,
        handle: '',
        handleAnterior: handle || handleAnterior,
        nombrePerfil: '',
        seguidores: 0,
        ultimaSincronizacion: null,
        conectadoDesde: null,
        error: null
      }
    }, appSupport)
    for (const archivo of [rutas().cuentaPropia, rutas().analyticsStudio]) { try { rmSync(archivo, { force: true }) } catch {} }
    return { ok: true }
  }

  /**
   * Ejecuta el Pulso de Tendencias (Capas 2 y 3):
   * recoge metadatos multi-fuente, compara contra snapshots previos, puntúa con el motor algorítmico
   * (Outlier, Velocidad, Engagement, Comentarios) y agrupa en Tendencias Confirmadas y Cisnes Negros.
   */
  async function ejecutarPulsoTendencias({ keywordsExtra = [], fetchImpl = globalThis.fetch } = {}) {
    const cfg = leerConfigCreador(appSupport)
    const keywords = [...new Set([...(keywordsExtra || []), ...(cfg.nicho.keywords || []), ...(cfg.nicho.nombre ? [cfg.nicho.nombre] : [])])].filter(Boolean)
    const watchlist = cfg.nicho.watchlist || []
    const claves = cfg.claves || {}
    const fuentesUsadas = []
    const avisos = []
    let videosCrudos = []
    let senalesExternas = []

    // 1. Scrape Creators (keywords + watchlist + comentarios en top videos)
    if (claves.scrapeCreators && (keywords.length || watchlist.length)) {
      let ok = false
      for (const kw of keywords.slice(0, 3)) {
        try {
          const items = await fetchScrapeCreatorsKeyword(kw, claves.scrapeCreators, fetchImpl)
          videosCrudos.push(...items)
          ok = true
        } catch (e) { avisos.push(`Scrape Creators (${kw}): ${e.message}`) }
      }
      for (const cuenta of watchlist.slice(0, 6)) {
        try {
          const items = await fetchScrapeCreatorsPerfil(cuenta, claves.scrapeCreators, fetchImpl)
          videosCrudos.push(...items)
          ok = true
        } catch (e) { avisos.push(`Watchlist ${cuenta}: ${e.message}`) }
      }
      if (ok) fuentesUsadas.push('Scrape Creators')
    }

    // 2. Apify (Creative Center / Keyword search / Watchlist)
    if (claves.apify && (keywords.length || watchlist.length)) {
      let ok = false
      if (keywords.length) {
        try {
          const items = await fetchApifyActorSync('clockworks/tiktok-scraper', {
            searchQueries: keywords.slice(0, 3),
            resultsPerPage: 20
          }, claves.apify, fetchImpl)
          videosCrudos.push(...items.map((v) => normalizarVideoTikTok(v, 'apify')))
          ok = true
        } catch (e) { avisos.push(`Apify búsqueda: ${e.message}`) }
      }
      if (watchlist.length) {
        try {
          const items = await fetchApifyActorSync('clockworks/tiktok-profile-scraper', {
            profiles: watchlist.slice(0, 6).map((w) => w.replace(/^@/, '')),
            resultsPerPage: 15
          }, claves.apify, fetchImpl)
          videosCrudos.push(...items.map((v) => normalizarVideoTikTok(v, 'apify')))
          ok = true
        } catch (e) { avisos.push(`Apify watchlist: ${e.message}`) }
      }
      if (ok) fuentesUsadas.push('Apify')
    }

    // 3. TikHub (respaldo de watchlist)
    if (!videosCrudos.length && claves.tikhub && watchlist.length) {
      let ok = false
      for (const cuenta of watchlist.slice(0, 5)) {
        try {
          const items = await fetchTikHubPerfil(cuenta, claves.tikhub, fetchImpl)
          videosCrudos.push(...items)
          ok = true
        } catch (e) { avisos.push(`TikHub ${cuenta}: ${e.message}`) }
      }
      if (ok) fuentesUsadas.push('TikHub')
    }

    // 3b. yt-dlp sobre la Watchlist (gratuito, sin API key y sin abrir Chrome ni disparar CAPTCHAs)
    const handlesFallidos = []
    const handlesActivos = []
    if (!videosCrudos.length && watchlist.length) {
      let ok = false
      const resultados = await Promise.allSettled(
        watchlist.slice(0, 14).map(async (cuenta) => ({ cuenta, items: await fetchYtDlpPerfil(cuenta, { maxVideos: 12 }) }))
      )
      for (let i = 0; i < resultados.length; i++) {
        const cuenta = watchlist[i]
        const r = resultados[i]
        if (r.status === 'fulfilled' && r.value.items?.length) {
          videosCrudos.push(...r.value.items)
          handlesActivos.push(cuenta)
          ok = true
        } else {
          const msg = r.status === 'rejected'
            ? String(r.reason?.message || r.reason || '').split('\n')[0].slice(0, 140)
            : '0 videos públicos devueltos'
          handlesFallidos.push({ cuenta, motivo: msg })
          if (msg) avisos.push(`yt-dlp watchlist (${cuenta}): ${msg}`)
        }
      }
      if (ok) fuentesUsadas.push('TikTok Watchlist (yt-dlp)')
    }

    // 3c. Sesión local autenticada de Chrome (último respaldo solo si yt-dlp y APIs no trajeron videos)
    if (!videosCrudos.length && watchlist.length && existsSync(rutas().perfilChrome)) {
      let browser = null
      try {
        browser = await abrirChromeTikTok(`https://www.tiktok.com/${watchlist[0]}`, false)
        let ok = false
        let yaPidioVerificacion = false
        for (const cuenta of watchlist.slice(0, 5)) {
          try {
            let info = await leerPerfilConChrome(browser, cuenta)
            if (info?.captchaDetectado && !info?.videos?.length) {
              if (!yaPidioVerificacion) {
                yaPidioVerificacion = true
                const verif = await verificarCaptchaConUsuario(browser, cuenta)
                browser = verif.browser
                info = verif.info
                if (verif.cancelado) {
                  avisos.push('Se cerró la ventana de verificación de TikTok antes de completar el CAPTCHA.')
                  break
                }
                if (verif.timeout || info?.captchaDetectado) {
                  avisos.push('No se completó el CAPTCHA de TikTok a tiempo en la ventana visible. Puedes reintentar o configurar Apify ($5 gratis/mes sin tarjeta).')
                  break
                }
              } else {
                avisos.push(`TikTok volvió a pedir verificación en ${cuenta}.`)
                break
              }
            }
            if (info?.cuentaNoEncontrada) {
              avisos.push(`Watchlist ${cuenta}: TikTok reportó que esa cuenta no existe.`)
              continue
            }
            if (info?.videos?.length) {
              videosCrudos.push(...info.videos)
              ok = true
            }
            await espera(1200)
          } catch (e) {
            const msg = String(e?.message || e)
            avisos.push(`Chrome Watchlist ${cuenta}: ${msg.split('\n')[0]}`)
            if (/ERR_HTTP_RESPONSE_CODE_FAILURE|403/i.test(msg)) break
          }
        }
        if (ok) fuentesUsadas.push('TikTok Watchlist (Chrome)')
      } catch (e) { avisos.push(`Chrome sesión: ${e.message}`) }
      finally {
        if (browser && !estadoCuenta().conectandoChrome) await cerrarChromeTikTok(browser)
      }
    }

    // 4. Señales externas cross-platform (Reddit + Google News RSS — gratis y sin API key)
    if (cfg.cruzarSenalesExternas && keywords.length) {
      senalesExternas = await fetchSenalesExternas(keywords, cfg.nicho.idioma, fetchImpl)
      if (senalesExternas.length) fuentesUsadas.push('Señales Web (Reddit + Noticias)')
    }

    // Deduplicar por id/url
    const mapa = new Map()
    for (const v of videosCrudos) {
      const k = v.url || v.id
      if (!mapa.has(k) || (v.vistas > mapa.get(k).vistas)) mapa.set(k, v)
    }
    videosCrudos = [...mapa.values()]

    // Enriquecer los top 5 con comentarios si tenemos Scrape Creators (minería de intención)
    if (claves.scrapeCreators && videosCrudos.length) {
      const top5 = [...videosCrudos].sort((a, b) => b.vistas - a.vistas).slice(0, 5)
      for (const v of top5) {
        if (v.url && !v.comentariosLista?.length) {
          v.comentariosLista = await fetchScrapeCreatorsComentarios(v.url, claves.scrapeCreators, fetchImpl)
        }
      }
    }

    // Doble snapshot: leer capturas previas para medir aceleración real y actualizar snapshots
    const snaps = leerSnapshots(appSupport)
    const ahoraIso = new Date().toISOString()
    const puntuados = puntuarVideos(videosCrudos, {
      snapshotsPrevios: snaps.porVideo || {},
      umbralOutlier: cfg.nicho.umbralOutlier || 3.0
    })
    // A creator shared with another account also posts for that other niche: those videos count for the creator's
    // median above, but are not shown as trends of this one.
    const delNicho = puntuados.filter((v) => !verificarAlineacionNicho(`${v.titulo || ''} ${v.descripcion || ''}`, cfg.nicho).deOtraArea)
    const tendencias = agruparTendencias(delNicho, { umbralOutlier: cfg.nicho.umbralOutlier || 3.0 })

    // Persistir nuevos snapshots (máximo 1500 entradas recientes)
    const nextPorVideo = { ...(snaps.porVideo || {}) }
    for (const v of puntuados) {
      nextPorVideo[v.id] = { vistas: v.vistas, likes: v.likes, guardados: v.guardados, compartidos: v.compartidos, capturadoEn: ahoraIso }
    }
    const keysSnap = Object.keys(nextPorVideo)
    if (keysSnap.length > 1500) {
      for (const k of keysSnap.slice(0, keysSnap.length - 1500)) delete nextPorVideo[k]
    }
    guardarSnapshots({
      porVideo: nextPorVideo,
      historialPulsos: [{ fecha: ahoraIso, total: puntuados.length, confirmadas: tendencias.confirmadas.length, cisnes: tendencias.cisnesNegros.length }, ...(snaps.historialPulsos || [])].slice(0, 60)
    }, appSupport)

    // Auto-curación automática de la watchlist:
    //   - Elimina cuentas rotas/inexistentes si el resto sí respondió (evita borrar por caída de red)
    //   - Añade automáticamente creadores nuevos con outliers del nicho descubiertos por búsqueda global (Apify/Scrape Creators)
    const cambiosWatchlist = { agregados: [], eliminados: [] }
    try {
      const cfgActual = leerConfigCreador(appSupport)
      const wlActual = [...(cfgActual.nicho.watchlist || [])]
      const wlSet = new Set(wlActual.map((w) => w.toLowerCase()))
      const propioHandle = String(cfgActual.tiktok?.handle || '').toLowerCase()
      let cambio = false

      // 1) Auto-eliminar cuentas rotas solo si al menos 2 cuentas funcionaron bien (confirma que hay internet y yt-dlp funciona)
      if (handlesActivos.length >= 2 && handlesFallidos.length) {
        for (const f of handlesFallidos) {
          const key = f.cuenta.toLowerCase()
          const idx = wlActual.findIndex((w) => w.toLowerCase() === key)
          if (idx >= 0) {
            wlActual.splice(idx, 1)
            wlSet.delete(key)
            cambiosWatchlist.eliminados.push({ handle: f.cuenta, motivo: f.motivo })
            cambio = true
          }
        }
      }

      // 2) Auto-añadir creadores nuevos descubiertos en los outliers de este pulso si están alineados con el nicho
      const candidatosOutliers = puntuados
        .filter((v) => (v.esOutlier || v.scoreTotal >= 50) && v.autor && String(v.autor).startsWith('@'))
        .slice(0, 12)
      for (const v of candidatosOutliers) {
        const h = normalizarHandle(v.autor)
        if (!h || h.toLowerCase() === propioHandle || wlSet.has(h.toLowerCase())) continue
        const alin = verificarAlineacionNicho(`${v.titulo || ''} ${v.descripcion || ''}`, cfgActual.nicho)
        if (!alin.alineado) continue
        wlActual.push(h)
        wlSet.add(h.toLowerCase())
        cambiosWatchlist.agregados.push({ handle: h, motivo: `Outlier ${v.outlier?.score || 0}× (${v.vistas} vistas)` })
        cambio = true
        if (wlActual.length >= 14) break
      }

      if (cambio) {
        guardarConfigCreador({ _autoCuracion: true, nicho: { watchlist: wlActual.slice(0, Math.max(14, (cfgActual.nicho.watchlistFijos || []).length + 6)) } }, appSupport)
      }
    } catch {}

    const pulso = {
      fecha: ahoraIso,
      nicho: cfg.nicho.nombre || keywords[0] || 'General',
      fuentesUsadas,
      avisos,
      cambiosWatchlist,
      totalAnalizados: puntuados.length,
      tendencias,
      topOutliers: delNicho.filter((v) => v.esOutlier).slice(0, 10),
      senalesExternas
    }
    guardarUltimoPulso(pulso, appSupport)
    return pulso
  }

  /**
   * Permite a la IA añadir y eliminar creadores automáticamente en la watchlist tras descubrirlos
   * en búsquedas globales de TikTok/Web. Cada creador nuevo se valida en vivo con yt-dlp + alineación de nicho.
   */
  async function gestionarWatchlist({ agregar = [], eliminar = [], motivo = '', maxWatchlist = 14 } = {}) {
    const cfg = leerConfigCreador(appSupport)
    const propioHandle = String(cfg.tiktok?.handle || '').toLowerCase()
    const wl = [...(cfg.nicho.watchlist || [])]
    const fijosSet = new Set((cfg.nicho.watchlistFijos || []).map((w) => w.toLowerCase()))
    const agregados = []
    const rechazados = []
    const eliminados = []
    const videosDescubiertos = []

    for (const raw of (Array.isArray(eliminar) ? eliminar : [])) {
      const h = normalizarHandle(raw)
      if (!h) continue
      // Nunca eliminar creadores fijados manualmente por el usuario salvo que realmente no existan/no tengan videos.
      if (fijosSet.has(h.toLowerCase())) {
        try {
          const check = await fetchYtDlpPerfil(h, { maxVideos: 2 })
          if (check.length) {
            rechazados.push({ handle: h, motivo: 'Protegido (añadido manualmente o referente principal del nicho)' })
            continue
          }
        } catch {}
      }
      const idx = wl.findIndex((w) => w.toLowerCase() === h.toLowerCase())
      if (idx >= 0) {
        wl.splice(idx, 1)
        eliminados.push(h)
      }
    }

    for (const raw of (Array.isArray(agregar) ? agregar : [])) {
      const h = normalizarHandle(raw)
      if (!h || h.toLowerCase() === propioHandle) continue
      if (wl.some((w) => w.toLowerCase() === h.toLowerCase())) continue
      try {
        const items = await fetchYtDlpPerfil(h, { maxVideos: 8 })
        if (!items.length) {
          rechazados.push({ handle: h, motivo: 'Sin videos públicos en TikTok' })
          continue
        }
        const alin = creadorAlineado(items, cfg.nicho)
        if (!alin.alineado) {
          rechazados.push({ handle: h, motivo: `Fuera del nicho (${alin.pilaresNicho})` })
          continue
        }
        // Si ya llegó al límite, rotar SOLO creadores dinámicos (nunca los fijados por el usuario ni los referentes grandes)
        while (wl.length >= maxWatchlist) {
          const idxRotable = wl.findIndex((w) => !fijosSet.has(w.toLowerCase()))
          if (idxRotable < 0) break
          const [rotado] = wl.splice(idxRotable, 1)
          if (rotado) eliminados.push(`${rotado} (rotado por límite ${maxWatchlist})`)
        }
        wl.push(h)
        agregados.push({ handle: h, videosEncontrados: items.length, motivo: motivo || 'Validado en vivo con yt-dlp' })
        videosDescubiertos.push(...items)
      } catch (e) {
        rechazados.push({ handle: h, motivo: String(e.message || e).split('\n')[0].slice(0, 120) })
      }
    }

    if (agregados.length || eliminados.length) {
      guardarConfigCreador({ _autoCuracion: true, nicho: { watchlist: wl } }, appSupport)
    }

    const puntuadosNuevos = videosDescubiertos.length
      ? puntuarVideos(videosDescubiertos, { umbralOutlier: cfg.nicho.umbralOutlier || 3.0 })
      : []

    return {
      ok: true,
      watchlistActual: wl,
      agregados,
      eliminados,
      rechazados,
      topVideosNuevos: puntuadosNuevos.filter((v) => !verificarAlineacionNicho(`${v.titulo || ''} ${v.descripcion || ''}`, cfg.nicho).deOtraArea).slice(0, 8).map((v) => ({
        autor: v.autor,
        titulo: v.titulo,
        url: v.url,
        vistas: v.vistas,
        outlierScore: v.outlier?.score || 0,
        duracionSeg: v.duracionSeg
      }))
    }
  }

  /**
   * Busca si un video propio de TikTok coincide con un proyecto ya renderizado localmente en TRAMA
   * para auditar su MP4 local en 0 s sin tener que volver a descargarlo.
   */
  function buscarMp4LocalDeVideo(videoTikTok) {
    const ws = workspaceRoot()
    if (!ws) return null
    const archivo = join(ws, 'trama-proyectos.json')
    if (!existsSync(archivo)) return null
    try {
      const parsed = JSON.parse(readFileSync(archivo, 'utf8'))
      const proyectos = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.proyectos) ? parsed.proyectos : [])
      let mejor = null
      let mejorScore = 0
      for (const proj of proyectos) {
        const candidatos = [
          proj.renderPath,
          proj.videoMetadata?.videoPath,
          proj.researchPath ? join(proj.researchPath, 'libre-salida', 'video.mp4') : null,
          proj.researchPath ? join(proj.researchPath, 'propio-salida', 'video.mp4') : null
        ].filter((p) => p && existsSync(p))
        if (!candidatos.length) continue
        const score = coincidenciaTexto(
          `${videoTikTok.titulo || ''} ${videoTikTok.descripcion || ''}`,
          `${proj.titulo || ''} ${proj.creadorRecomendacion?.temaRecomendado || ''} ${proj.creadorRecomendacion?.hookPropuesto || ''}`
        )
        if (score > mejorScore) {
          mejorScore = score
          mejor = candidatos[0]
        }
      }
      return mejor
    } catch {
      return null
    }
  }

  /**
   * Audita el gancho hablado real (0–3 s), ritmo de cortes y densidad sonora de tus Top N mejores videos propios
   * y tus N videos más flojos (con caché persistente por videoId para analizar cada video una sola vez).
   */
  async function auditarVideosPropios({ topN = 3, bajosN = 3, forzar = false, maxNuevosPorLlamada = 6 } = {}) {
    const cuenta = leerCuentaPropia(appSupport)
    const videos = Array.isArray(cuenta?.videos) ? cuenta.videos.filter((v) => v && Number(v.vistas || 0) > 0) : []
    if (!videos.length) {
      return {
        ok: false,
        disponible: false,
        motivo: 'Todavía no hay videos propios sincronizados para auditar.',
        ganadores: [],
        bajos: [],
        causasProbables: []
      }
    }

    const porVistasDesc = [...videos].sort((a, b) => Number(b.vistas || 0) - Number(a.vistas || 0))
    const seleccionadosTop = porVistasDesc.slice(0, Math.max(1, topN))
    const idsTop = new Set(seleccionadosTop.map((v) => v.id))

    // Evitar tomar como "video bajo" un video recién publicado hace menos de 3 horas si existen videos más maduros.
    const ahoraMs = Date.now()
    const restantes = porVistasDesc.filter((v) => !idsTop.has(v.id))
    const maduros = restantes.filter((v) => !v.publicadoEn || (ahoraMs - Date.parse(v.publicadoEn)) > 3 * 3600 * 1000)
    const poolBajos = maduros.length >= bajosN ? maduros : restantes
    const seleccionadosBajos = [...poolBajos].sort((a, b) => Number(a.vistas || 0) - Number(b.vistas || 0)).slice(0, Math.max(1, bajosN))

    const objetivos = [...seleccionadosTop, ...seleccionadosBajos]
    const cache = leerAuditoriasPropias(appSupport)
    cache.porVideo = cache.porVideo || {}
    const dirBase = rutas().dirAuditoriasPropias
    mkdirSync(dirBase, { recursive: true })

    let auditadosAhora = 0
    const errores = []

    for (const v of objetivos) {
      if (!forzar && cache.porVideo[v.id]?.gancho?.disponible) continue
      if (auditadosAhora >= maxNuevosPorLlamada) break
      const slug = String(v.id || 'vid').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40)
      const carpeta = join(dirBase, slug)
      try {
        let videoPath = buscarMp4LocalDeVideo(v)
        let origenMedia = videoPath ? 'local-trama' : 'tiktok-descarga'
        if (!videoPath) {
          if (!v.url) {
            errores.push(`${v.titulo || v.id}: sin URL ni MP4 local`)
            continue
          }
          const dl = await descargarVideoReferencia(v.url, carpeta)
          videoPath = dl.videoPath
        }
        const analisis = await analizarRitmoVideo(videoPath, join(carpeta, 'frames'), {
          maxFrames: 4,
          transcribir: true
        })
        cache.porVideo[v.id] = {
          id: v.id,
          url: v.url || '',
          titulo: v.titulo || '',
          auditadoEn: new Date().toISOString(),
          origenMedia,
          gancho: analisis.gancho,
          ritmo: {
            totalCortes: analisis.ritmo.totalCortes,
            cortesPorMinuto: analisis.ritmo.cortesPorMinuto,
            cortesEnPrimeros3s: analisis.ritmo.cortesEnPrimeros3s,
            duracionMediaPlanoSeg: analisis.ritmo.duracionMediaPlanoSeg,
            diagnosticoRitmo: analisis.ritmo.diagnosticoRitmo
          },
          audio: {
            densidadSonoraPct: analisis.audio.densidadSonoraPct,
            totalSilencioSeg: analisis.audio.totalSilencioSeg,
            pausasDetectadas: analisis.audio.pausasDetectadas
          },
          duracionRealSeg: analisis.info.duration,
          transcripcionCompleta: String(analisis.transcripcion?.textoCompleto || '').slice(0, 1200)
        }
        auditadosAhora++
        guardarAuditoriasPropias(cache, appSupport)
      } catch (e) {
        errores.push(`${v.titulo?.slice(0, 35) || v.id}: ${String(e.message || e).split('\n')[0].slice(0, 120)}`)
      }
    }

    const comparativo = compararGanchosPropios(videos, cache.porVideo)
    return {
      ok: true,
      auditadosAhora,
      errores,
      ...comparativo
    }
  }

  // ───── TikTok Studio Analytics (retención, tiempo de visualización, fuentes de tráfico…) ─────
  // Solo existe con la sesión iniciada: se lee del Chrome dedicado de TikTok. No se depende de su API interna
  // (cambia a menudo): se guarda el texto visible de cada panel y la IA lo interpreta.
  const archivoAnalytics = () => rutas().analyticsStudio

  function leerAnalyticsStudio() {
    try { return JSON.parse(readFileSync(archivoAnalytics(), 'utf8')) } catch { return null }
  }

  const tieneSesion = async (ctx) => {
    const cookies = await ctx.cookies('https://www.tiktok.com').catch(() => [])
    return cookies.some((c) => ['sessionid', 'sessionid_ss', 'sid_tt'].includes(c.name) && c.value)
  }

  /** Texto visible del panel, esperando a que termine de cargar (deja de crecer). */
  async function textoDelPanel(page, url) {
    // A slow page may still show its data although the load event is late.
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 }).catch((e) => { if (!/timeout/i.test(e.message)) throw e })
    let previo = -1
    let texto = ''
    for (let i = 0; i < 28; i++) {
      await espera(800)
      if (/\/login/i.test(page.url())) return { login: true }
      // TikTok Studio es una SPA: a veces un contenedor parcial tiene solo "Upload" o el sidebar.
      // Tomamos el texto más completo entre main, body y posibles iframes internos.
      texto = await page.evaluate(() => {
        const candidatos = [
          document.querySelector('main')?.innerText || '',
          document.body?.innerText || ''
        ].filter(Boolean)
        return candidatos.sort((a, b) => b.length - a.length)[0] || ''
      }).catch(() => '')
      if (texto.length < 120) {
        for (const f of page.frames()) {
          if (f === page.mainFrame()) continue
          const ft = await f.evaluate(() => document.body?.innerText || '').catch(() => '')
          if (ft.length > texto.length) texto = ft
        }
      }
      if (/drag the slider|fit the puzzle|verify to continue|verifica para continuar/i.test(texto)) return { captcha: true }
      if (i >= 6 && texto.length === previo && texto.length >= 80 && /\d/.test(texto)) break
      previo = texto.length
    }
    const limpio = texto.split('\n').map((l) => l.trim()).filter(Boolean)
      .filter((l, i, arr) => l !== arr[i - 1]).join('\n').slice(0, 3500)
    if (limpio.length < 60 || !/\d/.test(limpio)) return { vacio: true }
    return { texto: limpio }
  }

  /** @handle of the signed-in TikTok session, or '' when the page does not show it. */
  async function handleDeSesion(page) {
    try {
      await page.goto('https://www.tiktok.com/foryou', { waitUntil: 'domcontentloaded', timeout: 25000 })
      for (let i = 0; i < 8; i++) {
        await espera(500)
        const { handle } = await extraerVideosDesdePagina(page, '')
        if (handle) return normalizarHandle(handle)
      }
    } catch {}
    return ''
  }

  /** Signs out by dropping the dedicated profile, so the next login does not reuse the wrong account. */
  function olvidarSesionChrome() {
    try { rmSync(rutas().perfilChrome, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch {}
  }

  async function leerPanelesStudio(browser, { maxVideos = 8 } = {}) {
    const ctx = browser.contexts()[0]
    if (!(await tieneSesion(ctx))) return { necesitaLogin: true }
    const page = await ctx.newPage()
    try {
      // Never read another account's private numbers into this one.
      const esperado = leerConfigCreador(appSupport).tiktok.handle
      const sesion = esperado ? await handleDeSesion(page) : ''
      if (sesion && sesion.toLowerCase() !== esperado.toLowerCase()) {
        return { cuentaDistinta: sesion, error: `En esa ventana está iniciada la cuenta ${sesion} y aquí va ${esperado}. Pulsa «Conectar Studio» otra vez e inicia sesión con ${esperado}.` }
      }
      const general = await textoDelPanel(page, 'https://www.tiktok.com/tiktokstudio/analytics')
      if (general.login) return { necesitaLogin: true }
      if (general.captcha) return { necesitaVerificacion: true }
      if (general.vacio || !general.texto) return { vacio: true, error: 'TikTok Studio no cargó los datos de Analytics a tiempo; vuelve a intentarlo.' }
      const publicados = (leerCuentaPropia(appSupport)?.videos || []).map((v) => String(v.id))
      let datos = null
      // Saved page by page: whoever is waiting already has the first ones, and a cut never loses them.
      const guardar = (leido) => {
        datos = unirAnalytics(leerAnalyticsStudio(), { ...leido, publicados })
        writeFileSync(archivoAnalytics(), JSON.stringify(datos, null, 2))
      }
      guardar({ paneles: { general: general.texto } })
      const propios = (leerCuentaPropia(appSupport)?.videos || [])
        .filter((v) => /^\d{8,}$/.test(String(v.id)))
        .sort((a, b) => String(b.publicadoEn || '').localeCompare(String(a.publicadoEn || '')))
        .slice(0, maxVideos)
      let sinLeer = 0
      for (const [i, v] of propios.entries()) {
        const { sync } = estadoCuenta()
        if (sync.activo) sync.fase = `Leyendo Analytics: video ${i + 1} de ${propios.length}…`
        await espera(550 + Math.round(Math.random() * 450))
        const r = await textoDelPanel(page, `https://www.tiktok.com/tiktokstudio/analytics/${v.id}`).catch((e) => ({ error: e.message }))
        if (r.login) return { necesitaLogin: true }
        if (r.captcha) return { necesitaVerificacion: true }
        if (r.texto) guardar({ videos: [{ id: String(v.id), titulo: String(v.titulo || '').slice(0, 110), publicadoEn: v.publicadoEn || null, texto: r.texto }] })
        else sinLeer++
      }
      for (const [clave, url] of [['contenido', 'https://www.tiktok.com/tiktokstudio/analytics/content'], ['espectadores', 'https://www.tiktok.com/tiktokstudio/analytics/viewers'], ['seguidores', 'https://www.tiktok.com/tiktokstudio/analytics/followers']]) {
        await espera(550 + Math.round(Math.random() * 450))
        const r = await textoDelPanel(page, url).catch(() => ({}))
        if (r.texto && r.texto !== general.texto) guardar({ paneles: { [clave]: r.texto } })
      }
      return { ok: true, ...datos, sinLeer }
    } finally {
      await page.close().catch(() => {})
    }
  }

  /** Lee TikTok Studio Analytics en segundo plano (Chrome oculto). Si no hay sesión, lo indica. */
  async function sincronizarAnalyticsStudio(opciones = {}) {
    const estado = estadoCuenta()
    if (estado.leyendoAnalytics || estado.conectandoStudio || estado.conectandoChrome) return { ocupado: true }
    if (!existsSync(rutas().perfilChrome)) return { necesitaLogin: true }
    estado.leyendoAnalytics = true
    let browser = null
    let resultado = null
    try {
      browser = await abrirChromeTikTok('about:blank', false)
      resultado = await leerPanelesStudio(browser, opciones)
      return resultado
    } finally {
      if (browser) await cerrarChromeTikTok(browser)
      if (resultado?.cuentaDistinta) olvidarSesionChrome()
      estado.leyendoAnalytics = false
    }
  }

  // Chrome del perfil dedicado que esté corriendo (con o sin depuración remota).
  const pidsChromePerfil = async () => {
    const [cmdProcesos, argsProcesos] = comandoBuscarProcesos(`user-data-dir=${rutas().perfilChrome}`)
    const { stdout } = await execFileAsync(cmdProcesos, argsProcesos).catch(() => ({ stdout: '' }))
    return stdout.split('\n').map((x) => Number(x.trim())).filter(Boolean)
  }

  /** ¿Hay cookie de sesión de TikTok en el perfil? Lee solo los nombres (no los valores) de una copia de la base (+ WAL). */
  async function sesionEnPerfil() {
    const origen = join(rutas().perfilChrome, 'Default', 'Cookies')
    if (!existsSync(origen)) return false
    const copia = join(rutas().base, '.cookies-copia.sqlite')
    try {
      copyFileSync(origen, copia)
      for (const suf of ['-wal', '-shm']) {
        if (existsSync(`${origen}${suf}`)) copyFileSync(`${origen}${suf}`, `${copia}${suf}`)
      }
      return contarCookiesSesion(copia) > 0
    } catch { return false } finally {
      for (const f of [copia, `${copia}-wal`, `${copia}-shm`]) { try { rmSync(f, { force: true }) } catch {} }
    }
  }

  /** Comprueba por HTTP (sin adjuntar CDP/Playwright) si alguna pestaña ya salió del login hacia TikTok Studio. */
  async function pestanaEnStudio() {
    try {
      const r = await fetch(`http://127.0.0.1:${puertoCDP()}/json/list`)
      if (!r.ok) return false
      const tabs = await r.json()
      return Array.isArray(tabs) && tabs.some((t) => typeof t.url === 'string' && t.url.includes('tiktok.com/tiktokstudio') && !/\/login/i.test(t.url))
    } catch { return false }
  }

  /**
   * Inicio de sesión guiado en TikTok Studio: abre Chrome visible sin adjuntar Playwright durante el login
   * (evita detección de automatización). Al detectar la sesión, se conecta al vuelo para leer Analytics
   * desde esa misma ventana y la cierra al terminar.
   */
  function conectarStudio({ onFin = () => {} } = {}) {
    const estado = estadoCuenta()
    const syncEstado = estado.sync
    if (estado.conectandoStudio) return { conectando: true }
    estado.conectandoStudio = true
    ;(async () => {
      let browser = null
      let resultado = null
      try {
        if (await respondeCDP()) {
          try { const b = await chromium.connectOverCDP(`http://127.0.0.1:${puertoCDP()}`); await cerrarChromeTikTok(b) } catch {}
        }
        for (const pid of await pidsChromePerfil()) { try { process.kill(pid, 'SIGTERM') } catch {} }
        for (let i = 0; i < 15 && (await pidsChromePerfil()).length; i++) await espera(250)

        const url = 'https://www.tiktok.com/login?redirect_url=https%3A%2F%2Fwww.tiktok.com%2Ftiktokstudio%2Fanalytics'
        await abrirChromeTikTok(url, true, { conectar: false })

        let sesion = false
        for (let i = 0; i < 150; i++) { // hasta ~5 min
          await espera(2000)
          if (!(await respondeCDP()) && !(await pidsChromePerfil()).length) {
            throw new Error('Se cerró la ventana antes de iniciar sesión.')
          }
          if ((await sesionEnPerfil()) || (await pestanaEnStudio())) { sesion = true; break }
        }
        if (!sesion) throw new Error('No se inició sesión en TikTok a tiempo (5 min).')

        await espera(2000)
        browser = await chromium.connectOverCDP(`http://127.0.0.1:${puertoCDP()}`).catch(() => null)
        if (!browser) throw new Error('No se pudo conectar con la ventana de Chrome después del login.')
        const ctx = browser.contexts()[0]
        for (let i = 0; i < 5 && !(await tieneSesion(ctx)); i++) await espera(1500)
        if (!(await tieneSesion(ctx))) throw new Error('No se detectó la sesión de TikTok tras iniciar sesión.')

        resultado = await leerPanelesStudio(browser)
        if (resultado?.necesitaLogin) resultado = { error: 'TikTok no dejó usar la sesión iniciada; vuelve a intentarlo en un rato.' }
        if (resultado?.necesitaVerificacion) resultado = { error: 'TikTok pidió una verificación al leer Analytics; inténtalo de nuevo.' }
        if (resultado?.error) {
          syncEstado.error = `TikTok Studio: ${resultado.error}`
        } else if (resultado?.ok) {
          syncEstado.error = ''
          syncEstado.aviso = ''
          syncEstado.terminado = new Date().toISOString()
        }
      } catch (e) {
        resultado = { error: e.message }
        syncEstado.error = `TikTok Studio: ${e.message}`
      } finally {
        if (browser) await cerrarChromeTikTok(browser)
        if (resultado?.cuentaDistinta) olvidarSesionChrome()
        estado.conectandoStudio = false
        try { onFin(resultado) } catch {}
      }
    })()
    return { conectando: true }
  }

  /** Sincroniza cuenta propia (videos públicos) + TikTok Studio Analytics en un solo flujo compartido. */
  async function sincronizarTodo({ conAnalytics = true, onFin = () => {} } = {}) {
    const syncEstado = estadoCuenta().sync
    if (syncEstado.activo) return { ocupado: true, sync: { ...syncEstado } }
    Object.assign(syncEstado, { activo: true, fase: 'Leyendo tus videos de TikTok…', error: '', aviso: '' })
    let cuentaRes = null
    let analyticsRes = null
    try {
      try {
        cuentaRes = await sincronizarCuentaPropia()
        if (cuentaRes?.avisos?.length) syncEstado.aviso = 'No se pudieron leer videos nuevos; se usan los ya guardados.'
      } catch (e) {
        syncEstado.error = e.message
      }
      if (conAnalytics) {
        syncEstado.fase = 'Leyendo TikTok Studio Analytics…'
        try {
          analyticsRes = await sincronizarAnalyticsStudio()
          if (analyticsRes?.necesitaLogin) {
            syncEstado.aviso = [syncEstado.aviso, 'Para ver Analytics, conecta TikTok Studio (inicia sesión una vez).'].filter(Boolean).join(' ')
          }
          if (analyticsRes?.sinLeer) syncEstado.aviso = [syncEstado.aviso, `TikTok no mostró Analytics de ${analyticsRes.sinLeer} ${analyticsRes.sinLeer === 1 ? 'video' : 'videos'}; se usa su última lectura, si la hay.`].filter(Boolean).join(' ')
          if (analyticsRes?.cuentaDistinta) syncEstado.aviso = [syncEstado.aviso, analyticsRes.error].filter(Boolean).join(' ')
          if (analyticsRes?.necesitaVerificacion) {
            syncEstado.aviso = [syncEstado.aviso, 'TikTok pidió una verificación: pulsa «Conectar TikTok Studio» y resuélvela en la ventana.'].filter(Boolean).join(' ')
          }
        } catch (e) {
          syncEstado.aviso = [syncEstado.aviso, `Analytics: ${e.message}`].filter(Boolean).join(' ')
        }
      }
      try { onFin({ cuenta: cuentaRes, analytics: analyticsRes }) } catch {}
      return { ok: !syncEstado.error, cuenta: cuentaRes, analytics: analyticsRes, sync: { ...syncEstado } }
    } finally {
      Object.assign(syncEstado, { activo: false, fase: '', terminado: new Date().toISOString() })
    }
  }

  return {
    abrirNavegador,
    conectarConChrome: enSuCuenta(conectarConChrome),
    conectarHandle: enSuCuenta(conectarHandle),
    sincronizarCuentaPropia: enSuCuenta(sincronizarCuentaPropia),
    sincronizarTodo: enSuCuenta(sincronizarTodo),
    importarVideosPropios: enSuCuenta(importarVideosPropios),
    desconectarTikTok: enSuCuenta(desconectarTikTok),
    ejecutarPulsoTendencias: enSuCuenta(ejecutarPulsoTendencias),
    auditarVideosPropios: enSuCuenta(auditarVideosPropios),
    gestionarWatchlist: enSuCuenta(gestionarWatchlist),
    leerAnalyticsStudio: enSuCuenta(leerAnalyticsStudio),
    sincronizarAnalyticsStudio: enSuCuenta(sincronizarAnalyticsStudio),
    conectarStudio: enSuCuenta(conectarStudio),
    estaConectandoChrome: () => estadoCuenta().conectandoChrome,
    estadoStudio: () => ({ leyendo: estadoCuenta().leyendoAnalytics, conectando: estadoCuenta().conectandoStudio }),
    estadoSync: () => ({ ...estadoCuenta().sync }),
    /** True while something is still reading or writing the account in use. */
    estaOcupada: () => {
      const e = estadoCuenta()
      return e.enCurso > 0 || e.conectandoChrome || e.leyendoAnalytics || e.conectandoStudio || e.sync.activo
    }
  }
}
