#!/usr/bin/env node
// Busca y baja recursos visuales de internet para un video Flujo, cada uno con su crédito y su licencia en
// recursos/creditos.json. Solo fuentes que se pueden usar en un video: íconos libres (Iconify: Phosphor, Lucide,
// Tabler…), logos de marca (Simple Icons, Wikimedia), fotos con licencia comercial (Openverse, Wikimedia Commons) y
// capturas de páginas reales con Chrome (para rehacer la interfaz de un producto, como en las referencias).
const USO = `
Uso (desde la carpeta de investigación del video):
  node buscar-recursos.mjs icono   <consulta> [--n 6] [--sets ph,lucide,tabler,mdi]   → recursos/iconos/*.svg
  node buscar-recursos.mjs logo    <marca> [--dominio marca.com]                      → recursos/logos/<marca>.svg|png
  node buscar-recursos.mjs foto    <consulta> [--n 6] [--horizontal|--vertical] [--recortar]
                                                                                       → recursos/fotos/*.jpg (+ recursos/recortes/*.png)
  node buscar-recursos.mjs textura <material> [--n 4]                                  → recursos/texturas/*.jpg (papel, hormigón, metal, tela…)
  node buscar-recursos.mjs recorte <recursos/fotos/x.jpg>                              → recursos/recortes/x.png (el sujeto, sin fondo)
  node buscar-recursos.mjs captura <url> [--movil] [--ancho 1440 --alto 900] [--nombre x] → recursos/capturas/*.png
  node buscar-recursos.mjs creditos                                                   → lista lo bajado y su licencia

  Con las APIs de Configuración → APIs de recursos (las que no estén, se saltan solas):
  node buscar-recursos.mjs clip    <consulta> [--n 3] [--vertical] [--segundos 8]      → recursos/videos/*.mp4 (Pexels, Pixabay) + su fotograma .jpg
  node buscar-recursos.mjs lottie  <consulta> [--n 4]                                  → recursos/lottie/*.json (LottieFiles, sin clave) + vista .png
  node buscar-recursos.mjs sfx     <consulta> [--n 3] [--musica]                       → sonido/efectos|musica/*.mp3 (Freesound, CC0 primero)
  node buscar-recursos.mjs sfx     --generar "deep cinematic boom" [--segundos 2]      → sonido/efectos/*.mp3 (ElevenLabs, gasta créditos)
  node buscar-recursos.mjs web     <consulta> [--n 4]                                  → fuentes/web/*.md (Firecrawl: busca y lee las páginas)
  node buscar-recursos.mjs leer    <url>                                               → fuentes/web/<página>.md (Firecrawl)
  node buscar-recursos.mjs fuente  "<familia>" [--pesos 400,700,900] [--fontshare] [--ttf] → recursos/fuentes/*.woff2|ttf (Google Fonts, Fontshare) + el bloque «fuentes» (--ttf: para texto 3D)
  node buscar-recursos.mjs apis                                                       → qué APIs están conectadas
  (foto también usa Pexels, Unsplash y Pixabay antes que Openverse si están conectadas; --fuente openverse para saltarlas)

  --carpeta <dir>   dónde está recursos/ (por defecto, la carpeta actual)
Imprime las rutas relativas (recursos/...) listas para la partitura. Mira cada imagen antes de usarla.
`
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'

// Las claves las guarda TRAMA (Configuración → APIs de recursos); nunca van en el prompt ni en el proyecto.
const RUTA_APIS = process.env.TRAMA_APIS_RECURSOS || join(os.homedir(), 'Library', 'Application Support', 'TRAMA Studio', 'data', 'apis-recursos.json')
const APIS = (() => { try { return JSON.parse(readFileSync(RUTA_APIS, 'utf8')) || {} } catch { return {} } })()
const FFMPEG = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg'

const UA = 'TRAMA-Studio/1.0 (motion graphics; recursos con licencia)'
const args = process.argv.slice(2)
const opt = { _: [] }
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a.startsWith('--')) { const k = a.slice(2); const v = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true; opt[k] = v } else opt._.push(a)
}
const [orden, ...resto] = opt._
const consulta = resto.join(' ').trim()
const base = resolve(opt.carpeta || process.cwd())
const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'recurso'
const creditosPath = join(base, 'recursos', 'creditos.json')
const creditos = () => { try { return JSON.parse(readFileSync(creditosPath, 'utf8')) } catch { return [] } }
function anotar(c) {
  const lista = creditos().filter((x) => x.archivo !== c.archivo)
  lista.push({ ...c, bajado: new Date().toISOString() })
  mkdirSync(join(base, 'recursos'), { recursive: true })
  writeFileSync(creditosPath, JSON.stringify(lista, null, 2))
}
async function bajar(url, destino) {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000), redirect: 'follow' })
  if (!r.ok) throw new Error(`${r.status} en ${url}`)
  const buf = Buffer.from(await r.arrayBuffer())
  if (buf.length < 200) throw new Error(`archivo vacío en ${url}`)
  mkdirSync(join(destino, '..'), { recursive: true })
  writeFileSync(destino, buf)
  return { bytes: buf.length, tipo: r.headers.get('content-type') || '' }
}
async function json(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error(`${r.status} en ${url}`)
  return r.json()
}
const LICENCIA_SET = { ph: 'MIT (Phosphor Icons)', lucide: 'ISC (Lucide)', tabler: 'MIT (Tabler Icons)', mdi: 'Apache 2.0 (Material Design Icons)', 'material-symbols': 'Apache 2.0 (Material Symbols)', ri: 'Apache 2.0 (Remix Icon)', solar: 'CC BY 4.0 (Solar)', fluent: 'MIT (Fluent UI)', heroicons: 'MIT (Heroicons)' }

