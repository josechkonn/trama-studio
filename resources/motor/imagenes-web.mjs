// Finds real images on the web for any project: what a character, a product or a place really looks like. Fan wikis and
// Wikipedia answer through their public API; Bing and any page are opened with the Chromium of the computer. Search pages
// often refuse an automatic browser: that is respected (no captcha is solved, nothing is disguised) and the others answer.
import { execFile } from 'node:child_process'
import { lookup } from 'node:dns/promises'
import { existsSync, promises as fs, realpathSync } from 'node:fs'
import { isIP } from 'node:net'
import os from 'node:os'
import { join, relative, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { buscarNavegador, fueraDelAsar, resolverBinario } from './plataforma.mjs'
import { resolverYtDlp } from './sonido/youtube-musica.mjs'

const exec = promisify(execFile)
const AGENTE = 'TRAMA-Studio/1.0 (image reference search)'
const normal = (t) => String(t).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim()
const VACIAS = new Set('de del la el los las un una y en con para original personaje character the of a an and official image imagen game juego render png'.split(' '))
const claves = (t) => normal(t).split(' ').filter((p) => p.length > 1 && !VACIAS.has(p))

const PRIVADA = /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1?$|f[cd]|fe[89ab])/i
/** Only public web addresses: a page must not lead TRAMA to a device of the user's network. */
export async function exigirPublica(url) {
  const u = new URL(String(url)), host = u.hostname.replace(/^\[|\]$/g, '')
  if (!/^https?:$/.test(u.protocol)) throw new Error('La dirección tiene que empezar por https://.')
  const ips = isIP(host) ? [host] : (await lookup(host, { all: true })).map((x) => x.address)
  if (ips.some((ip) => PRIVADA.test(ip) || /^(::|64:ff9b)/i.test(ip))) throw new Error('Esa dirección es de una red privada.')
  return u.href
}

/** Follows the redirects one by one, so each address is checked. */
export async function traer(url, { fetchImpl = fetch, publica = exigirPublica, tope = 25e6 } = {}) {
  for (let salto = 0; salto < 5; salto++) {
    const r = await fetchImpl(await publica(url), { redirect: 'manual', headers: { 'user-agent': AGENTE }, signal: AbortSignal.timeout(20_000) })
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { url = new URL(r.headers.get('location'), url).href; continue }
    if (!r.ok) throw new Error(`La web respondió ${r.status}.`)
    if (Number(r.headers.get('content-length')) > tope) throw new Error('El archivo es demasiado grande.')
    const datos = Buffer.from(await r.arrayBuffer())
    if (datos.length > tope) throw new Error('El archivo es demasiado grande.')
    return datos
  }
  throw new Error('La dirección redirige demasiadas veces.')
}

const pideJson = async (base, params, op) => JSON.parse((await traer(`${base}?${new URLSearchParams({ format: 'json', ...params })}`, op)).toString('utf8'))
const deWiki = (d, fuente) => Object.values(d.query?.pages || {}).flatMap((p) => {
  const i = p.imageinfo?.[0]
  return i && /^image\/(png|jpeg|webp)$/.test(i.mime) && Math.min(i.width, i.height) >= 180 ? [{ titulo: p.title.replace(/^[^:]+:|\.\w+$/g, ''), url: i.url, ancho: i.width, alto: i.height, fuente }] : []
})
const INFO = { action: 'query', prop: 'imageinfo', iiprop: 'url|size|mime' }

/** A fan wiki: the images of the pages about the subject and the files named after it. `wiki`: its subdomain. */
async function enWiki(wiki, consulta, op) {
  if (!/^[a-z0-9-]{2,40}$/i.test(wiki)) return []
  const base = `https://${wiki}.fandom.com/api.php`
  const paginas = (await pideJson(base, { action: 'query', list: 'search', srsearch: consulta, srlimit: 2 }, op)).query?.search || []
  const partes = await Promise.all([
    ...paginas.map((p) => pideJson(base, { ...INFO, generator: 'images', titles: p.title, gimlimit: 40, redirects: 1 }, op)),
    pideJson(base, { ...INFO, generator: 'search', gsrnamespace: 6, gsrsearch: consulta, gsrlimit: 20 }, op)
  ].map((p) => p.then((d) => deWiki(d, `${wiki}.fandom.com`), () => [])))
  return partes.flat()
}

