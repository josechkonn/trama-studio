/**
 * MCP `sonido-trama` de TRAMA Studio: el sonido del video para la IA que lo dirige (Claude Code, Codex o Antigravity).
 *
 *   - Biblioteca abierta sin copyright (Openverse: Freesound CC0 + Jamendo + Wikimedia Commons), activa por defecto
 *     y 100% gratis sin API key: `buscar_musica`, `buscar_efectos` y `descargar_sonido`.
 *   - Siempre: `perfil_sonoro` (qué efectos tiene el estilo y cuándo lleva música), `medir_audio`,
 *     `guardar_audio` y `escribir_plan_sonido` (valida y guarda sonido/plan.json, que lee el motor del estilo).
 *
 * Escribe solo dentro de TRAMA_PROYECTO. JavaScript sin paquetes; habla MCP por stdio, un JSON por renglón.
 */
import { createInterface } from 'node:readline'
import { promises as fs, existsSync } from 'node:fs'
import { join, resolve, relative, extname, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ClienteAudioLibre } from './catalogo-libre.mjs'
import { buscarMusicaYoutube, descargarAudioYoutube, esUrlYoutube, encontrarMejorTramoMusica } from './youtube-musica.mjs'
import { describirPerfil, perfilDe } from './perfiles.mjs'
import { decodificar, medirEfecto, rutaPlan, validarPlan, leerPlan } from './motor.mjs'

const PROYECTO = process.env.TRAMA_PROYECTO ? resolve(process.env.TRAMA_PROYECTO) : null
const ESTILO = process.env.TRAMA_ESTILO || ''
const LIBRE_ACTIVO = process.env.TRAMA_SONIDO_LIBRE !== '0'
const LICENCIA = process.env.TRAMA_SONIDO_LICENCIA === 'cc0' ? 'cc0' : 'comercial'
const catalogo = LIBRE_ACTIVO ? new ClienteAudioLibre({ licencia: LICENCIA }) : null

const MAX_BYTES = 400 * 1024 * 1024
const EXT = {
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/wave': '.wav',
  'audio/aac': '.aac',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/ogg': '.ogg',
  'audio/flac': '.flac'
}

const texto = (t) => [{ type: 'text', text: t }]
const nombreSeguro = (n) => String(n || 'audio').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'audio'
const dentro = (p) => PROYECTO && !relative(PROYECTO, resolve(p)).startsWith('..')

function exigirProyecto() { if (!PROYECTO) throw new Error('Este MCP no tiene carpeta de proyecto.') }

/** Comprueba que el archivo descargado se pueda decodificar y devuelve sus medidas. */
async function verificarArchivoAudio(destino, tipo) {
  let medida, tramo = null
  try {
    const pcm = await decodificar(destino, { dur: tipo === 'musica' ? 180 : 10 })
    if (pcm.length < 800) throw new Error('vacío')
    medida = medirEfecto(pcm)
    if (tipo === 'musica') tramo = encontrarMejorTramoMusica(pcm, { duracionVideo: 40 })
  } catch {
    await fs.rm(destino, { force: true })
    throw new Error('Lo descargado no es un audio que se pueda leer.')
  }
  return { destino, medida, tramo }
}

/** Escribe el audio en sonido/<musica|efectos>/ y comprueba que se puede decodificar. */
async function guardarBytes(buf, { tipo, nombre, ext }) {
  exigirProyecto()
  if (buf.length > MAX_BYTES) throw new Error('El archivo es demasiado grande.')
  const carpeta = join(PROYECTO, 'sonido', tipo === 'musica' ? 'musica' : 'efectos')
  await fs.mkdir(carpeta, { recursive: true })
  const destino = join(carpeta, `${nombreSeguro(nombre)}${ext || '.mp3'}`)
  await fs.writeFile(destino, buf)
  return verificarArchivoAudio(destino, tipo)
}

