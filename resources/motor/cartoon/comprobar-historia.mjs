#!/usr/bin/env node
// Auditoría de la historia (story.ts) contra las reglas de la skill, sin renderizar: compila story.ts con la voz
// (real o estimada) y recorre la cámara cuadro a cuadro.
//
//   node comprobar-historia.mjs <carpeta-del-video> [--formato vertical|horizontal] [--voz-estimada] [--tomas <tomas.json>]
//
// Comprueba (✘ = hay que arreglarlo, ⚠ = mirarlo):
//   palabras   cada pal("…") de story.ts existe en la voz (si no, el cuadro sería 0)
//   tomas      SHOTS empieza en 0, sin huecos ni solapes, termina en TOTAL; TOTAL cubre la voz (y no la pasa de 3 s)
//   cámara     cada toma tiene sus CAMS; ningún hold quieto ≥ 4 cuadros (todo hold empuja 0,15–0,35 %/cuadro);
//              glides de 18–40 cuadros; pico ≤ 25 px/cuadro a 720p fuera de los cortes; rolls ≤ 8°; sin NaN
//   lente      DOF en ~1/3 del tiempo (cInf 10–16 en CU/MS, 0 en planos generales), nada por encima de 16
//   montaje    flash blanco tras el gancho; fundidos de 6–8 cuadros; primer plano (FOREGROUND) en ~1/3 de las tomas
// Con --tomas escribe las tomas, fundidos, flash, cortes y golpes para comprobar-video.py (el bridge_shots.py de la skill).
import fs from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buscarRuntime, cargarHistoria, palabrasDe, prepararCarpeta, FPS } from './proyecto.mjs'

const r3 = (v) => Math.round(v * 1000) / 1000
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** Movimiento en pantalla de un cuadro al siguiente, en px de un cuadro 720p del formato: desplazamiento + empuje. */
export function movimiento(c0, c1, horizontal) {
  const W = horizontal ? 1280 : 720, H = horizontal ? 720 : 1280, aspect = W / H
  const fwd = norm(sub(c1.look, c1.pos)), right = norm(cross(fwd, [0, 1, 0])), up = cross(right, fwd)
  const d = sub(c0.look, c1.pos), z = dot(d, fwd)
  const tv = Math.tan((c1.fov * Math.PI) / 360), th = tv * aspect
  const nx = z > 0.01 ? dot(d, right) / (z * th) : 9, ny = z > 0.01 ? dot(d, up) / (z * tv) : 9
  const desplazamiento = Math.hypot((nx * W) / 2, (ny * H) / 2)
  const escala = (Math.tan((c0.fov * Math.PI) / 360) / tv) * (Math.hypot(...sub(c0.look, c0.pos)) / Math.max(1e-6, Math.hypot(...sub(c1.look, c1.pos))))
  const empuje = (escala - 1) * 100 // % por cuadro (positivo = acercarse)
  const giro = Math.abs((c1.roll ?? 0) - (c0.roll ?? 0)) * (H / 2)
  return { desplazamiento, empuje, px: desplazamiento + (Math.abs(escala - 1) * H) / 2 + giro }
}

