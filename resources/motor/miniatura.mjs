// La miniatura llamativa (portada de YouTube, y primer fotograma de TikTok, Reels y Shorts): un cuadro del propio
// vídeo y un título enorme, como las miniaturas que se pinchan en YouTube.
//
//   - Fondo: el cuadro, saturado y con contraste. Si es apaisado y la portada no, o la portada es horizontal, el cuadro
//     va de tarjeta inclinada con borde blanco y resplandor del acento, sobre el mismo cuadro desenfocado.
//   - Título: de 2 a 5 palabras EN MAYÚSCULAS, letra negrísima, contorno negro y sombra dura; una palabra destacada en
//     un bloque del acento, inclinado. Se ajusta solo al tamaño más grande que cabe.
//   - Etiqueta opcional (TUTORIAL, NUEVO…) en una pastilla roja y una flecha hacia el cuadro en horizontal.
//   - Dentro de lo que se ve: en vertical, el texto entre 300 y 1350 px de alto y 120–860 de ancho (PORTADA.md); en
//     horizontal, nada en el 5 % de los bordes ni en la esquina de abajo a la derecha (la duración).
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { buscarNavegador, fueraDelAsar } from './plataforma.mjs'
import { chromium } from 'playwright-core'

const AMARILLO = '#FFE600'
const fuente900 = fueraDelAsar(fileURLToPath(new URL('./flujo/fuentes/Inter-900.woff2', import.meta.url)))
const letra = (() => {
  for (const p of [fuente900, fuente900.replace('app.asar.unpacked', 'app.asar')]) {
    try { if (existsSync(p)) return `data:font/woff2;base64,${readFileSync(p).toString('base64')}` } catch {}
  }
  return null
})()

const escapar = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const esColor = (c) => typeof c === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.trim())

/** Negro o blanco, lo que se lea mejor sobre el color. */
function tintaSobre(hex) {
  let h = hex.replace('#', '')
  if (h.length === 3) h = [...h].map((c) => c + c).join('')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.32 ? '#000' : '#fff'
}

