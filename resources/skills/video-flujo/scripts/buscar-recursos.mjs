#!/usr/bin/env node
// Busca y baja recursos visuales de internet para un video Flujo, cada uno con su crédito y su licencia en
// recursos/creditos.json. Solo fuentes que se pueden usar en un video: íconos libres (Iconify: Phosphor, Lucide,
// Tabler…), logos de marca (Simple Icons, Wikimedia), fotos con licencia comercial (Openverse, Wikimedia Commons) y
// capturas de páginas reales con Chrome (para rehacer la interfaz de un producto, como en las referencias).
const USO = `
Uso (desde la carpeta de investigación del video):
  node buscar-recursos.mjs icono   <consulta> [--n 6] [--sets ph,lucide,tabler,mdi]   → recursos/iconos/*.svg
  node buscar-recursos.mjs logo    <marca> [--dominio marca.com]                      → recursos/logos/<marca>.svg|png
  node buscar-recursos.mjs foto    <consulta> [--n 6] [--horizontal|--vertical]        → recursos/fotos/*.jpg
  node buscar-recursos.mjs captura <url> [--movil] [--ancho 1440 --alto 900] [--nombre x] → recursos/capturas/*.png
  node buscar-recursos.mjs creditos                                                   → lista lo bajado y su licencia

  --carpeta <dir>   dónde está recursos/ (por defecto, la carpeta actual)
Imprime las rutas relativas (recursos/...) listas para la partitura. Mira cada imagen antes de usarla.
`
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'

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
    const r = await json(`https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=5&gsrsearch=${encodeURIComponent(`${consulta} logo filetype:drawing`)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=800`)
    const paginas = Object.values(r.query?.pages || {}).sort((a, b) => a.index - b.index)
    for (const p of paginas) {
      const info = p.imageinfo?.[0]
      if (!info) continue
      const archivo = `recursos/logos/${slug(consulta)}.png`
      await bajar(info.thumburl || info.url, join(base, archivo))
      anotar({ archivo, tipo: 'logo', fuente: info.descriptionurl, licencia: info.extmetadata?.LicenseShortName?.value || 'ver la página', autor: (info.extmetadata?.Artist?.value || '').replace(/<[^>]+>/g, '').slice(0, 120), consulta })
      console.log(archivo)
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

async function foto() {
  if (!consulta) throw new Error('Falta la consulta.')
  const n = Number(opt.n) || 6
  const aspecto = opt.vertical ? '&aspect_ratio=tall' : opt.horizontal ? '&aspect_ratio=wide' : ''
  let hechos = 0
  try {
    const r = await json(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(consulta)}&page_size=${n * 2}&license_type=commercial,modification&mature=false${aspecto}`)
    for (const f of r.results || []) {
      if (hechos >= n) break
      if ((f.width || 0) < 900) continue
      const archivo = `recursos/fotos/${slug(consulta)}-${hechos + 1}.jpg`
      try { await bajar(f.url, join(base, archivo)) } catch { continue }
      anotar({ archivo, tipo: 'foto', fuente: f.foreign_landing_url, licencia: `${String(f.license).toUpperCase()} ${f.license_version || ''}`.trim(), autor: f.creator || '', titulo: f.title || '', consulta })
      console.log(`${archivo}  (${f.license} · ${f.creator || 'sin autor'})`)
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
      hechos++
    }
  }
  if (!hechos) throw new Error(`Ninguna foto con licencia para «${consulta}». Prueba en inglés o más general.`)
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

const ordenes = { icono, logo, foto, captura, creditos: () => { for (const c of creditos()) console.log(`${c.archivo}  ·  ${c.licencia}  ·  ${c.fuente}`) } }
if (!orden || !ordenes[orden] || opt.help) { console.log(USO); process.exit(orden ? 0 : 2) }
try { await ordenes[orden]() } catch (e) { console.error(`✘ ${e.message}`); process.exit(1) }
