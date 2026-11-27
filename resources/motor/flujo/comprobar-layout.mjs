#!/usr/bin/env node
// Auditoría real de maquetación (DOM + SVG) en Chromium para el motor Flujo (motion graphics):
// abre la composición ya compilada de Remotion en el cuadro medio de cada escena y mide, con las fuentes
// reales cargadas, si algún texto:
//   1. se sale del borde de la pantalla (viewport);
//   2. se sale de su contenedor HTML (tarjeta, pastilla, botón, caja con borde/fondo o overflow);
//   3. se sale de su tarjeta <rect> en un <svg> (o pisa otro bloque/botón vecino en el mismo <svg>);
//   4. queda tapado por otro contenedor opaco colocado al frente (oclusión).
//
// Uso CLI:
//   node comprobar-layout.mjs <carpeta-proyecto-video> [--runtime <video-runtime>] [--json]
// Sale con 1 si detecta problemas (✘).
import { existsSync, readFileSync, rmSync, statSync } from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { momentos } from './revisar.mjs'

const CHROME = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Volumes/Externo/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
]

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4'
}

/** Sirve una carpeta de bundle Remotion en un puerto efímero local si serveUrl es ruta de disco. */
async function abrirServidorSiEsCarpeta(serveUrl) {
  if (/^https?:\/\//i.test(serveUrl)) return { url: serveUrl, cerrar: async () => {} }
  const root = resolve(serveUrl)
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(String(req.url || '/').split('?')[0])
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '')
    const abs = resolve(root, rel)
    if (!abs.startsWith(root) || !existsSync(abs) || statSync(abs).isDirectory()) {
      res.writeHead(404)
      res.end('Not found')
      return
    }
    const ext = extname(abs).toLowerCase()
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' })
    res.end(readFileSync(abs))
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const { port } = server.address()
  return {
    url: `http://127.0.0.1:${port}/`,
    cerrar: () => new Promise((ok) => server.close(() => ok()))
  }
}

/**
 * Función pura que corre DENTRO de la página Chromium para inspeccionar todos los textos HTML y SVG
 * del cuadro actual. Devuelve una lista de problemas { tipo, texto, detalle, excesoPx }.
 */
