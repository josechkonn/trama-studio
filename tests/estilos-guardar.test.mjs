import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { ffmpegBin } from '../resources/motor/medicion.mjs'
import { revisarImagen } from '../resources/motor/fusion/adaptadores/obra.mjs'
import { confirmarEstilo, proponerEstilo, verificarEstilo } from '../resources/motor/estilos/guardar.mjs'
import { revisarPaquete } from '../resources/motor/estilos/revision.mjs'
import { listarCatalogo } from '../resources/motor/estilos/catalogo.mjs'
import { registrarEstilos } from '../resources/motor/estilos/rutas.mjs'

const MANIFEST = { schemaVersion: 2, id: 'papel-vivo', nombre: 'Papel vivo', descripcion: 'Recortes de papel que se mueven.', motorBase: 'personalizado', version: '1.0.0', categoria: 'animacion', palabrasClave: ['papel'], identidad: { fondo: '#f4efe6', texto: '#1a1a1a', acento: '#d9482b', tipografia: 'Inter' }, ficha: { paraQue: 'contar historias cortas', domina: ['recortes'], evita: 'datos densos' }, etapas: [{ nombre: 'Video', listo: 'out/video.mp4', fase: 'video' }], fusion: true }
const SKILL = '---\nname: papel-vivo\ndescription: Recortes de papel.\n---\n# Papel vivo\nUsa voz-trama para la voz.\n## Formato\nVertical y horizontal.\n'
const clip = (ruta, s = 6) => execFileSync(ffmpegBin(), ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=s=270x480:r=30:d=${s}`, '-pix_fmt', 'yuv420p', ruta])
async function escribirBueno(d) {
  for (const n of ['scripts', 'referencias', 'recursos']) await fs.mkdir(join(d, n), { recursive: true })
  await fs.writeFile(join(d, 'manifest.json'), JSON.stringify(MANIFEST))
  await fs.writeFile(join(d, 'SKILL.md'), SKILL)
  await fs.writeFile(join(d, 'scripts', 'hacer.mjs'), "import fs from 'node:fs'\nimport { Img } from 'remotion'\n")
  await fs.writeFile(join(d, 'referencias', 'direccion.md'), '# Dirección\n')
  await fs.writeFile(join(d, 'mcps.json'), JSON.stringify({ version: 1, mcps: [{ id: 'voz-trama', tipo: 'trama', obligatorio: true }] }))
}
async function escenario(fn) {
  const raiz = await fs.mkdtemp(join(os.tmpdir(), 'guardar-'))
  const ws = join(raiz, 'ws'), proyecto = join(ws, 'research-projects', 'p1')
  try {
    await fs.mkdir(join(proyecto, 'libre-salida'), { recursive: true })
    await fs.mkdir(join(proyecto, 'src'))
    await fs.writeFile(join(proyecto, 'src', 'escena.mjs'), 'export const x = 1')
    await fs.writeFile(join(proyecto, 'herramientas-usadas.json'), JSON.stringify({ mcps: ['voz-trama'], skills: [], scripts: ['src/escena.mjs'] }))
    await fs.writeFile(join(proyecto, 'libre-salida', 'resultado.json'), JSON.stringify({ titulo: 'La historia del café' }))
    clip(join(proyecto, 'libre-salida', 'video.mp4'))
    await fn({ raiz, ws, proyecto, carpeta: join(proyecto, 'estilo-nuevo', 't1') })
  } finally { await fs.rm(raiz, { recursive: true, force: true }) }
}
const revisar = { modulosNode: new Set(['remotion', 'react']) }

test('a free chat becomes a complete draft with its scripts, tools and a real cover', () => escenario(async ({ ws, proyecto, carpeta }) => {
  let pedido = ''
  const r = await proponerEstilo({ proyecto, carpeta, revisar, conversacion: ['hazlo con recortes de papel'], escribir: async ({ carpeta: d, prompt }) => { pedido ||= prompt; await escribirBueno(d); await fs.writeFile(join(d, 'herramientas-usadas.json'), '{}') } })
  assert.match(pedido, /src\/escena\.mjs/); assert.match(pedido, /MCPs voz-trama/); assert.match(pedido, /recortes de papel/)
  assert.deepEqual(r.propuesta.scripts, ['scripts/hacer.mjs'])
  assert.deepEqual(r.propuesta.mcps, [{ id: 'voz-trama', externo: false }])
  assert.deepEqual(r.avisos, [])
  const m = await confirmarEstilo({ ws, carpeta, fuentes: r.fuentes, nombre: 'Mi papel', categoria: 'motion', ffmpeg: ffmpegBin(), revisar })
  const e = (await listarCatalogo(ws)).find((x) => x.ref === `paquete:${m.id}`)
  assert.equal(m.id, 'mi-papel'); assert.equal(e.estado, 'borrador'); assert.equal(e.categoria, 'motion'); assert.equal(e.muestras.length, 1); assert.equal(e.combinable, true)
  assert.equal(e.mcps[0].id, 'voz-trama')
  assert.ok(existsSync(join(e.carpeta, 'scripts', 'hacer.mjs'))); assert.ok(!existsSync(join(e.carpeta, 'herramientas-usadas.json'))); assert.ok(!existsSync(carpeta))
}))

test('a video made with Google Flow gives a style that says so and explains how to ask for its shots', () => escenario(async ({ proyecto, carpeta }) => {
  await fs.writeFile(join(proyecto, 'libre-salida', 'resultado.json'), JSON.stringify({ titulo: 'Luz', motor: 'Veo 3 en Google Flow + ffmpeg' }))
  const pedidos = []
  const r = await proponerEstilo({ proyecto, carpeta, revisar, escribir: async ({ carpeta: d, prompt }) => {
    pedidos.push(prompt)
    if (pedidos.length === 1) return escribirBueno(d)
    await fs.writeFile(join(d, 'manifest.json'), JSON.stringify({ ...MANIFEST, googleFlow: true }))
    await fs.writeFile(join(d, 'SKILL.md'), `${SKILL}## Planos\nPide cada plano a Google Flow.\n`)
  } })
  assert.equal(pedidos.length, 2)
  assert.match(pedidos[1], /Google Flow.*"googleFlow": true.*SKILL\.md/s)
  assert.deepEqual(r.avisos, [])
}))