const enCommons = async (consulta, op) => deWiki(await pideJson('https://commons.wikimedia.org/w/api.php', { ...INFO, generator: 'search', gsrnamespace: 6, gsrsearch: consulta, gsrlimit: 12 }, op), 'Wikimedia Commons')

async function conChromium(url, leer) {
  const navegador = buscarNavegador()
  if (!navegador) throw new Error('Hace falta Google Chrome, Edge o Brave.')
  const { chromium } = await import('playwright-core'), b = await chromium.launch({ executablePath: navegador })
  try {
    const p = await b.newPage({ viewport: { width: 1300, height: 1000 } }), vistos = new Map()
    await p.route('**/*', async (r) => {
      const u = r.request().url()
      if (!/^https?:/.test(u)) return r.continue()
      const { host } = new URL(u)
      if (!vistos.has(host)) vistos.set(host, exigirPublica(u).then(() => true, () => false))
      return (await vistos.get(host)) ? r.continue() : r.abort()
    })
    await p.goto(await exigirPublica(url), { waitUntil: 'domcontentloaded', timeout: 25_000 })
    await p.waitForTimeout(1500)
    return await p.evaluate(leer)
  } finally { await b.close().catch(() => {}) }
}

const enBing = async (consulta) => (await conChromium(`https://www.bing.com/images/search?q=${encodeURIComponent(consulta)}`, () => [...document.querySelectorAll('a.iusc')].slice(0, 30).flatMap((a) => { try { const m = JSON.parse(a.getAttribute('m')); return [{ titulo: m.t, url: m.murl }] } catch { return [] } }))).map((x) => ({ ...x, fuente: 'Bing' }))

/** The videos that show it: a place in use, from inside and from more angles than one drawing. */
export const enYoutube = async (consulta, { correr = (args) => exec(resolverYtDlp(), args, { timeout: 20_000 }) } = {}) => (await correr(['--flat-playlist', '--no-warnings', '--print', '%(title)s\t%(id)s', `ytsearch10:${consulta}`])).stdout.split('\n').flatMap((l) => {
  const [titulo, id] = l.split('\t')
  return /^[\w-]{11}$/.test(id || '') ? [{ titulo, url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, fuente: 'YouTube' }] : []
})

/** The images of a page, the largest first. */
export const imagenesDePagina = async (url, { abrir = conChromium } = {}) => (await abrir(url, () => {
  const meta = [...document.querySelectorAll('meta[property="og:image"],meta[name="twitter:image"]')].map((m) => ({ titulo: document.title, url: m.content, area: 1e9 }))
  return [...meta, ...[...document.images].filter((i) => Math.min(i.naturalWidth, i.naturalHeight) >= 180).map((i) => ({ titulo: i.alt || document.title, url: i.currentSrc || i.src, ancho: i.naturalWidth, alto: i.naturalHeight, area: i.naturalWidth * i.naturalHeight }))]
})).filter((x) => /^https?:/.test(x.url)).sort((a, b) => b.area - a.area).map(({ area, ...x }) => ({ ...x, fuente: new URL(url).hostname }))

/** The best first: those that name what was asked. What has nothing to do with it is left out. */
export function ordenar(candidatas, consulta) {
  const busca = claves(consulta), vistas = new Set()
  return candidatas.map((c, i) => {
    const t = normal(`${c.titulo} ${decodeURIComponent(c.url.replace(/%(?![0-9a-f]{2})/gi, '%25'))}`).replaceAll(' ', '')
    return { c, i, nota: busca.filter((p) => t.includes(p)).length / Math.max(1, busca.length) + (/fandom/.test(c.fuente) ? 0.25 : 0) }
  }).filter((x) => x.nota >= (/fandom/.test(x.c.fuente) ? 0.5 : 0.6) && !vistas.has(x.c.url) && vistas.add(x.c.url)).sort((a, b) => b.nota - a.nota || a.i - b.i).map((x) => x.c)
}

/** @returns {{ imagenes, avisos }} */
export async function buscarImagenes({ consulta, wiki = '', maximo = 9 }, { fetchImpl = fetch, publica = exigirPublica, bing = enBing, youtube = enYoutube } = {}) {
  if (!claves(consulta || '').length) throw new Error('Di qué hay que buscar, con el nombre exacto.')
  const op = { fetchImpl, publica }, avisos = []
  const via = [wiki && ['la wiki', enWiki(String(wiki).toLowerCase(), consulta, op)], ['Wikimedia', enCommons(consulta, op)], ['Bing', bing(consulta)], ['YouTube', youtube(consulta)]].filter(Boolean)
  const listas = await Promise.all(via.map(([n, p]) => p.catch((e) => { avisos.push(`${n} no respondió (${e.message.split('\n')[0].slice(0, 90)}).`); return [] })))
  return { imagenes: ordenar(listas.flat(), consulta).slice(0, Math.max(1, Math.min(12, Number(maximo) || 9))), avisos }
}

