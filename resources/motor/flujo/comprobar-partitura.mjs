#!/usr/bin/env node
// Comprueba una partitura del estilo Flujo antes de producir: forma, recursos, transiciones y dinamismo.
// Sin voz, estima los tiempos a --ppm palabras por minuto; con --voz <transcripcion.json> usa los de la voz real.
const USO = `
Uso:
  node comprobar-partitura.mjs <guiones/flujo.json> [--formato vertical|horizontal] [--base <carpeta>]
                               [--voz <transcripcion.json> --total <s>] [--ppm 165] [--json]

  --base     carpeta desde la que se resuelven los recursos (por defecto, la de investigación: dos arriba del json)
  --voz      palabras con tiempo [{text,start,end}] (o {words:[...]}) de la voz ya grabada
  --json     imprime el informe en JSON (para otro script)
Sale con 1 si hay errores (✘): así no se pasa a la voz con una partitura que se queda quieta.
`
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { anclarPartitura, auditarPartitura, normalizarPartitura, vozEstimada } from './partitura.mjs'

const args = process.argv.slice(2)
const opt = { _: [] }
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a.startsWith('--')) { const k = a.slice(2); const v = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true; opt[k] = v } else opt._.push(a)
}
if (!opt._[0] || opt.help) { console.log(USO); process.exit(opt._[0] ? 0 : 2) }

const archivo = resolve(opt._[0])
let json
try { json = JSON.parse(readFileSync(archivo, 'utf8')) } catch (e) { console.error(`✘ No pude leer ${archivo}: ${e.message}`); process.exit(1) }
const base = resolve(opt.base || resolve(dirname(archivo), '..'))
const { partitura: norm, errores: e1, avisos: a1 } = normalizarPartitura(json, { formato: opt.formato || json.formato || 'vertical' })
let resuelta, a2 = []
try {
  let words, total
  if (opt.voz) {
    const v = JSON.parse(readFileSync(resolve(opt.voz), 'utf8'))
    words = Array.isArray(v) ? v : v.words
    total = Number(opt.total) || words.at(-1).end + 0.3
  } else ({ words, total } = vozEstimada(norm, { ppm: Number(opt.ppm) || 165 }))
  const r = anclarPartitura(norm, words, total)
  resuelta = r.partitura
  a2 = r.avisos
} catch (e) {
  console.error(`✘ No pude anclar la partitura a la voz: ${e.message}`)
  process.exit(1)
}
const informe = auditarPartitura(resuelta, { base })
const errores = [...e1, ...informe.errores]
const avisos = [...a1, ...a2, ...informe.avisos]
if (opt.json) {
  console.log(JSON.stringify({ errores, avisos, metricas: informe.metricas, huecos: informe.huecos }, null, 2))
} else {
  const m = informe.metricas
  console.log(`Partitura «${resuelta.titulo}» · ${resuelta.formato} · ${m.escenas} escenas · ${m.duracion.toFixed(1)} s${opt.voz ? '' : ` (voz estimada a ${Number(opt.ppm) || 165} ppm)`}`)
  console.log(`  eventos/s ${m.eventosPorSegundo} · hueco máximo ${m.huecoMaximo} s · quieto ${m.quietoPorCiento} % · transiciones orgánicas ${m.organicasPorCiento} % · cortes secos ${m.cortesSecos}`)
  console.log(`  transiciones: ${Object.entries(m.transiciones).map(([k, v]) => `${k}×${v}`).join(', ') || '—'}`)
  for (const e of errores) console.log(`✘ ${e}`)
  for (const a of avisos) console.log(`⚠ ${a}`)
  if (!errores.length) console.log(`✔ Lista para producir${avisos.length ? ` (${avisos.length} aviso${avisos.length > 1 ? 's' : ''})` : ''}.`)
}
process.exit(errores.length ? 1 : 0)
