#!/usr/bin/env node
// Prueba de punta a punta del estilo Flujo, sin la app: partitura → (voz) → proyecto → render → auditorías.
// Sirve para ensayar una partitura o un componente propio antes de producir, y para los videos de prueba de la skill.
const USO = `
Uso:
  node probar.mjs <flujo.json> <carpeta-salida> [--formato vertical|horizontal] [--investigacion <carpeta>]
                  [--voz <voz.wav> [--palabras <transcripcion.json>]] [--ppm 165] [--solo-preparar]

Sin --voz, los tiempos salen de una voz estimada (--ppm) y el video va sin locución (solo efectos).
Con --voz y sin --palabras, transcribe con el transcriptor de TRAMA (Parakeet).
`
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { prepararFlujo, renderizarFlujo } from './montaje.mjs'
import { normalizarPartitura, vozEstimada } from './partitura.mjs'
import { crearTranscriptor } from '../medicion.mjs'

const aqui = dirname(fileURLToPath(import.meta.url))
const motorDir = resolve(aqui, '..')
const args = process.argv.slice(2)
const opt = { _: [] }
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a.startsWith('--')) { const k = a.slice(2); const v = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true; opt[k] = v } else opt._.push(a)
}
if (opt._.length < 2) { console.log(USO); process.exit(2) }
const archivo = resolve(opt._[0])
const dir = resolve(opt._[1])
const json = JSON.parse(readFileSync(archivo, 'utf8'))
const formato = opt.formato || json.formato || 'vertical'
const investigacion = resolve(opt.investigacion || resolve(dirname(archivo), '..'))
const runtime = [process.env.TRAMA_VIDEO_RUNTIME, resolve(motorDir, '..', 'video-runtime')].find((p) => p && existsSync(resolve(p, 'node_modules', 'remotion')))
if (!runtime) { console.error('✘ No encuentro el runtime de video (resources/video-runtime con node_modules).'); process.exit(1) }
const send = (d) => {
  if (d.type === 'tool_start') console.log(`▸ ${d.tool.name}: ${d.tool.target}`)
  else if (d.type === 'tool_complete') console.log(`  ${String(d.output).split('\n').join('\n  ')}`)
  else if (d.type === 'progress' && d.stage === 'render') process.stdout.write(`\r  render ${Math.round(d.progress * 100)} %   `)
}
let words = null, total = null, audio = null, transcribe = null
if (opt.voz) {
  audio = resolve(opt.voz)
  if (opt.palabras) { const v = JSON.parse(readFileSync(resolve(opt.palabras), 'utf8')); words = Array.isArray(v) ? v : v.words }
  else transcribe = crearTranscriptor({ procesosDir: resolve(motorDir, '..', 'python', 'procesos') })
} else ({ words, total } = vozEstimada(normalizarPartitura(json, { formato }).partitura, { ppm: Number(opt.ppm) || 165 }))

const t0 = Date.now()
const { manifest, auditoria } = await prepararFlujo({ dir, partituraJson: json, investigacion, formato, audio, words, total, transcribe, motorDir, runtime, send })
const m = auditoria.metricas
console.log(`Partitura: ${m.escenas} escenas, ${m.duracion.toFixed(1)} s, ${m.eventosPorSegundo} eventos/s, hueco máx ${m.huecoMaximo} s, orgánicas ${m.organicasPorCiento} %`)
for (const e of auditoria.errores) console.log(`✘ ${e}`)
for (const a of auditoria.avisos) console.log(`⚠ ${a}`)
if (opt['solo-preparar']) process.exit(0)
const data = await renderizarFlujo({ dir, manifest, runtime, motorDir, send })
console.log(`\n✔ ${data.videoPath} (${data.duration.toFixed(1)} s, ${(data.sizeBytes / 1e6).toFixed(1)} MB) en ${((Date.now() - t0) / 1000).toFixed(0)} s`)
console.log(`  portada ${data.portadaPath}\n  hoja ${data.hojaPath}`)
if (data.revisionPath) console.log(`  revisión por escena ${data.revisionPath} (mírala con REVISAR.md, en la misma carpeta)`)
for (const a of data.avisos) console.log(`  ${a.startsWith('Quieto') || a.startsWith('Corte') || a.startsWith('Destello') || a.startsWith('El final') || / se ven casi iguales en el render/.test(a) ? '✘' : '⚠'} ${a}`)
