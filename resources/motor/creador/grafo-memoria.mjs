/**
 * TRAMA Studio — Grafo de Memoria Anti-Repetición para Modo Creador
 *
 * Mantiene un grafo persistente de conocimiento del creador en:
 *   ~/Library/Application Support/TRAMA Studio/data/creador/grafo-memoria.json
 *   (one graph per TikTok account; see cuentas.mjs)
 *
 * Nodos tipados:
 *   - video      : cada video producido en TRAMA (clásico o Libre) o publicado en TikTok propio
 *   - tema       : conceptos/temas normalizados (con lematización/sinónimos en español)
 *   - entidad    : marcas, herramientas, frameworks, repos o recursos concretos (Google, Claude, Cursor, NVIDIA…)
 *   - formula    : fórmula narrativa usada (explicacion-directa, contrarian-alerta, tutorial-practico…)
 *   - gancho     : arquetipo de apertura en 0–3 s (contrarian-alerta, pregunta-directa, recurso-gratis…)
 *   - referencia : URL de video viral de referencia ya diseccionado o usado como inspiración
 *
 * Aristas tipadas:
 *   - TRATA_TEMA, MENCIONA_ENTIDAD, USA_FORMULA, ABRE_CON_GANCHO, INSPIRADO_EN, COOCURRE_CON
 *
 * Permite:
 *   1. Detectar repetición exacta o semántica (1-hop y 2-hop con decaimiento temporal exponencial).
 *   2. Impedir reciclar el mismo video viral de referencia dos veces.
 *   3. Detectar rachas repetitivas de fórmula o gancho en los últimos videos.
 *   4. Descubrir «territorios vírgenes» del nicho que tienen 0 videos en el grafo.
 */

import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { leerConfigCreador, leerCuentaPropia, rutasCreador } from './config.mjs'
import { filtroProyectosDeCuenta } from './cuentas.mjs'
import { detectarFormula, extraerTokensTema } from './algoritmo.mjs'

const VERSION_GRAFO = 1

const SINONIMOS_TEMA = new Map([
  ['prompt', 'prompts'], ['prompts', 'prompts'], ['prompting', 'prompts'],
  ['skill', 'skills'], ['skills', 'skills'],
  ['agente', 'agentes'], ['agentes', 'agentes'], ['agent', 'agentes'], ['agents', 'agentes'],
  ['programar', 'programacion'], ['programacion', 'programacion'], ['codigo', 'programacion'], ['coding', 'programacion'], ['dev', 'programacion'], ['devs', 'programacion'],
  ['ciberseguridad', 'ciberseguridad'], ['seguridad', 'ciberseguridad'], ['hacking', 'ciberseguridad'], ['hack', 'ciberseguridad'], ['vulnerabilidad', 'ciberseguridad'], ['filtracion', 'ciberseguridad'],
  ['nube', 'cloud'], ['cloud', 'cloud'], ['serverless', 'cloud'], ['devops', 'cloud'], ['docker', 'docker'], ['kubernetes', 'kubernetes'],
  ['ia', 'inteligencia-artificial'], ['ai', 'inteligencia-artificial'], ['inteligencia', 'inteligencia-artificial'], ['artificial', 'inteligencia-artificial'], ['llm', 'inteligencia-artificial'],
  ['gratis', 'recursos-gratis'], ['gratuito', 'recursos-gratis'], ['gratuita', 'recursos-gratis'], ['opensource', 'open-source'],
  ['frontend', 'frontend'], ['backend', 'backend'], ['fullstack', 'fullstack'],
  ['vibe', 'vibe-coding'], ['vibecoding', 'vibe-coding'],
  ['obsoleto', 'codigo-obsoleto'], ['obsoleta', 'codigo-obsoleto'], ['legacy', 'codigo-obsoleto'],
  ['regla', 'reglas-contexto'], ['reglas', 'reglas-contexto'], ['contexto', 'reglas-contexto'],
  ['estudiante', 'estudiantes'], ['estudiantes', 'estudiantes'], ['student', 'estudiantes'], ['universidad', 'estudiantes']
])

const ENTIDADES_CONOCIDAS = [
  ['Modern Web Guidance', /\bmodern\s+web\s+guidance\b/i],
  ['Agent Skills', /\bagent\s+skills?\b/i],
  ['GitHub Student Pack', /\bgithub\s+student(?:\s+pack)?\b/i],
  ['Google AI Plus', /\bgoogle\s+ai\s+plus\b/i],
  ['Google AI Studio', /\b(?:google\s+)?ai\s+studio\b/i],
  ['Vibe Coding', /\bvibe\s*coding\b/i],
  ['Claude Code', /\bclaude\s+code\b/i],
  ['Claude', /\bclaude\b/i],
  ['Anthropic', /\banthropic\b/i],
  ['ChatGPT', /\bchatgpt\b/i],
  ['OpenAI', /\bopenai\b/i],
  ['Codex', /\bcodex\b/i],
  ['Cursor', /\bcursor\b/i],
  ['Gemini', /\bgemini\b/i],
  ['Google', /\bgoogle\b/i],
  ['NVIDIA', /\bnvidia\b/i],
  ['GitHub', /\bgithub\b/i],
  ['Copilot', /\bcopilot\b/i],
  ['ElevenLabs', /\belevenlabs\b/i],
  ['Antigravity', /\bantigravity\b/i],
  ['Together AI', /\btogether\s+ai\b/i],
  ['DeepSeek', /\bdeepseek\b/i],
  ['Perplexity', /\bperplexity\b/i],
  ['Docker', /\bdocker\b/i],
  ['Kubernetes', /\bkubernetes|\bk8s\b/i],
  ['AWS', /\baws\b/i],
  ['Azure', /\bazure\b/i],
  ['Cloudflare', /\bcloudflare\b/i],
  ['Supabase', /\bsupabase\b/i],
  ['Vercel', /\bvercel\b/i],
  ['Python', /\bpython\b/i],
  ['TypeScript', /\btypescript\b/i],
  ['JavaScript', /\bjavascript\b/i],
  ['React', /\breact\b/i],
  ['Next.js', /\bnext\.?js\b/i],
  ['Linux', /\blinux\b/i],
  ['Adobe', /\badobe\b/i],
  ['MCP', /\bmcp\b/i],
  ['Bitalier', /\bbitalier\b/i]
]

