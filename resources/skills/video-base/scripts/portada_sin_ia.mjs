// La portada sin Codex: un cuadro del propio vídeo de fondo y el título encima, grande y con contorno, dentro de la zona
// que se ve en la cuadrícula del perfil (o, en horizontal, en la miniatura de YouTube). Es la de respaldo cuando no hay
// cuenta de ChatGPT (PORTADA.md de video-base).
const USO = `
Uso:
  node portada_sin_ia.mjs <video.mp4> <portada.png> --titulo "De dos a cinco palabras" [--destacado palabra] [--t 12.5] [--fuente letra.ttf] [--color "#ffd84a"] [--horizontal]

--t           el segundo del cuadro de fondo (por defecto, el 40 % del vídeo): el de su mejor momento.
--fuente      la letra del estilo (.ttf, .otf, .woff o .woff2); sin ella, Arial Black.
--destacado   la palabra que va en un bloque de color, inclinada (por defecto, una cifra o la más larga; "" para ninguna).
--color       el color del bloque destacado (por defecto, amarillo #FFE600). El título va en blanco, en mayúsculas,
              con contorno negro grueso y sombra dura, como las miniaturas de YouTube que se pinchan.
--horizontal  la miniatura de YouTube de un vídeo horizontal: 1280x720, el título en la mitad izquierda. Va al final.

Deja un PNG de 1080x1920. Después, como siempre: node portada.mjs <video.mp4> <portada.png>.
Con --horizontal, uno de 1280x720 que no entra en el vídeo: no se corre portada.mjs.
`
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { abrirChrome } from './chrome.mjs'
import { ffmpeg, opciones, probar, uso } from './ffmpeg.mjs'

const o = opciones()
uso(o, 2, USO)
if (typeof o.titulo !== 'string' || !o.titulo.trim()) {
  console.error(USO.trim())
  process.exit(2)
}
const video = resolve(o._[0])
const salida = resolve(o._[1])
const horizontal = !!o.horizontal
const [W, H] = horizontal ? [1280, 720] : [1080, 1920]
// La zona que se ve en la cuadrícula y no tapan el texto ni los botones (PORTADA.md): de 300 a 1350 de alto y de 120
// a 860 de ancho. En horizontal, la mitad izquierda sin el 5 % de los bordes: abajo a la derecha YouTube pone la duración.
const ZONA = horizontal ? { arriba: 64, abajo: 656, izquierda: 64, derecha: 640 } : { arriba: 300, abajo: 1350, izquierda: 120, derecha: 860 }

const duracion = Number(probar(video).format.duration) || 0
const t = o.t !== undefined ? Number(o.t) : duracion * 0.4
const temporal = mkdtempSync(join(tmpdir(), 'portada-sin-ia-'))
try {
  const cuadro = join(temporal, 'cuadro.jpg')
  ffmpeg(['-ss', String(t), '-i', video, '-frames:v', '1', '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`, '-q:v', '2', cuadro])
  const fuente = o.fuente && existsSync(resolve(o.fuente)) ? pathToFileURL(resolve(o.fuente)).href : null
  const escapar = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const titulo = o.titulo.trim()
  const palabras = titulo.split(/\s+/).map((p) => p.replace(/^[¿¡"«(]+|[?!,.:;"»)]+$/g, '')).filter(Boolean)
  const marca = o.destacado === '' ? '' : String(typeof o.destacado === 'string' ? o.destacado : palabras.find((p) => /\d/.test(p)) || [...palabras].sort((a, b) => b.length - a.length)[0] || '')
  const acento = typeof o.color === 'string' ? o.color : '#FFE600'
  const hex = acento.replace('#', '').padEnd(6, '0'), lum = (0.299 * parseInt(hex.slice(0, 2), 16) + 0.587 * parseInt(hex.slice(2, 4), 16) + 0.114 * parseInt(hex.slice(4, 6), 16)) / 255
  let marcado = escapar(titulo)
  if (marca) marcado = marcado.replace(new RegExp(`(${escapar(marca).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'i'), '<b class="d">$1</b>')
  const html = `<!doctype html><meta charset="utf-8"><style>
${fuente ? `@font-face { font-family: Estilo; src: url("${fuente}"); }` : ''}
html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; background: #000; }
.fondo { position: absolute; inset: 0; background: url("data:image/jpeg;base64,${readFileSync(cuadro).toString('base64')}") center / cover; transform: scale(1.05); filter: saturate(1.35) contrast(1.12) brightness(1.04); }
.sombra { position: absolute; inset: 0; background: ${horizontal ? 'linear-gradient(90deg, rgba(0,0,0,.82), rgba(0,0,0,.55) 40%, rgba(0,0,0,0) 65%), radial-gradient(ellipse at 60% 50%, transparent 50%, rgba(0,0,0,.55))' : 'linear-gradient(180deg, rgba(0,0,0,.2) 10%, rgba(0,0,0,.7) 26%, rgba(0,0,0,.5) 50%, rgba(0,0,0,0) 70%), radial-gradient(ellipse at 50% 55%, transparent 50%, rgba(0,0,0,.6))'}; }
.titulo {
  position: absolute; left: ${ZONA.izquierda}px; width: ${ZONA.derecha - ZONA.izquierda}px; top: ${ZONA.arriba}px;
  height: ${ZONA.abajo - ZONA.arriba}px; display: flex; align-items: ${horizontal ? 'center' : 'flex-start'}; justify-content: ${horizontal ? 'flex-start' : 'center'};
  text-align: ${horizontal ? 'left' : 'center'}; text-transform: uppercase; text-wrap: balance; letter-spacing: -.02em;
  font-family: ${fuente ? 'Estilo, ' : ''}'Arial Black', Impact, sans-serif; font-weight: 900; line-height: .98;
  color: #fff; -webkit-text-stroke: 0.11em #000; paint-order: stroke fill;
  text-shadow: .05em .07em 0 #000, 0 .1em .35em rgba(0,0,0,.6); overflow-wrap: break-word;
}
.d { display: inline-block; background: ${acento}; color: ${lum > 0.55 ? '#000' : '#fff'}; -webkit-text-stroke: 0; text-shadow: none;
  padding: .06em .16em .02em; margin: .04em 0; border-radius: .08em; transform: rotate(-2.5deg); box-shadow: .06em .08em 0 #000, 0 0 0 .05em #000; }
</style><div class="fondo"></div><div class="sombra"></div><div class="titulo"><span id="t">${marcado}</span></div>`
  writeFileSync(join(temporal, 'portada.html'), html)

  const chrome = await abrirChrome({ ancho: W, alto: H })
  try {
    const cargada = new Promise((r) => chrome.alEvento('Page.loadEventFired', r))
    await chrome.enviar('Page.navigate', { url: pathToFileURL(join(temporal, 'portada.html')).href })
    await cargada
    // La letra más grande que cabe: de dos a cuatro renglones que no pasen de la mitad de la zona de alto.
    await chrome.evaluar(`(async () => {
      await document.fonts.ready
      const t = document.getElementById('t'), caja = t.parentElement
      for (let px = 210; px >= 60; px -= 4) {
        caja.style.fontSize = px + 'px'
        if (t.offsetWidth <= caja.clientWidth && t.offsetHeight <= caja.clientHeight * ${horizontal ? 0.8 : 0.55}) break
      }
    })()`)
    const { imagen } = await chrome.capturar('png')
    writeFileSync(salida, await imagen)
  } finally {
    await chrome.cerrar()
  }
  console.log(salida)
} finally {
  rmSync(temporal, { recursive: true, force: true })
}
