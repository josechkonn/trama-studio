/**
 * MCP `sonido-trama` de TRAMA Studio: el sonido del video para la IA que lo dirige (Claude Code, Codex o Antigravity).
 *
 *   - Con cuenta de Epidemic Sound (EPIDEMIC_SOUND_MCP_API_KEY): reexpone las herramientas del MCP oficial de
 *     Epidemic Sound (SearchRecordings, SearchSoundEffects, DownloadRecording…) y añade `traer_de_epidemic`,
 *     que descarga lo elegido DENTRO del proyecto.
 *   - Siempre: `perfil_sonoro` (qué efectos tiene el estilo y cuándo lleva música), `medir_audio`,
 *     `guardar_audio` y `escribir_plan_sonido` (valida y guarda sonido/plan.json, que lee el motor del estilo).
 *
 * La clave nunca sale de este proceso: no aparece en ninguna respuesta. Escribe solo dentro de TRAMA_PROYECTO.
 * JavaScript sin paquetes; habla MCP por stdio, un JSON por renglón.
 */
import { createInterface } from 'node:readline'
import { promises as fs, existsSync } from 'node:fs'
import { join, resolve, relative, extname, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ClienteEpidemic } from './epidemic.mjs'
import { describirPerfil, perfilDe } from './perfiles.mjs'
import { decodificar, medirEfecto, rutaPlan, validarPlan, leerPlan } from './motor.mjs'

