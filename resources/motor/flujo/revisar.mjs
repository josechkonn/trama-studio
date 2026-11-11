#!/usr/bin/env node
// Revisión visual del video ya renderizado, escena por escena: lo que las otras auditorías no ven porque miden la
// partitura (comprobar-partitura) o la cantidad de movimiento (comprobar-movimiento), no cómo se ve.
//
//   1. Saca tres cuadros de cada escena (recién entrada, a la mitad y justo antes de irse) y arma una hoja con su
//      número, su tiempo y su locución: revision/escenas.png. Cada cuadro de la mitad, grande: revision/escena-NN.png.
//   2. Mide en esos cuadros lo que se ve mal en un teléfono:
//      - dos escenas seguidas que se ven casi iguales (misma plantilla, mismo fondo, mismo sitio);
//      - una escena que casi no tiene nada (pantalla vacía);
//      - una escena demasiado oscura o quemada.
//   3. Escribe revision/revision.json con las medidas y revision/REVISAR.md con la lista que la IA tiene que mirar en
//      la hoja (texto tapado, cosas cortadas, legibilidad, el personaje): lo que solo se juzga mirando.
const USO = `
Uso:
  node revisar.mjs <video.mp4> <partitura resuelta.json> [--salida <carpeta>] [--json]

  La partitura resuelta es la de src/datos/partitura.json del proyecto (con los tiempos de la voz).
  --salida   dónde dejar revision/ (por defecto, junto al video)
Sale con 1 si hay errores (✘).
`
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ffmpeg = () => ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg'].find(existsSync) || 'ffmpeg'
const CHROME = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Volumes/Externo/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']

/** Diferencia media (0–255) entre dos cuadros de 24×24 en color por debajo de la cual dos escenas «se ven iguales». */
export const UMBRAL_PARECIDO = 16
/** Fracción de bloques lisos por encima de la cual la pantalla está vacía. MEDIDAS.md: las referencias pasan del 90 %
 *  liso en el 17–26 % de sus cuadros (una palabra sobre un fondo limpio es el estilo); del 97 % solo el 0–3 %. */
export const UMBRAL_VACIO = 0.97

function cuadro(video, t, filtro) {
  const r = spawnSync(ffmpeg(), ['-v', 'error', '-nostdin', '-ss', t.toFixed(3), '-i', video, '-frames:v', '1', '-vf', filtro, '-f', 'rawvideo', '-'], { maxBuffer: 64 * 1024 * 1024 })
  if (r.status !== 0) throw new Error(`FFmpeg no pudo leer el cuadro ${t.toFixed(2)} s: ${String(r.stderr).slice(-300)}`)
  return r.stdout
}

function png(video, t, ruta, ancho) {
  const r = spawnSync(ffmpeg(), ['-v', 'error', '-nostdin', '-y', '-ss', t.toFixed(3), '-i', video, '-frames:v', '1', '-vf', `scale=${ancho}:-2:flags=lanczos`, ruta])
  if (r.status !== 0) throw new Error(`FFmpeg no pudo guardar ${ruta}`)
}

/** Diferencia media por canal entre dos cuadros RGB del mismo tamaño. */
export function diferencia(a, b) {
  let d = 0
  for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i])
  return d / a.length
}

/** Fracción de bloques 4×4 casi lisos de un cuadro gris de 32×32, brillo medio y fracción de píxeles quemados. */
export function contenido(gris, lado = 32) {
  let lisos = 0, total = 0, suma = 0, quemados = 0
  for (const v of gris) { suma += v; if (v > 245) quemados++ }
  for (let by = 0; by < lado; by += 4) for (let bx = 0; bx < lado; bx += 4) {
    let s = 0, s2 = 0
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const v = gris[(by + y) * lado + bx + x]; s += v; s2 += v * v }
    const media = s / 16
    if (Math.sqrt(Math.max(0, s2 / 16 - media * media)) < 4) lisos++
    total++
  }
  return { lisos: lisos / total, brillo: suma / gris.length, quemados: quemados / gris.length }
}

/** Los tres momentos que se miran de cada escena (en segundos del video). */
export function momentos(esc, i, escenas) {
  const previa = escenas[i - 1]?.transicion
  const desde = esc.inicio + (previa ? previa.dura / 2 : 0) + 0.25
  const hasta = esc.fin - (esc.transicion && escenas[i + 1] ? esc.transicion.dura / 2 : 0) - 0.08
  const medio = (desde + hasta) / 2
  return [Math.min(desde, medio), medio, Math.max(hasta, medio)]
}