/** Audita el módulo de la historia ya cargado. Devuelve { errores, avisos, metricas, tomas }. */
export function auditarHistoria({ historia: h, voz }, { formato = 'vertical', cortes: cortesFijos = [] } = {}) {
  const errores = [], avisos = []
  const horizontal = formato === 'horizontal'
  const SHOTS = h.SHOTS ?? [], TOTAL = Number(h.TOTAL)
  for (const p of new Set(voz.AMBIGUAS ?? [])) avisos.push(`pal("${p}") cae en la PRIMERA vez que la voz lo dice y lo dice más de una vez: si era otra, usa pal("${p}", 2) o dos palabras seguidas.`)
  for (const p of new Set(voz.FALTAN ?? [])) errores.push(`story.ts pide la palabra «${p}» y la voz no la dice (pal() devolvería el cuadro 0).`)
  if (!SHOTS.length || !Number.isFinite(TOTAL)) { errores.push('story.ts tiene que exportar SHOTS y TOTAL.'); return { errores, avisos, metricas: {}, tomas: null } }
  if (typeof h.camAt !== 'function' || typeof h.dofAt !== 'function' || typeof h.layersAt !== 'function') errores.push('story.ts tiene que exportar camAt, dofAt y layersAt (como la plantilla).')

  // ── tomas ──
  SHOTS.forEach((s, i) => {
    if (s.id !== i + 1) errores.push(`La toma en la posición ${i + 1} tiene id ${s.id}: los id van 1, 2, 3… en orden (SHOTS[id - 1]).`)
    if (i === 0 && s.a !== 0) errores.push(`La primera toma empieza en el cuadro ${s.a}, no en 0.`)
    if (i > 0 && s.a !== SHOTS[i - 1].b) errores.push(`Entre la toma ${SHOTS[i - 1].id} (acaba en ${SHOTS[i - 1].b}) y la ${s.id} (empieza en ${s.a}) hay ${s.a > SHOTS[i - 1].b ? 'un hueco' : 'un solape'}.`)
    if (s.b <= s.a) errores.push(`La toma ${s.id} no dura nada (${s.a}–${s.b}): ¿alguna palabra de pal() no está en la voz?`)
    else if (s.b - s.a < 20) avisos.push(`La toma ${s.id} dura ${s.b - s.a} cuadros (< 0,7 s): se lee como un salto.`)
    if (!['day', 'golden'].includes(s.light)) avisos.push(`La toma ${s.id} tiene luz «${s.light}» (la plantilla trae day y golden).`)
  })
  // Fused videos: here the finished video leaves to another style, so a shot starts exactly there and nothing crossfades.
  for (const f of cortesFijos) {
    if (!SHOTS.some((s) => s.a === f)) {
      const w = (voz.PALABRAS ?? []).find((p) => Math.round(p.s * FPS) >= f)
      errores.push(`Una toma tiene que empezar en el cuadro ${f}${w ? ` (la palabra «${w.w}»)` : ''}: ahí el video pasa a otro estilo.`)
    } else if (typeof h.layersAt === 'function' && [f - 1, f].some((x) => h.layersAt(x).length > 1)) errores.push(`Quita el fundido (XFADE) del cuadro ${f}: ahí el video pasa a otro estilo.`)
  }
  const ultima = SHOTS.at(-1)
  if (ultima.b !== TOTAL) errores.push(`La última toma acaba en ${ultima.b} y el corto en TOTAL = ${TOTAL}.`)
  const vozCuadros = Math.ceil(Number(voz.DURACION_VOZ) * FPS)
  if (TOTAL < vozCuadros) errores.push(`El corto (${(TOTAL / FPS).toFixed(2)} s) corta la voz (${Number(voz.DURACION_VOZ).toFixed(2)} s): usa TOTAL = totalCon().`)
  else if (TOTAL > vozCuadros + 3 * FPS) avisos.push(`El corto sigue ${((TOTAL - vozCuadros) / FPS).toFixed(1)} s después de la voz (la referencia acaba en la última palabra).`)

  // ── cámara cuadro a cuadro ──
  const CAMS = h.CAMS ?? {}
  if (!h.CAMS) avisos.push('story.ts no exporta CAMS: no puedo revisar la duración de los glides (exporta la tabla como la plantilla).')
  const cortesPlaneados = new Set()
  for (const s of SHOTS) {
    const keys = CAMS[s.id]
    if (h.CAMS && !keys?.length) { errores.push(`La toma ${s.id} no tiene cámara (CAMS[${s.id}]).`); continue }
    for (const [k, key] of (keys ?? []).entries()) {
      if (key.cut) cortesPlaneados.add(key.f)
      if (k > 0 && !key.cut) {
        const dur = key.dur ?? 24
        if (dur < 18 || dur > 40) avisos.push(`Toma ${s.id}, cámara en ${key.f}: glide de ${dur} cuadros (la regla: 18–40; si es un salto grande, que sea corte).`)
      }
      if (k > 0 && key.f < (keys[k - 1].f)) errores.push(`Toma ${s.id}: las llaves de cámara no van en orden (${keys[k - 1].f} → ${key.f}).`)
    }
  }
  let quietoDesde = null, tramoQuieto = 0, holds = 0, pico = 0, picoEn = 0, cortes = 0, rollMax = 0, nan = 0
  const quietos = []
  let prev = null, prevId = null
  for (let f = 0; f < TOTAL; f++) {
    const s = SHOTS.find((x) => f >= x.a && f < x.b) ?? ultima
    let c
    try { c = h.camAt(s.id, f) } catch (e) { errores.push(`camAt(${s.id}, ${f}) falla: ${e.message}`); break }
    if (![...c.pos, ...c.look, c.fov, c.roll ?? 0].every(Number.isFinite)) { nan++; prev = null; continue }
    rollMax = Math.max(rollMax, Math.abs(c.roll ?? 0))
    if (prev && prevId === s.id) {
      const m = movimiento(prev, c, horizontal)
      const corte = cortesPlaneados.has(f) || m.desplazamiento > 120
      if (corte) cortes++
      else {
        if (m.px > pico) { pico = m.px; picoEn = f }
        const quieto = m.desplazamiento < 0.3 && Math.abs(m.empuje) < 0.1
        if (quieto) { if (quietoDesde === null) quietoDesde = f } else if (quietoDesde !== null) {
          const n = f - quietoDesde
          if (n >= 4) { holds++; quietos.push([quietoDesde, f - 1]) }
          tramoQuieto = Math.max(tramoQuieto, n)
          quietoDesde = null
        }
      }
    } else if (quietoDesde !== null) {
      const n = f - quietoDesde
      if (n >= 4) { holds++; quietos.push([quietoDesde, f - 1]) }
      quietoDesde = null
    }
    prev = c; prevId = s.id
  }
  if (quietoDesde !== null && TOTAL - quietoDesde >= 4) { holds++; quietos.push([quietoDesde, TOTAL - 1]) }
  if (nan) errores.push(`La cámara da valores no numéricos en ${nan} cuadros.`)
  for (const [a, b] of quietos.slice(0, 8)) errores.push(`Cámara quieta en los cuadros ${a}–${b} (${b - a + 1} cuadros): todo hold empuja 0,15–0,35 %/cuadro (pushK).`)
  if (pico > 25) avisos.push(`Pico de movimiento de ${pico.toFixed(1)} px/cuadro a 720p en el cuadro ${picoEn} (regla ≤ 25): alarga el glide o hazlo corte.`)
  if (rollMax > 0.14) avisos.push(`Roll de ${(rollMax * 57.3).toFixed(1)}° (la regla: 4–8°).`)

  // ── lente ──
  let conDof = 0, cMax = 0
  for (let f = 0; f < TOTAL; f++) { const d = h.dofAt(f); if (d.cInf > 0.5) conDof++; cMax = Math.max(cMax, d.cInf) }
  const parteDof = conDof / TOTAL
  if (parteDof < 0.15) avisos.push(`DOF solo en el ${Math.round(parteDof * 100)} % del tiempo (la referencia: ~1/3, en CU, MS e insertos).`)
  if (parteDof > 0.65) avisos.push(`DOF en el ${Math.round(parteDof * 100)} % del tiempo (la referencia: ~1/3; los planos generales van nítidos).`)
  if (cMax > 16.5) avisos.push(`cInf llega a ${cMax.toFixed(1)} px (máximo 15–16 en el gancho o un CU de río).`)

  // ── montaje ──
  const flash = Number(h.FLASH_AT)
  if (!Number.isFinite(flash) || flash <= 0) avisos.push('No hay FLASH_AT: la fórmula pone un flash blanco de 4 cuadros justo después del gancho.')
  else if (flash > Math.max(TOTAL * 0.35, 6 * FPS)) avisos.push(`El flash blanco está en el cuadro ${flash} (${Math.round((flash / TOTAL) * 100)} % del corto): va tras el gancho.`)
  const XF = h.XFADE ?? {}
  for (const [id, n] of Object.entries(XF)) {
    if (!SHOTS.some((s) => s.id === Number(id))) errores.push(`XFADE[${id}]: no hay toma ${id}.`)
    if (n < 4 || n > 10) avisos.push(`Fundido de ${n} cuadros en la toma ${id} (la referencia: 6–8).`)
  }
  const fg = Array.isArray(h.FOREGROUND) ? h.FOREGROUND : []
  const tomasConFg = new Set(fg.map((x) => SHOTS.find((s) => x.a >= s.a && x.a < s.b)?.id).filter(Boolean))
  if (SHOTS.length >= 4 && tomasConFg.size === 0) avisos.push('Ninguna toma tiene objetos en primer plano (FOREGROUND): la referencia los pone en ~1/3 de las tomas.')
  for (const x of fg) { const s = SHOTS.find((t) => x.a >= t.a && x.a < t.b); if (s && x.b > s.b) errores.push(`FOREGROUND «${x.kit}» (${x.a}–${x.b}) se sale de su toma ${s.id} (acaba en ${s.b}).`) }

  const kicks = (h.KICKS ?? []).map(([t0]) => { const f0 = Math.round(Number(t0) * FPS); return [f0, f0 + 8] })
  const xfade = Object.entries(XF).map(([id, n]) => { const s = SHOTS[Number(id) - 1]; return s ? [s.a - Math.floor(n / 2), s.a + Math.floor(n / 2)] : null }).filter(Boolean)
  const tomas = {
    shots: SHOTS.map((s) => ({ id: s.id, a: s.a, b: s.b, light: s.light })),
    xfade, flash: Number.isFinite(flash) && flash > 0 ? [flash, flash + 4] : undefined,
    planned: [...[...cortesPlaneados].map((f) => [f, f]), ...kicks]
  }
  const metricas = {
    duracion: r3(TOTAL / FPS), voz: r3(Number(voz.DURACION_VOZ)), tomas: SHOTS.length, tomaMedia: r3((TOTAL / SHOTS.length) / FPS),
    cortes, holdsQuietos: holds, tramoQuietoMax: tramoQuieto, picoPx: r3(pico), dofPorCiento: Math.round(parteDof * 100),
    rollMaxGrados: r3(rollMax * 57.3), primerPlano: tomasConFg.size, palabras: (voz.PALABRAS ?? []).length
  }
  return { errores, avisos, metricas, tomas }
}