/** De 2 a 5 palabras: el título de portada si lo hay; si no, el del vídeo recortado donde termina una idea. */
export function tituloCorto(texto, max = 5) {
  const limpio = String(texto || '').replace(/\s+/g, ' ').replace(/^[«"'“]|[»"'”]$/g, '').trim()
  const antes = limpio.split(/\s*[:|–—]\s*|[.?!]\s/)[0] || limpio
  const palabras = antes.split(' ').filter(Boolean)
  return palabras.slice(0, max).join(' ') || 'Míralo'
}

/** La palabra a destacar si nadie la eligió: una cifra, o la más larga (la que más dice). */
export function elegirDestacado(titulo) {
  const palabras = String(titulo).split(/\s+/).map((p) => p.replace(/^[¿¡"«(]+|[?!,.:;"»)]+$/g, '')).filter(Boolean)
  return palabras.find((p) => /\d/.test(p)) || [...palabras].sort((a, b) => b.length - a.length)[0] || ''
}

/**
 * El HTML de la miniatura (1280×720 o 1080×1920).
 * @param {object} o
 * @param {string} o.titulo      de 2 a 5 palabras
 * @param {string} [o.destacado] la palabra en el bloque del acento (si no, se elige sola; '' para ninguna)
 * @param {string} o.imagen      el cuadro, como data: URL o file: URL
 * @param {boolean} o.vertical
 * @param {string} [o.acento]    el color del bloque destacado y del resplandor (por defecto, amarillo)
 * @param {string} [o.etiqueta]  una palabra en la pastilla roja (TUTORIAL, NUEVO, GRATIS…)
 * @param {string} [o.dominio]   con él, la tarjeta lleva barra de navegador con la dirección
 */
export function htmlMiniatura({ titulo, destacado, imagen, vertical, acento, etiqueta, dominio }) {
  const W = vertical ? 1080 : 1280, H = vertical ? 1920 : 720
  const color = esColor(acento) ? acento.trim() : AMARILLO
  const tinta = tintaSobre(color)
  const texto = tituloCorto(titulo, 6)
  const marca = destacado === '' ? '' : String(destacado || elegirDestacado(texto)).trim()
  let html = escapar(texto)
  if (marca) {
    const re = new RegExp(`([¿¡]*${escapar(marca).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[?!…]*)`, 'i')
    if (re.test(html)) html = html.replace(re, '<b class="d">$1</b>')
  }
  const barra = dominio
    ? `<div class="barra"><i style="background:#FF5F57"></i><i style="background:#FEBC2E"></i><i style="background:#28C840"></i><span>${escapar(dominio)}</span></div>`
    : ''
  const pastilla = etiqueta ? `<div class="etiqueta">${escapar(String(etiqueta).toUpperCase())}</div>` : ''
  // Flecha curva hacia la tarjeta (solo horizontal): el gesto más pinchado de YouTube.
  const flecha = vertical ? '' : `<svg class="flecha" viewBox="0 0 200 120"><path d="M14 96 C 70 112, 130 92, 168 40" fill="none" stroke="#000" stroke-width="26" stroke-linecap="round"/><path d="M14 96 C 70 112, 130 92, 168 40" fill="none" stroke="${color}" stroke-width="15" stroke-linecap="round"/><path d="M140 30 L 184 18 L 178 64 Z" fill="${color}" stroke="#000" stroke-width="7" stroke-linejoin="round"/></svg>`

  return `<!doctype html><html><head><meta charset="utf-8"><style>
${letra ? `@font-face { font-family: Gorda; font-weight: 900; src: url("${letra}") format("woff2"); }` : ''}
* { box-sizing: border-box; }
html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; background: #000; }
.fondo { position: absolute; inset: -40px; background: url("${imagen}") center / cover; }
body.tarjeta .fondo { filter: blur(22px) saturate(1.7) brightness(.5); }
body.lleno .fondo { inset: 0; transform: scale(1.06); filter: saturate(1.35) contrast(1.12) brightness(1.04); }
.tinte { position: absolute; inset: 0; }
body.tarjeta .tinte { background: radial-gradient(${vertical ? '900px 700px at 50% 66%' : '700px 520px at 74% 46%'}, ${color}66, transparent 62%),
  radial-gradient(ellipse at 50% 50%, transparent 45%, rgba(0,0,0,.55)); }
body.lleno .tinte { background: ${vertical
    ? 'linear-gradient(180deg, rgba(0,0,0,.25) 10%, rgba(0,0,0,.72) 26%, rgba(0,0,0,.55) 44%, rgba(0,0,0,0) 62%), radial-gradient(ellipse at 50% 55%, transparent 50%, rgba(0,0,0,.6))'
    : 'linear-gradient(90deg, rgba(0,0,0,.6) 0%, rgba(0,0,0,.38) 36%, rgba(0,0,0,0) 58%), radial-gradient(ellipse at 60% 50%, transparent 60%, rgba(0,0,0,.4))'}; }
.carta { position: absolute; display: none; border-radius: 22px; overflow: hidden; background: #fff; border: 7px solid #fff;
  box-shadow: 0 0 0 4px ${color}, 0 0 70px ${color}aa, 0 36px 80px rgba(0,0,0,.7); }
body.tarjeta .carta { display: block; }
.carta img { display: block; width: 100%; filter: saturate(1.25) contrast(1.08); }
.barra { height: 40px; background: #EDEFF3; display: flex; align-items: center; gap: 8px; padding: 0 14px; }
.barra i { width: 13px; height: 13px; border-radius: 50%; }
.barra span { margin-left: 12px; flex: 1; height: 26px; border-radius: 13px; background: #fff; color: #5B6170; font: 600 15px -apple-system, Arial, sans-serif; display: flex; align-items: center; padding: 0 14px; }
.texto { position: absolute; display: flex; flex-direction: column; justify-content: center; align-items: ${vertical ? 'center' : 'flex-start'}; }
.etiqueta { align-self: ${vertical ? 'center' : 'flex-start'}; background: #FF1F1F; color: #fff; font: 900 ${vertical ? 46 : 30}px Gorda, 'Arial Black', Impact, sans-serif;
  padding: .18em .55em .14em; border-radius: .3em; letter-spacing: .04em; transform: rotate(-3deg); margin-bottom: .45em;
  box-shadow: 0 6px 0 rgba(0,0,0,.55); border: 4px solid #fff; }
.t { font-family: Gorda, 'Arial Black', Impact, sans-serif; font-weight: 900; text-transform: uppercase; color: #fff;
  line-height: .98; letter-spacing: -.025em; text-align: ${vertical ? 'center' : 'left'}; text-wrap: balance;
  -webkit-text-stroke: .11em #000; paint-order: stroke fill; text-shadow: .05em .07em 0 #000, 0 .1em .35em rgba(0,0,0,.6); }
.t .d { display: inline-block; background: ${color}; color: ${tinta}; -webkit-text-stroke: 0; text-shadow: none;
  padding: .06em .16em .02em; margin: .04em 0; border-radius: .08em; transform: rotate(-2.5deg);
  box-shadow: .06em .08em 0 #000, 0 0 0 .05em #000; }
.flecha { position: absolute; width: 170px; display: none; filter: drop-shadow(0 6px 0 rgba(0,0,0,.4)); }
body.tarjeta .flecha { display: block; }
</style></head><body>
<div class="fondo"></div><div class="tinte"></div>
<div class="carta">${barra}<img id="img" src="${imagen}"></div>
${flecha}
<div class="texto">${pastilla}<div class="t" id="t">${html}</div></div>
</body></html>`
}

/** Coloca las piezas según la forma del cuadro y busca la letra más grande que cabe. Corre dentro de la página. */
function maquetar({ vertical, forzarTarjeta, lleno }) {
  const W = innerWidth, H = innerHeight
  const img = document.getElementById('img'), t = document.getElementById('t')
  const caja = t.parentElement, carta = document.querySelector('.carta'), flecha = document.querySelector('.flecha')
  const apaisada = img.naturalWidth >= img.naturalHeight
  const tarjeta = !lleno && (forzarTarjeta || !vertical || apaisada)
  document.body.className = tarjeta ? 'tarjeta' : 'lleno'
  const pon = (el, r) => Object.assign(el.style, Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'number' ? v + 'px' : v])))
  let zona
  if (vertical) {
    // El texto en la mitad de arriba de la zona segura; el cuadro (o el protagonista del fondo) debajo.
    zona = tarjeta ? { left: 120, top: 300, width: 740, height: 520 } : { left: 120, top: 300, width: 740, height: 600 }
    if (tarjeta) {
      const ancho = apaisada ? 740 : 470
      pon(carta, { left: 120 + (740 - ancho) / 2, top: 870, width: ancho, transform: 'rotate(-2.5deg)' })
      // Que no baje de 1350: si es alta, se encoge.
      const alto = carta.offsetHeight
      if (870 + alto > 1360) { const k = (1360 - 870) / alto; pon(carta, { width: ancho * k, left: 120 + (740 - ancho * k) / 2 }) }
    }
  } else {
    const anchoCarta = apaisada ? 600 : 300
    pon(carta, { left: W - 64 - anchoCarta - 10, top: 0, width: anchoCarta, transform: 'rotate(3deg)' })
    const alto = carta.offsetHeight
    // Centrada en alto, pero sin bajar a la esquina de la duración (abajo a la derecha).
    pon(carta, { top: Math.max(56, Math.min((H - alto) / 2 - 20, H * 0.82 - alto)) })
    zona = { left: 64, top: 70, width: W - 64 - anchoCarta - 10 - 64 - 20, height: H - 70 - 170 }
    if (!tarjeta) zona = { left: 64, top: 70, width: 640, height: H - 140 }
  }
  pon(caja, zona)
  for (let px = vertical ? 190 : 150; px >= 40; px -= 3) {
    t.style.fontSize = px + 'px'
    const ancho = Math.max(t.scrollWidth, ...[...t.querySelectorAll('.d')].map((d) => d.getBoundingClientRect().width))
    if (ancho <= zona.width && caja.scrollHeight <= zona.height) break
  }
  if (flecha && tarjeta && !vertical) {
    const r = t.getBoundingClientRect(), c = carta.getBoundingClientRect()
    pon(flecha, { left: Math.min(r.left + r.width * 0.55, c.left - 160), top: Math.min(H - 150, r.bottom + 4) })
  }
  return { tarjeta, px: parseFloat(t.style.fontSize) }
}