/** Saves an image of the web as a PNG inside the project. */
export async function guardarImagen({ proyecto, url, nombre }, op = {}) {
  const limpio = normal(nombre).replaceAll(' ', '-').slice(0, 40)
  if (!limpio) throw new Error('La imagen necesita un nombre.')
  const carpeta = join(proyecto, 'recursos', 'referencias'), destino = join(carpeta, `${limpio}.png`)
  await fs.mkdir(carpeta, { recursive: true })
  if (!realpathSync(carpeta).startsWith(realpathSync(proyecto))) throw new Error('La carpeta de referencias sale del proyecto.')
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-img-'))
  try {
    await fs.writeFile(join(tmp, 'cruda'), await traer(url, op))
    // Decoded and written again: only the picture gets into the project. White behind a transparent render.
    await exec(resolverBinario('ffmpeg'), ['-nostdin', '-v', 'error', '-y', '-i', join(tmp, 'cruda'), '-frames:v', '1', '-filter_complex', "[0:v]scale='min(1400,iw)':'min(1400,ih)':force_original_aspect_ratio=decrease,format=rgba,split[a][b];[b]drawbox=c=white:t=fill:replace=1,format=rgba[f];[f][a]overlay,format=rgb24", join(tmp, 'x.png')]).catch(() => { throw new Error('Esa dirección no es una imagen que se pueda leer.') })
    if (existsSync(destino)) await fs.rename(destino, join(carpeta, `${limpio}-${Date.now()}.png`))
    await fs.copyFile(join(tmp, 'x.png'), destino)
  } finally { await fs.rm(tmp, { recursive: true, force: true }) }
  return relative(proyecto, destino)
}