async function icono() {
  if (!consulta) throw new Error('Falta la consulta: qué ícono buscas (en inglés funciona mejor: «rocket», «chart up»).')
  const sets = String(opt.sets || 'ph,lucide,tabler,solar,mdi')
  const n = Number(opt.n) || 6
  const r = await json(`https://api.iconify.design/search?query=${encodeURIComponent(consulta)}&limit=${Math.max(32, n * 4)}&prefixes=${encodeURIComponent(sets)}`)
  // Primero la variante rellena o en negrita (se leen mejor en video), sin repetir el mismo nombre en dos pesos.
  const vistos = new Set()
  const elegidos = []
  const orden = (x) => (/-(fill|bold|solid)$/.test(x) ? 0 : /-(duotone)$/.test(x) ? 1 : /-(thin|light)$/.test(x) ? 3 : 2)
  for (const id of [...r.icons].sort((a, b) => orden(a) - orden(b))) {
    const raiz = id.replace(/-(fill|bold|solid|duotone|thin|light|regular)$/, '')
    if (vistos.has(raiz)) continue
    vistos.add(raiz)
    elegidos.push(id)
    if (elegidos.length >= n) break
  }
  if (!elegidos.length) throw new Error(`Ningún ícono para «${consulta}». Prueba en inglés o con otra palabra.`)
  for (const id of elegidos) {
    const [set, nombre] = id.split(':')
    const archivo = `recursos/iconos/${set}-${nombre}.svg`
    await bajar(`https://api.iconify.design/${set}/${nombre}.svg?height=256`, join(base, archivo))
    anotar({ archivo, tipo: 'icono', fuente: `https://icon-sets.iconify.design/${set}/${nombre}/`, licencia: LICENCIA_SET[set] || 'ver la licencia del set en Iconify', consulta })
    console.log(archivo)
  }
  console.log('→ Úsalos como «tipo»: "icono" (se tiñen con la paleta) o "imagen".')
}

async function logo() {
  if (!consulta) throw new Error('Falta la marca.')
  const s = slug(consulta).replace(/-/g, '')
  mkdirSync(join(base, 'recursos', 'logos'), { recursive: true })
  // 1. Simple Icons: el logo oficial en SVG de una tinta (marcas registradas: solo para referirse a la marca).
  try {
    const archivo = `recursos/logos/${slug(consulta)}.svg`
    await bajar(`https://cdn.simpleicons.org/${encodeURIComponent(s)}`, join(base, archivo))
    anotar({ archivo, tipo: 'logo', fuente: `https://simpleicons.org/?q=${encodeURIComponent(s)}`, licencia: 'CC0 (Simple Icons); la marca es de su dueño: úsala solo para nombrarla', consulta })
    console.log(archivo)
    console.log('→ SVG de una tinta: «tipo»: "icono" para teñirlo, o "logo" con su color.')
    return
  } catch {}
  // 2. Wikimedia Commons: «<marca> logo» en SVG.
  try {
    const r = await json(`https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=20&gsrsearch=${encodeURIComponent(`${consulta} logo filetype:drawing`)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=800`)
    // No el primero que salga: el que se llama de verdad «<marca> logo». «Microsoft Office logo» o «Logo of
    // OpenAI's Sora» son otra cosa (era el fallo: el logo de Office en lugar del de Microsoft).
    const marca = slug(consulta).split('-')
    const nota = (titulo) => {
      const palabras = slug(titulo.replace(/^File:/, '').replace(/\.[a-z]+$/i, '').replace(/\(.*?\)/g, '')).split('-').filter(Boolean)
      const sobran = palabras.filter((w) => !marca.includes(w) && !['logo', 'logotype', 'wordmark', 'symbol', 'icon', 'svg', 'new', 'official', 'black', 'white', 'color', 'colour', 'horizontal', 'vertical'].includes(w) && !/^\d+$/.test(w))
      return (marca.every((w) => palabras.includes(w)) ? 5 : 0) + (palabras[0] === marca[0] ? 2 : 0) + (palabras.includes('logo') ? 1 : 0) - sobran.length * 2
    }
    const paginas = Object.values(r.query?.pages || {}).sort((a, b) => nota(b.title || '') - nota(a.title || '') || a.index - b.index).filter((p) => nota(p.title || '') >= 4)
    for (const p of paginas) {
      const info = p.imageinfo?.[0]
      if (!info) continue
      const archivo = `recursos/logos/${slug(consulta)}.png`
      await bajar(info.thumburl || info.url, join(base, archivo))
      anotar({ archivo, tipo: 'logo', fuente: info.descriptionurl, licencia: info.extmetadata?.LicenseShortName?.value || 'ver la página', autor: (info.extmetadata?.Artist?.value || '').replace(/<[^>]+>/g, '').slice(0, 120), titulo: p.title, consulta })
      console.log(`${archivo}  (${p.title})`)
      console.log('→ Ábrelo: que sea la marca que nombras y no un producto suyo, y que se vea sobre el fondo (si es negro sobre oscuro, úsalo como «icono» para teñirlo, o ponle una placa clara).')
      return
    }
  } catch {}
  // 3. El ícono del sitio en alta resolución.
  const dominio = opt.dominio || `${s}.com`
  const archivo = `recursos/logos/${slug(consulta)}.png`
  await bajar(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(dominio)}&sz=256`, join(base, archivo))
  anotar({ archivo, tipo: 'logo', fuente: `https://${dominio}`, licencia: 'ícono del sitio; la marca es de su dueño', consulta })
  console.log(archivo)
  console.log('⚠ Solo encontré el ícono del sitio (256 px). Si se ve pobre, busca el logo en la web oficial (página de prensa).')
}

