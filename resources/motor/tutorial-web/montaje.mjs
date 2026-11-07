// Montaje del estilo «Tutorial web»: de la voz aprobada y el guion con pasos al MP4 final.
//
//   preparar  1. recorta las pausas largas de la voz (sin huecos de audio vacíos)
//             2. la transcribe palabra por palabra
//             3. mide dónde empieza cada escena y en qué segundo se dice el «ancla» de cada paso
//   renderizar 4. abre Chrome visible y graba cada escena cronometrada: el cursor llega antes y el clic cae en la
//                palabra que lo nombra
//             5. corrige lo que la web tardó (cargas, escritura): acelera lo que sobra y sostiene el cuadro donde
//                falta, para que cada acción quede en su palabra
//             6. une las escenas, pone la voz, los clics y (si hay) la música, masteriza a -16 LUFS
//             7. hace la portada, los capítulos de YouTube, la hoja de revisión y la auditoría técnica
// Sin subtítulos: lo que se dice y lo que hace el cursor van juntos por construcción.
import fs from 'node:fs/promises'
import { existsSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs'
import { join, resolve, isAbsolute, basename } from 'node:path'
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { chromium } from 'playwright-core'
import { Navegador, LIENZOS, ACCIONES, cuadrosAVideo, limpiarCuadros, correr } from './navegador.mjs'
import { leerCredenciales, sanearCredenciales, tieneMarcador } from './credenciales.mjs'
import { tokenize, normalizeWord, matchTokens, alignScenes, masterVideo, ffmpegBin } from '../medicion.mjs'

const exec = promisify(execFile)
const FPS = 30
const ACENTO = '#FF5C64'
const espera = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)))
const ahora = () => Date.now() / 1000
const redondear = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d
const ffprobeBin = () => existsSync('/opt/homebrew/bin/ffprobe') ? '/opt/homebrew/bin/ffprobe' : 'ffprobe'
async function digest(path) { return createHash('sha256').update(await fs.readFile(path)).digest('hex') }
async function duracion(path) {
  const { stdout } = await exec(ffprobeBin(), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', path])
  const d = Number(stdout.trim()); if (!Number.isFinite(d) || d <= 0) throw new Error(`No se pudo medir ${basename(path)}.`)
  return d
}
// ffmpeg 7.1+ lee el filtro de un archivo con «-/filter_complex»; los anteriores, con «-filter_complex_script».
let opcionFiltro = null
async function filtroDesdeArchivo(archivo) {
  if (!opcionFiltro) {
    const { stdout } = await exec(ffmpegBin(), ['-hide_banner', '-h', 'full'], { maxBuffer: 64 * 1024 * 1024 }).catch(() => ({ stdout: '' }))
    opcionFiltro = /-filter_complex_script/.test(stdout) ? 'viejo' : 'nuevo'
  }
  return opcionFiltro === 'viejo' ? ['-filter_complex_script', archivo] : ['-/filter_complex', archivo]
}
async function atomico(path, valor) { const tmp = `${path}.${process.pid}.tmp`; await fs.writeFile(tmp, JSON.stringify(valor, null, 2)); await fs.rename(tmp, path) }
const herramienta = (send, id, name, target, input = {}) => send({ type: 'tool_start', tool: { id, name, target, status: 'running', input } })
const terminada = (send, id, output) => send({ type: 'tool_complete', toolId: id, output })

// ───────────────────────── 1. Recorte de silencios ─────────────────────────

/**
 * Acorta toda pausa de más de `minimo` s a `deja` s y quita el silencio del principio y del final. Los cortes caen
 * dentro del silencio: no se oyen.
 */
export async function recortarSilencios(entrada, salida, { umbral = -38, minimo = 0.42, deja = 0.3, signal } = {}) {
  const total = await duracion(entrada)
  const { stderr } = await exec(ffmpegBin(), ['-hide_banner', '-nostats', '-i', entrada, '-af', `silencedetect=noise=${umbral}dB:d=${minimo}`, '-f', 'null', '-'], { maxBuffer: 32 * 1024 * 1024, signal })
  const silencios = []
  let inicio = null
  for (const linea of stderr.split('\n')) {
    const a = /silence_start: (-?[\d.]+)/.exec(linea); if (a) inicio = Math.max(0, Number(a[1]))
    const b = /silence_end: ([\d.]+)/.exec(linea); if (b && inicio != null) { silencios.push([inicio, Number(b[1])]); inicio = null }
  }
  if (inicio != null) silencios.push([inicio, total])
  const tramos = []
  let desde = 0
  for (const [s, e] of silencios) {
    if (s <= 0.05) { desde = Math.max(0, e - 0.12); continue } // silencio inicial
    if (e >= total - 0.05) { tramos.push([desde, Math.min(total, s + 0.35)]); desde = null; break } // final
    tramos.push([desde, s + deja / 2])
    desde = e - deja / 2
  }
  if (desde != null) tramos.push([desde, total])
  const utiles = tramos.filter(([a, b]) => b - a > 0.02)
  const quedan = utiles.reduce((s, [a, b]) => s + b - a, 0)
  // Filtro en archivo: un video de 15 minutos tiene cientos de pausas.
  const script = utiles.map(([a, b], i) => `[0:a]atrim=start=${a.toFixed(4)}:end=${b.toFixed(4)},asetpts=PTS-STARTPTS[s${i}];`).join('\n') +
    `\n${utiles.map((_, i) => `[s${i}]`).join('')}concat=n=${utiles.length}:v=0:a=1[out]`
  const archivoFiltro = `${salida}.filtro.txt`
  writeFileSync(archivoFiltro, script)
  try {
    await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-i', entrada, ...await filtroDesdeArchivo(archivoFiltro), '-map', '[out]', '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', salida], { maxBuffer: 16 * 1024 * 1024, signal })
  } finally { await fs.rm(archivoFiltro, { force: true }) }
  return { original: redondear(total, 2), final: redondear(await duracion(salida), 2), pausas: silencios.length, ahorrado: redondear(total - quedan, 2) }
}

// ───────────────────────── 2b. Trozos repetidos de la voz ─────────────────────────

/**
 * Tramos de la voz que no están en el guion: a veces la voz generada dice un párrafo dos veces. Se alinea la
 * transcripción con el guion y cada racha de `minimo` palabras o más que no corresponde a ninguna del guion (y cuyas
 * palabras sí son del guion: es una repetición, no un error de transcripción) se marca para cortar. Devuelve
 * [{desde, hasta, palabras, texto}] en segundos de la voz; el corte deja la pausa que había antes de la racha.
 */
export function buscarRepeticiones(escenas, words, total, { minimo = 12 } = {}) {
  const guion = escenas.flatMap((e) => tokenize(e.locucion))
  const habladas = words.map((w) => normalizeWord(w.text))
  const match = matchTokens(guion, habladas)
  const usadas = new Set(Array.from(match).filter((j) => j >= 0))
  const vocabulario = new Set(guion)
  const cortes = []
  for (let i = 0; i < words.length;) {
    if (usadas.has(i)) { i++; continue }
    let f = i
    while (f + 1 < words.length && !usadas.has(f + 1)) f++
    const racha = habladas.slice(i, f + 1).filter(Boolean)
    const conocidas = racha.filter((t) => vocabulario.has(t)).length
    if (racha.length >= minimo && conocidas / racha.length >= 0.6) {
      // Lo repetido es igual a lo que lo rodea: el corte puede correrse palabras a izquierda o derecha sin cambiar lo
      // que se oye. Se corre hasta que los dos bordes caigan en pausas (sin cortar a mitad de frase).
      const pausa = (k) => k <= 0 ? 9 : k >= words.length ? 9 : words[k].start - words[k - 1].end
      let mejor = [i, f], nota = Math.min(pausa(i), pausa(f + 1))
      for (let d = 1; d <= 40 && i - d >= 0 && habladas[i - d] === habladas[f - d + 1]; d++) {
        const v = Math.min(pausa(i - d), pausa(f - d + 1)); if (v > nota + 0.02) { nota = v; mejor = [i - d, f - d] }
      }
      for (let d = 1; d <= 40 && f + d < words.length && habladas[i + d - 1] === habladas[f + d]; d++) {
        const v = Math.min(pausa(i + d), pausa(f + d + 1)); if (v > nota + 0.02) { nota = v; mejor = [i + d, f + d] }
      }
      const [a, b] = mejor
      const antes = a > 0 ? words[a - 1].end : 0
      const despues = b + 1 < words.length ? words[b + 1].start : total
      // Cada borde en el medio de su pausa: se queda una pausa natural y no se oye el corte.
      const desde = Math.max(antes, words[a].start - Math.max(0.02, (words[a].start - antes) / 2))
      const hasta = Math.max(desde, despues - Math.max(0.02, (despues - (words[b]?.end ?? despues)) / 2))
      cortes.push({ desde: redondear(desde), hasta: redondear(hasta), palabras: b - a + 1, texto: words.slice(a, Math.min(b + 1, a + 8)).map((w) => w.text).join(' ') })
    }
    i = f + 1
  }
  return cortes
}

/** Quita de `entrada` los tramos [{desde, hasta}] y escribe `salida` (wav). */
async function cortarAudio(entrada, salida, quitar, total, signal) {
  const tramos = []
  let desde = 0
  for (const q of [...quitar].sort((a, b) => a.desde - b.desde)) { if (q.desde > desde) tramos.push([desde, q.desde]); desde = Math.max(desde, q.hasta) }
  if (desde < total) tramos.push([desde, total])
  const script = tramos.map(([a, b], i) => `[0:a]atrim=start=${a.toFixed(4)}:end=${b.toFixed(4)},asetpts=PTS-STARTPTS[s${i}];`).join('\n') +
    `\n${tramos.map((_, i) => `[s${i}]`).join('')}concat=n=${tramos.length}:v=0:a=1[out]`
  const archivoFiltro = `${salida}.filtro.txt`
  writeFileSync(archivoFiltro, script)
  try {
    await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-i', entrada, ...await filtroDesdeArchivo(archivoFiltro), '-map', '[out]', '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', salida], { maxBuffer: 16 * 1024 * 1024, signal })
  } finally { await fs.rm(archivoFiltro, { force: true }) }
}

/** Las palabras después de quitar los tramos: fuera las de dentro, las de después se adelantan. */
export function quitarPalabras(words, quitar) {
  const orden = [...quitar].sort((a, b) => a.desde - b.desde)
  const corrimiento = (t) => orden.reduce((s, q) => s + (t >= q.hasta ? q.hasta - q.desde : 0), 0)
  return words
    .filter((w) => !orden.some((q) => w.start >= q.desde && w.start < q.hasta))
    .map((w) => ({ ...w, start: redondear(w.start - corrimiento(w.start)), end: redondear(w.end - corrimiento(w.start)) }))
}

// ───────────────────────── 3. Anclas: palabra → segundo ─────────────────────────

const PASO_CON_OBJETIVO = (p) => !['ir', 'tecla', 'esperar', 'alejar'].includes(p.accion) && !(p.accion === 'desplazar' && !p.selector && !p.texto && !p.rol)

/**
 * Para cada escena: inicio y duración medidos en la voz, y para cada paso el segundo (desde el inicio de su escena)
 * en que se dice su ancla. Un ancla que no aparece en la voz se reparte entre sus vecinas y se avisa.
 */
export function anclar(escenas, words, total) {
  const textos = escenas.map((e) => e.locucion)
  const { cuts, coverage, interpolated } = alignScenes(textos, words, total, { minCoverage: 0.6, minScene: 1 })
  const fichas = textos.map(tokenize)
  const guion = fichas.flat()
  const match = matchTokens(guion, words.map((w) => normalizeWord(w.text)))
  const offsets = []; let o = 0
  for (const f of fichas) { offsets.push(o); o += f.length }
  const tiempoFicha = (i, k) => {
    if (match[i] >= 0) return words[match[i]].start
    let l = i - 1; while (l >= 0 && match[l] < 0) l--
    let r = i + 1; while (r < guion.length && match[r] < 0) r++
    const tl = l >= 0 ? words[match[l]].end : cuts[k]
    const tr = r < guion.length ? words[match[r]].start : cuts[k + 1]
    const il = l >= 0 ? l : offsets[k] - 1, ir = r < guion.length ? r : offsets[k] + fichas[k].length
    return tl + (tr - tl) * ((i - il) / Math.max(1, ir - il))
  }
  const avisos = []
  const salida = escenas.map((e, k) => {
    const inicio = cuts[k], dur = cuts[k + 1] - cuts[k]
    let cursor = offsets[k], previo = 0.35
    const fin = offsets[k] + fichas[k].length
    const pasos = (e.pasos || []).map((p, j) => {
      let t = null
      const ancla = tokenize(p.ancla || '')
      if (ancla.length) {
        for (let i = cursor; i < fin && t == null; i++) {
          if (guion[i] !== ancla[0]) continue
          let iguales = 0
          for (let q = 0; q < ancla.length && i + q < fin; q++) if (guion[i + q] === ancla[q]) iguales++
          if (iguales / ancla.length >= 0.6) { t = tiempoFicha(i, k) - inicio; cursor = i + 1 }
        }
        if (t == null) avisos.push(`Escena ${k + 1}, paso ${j + 1}: el ancla «${p.ancla}» no está en su locución; el paso se reparte entre sus vecinos.`)
      }
      if (t == null) t = previo + (p.accion === 'esperar' ? 0.2 : 1.6)
      // Lo que va antes necesita tiempo: el cursor tarda en llegar y la página en responder.
      t = Math.min(Math.max(t, previo + (j === 0 ? 0 : 0.45)), Math.max(previo, dur - 0.25))
      previo = t
      return { ...p, t: redondear(t) }
    })
    return { ...e, inicio: redondear(inicio), duracion: redondear(dur), pasos }
  })
  return { escenas: salida, coverage, interpolated, avisos }
}

// ───────────────────────── 4b. Señalar lo que la voz nombra ─────────────────────────

const VACIAS = new Set('a al como con de del el en es esta este esto la las lo los mas muy no o para pero por que se si sin su sus te tu tus un una uno y ya aqui ahi alli donde cada todo toda todos todas tambien hay puedes vas ves'.split(' '))
const fichasDe = (texto) => String(texto || '').split(/\s+/).map(normalizeWord).filter(Boolean)

/**
 * En un hueco sin acciones del guion, a qué apunta el cursor: cada elemento visible cuyo texto la voz dice en ese
 * hueco («la pestaña Contacto y redes», «el campo Nombre comercial»), en el segundo en que lo dice. `palabras` son las
 * de la escena [{t, w}] (w normalizada), `elementos` los de visiblesConTexto(). Devuelve [{t, x, y, texto}] separados
 * al menos `separacion` s, sin repetir el elemento ni apuntar a donde ya está el cursor.
 */
export function planSenalar(palabras, desde, hasta, elementos, cursor = null, { separacion = 2.4 } = {}) {
  // Se comparan solo las palabras con contenido: «Contacto & Redes» es lo mismo que «contacto y redes».
  const dichas = (palabras || []).filter((p) => p.t >= desde && p.t <= hasta && !VACIAS.has(p.w))
  if (!dichas.length || !elementos?.length) return []
  const candidatos = []
  for (const el of elementos) {
    const fe = fichasDe(el.texto)
    const llenas = fe.filter((f) => !VACIAS.has(f))
    if (!llenas.length || fe.length > 6) continue
    if (llenas.length === 1 && (fe.length > 2 || llenas[0].length < 5)) continue // una palabra suelta: solo si es larga y es todo el texto
    for (let i = 0; i < dichas.length; i++) {
      // La racha más larga de palabras seguidas iguales entre lo dicho desde i y el texto del elemento.
      let mejor = 0
      for (let k = 0; k < llenas.length; k++) {
        let n = 0
        while (i + n < dichas.length && k + n < llenas.length && dichas[i + n].w === llenas[k + n]) n++
        if (n > mejor) mejor = n
      }
      if (mejor >= Math.min(2, llenas.length)) candidatos.push({ t: dichas[i].t, x: el.x, y: el.y, texto: el.texto, peso: mejor / llenas.length + mejor * 0.1 })
    }
  }
  candidatos.sort((a, b) => a.t - b.t || b.peso - a.peso)
  const plan = []
  let ultimo = cursor
  for (const c of candidatos) {
    if (plan.length && c.t - plan.at(-1).t < separacion) continue
    if (ultimo && Math.hypot(c.x - ultimo.x, c.y - ultimo.y) < 30) continue
    if (plan.some((p) => p.texto === c.texto)) continue
    plan.push({ t: redondear(c.t), x: c.x, y: c.y, texto: c.texto })
    ultimo = c
  }
  return plan
}

// ───────────────────────── 5. Retiempo: cada acción en su palabra ─────────────────────────

/**
 * Tramos de la grabación → tramos del video: entre dos acciones medidas, lo grabado (real) se lleva a lo pedido
 * (objetivo). Si sobra, se acelera (hasta ×4; lo más viejo del tramo, que suele ser una carga, se descarta antes);
 * si falta, se sostiene el último cuadro del tramo: el cursor espera quieto sobre lo siguiente.
 */
export function planRetiempo(registro, durObjetivo, durGrabada) {
  const puntos = [[0, 0]]
  for (const r of registro) {
    if (!Number.isFinite(r.real) || !Number.isFinite(r.objetivo)) continue
    const [ur, uo] = puntos.at(-1)
    if (r.real > ur + 0.06 && r.objetivo > uo + 0.06 && r.real < durGrabada - 0.05 && r.objetivo < durObjetivo - 0.05) puntos.push([r.real, r.objetivo])
  }
  puntos.push([Math.max(durGrabada, puntos.at(-1)[0] + 0.1), durObjetivo])
  const tramos = []
  for (let i = 1; i < puntos.length; i++) {
    let [r1, o1] = puntos[i - 1]
    const [r2, o2] = puntos[i]
    const destino = o2 - o1
    let fuente = r2 - r1
    if (destino <= 0.01) continue
    if (fuente > destino * 4) { r1 = r2 - destino * 4; fuente = destino * 4 }
    const factor = Math.min(1, destino / fuente)
    tramos.push({ desde: redondear(r1), hasta: redondear(r2), factor: redondear(factor, 5), sostener: redondear(Math.max(0, destino - fuente * factor)) })
  }
  return tramos
}

// ───────────────────────── Piezas en HTML (miniatura y rótulo de cada toma) ─────────────────────────

async function pintarHtml(html, salida, { ancho, alto, transparente = false, escala = 1 }) {
  let navegador
  try {
    navegador = await chromium.launch({ headless: true, channel: 'chrome' }).catch(() => chromium.launch({ headless: true }))
    const page = await navegador.newPage({ viewport: { width: ancho, height: alto }, deviceScaleFactor: escala })
    await page.setContent(html, { waitUntil: 'load' })
    await page.evaluate(() => document.fonts?.ready)
    await page.screenshot({ path: salida, omitBackground: transparente, type: 'png' })
  } finally { await navegador?.close().catch(() => {}) }
}

const escapar = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

/** Rótulo de la escena (arriba a la izquierda, 3,6 s al empezar cada toma): número y título. */
export function htmlCapitulo(numero, titulo, vertical) {
  const s = vertical ? 1.15 : 1
  const limpio = String(titulo || '').replace(/\s+[-–—|]\s+/g, ': ').trim()
  return `<html><body style="margin:0;background:transparent;font-family:-apple-system,'SF Pro Display','Helvetica Neue',Arial,sans-serif">
  <div style="position:absolute;left:${vertical ? 60 : 64}px;top:${vertical ? 230 : 56}px;display:flex;align-items:center;gap:${18 * s}px;
    background:rgba(11,14,22,.86);border:1px solid rgba(255,255,255,.12);border-radius:${18 * s}px;padding:${14 * s}px ${26 * s}px ${14 * s}px ${14 * s}px;
    box-shadow:0 18px 40px rgba(0,0,0,.35);backdrop-filter:blur(8px)">
    <div style="min-width:${56 * s}px;height:${56 * s}px;border-radius:${14 * s}px;background:${ACENTO};color:#fff;font-weight:800;font-size:${28 * s}px;display:flex;align-items:center;justify-content:center">${numero}</div>
    <div style="color:#fff;font-weight:700;font-size:${34 * s}px;letter-spacing:-.01em;max-width:${vertical ? 820 : 1100}px;line-height:1.15">${escapar(limpio)}</div>
  </div></body></html>`
}

function htmlPortada({ titulo, destacado, dominio, imagen, vertical }) {
  const palabras = String(titulo).trim()
  const marcado = destacado && palabras.toLowerCase().includes(String(destacado).toLowerCase())
    ? escapar(palabras).replace(new RegExp(`(${escapar(destacado).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'i'), `<span style="color:${ACENTO}">$1</span>`)
    : escapar(palabras)
  const ventana = `<div style="border-radius:18px;overflow:hidden;background:#fff;box-shadow:0 40px 90px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.08)">
      <div style="height:42px;background:#EDEFF3;display:flex;align-items:center;gap:9px;padding:0 16px">
        <i style="width:13px;height:13px;border-radius:50%;background:#FF5F57"></i><i style="width:13px;height:13px;border-radius:50%;background:#FEBC2E"></i><i style="width:13px;height:13px;border-radius:50%;background:#28C840"></i>
        <div style="margin-left:14px;flex:1;height:26px;border-radius:13px;background:#fff;color:#5B6170;font:600 15px -apple-system,Arial;display:flex;align-items:center;padding:0 14px">${escapar(dominio)}</div>
      </div>
      <img src="${imagen}" style="display:block;width:100%">
    </div>`
  const cuerpo = vertical
    ? `<div style="position:absolute;left:90px;right:90px;top:300px">
         <div style="display:inline-block;background:${ACENTO};color:#fff;font:800 34px -apple-system,Arial;padding:10px 22px;border-radius:12px;letter-spacing:.06em">TUTORIAL</div>
         <div style="margin-top:28px;color:#fff;font:900 112px/1.02 -apple-system,'SF Pro Display',Arial;letter-spacing:-.03em;text-shadow:0 6px 24px rgba(0,0,0,.5)">${marcado}</div>
       </div>
       <div style="position:absolute;left:90px;right:90px;top:860px;transform:perspective(1600px) rotateX(8deg) rotateZ(-2deg)">${ventana}</div>`
    : `<div style="position:absolute;left:70px;top:0;bottom:0;width:560px;display:flex;flex-direction:column;justify-content:center">
         <div style="align-self:flex-start;background:${ACENTO};color:#fff;font:800 24px -apple-system,Arial;padding:8px 18px;border-radius:10px;letter-spacing:.07em">TUTORIAL</div>
         <div style="margin-top:22px;color:#fff;font:900 86px/1.0 -apple-system,'SF Pro Display',Arial;letter-spacing:-.035em;text-shadow:0 6px 24px rgba(0,0,0,.5)">${marcado}</div>
         <div style="margin-top:22px;color:rgba(255,255,255,.72);font:600 26px -apple-system,Arial">${escapar(dominio)}</div>
       </div>
       <div style="position:absolute;left:615px;top:150px;width:610px;transform:perspective(1800px) rotateY(-12deg) rotateZ(1.5deg)">${ventana}</div>`
  return `<html><body style="margin:0;width:${vertical ? 1080 : 1280}px;height:${vertical ? 1920 : 720}px;overflow:hidden;
    background:radial-gradient(1200px 700px at ${vertical ? '50% 75%' : '78% 40%'},${ACENTO}55,transparent 60%),linear-gradient(135deg,#0B0F1A,#141A2B 60%,#0B0F1A)">
    ${cuerpo}</body></html>`
}

// ───────────────────────── Sonido de los clics ─────────────────────────

async function pistaClics(clic, tiempos, total, salida) {
  if (!clic || !existsSync(clic) || !tiempos.length) {
    await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-f', 'lavfi', '-i', `anullsrc=r=48000:cl=mono`, '-t', total.toFixed(3), '-c:a', 'pcm_s16le', salida])
    return 0
  }
  const { stdout } = await exec(ffmpegBin(), ['-v', 'error', '-i', clic, '-f', 'f32le', '-ac', '1', '-ar', '48000', '-'], { encoding: 'buffer', maxBuffer: 32 * 1024 * 1024 })
  const muestra = new Float32Array(stdout.buffer, stdout.byteOffset, Math.floor(stdout.byteLength / 4))
  const pista = new Float32Array(Math.ceil(total * 48000) + 48000)
  for (const t of tiempos) {
    const i0 = Math.round((t + 0.008) * 48000)
    for (let i = 0; i < muestra.length && i0 + i < pista.length; i++) pista[i0 + i] += muestra[i] * 0.32
  }
  const crudo = `${salida}.f32`
  writeFileSync(crudo, Buffer.from(pista.buffer))
  try { await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-f', 'f32le', '-ar', '48000', '-ac', '1', '-i', crudo, '-t', total.toFixed(3), '-c:a', 'pcm_s16le', salida]) }
  finally { await fs.rm(crudo, { force: true }) }
  return tiempos.length
}

const tc = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}` }

// ───────────────────────── El módulo ─────────────────────────

export function crearTutorialWeb({ dirFor, transcribe, motorDir }) {
  const ocupados = new Set()
  const sfxClic = [resolve(motorDir, '..', 'skills', 'video-tutorial-web', 'sfx', 'clic.wav'), resolve(motorDir, '..', 'skills', 'video-documental', 'sfx', 'ev1kit', 'click_2.wav')].find((p) => existsSync(p))
  const comprobarScript = resolve(motorDir, '..', 'skills', 'video-base', 'scripts', 'comprobar.mjs')
  const portadaScript = join(motorDir, 'portada.mjs')
  const hojaScript = join(motorDir, 'hoja.mjs')

  /** Las escenas del guion con sus pasos: los del pedido o, si faltan, los de guiones/tutorial.json que dejó la IA. */
  async function leerEscenas(body) {
    let escenas = Array.isArray(body.guionEscenas) ? body.guionEscenas : []
    let archivo = null
    for (const base of [body.researchPath, body.workspace].filter(Boolean)) {
      const p = join(base, 'guiones', 'tutorial.json')
      if (existsSync(p)) { try { archivo = JSON.parse(await fs.readFile(p, 'utf8')); break } catch {} }
    }
    const deArchivo = Array.isArray(archivo?.escenas) ? archivo.escenas : Array.isArray(archivo) ? archivo : []
    if (!escenas.length) escenas = deArchivo
    escenas = escenas.map((e, i) => {
      const gemela = deArchivo.find((d) => d.numero === e.numero) || deArchivo[i] || {}
      return { ...gemela, ...e, pasos: Array.isArray(e.pasos) && e.pasos.length ? e.pasos : (gemela.pasos || []), url: e.url || gemela.url }
    })
    // Las credenciales nunca van al guion ni se dicen en voz alta.
    const credenciales = leerCredenciales(body.researchPath)
    if (credenciales?.clave && escenas.some((e) => String(e.locucion || '').includes(credenciales.clave))) {
      throw Object.assign(new Error('La locución dice la contraseña. Quítala del guion y vuelve a generar la voz.'), { status: 400 })
    }
    sanearCredenciales(escenas, credenciales)
    const errores = []
    escenas.forEach((e, i) => {
      if (!String(e.locucion || '').trim()) errores.push(`la escena ${i + 1} no tiene locución`)
      for (const [j, p] of (e.pasos || []).entries()) if (!ACCIONES.includes(p?.accion)) errores.push(`escena ${i + 1}, paso ${j + 1}: acción «${p?.accion}» desconocida`)
    })
    if (!escenas.length) throw Object.assign(new Error('El guion no tiene escenas.'), { status: 400 })
    if (!escenas.some((e) => e.url)) errores.push('ninguna escena dice en qué URL empieza (campo url)')
    if (errores.length) throw Object.assign(new Error(`El guion del tutorial no está completo: ${errores.join('; ')}.`), { status: 400 })
    return { escenas, extra: archivo && !Array.isArray(archivo) ? archivo : {} }
  }

  async function prepare(body = {}, { onEvent = () => {}, signal } = {}) {
    const send = onEvent
    const dir = dirFor(body.projectId, body.workspace || body.customWorkspacePath)
    if (typeof body.audioPath !== 'string' || !isAbsolute(body.audioPath) || !existsSync(body.audioPath)) throw Object.assign(new Error('Se requiere la ruta absoluta de la locución aprobada.'), { status: 400 })
    if (ocupados.has(dir)) throw Object.assign(new Error('El tutorial tiene una operación en curso.'), { status: 409 })
    ocupados.add(dir)
    try {
      await fs.mkdir(join(dir, 'voz'), { recursive: true })
      const { escenas, extra } = await leerEscenas(body)
      let prior = null
      try { prior = JSON.parse(await fs.readFile(join(dir, 'manifest.json'), 'utf8')) } catch {}

      herramienta(send, 't_recorte', 'Recorte de silencios', 'ffmpeg silencedetect → voz/voz-recortada.wav', { umbral: '-38 dB', pausaMaxima: '0,3 s' })
      const huellaVoz = await digest(body.audioPath)
      const recortada = join(dir, 'voz', 'voz-recortada.wav')
      let recorte = prior?.recorte?.huella === huellaVoz && existsSync(recortada) ? prior.recorte : null
      if (!recorte) recorte = { ...await recortarSilencios(body.audioPath, recortada, { signal }), huella: huellaVoz }
      terminada(send, 't_recorte', `${recorte.pausas} pausas acortadas: ${recorte.original}s → ${recorte.final}s (${recorte.ahorrado}s de silencio fuera).`)

      herramienta(send, 't_transcribir', 'Transcripción palabra por palabra', 'Parakeet + alineador sobre la voz recortada')
      let huellaRecorte = await digest(recortada)
      const cache = join(dir, 'voz', 'transcripcion.json')
      let words = null
      try { const c = JSON.parse(await fs.readFile(cache, 'utf8')); if (c.huella === huellaRecorte) words = c.words } catch {}
      if (!words) {
        const terminos = [...new Set(escenas.flatMap((e) => (e.pasos || []).map((p) => p.ancla).filter(Boolean)))].slice(0, 200)
        words = await transcribe(recortada, { terminos, signal })
        await atomico(cache, { huella: huellaRecorte, words })
      }
      terminada(send, 't_transcribir', `${words.length} palabras con tiempo.`)

      // La voz generada a veces repite un párrafo: se corta antes de medir nada.
      const repetidos = buscarRepeticiones(escenas, words, await duracion(recortada))
      if (repetidos.length) {
        herramienta(send, 't_repeticiones', 'Trozos repetidos de la voz', `${repetidos.length} tramo(s) que no están en el guion`)
        const limpia = `${recortada}.limpia.wav`
        await cortarAudio(recortada, limpia, repetidos, await duracion(recortada), signal)
        await fs.rename(limpia, recortada)
        words = quitarPalabras(words, repetidos)
        await atomico(cache, { huella: await digest(recortada), words })
        const fuera = repetidos.reduce((s, r) => s + r.hasta - r.desde, 0)
        recorte = { ...recorte, final: redondear(await duracion(recortada), 2), repetido: redondear((recorte.repetido || 0) + fuera, 2) }
        terminada(send, 't_repeticiones', `Quité ${fuera.toFixed(1)} s que la voz decía dos veces: ${repetidos.map((r) => `«${r.texto}…» (${r.palabras} palabras)`).join(' · ')}.`)
      }

      huellaRecorte = await digest(recortada)
      herramienta(send, 't_anclas', 'Sincronía voz ↔ cursor', 'cada paso en la palabra que lo nombra')
      const total = await duracion(recortada)
      const medido = anclar(escenas, words, total)
      const nPasos = medido.escenas.reduce((s, e) => s + e.pasos.length, 0)
      terminada(send, 't_anclas', `${medido.escenas.length} escenas y ${nPasos} acciones ancladas a la voz (coincidencia ${Math.round(medido.coverage * 100)} %).${medido.avisos.length ? `\n⚠ ${medido.avisos.slice(0, 6).join('\n⚠ ')}` : ''}`)

      const formato = body.format === 'vertical' ? 'vertical' : 'horizontal'
      const { ancho, alto } = LIENZOS[formato]
      const manifest = {
        schema: 1, style: 'tutorial-web', projectId: body.projectId, projectDir: dir,
        revision: (prior?.revision || 0) + 1, title: String(body.title || extra.titulo || 'Tutorial').slice(0, 200),
        format: formato, fps: FPS, width: ancho, height: alto,
        audio: { path: recortada, sourcePath: body.audioPath, duration: total, sha256: huellaRecorte },
        recorte, timing: 'phonetic-alignment', coverage: medido.coverage, avisos: medido.avisos,
        portada: { titulo: extra.portada?.titulo || body.portadaTitulo || null, destacado: extra.portada?.destacado || null },
        researchPath: body.researchPath || null,
        escenas: medido.escenas.map((e, i) => ({
          id: `e${String(i + 1).padStart(2, '0')}`, numero: i + 1, titulo: e.nombre || e.titulo || `Escena ${i + 1}`,
          capitulo: e.capitulo === false ? null : (e.capitulo || null), url: e.url || null, locucion: e.locucion,
          inicio: e.inicio, duracion: e.duracion, pasos: e.pasos,
          // Lo que dice la voz en la escena, palabra por palabra: para señalar en los huecos lo que nombra.
          palabras: words.filter((w) => w.start >= e.inicio && w.start < e.inicio + e.duracion).map((w) => ({ t: redondear(w.start - e.inicio, 2), w: normalizeWord(w.text) })).filter((w) => w.w)
        })),
        character: null,
        production: { status: 'ready', engine: 'tutorial-web', alignmentWarning: medido.avisos.length ? `${medido.avisos.length} anclas sin encontrar` : undefined }
      }
      // Compatibilidad con el monitor de composición: lo mínimo de una escena.
      manifest.scenes = manifest.escenas.map((e) => ({ id: e.id, title: e.titulo, text: e.locucion, duration: e.duracion }))
      if (prior?.render) manifest.render = prior.render
      await atomico(join(dir, 'manifest.json'), manifest)
      return { success: true, manifest, projectDir: dir }
    } finally { ocupados.delete(dir) }
  }

  const muestraLogin = (escena) => escena.pasos.some((p) => tieneMarcador(p.valor))

  /** Va a la URL de la escena y, si la web pide iniciar sesión (y la escena no es la del login), entra sola. */
  async function abrirEscena(nav, escena) {
    await nav.ir(escena.url)
    if (!muestraLogin(escena) && await nav.pideLogin() && await nav.iniciarSesion()) await nav.ir(escena.url)
  }

  /**
   * Deja la página como estaba al empezar la escena: con URL, la abre (con sesión); sin URL, vuelve a la última
   * escena con URL y repite sin grabar los pasos de las escenas que la siguieron.
   */
  async function recuperarEstado(nav, escenas, i) {
    if (await nav.pideLogin()) await nav.iniciarSesion()
    let base = i
    while (base > 0 && !escenas[base].url) base--
    if (!escenas[base].url) return
    await abrirEscena(nav, escenas[base])
    for (let k = base; k < i; k++) for (const p of escenas[k].pasos) await nav.paso(p).catch(() => {})
    await nav.quitarZoom().catch(() => {})
  }

  async function grabarEscena(nav, escena, carpeta, { cancelado }) {
    await nav.quitarZoom().catch(() => {})
    await espera(500)
    const t0 = await nav.iniciarGrabacion(carpeta)
    const hasta = (t) => espera((t0 + t - ahora()) * 1000)
    const registro = []
    const fallos = []
    let sesionPerdida = false
    // Si la escena ya empieza con un login a la vista (p. ej. uno fijo en la cabecera), ese login no indica nada.
    const vigilarSesion = !muestraLogin(escena) && !(await nav.pideLogin())
    // En los huecos del guion (la voz explica sin que haya una acción) el cursor apunta a lo que se nombra y se ve.
    const senalar = async (limite) => {
      if (!escena.palabras?.length || nav.zoom || cancelado()) return
      const desde = ahora() - t0
      if (limite - desde < 3) return
      const elementos = await nav.visiblesConTexto().catch(() => [])
      for (const s of planSenalar(escena.palabras, desde + 0.7, limite - 0.5, elementos, nav.cursor)) {
        if (cancelado() || ahora() - t0 > s.t) continue
        await hasta(s.t - 0.5)
        await nav.apuntar(s.x, s.y, 500).catch(() => {})
        registro.push({ paso: null, auto: true, accion: 'señalar', texto: s.texto, objetivo: s.t, real: redondear(ahora() - t0), fin: redondear(ahora() - t0) })
      }
    }
    for (const [j, p] of escena.pasos.entries()) {
      if (cancelado()) break
      await senalar(p.t - (PASO_CON_OBJETIVO(p) ? 1.05 : 0) - 0.2)
      await hasta(p.t - (PASO_CON_OBJETIVO(p) ? 1.05 : 0))
      try {
        const t = await nav.paso(p, { alLlegar: () => hasta(p.t) })
        registro.push({ paso: j, accion: p.accion, objetivo: p.t, real: redondear(t.accion - t0), fin: redondear(t.fin - t0) })
      } catch (e) {
        fallos.push(`paso ${j + 1} (${p.accion}): ${String(e.message).split('\n')[0].slice(0, 160)}`)
        registro.push({ paso: j, accion: p.accion, objetivo: p.t, error: true })
        // Se perdió la sesión: el resto de la escena fallaría igual; se corta y se vuelve a grabar con sesión.
        if (vigilarSesion && await nav.pideLogin()) { sesionPerdida = true; break }
      }
    }
    // Una escena que no es la del login no puede acabar en un formulario de login: la sesión caducó a mitad.
    if (!sesionPerdida && !cancelado() && vigilarSesion && await nav.pideLogin()) {
      sesionPerdida = true
      fallos.push('la web cerró la sesión durante la escena')
    }
    if (sesionPerdida) { await nav.detenerGrabacion(); return { registro, fallos, sesionPerdida, durGrabada: 0 } }
    await senalar(escena.duracion - 0.3)
    await hasta(escena.duracion + 0.2)
    const grabado = await nav.detenerGrabacion()
    return { registro, fallos, durGrabada: grabado.t1 - grabado.t0 }
  }

  async function retimar(crudo, salida, { tramos, durObjetivo, capituloPng, ancho, alto }) {
    const frames = Math.round(durObjetivo * FPS)
    const partes = tramos.map((t, i) => {
      let f = `[0:v]trim=start=${t.desde}:end=${t.hasta},setpts=${t.factor}*(PTS-STARTPTS)`
      if (t.sostener > 0.01) f += `,tpad=stop_mode=clone:stop_duration=${t.sostener}`
      return `${f}[p${i}]`
    })
    let grafo = `${partes.join(';\n')};\n${tramos.map((_, i) => `[p${i}]`).join('')}concat=n=${tramos.length}:v=1:a=0,fps=${FPS},tpad=stop_mode=clone:stop_duration=1,trim=end_frame=${frames},setsar=1[v0]`
    const entradas = ['-i', crudo]
    if (capituloPng) {
      entradas.push('-loop', '1', '-t', String(Math.min(durObjetivo, 3.6)), '-i', capituloPng)
      grafo += `;\n[1:v]format=rgba,fade=t=in:st=0.15:d=0.35:alpha=1,fade=t=out:st=3.0:d=0.5:alpha=1[cap];[v0][cap]overlay=0:0:eof_action=pass,format=yuv420p[v]`
    } else grafo += `;[v0]format=yuv420p[v]`
    const archivo = `${salida}.filtro.txt`
    writeFileSync(archivo, grafo)
    try {
      await correr(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', ...entradas, ...await filtroDesdeArchivo(archivo), '-map', '[v]', '-s', `${ancho}x${alto}`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', '-r', String(FPS), '-an', salida])
    } finally { await fs.rm(archivo, { force: true }) }
    return frames
  }

  async function render(req, res, { manifest, dir }) {
    if (ocupados.has(dir)) throw Object.assign(new Error('El tutorial ya se está grabando.'), { status: 409 })
    ocupados.add(dir)
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
    res.setHeader('Cache-Control', 'no-cache, no-transform')
    res.flushHeaders?.()
    const send = (d) => { if (!res.destroyed) res.write(`data: ${JSON.stringify(d)}\n\n`) }
    const job = { cancelado: false }
    res.on('close', () => { if (!res.writableEnded) job.cancelado = true })
    const cancelado = () => job.cancelado
    const nav = new Navegador()
    const trabajo = join(dir, `grabacion-r${manifest.revision}`)
    try {
      if (!existsSync(manifest.audio.path) || await digest(manifest.audio.path) !== manifest.audio.sha256) throw new Error('La voz cambió después de preparar el tutorial. Vuelve a producirlo.')
      const ancho = manifest.width, alto = manifest.height
      const vertical = manifest.format === 'vertical'
      await fs.mkdir(trabajo, { recursive: true })

      // 4. Grabación cronometrada en Chrome visible.
      herramienta(send, 't_chrome', 'Chrome (navegador-trama)', `Grabación de ${manifest.escenas.length} escenas con cursor sincronizado`, { formato: manifest.format })
      send({ type: 'progress', stage: 'grabar', progress: 0.02 })
      await nav.abrir({ formato: manifest.format, visible: process.env.TRAMA_NAVEGADOR_OCULTO !== '1' })
      const credenciales = leerCredenciales(manifest.researchPath)
      nav.usarCredenciales(credenciales)
      // Sesión lista antes de grabar: la cookie de sesión del ensayo no sobrevive a cerrar Chrome.
      let sesion = ''
      if (credenciales?.usuario && credenciales?.clave) {
        const login = credenciales.sitio || manifest.escenas.find((e) => e.url && /admin|login|panel|dashboard|cuenta|account/i.test(e.url))?.url
        if (login) {
          await nav.ir(login).catch(() => {})
          sesion = await nav.iniciarSesion().catch(() => false) ? ' Sesión iniciada con tus credenciales (sin grabar).' : ''
        }
      }
      terminada(send, 't_chrome', `Chrome abierto con el perfil del tutorial.${sesion}`)
      const escenasListas = []
      const todosFallos = []
      for (const [i, escena] of manifest.escenas.entries()) {
        if (cancelado()) throw new Error('Grabación cancelada.')
        const id = `t_grabar_${escena.id}`
        herramienta(send, id, 'Grabar escena', `${escena.numero}. ${escena.titulo} (${escena.duracion.toFixed(1)} s, ${escena.pasos.length} acciones)`, { url: escena.url })
        const carpeta = join(trabajo, `${escena.id}-cuadros`)
        // Autorreparación: si la escena falla (sesión perdida, la página no cargó a tiempo), se recupera el estado
        // (iniciando sesión si hace falta) y se graba otra vez, hasta dos veces.
        let toma
        for (let intento = 0; ; intento++) {
          if (intento === 0) { if (escena.url) await abrirEscena(nav, escena) }
          else await recuperarEstado(nav, manifest.escenas, i)
          toma = await grabarEscena(nav, escena, carpeta, { cancelado })
          if (cancelado()) throw new Error('Grabación cancelada.')
          if (!toma.fallos.length || intento >= 2) break
          send({ type: 'tool_progress', toolId: id, message: `${toma.sesionPerdida ? 'Se perdió la sesión: entro otra vez' : `${toma.fallos.length} acción(es) no respondieron`} y grabo la escena de nuevo (${intento + 2}.ª toma)…` })
        }
        if (toma.sesionPerdida) {
          throw new Error(`La escena ${escena.numero} pide iniciar sesión y no pude entrar solo${credenciales ? ' con las credenciales guardadas (¿cambió la contraseña o hay captcha?)' : ': no hay credenciales guardadas para este proyecto. Dáselas al director en el chat'}.`)
        }
        const { registro, fallos, durGrabada } = toma
        const crudo = join(trabajo, `${escena.id}-crudo.mp4`)
        await cuadrosAVideo(carpeta, crudo, { ffmpeg: ffmpegBin() })
        limpiarCuadros(carpeta)
        const tramos = planRetiempo(registro, escena.duracion, durGrabada)
        // Cada toma abre con su rótulo arriba a la izquierda: número y título de la escena.
        const capituloPng = join(trabajo, `${escena.id}-capitulo.png`)
        await pintarHtml(htmlCapitulo(escena.numero, escena.titulo || escena.capitulo, vertical), capituloPng, { ancho, alto, transparente: true })
        const final = join(trabajo, `${escena.id}.mp4`)
        const frames = await retimar(crudo, final, { tramos, durObjetivo: escena.duracion, capituloPng, ancho, alto })
        await fs.writeFile(join(trabajo, `${escena.id}-registro.json`), JSON.stringify({ registro, tramos, fallos }, null, 1))
        const desfase = registro.filter((r) => !r.error && !r.auto).map((r) => r.real - r.objetivo)
        const senalados = registro.filter((r) => r.auto).length
        const peor = desfase.length ? Math.max(...desfase) : 0
        escenasListas.push({ ...escena, archivo: final, crudo, frames, registro })
        if (fallos.length) todosFallos.push(...fallos.map((f) => `Escena ${escena.numero}: ${f}`))
        terminada(send, id, `${fallos.length ? `⚠ ${fallos.length} acción(es) fallaron: ${fallos.join(' · ')}\n` : ''}Grabada y sincronizada: ${registro.length - senalados - fallos.length}/${escena.pasos.length} acciones en su palabra${senalados ? ` + ${senalados} señalado(s) de lo que nombra la voz` : ''}${peor > 0.3 ? ` (la web tardó hasta ${peor.toFixed(1)} s; compensado en el montaje)` : ''}.`)
        send({ type: 'progress', stage: 'grabar', progress: 0.05 + 0.65 * ((i + 1) / manifest.escenas.length) })
      }
      await nav.cerrar()
      const totalPasos = manifest.escenas.reduce((s, e) => s + e.pasos.length, 0)
      if (totalPasos && todosFallos.length > totalPasos * 0.3) throw new Error(`Fallaron ${todosFallos.length} de ${totalPasos} acciones aun después de reintentar cada escena: la web cambió desde el ensayo. Pide al director «vuelve a ensayar las escenas».\n${todosFallos.slice(0, 8).join('\n')}`)

      // 6. Unión, voz, clics, música y masterización.
      herramienta(send, 't_montar', 'Montaje', 'escenas + voz recortada + clics → video.mp4')
      send({ type: 'progress', stage: 'montar', progress: 0.74 })
      const lista = join(trabajo, 'escenas.txt')
      await fs.writeFile(lista, escenasListas.map((e) => `file '${e.archivo.replace(/'/g, "'\\''")}'`).join('\n'))
      const soloVideo = join(trabajo, 'video-solo.mp4')
      await correr(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lista, '-c', 'copy', soloVideo])
      const framesTotales = escenasListas.reduce((s, e) => s + e.frames, 0)
      const durTotal = framesTotales / FPS
      const clics = []
      let acum = 0
      for (const e of escenasListas) {
        for (const r of e.registro) if (!r.error && (r.accion === 'clic' || r.accion === 'escribir')) clics.push(acum + r.objetivo)
        acum += e.frames / FPS
      }
      const pista = join(trabajo, 'clics.wav')
      const nClics = await pistaClics(sfxClic, clics, durTotal, pista)
      const musica = ['mp3', 'wav', 'm4a', 'aac', 'ogg'].map((x) => manifest.researchPath && join(manifest.researchPath, 'fuentes', `musica.${x}`)).find((p) => p && existsSync(p))
      const entradas = ['-i', soloVideo, '-i', manifest.audio.path, '-i', pista]
      let mezcla = `[1:a]aresample=48000,aformat=channel_layouts=stereo,apad[voz];[2:a]aresample=48000,aformat=channel_layouts=stereo[clic]`
      if (musica) {
        entradas.push('-stream_loop', '-1', '-i', musica)
        mezcla += `;[3:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.07,afade=t=in:d=2,afade=t=out:st=${Math.max(0, durTotal - 4).toFixed(2)}:d=4[mus];[voz][clic][mus]amix=inputs=3:normalize=0:duration=first[a]`
      } else mezcla += `;[voz][clic]amix=inputs=2:normalize=0:duration=first[a]`
      mezcla += `;[a]atrim=0:${durTotal.toFixed(3)}[aout]`
      const crudoAv = join(trabajo, 'video-crudo.mov')
      await correr(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', ...entradas, '-filter_complex', mezcla, '-map', '0:v:0', '-map', '[aout]', '-c:v', 'copy', '-c:a', 'pcm_s16le', '-t', durTotal.toFixed(3), crudoAv])
      const videoPath = join(trabajo, 'video.mp4')
      const sonoridad = await masterVideo(crudoAv, videoPath, { lufs: -16, peak: -1.5 })
      terminada(send, 't_montar', `${escenasListas.length} escenas unidas (${tc(durTotal)}), ${nClics} clics con sonido${musica ? ', música de fondo' : ''}; masterizado a ${sonoridad.lufs} LUFS (pico ${sonoridad.truePeak} dBTP).`)

      // 7. Portada, capítulos, hoja y auditoría.
      herramienta(send, 't_portada', 'Portada', vertical ? 'portada.png 1080×1920 (primer fotograma)' : 'miniatura de YouTube 1280×720')
      send({ type: 'progress', stage: 'cover', progress: 0.86 })
      const primera = escenasListas[0]
      const tFoto = Math.max(0.2, Math.min(await duracion(primera.crudo) - 0.2, (primera.registro.find((r) => !r.error)?.real ?? 2) + 0.6))
      const foto = join(trabajo, 'portada-fondo.jpg')
      await correr(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-ss', tFoto.toFixed(2), '-i', primera.crudo, '-frames:v', '1', '-q:v', '3', foto])
      const dominio = (() => { try { return new URL(manifest.escenas.find((e) => e.url).url).hostname.replace(/^www\./, '') } catch { return '' } })()
      const tituloPortada = manifest.portada?.titulo || manifest.title.split(/\s+/).slice(0, 5).join(' ')
      const portada = join(trabajo, 'portada.png')
      await pintarHtml(htmlPortada({ titulo: tituloPortada, destacado: manifest.portada?.destacado, dominio, imagen: `data:image/jpeg;base64,${(await fs.readFile(foto)).toString('base64')}`, vertical }), portada, vertical ? { ancho: 1080, alto: 1920 } : { ancho: 1280, alto: 720 })
      if (vertical) await exec(process.execPath, [portadaScript, videoPath, portada], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
      terminada(send, 't_portada', vertical ? `Portada «${tituloPortada}» puesta como primer fotograma.` : `Miniatura «${tituloPortada}» lista para subirla a YouTube (no va dentro del video).`)

      const capitulos = []
      acum = 0
      for (const e of escenasListas) { if (e.capitulo || !capitulos.length) capitulos.push(`${tc(acum)} ${e.capitulo || e.titulo}`); acum += e.frames / FPS }
      if (capitulos.length) capitulos[0] = capitulos[0].replace(/^\S+/, '0:00')
      await fs.writeFile(join(trabajo, 'capitulos.txt'), capitulos.join('\n') + '\n')

      herramienta(send, 't_hoja', 'Hoja de revisión', 'node hoja.mjs video.mp4 hoja.png --n 16')
      send({ type: 'progress', stage: 'audit', progress: 0.92 })
      const hoja = join(trabajo, 'hoja.png')
      await exec(process.execPath, [hojaScript, videoPath, hoja, '--n', '16'], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
      terminada(send, 't_hoja', 'Hoja de 16 cuadros generada.')
      herramienta(send, 't_comprobar', 'Auditoría técnica', 'node comprobar.mjs --lufs -16 --pico -1.5')
      let informe = ''
      try {
        const framesVideo = framesTotales + (vertical ? 1 : 0)
        const r = await exec(process.execPath, [comprobarScript, videoPath, '--duracion', String(framesVideo / FPS), '--fps', String(FPS), '--tamano', `${ancho}x${alto}`, '--lufs', '-16', '--pico', '-1.5'], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
        informe = r.stdout
      } catch (e) { throw new Error(`El video no pasó la auditoría técnica:\n${e.stdout || e.message}`) }
      terminada(send, 't_comprobar', informe.trim() || 'Auditoría aprobada.')

      // Publicar.
      const salida = join(dir, `render-r${manifest.revision}-${Date.now()}`)
      await fs.mkdir(salida)
      const finalVideo = join(salida, 'video.mp4')
      for (const [de, a] of [[videoPath, finalVideo], [portada, join(salida, 'portada.png')], [hoja, join(salida, 'hoja.png')], [join(trabajo, 'capitulos.txt'), join(salida, 'capitulos.txt')]]) await fs.rename(de, a)
      await fs.writeFile(join(salida, 'registro.json'), JSON.stringify(escenasListas.map((e) => ({ id: e.id, titulo: e.titulo, registro: e.registro })), null, 1))
      const final = await duracion(finalVideo)
      const data = {
        videoPath: finalVideo, videoUrl: `/api/workspace/file?path=${encodeURIComponent(finalVideo)}`,
        portadaPath: join(salida, 'portada.png'), hojaPath: join(salida, 'hoja.png'), hojaUrl: `/api/workspace/file?path=${encodeURIComponent(join(salida, 'hoja.png'))}`,
        capitulosPath: join(salida, 'capitulos.txt'), capitulos,
        duration: final, engine: 'tutorial-web', fps: FPS, width: ancho, height: alto, sizeBytes: statSync(finalVideo).size,
        revision: manifest.revision, exportedAt: new Date().toISOString(), loudness: sonoridad, avisos: todosFallos, audioPath: manifest.audio.path, previewOnly: false
      }
      manifest.render = data
      await atomico(join(dir, 'manifest.json'), manifest)
      await fs.rm(trabajo, { recursive: true, force: true }).catch(() => {})
      send({ type: 'done', ...data })
      res.end()
    } catch (e) {
      send({ type: 'error', message: e.message, cancelled: job.cancelado })
      res.end()
    } finally {
      await nav.cerrar().catch(() => {})
      ocupados.delete(dir)
    }
  }

  return { prepare, render }
}