// ── CLI ──
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const opt = { _: [] }
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a.startsWith('--')) { const k = a.slice(2); opt[k] = k === 'voz-estimada' ? true : args[++i] } else opt._.push(a)
  }
  if (!opt._[0]) { console.log('Uso: node comprobar-historia.mjs <carpeta-del-video> [--formato vertical|horizontal] [--voz-estimada] [--tomas tomas.json]'); process.exit(2) }
  const base = resolve(opt._[0])
  const formato = opt.formato === 'horizontal' ? 'horizontal' : 'vertical'
  const runtime = buscarRuntime()
  if (!runtime) { console.error('✘ Falta el runtime de video (npm run video:setup).'); process.exit(1) }
  const { words, total, estimada } = palabrasDe(base, { estimada: Boolean(opt['voz-estimada']) })
  const dir = join(base, 'out', 'comprobar-historia')
  await fs.mkdir(dir, { recursive: true })
  const { src } = await prepararCarpeta({ dir, fuente: join(base, 'cartoon'), formato, words, total, runtime: null })
  let mod
  try { mod = await cargarHistoria({ src, runtime }) } catch (e) { console.error(`✘ story.ts no compila:\n${e.message}`); process.exit(1) }
  const r = auditarHistoria(mod, { formato })
  const m = r.metricas
  console.log(`Historia (${formato}, voz ${estimada ? 'estimada' : 'real'}): ${m.tomas} tomas en ${m.duracion} s (voz ${m.voz} s), toma media ${m.tomaMedia} s, ${m.cortes} cortes, pico ${m.picoPx} px/cuadro, tramo quieto máx ${m.tramoQuietoMax} cuadros, DOF ${m.dofPorCiento} %, roll máx ${m.rollMaxGrados}°, ${m.primerPlano} tomas con primer plano.`)
  for (const e of r.errores) console.log(`✘ ${e}`)
  for (const a of r.avisos) console.log(`⚠ ${a}`)
  if (!r.errores.length) console.log('✔ Sin errores.')
  if (opt.tomas && r.tomas) { await fs.writeFile(resolve(opt.tomas), JSON.stringify(r.tomas, null, 1)); console.log(`tomas → ${resolve(opt.tomas)}`) }
  process.exit(r.errores.length ? 1 : 0)
}