function auditarDomCuadro([viewportW, viewportH]) {
  const problemas = []
  const vistos = new Set()
  const TOL = 3

  const alphaDe = (color) => {
    if (!color || color === 'transparent' || color === 'none') return 0
    const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/i.exec(color)
    if (!m) return 1
    return m[4] === undefined ? 1 : Number(m[4])
  }

  const esVisible = (el) => {
    let cur = el
    while (cur && cur.nodeType === 1) {
      const cs = getComputedStyle(cur)
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.15) return false
      cur = cur.parentElement
    }
    return true
  }

  const esPantallaCompleta = (r) => r.width >= viewportW * 0.94 && r.height >= viewportH * 0.94

  const tieneCajaVisible = (el) => {
    const cs = getComputedStyle(el)
    const bgA = alphaDe(cs.backgroundColor)
    const bTop = parseFloat(cs.borderTopWidth) || 0
    const bRight = parseFloat(cs.borderRightWidth) || 0
    const bBottom = parseFloat(cs.borderBottomWidth) || 0
    const bLeft = parseFloat(cs.borderLeftWidth) || 0
    const hasBorder = (bTop > 0 && alphaDe(cs.borderTopColor) > 0.1)
      || (bRight > 0 && alphaDe(cs.borderRightColor) > 0.1)
      || (bBottom > 0 && alphaDe(cs.borderBottomColor) > 0.1)
      || (bLeft > 0 && alphaDe(cs.borderLeftColor) > 0.1)
    const clips = cs.overflowX === 'hidden' || cs.overflowX === 'clip' || cs.overflowY === 'hidden' || cs.overflowY === 'clip'
    return {
      ok: bgA > 0.15 || hasBorder || clips,
      bgA,
      bTop, bRight, bBottom, bLeft
    }
  }

  const registrar = (tipo, texto, detalle, excesoPx) => {
    const limpio = String(texto || '').replace(/\s+/g, ' ').trim().slice(0, 60)
    const clave = `${tipo}|${limpio}|${detalle.slice(0, 40)}`
    if (vistos.has(clave)) return
    vistos.add(clave)
    problemas.push({ tipo, texto: limpio, detalle, excesoPx: Math.round(excesoPx) })
  }

  // 1. Textos HTML
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  let nodo
  while ((nodo = walker.nextNode())) {
    const raw = (nodo.nodeValue || '').replace(/\s+/g, ' ').trim()
    if (!raw) continue
    const el = nodo.parentElement
    if (!el || el.closest('svg') || !esVisible(el)) continue

    const range = document.createRange()
    range.selectNodeContents(nodo)
    const tr = range.getBoundingClientRect()
    if (tr.width < 2 || tr.height < 2) continue

    // Ignorar texto que está claramente fuera de escena (ej. transición saliente ya fuera de pantalla)
    if (tr.right < -20 || tr.left > viewportW + 20 || tr.bottom < -20 || tr.top > viewportH + 20) continue

    // 1a. Desborde respecto al viewport
    const excDerV = tr.right - viewportW
    const excIzqV = -tr.left
    const excAbaV = tr.bottom - viewportH
    const excArrV = -tr.top
    const maxV = Math.max(excDerV, excIzqV, excAbaV, excArrV)
    if (maxV > TOL) {
      const lado = excDerV === maxV ? 'derecha' : excIzqV === maxV ? 'izquierda' : excAbaV === maxV ? 'abajo' : 'arriba'
      registrar('viewport', raw, `se sale de la pantalla por la ${lado} (${Math.round(maxV)} px)`, maxV)
    }

    // 1b. Desborde respecto a sus contenedores visibles
    let anc = el
    while (anc && anc !== document.body) {
      const ar = anc.getBoundingClientRect()
      if (!esPantallaCompleta(ar) && ar.width > 10 && ar.height > 10) {
        const caja = tieneCajaVisible(anc)
        if (caja.ok) {
          const excDer = tr.right - (ar.right - caja.bRight)
          const excIzq = (ar.left + caja.bLeft) - tr.left
          const excAba = tr.bottom - (ar.bottom - caja.bBottom)
          const excArr = (ar.top + caja.bTop) - tr.top
          const maxC = Math.max(excDer, excIzq, excAba, excArr)
          if (maxC > TOL) {
            const lado = excDer === maxC ? 'derecha' : excIzq === maxC ? 'izquierda' : excAba === maxC ? 'abajo' : 'arriba'
            registrar('contenedor', raw, `se sale de su contenedor por la ${lado} (${Math.round(maxC)} px)`, maxC)
            break
          }
        }
      }
      anc = anc.parentElement
    }

    // 1c. Oclusión por otro contenedor opaco al frente (ej. tarjetas que tapan una etiqueta detrás)
    const xs = [tr.left + tr.width * 0.15, (tr.left + tr.right) / 2, tr.left + tr.width * 0.85]
    const ys = [tr.top + Math.min(4, tr.height * 0.2), (tr.top + tr.bottom) / 2, tr.bottom - Math.min(4, tr.height * 0.2)]
    const puntos = []
    for (const x of xs) for (const y of ys) {
      if (x > 1 && x < viewportW - 1 && y > 1 && y < viewportH - 1) puntos.push([x, y])
    }

    let tapados = 0
    let bloqueador = ''
    for (const [px, py] of puntos) {
      const pila = document.elementsFromPoint(px, py)
      for (const hit of pila) {
        if (hit === el || hit.contains(el) || el.contains(hit)) break
        const hr = hit.getBoundingClientRect()
        if (esPantallaCompleta(hr)) continue
        const hcs = getComputedStyle(hit)
        if (Number(hcs.opacity) < 0.5) continue
        const bgA = alphaDe(hcs.backgroundColor)
        const esOpaco = bgA > 0.55 || hit.tagName === 'IMG'
        if (esOpaco) {
          tapados++
          bloqueador = (hit.innerText || hit.tagName || '').replace(/\s+/g, ' ').trim().slice(0, 32)
          break
        }
      }
    }
    if (tapados >= 2) {
      registrar('oclusion', raw, `tapado al frente por otro elemento${bloqueador ? ` («${bloqueador}»)` : ''}`, tapados * 10)
    }
  }

  // 2. Textos dentro de <svg> (compara cada <text> con su <rect> contenedor y hermanos)
  for (const svg of document.querySelectorAll('svg')) {
    if (!esVisible(svg)) continue
    const sr = svg.getBoundingClientRect()
    if (sr.width < 20 || sr.height < 20) continue
    const rects = [...svg.querySelectorAll('rect')]
      .filter((r) => esVisible(r))
      .map((r) => {
        const cs = getComputedStyle(r)
        const fillA = alphaDe(cs.fill)
        const strokeA = alphaDe(cs.stroke)
        const box = r.getBoundingClientRect()
        return { el: r, box, area: box.width * box.height, visible: fillA > 0.1 || strokeA > 0.1 }
      })
      .filter((r) => r.visible && r.box.width > 20 && r.box.height > 14 && !(r.box.width > sr.width * 0.92 && r.box.height > sr.height * 0.92))

    for (const tEl of svg.querySelectorAll('text')) {
      if (tEl.querySelector('textPath') || !esVisible(tEl)) continue
      const raw = (tEl.textContent || '').replace(/\s+/g, ' ').trim()
      if (!raw) continue
      const tr = tEl.getBoundingClientRect()
      if (tr.width < 2 || tr.height < 2) continue

      // Buscar el <rect> más pequeño que contiene el inicio/centro del texto
      const cx = (tr.left + tr.right) / 2
      const cy = (tr.top + tr.bottom) / 2
      const candidatos = rects
        .filter((r) => cy >= r.box.top - 4 && cy <= r.box.bottom + 4 && ((tr.left >= r.box.left - 6 && tr.left <= r.box.right + 6) || (cx >= r.box.left && cx <= r.box.right)))
        .sort((a, b) => a.area - b.area)

      if (candidatos.length) {
        const cont = candidatos[0].box
        const excDer = tr.right - cont.right
        const excIzq = cont.left - tr.left
        const excAba = tr.bottom - cont.bottom
        const excArr = cont.top - tr.top
        const maxS = Math.max(excDer, excIzq, excAba, excArr)
        if (maxS > TOL) {
          const lado = excDer === maxS ? 'derecha' : excIzq === maxS ? 'izquierda' : excAba === maxS ? 'abajo' : 'arriba'
          registrar('svg-contenedor', raw, `se sale de su tarjeta SVG por la ${lado} (${Math.round(maxS)} px)`, maxS)
        }
        // Comprobar si invade otro <rect> vecino más pequeño (ej. un botón DEPLOY dentro de la misma fila)
        for (const otro of rects) {
          if (otro.el === candidatos[0].el || otro.area >= candidatos[0].area) continue
          const interX = Math.min(tr.right, otro.box.right) - Math.max(tr.left, otro.box.left)
          const interY = Math.min(tr.bottom, otro.box.bottom) - Math.max(tr.top, otro.box.top)
          if (interX > 6 && interY > 6) {
            registrar('svg-solape', raw, `pisa otro bloque/botón SVG vecino (${Math.round(interX)} px)`, interX)
            break
          }
        }
      }
    }
  }

  return problemas
}

