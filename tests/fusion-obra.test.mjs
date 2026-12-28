import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import { join } from 'node:path'
import { ffmpegBin } from '../resources/motor/medicion.mjs'
import { adaptadorDe, puedeCombinarse } from '../resources/motor/fusion/adaptadores/index.mjs'
import { obra } from '../resources/motor/fusion/adaptadores/obra.mjs'
import { buildAutorPrompt } from '../resources/motor/fusion/autoria.mjs'

const conDir = async (fn) => { const d = await fs.mkdtemp(join(os.tmpdir(), 'obra-')); try { await fn(d) } finally { await fs.rm(d, { recursive: true, force: true }) } }
const video = (d, fuente, cuadros) => execFileSync(ffmpegBin(), ['-v', 'error', '-y', '-f', 'lavfi', '-i', fuente, '-frames:v', String(cuadros), '-pix_fmt', 'yuv420p', join(d, 'imagen.mp4')])
const local = { cuadros: 90, fps: 30, total: 3 }

test('a style with its own engine keeps it and any other one uses the generic adapter', () => {
  assert.equal(adaptadorDe({ id: 'visual:x', motor: 'motion-flujo' }).id, 'motion-flujo')
  assert.equal(adaptadorDe({ id: 'cartoon-3d', motor: 'cartoon-3d' }).id, 'cartoon-3d')
  for (const motor of ['explicativo-3d', 'tutorial-web', 'video-propio', 'libre']) { assert.equal(adaptadorDe({ id: motor, motor }).id, 'obra'); assert.ok(puedeCombinarse({ id: motor, motor })) }
})

test('only a picture exact to the frame is accepted', () => conDir(async (d) => {
  await assert.rejects(obra.preparar({ carpeta: d, local, formato: 'vertical' }), /Falta imagen/)
  video(d, 'testsrc2=s=1080x1920:r=30', 88)
  await assert.rejects(obra.preparar({ carpeta: d, local, formato: 'vertical' }), /88 cuadros y deben ser 90/)
  video(d, 'testsrc2=s=1080x1920:r=30', 90)
  await assert.rejects(obra.preparar({ carpeta: d, local, formato: 'horizontal' }), /debe medir 1920×1080/)
  const p = await obra.preparar({ carpeta: d, local, formato: 'vertical' })
  assert.equal(p.comprobaciones.find((c) => c.id === 'imagen-viva').pasa, true)
  await fs.writeFile(join(d, 'eventos.json'), JSON.stringify([{ t: 1, tipo: 'corte' }, { t: 99, tipo: 'corte' }, { t: 1, tipo: 'raro' }]))
  const r = await obra.renderizar({ dir: d, preparado: p, local })
  assert.deepEqual(r.eventos.map((e) => [e.ancla, e.tipo]), [[1, 'corte']])
}))

test('a black or frozen picture goes back to its author', () => conDir(async (d) => {
  video(d, 'color=black:s=1080x1920:r=30', 90)
  const p = await obra.preparar({ carpeta: d, local, formato: 'vertical' })
  assert.match(p.comprobaciones[0].detalle.join(), /negro/)
}))

test('the author knows the recordings and where each take falls in the voice', () => {
  const encargo = { estilo: { nombre: 'Video Propio' }, tomas: [], total: 3, fps: 30, cuadros: 90, formato: 'vertical', cortesObligados: [], grabaciones: [{ path: '/g/toma.mov', duration: 30 }] }
  const p = buildAutorPrompt({ adaptador: obra, encargo, carpeta: '/c', motorDir: '/m', skillPath: '/s/SKILL.md', estilo: { motor: 'video-propio' } })
  assert.match(p, /toma\.mov/); assert.match(p, /enElVideo/); assert.match(p, /90 cuadros EXACTOS/); assert.match(p, /grabaciones del usuario/)
})