/** Recorta el sujeto de una foto con Vision (recortar.swift): recursos/recortes/<nombre>.png. Devuelve la ruta o null. */
function recortarFoto(archivo, credito = null) {
  const swift = '/usr/bin/swift'
  const script = fileURLToPath(new URL('./recortar.swift', import.meta.url))
  const nombre = archivo.split('/').pop().replace(/\.[a-z0-9]+$/i, '')
  const destino = `recursos/recortes/${nombre}.png`
  mkdirSync(join(base, 'recursos', 'recortes'), { recursive: true })
  const r = spawnSync(existsSync(swift) ? swift : 'swift', [script, join(base, archivo), join(base, destino)], { encoding: 'utf8', timeout: 120000 })
  if (r.status !== 0) { console.log(`  · ${archivo}: ${String(r.stderr || 'no se pudo recortar').trim()} (úsala entera)`); return null }
  const previo = credito ?? creditos().find((c) => c.archivo === archivo)
  anotar({ ...(previo ?? {}), archivo: destino, tipo: 'recorte', de: archivo })
  console.log(`  ✂ ${destino}`)
  return destino
}

function recorte() {
  const archivo = resto[0]
  if (!archivo || !existsSync(join(base, archivo))) throw new Error('Falta la foto a recortar (una ruta de recursos/, p. ej. recursos/fotos/x.jpg).')
  if (!recortarFoto(archivo)) process.exit(2)
  console.log('→ Úsalo como «imagen» con «contorno»: true (borde de tijera) o sin él; mira que el corte esté limpio.')
}

