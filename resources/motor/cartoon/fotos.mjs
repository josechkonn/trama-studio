#!/usr/bin/env node
// Fotos sueltas del corto para mirar el look (el bridge-stills.mjs de la skill): un bundle y varios cuadros en JPG,
// GPU por ANGLE. Sirve para el paso 9 (look checks) y para las hojas comparadas (hoja-comparada.py).
//
//   node fotos.mjs <carpeta-del-video> <prefijo-salida> <cuadro,cuadro,...> [escala] [--formato vertical|horizontal]
//                  [--voz-estimada]   (sin voz todavía: tiempos de una voz estimada con guiones/guion.md)
//   node fotos.mjs --plantilla <prefijo-salida> <cuadros> [escala]   (el corto del puente, tal cual)
//
// <carpeta-del-video> es la de la investigación (la que tiene cartoon/ y guiones/). Escala 0.5 para mirar rápido.
import fs from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import os from 'node:os'
import { CHROME, COMPOSICION, buscarRuntime, empaquetar, palabrasDe, prepararCarpeta } from './proyecto.mjs'
import { leerSubtitulos } from './subtitulos.mjs'

const args = process.argv.slice(2)
const opt = { _: [] }
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a.startsWith('--')) { const k = a.slice(2); const v = args[i + 1] && !args[i + 1].startsWith('--') && !['plantilla', 'voz-estimada'].includes(k) ? args[++i] : true; opt[k] = v } else opt._.push(a)
}
const plantilla = Boolean(opt.plantilla)
const [carpeta, prefijo, cuadros, escala = '0.5'] = plantilla ? [null, ...opt._] : opt._
if (!prefijo || !cuadros) { console.log('Uso: node fotos.mjs <carpeta-del-video> <prefijo> <cuadro,cuadro,...> [escala] [--formato vertical|horizontal]'); process.exit(2) }
const runtime = buscarRuntime()
if (!runtime) { console.error('✘ Falta el runtime de video con postprocessing (npm run video:setup).'); process.exit(1) }
const browserExecutable = CHROME.find(existsSync)
if (!browserExecutable) { console.error('✘ Hace falta Google Chrome.'); process.exit(1) }


const base = carpeta ? resolve(carpeta) : null
const formato = opt.formato === 'horizontal' ? 'horizontal' : 'vertical'
const trabajo = join(base || os.tmpdir(), 'out', `fotos-${formato}`)
const { words, total } = plantilla ? { words: [], total: 67.5 } : palabrasDe(base, { estimada: Boolean(opt['voz-estimada']) })
await fs.mkdir(trabajo, { recursive: true })
await prepararCarpeta({ dir: trabajo, fuente: base ? join(base, 'cartoon') : null, formato, words, total, runtime, subtitulos: base ? leerSubtitulos(base) : null })
const t0 = Date.now()
const serveUrl = await empaquetar({ dir: trabajo, runtime, salida: join(trabajo, 'bundle') })
console.log(`bundle ${((Date.now() - t0) / 1000).toFixed(0)} s`)
const req = createRequire(join(runtime, 'package.json'))
const { renderStill, selectComposition } = req('@remotion/renderer')
const chromiumOptions = { gl: 'angle' }
const composition = await selectComposition({ serveUrl, id: COMPOSICION, browserExecutable, chromiumOptions })
const onBrowserLog = (l) => { if (l.type === 'error' || l.type === 'warning') console.log(`[${l.type}]`, l.text.slice(0, 300)) }
const salida = resolve(prefijo)
await fs.mkdir(resolve(salida, '..'), { recursive: true })
for (const f of String(cuadros).split(',').map(Number)) {
  const t = Date.now()
  if (f >= composition.durationInFrames) { console.log(`⚠ cuadro ${f} fuera del corto (${composition.durationInFrames} cuadros)`); continue }
  await renderStill({ composition, serveUrl, frame: f, output: `${salida}${f}.jpg`, imageFormat: 'jpeg', jpegQuality: 88, scale: Number(escala), browserExecutable, chromiumOptions, timeoutInMilliseconds: 180000, onBrowserLog })
  console.log(`foto ${f} → ${salida}${f}.jpg (${((Date.now() - t) / 1000).toFixed(1)} s)`)
}