const STOP_TEMAS = new Set([
  'video', 'videos', 'hacer', 'quiero', 'academia', 'consejo', 'consejos', 'mejor', 'mejorar',
  'deja', 'dejar', 'escribir', 'largos', 'largo', 'nuevo', 'nueva', 'ahora', 'hoy', 'puede',
  'puedes', 'tienes', 'hacerlo', 'forma', 'manera', 'mundo', 'todo', 'todos', 'todas', 'paso',
  'usar', 'usando', 'crea', 'crear', 'proyecto', 'libre', 'trama', 'studio', 'youtube', 'tiktok',
  'shorts', 'reels', 'reglas', 'archivo', 'funciona', 'arregla', 'arreglan', 'saco', 'sacado'
])

function normalizarTexto(s = '') {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

function slugify(s = '') {
  return normalizarTexto(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}

function guardarAtomico(ruta, contenido) {
  mkdirSync(dirname(ruta), { recursive: true })
  const tmp = `${ruta}.tmp.${process.pid}.${Date.now()}`
  writeFileSync(tmp, contenido, 'utf8')
  copyFileSync(tmp, ruta)
  rmSync(tmp, { force: true })
}

export function rutaGrafoMemoria(appSupportDir) {
  return rutasCreador(appSupportDir).grafo
}

export function crearGrafoVacio() {
  return {
    version: VERSION_GRAFO,
    actualizadoEn: new Date().toISOString(),
    nodos: [],
    aristas: []
  }
}

export function leerGrafoMemoria(appSupportDir) {
  const ruta = rutaGrafoMemoria(appSupportDir)
  try {
    const raw = JSON.parse(readFileSync(ruta, 'utf8'))
    if (raw && Array.isArray(raw.nodos) && Array.isArray(raw.aristas)) {
      return raw
    }
  } catch {}
  return crearGrafoVacio()
}

export function guardarGrafoMemoria(grafo, appSupportDir) {
  const limpio = {
    version: VERSION_GRAFO,
    actualizadoEn: new Date().toISOString(),
    nodos: Array.isArray(grafo?.nodos) ? grafo.nodos : [],
    aristas: Array.isArray(grafo?.aristas) ? grafo.aristas : []
  }
  guardarAtomico(rutaGrafoMemoria(appSupportDir), JSON.stringify(limpio, null, 2))
  return limpio
}

/** Extrae entidades canónicas (marcas, herramientas, frameworks, repos) de un texto. */
export function extraerEntidades(texto = '') {
  const raw = String(texto || '')
  const encontradas = []
  const vistas = new Set()
  for (const [nombre, regex] of ENTIDADES_CONOCIDAS) {
    if (regex.test(raw)) {
      const k = nombre.toLowerCase()
      if (!vistas.has(k)) {
        vistas.add(k)
        encontradas.push(nombre)
      }
    }
  }
  return encontradas
}

/** Extrae temas normalizados (con sinónimos y sin ruido genérico). */
export function extraerTemasNormalizados(texto = '', maxTemas = 8) {
  const base = extraerTokensTema(texto)
  const norm = normalizarTexto(texto)
  const temas = []
  const vistos = new Set()

  // Frases compuestas clave
  if (/\bmodern\s+web\s+guidance\b/.test(norm)) { vistos.add('modern-web-guidance'); temas.push('modern-web-guidance') }
  if (/\bagent\s+skills?\b/.test(norm)) { vistos.add('agent-skills'); temas.push('agent-skills') }
  if (/\bvibe\s*coding\b/.test(norm)) { vistos.add('vibe-coding'); temas.push('vibe-coding') }
  if (/\bopen\s*source\b|\bcodigo\s+abierto\b/.test(norm)) { vistos.add('open-source'); temas.push('open-source') }
  if (/\binteligencia\s+artificial\b|\bia\b/.test(norm)) { vistos.add('inteligencia-artificial'); temas.push('inteligencia-artificial') }
  if (/\bgithub\s+student\b/.test(norm)) { vistos.add('github-student-pack'); temas.push('github-student-pack') }

  for (const tok of base) {
    const limpio = normalizarTexto(tok)
    if (!limpio || limpio.length < 3 || STOP_TEMAS.has(limpio)) continue
    const canon = SINONIMOS_TEMA.get(limpio) || limpio
    if (STOP_TEMAS.has(canon) || vistos.has(canon)) continue
    vistos.add(canon)
    temas.push(canon)
    if (temas.length >= maxTemas) break
  }
  return temas
}

/** Detecta el arquetipo de gancho (0–3 s) a partir del título o hook propuesto. */
export function detectarGancho(texto = '') {
  const t = normalizarTexto(texto)
  if (!t) return 'explicacion-directa'
  if (/^(?:deja\s+de|para\s+de|nunca|no\s+uses|no\s+hagas|si\s+sigues|el\s+error|mentira|alerta)/.test(t) || /\bobsolet|\berror\s+que\b/.test(t)) {
    return 'contrarian-alerta'
  }
  if (/[¿?]/.test(texto) || /^(?:sabias|por\s+que|como\s+puedes|has\s+probado|sigues\s+usando)/.test(t)) {
    return 'pregunta-directa'
  }
  if (/\bgratis|gratuit|sin\s+pagar|free|\$\d+/.test(t)) {
    return 'recurso-gratis'
  }
  if (/^\d+\s+|\b(?:top|mejores|consejos|reglas|pasos|herramientas)\b/.test(t)) {
    return 'lista-numerada'
  }
  if (/\bacaba\s+de|nuevo|lanz|filtrado|noticia|hoy\b/.test(t)) {
    return 'noticia-urgente'
  }
  return 'directo-al-grano'
}

function normalizarFormula(raw = '', textoFallback = '', estiloFallback = '') {
  const s = normalizarTexto(raw)
  const canonicas = [
    ['experimento-en-vivo', /\bexperimento|\bprueba\s+real|\ben\s+vivo\b/],
    ['contrarian-alerta', /\bcontrarian|\balerta\b|\bmito\b|\berror\b/],
    ['tutorial-practico', /\btutorial|\bpaso\s+a\s+paso|\bguia\b/],
    ['lista-rapida', /\blista|\btop\b|\bconsejos\b|\breglas\b/],
    ['comparativa-versus', /\bcomparativa|\bversus|\bvs\b/],
    ['historia-caso', /\bhistoria|\bcaso\b|\bstory\b/],
    ['noticia-analisis', /\bnoticia|\banalisis\b|\bnovedad/],
    ['explicacion-directa', /\bexplicacion|\bdirecta\b/]
  ]
  if (s) {
    for (const [id] of canonicas) {
      if (s === id || s.startsWith(id)) return id
    }
    for (const [id, rx] of canonicas) {
      if (rx.test(s)) return id
    }
    const sl = slugify(s)
    if (sl && sl.length <= 28) return sl
  }
  return detectarFormula({ titulo: textoFallback, estilo: estiloFallback }) || 'explicacion-directa'
}

function fechaDesdeProyectoId(proyectoId = '') {
  const m = String(proyectoId || '').match(/(\d{13})/)
  if (!m) return null
  const ms = Number(m[1])
  if (!Number.isFinite(ms) || ms < 1_577_836_800_000 || ms > Date.now() + 86_400_000) return null
  return new Date(ms).toISOString()
}

function normalizarUrlReferencia(url = '') {
  const u = String(url || '').trim()
  if (!/^https?:\/\//i.test(u)) return ''
  try {
    const parsed = new URL(u)
    // Quitar query params de tracking en TikTok/YouTube/etc.
    parsed.search = ''
    parsed.hash = ''
    return parsed.toString().replace(/\/+$/, '')
  } catch {
    return u.split('?')[0].replace(/\/+$/, '')
  }
}

function upsertNodo(grafo, { id, tipo, etiqueta, meta = {}, fecha }) {
  const ahora = fecha || new Date().toISOString()
  const idx = grafo.nodos.findIndex((n) => n.id === id)
  if (idx >= 0) {
    const prev = grafo.nodos[idx]
    grafo.nodos[idx] = {
      ...prev,
      etiqueta: etiqueta || prev.etiqueta,
      meta: { ...(prev.meta || {}), ...(meta || {}) },
      actualizadoEn: ahora
    }
    return grafo.nodos[idx]
  }
  const nuevo = {
    id,
    tipo,
    etiqueta,
    meta,
    creadoEn: ahora,
    actualizadoEn: ahora
  }
  grafo.nodos.push(nuevo)
  return nuevo
}

function upsertArista(grafo, { origen, destino, relacion, peso = 1, fecha, meta }) {
  if (!origen || !destino || origen === destino) return
  const id = `${origen}|${relacion}|${destino}`
  const ahora = fecha || new Date().toISOString()
  const idx = grafo.aristas.findIndex((a) => a.id === id)
  if (idx >= 0) {
    const prev = grafo.aristas[idx]
    grafo.aristas[idx] = {
      ...prev,
      peso: relacion === 'COOCURRE_CON' ? Number(prev.peso || 1) + 1 : Math.max(Number(prev.peso || 1), peso),
      fecha: ahora,
      ...(meta ? { meta: { ...(prev.meta || {}), ...meta } } : {})
    }
    return grafo.aristas[idx]
  }
  const arista = {
    id,
    origen,
    destino,
    relacion,
    peso,
    fecha: ahora,
    ...(meta ? { meta } : {})
  }
  grafo.aristas.push(arista)
  return arista
}

/**
 * Registra (o actualiza de forma idempotente) un video en el grafo de memoria del creador,
 * conectándolo con sus temas, entidades, fórmula, gancho y videos virales de referencia.
 */
export function registrarVideoEnGrafo(entrada = {}, appSupportDir, grafoEnMemoria = null) {
  const titulo = String(entrada.titulo || entrada.tema || '').trim()
  if (!titulo) return null

  const grafo = grafoEnMemoria || leerGrafoMemoria(appSupportDir)
  const origen = entrada.origen || 'trama' // 'tiktok' | 'trama' | 'estrategia'
  const fecha = entrada.fecha || entrada.publicadoEn || new Date().toISOString()
  const textoCompleto = [
    titulo,
    entrada.tema || '',
    entrada.descripcion || '',
    entrada.hook || '',
    entrada.resumen || '',
    Array.isArray(entrada.hashtags) ? entrada.hashtags.join(' ') : ''
  ].filter(Boolean).join(' ')

  const projSlug = entrada.proyectoId
    ? (String(entrada.proyectoId).startsWith('proj_') ? String(entrada.proyectoId) : `proj_${entrada.proyectoId}`)
    : null
  const claveUnica = entrada.id
    ? String(entrada.id)
    : projSlug
      ? projSlug
      : createHash('sha1').update(`${origen}:${normalizarTexto(titulo).slice(0, 80)}`).digest('hex').slice(0, 12)
  // Unificar proyecto de TRAMA/estrategia bajo un mismo ID de nodo para que evolucione sin duplicarse
  const prefijoId = projSlug ? 'trama' : origen
  const videoId = `vid:${prefijoId}:${claveUnica.replace(/[^a-zA-Z0-9_-]/g, '')}`

  const temas = Array.isArray(entrada.temas) && entrada.temas.length
    ? Array.from(new Set(entrada.temas.map((t) => slugify(t)).filter(Boolean)))
    : extraerTemasNormalizados(textoCompleto)
  const entidades = Array.isArray(entrada.entidades) && entrada.entidades.length
    ? Array.from(new Set(entrada.entidades.map((e) => String(e).trim()).filter(Boolean)))
    : extraerEntidades(textoCompleto)
  const formula = normalizarFormula(entrada.formula || '', textoCompleto, entrada.estiloVisual || '')
  const gancho = String(entrada.gancho || detectarGancho(entrada.hook || titulo)).trim()
  const referencias = (Array.isArray(entrada.referencias) ? entrada.referencias : (entrada.referenciaUrl ? [entrada.referenciaUrl] : []))
    .map((r) => (typeof r === 'string' ? normalizarUrlReferencia(r) : normalizarUrlReferencia(r?.url || '')))
    .filter(Boolean)

  upsertNodo(grafo, {
    id: videoId,
    tipo: 'video',
    etiqueta: titulo.slice(0, 96),
    fecha,
    meta: {
      origen,
      fecha,
      proyectoId: entrada.proyectoId || null,
      estiloVisual: entrada.estiloVisual || null,
      duracionSeg: Number(entrada.duracionSeg || 0) || null,
      vistas: Number.isFinite(Number(entrada.vistas)) ? Number(entrada.vistas) : null,
      ratioVsMediana: Number.isFinite(Number(entrada.ratioVsMediana)) ? Number(entrada.ratioVsMediana) : null,
      url: entrada.url || null,
      formula,
      gancho,
      temas,
      entidades
    }
  })

  // Conectar temas
  const temaIds = []
  for (const t of temas) {
    const tid = `tema:${slugify(t)}`
    if (tid === 'tema:') continue
    temaIds.push(tid)
    upsertNodo(grafo, { id: tid, tipo: 'tema', etiqueta: t, fecha })
    upsertArista(grafo, { origen: videoId, destino: tid, relacion: 'TRATA_TEMA', peso: 1, fecha })
  }

  // Aristas de co-ocurrencia entre temas (para traversal 2-hop)
  for (let i = 0; i < temaIds.length; i++) {
    for (let j = i + 1; j < temaIds.length; j++) {
      const [a, b] = temaIds[i] < temaIds[j] ? [temaIds[i], temaIds[j]] : [temaIds[j], temaIds[i]]
      upsertArista(grafo, { origen: a, destino: b, relacion: 'COOCURRE_CON', peso: 1, fecha })
    }
  }

  // Conectar entidades
  for (const ent of entidades) {
    const eid = `entidad:${slugify(ent)}`
    if (eid === 'entidad:') continue
    upsertNodo(grafo, { id: eid, tipo: 'entidad', etiqueta: ent, fecha })
    upsertArista(grafo, { origen: videoId, destino: eid, relacion: 'MENCIONA_ENTIDAD', peso: 1, fecha })
  }

  // Conectar fórmula y gancho
  if (formula) {
    const fid = `formula:${slugify(formula)}`
    upsertNodo(grafo, { id: fid, tipo: 'formula', etiqueta: formula, fecha })
    upsertArista(grafo, {
      origen: videoId,
      destino: fid,
      relacion: 'USA_FORMULA',
      peso: 1,
      fecha,
      meta: Number.isFinite(Number(entrada.ratioVsMediana)) ? { ratioVsMediana: Number(entrada.ratioVsMediana) } : undefined
    })
  }
  if (gancho) {
    const gid = `gancho:${slugify(gancho)}`
    upsertNodo(grafo, { id: gid, tipo: 'gancho', etiqueta: gancho, fecha })
    upsertArista(grafo, { origen: videoId, destino: gid, relacion: 'ABRE_CON_GANCHO', peso: 1, fecha })
  }

  // Conectar referencias virales usadas (para nunca reciclar el mismo video viral)
  for (const refUrl of referencias) {
    const rid = `ref:${createHash('sha1').update(refUrl).digest('hex').slice(0, 12)}`
    upsertNodo(grafo, { id: rid, tipo: 'referencia', etiqueta: refUrl, fecha, meta: { url: refUrl } })
    upsertArista(grafo, { origen: videoId, destino: rid, relacion: 'INSPIRADO_EN', peso: 1, fecha })
  }

  if (!grafoEnMemoria) {
    guardarGrafoMemoria(grafo, appSupportDir)
  }
  return { videoId, temas, entidades, formula, gancho, referencias }
}

/** Quita del grafo los nodos de video que cumplan `sobra` y poda aristas/nodos huérfanos. */
function podarVideos(grafo, sobra) {
  const fuera = new Set(grafo.nodos.filter((n) => n.tipo === 'video' && sobra(n)).map((n) => n.id))
  if (!fuera.size) return false
  grafo.nodos = grafo.nodos.filter((n) => !fuera.has(n.id))
  grafo.aristas = grafo.aristas.filter((a) => !fuera.has(a.origen) && !fuera.has(a.destino))
  // Podar nodos no-video que quedaron sin ninguna conexión
  const conectados = new Set()
  for (const a of grafo.aristas) {
    conectados.add(a.origen)
    conectados.add(a.destino)
  }
  grafo.nodos = grafo.nodos.filter((n) => n.tipo === 'video' || conectados.has(n.id))
  return true
}

/** Elimina un nodo de video del grafo. */
export function eliminarNodoVideo(nodoId, appSupportDir) {
  const grafo = leerGrafoMemoria(appSupportDir)
  if (!podarVideos(grafo, (n) => n.id === nodoId)) return { eliminado: false, grafo }
  guardarGrafoMemoria(grafo, appSupportDir)
  return { eliminado: true, grafo }
}

/**
 * Sincroniza el grafo de memoria desde TODAS las fuentes reales:
 *   1. Cuenta propia de TikTok (`cuenta-propia.json`)
 *   2. Proyectos de TRAMA Studio (`trama-proyectos.json`)
 *   3. Estrategias y videos libres en disco (`research-projects/<id>/...`)
 */
export function sincronizarGrafoMemoria({ appSupportDir, workspaceRoot = '' } = {}) {
  const grafo = leerGrafoMemoria(appSupportDir)
  let importadosTikTok = 0
  let importadosTrama = 0
  // Cada cuenta recuerda solo sus propios videos.
  const esDeEstaCuenta = filtroProyectosDeCuenta(appSupportDir)
  podarVideos(grafo, (n) => n.meta?.proyectoId && !esDeEstaCuenta(n.meta.proyectoId))

  // 1. Videos propios de TikTok
  const cuenta = leerCuentaPropia(appSupportDir)
  const medianaVistas = (() => {
    const vals = (cuenta?.videos || []).map((v) => Number(v.vistas ?? v.views ?? 0)).filter((n) => n > 0).sort((a, b) => a - b)
    if (!vals.length) return 0
    const mid = Math.floor(vals.length / 2)
    return vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2
  })()

  for (const v of cuenta?.videos || []) {
    const titulo = String(v.titulo || v.descripcion || '').trim()
    if (!titulo) continue
    const vistas = Number(v.vistas ?? v.views ?? 0)
    const ratio = medianaVistas > 0 ? Math.round((vistas / medianaVistas) * 100) / 100 : null
    registrarVideoEnGrafo({
      id: v.id || v.url || titulo,
      origen: 'tiktok',
      titulo,
      descripcion: v.descripcion || '',
      hashtags: v.hashtags || [],
      duracionSeg: v.duracionSeg || v.duration || 0,
      vistas,
      ratioVsMediana: ratio,
      url: v.url || null,
      fecha: v.publicadoEn || cuenta.actualizadoEn || new Date().toISOString()
    }, appSupportDir, grafo)
    importadosTikTok++
  }

  // 2. Proyectos de TRAMA Studio
  const proyectosSincronizados = new Set()
  if (workspaceRoot) {
    const rutaProyectos = join(workspaceRoot, 'trama-proyectos.json')
    if (existsSync(rutaProyectos)) {
      try {
        const rawProyectos = JSON.parse(readFileSync(rutaProyectos, 'utf8'))
        const listaProyectos = Array.isArray(rawProyectos)
          ? rawProyectos
          : (Array.isArray(rawProyectos?.proyectos) ? rawProyectos.proyectos : [])
        for (const p of listaProyectos) {
          const titulo = String(p?.titulo || p?.ideaData?.tema || '').trim()
          if (!titulo || /^proyecto\s+\d+$/i.test(titulo) || !esDeEstaCuenta(p.id)) continue
          // Solo indexar proyectos que ya tienen idea/guion/video/recomendación real
          const tieneContenido = Boolean(p?.videoGenerado || p?.renderPath || p?.guionData || p?.ideaData || p?.creadorRecomendacion)
          if (!tieneContenido) continue
          const rec = p?.creadorRecomendacion || {}
          const refs = Array.isArray(rec.referencias) ? rec.referencias : []
          const fechaProyecto = p?.videoMetadata?.exportedAt || fechaDesdeProyectoId(p?.id) || new Date().toISOString()
          registrarVideoEnGrafo({
            proyectoId: p.id,
            origen: 'trama',
            titulo,
            tema: rec.temaRecomendado || p?.ideaData?.tema || '',
            descripcion: p?.ideaData?.premisa || '',
            resumen: p?.videoMetadata?.resumen || '',
            hook: rec.hookPropuesto || p?.ideaData?.hook || '',
            formula: rec.formulaRecomendada || undefined,
            estiloVisual: p?.estilo || null,
            duracionSeg: p?.videoMetadata?.duration || p?.duracionSegundos || 0,
            referencias: refs,
            fecha: fechaProyecto
          }, appSupportDir, grafo)
          proyectosSincronizados.add(String(p.id))
        }
      } catch {}
    }

    // 3. Escanear research-projects/* para estrategias, referencias diseccionadas y entregas libres
    const dirResearch = join(workspaceRoot, 'research-projects')
    if (existsSync(dirResearch)) {
      try {
        for (const entry of readdirSync(dirResearch, { withFileTypes: true })) {
          if (!entry.isDirectory() || !esDeEstaCuenta(entry.name)) continue
          const base = join(dirResearch, entry.name)
          let resLibre = null
          let est = null
          let rad = null
          try { resLibre = JSON.parse(readFileSync(join(base, 'libre-salida', 'resultado.json'), 'utf8')) } catch {}
          try { est = JSON.parse(readFileSync(join(base, 'fuentes', 'estrategia-creador.json'), 'utf8')) } catch {}
          if (!est) {
            try { est = JSON.parse(readFileSync(join(base, 'fuentes', 'recomendacion-creador.json'), 'utf8')) } catch {}
          }
          try { rad = JSON.parse(readFileSync(join(base, 'fuentes', 'referencias', 'radiografia-ritmo.json'), 'utf8')) } catch {}
          if (!resLibre && !est) continue
          const titulo = String(resLibre?.titulo || est?.temaRecomendado || est?.titular || '').trim()
          if (!titulo) continue
          const refs = [
            ...(Array.isArray(est?.referencias) ? est.referencias : []),
            ...(rad?.url ? [rad.url] : [])
          ]
          registrarVideoEnGrafo({
            proyectoId: entry.name,
            origen: resLibre ? 'trama' : 'estrategia',
            titulo,
            tema: est?.temaRecomendado || '',
            resumen: resLibre?.resumen || '',
            hook: est?.hookPropuesto || '',
            formula: est?.formulaRecomendada || undefined,
            estiloVisual: resLibre ? 'libre' : null,
            referencias: refs,
            fecha: est?.guardadaEn || fechaDesdeProyectoId(entry.name) || new Date().toISOString()
          }, appSupportDir, grafo)
          proyectosSincronizados.add(String(entry.name))
        }
      } catch {}
    }
  }
  importadosTrama = proyectosSincronizados.size

  guardarGrafoMemoria(grafo, appSupportDir)
  return {
    grafo,
    importadosTikTok,
    importadosTrama
  }
}

function diasDesde(iso) {
  if (!iso) return 30
  const ms = Date.now() - new Date(iso).getTime()
  if (!Number.isFinite(ms) || ms < 0) return 0
  return Math.round((ms / 86_400_000) * 10) / 10
}

/**
 * Consulta el grafo de memoria ANTES de generar o recomendar un video para detectar:
 *   - Repetición directa (1-hop en temas/entidades) y relacionada (2-hop vía COOCURRE_CON)
 *   - Reciclaje de un video viral de referencia ya usado
 *   - Racha consecutiva de fórmula o gancho
 *   - Territorios vírgenes del nicho (keywords con 0 videos en el grafo)
 */
export function consultarGrafoAntiRepeticion(
  grafo,
  {
    concepto = '',
    tema = '',
    entidades = [],
    formula = '',
    gancho = '',
    referenciaUrls = [],
    nicho = null,
    ventanaDias = 30,
    excluirProyectoId = '',
    excluirVideoId = ''
  } = {}
) {
  const nodos = grafo?.nodos || []
  const aristas = grafo?.aristas || []
  const textoEval = `${concepto || ''} ${tema || ''}`.trim()

  const temasPropuestos = new Set(extraerTemasNormalizados(textoEval))
  const entidadesPropuestas = new Set([
    ...extraerEntidades(textoEval).map((e) => e.toLowerCase()),
    ...(Array.isArray(entidades) ? entidades.map((e) => String(e).toLowerCase()) : [])
  ])
  const formulaPropuesta = formula ? normalizarFormula(formula, textoEval) : (textoEval ? detectarFormula({ titulo: textoEval }) : '')
  const ganchoPropuesto = gancho || (textoEval ? detectarGancho(textoEval) : '')
  const refsPropuestas = new Set(
    (Array.isArray(referenciaUrls) ? referenciaUrls : []).map(normalizarUrlReferencia).filter(Boolean)
  )

  const idsExcluidos = new Set()
  if (excluirVideoId) idsExcluidos.add(String(excluirVideoId))
  if (excluirProyectoId) {
    const pSlug = String(excluirProyectoId).startsWith('proj_') ? String(excluirProyectoId) : `proj_${excluirProyectoId}`
    idsExcluidos.add(`vid:trama:${pSlug.replace(/[^a-zA-Z0-9_-]/g, '')}`)
    idsExcluidos.add(`vid:estrategia:${pSlug.replace(/[^a-zA-Z0-9_-]/g, '')}`)
  }

  // Índice de adyacencia por video y mapa de co-ocurrencias 2-hop
  const videos = nodos
    .filter((n) => n.tipo === 'video' && !idsExcluidos.has(n.id) && (!excluirProyectoId || n.meta?.proyectoId !== excluirProyectoId))
    .sort((a, b) => new Date(b.meta?.fecha || b.actualizadoEn || 0).getTime() - new Date(a.meta?.fecha || a.actualizadoEn || 0).getTime())
  const videosValidosIds = new Set(videos.map((v) => v.id))

  const temasPorVideo = new Map()
  const entidadesPorVideo = new Map()
  const refsPorVideo = new Map()
  const vecinosCoocurrencia = new Map()
  const gradoTema = new Map()
  const gradoEntidad = new Map()
  const refsUsadasGlobal = new Set()

  const mapaNodos = new Map(nodos.map((n) => [n.id, n]))

  for (const a of aristas) {
    if (a.relacion === 'TRATA_TEMA') {
      if (!videosValidosIds.has(a.origen)) continue
      const etiqueta = mapaNodos.get(a.destino)?.etiqueta || a.destino.replace(/^tema:/, '')
      if (!temasPorVideo.has(a.origen)) temasPorVideo.set(a.origen, new Set())
      temasPorVideo.get(a.origen).add(etiqueta)
      gradoTema.set(etiqueta, (gradoTema.get(etiqueta) || 0) + 1)
    } else if (a.relacion === 'MENCIONA_ENTIDAD') {
      if (!videosValidosIds.has(a.origen)) continue
      const etiqueta = (mapaNodos.get(a.destino)?.etiqueta || a.destino.replace(/^entidad:/, '')).toLowerCase()
      if (!entidadesPorVideo.has(a.origen)) entidadesPorVideo.set(a.origen, new Set())
      entidadesPorVideo.get(a.origen).add(etiqueta)
      gradoEntidad.set(etiqueta, (gradoEntidad.get(etiqueta) || 0) + 1)
    } else if (a.relacion === 'INSPIRADO_EN') {
      if (!videosValidosIds.has(a.origen)) continue
      const url = mapaNodos.get(a.destino)?.meta?.url || mapaNodos.get(a.destino)?.etiqueta || ''
      const normUrl = normalizarUrlReferencia(url)
      if (normUrl) {
        refsUsadasGlobal.add(normUrl)
        if (!refsPorVideo.has(a.origen)) refsPorVideo.set(a.origen, new Set())
        refsPorVideo.get(a.origen).add(normUrl)
      }
    } else if (a.relacion === 'COOCURRE_CON') {
      const tA = mapaNodos.get(a.origen)?.etiqueta || a.origen.replace(/^tema:/, '')
      const tB = mapaNodos.get(a.destino)?.etiqueta || a.destino.replace(/^tema:/, '')
      if (!vecinosCoocurrencia.has(tA)) vecinosCoocurrencia.set(tA, new Set())
      if (!vecinosCoocurrencia.has(tB)) vecinosCoocurrencia.set(tB, new Set())
      vecinosCoocurrencia.get(tA).add(tB)
      vecinosCoocurrencia.get(tB).add(tA)
    }
  }

  // Expansión 2-hop de temas propuestos a través del grafo
  const temas2Hop = new Set()
  for (const t of temasPropuestos) {
    for (const vecino of vecinosCoocurrencia.get(t) || []) {
      if (!temasPropuestos.has(vecino)) temas2Hop.add(vecino)
    }
  }

  // Evaluar cada video memorizado contra el concepto propuesto
  const coincidencias = []
  const referenciasYaUsadas = []

  for (const vid of videos) {
    const vTemas = temasPorVideo.get(vid.id) || new Set()
    const vEnts = entidadesPorVideo.get(vid.id) || new Set()
    const vRefs = refsPorVideo.get(vid.id) || new Set()

    const temasComunes = [...temasPropuestos].filter((t) => vTemas.has(t))
    const entsComunes = [...entidadesPropuestas].filter((e) => vEnts.has(e))
    const hop2Comunes = [...temas2Hop].filter((t) => vTemas.has(t))
    const refsComunes = [...refsPropuestas].filter((r) => vRefs.has(r))
    if (refsComunes.length) referenciasYaUsadas.push(...refsComunes)

    if (!temasComunes.length && !entsComunes.length && !refsComunes.length && !hop2Comunes.length) continue

    const unionTemas = Math.max(1, new Set([...temasPropuestos, ...vTemas]).size)
    const jaccardTemas = temasPropuestos.size ? temasComunes.length / unionTemas : 0
    const coberturaPropuesta = temasPropuestos.size ? temasComunes.length / temasPropuestos.size : 0
    const scoreTemas = Math.max(jaccardTemas, coberturaPropuesta * 0.85)

    const unionEnts = Math.max(1, new Set([...entidadesPropuestas, ...vEnts]).size)
    const scoreEnts = entidadesPropuestas.size ? (entsComunes.length / unionEnts) : 0
    const score2Hop = temas2Hop.size ? Math.min(1, hop2Comunes.length / Math.max(2, vTemas.size)) : 0

    let simBruta = (scoreTemas * 0.58) + (scoreEnts * 0.30) + (score2Hop * 0.12)
    if (refsComunes.length > 0) simBruta = Math.min(1, simBruta + 0.55)
    // Si coincide entidad principal específica (ej. Modern Web Guidance, GitHub Student Pack) + tema
    if (entsComunes.some((e) => e.includes(' ')) && temasComunes.length >= 1) {
      simBruta = Math.min(1, simBruta + 0.28)
    }

    const dias = diasDesde(vid.meta?.fecha || vid.actualizadoEn)
    const factorRecencia = 0.45 + (0.55 * Math.exp(-dias / Math.max(7, ventanaDias * 0.7)))
    const scorePonderado = Math.min(1, simBruta * factorRecencia)
    const similitudPct = Math.round(scorePonderado * 100)

    if (similitudPct >= 15 || refsComunes.length > 0) {
      coincidencias.push({
        videoId: vid.id,
        titulo: vid.etiqueta,
        origen: vid.meta?.origen || 'trama',
        diasAtras: dias,
        similitudPct,
        temasComunes,
        entidadesComunes: entsComunes,
        referenciaRepetida: refsComunes.length > 0,
        formula: vid.meta?.formula || null,
        vistas: vid.meta?.vistas ?? null,
        ratioVsMediana: vid.meta?.ratioVsMediana ?? null
      })
    }
  }

  coincidencias.sort((a, b) => b.similitudPct - a.similitudPct || a.diasAtras - b.diasAtras)
  const topCoincidencia = coincidencias[0] || null
  const similitudMaxPct = topCoincidencia?.similitudPct || 0

  // Rachas de fórmula y gancho en los últimos 5 videos
  const recientes5 = videos.slice(0, 5)
  const contarRacha = (campo, valor) => {
    if (!valor) return 0
    let c = 0
    for (const v of recientes5) {
      if ((v.meta?.[campo] || '') === valor) c++
      else break
    }
    return c
  }
  const ultimaFormula = recientes5[0]?.meta?.formula || null
  const ultimoGancho = recientes5[0]?.meta?.gancho || null
  const rachaFormula = {
    formula: formulaPropuesta || ultimaFormula,
    consecutivas: contarRacha('formula', formulaPropuesta || ultimaFormula),
    enUltimos5: recientes5.filter((v) => v.meta?.formula === (formulaPropuesta || ultimaFormula)).length
  }
  const rachaGancho = {
    gancho: ganchoPropuesto || ultimoGancho,
    consecutivas: contarRacha('gancho', ganchoPropuesto || ultimoGancho),
    enUltimos5: recientes5.filter((v) => v.meta?.gancho === (ganchoPropuesto || ultimoGancho)).length
  }

  // Temas en enfriamiento (cubiertos en los últimos `ventanaDias` días)
  const temasRecientes = new Map()
  for (const v of videos) {
    const d = diasDesde(v.meta?.fecha || v.actualizadoEn)
    if (d > ventanaDias) continue
    for (const t of temasPorVideo.get(v.id) || []) {
      const prev = temasRecientes.get(t)
      if (!prev || d < prev.diasAtras) {
        temasRecientes.set(t, { tema: t, diasAtras: d, veces: (prev?.veces || 0) + 1 })
      } else {
        prev.veces++
      }
    }
  }
  const temasEnEnfriamiento = [...temasRecientes.values()]
    .sort((a, b) => a.diasAtras - b.diasAtras || b.veces - a.veces)
    .slice(0, 10)

  // Territorios vírgenes del nicho (keywords/hashtags del nicho con 0 videos en el grafo)
  const semillasNicho = [
    ...(nicho?.keywords || []),
    ...(nicho?.hashtags || []).map((h) => String(h).replace(/^#/, ''))
  ]
  const territoriosVirgenes = []
  const vistosVirgenes = new Set()
  for (const s of semillasNicho) {
    const limpio = String(s || '').trim()
    if (!limpio) continue
    const k = normalizarTexto(limpio)
    if (vistosVirgenes.has(k)) continue
    vistosVirgenes.add(k)
    const tNorms = extraerTemasNormalizados(limpio)
    const eNorms = extraerEntidades(limpio).map((e) => e.toLowerCase())
    const videosCubriendo = Math.max(
      ...tNorms.map((t) => gradoTema.get(t) || 0),
      ...eNorms.map((e) => gradoEntidad.get(e) || 0),
      0
    )
    if (videosCubriendo === 0) {
      territoriosVirgenes.push(limpio)
    }
  }

  const hayRefRepetida = referenciasYaUsadas.length > 0
  const riesgoRepeticion = (hayRefRepetida || similitudMaxPct >= 52)
    ? 'critico'
    : (similitudMaxPct >= 34 && (topCoincidencia?.diasAtras ?? 99) <= ventanaDias)
      ? 'alto'
      : (similitudMaxPct >= 20 || rachaFormula.enUltimos5 >= 3 || rachaGancho.consecutivas >= 2)
        ? 'medio'
        : 'bajo'

  const bloqueaRepeticion = riesgoRepeticion === 'critico' || riesgoRepeticion === 'alto'

  // Resumen ejecutivo listo para el prompt o la UI
  const lineasResumen = []
  if (topCoincidencia && bloqueaRepeticion) {
    lineasResumen.push(
      `⚠️ REPETICIÓN DETECTADA (${similitudMaxPct}% de solapamiento con «${topCoincidencia.titulo}», de hace ${topCoincidencia.diasAtras} días · origen: ${topCoincidencia.origen}).`
    )
  } else if (topCoincidencia && similitudMaxPct >= 20) {
    lineasResumen.push(
      `Solapamiento parcial (${similitudMaxPct}%) con «${topCoincidencia.titulo}» (${topCoincidencia.diasAtras} días atrás); busca un ángulo distinto.`
    )
  } else {
    lineasResumen.push('Concepto fresco: sin repetición directa en el grafo de memoria del creador.')
  }
  if (hayRefRepetida) {
    lineasResumen.push(`Referencia viral ya usada anteriormente: ${referenciasYaUsadas.join(', ')}. Elige otro outlier nuevo.`)
  }
  if (rachaFormula.enUltimos5 >= 3) {
    lineasResumen.push(`Racha de fórmula: «${rachaFormula.formula}» apareció en ${rachaFormula.enUltimos5} de tus últimos 5 videos.`)
  }
  if (territoriosVirgenes.length) {
    lineasResumen.push(`Territorios vírgenes de tu nicho (0 videos en tu grafo): ${territoriosVirgenes.slice(0, 6).join(', ')}.`)
  }

  return {
    totalVideosMemorizados: videos.length,
    riesgoRepeticion,
    bloqueaRepeticion,
    similitudMaxPct,
    coincidencias: coincidencias.slice(0, 4),
    referenciasYaUsadas: Array.from(new Set(referenciasYaUsadas)),
    referenciasTotalesEnGrafo: [...refsUsadasGlobal],
    rachaFormula,
    rachaGancho,
    temasEnEnfriamiento,
    territoriosVirgenes: territoriosVirgenes.slice(0, 8),
    resumen: lineasResumen.join(' ')
  }
}

/** Devuelve una vista compacta y lista para renderizar el grafo en la interfaz de Opciones → Modo Creador. */
export function resumenGrafoPublico(appSupportDir, { nicho = null } = {}) {
  const grafo = leerGrafoMemoria(appSupportDir)
  const cfg = nicho ? { nicho } : leerConfigCreador(appSupportDir)
  const diagnosticoBase = consultarGrafoAntiRepeticion(grafo, { nicho: cfg?.nicho || null })

  const videos = grafo.nodos
    .filter((n) => n.tipo === 'video')
    .sort((a, b) => new Date(b.meta?.fecha || b.actualizadoEn || 0).getTime() - new Date(a.meta?.fecha || a.actualizadoEn || 0).getTime())
  const temas = grafo.nodos.filter((n) => n.tipo === 'tema')
  const entidades = grafo.nodos.filter((n) => n.tipo === 'entidad')
  const formulas = grafo.nodos.filter((n) => n.tipo === 'formula')
  const referencias = grafo.nodos.filter((n) => n.tipo === 'referencia')

  // Subgrafo visual limpio: hasta 14 videos recientes + sus temas, entidades y fórmulas más conectados
  const grado = new Map()
  for (const a of grafo.aristas) {
    grado.set(a.origen, (grado.get(a.origen) || 0) + 1)
    grado.set(a.destino, (grado.get(a.destino) || 0) + 1)
  }
  const videosVis = videos.slice(0, 12)
  const idsVis = new Set(videosVis.map((v) => v.id))
  const vecinosOrdenados = grafo.nodos
    .filter((n) => n.tipo === 'tema' || n.tipo === 'entidad' || n.tipo === 'formula')
    .sort((a, b) => (grado.get(b.id) || 0) - (grado.get(a.id) || 0))
    .slice(0, 22)
  for (const n of vecinosOrdenados) idsVis.add(n.id)

  const nodosVisuales = [...videosVis, ...vecinosOrdenados].map((n) => ({
    id: n.id,
    tipo: n.tipo,
    etiqueta: n.etiqueta,
    grado: grado.get(n.id) || 0,
    origen: n.meta?.origen || null,
    vistas: n.meta?.vistas ?? null,
    fecha: n.meta?.fecha || n.actualizadoEn || null
  }))

  const aristasVisuales = grafo.aristas
    .filter((a) => idsVis.has(a.origen) && idsVis.has(a.destino) && a.relacion !== 'COOCURRE_CON')
    .slice(0, 80)
    .map((a) => ({ origen: a.origen, destino: a.destino, relacion: a.relacion }))

  return {
    actualizadoEn: grafo.actualizadoEn,
    estadisticas: {
      videos: videos.length,
      temas: temas.length,
      entidades: entidades.length,
      formulas: formulas.length,
      referencias: referencias.length,
      aristas: grafo.aristas.length
    },
    temasEnEnfriamiento: diagnosticoBase.temasEnEnfriamiento,
    territoriosVirgenes: diagnosticoBase.territoriosVirgenes,
    referenciasUsadas: referencias.map((r) => ({
      id: r.id,
      url: r.meta?.url || r.etiqueta,
      fecha: r.actualizadoEn
    })).slice(0, 10),
    ultimosVideos: videos.slice(0, 15).map((v) => ({
      id: v.id,
      titulo: v.etiqueta,
      origen: v.meta?.origen || 'trama',
      fecha: v.meta?.fecha || v.actualizadoEn,
      diasAtras: diasDesde(v.meta?.fecha || v.actualizadoEn),
      formula: v.meta?.formula || null,
      gancho: v.meta?.gancho || null,
      vistas: v.meta?.vistas ?? null,
      temas: (v.meta?.temas || []).slice(0, 5),
      entidades: (v.meta?.entidades || []).slice(0, 4)
    })),
    nodosVisuales,
    aristasVisuales
  }
}