async function textura() {
  if (!consulta) throw new Error('Falta el material: «paper», «concrete», «brushed metal», «fabric», «grunge»…')
  const n = Number(opt.n) || 4
  let hechos = 0
  const q = /texture/i.test(consulta) ? consulta : `${consulta} texture`
  const guardar = async (url, f) => {
    const archivo = `recursos/texturas/${slug(consulta)}-${hechos + 1}.jpg`
    try { await bajar(url, join(base, archivo)) } catch { return }
    anotar({ ...f, archivo, tipo: 'textura', consulta })
    console.log(`${archivo}  (${f.licencia})`)
    hechos++
  }
  try {
    const r = await json(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=${n * 3}&license_type=commercial,modification&mature=false`)
    for (const f of r.results || []) {
      if (hechos >= n) break
      if ((f.width || 0) < 1200) continue
      await guardar(f.url, { fuente: f.foreign_landing_url, licencia: `${String(f.license).toUpperCase()} ${f.license_version || ''}`.trim(), autor: f.creator || '', titulo: f.title || '' })
    }
  } catch (e) { console.error(`⚠ Openverse no respondió (${e.message}); sigo con Wikimedia.`) }
  if (hechos < n) {
    const r = await json(`https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=${n * 3}&gsrsearch=${encodeURIComponent(`${q} filetype:bitmap`)}&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=1600`)
    for (const p of Object.values(r.query?.pages || {}).sort((a, b) => a.index - b.index)) {
      if (hechos >= n) break
      const info = p.imageinfo?.[0]
      if (!info || (info.width || 0) < 1200) continue
      await guardar(info.thumburl || info.url, { fuente: info.descriptionurl, licencia: info.extmetadata?.LicenseShortName?.value || 'ver la página', autor: (info.extmetadata?.Artist?.value || '').replace(/<[^>]+>/g, '').slice(0, 120) })
    }
  }
  if (!hechos) throw new Error(`Ninguna textura con licencia para «${consulta}». Prueba otro material en inglés.`)
  console.log('→ Úsala de fondo: {"tipo": "textura", "src": …, "trato": "byn" | "duotono" | "tinte", "aclarar"/"oscurecer"}. Que no tenga texto ni un objeto que robe la mirada.')
}

async function foto() {
  if (!consulta) throw new Error('Falta la consulta.')
  const n = Number(opt.n) || 6
  const aspecto = opt.vertical ? '&aspect_ratio=tall' : opt.horizontal ? '&aspect_ratio=wide' : ''
  let hechos = 0
  const bajadas = []
  if (opt.fuente !== 'openverse') {
    for (const f of await fotosDeBancos(consulta, n * 2)) {
      if (hechos >= n) break
      const archivo = `recursos/fotos/${slug(consulta)}-${hechos + 1}.jpg`
      try { await bajar(f.url, join(base, archivo)) } catch { continue }
      anotar({ archivo, tipo: 'foto', fuente: f.pagina, licencia: f.licencia, autor: f.autor, consulta })
      if (f.avisar) fetch(f.avisar, { headers: { Authorization: `Client-ID ${APIS.unsplash}` } }).catch(() => {})
      console.log(`${archivo}  (${f.banco} · ${f.autor || 'sin autor'})`)
      bajadas.push(archivo)
      hechos++
    }
  }
  if (hechos < n) try {
    const r = await json(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(consulta)}&page_size=${n * 2}&license_type=commercial,modification&mature=false${aspecto}`)
    for (const f of r.results || []) {
      if (hechos >= n) break
      if ((f.width || 0) < 900) continue
      const archivo = `recursos/fotos/${slug(consulta)}-${hechos + 1}.jpg`
      try { await bajar(f.url, join(base, archivo)) } catch { continue }
      anotar({ archivo, tipo: 'foto', fuente: f.foreign_landing_url, licencia: `${String(f.license).toUpperCase()} ${f.license_version || ''}`.trim(), autor: f.creator || '', titulo: f.title || '', consulta })
      console.log(`${archivo}  (${f.license} · ${f.creator || 'sin autor'})`)
      bajadas.push(archivo)
      hechos++
    }
  } catch (e) { console.error(`⚠ Openverse no respondió (${e.message}); sigo con Wikimedia.`) }
  if (hechos < n) {
    const r = await json(`https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=${n * 2}&gsrsearch=${encodeURIComponent(`${consulta} filetype:bitmap`)}&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=1600`)
    for (const p of Object.values(r.query?.pages || {}).sort((a, b) => a.index - b.index)) {
      if (hechos >= n) break
      const info = p.imageinfo?.[0]
      if (!info || (info.width || 0) < 900) continue
      const archivo = `recursos/fotos/${slug(consulta)}-${hechos + 1}.jpg`
      try { await bajar(info.thumburl || info.url, join(base, archivo)) } catch { continue }
      anotar({ archivo, tipo: 'foto', fuente: info.descriptionurl, licencia: info.extmetadata?.LicenseShortName?.value || 'ver la página', autor: (info.extmetadata?.Artist?.value || '').replace(/<[^>]+>/g, '').slice(0, 120), consulta })
      console.log(`${archivo}  (${info.extmetadata?.LicenseShortName?.value || '?'})`)
      bajadas.push(archivo)
      hechos++
    }
  }
  if (!hechos) throw new Error(`Ninguna foto con licencia para «${consulta}». Prueba en inglés o más general.`)
  if (opt.recortar) for (const a of bajadas) recortarFoto(a)
  console.log('→ Mira cada foto: que se entienda en medio segundo, sin texto ni marcas de agua.')
}