/**
 * Audita la maquetación de todas las escenas de una composición Flujo ya compilada.
 * Abre el bundle en Chromium (Playwright) al tamaño exacto del video y revisa el cuadro medio de cada escena.
 */
export async function comprobarLayout({ serveUrl, composition, partitura, browserExecutable }) {
  const exe = browserExecutable || CHROME.find(existsSync)
  if (!exe) throw new Error('Se requiere Google Chrome instalado para comprobar el layout.')
  const srv = await abrirServidorSiEsCarpeta(serveUrl)
  const fps = composition?.fps || partitura.fps || 30
  const width = composition?.width || partitura.ancho || 1080
  const height = composition?.height || partitura.alto || 1920
  const totalFrames = composition?.durationInFrames || Math.max(1, Math.round((partitura.duracion || 30) * fps))
  const compId = composition?.id || 'FlujoVideo'
  const escenas = partitura.escenas || []
  const errores = []
  const detalles = []

  const browser = await chromium.launch({
    executablePath: exe,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu-sandbox']
  })
  try {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 })
    const page = await context.newPage()
    const propsJson = JSON.stringify(composition?.props || { partitura })
    const inputPropsSerializados = JSON.stringify({ type: 'payload', payload: propsJson })
    await page.addInitScript((props) => {
      window.process = window.process || { env: { NODE_ENV: 'production' } }
      window.remotion_broadcastChannel = new BroadcastChannel('remotion-video-frame-extraction')
      window.remotion_puppeteerTimeout = 30000
      window.remotion_isMainTab = true
      window.remotion_inputProps = props
      window.remotion_initialFrame = 0
      window.remotion_attempt = 1
      window.remotion_audioEnabled = false
      window.remotion_videoEnabled = true
      window.remotion_logLevel = 'error'
    }, inputPropsSerializados)
    await page.goto(`${srv.url}index.html`, { waitUntil: 'networkidle', timeout: 60000 })
    await page.evaluate(([id, props, dur, f, h, w]) => {
      window.remotion_setBundleMode?.({
        type: 'composition',
        compositionName: id,
        serializedResolvedPropsWithSchema: props,
        compositionDurationInFrames: dur,
        compositionFps: f,
        compositionHeight: h,
        compositionWidth: w
      })
    }, [compId, propsJson, totalFrames, fps, height, width])
    await page.waitForFunction(() => typeof window.remotion_setFrame === 'function', null, { timeout: 30000 })
    // Esperar a que carguen las tipografías (delayRender en ConFuentes)
    await page.waitForFunction(() => document.body.innerText.trim().length > 0 && (!window.remotion_delayRenderHandles || window.remotion_delayRenderHandles.length === 0), null, { timeout: 15000 }).catch(() => {})
    await page.evaluate(() => document.fonts.ready)

    for (let i = 0; i < escenas.length; i++) {
      const ts = momentos(escenas[i], i, escenas)
      const frame = Math.max(0, Math.min(totalFrames - 1, Math.round(ts[1] * fps)))
      await page.evaluate(([f, id]) => {
        window.remotion_setFrame(f, id, 1)
      }, [frame, compId])
      await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))))

      const hallazgos = await page.evaluate(auditarDomCuadro, [width, height])
      if (hallazgos.length) {
        detalles.push({ escena: i + 1, segundo: +ts[1].toFixed(2), frame, problemas: hallazgos })
        for (const h of hallazgos) {
          errores.push(`Escena ${i + 1} (${ts[1].toFixed(1)} s) · «${h.texto}»: ${h.detalle}.`)
        }
      }
    }
  } finally {
    await browser.close().catch(() => {})
    await srv.cerrar()
  }

  return {
    errores,
    avisos: [],
    metricas: {
      escenasRevisadas: escenas.length,
      escenasConProblemas: detalles.length,
      problemasTotales: errores.length
    },
    detalles
  }
}