const PROYECTO = process.env.TRAMA_PROYECTO ? resolve(process.env.TRAMA_PROYECTO) : null
const ESTILO = process.env.TRAMA_ESTILO || ''
const CLAVE = process.env.EPIDEMIC_SOUND_MCP_API_KEY || ''
delete process.env.EPIDEMIC_SOUND_MCP_API_KEY
const epidemic = CLAVE ? new ClienteEpidemic(CLAVE) : null
const MAX_BYTES = 400 * 1024 * 1024
const EXT = { 'audio/mpeg': '.mp3', 'audio/mp3': '.mp3', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/wave': '.wav', 'audio/aac': '.aac', 'audio/mp4': '.m4a', 'audio/x-m4a': '.m4a', 'audio/ogg': '.ogg', 'audio/flac': '.flac' }

const texto = (t) => [{ type: 'text', text: t }]
const nombreSeguro = (n) => String(n || 'audio').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'audio'
const dentro = (p) => PROYECTO && !relative(PROYECTO, resolve(p)).startsWith('..')

function exigirProyecto() { if (!PROYECTO) throw new Error('Este MCP no tiene carpeta de proyecto.') }

/** Escribe el audio en sonido/<musica|efectos>/ y comprueba que se puede decodificar. */
async function guardarBytes(buf, { tipo, nombre, ext }) {
  exigirProyecto()
  if (buf.length > MAX_BYTES) throw new Error('El archivo es demasiado grande.')
  const carpeta = join(PROYECTO, 'sonido', tipo === 'musica' ? 'musica' : 'efectos')
  await fs.mkdir(carpeta, { recursive: true })
  const destino = join(carpeta, `${nombreSeguro(nombre)}${ext || '.mp3'}`)
  await fs.writeFile(destino, buf)
  let medida
  try {
    const pcm = await decodificar(destino, { dur: tipo === 'musica' ? 30 : 10 })
    if (pcm.length < 800) throw new Error('vacío')
    medida = medirEfecto(pcm)
  } catch {
    await fs.rm(destino, { force: true })
    throw new Error('Lo descargado no es un audio que se pueda leer.')
  }
  return { destino, medida }
}

async function bajar(url, opciones) {
  if (!/^https:\/\//i.test(url)) throw new Error('Solo se descargan direcciones https.')
  const r = await fetch(url, { signal: AbortSignal.timeout(180000) })
  if (!r.ok) throw new Error(`La descarga respondió ${r.status}.`)
  const tipo = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
  if (tipo && !tipo.startsWith('audio/') && tipo !== 'application/octet-stream' && tipo !== 'binary/octet-stream') throw new Error(`La dirección no devuelve audio (${tipo}).`)
  const largo = Number(r.headers.get('content-length') || 0)
  if (largo > MAX_BYTES) throw new Error('El archivo es demasiado grande.')
  const buf = Buffer.from(await r.arrayBuffer())
  const deUrl = extname(new URL(url).pathname).toLowerCase()
  const ext = EXT[tipo] || (/^\.(mp3|wav|m4a|aac|ogg|flac)$/.test(deUrl) ? deUrl : '.mp3')
  return guardarBytes(buf, { ...opciones, ext })
}

/** Del resultado de una herramienta de descarga de Epidemic Sound: el audio (incrustado o por URL). */
export function extraerAudio(resultado) {
  const urls = []
  let incrustado = null
  const mirar = (v) => {
    if (typeof v === 'string') {
      const t = v.trim()
      if (/^https:\/\//i.test(t)) urls.push(t)
      else if (t.startsWith('{') || t.startsWith('[')) { try { mirar(JSON.parse(t)) } catch {} }
      else for (const m of t.matchAll(/https:\/\/[^\s"'<>)\]]+/g)) urls.push(m[0])
    } else if (Array.isArray(v)) v.forEach(mirar)
    else if (v && typeof v === 'object') {
      if ((v.type === 'audio' || v.type === 'resource' || v.blob) && (v.data || v.blob || v.resource?.blob)) {
        const mime = v.mimeType || v.resource?.mimeType || ''
        if (!mime || mime.startsWith('audio/')) incrustado = { data: v.data || v.blob || v.resource.blob, mime }
      }
      for (const x of Object.values(v)) mirar(x)
    }
  }
  mirar(resultado?.structuredContent)
  mirar(resultado?.content)
  const audio = urls.filter((u) => /\.(mp3|wav|m4a|aac|ogg|flac)(\?|$)/i.test(u) || /audio|download|stream|cdn|cloudfront/i.test(u))
  return { incrustado, url: audio[0] || urls[0] || null }
}

let remotas = null
async function herramientasRemotas() {
  if (!epidemic) return []
  if (!remotas) remotas = epidemic.herramientas().catch((e) => { remotas = null; throw e })
  return remotas
}

/** Arma los argumentos de una descarga de Epidemic Sound con el id y el formato, leyendo su esquema. */
export function argumentosDescarga(esquema, { id, tipo, extra = {} }) {
  const props = esquema?.properties || {}
  const req = esquema?.required || Object.keys(props)
  const campoId = req.find((k) => /id$/i.test(k)) || Object.keys(props).find((k) => /id$/i.test(k)) || req[0] || 'id'
  const args = { [campoId]: id }
  const campoFormato = Object.keys(props).find((k) => /format/i.test(k))
  if (campoFormato && Array.isArray(props[campoFormato].enum)) {
    const opciones = props[campoFormato].enum.map(String)
    const quiero = tipo === 'efecto' ? ['wav', 'WAV', 'mp3', 'MP3'] : ['mp3', 'MP3', 'wav', 'WAV']
    const f = quiero.find((q) => opciones.includes(q))
    if (f) args[campoFormato] = f
  }
  return { ...args, ...extra }
}

const LOCALES = [
  {
    name: 'perfil_sonoro',
    description: 'El motor sonoro de este estilo: qué categorías de efectos tiene y a qué momento va cada una, cuándo lleva música, qué buscar y cómo se baja bajo la voz. Léelo antes de buscar sonidos. También dice si Epidemic Sound está conectado y qué hay ya en el plan.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'traer_de_epidemic',
    description: 'Descarga una canción (tipo "musica", id de SearchRecordings) o un efecto (tipo "efecto", id de SearchSoundEffects) de Epidemic Sound DENTRO del proyecto (sonido/musica o sonido/efectos) y devuelve su ruta y medidas (duración, cuándo arranca, dónde está el golpe). Requiere suscripción de pago.',
    inputSchema: { type: 'object', required: ['tipo', 'id', 'nombre'], properties: { tipo: { type: 'string', enum: ['musica', 'efecto'] }, id: { type: 'string', description: 'id de la grabación o del efecto' }, nombre: { type: 'string', description: 'nombre corto para el archivo, p. ej. "whoosh-suave" o "cama-optimista"' }, extra: { type: 'object', description: 'argumentos adicionales para la herramienta de descarga de Epidemic Sound (opcional)' } } }
  },
  {
    name: 'guardar_audio',
    description: 'Guarda en el proyecto un audio desde una URL https (p. ej. la que devolvió DownloadRecording o DownloadSoundEffect). Devuelve ruta y medidas.',
    inputSchema: { type: 'object', required: ['url', 'tipo', 'nombre'], properties: { url: { type: 'string' }, tipo: { type: 'string', enum: ['musica', 'efecto'] }, nombre: { type: 'string' } } }
  },
  {
    name: 'medir_audio',
    description: 'Mide un audio del proyecto: duración, cuándo arranca (s), dónde está su parte más fuerte (s) y si está en silencio. Úsalo para elegir efectos que suenen al instante.',
    inputSchema: { type: 'object', required: ['archivo'], properties: { archivo: { type: 'string', description: 'ruta dentro del proyecto' } } }
  },
  {
    name: 'escribir_plan_sonido',
    description: 'Guarda el plan de sonido (sonido/plan.json) que usa el motor del estilo al montar. Forma: {"musica": {"usar": true|false, "motivo": "por qué", "archivo": "sonido/musica/x.mp3", "titulo": "…", "epidemicId": "…", "inicio": 0}, "efectos": {"<categoría>": {"archivo": "sonido/efectos/y.wav", "titulo": "…", "epidemicId": "…"}}}. Las categorías que no elijas usan el kit del estilo. Devuelve errores si algo no cuadra.',
    inputSchema: { type: 'object', required: ['plan'], properties: { plan: { type: 'object' } } }
  }
]

const LLAMADAS = {
  async perfil_sonoro() {
    const plan = await leerPlan(PROYECTO)
    let biblioteca = []
    for (const sub of ['musica', 'efectos']) { try { biblioteca.push(...(await fs.readdir(join(PROYECTO, 'sonido', sub))).map((f) => `sonido/${sub}/${f}`)) } catch {} }
    return texto(`${describirPerfil(ESTILO)}

EPIDEMIC SOUND: ${epidemic ? 'conectado. Busca con SearchRecordings / SearchSoundEffects (filtros de género, ánimo, BPM…), descarga con traer_de_epidemic.' : 'no conectado (el usuario puede conectarlo en Opciones → Sonido). Usa el kit del estilo y decide igual si hay música.'}
PLAN ACTUAL: ${plan ? JSON.stringify(plan) : 'ninguno'}
YA DESCARGADO: ${biblioteca.length ? biblioteca.join(', ') : 'nada'}`)
  },

  async traer_de_epidemic({ tipo, id, nombre, extra }) {
    if (!epidemic) throw new Error('Epidemic Sound no está conectado. El usuario lo conecta en Opciones → Sonido.')
    if (!['musica', 'efecto'].includes(tipo)) throw new Error('tipo debe ser "musica" o "efecto".')
    const lista = await herramientasRemotas()
    const nombreTool = tipo === 'musica' ? 'DownloadRecording' : 'DownloadSoundEffect'
    const tool = lista.find((t) => t.name === nombreTool)
    if (!tool) throw new Error(`Epidemic Sound no ofrece ${nombreTool} a esta cuenta.`)
    const r = await epidemic.llamar(nombreTool, argumentosDescarga(tool.inputSchema, { id: String(id), tipo, extra }))
    if (r?.isError) throw new Error(`Epidemic Sound: ${(r.content || []).map((c) => c.text).filter(Boolean).join(' ').slice(0, 400) || 'no se pudo descargar'}`)
    const { incrustado, url } = extraerAudio(r)
    let hecho
    if (incrustado) hecho = await guardarBytes(Buffer.from(incrustado.data, 'base64'), { tipo, nombre, ext: EXT[incrustado.mime] || '.mp3' })
    else if (url) hecho = await bajar(url, { tipo, nombre })
    else throw new Error(`La descarga no trajo audio ni enlace. Respuesta: ${JSON.stringify(r).slice(0, 400)}`)
    return texto(informarArchivo(hecho, tipo))
  },

  async guardar_audio({ url, tipo, nombre }) {
    return texto(informarArchivo(await bajar(String(url), { tipo, nombre }), tipo))
  },

  async medir_audio({ archivo }) {
    exigirProyecto()
    const p = isAbsolute(archivo) ? archivo : resolve(PROYECTO, archivo)
    if (!dentro(p) || !existsSync(p)) throw new Error('El archivo no existe dentro del proyecto.')
    return texto(informarArchivo({ destino: p, medida: medirEfecto(await decodificar(p, { dur: 60 })) }))
  },

  async escribir_plan_sonido({ plan }) {
    exigirProyecto()
    if (typeof plan === 'string') { try { plan = JSON.parse(plan) } catch { throw new Error('El plan no es JSON válido.') } }
    const { errores, avisos, plan: limpio } = validarPlan(plan, ESTILO, PROYECTO)
    if (errores.length) return [{ type: 'text', text: `✘ Plan NO guardado:\n- ${errores.join('\n- ')}` }]
    // rutas relativas al proyecto: el plan sigue valiendo si la carpeta se mueve
    const rel = (p) => (p ? relative(PROYECTO, p) : p)
    const guardado = { ...limpio, musica: { ...limpio.musica, archivo: rel(limpio.musica.archivo) }, efectos: Object.fromEntries(Object.entries(limpio.efectos).map(([k, v]) => [k, { ...v, archivo: rel(v.archivo) }])) }
    await fs.mkdir(join(PROYECTO, 'sonido'), { recursive: true })
    await fs.writeFile(rutaPlan(PROYECTO), JSON.stringify(guardado, null, 2))
    const perfil = perfilDe(ESTILO)
    const kit = Object.keys(perfil.efectos).filter((c) => !guardado.efectos[c])
    return texto(`✔ Plan de sonido guardado en sonido/plan.json.\nMúsica: ${guardado.musica.usar ? guardado.musica.archivo : 'no'} (${guardado.musica.motivo})\nEfectos elegidos: ${Object.keys(guardado.efectos).join(', ') || 'ninguno'}${kit.length ? `; del kit: ${kit.join(', ')}` : ''}.${avisos.length ? `\nAvisos:\n- ${avisos.join('\n- ')}` : ''}\nAl montar, el motor del estilo pone cada efecto en su cuadro, baja la música bajo la voz y lo comprueba midiendo la mezcla.`)
  }
}

function informarArchivo({ destino, medida }, tipo) {
  const rel = PROYECTO ? relative(PROYECTO, destino) : destino
  return `✔ ${rel}\nDuración ${medida.dur} s · arranca a los ${medida.ataque} s · golpe más fuerte a los ${medida.pico} s · pico ${medida.nivelPico} dBFS${medida.silencioso ? ' · ⚠ EN SILENCIO' : ''}${tipo === 'efecto' && medida.ataque > 0.25 ? '\n⚠ Tarda en sonar; el motor lo adelanta, pero prefiere efectos que arranquen al instante.' : ''}`
}

function responder(id, result) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n') }
function fallar(id, code, message) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n') }
const sinClave = (s) => (CLAVE ? String(s).split(CLAVE).join('[clave]') : String(s))

async function atender(m) {
  if (m.method === 'initialize') return responder(m.id, { protocolVersion: m.params?.protocolVersion || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'sonido-trama', version: '1.0.0' } })
  if (m.method === 'ping') return responder(m.id, {})
  if (m.method === 'tools/list') {
    let externas = []
    try { externas = (await herramientasRemotas()).filter((t) => !LOCALES.some((l) => l.name === t.name)) } catch (e) { process.stderr.write(`[sonido-trama] Epidemic Sound: ${sinClave(e.message)}\n`) }
    return responder(m.id, { tools: [...LOCALES, ...externas.map((t) => ({ name: t.name, description: `[Epidemic Sound] ${t.description || ''}`, inputSchema: t.inputSchema || { type: 'object' } }))] })
  }
  if (m.method !== 'tools/call') return fallar(m.id, -32601, `Método no soportado: ${m.method}`)
  const nombre = m.params?.name
  const args = m.params?.arguments || {}
  try {
    if (LLAMADAS[nombre]) return responder(m.id, { content: await LLAMADAS[nombre](args) })
    if (!epidemic) return fallar(m.id, -32602, `No existe la herramienta ${nombre}`)
    const r = await epidemic.llamar(nombre, args)
    return responder(m.id, JSON.parse(sinClave(JSON.stringify(r || { content: [] }))))
  } catch (e) {
    responder(m.id, { content: texto(`Error: ${sinClave(e.message).split('\n')[0]}`), isError: true })
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const lector = createInterface({ input: process.stdin })
  lector.on('line', (linea) => {
    let m
    try { m = JSON.parse(linea) } catch { return }
    if (m.id === undefined) return
    atender(m)
  })
  lector.on('close', () => process.exit(0))
}