/** Numbered thumbnails in one picture, so the AI looks before choosing. */
async function hoja(imagenes, op) {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-hoja-'))
  try {
    const buenas = (await Promise.all(imagenes.map(async (im, i) => {
      try {
        await fs.writeFile(join(tmp, `${i}`), await traer(im.url, op))
        await exec(resolverBinario('ffmpeg'), ['-nostdin', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=white:s=320x320', '-i', join(tmp, `${i}`), '-filter_complex', '[1]scale=300:300:force_original_aspect_ratio=decrease[a];[0][a]overlay=(W-w)/2:(H-h)/2', '-frames:v', '1', join(tmp, `${i}.png`)])
        return { im, f: join(tmp, `${i}.png`) }
      } catch { return null }
    }))).filter(Boolean)
    if (!buenas.length) return { buenas: [], imagen: null }
    const huecos = Math.max(2, buenas.length), pos = Array.from({ length: huecos }, (_, i) => `${(i % 3) * 320}_${Math.floor(i / 3) * 320}`).join('|')
    const entradas = Array.from({ length: huecos }, (_, i) => ['-i', buenas[Math.min(i, buenas.length - 1)].f]).flat()
    const { stdout } = await exec(resolverBinario('ffmpeg'), ['-nostdin', '-v', 'error', ...entradas, '-filter_complex', `xstack=inputs=${huecos}:layout=${pos}:fill=white`, '-frames:v', '1', '-q:v', '5', '-f', 'mjpeg', '-'], { encoding: 'buffer', maxBuffer: 1 << 25 })
    return { buenas: buenas.map((b) => b.im), imagen: stdout.toString('base64') }
  } finally { await fs.rm(tmp, { recursive: true, force: true }) }
}

const texto = (description) => ({ type: 'string', description })
export const HERRAMIENTAS_IMAGENES = [
  { name: 'buscar_imagenes', description: 'Busca en la web imágenes reales de un personaje, producto, lugar u objeto y te las enseña numeradas, de izquierda a derecha y de arriba abajo. Úsala siempre que haya que representar algo que ya existe, en vez de describirlo de memoria. Busca por separado cada cosa: el personaje, el lugar por fuera, el lugar por dentro, los objetos. Si no aparece, prueba el nombre en inglés, otra «wiki», o busca la página con tu buscador y pásala en «pagina».', inputSchema: { type: 'object', properties: { consulta: texto('nombre exacto y corto, mejor en inglés: "Blue Puffle"'), wiki: texto('subdominio de la wiki de fans en fandom.com, si es un personaje, juego o serie: "clubpenguin"'), pagina: texto('en vez de buscar, abre esta página web con Chromium y saca sus imágenes'), maximo: { type: 'number' } } } },
  { name: 'guardar_imagen', description: 'Guarda en el proyecto (recursos/referencias/<nombre>.png) una imagen de buscar_imagenes y te la enseña en grande.', inputSchema: { type: 'object', required: ['url', 'nombre'], properties: { url: texto('la dirección que dio buscar_imagenes'), nombre: texto('nombre corto: "pinguino-azul"') } } }
]

export function crearManejadorImagenes({ proyecto, op = {} }) {
  const llamadas = {
    async buscar_imagenes({ consulta, wiki, pagina, maximo }) {
      const r = pagina ? { imagenes: (await imagenesDePagina(pagina)).slice(0, 9), avisos: [] } : await buscarImagenes({ consulta, wiki, maximo }, op)
      const { buenas, imagen } = await hoja(r.imagenes, op)
      if (!buenas.length) return [{ type: 'text', text: ['No encontré imágenes que nombren eso.', ...r.avisos, 'Prueba el nombre en inglés, indica la «wiki» de fandom.com o pasa en «pagina» la dirección de una web donde salga.'].join(' ') }]
      return [{ type: 'text', text: [...buenas.map((b, i) => `${i + 1}. ${b.titulo || 'sin título'} · ${b.ancho ? `${b.ancho}×${b.alto} · ` : ''}${b.fuente} · ${b.url}`), ...r.avisos, 'Mira cuál es de verdad el original (un personaje, de cuerpo entero y sin disfraz; un lugar, su versión clásica y entera) y guárdala con guardar_imagen.'].join('\n') }, { type: 'image', data: imagen, mimeType: 'image/jpeg' }]
    },
    async guardar_imagen({ url, nombre }) {
      const archivo = await guardarImagen({ proyecto, url, nombre }, op)
      const { stdout } = await exec(resolverBinario('ffmpeg'), ['-v', 'error', '-i', join(proyecto, archivo), '-vf', 'scale=800:800:force_original_aspect_ratio=decrease', '-q:v', '5', '-f', 'mjpeg', '-'], { encoding: 'buffer', maxBuffer: 1 << 25 })
      return [{ type: 'text', text: `Guardada en ${archivo}.` }, { type: 'image', data: stdout.toString('base64'), mimeType: 'image/jpeg' }]
    }
  }
  return async (nombre, args) => { if (!Object.hasOwn(llamadas, nombre)) throw new Error(`Herramienta desconocida: ${nombre}`); return llamadas[nombre](args || {}) }
}

/** Every project chat can look for images. */
export function conImagenesWeb(body, { proyecto }) {
  if (!/^proj_/.test(String(body.projectId || '')) || !proyecto || (body.mcpExtra || []).some((m) => m.name === 'imagenes-web')) return body
  return {
    ...body,
    text: `${body.text || ''}\n\nIMÁGENES: el MCP \`imagenes-web\` busca imágenes reales en la web y las guarda en el proyecto. Si hay que representar un personaje, producto o lugar que existe, míralo primero ahí: no lo describas de memoria.`,
    mcpExtra: [...(body.mcpExtra || []), { name: 'imagenes-web', command: process.execPath, args: [fueraDelAsar(fileURLToPath(import.meta.url))], env: { ELECTRON_RUN_AS_NODE: '1', TRAMA_PROYECTO: String(proyecto) } }]
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const llamar = crearManejadorImagenes({ proyecto: process.env.TRAMA_PROYECTO }), enviar = (m) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`)
  createInterface({ input: process.stdin }).on('line', async (l) => {
    let m; try { m = JSON.parse(l) } catch { return }
    if (m.id === undefined) return
    if (m.method === 'initialize') return enviar({ id: m.id, result: { protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'imagenes-web', version: '1.0.0' } } })
    if (m.method === 'tools/list') return enviar({ id: m.id, result: { tools: HERRAMIENTAS_IMAGENES } })
    if (m.method !== 'tools/call') return enviar({ id: m.id, error: { code: -32601, message: 'Método no soportado' } })
    try { enviar({ id: m.id, result: { content: await llamar(m.params?.name, m.params?.arguments) } }) } catch (e) { enviar({ id: m.id, result: { isError: true, content: [{ type: 'text', text: e.message }] } }) }
  })
}