// ───────────────────────── CLI independiente ─────────────────────────

function resolverRuntime(opt) {
  if (opt && existsSync(join(opt, 'package.json'))) return resolve(opt)
  const candidatos = [
    '/Volumes/Externo/Applications/TRAMA Studio.app/Contents/Resources/video-runtime',
    resolve(fileURLToPath(new URL('../../video-runtime', import.meta.url)))
  ]
  return candidatos.find((c) => existsSync(join(c, 'package.json'))) || candidatos[0]
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2)
  const comoJson = args.includes('--json')
  const idxRt = args.indexOf('--runtime')
  const runtimeOpt = idxRt >= 0 ? args[idxRt + 1] : null
  const dirArg = args.find((a, i) => !a.startsWith('--') && (idxRt < 0 || i !== idxRt + 1))
  if (!dirArg) {
    console.error('Uso: node comprobar-layout.mjs <carpeta-proyecto-video> [--runtime <video-runtime>] [--json]')
    process.exit(2)
  }
  const dir = resolve(dirArg)
  const partituraPath = join(dir, 'src', 'datos', 'partitura.json')
  if (!existsSync(partituraPath)) {
    console.error(`No existe ${partituraPath}`)
    process.exit(2)
  }
  const partitura = JSON.parse(readFileSync(partituraPath, 'utf8'))
  const runtime = resolverRuntime(runtimeOpt)
  const req = createRequire(join(runtime, 'package.json'))
  const { bundle } = req('@remotion/bundler')
  const browserExecutable = CHROME.find(existsSync)
  if (!browserExecutable) {
    console.error('Se requiere Google Chrome instalado.')
    process.exit(2)
  }

  const outDir = join(dir, '.layout-check-bundle')
  try {
    const serveUrl = await bundle({ entryPoint: join(dir, 'src', 'index.tsx'), rootDir: dir, publicDir: join(dir, 'public'), outDir })
    const res = await comprobarLayout({
      serveUrl,
      composition: { id: 'FlujoVideo', fps: partitura.fps || 30, width: partitura.ancho || 1080, height: partitura.alto || 1920, durationInFrames: Math.round((partitura.duracion || 30) * (partitura.fps || 30)) },
      partitura,
      browserExecutable
    })
    if (comoJson) {
      console.log(JSON.stringify(res, null, 2))
    } else {
      console.log(`Layout revisado en ${res.metricas.escenasRevisadas} escenas: ${res.metricas.problemasTotales} problema(s).`)
      for (const e of res.errores) console.log(`✘ ${e}`)
    }
    process.exit(res.errores.length ? 1 : 0)
  } finally {
    rmSync(outDir, { recursive: true, force: true })
  }
}