function captura() {
  const url = resto[0]
  if (!/^https?:\/\//.test(url || '')) throw new Error('Falta la URL (con https://).')
  const chrome = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Volumes/Externo/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync)
  if (!chrome) throw new Error('Hace falta Google Chrome para capturar páginas.')
  const movil = Boolean(opt.movil)
  const ancho = Number(opt.ancho) || (movil ? 430 : 1440)
  const alto = Number(opt.alto) || (movil ? 932 : 900)
  const nombre = opt.nombre ? slug(opt.nombre) : slug(new URL(url).hostname + new URL(url).pathname)
  const archivo = `recursos/capturas/${nombre}${movil ? '-movil' : ''}.png`
  mkdirSync(join(base, 'recursos', 'capturas'), { recursive: true })
  const r = spawnSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--window-size=${ancho},${alto}`, `--force-device-scale-factor=2`, '--virtual-time-budget=6000',
    ...(movil ? ['--user-agent=Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'] : []),
    `--screenshot=${join(base, archivo)}`, url], { encoding: 'utf8', timeout: 60000 })
  if (!existsSync(join(base, archivo))) throw new Error(`Chrome no hizo la captura: ${(r.stderr || '').slice(-300)}`)
  anotar({ archivo, tipo: 'captura', fuente: url, licencia: 'captura de la página para comentarla (uso informativo)', consulta: url })
  console.log(archivo)
  console.log('→ Para rehacer la interfaz: ponla en una «tarjeta»/«ui» con marco "telefono" o "ventana", o recorta lo que importa.')
}

/** Fotos de Pexels, Unsplash y Pixabay (las que estén conectadas), intercaladas para tener variedad. */
async function fotosDeBancos(q, n) {
  const orientacion = opt.vertical ? 'portrait' : opt.horizontal ? 'landscape' : ''
  const listas = []
  if (APIS.pexels) listas.push(json2(`https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&per_page=${n}${orientacion ? `&orientation=${orientacion}` : ''}`, { Authorization: APIS.pexels })
    .then((r) => (r.photos || []).map((f) => ({ banco: 'Pexels', url: f.src?.large2x || f.src?.original, pagina: f.url, autor: f.photographer, licencia: 'Licencia Pexels (uso comercial libre; crédito opcional)' }))).catch((e) => aviso('Pexels', e)))
  if (APIS.unsplash) listas.push(json2(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&per_page=${n}&content_filter=high${orientacion ? `&orientation=${orientacion === 'portrait' ? 'portrait' : 'landscape'}` : ''}`, { Authorization: `Client-ID ${APIS.unsplash}` })
    .then((r) => (r.results || []).map((f) => ({ banco: 'Unsplash', url: `${f.urls?.raw}&w=2000&q=85&fm=jpg`, pagina: f.links?.html, autor: f.user?.name, licencia: `Licencia Unsplash — Foto de ${f.user?.name} en Unsplash`, avisar: f.links?.download_location }))).catch((e) => aviso('Unsplash', e)))
  if (APIS.pixabay) listas.push(json2(`https://pixabay.com/api/?key=${encodeURIComponent(APIS.pixabay)}&q=${encodeURIComponent(q)}&image_type=photo&per_page=${Math.max(3, n)}&safesearch=true${orientacion ? `&orientation=${orientacion === 'portrait' ? 'vertical' : 'horizontal'}` : ''}`)
    .then((r) => (r.hits || []).map((f) => ({ banco: 'Pixabay', url: f.largeImageURL, pagina: f.pageURL, autor: f.user, licencia: 'Licencia de contenido Pixabay (uso comercial libre)' }))).catch((e) => aviso('Pixabay', e)))
  const res = await Promise.all(listas)
  const mezcla = []
  for (let i = 0; mezcla.length < n && res.some((l) => l?.[i]); i++) for (const l of res) if (l?.[i] && mezcla.length < n) mezcla.push(l[i])
  return mezcla.filter((f) => f.url)
}
function aviso(api, e) { console.error(`⚠ ${api} no respondió (${e.message}).`); return [] }
async function json2(url, headers = {}, init = {}) {
  const r = await fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...headers, ...(init.headers || {}) }, signal: AbortSignal.timeout(init.timeout || 30000) })
  if (!r.ok) throw new Error(`${r.status} ${(await r.text().catch(() => '')).slice(0, 120)}`)
  return r.json()
}
function ff(args) { return spawnSync(FFMPEG, ['-v', 'error', '-y', ...args], { encoding: 'utf8', timeout: 180000 }) }

async function clip() {
  if (!consulta) throw new Error('Falta la consulta (en inglés y concreta: «city traffic night», «coffee pouring slow motion»).')
  if (!APIS.pexels && !APIS.pixabay) throw new Error('Para clips conecta Pexels o Pixabay en TRAMA → Configuración → APIs de recursos.')
  const n = Number(opt.n) || 3
  const segundos = Number(opt.segundos) || 8
  const vertical = Boolean(opt.vertical)
  const candidatos = []
  if (APIS.pexels) try {
    const r = await json2(`https://api.pexels.com/videos/search?query=${encodeURIComponent(consulta)}&per_page=${n * 2}&orientation=${vertical ? 'portrait' : 'landscape'}`, { Authorization: APIS.pexels })
    for (const v of r.videos || []) {
      const archivos = (v.video_files || []).filter((f) => f.file_type === 'video/mp4' && f.width && f.height)
      const lado = (f) => Math.min(f.width, f.height)
      const f = archivos.filter((x) => lado(x) >= 1080 && lado(x) <= 2160).sort((a, b) => lado(a) - lado(b))[0] || archivos.sort((a, b) => lado(b) - lado(a))[0]
      if (f) candidatos.push({ banco: 'Pexels', url: f.link, pagina: v.url, autor: v.user?.name, licencia: 'Licencia Pexels (uso comercial libre)', dura: v.duration })
    }
  } catch (e) { aviso('Pexels', e) }
  if (APIS.pixabay) try {
    const r = await json2(`https://pixabay.com/api/videos/?key=${encodeURIComponent(APIS.pixabay)}&q=${encodeURIComponent(consulta)}&per_page=${Math.max(3, n * 2)}&safesearch=true`)
    for (const v of r.hits || []) {
      const f = v.videos?.large?.url ? v.videos.large : v.videos?.medium
      if (f?.url) candidatos.push({ banco: 'Pixabay', url: f.url, pagina: v.pageURL, autor: v.user, licencia: 'Licencia de contenido Pixabay (uso comercial libre)', dura: v.duration })
    }
  } catch (e) { aviso('Pixabay', e) }
  let hechos = 0
  for (const c of candidatos) {
    if (hechos >= n) break
    const nombre = `${slug(consulta)}-${hechos + 1}`
    const crudo = join(base, 'recursos', 'videos', `.${nombre}-crudo.mp4`)
    try { await bajar(c.url, crudo) } catch { continue }
    // Recortado, sin audio (el elemento video va mudo) y a 1080 en el lado corto: pesa poco y se pinta rápido.
    const archivo = `recursos/videos/${nombre}.mp4`
    const escala = vertical ? 'scale=1080:-2' : 'scale=-2:1080'
    const r = ff(['-ss', String(Math.max(0, Math.min(1, (c.dura || 0) - segundos))), '-i', crudo, '-t', String(segundos), '-an', '-vf', `${escala},fps=30`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(base, archivo)])
    spawnSync('rm', ['-f', crudo])
    if (r.status !== 0) continue
    ff(['-ss', String(Math.min(2, segundos / 2)), '-i', join(base, archivo), '-frames:v', '1', '-vf', 'scale=540:-2', join(base, `recursos/videos/${nombre}.jpg`)])
    anotar({ archivo, tipo: 'clip', fuente: c.pagina, licencia: c.licencia, autor: c.autor || '', consulta })
    console.log(`${archivo}  (${c.banco} · ${c.autor || 'sin autor'} · ${segundos}s; fotograma: recursos/videos/${nombre}.jpg)`)
    hechos++
  }
  if (!hechos) throw new Error(`Ningún clip para «${consulta}». Prueba en inglés, más general o sin --vertical.`)
  console.log('→ Mira el fotograma de cada uno. Úsalos como fondo {"tipo": "video", "src": …, "trato", "oscurecer"} o como elemento «video» dentro de una tarjeta.')
}