function hojaHtml(escenas, filas, carpeta, vertical) {
  const ancho = vertical ? 180 : 300
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  body{margin:0;background:#16171c;color:#e8e9ee;font:15px -apple-system,Helvetica,Arial,sans-serif}
  .fila{display:flex;gap:10px;align-items:center;padding:8px 12px;border-bottom:1px solid #2a2c33}
  .dato{width:250px;flex:none} .n{font-size:26px;font-weight:800} .t{opacity:.6;margin:2px 0 6px}
  .marca{color:#ff6b81;font-weight:700} img{width:${ancho}px;border-radius:6px;display:block}
  </style></head><body>${filas.map((f, i) => `<div class="fila"><div class="dato"><div class="n">Escena ${i + 1}</div>
  <div class="t">${f.momentos.map((t) => t.toFixed(1)).join(' · ')} s · ${esc(escenas[i].fondo?.tipo ?? '')}</div>
  <div>${esc(escenas[i].locucion ?? '')}</div>${f.marcas.length ? `<div class="marca">${f.marcas.map(esc).join('<br>')}</div>` : ''}</div>
  ${f.archivos.map((a) => `<img src="file://${join(carpeta, a)}">`).join('')}</div>`).join('')}</body></html>`
}

/** Saca los cuadros, mide y arma la hoja. Devuelve { errores, avisos, metricas, hoja, carpeta }. */
export function revisar({ video, partitura, salida }) {
  const carpeta = join(salida, 'revision')
  mkdirSync(carpeta, { recursive: true })
  const escenas = partitura.escenas
  const vertical = partitura.formato !== 'horizontal'
  const errores = []
  const avisos = []
  const filas = escenas.map((e, i) => {
    const ts = momentos(e, i, escenas)
    const archivos = ts.map((t, k) => {
      const a = `e${String(i + 1).padStart(2, '0')}-${['entra', 'medio', 'sale'][k]}.jpg`
      png(video, t, join(carpeta, a), vertical ? 360 : 640)
      return a
    })
    png(video, ts[1], join(carpeta, `escena-${String(i + 1).padStart(2, '0')}.png`), vertical ? 720 : 1280)
    const color = cuadro(video, ts[1], 'scale=24:24:flags=area,format=rgb24')
    const gris = cuadro(video, ts[1], 'scale=32:32:flags=area,format=gray')
    return { momentos: ts, archivos, color, ...contenido(gris), marcas: [] }
  })

  // Escenas seguidas que se ven iguales: la plantilla con otro texto.
  let iguales = 0
  for (let i = 1; i < filas.length; i++) {
    const d = diferencia(filas[i - 1].color, filas[i].color)
    filas[i].distancia = +d.toFixed(1)
    if (d < UMBRAL_PARECIDO) {
      iguales++
      filas[i].marcas.push(`se ve igual que la ${i} (dif. ${d.toFixed(1)})`)
      avisos.push(`Escenas ${i} y ${i + 1} se ven casi iguales a la mitad (diferencia ${d.toFixed(1)}; desde ${UMBRAL_PARECIDO} se distinguen): cambia el fondo, el encuadre o el sitio de las cosas.`)
    }
  }
  if (filas.length > 3 && iguales / (filas.length - 1) > 0.4) errores.push(`${iguales} de ${filas.length - 1} cambios de escena se ven casi iguales en el render: el video se siente como una sola escena con otro texto.`)

  filas.forEach((f, i) => {
    if (f.lisos > UMBRAL_VACIO) { f.marcas.push('casi vacía'); avisos.push(`Escena ${i + 1}: a la mitad la pantalla está casi vacía (${Math.round(f.lisos * 100)} % liso). Algo grande que mirar.`) }
    // oscura de verdad: negro Y casi nada encima (una palabra blanca sobre negro es el estilo: la R4 vive en brillo < 10)
    if (f.brillo < 10 && f.lisos > UMBRAL_VACIO) { f.marcas.push('muy oscura'); avisos.push(`Escena ${i + 1}: muy oscura a la mitad (brillo ${f.brillo.toFixed(0)}).`) }
    if (f.quemados > 0.35) { f.marcas.push('quemada'); avisos.push(`Escena ${i + 1}: ${Math.round(f.quemados * 100)} % de la pantalla en blanco puro.`) }
  })

  // La hoja con etiquetas (Chrome); si no hay Chrome, una rejilla sin etiquetas con FFmpeg.
  const hoja = join(carpeta, 'escenas.png')
  const html = join(carpeta, 'escenas.html')
  writeFileSync(html, hojaHtml(escenas, filas, carpeta, vertical))
  const chrome = CHROME.find(existsSync)
  const altoFila = vertical ? 340 : 190
  if (chrome) spawnSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', `--screenshot=${hoja}`, `--window-size=${vertical ? 860 : 1220},${altoFila * filas.length + 20}`, `file://${html}`], { timeout: 60000 })
  if (!existsSync(hoja)) spawnSync(ffmpeg(), ['-v', 'error', '-y', '-framerate', '1', '-pattern_type', 'glob', '-i', join(carpeta, 'e*-*.jpg'), '-vf', `tile=3x${filas.length}:padding=6:margin=6`, '-frames:v', '1', hoja])

  const metricas = {
    escenas: filas.length,
    escenasIguales: iguales,
    distanciaMinima: Math.min(...filas.slice(1).map((f) => f.distancia)),
    distanciaMedia: +(filas.slice(1).reduce((s, f) => s + f.distancia, 0) / Math.max(1, filas.length - 1)).toFixed(1),
    vacias: filas.filter((f) => f.lisos > UMBRAL_VACIO).length
  }
  writeFileSync(join(carpeta, 'revision.json'), JSON.stringify({ errores, avisos, metricas, escenas: filas.map((f, i) => ({ escena: i + 1, momentos: f.momentos.map((t) => +t.toFixed(2)), distanciaConLaAnterior: f.distancia ?? null, liso: +f.lisos.toFixed(2), brillo: Math.round(f.brillo), marcas: f.marcas, cuadros: f.archivos })) }, null, 2))
  writeFileSync(join(carpeta, 'REVISAR.md'), LISTA)
  return { errores, avisos, metricas, hoja, carpeta }
}

/** Lo que la IA tiene que mirar en la hoja: lo que no se mide, se juzga mirando. */
export const LISTA = `# Revisión visual (mírala en escenas.png y en cada escena-NN.png)

Para cada escena, contesta sí o no y arregla la partitura en lo que salga mal:

1. **¿Se lee todo en un teléfono?** Ningún texto tapado por otra cosa (un círculo, una tarjeta, el personaje, el
   hilo), ninguno cortado por el borde, ninguno de menos de ~40 px, contraste suficiente con el fondo.
2. **¿Hay una sola cosa que manda?** Lo que dice la voz en ese momento es lo más grande o lo más brillante.
3. **¿Se ve distinta de la anterior?** Otro encuadre, otro fondo o la cámara en otro sitio. Si dos filas de la hoja
   se parecen, recompón una.
4. **¿Tiene algo que mirar?** Un gráfico, un objeto, una interfaz, una foto: no solo texto sobre un degradado.
   Las tarjetas, llenas (no un título y una línea gris).
5. **¿El personaje está bien puesto?** No tapa el texto, no queda cortado sin querer, cambia de sitio o de tamaño
   entre escenas y su pose dice lo que pasa.
6. **¿Entra y sale bien?** En el cuadro «entra» ya hay algo (no un fondo vacío) y en el «sale» la transición nace de
   un elemento, no de la nada.
7. **¿El primer cuadro engancha y el último cierra?** El gancho se ve en el primer segundo; el cierre reposa con la
   idea final.

8. **¿Está al nivel de los ejemplos?** Abre a la vez esta hoja y la de los ejemplos de la skill
   (video-flujo/ejemplos/autor/escenas.png). Contesta con honestidad, escena por escena:
   - ¿El protagonista (el objeto, el número, la palabra clave) ocupa al menos un tercio de la pantalla?
   - ¿El titular más grande mide al menos ~120 px de alto en el cuadro de 1080 de ancho?
   - ¿Hay una IDEA VISUAL (un objeto en 3D, una ilustración, una foto real tratada, un collage, una escena isométrica,
     tipografía que llena la pantalla) y no solo paneles, tarjetas o chips con texto?
   - ¿La mitad de la pantalla está vacía o solo tiene el fondo? Si sí, falla.
   - ¿Se parece a un anuncio profesional o a un panel de control con avisos?
   Si una escena falla aquí, rehaz su lienzo (no la retoques): otra técnica de TECNICAS.md, el objeto más grande,
   la tipografía más grande, una foto o un 3D. Es la pregunta que más pesa.

Anota en fuentes/revision.md lo que encontraste y lo que cambiaste. Vuelve a ensayar hasta que las ocho salgan sí.
Contestar «sí» sin haberlo mirado es peor que contestar «no».
`

function main() {
  const args = process.argv.slice(2)
  const opt = { _: [] }
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a.startsWith('--')) { const k = a.slice(2); const v = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true; opt[k] = v } else opt._.push(a)
  }
  if (opt._.length < 2 || opt.help) { console.log(USO); process.exit(opt._.length < 2 ? 2 : 0) }
  const video = resolve(opt._[0])
  const partitura = JSON.parse(readFileSync(resolve(opt._[1]), 'utf8'))
  const r = revisar({ video, partitura, salida: resolve(opt.salida || dirname(video)) })
  if (opt.json) console.log(JSON.stringify(r, null, 2))
  else {
    const m = r.metricas
    console.log(`Revisión visual · ${m.escenas} escenas · diferencia entre escenas seguidas: media ${m.distanciaMedia}, mínima ${m.distanciaMinima} (iguales por debajo de ${UMBRAL_PARECIDO}) · vacías ${m.vacias}`)
    for (const e of r.errores) console.log(`✘ ${e}`)
    for (const a of r.avisos) console.log(`⚠ ${a}`)
    console.log(`Hoja: ${r.hoja}\nMírala con la lista de ${join(r.carpeta, 'REVISAR.md')}.`)
  }
  process.exit(r.errores.length ? 1 : 0)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