/** A hidden browser to paint with: the system's, or the one that renders the videos when the computer has none. */
export async function abrirNavegadorOculto() {
  const executablePath = buscarNavegador()
  try { return await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : { channel: 'chrome' }) }) }
  catch (e) { throw new Error(`No se pudo abrir el navegador para dibujar. Instala Google Chrome o vuelve a intentarlo. (${String(e.message).split('\n')[0]})`) }
}

/**
 * Pinta la miniatura a PNG.
 * @param {object} o  lo de htmlMiniatura, más:
 * @param {string} o.salida  la ruta del PNG
 * @param {boolean} [o.lleno]  la imagen ocupa todo (una pintura hecha para la miniatura, con sitio para el título)
 * @param {boolean} [o.tarjeta]  cuadro siempre de tarjeta (también en vertical con cuadro vertical)
 */
export async function pintarMiniatura({ salida, tarjeta = false, lleno = false, ...o }) {
  const vertical = !!o.vertical
  const [ancho, alto] = vertical ? [1080, 1920] : [1280, 720]
  let navegador
  try {
    navegador = await abrirNavegadorOculto()
    const page = await navegador.newPage({ viewport: { width: ancho, height: alto } })
    await page.setContent(htmlMiniatura(o), { waitUntil: 'load' })
    await page.evaluate(async () => { await document.fonts?.ready; const i = document.getElementById('img'); if (!i.complete) await new Promise((r) => { i.onload = i.onerror = r }) })
    const info = await page.evaluate(maquetar, { vertical, forzarTarjeta: tarjeta, lleno })
    await page.screenshot({ path: salida, type: 'png' })
    return info
  } finally { await navegador?.close().catch(() => {}) }
}