async function lottie() {
  if (!consulta) throw new Error('Falta la consulta (en inglés: «checkmark», «rocket launch», «loading dots»).')
  const n = Number(opt.n) || 4
  const r = await json2('https://graphql.lottiefiles.com/2022-08', { 'Content-Type': 'application/json' }, { method: 'POST', body: JSON.stringify({ query: 'query($q:String!,$n:Int){searchPublicAnimations(query:$q,first:$n){edges{node{name jsonUrl url gifUrl createdBy{username firstName lastName}}}}}', variables: { q: consulta, n: n * 2 } }) })
  let hechos = 0
  for (const { node: a } of r.data?.searchPublicAnimations?.edges || []) {
    if (hechos >= n || !a?.jsonUrl) continue
    const nombre = `${slug(consulta)}-${hechos + 1}`
    const archivo = `recursos/lottie/${nombre}.json`
    try { await bajar(a.jsonUrl, join(base, archivo)) } catch { continue }
    try { JSON.parse(readFileSync(join(base, archivo), 'utf8')) } catch { continue }
    if (a.gifUrl) { try { const gif = join(base, `recursos/lottie/.${nombre}.gif`); await bajar(a.gifUrl, gif); ff(['-i', gif, '-vf', 'select=eq(n\\,12),scale=360:-2', '-frames:v', '1', join(base, `recursos/lottie/${nombre}.png`)]); spawnSync('rm', ['-f', gif]) } catch {} }
    const autor = [a.createdBy?.firstName, a.createdBy?.lastName].filter(Boolean).join(' ') || a.createdBy?.username || ''
    anotar({ archivo, tipo: 'lottie', fuente: a.url, licencia: 'Lottie Simple License (LottieFiles: uso comercial libre)', autor, titulo: a.name, consulta })
    console.log(`${archivo}  («${a.name}»${autor ? ` · ${autor}` : ''}; vista: recursos/lottie/${nombre}.png)`)
    hechos++
  }
  if (!hechos) throw new Error(`Ninguna animación Lottie para «${consulta}». Prueba en inglés o más general.`)
  console.log('→ Mira la vista .png. Úsalas con el elemento {"tipo": "lottie", "src": …, "ancho"} (arranca en su «entra»); si su color choca con la paleta, prueba «filtro» o busca otra.')
}

async function sfx() {
  if (opt.generar) return sfxGenerado()
  if (!consulta) throw new Error('Falta la consulta (en inglés: «whoosh», «impact boom», «ui click», «paper rustle», «riser»).')
  if (!APIS.freesound) throw new Error('Para efectos conecta Freesound en TRAMA → Configuración → APIs de recursos (o genera uno con --generar si tienes ElevenLabs).')
  const n = Number(opt.n) || 3
  const musica = Boolean(opt.musica)
  const dur = musica ? 'duration:[20 TO 240]' : 'duration:[0.1 TO 8]'
  const buscar = (licencia) => json2(`https://freesound.org/apiv2/search/text/?query=${encodeURIComponent(consulta)}&filter=${encodeURIComponent(`${dur}${licencia}`)}&sort=rating_desc&fields=id,name,username,license,duration,previews,url&page_size=${n * 2}&token=${encodeURIComponent(APIS.freesound)}`)
  let res = (await buscar(' license:"Creative Commons 0"')).results || []
  if (res.length < n) res = res.concat(((await buscar(' license:"Attribution"')).results || []).filter((x) => !res.some((y) => y.id === x.id)))
  let hechos = 0
  const carpeta = musica ? 'sonido/musica' : 'sonido/efectos'
  for (const s of res) {
    if (hechos >= n) break
    const url = s.previews?.['preview-hq-mp3']
    if (!url) continue
    const archivo = `${carpeta}/${slug(consulta)}-${hechos + 1}.mp3`
    try { await bajar(url, join(base, archivo)) } catch { continue }
    const cc0 = /publicdomain\/zero/i.test(s.license || '')
    anotar({ archivo, tipo: musica ? 'musica' : 'efecto', fuente: s.url, licencia: cc0 ? 'CC0 (Freesound)' : `CC BY (Freesound) — «${s.name}» de ${s.username}`, autor: s.username, titulo: s.name, consulta })
    console.log(`${archivo}  («${s.name}» · ${s.duration.toFixed(1)} s · ${cc0 ? 'CC0' : 'CC BY'})`)
    hechos++
  }
  if (!hechos) throw new Error(`Ningún sonido para «${consulta}». Prueba otra palabra en inglés.`)
  console.log('→ Ponlos en el plan de sonido (escribir_plan_sonido del MCP sonido-trama) en su categoría: el motor los alinea al cuadro.')
}

