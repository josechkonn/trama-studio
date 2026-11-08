#!/usr/bin/env node
// Prueba de punta a punta del estilo Cartoon 3D, sin la app: historia + voz → proyecto → render → sonido → comprobaciones.
// Sirve para ensayar un corto antes de producirlo y para los videos de prueba del estilo.
const USO = `
Uso:
  node probar.mjs <carpeta-del-video> <carpeta-salida> [--formato vertical|horizontal]
                  [--voz <voz.wav|mp3> [--palabras <palabras.json>]] [--solo-preparar]

<carpeta-del-video> tiene cartoon/ (la plantilla con la historia escrita) y guiones/guion.md.
Sin --voz, los tiempos salen de una voz estimada con el guion y el corto va sin locución (música y efectos).
Con --voz y sin --palabras, transcribe con el transcriptor de TRAMA (Parakeet).
`
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { prepararCartoon, renderizarCartoon } from './montaje.mjs'
import { AQUI, buscarRuntime, normalizarPalabras, palabrasDe } from './proyecto.mjs'

const args = process.argv.slice(2)
const opt = { _: [] }
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a.startsWith('--')) { const k = a.slice(2); opt[k] = k === 'solo-preparar' ? true : args[++i] } else opt._.push(a)
}
if (opt._.length < 2) { console.log(USO); process.exit(2) }
const investigacion = resolve(opt._[0])
const dir = resolve(opt._[1])
const formato = opt.formato === 'horizontal' ? 'horizontal' : 'vertical'
const runtime = buscarRuntime()
if (!runtime) { console.error('✘ Falta el runtime de video con postprocessing (npm run video:setup).'); process.exit(1) }
const motorDir = resolve(AQUI, '..')
const send = (d) => {
  if (d.type === 'tool_start') console.log(`▸ ${d.tool.name}: ${d.tool.target}`)
  else if (d.type === 'tool_complete') console.log(`  ${String(d.output).split('\n').join('\n  ')}`)
  else if (d.type === 'progress' && d.stage === 'render') process.stdout.write(`\r  render ${Math.round(d.progress * 100)} %   `)
}
let words = null, total = null, audio = null, transcribe = null
if (opt.voz) {
  audio = resolve(opt.voz)
  if (opt.palabras) { const v = JSON.parse(readFileSync(resolve(opt.palabras), 'utf8')); words = normalizarPalabras(v); total = Number(v.total) || words.at(-1).e + 0.3 }
  else {
    const { crearTranscriptor } = await import('../medicion.mjs')
    transcribe = crearTranscriptor({ procesosDir: resolve(motorDir, '..', 'python', 'procesos') })
  }
} else ({ words, total } = palabrasDe(investigacion, { estimada: true }))

const t0 = Date.now()
let preparado
try {
  preparado = await prepararCartoon({ dir, investigacion, formato, audio, words, total, transcribe, runtime, titulo: opt.titulo || null, send })
} catch (e) { console.error(`✘ ${e.message}`); process.exit(1) }
if (opt['solo-preparar']) process.exit(0)
const data = await renderizarCartoon({ dir, manifest: preparado.manifest, runtime, motorDir, send })
console.log(`\n✔ ${data.videoPath} (${data.duration.toFixed(1)} s, ${(data.sizeBytes / 1e6).toFixed(1)} MB) en ${((Date.now() - t0) / 1000).toFixed(0)} s`)
console.log(`  portada ${data.portadaPath}\n  hoja ${data.hojaPath}\n  QA ${data.qaPath}`)
for (const a of data.avisos) console.log(`  ${a}`)