test('saving twice with the same name never replaces the first style', () => escenario(async ({ ws, proyecto, carpeta }) => {
  const ids = []
  for (let i = 0; i < 2; i++) {
    const r = await proponerEstilo({ proyecto, carpeta, revisar, escribir: ({ carpeta: d }) => escribirBueno(d) })
    ids.push((await confirmarEstilo({ ws, carpeta, fuentes: r.fuentes, nombre: 'Papel', ffmpeg: ffmpegBin(), revisar })).id)
  }
  assert.deepEqual(ids, ['papel', 'papel-2'])
}))

test('a key left in the package blocks saving even after asking for corrections', () => escenario(async ({ ws, proyecto, carpeta }) => {
  let veces = 0
  await assert.rejects(proponerEstilo({ proyecto, carpeta, revisar, escribir: async ({ carpeta: d }) => { veces++; await escribirBueno(d); await fs.writeFile(join(d, 'scripts', 'red.mjs'), `const k = 'AI${'za'}${'x'.repeat(35)}'`) } }), /clave en scripts\/red\.mjs/)
  assert.equal(veces, 3)
  assert.equal((await fs.readdir(join(ws, 'estilos-usuario')).catch(() => [])).length, 0)
}))

test('the review finds personal folders, missing modules, undeclared tools and lost code', () => escenario(async ({ carpeta }) => {
  await escribirBueno(carpeta)
  await fs.rm(join(carpeta, 'mcps.json'))
  await fs.writeFile(join(carpeta, 'scripts', 'hacer.mjs'), "import x from 'paquete-raro'\nimport './otro.mjs'\nconst r = '/Users/ana/fotos/a.png'")
  const p = (await revisarPaquete(carpeta, revisar)).problemas.join('\n')
  assert.match(p, /paquete-raro/); assert.match(p, /\/Users\/ana/); assert.match(p, /voz-trama/)
  await fs.rm(join(carpeta, 'scripts'), { recursive: true })
  assert.match((await revisarPaquete(carpeta, { ...revisar, teniaCodigo: true })).problemas.join('\n'), /código propio/)
}))