async function sfxGenerado() {
  if (!APIS.elevenlabs) throw new Error('Para generar sonidos conecta ElevenLabs en TRAMA → Configuración → APIs de recursos.')
  const texto = String(opt.generar === true ? consulta : opt.generar)
  if (!texto) throw new Error('Describe el sonido en inglés: --generar "deep cinematic boom with long tail".')
  const segundos = Math.min(22, Math.max(0.5, Number(opt.segundos) || 2))
  const r = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', { method: 'POST', headers: { 'xi-api-key': APIS.elevenlabs, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: texto, duration_seconds: segundos, prompt_influence: 0.5 }), signal: AbortSignal.timeout(90000) })
  if (!r.ok) throw new Error(`ElevenLabs respondió ${r.status}: ${(await r.text().catch(() => '')).slice(0, 200)}`)
  const archivo = `sonido/efectos/${slug(texto)}.mp3`
  mkdirSync(join(base, 'sonido', 'efectos'), { recursive: true })
  writeFileSync(join(base, archivo), Buffer.from(await r.arrayBuffer()))
  anotar({ archivo, tipo: 'efecto', fuente: 'ElevenLabs Sound Effects', licencia: 'Generado con ElevenLabs (uso según tu plan)', titulo: texto })
  console.log(`${archivo}  (generado, ${segundos} s)`)
  console.log('→ Escúchalo midiéndolo (el MCP sonido-trama lo mide al ponerlo en el plan). Gasta créditos: no generes de más.')
}

async function web() {
  if (!APIS.firecrawl) throw new Error('Para investigar con Firecrawl conéctalo en TRAMA → Configuración → APIs de recursos (sin él, usa search_web).')
  if (!consulta) throw new Error('Falta la consulta.')
  const n = Math.min(8, Number(opt.n) || 4)
  const r = await json2('https://api.firecrawl.dev/v1/search', { Authorization: `Bearer ${APIS.firecrawl}`, 'Content-Type': 'application/json' }, { method: 'POST', timeout: 120000, body: JSON.stringify({ query: consulta, limit: n, scrapeOptions: { formats: ['markdown'], onlyMainContent: true } }) })
  let hechos = 0
  for (const p of r.data || []) {
    const archivo = `fuentes/web/${slug(consulta)}-${++hechos}.md`
    mkdirSync(join(base, 'fuentes', 'web'), { recursive: true })
    writeFileSync(join(base, archivo), `# ${p.title || p.url}\n\nFuente: ${p.url}\n\n${String(p.markdown || p.description || '').slice(0, 60000)}\n`)
    console.log(`${archivo}  (${p.url})`)
  }
  if (!hechos) throw new Error(`Firecrawl no encontró nada para «${consulta}».`)
  console.log('→ Léelas y lleva cada cifra con su fuente a fuentes/investigacion.md.')
}

