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
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import {
  leerConfigCreador,
  guardarConfigCreador,
  rutasCreador,
  leerCuentaPropia,
  guardarCuentaPropia,
  leerSnapshots,
  guardarSnapshots,
  guardarUltimoPulso,
  normalizarHandle
} from './config.mjs'
import {
  puntuarVideos,
  agruparTendencias,
  analizarCuentaPropia
} from './algoritmo.mjs'

const PUERTO_CDP_TIKTOK = Number(process.env.TRAMA_TIKTOK_CDP_PORT || 9355)

const NAVEGADORES = process.platform === 'darwin'
  ? [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Volumes/Externo/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
    ]
  : ['/usr/bin/google-chrome', '/usr/bin/chromium']

const espera = (ms) => new Promise((r) => setTimeout(r, ms))

/** Lee los últimos proyectos guardados en el workspace de TRAMA para cruzar fórmulas/estilos repetidos. */
export function leerHistorialTrama(workspaceRoot) {
  if (!workspaceRoot) return []
  const out = []
  try {
    const archivo = join(workspaceRoot, 'trama-proyectos.json')
    if (existsSync(archivo)) {
      const lista = JSON.parse(readFileSync(archivo, 'utf8'))
      if (Array.isArray(lista)) {
        for (const p of lista.slice(0, 15)) {
          out.push({
            id: p.id,
            titulo: p.titulo || '',
            estilo: p.estilo || '',
            formato: p.formato || 'vertical',
            duracionSeg: Number(p.duracionSegundos || 0),
            hook: p.ideaData?.hook || '',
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

export function crearMotorCreador(appSupport, { workspaceRoot = () => '' } = {}) {
  const rutas = () => rutasCreador(appSupport)
  let conectandoChrome = false

  const respondeCDP = () =>
    fetch(`http://127.0.0.1:${PUERTO_CDP_TIKTOK}/json/version`).then((r) => r.ok, () => false)

  async function abrirChromeTikTok(urlInicial, visible = true) {
    if (await respondeCDP()) {
      const existente = await chromium.connectOverCDP(`http://127.0.0.1:${PUERTO_CDP_TIKTOK}`).catch(() => null)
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
      `--remote-debugging-port=${PUERTO_CDP_TIKTOK}`,
      `--user-data-dir=${perfil}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-blink-features=AutomationControlled',
      ...(visible ? [urlInicial] : ['--headless=new', urlInicial])
    ]
    if (process.platform === 'darwin' && visible) {
      spawn('open', ['-na', exe, '--args', ...args], { detached: true, stdio: 'ignore' }).unref()
    } else {
      spawn(exe, args, { detached: true, stdio: 'ignore' }).unref()
    }

    for (let i = 0; i < 40; i++) {
      await espera(500)
      if (await respondeCDP()) {
        const b = await chromium.connectOverCDP(`http://127.0.0.1:${PUERTO_CDP_TIKTOK}`).catch(() => null)
        if (b) return b
      }
    }
    throw new Error('No se pudo establecer conexión con Chrome para TikTok.')
  }

  /** Extrae videos e info de perfil desde la página abierta de TikTok (hidratación JSON o DOM). */
  async function extraerVideosDesdePagina(page, handleFallback = '') {
    return page.evaluate((fallbackHandle) => {
      const result = { handle: fallbackHandle || '', nombrePerfil: '', seguidores: 0, videos: [] }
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
    const page = ctx.pages().find((p) => p.url().includes('tiktok.com')) || await ctx.newPage()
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
        videos
      }
    } finally {
      page.off('response', onResp)
    }
  }

  /** Abre Chrome para iniciar sesión en TikTok (el usuario completa login/CAPTCHA manualmente). */
  async function conectarConChrome({ handle = '' } = {}) {
    if (conectandoChrome) return { conectando: true, mensaje: 'Ya se está abriendo Chrome para conectar TikTok.' }
    conectandoChrome = true
    const handleLimpio = normalizarHandle(handle)
    const urlInicio = handleLimpio ? `https://www.tiktok.com/${handleLimpio}` : 'https://www.tiktok.com/login'

    // Lanzamos la espera en segundo plano para responder rápido a la UI (igual que AI Studio Voz)
    ;(async () => {
      let browser = null
      try {
        browser = await abrirChromeTikTok(urlInicio, true)
        const ctx = browser.contexts()[0]
        const page = ctx.pages().find((p) => p.url().includes('tiktok.com')) || ctx.pages()[0] || await ctx.newPage()

        // Esperar hasta 4 minutos a que el usuario inicie sesión y aparezca cookie sessionid + @handle real
        let handleFinal = handleLimpio
        let sesionActiva = false
        for (let i = 0; i < 120; i++) {
          await espera(2000)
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
            const historial = leerHistorialTrama(workspaceRoot())
            const analisis = analizarCuentaPropia(perfil.videos, historial)
            guardarCuentaPropia({ actualizadoEn: new Date().toISOString(), handle: h, metodoUsado: 'chrome', videos: perfil.videos, analisis }, appSupport)
          }
        }
      } catch (e) {
        guardarConfigCreador({ tiktok: { error: e.message } }, appSupport)
      } finally {
        conectandoChrome = false
      }
    })()

    return {
      conectando: true,
      mensaje: 'Se abrió Chrome en TikTok. Inicia sesión (y completa cualquier verificación si aparece) y TRAMA detectará tu cuenta automáticamente.'
    }
  }

  /** Conecta por @handle (sin abrir Chrome) e intenta sincronizar con los proveedores configurados. */
  async function conectarHandle(handle) {
    const limpio = normalizarHandle(handle)
    if (!limpio) throw new Error('Escribe tu usuario de TikTok (ej. @tu_cuenta).')
    guardarConfigCreador({
      tiktok: {
        conectado: true,
        metodo: 'handle',
        handle: limpio,
        conectadoDesde: new Date().toISOString(),
        error: null
      }
    }, appSupport)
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
    if (!videos.length && existsSync(rutas().perfilChrome)) {
      try {
        const browser = await abrirChromeTikTok(handle ? `https://www.tiktok.com/${handle}` : 'https://www.tiktok.com/foryou', false)
        const ctx = browser.contexts()[0]
        const page = ctx.pages().find((p) => p.url().includes('tiktok.com')) || ctx.pages()[0] || await ctx.newPage()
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
          const info = await leerPerfilConChrome(browser, handleDetectado)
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
    }

    const previo = leerCuentaPropia(appSupport)
    if (!videos.length && previo?.videos?.length) {
      // Recalcular análisis propio sobre los videos ya guardados + nuevo historial de TRAMA
      const historial = leerHistorialTrama(workspaceRoot())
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
    const historial = leerHistorialTrama(workspaceRoot())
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
    const handleFinal = normalizarHandle(handle || cfg.tiktok.handle || '@mi_cuenta')
    const historial = leerHistorialTrama(workspaceRoot())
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
    guardarConfigCreador({
      tiktok: {
        conectado: false,
        metodo: null,
        handle: '',
        nombrePerfil: '',
        seguidores: 0,
        ultimaSincronizacion: null,
        conectadoDesde: null,
        error: null
      }
    }, appSupport)
    try { rmSync(rutas().cuentaPropia, { force: true }) } catch {}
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

    // 3b. Sesión local autenticada de Chrome (respaldo gratuito para leer la Watchlist si no hay scraper pago)
    if (!videosCrudos.length && watchlist.length && existsSync(rutas().perfilChrome)) {
      try {
        const browser = await abrirChromeTikTok(`https://www.tiktok.com/${watchlist[0]}`, false)
        let ok = false
        for (const cuenta of watchlist.slice(0, 5)) {
          try {
            const info = await leerPerfilConChrome(browser, cuenta)
            if (info?.videos?.length) {
              videosCrudos.push(...info.videos)
              ok = true
            }
          } catch (e) { avisos.push(`Chrome Watchlist ${cuenta}: ${e.message}`) }
        }
        if (ok) fuentesUsadas.push('TikTok Watchlist (Chrome)')
      } catch (e) { avisos.push(`Chrome sesión: ${e.message}`) }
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
    const tendencias = agruparTendencias(puntuados, { umbralOutlier: cfg.nicho.umbralOutlier || 3.0 })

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

    const pulso = {
      fecha: ahoraIso,
      nicho: cfg.nicho.nombre || keywords[0] || 'General',
      fuentesUsadas,
      avisos,
      totalAnalizados: puntuados.length,
      tendencias,
      topOutliers: puntuados.filter((v) => v.esOutlier).slice(0, 10),
      senalesExternas
    }
    guardarUltimoPulso(pulso, appSupport)
    return pulso
  }

  return {
    conectarConChrome,
    conectarHandle,
    sincronizarCuentaPropia,
    importarVideosPropios,
    desconectarTikTok,
    ejecutarPulsoTendencias,
    estaConectandoChrome: () => conectandoChrome
  }
}