test('only a good sample on another topic verifies the style; a bad one leaves a usable draft with the reason', () => escenario(async ({ raiz, ws, proyecto, carpeta }) => {
  const r = await proponerEstilo({ proyecto, carpeta, revisar, escribir: ({ carpeta: d }) => escribirBueno(d) })
  const { id } = await confirmarEstilo({ ws, carpeta, fuentes: r.fuentes, ffmpeg: ffmpegBin(), revisar })
  const comun = { ws, id, trabajo: join(raiz, 'muestra'), medir: revisarImagen, ffmpeg: ffmpegBin() }
  const mal = await verificarEstilo({ ...comun, producir: async ({ paqueteDir, brief }) => {
    assert.ok(!existsSync(join(paqueteDir, 'muestras'))); assert.match(brief, /La historia del café/)
    return { aprobado: false, video: join(proyecto, 'libre-salida', 'video.mp4'), motivo: 'El texto no se lee.' }
  } })
  assert.equal(mal.pasa, false); assert.equal(mal.motivo, 'El texto no se lee.')
  let e = (await listarCatalogo(ws)).find((x) => x.id === id)
  assert.equal(e.estado, 'borrador'); assert.equal(e.verificacion.motivo, 'El texto no se lee.')
  await verificarEstilo({ ...comun, producir: async () => ({ aprobado: true, video: join(proyecto, 'libre-salida', 'video.mp4') }) })
  e = (await listarCatalogo(ws)).find((x) => x.id === id)
  assert.equal(e.estado, 'verificado'); assert.deepEqual(e.muestras.map((m) => m.split(/[\\/]/).pop()), ['muestra.mp4'])
}))

test('the app follows the work, confirms it and can cancel it', () => escenario(async ({ raiz, ws, proyecto }) => {
  const app = express(); app.use(express.json())
  let soltar
  registrarEstilos(app, { raiz: () => ws, leerProyectos: async () => [], ffmpeg: ffmpegBin, dirMuestras: join(raiz, 'm'), almacenMcp: {}, guardar: { proyectoDe: () => proyecto, revisar: async () => revisar, escribir: async ({ carpeta, signal }) => { if (soltar) await new Promise((_, no) => signal.addEventListener('abort', () => no(new Error('cancelado')))); await escribirBueno(carpeta) } } })
  const srv = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)) })
  const pedir = async (ruta, method = 'GET', body) => (await fetch(`http://127.0.0.1:${srv.address().port}/api/estilos${ruta}`, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })).json()
  try {
    let { trabajo } = await pedir('/guardar', 'POST', { projectId: 'p1' })
    assert.equal((await pedir('/guardar', 'POST', { projectId: 'p1' })).trabajo.id, trabajo.id)
    while (trabajo.fase === 'trabajando') { await new Promise((r) => setTimeout(r, 30)); trabajo = (await pedir(`/trabajos/${trabajo.id}`)).trabajo }
    assert.equal(trabajo.fase, 'propuesta'); assert.equal(trabajo.propuesta.nombre, 'Papel vivo'); assert.equal(trabajo.fuentes, undefined)
    assert.equal((await pedir(`/guardar/${trabajo.id}/confirmar`, 'POST', { nombre: 'Papel' })).estilo.ref, 'paquete:papel')
    assert.equal((await pedir(`/guardar/${trabajo.id}/confirmar`, 'POST', { nombre: 'Papel' })).success, false)
    soltar = true
    const otro = (await pedir('/guardar', 'POST', { projectId: 'p1' })).trabajo
    assert.equal((await pedir(`/trabajos/${otro.id}`, 'DELETE')).trabajo.fase, 'cancelado')
    assert.ok(!existsSync(join(proyecto, 'estilo-nuevo', otro.id)))
  } finally { srv.close() }
}))