async function leer() {
  if (!APIS.firecrawl) throw new Error('Para leer páginas con Firecrawl conéctalo en Configuración → APIs de recursos.')
  const url = resto[0]
  if (!/^https?:\/\//.test(url || '')) throw new Error('Falta la URL (con https://).')
  const r = await json2('https://api.firecrawl.dev/v1/scrape', { Authorization: `Bearer ${APIS.firecrawl}`, 'Content-Type': 'application/json' }, { method: 'POST', timeout: 120000, body: JSON.stringify({ url, formats: ['markdown'], onlyMainContent: true }) })
  const archivo = `fuentes/web/${slug(new URL(url).hostname + new URL(url).pathname)}.md`
  mkdirSync(join(base, 'fuentes', 'web'), { recursive: true })
  writeFileSync(join(base, archivo), `# ${r.data?.metadata?.title || url}\n\nFuente: ${url}\n\n${r.data?.markdown || ''}\n`)
  console.log(archivo)
}

/** Una tipografía de display de verdad: Google Fonts (OFL) o Fontshare (ITF Free Font License), en woff2. */
async function fuente() {
  if (!consulta) throw new Error('Falta la familia: «Clash Display», «Instrument Serif», «Space Grotesk», «Satoshi», «Anton»…')
  const pesos = String(opt.pesos || '400,700,900').split(',').map((x) => x.trim()).filter(Boolean)
  const UA_NAV = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
  // Con --ttf (para texto 3D en three.js) se pide como un navegador viejo: Google sirve .ttf en vez de .woff2.
  const css = async (url) => { const r = await fetch(url, { headers: { 'User-Agent': opt.ttf ? 'Mozilla/5.0' : UA_NAV }, signal: AbortSignal.timeout(20000) }); return r.ok ? r.text() : '' }
  // Cada @font-face: su peso, su estilo y su URL woff2 (de Google, solo el subconjunto latino: lleva las tildes y la ñ).
  const caras = (texto, soloLatin) => {
    const out = []
    const bloques = texto.split('@font-face').slice(1)
    const titulos = [...texto.matchAll(/\/\*\s*([a-z-]+)\s*\*\/\s*@font-face/g)].map((m) => m[1])
    bloques.forEach((b, i) => {
      if (soloLatin && titulos.length && titulos[i] !== 'latin') return
      const crudo = b.match(/url\((['"]?)((?:https:)?\/\/[^)'"]+\.woff2)\1\)/)?.[2]
      const url = crudo && (crudo.startsWith('//') ? `https:${crudo}` : crudo)
      const ttf = b.match(/url\((['"]?)((?:https:)?\/\/[^)'"]+\.ttf)\1\)/)?.[2]
      const peso = b.match(/font-weight:\s*(\d+)/)?.[1] || '400'
      const estilo = /font-style:\s*italic/.test(b) ? 'italic' : 'normal'
      const elegido = opt.ttf ? (ttf && (ttf.startsWith('//') ? `https:${ttf}` : ttf)) : url
      if (elegido) out.push({ url: elegido, peso, estilo })
    })
    return out
  }
  let lista = [], origen = '', licencia = ''
  if (!opt.fontshare) {
    const fam = consulta.trim().replace(/\s+/g, '+')
    let t = await css(`https://fonts.googleapis.com/css2?family=${fam}:wght@${pesos.join(';')}&display=swap`)
    if (!t) t = await css(`https://fonts.googleapis.com/css2?family=${fam}&display=swap`)
    lista = caras(t, true)
    if (lista.length) { origen = `https://fonts.google.com/specimen/${fam}`; licencia = 'SIL Open Font License (Google Fonts)' }
  }
  if (!lista.length) {
    const id = slug(consulta)
    const t = await css(`https://api.fontshare.com/v2/css?f[]=${id}@${pesos.join(',')}&display=swap`)
    lista = caras(t, false)
    if (lista.length) { origen = `https://www.fontshare.com/fonts/${id}`; licencia = 'ITF Free Font License (Fontshare: uso comercial libre)' }
  }
  if (!lista.length) throw new Error(`No encontré «${consulta}» en Google Fonts ni en Fontshare. Escribe el nombre exacto (fonts.google.com, fontshare.com).`)
  const declarar = []
  for (const c of lista) {
    const archivo = `recursos/fuentes/${slug(consulta)}-${c.peso}${c.estilo === 'italic' ? '-italic' : ''}.${opt.ttf ? 'ttf' : 'woff2'}`
    await bajar(c.url, join(base, archivo))
    anotar({ archivo, tipo: 'fuente', fuente: origen, licencia, titulo: consulta })
    declarar.push({ familia: consulta.trim(), src: archivo, peso: c.peso, estilo: c.estilo })
  }
  console.log(`${declarar.length} archivo(s) en recursos/fuentes/ (${licencia}). Decláralos en la partitura:`)
  console.log(`"fuentes": ${JSON.stringify(declarar)}`)
  console.log(`→ Y úsala: "tipografia"/"identidad.tipografiaTitulos": "${consulta.trim()}", o fontFamily: fuenteTitulos en tus lienzos.`)
}

function apis() {
  const nombres = { pexels: 'Pexels (fotos y clips)', pixabay: 'Pixabay (fotos y clips)', unsplash: 'Unsplash (fotos)', freesound: 'Freesound (efectos y música)', firecrawl: 'Firecrawl (investigación web)', elevenlabs: 'ElevenLabs (efectos generados)' }
  for (const [id, n] of Object.entries(nombres)) console.log(`${APIS[id] ? '✔' : '·'} ${n}`)
  console.log('✔ LottieFiles, Iconify, Simple Icons, Openverse, Wikimedia y capturas con Chrome (sin clave)')
}

const ordenes = { icono, logo, foto, textura, recorte, captura, clip, lottie, sfx, web, leer, fuente, apis, creditos: () => { for (const c of creditos()) console.log(`${c.archivo}  ·  ${c.licencia}  ·  ${c.fuente}`) } }
if (!orden || !ordenes[orden] || opt.help) { console.log(USO); process.exit(orden ? 0 : 2) }
try { await ordenes[orden]() } catch (e) { console.error(`✘ ${e.message}`); process.exit(1) }