async function bajar(url, opciones) {
  if (!/^https:\/\//i.test(url)) throw new Error('Solo se descargan direcciones https.')
  if (esUrlYoutube(url)) {
    exigirProyecto()
    const carpeta = join(PROYECTO, 'sonido', opciones.tipo === 'musica' ? 'musica' : 'efectos')
    await fs.mkdir(carpeta, { recursive: true })
    const destino = join(carpeta, `${nombreSeguro(opciones.nombre)}.mp3`)
    await descargarAudioYoutube(url, destino)
    return verificarArchivoAudio(destino, opciones.tipo)
  }
  const r = await fetch(url, {
    headers: { 'User-Agent': 'TRAMA-Studio/1.0 (Open Audio Library)' },
    signal: AbortSignal.timeout(180000)
  })
  if (!r.ok) throw new Error(`La descarga respondió ${r.status}.`)
  const tipo = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
  if (tipo && !tipo.startsWith('audio/') && tipo !== 'application/octet-stream' && tipo !== 'binary/octet-stream') {
    throw new Error(`La dirección no devuelve audio (${tipo}).`)
  }
  const largo = Number(r.headers.get('content-length') || 0)
  if (largo > MAX_BYTES) throw new Error('El archivo es demasiado grande.')
  const buf = Buffer.from(await r.arrayBuffer())
  const deUrl = extname(new URL(url).pathname).toLowerCase()
  const ext = EXT[tipo] || (/^\.(mp3|wav|m4a|aac|ogg|flac)$/.test(deUrl) ? deUrl : '.mp3')
  return guardarBytes(buf, { ...opciones, ext })
}

function formatearResultados(tipo, res) {
  if (!res.resultados.length) {
    return `Sin resultados de ${tipo} para esa búsqueda. Prueba con 1 o 2 palabras en inglés más generales (p. ej. ${tipo === 'musica' ? '"ambient", "electronic", "lofi", "cinematic"' : '"whoosh", "pop", "click", "impact", "riser"'}).`
  }
  const lineas = res.resultados.map((it, i) => {
    const dur = it.duracionSeg != null ? `${it.duracionSeg} s` : '?'
    const tags = it.etiquetas.length ? ` · tags: ${it.etiquetas.slice(0, 5).join(', ')}` : ''
    return `${i + 1}. "${it.titulo}" — ${it.autor} [${it.fuente} · ${it.licencia} · ${dur}]${tags}\n   id: ${it.id}\n   url: ${it.url}`
  })
  return `Encontrados ${res.resultados.length} de ${res.total} resultados (${LICENCIA === 'cc0' ? 'solo CC0 / dominio público' : 'aptos para uso comercial'}):\n\n${lineas.join('\n\n')}\n\nDescarga el que elijas con descargar_sonido pasando tipo="${tipo}", url, nombre y (opcional) titulo/licencia/autor.`
}

const HERRAMIENTAS_BASE = [
  {
    name: 'perfil_sonoro',
    description: 'El motor sonoro de este estilo: qué categorías de efectos tiene y a qué momento va cada una, cuándo lleva música, qué buscar y cómo se baja bajo la voz. Léelo antes de buscar sonidos. También indica si la biblioteca abierta sin copyright (Openverse) está activa y qué hay ya en el plan.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'guardar_audio',
    description: 'Guarda en el proyecto un audio desde una URL https (sonido/musica o sonido/efectos). Devuelve ruta relativa y medidas (duración, arranque, golpe).',
    inputSchema: {
      type: 'object',
      required: ['url', 'tipo', 'nombre'],
      properties: {
        url: { type: 'string' },
        tipo: { type: 'string', enum: ['musica', 'efecto'] },
        nombre: { type: 'string' }
      }
    }
  },
  {
    name: 'medir_audio',
    description: 'Mide un audio del proyecto: duración, cuándo arranca (s), dónde está su parte más fuerte (s) y si está en silencio. Úsalo para elegir efectos que suenen al instante.',
    inputSchema: {
      type: 'object',
      required: ['archivo'],
      properties: { archivo: { type: 'string', description: 'ruta dentro del proyecto' } }
    }
  },
  {
    name: 'escribir_plan_sonido',
    description: 'Guarda el plan de sonido (sonido/plan.json) que usa el motor del estilo al montar. Forma: {"musica": {"usar": true|false, "motivo": "por qué", "archivo": "sonido/musica/x.mp3", "titulo": "…", "fuenteId": "…", "licencia": "CC0", "inicio": 0}, "efectos": {"<categoría>": {"archivo": "sonido/efectos/y.mp3", "titulo": "…", "fuenteId": "…", "licencia": "CC0"}}}. Las categorías que no elijas usan el kit del estilo. Devuelve errores si algo no cuadra.',
    inputSchema: { type: 'object', required: ['plan'], properties: { plan: { type: 'object' } } }
  }
]

const HERRAMIENTAS_CATALOGO = [
  {
    name: 'buscar_musica',
    description: 'Busca música sin copyright en YouTube (NCS, Audio Library, etc., vía yt-dlp) con respaldo en Openverse. Usa palabras clave en inglés que describan la vibra real del video (p. ej. "upbeat modern tech storytelling", "lofi chill", "driving electronic pulse", "cinematic inspiring"). Devuelve título, canal, duración y URL lista para descargar_sonido.',
    inputSchema: {
      type: 'object',
      required: ['consulta'],
      properties: {
        consulta: { type: 'string', description: 'palabras clave en inglés de la vibra/género (p. ej. "upbeat tech creator")' },
        limite: { type: 'number', description: 'cantidad de resultados (1–20, por defecto 8)' },
        pagina: { type: 'number', description: 'página de resultados en Openverse (por defecto 1)' },
        fuente: { type: 'string', enum: ['youtube', 'openverse', 'ambas'], description: 'fuente a consultar (por defecto "youtube", con respaldo en Openverse si no hay resultados)' }
      }
    }
  },
  {
    name: 'buscar_efectos',
    description: 'Busca efectos de sonido (SFX) en dominio público / CC0 en Openverse (Freesound + Wikimedia Commons, 100% gratis y sin atribución). Usa palabras clave en inglés como "whoosh", "pop ui", "mouse click", "impact", "riser". Devuelve título, duración, licencia y URL directa.',
    inputSchema: {
      type: 'object',
      required: ['consulta'],
      properties: {
        consulta: { type: 'string', description: 'palabras clave en inglés del efecto' },
        limite: { type: 'number', description: 'cantidad de resultados (1–20, por defecto 8)' },
        pagina: { type: 'number', description: 'página de resultados (por defecto 1)' }
      }
    }
  },
  {
    name: 'descargar_sonido',
    description: 'Descarga una canción (tipo "musica") o un efecto (tipo "efecto") encontrado con buscar_musica / buscar_efectos DENTRO del proyecto (sonido/musica o sonido/efectos), valida que sea audio real y devuelve su ruta relativa y medidas (duración, arranque, golpe).',
    inputSchema: {
      type: 'object',
      required: ['tipo', 'url', 'nombre'],
      properties: {
        tipo: { type: 'string', enum: ['musica', 'efecto'] },
        url: { type: 'string', description: 'URL directa devuelta por buscar_musica o buscar_efectos' },
        nombre: { type: 'string', description: 'nombre corto para el archivo, p. ej. "whoosh-suave" o "cama-lofi"' },
        titulo: { type: 'string', description: 'título original (opcional)' },
        licencia: { type: 'string', description: 'licencia p. ej. CC0, BY (opcional)' },
        autor: { type: 'string', description: 'autor original (opcional)' }
      }
    }
  }
]

const LLAMADAS = {
  async perfil_sonoro() {
    const plan = await leerPlan(PROYECTO)
    let biblioteca = []
    for (const sub of ['musica', 'efectos']) {
      try { biblioteca.push(...(await fs.readdir(join(PROYECTO, 'sonido', sub))).map((f) => `sonido/${sub}/${f}`)) } catch {}
    }
    return texto(`${describirPerfil(ESTILO)}

BIBLIOTECA LIBRE SIN COPYRIGHT (Openverse · Freesound CC0 + Jamendo + Wikimedia): ${catalogo ? `activa (${LICENCIA === 'cc0' ? 'solo CC0 / dominio público' : 'uso comercial CC0 + CC-BY'}). Busca con buscar_musica / buscar_efectos y descarga con descargar_sonido.` : 'en pausa (el usuario puede activarla en Opciones → Sonido). Usa el kit del estilo y decide igual si hay música.'}
PLAN ACTUAL: ${plan ? JSON.stringify(plan) : 'ninguno'}
YA DESCARGADO: ${biblioteca.length ? biblioteca.join(', ') : 'nada'}`)
  },

  async buscar_musica({ consulta, limite, pagina, fuente = 'youtube' }) {
    if (!catalogo) throw new Error('La biblioteca libre de sonido está en pausa. El usuario puede activarla en Opciones → Sonido.')
    let ytRes = { total: 0, resultados: [] }
    if (fuente === 'youtube' || fuente === 'ambas') {
      try { ytRes = await buscarMusicaYoutube(consulta, { limite }) } catch {}
    }
    if (fuente === 'youtube' && ytRes.resultados.length) {
      return texto(formatearResultados('musica', ytRes))
    }
    const ovRes = await catalogo.buscarMusica(consulta, { limite, pagina })
    if (fuente === 'ambas' && ytRes.resultados.length) {
      const combinados = [...ytRes.resultados, ...ovRes.resultados]
      return texto(formatearResultados('musica', { total: ytRes.total + ovRes.total, resultados: combinados }))
    }
    return texto(formatearResultados('musica', ovRes))
  },

  async buscar_efectos({ consulta, limite, pagina }) {
    if (!catalogo) throw new Error('La biblioteca libre de sonido está en pausa. El usuario puede activarla en Opciones → Sonido.')
    const res = await catalogo.buscarEfectos(consulta, { limite, pagina })
    return texto(formatearResultados('efecto', res))
  },

  async descargar_sonido({ tipo, url, nombre, titulo, licencia, autor }) {
    if (!['musica', 'efecto'].includes(tipo)) throw new Error('tipo debe ser "musica" o "efecto".')
    const hecho = await bajar(String(url), { tipo, nombre })
    const extra = [titulo ? `Título: ${titulo}` : '', autor ? `Autor: ${autor}` : '', licencia ? `Licencia: ${licencia}` : ''].filter(Boolean).join(' · ')
    return texto(`${informarArchivo(hecho, tipo)}${extra ? `\n${extra}` : ''}`)
  },

  async guardar_audio({ url, tipo, nombre }) {
    return texto(informarArchivo(await bajar(String(url), { tipo, nombre }), tipo))
  },

  async medir_audio({ archivo, duracionVideo = 40 }) {
    exigirProyecto()
    const p = isAbsolute(archivo) ? archivo : resolve(PROYECTO, archivo)
    if (!dentro(p) || !existsSync(p)) throw new Error('El archivo no existe dentro del proyecto.')
    const esMusica = /sonido[\\/]musica/i.test(p)
    const pcm = await decodificar(p, { dur: esMusica ? 180 : 60 })
    const tramo = esMusica ? encontrarMejorTramoMusica(pcm, { duracionVideo }) : null
    return texto(informarArchivo({ destino: p, medida: medirEfecto(pcm), tramo }, esMusica ? 'musica' : 'efecto'))
  },

  async escribir_plan_sonido({ plan }) {
    exigirProyecto()
    if (typeof plan === 'string') { try { plan = JSON.parse(plan) } catch { throw new Error('El plan no es JSON válido.') } }
    const { errores, avisos, plan: limpio } = validarPlan(plan, ESTILO, PROYECTO)
    if (errores.length) return [{ type: 'text', text: `✘ Plan NO guardado:\n- ${errores.join('\n- ')}` }]
    // rutas relativas al proyecto: el plan sigue valiendo si la carpeta se mueve
    const rel = (p) => (p ? relative(PROYECTO, p) : p)
    const guardado = {
      ...limpio,
      musica: { ...limpio.musica, archivo: rel(limpio.musica.archivo) },
      efectos: Object.fromEntries(Object.entries(limpio.efectos).map(([k, v]) => [k, { ...v, archivo: rel(v.archivo) }]))
    }
    await fs.mkdir(join(PROYECTO, 'sonido'), { recursive: true })
    await fs.writeFile(rutaPlan(PROYECTO), JSON.stringify(guardado, null, 2))
    const perfil = perfilDe(ESTILO)
    const kit = Object.keys(perfil.efectos).filter((c) => !guardado.efectos[c])
    return texto(`✔ Plan de sonido guardado en sonido/plan.json.\nMúsica: ${guardado.musica.usar ? guardado.musica.archivo : 'no'} (${guardado.musica.motivo})\nEfectos elegidos: ${Object.keys(guardado.efectos).join(', ') || 'ninguno'}${kit.length ? `; del kit: ${kit.join(', ')}` : ''}.${avisos.length ? `\nAvisos:\n- ${avisos.join('\n- ')}` : ''}\nAl montar, el motor del estilo pone cada efecto en su cuadro, baja la música bajo la voz y lo comprueba midiendo la mezcla.`)
  }
}

function informarArchivo({ destino, medida, tramo = null }, tipo) {
  const rel = PROYECTO ? relative(PROYECTO, destino) : destino
  const lineaTramo = tramo?.tramosTop?.length
    ? `\nTramo más energético (${tramo.tramosTop[0].energiaDb} dBFS): usa inicio=${tramo.inicioSugerido} s en escribir_plan_sonido para entrar directo en el ritmo (alternativas: ${tramo.tramosTop.slice(1).map((t) => `${t.inicio} s`).join(', ') || 'ninguna'}).`
    : ''
  return `✔ ${rel}\nDuración ${medida.dur} s · arranca a los ${medida.ataque} s · golpe más fuerte a los ${medida.pico} s · pico ${medida.nivelPico} dBFS${medida.silencioso ? ' · ⚠ EN SILENCIO' : ''}${lineaTramo}${tipo === 'efecto' && medida.ataque > 0.25 ? '\n⚠ Tarda en sonar; el motor lo adelanta, pero prefiere efectos que arranquen al instante.' : ''}`
}

function responder(id, result) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n') }
function fallar(id, code, message) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n') }

async function atender(m) {
  if (m.method === 'initialize') return responder(m.id, { protocolVersion: m.params?.protocolVersion || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'sonido-trama', version: '2.0.0' } })
  if (m.method === 'ping') return responder(m.id, {})
  if (m.method === 'tools/list') {
    const tools = catalogo ? [...HERRAMIENTAS_BASE, ...HERRAMIENTAS_CATALOGO] : [...HERRAMIENTAS_BASE]
    return responder(m.id, { tools })
  }
  if (m.method !== 'tools/call') return fallar(m.id, -32601, `Método no soportado: ${m.method}`)
  const nombre = m.params?.name
  const args = m.params?.arguments || {}
  try {
    if (LLAMADAS[nombre]) return responder(m.id, { content: await LLAMADAS[nombre](args) })
    return responder(m.id, { content: texto(`✘ Herramienta desconocida: ${nombre}`), isError: true })
  } catch (e) {
    return responder(m.id, { content: texto(`✘ ${e.message}`), isError: true })
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })
  rl.on('line', (linea) => {
    const t = linea.trim()
    if (!t) return
    let m
    try { m = JSON.parse(t) } catch { return }
    if (m.id === undefined) return
    atender(m).catch((e) => fallar(m.id, -32000, e.message))
  })
}
