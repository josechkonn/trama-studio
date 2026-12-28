import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { ffmpegBin } from '../resources/motor/medicion.mjs'
import { avisarComo } from '../resources/motor/fusion/orquestador.mjs'
import { buildAutorPrompt } from '../resources/motor/fusion/autoria.mjs'
import { crearFusion, esFusion, estilosDelCambio } from '../resources/motor/fusion/produccion.mjs'
import { buildGuionFusionPrompt } from '../resources/motor/fusion/prompt-guion.mjs'
import { soloReparto } from '../resources/motor/fusion/tomas.mjs'
import { ADAPTADORES } from '../resources/motor/fusion/adaptadores/index.mjs'
import { crearRegistro } from '../resources/motor/estilos/registro.mjs'

const TEXTOS = ['La primera toma abre fuerte.', 'Despues llega otra idea nueva.', 'Aqui vuelve aquel mundo conocido.']
let reloj = 0.1
const words = TEXTOS.flatMap((t) => { reloj += 0.3; return t.split(' ').map((w) => { const start = reloj; reloj += 0.3; return { text: w, start, end: reloj - 0.03 } }) })
const guionEscenas = TEXTOS.map((locucion, i) => ({ numero: i + 1, nombre: `E${i + 1}`, locucion, direccionVisual: `visual ${i + 1}`, estilo: i === 1 ? 'b' : 'a', motivoEstilo: 'porque sí' }))
const estilos = [{ ref: 'a', id: 'a', nombre: 'Alfa', motor: 'a', version: '1.0.0', clase: 'fabrica', comun: {} }, { ref: 'b', id: 'b', nombre: 'Beta', motor: 'b', version: '1.0.0', clase: 'fabrica', comun: {} }]

async function mesa(cambios = {}) {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'fusion-'))
  const audio = join(dir, 'voz.wav')
  execFileSync(ffmpegBin(), ['-v', 'error', '-y', '-f', 'lavfi', '-i', `sine=d=${reloj + 0.2}`, audio])
  const escritos = [], transcritos = []
  const falso = (id) => ({
    id, fuente: 'obra.json', instrucciones: () => `INSTRUCCIONES DE ${id}`,
    preparar: async ({ carpeta }) => { const o = JSON.parse(await fs.readFile(join(carpeta, 'obra.json'), 'utf8')); if (o.rota) throw new Error('la obra está rota'); return { comprobaciones: [] } }
  })
  const fusion = crearFusion({
    dirFor: () => join(dir, 'video'), motorDir: '/motor', runtime: () => ({}), transcribe: async () => { transcritos.push(1); return words },
    resolver: async (b) => ({ estilos: estilos.filter((e) => b.estilos.some((x) => x.id === e.ref)), faltan: b.estilos.filter((x) => !estilos.some((e) => e.ref === x.id)).map((x) => x.id) }),
    promptBase: async () => ({ skillPath: '/skill/SKILL.md' }), adaptadores: new Map([['a', falso('a')], ['b', falso('b')]]),
    escribir: async ({ estilo, prompt, carpeta, onEvent }) => {
      escritos.push({ id: estilo.id, prompt })
      onEvent({ type: 'tool_start', tool: { id: 'x1', name: 'Bash', input: { command: 'node /motor/a.mjs' } } })
      await fs.writeFile(join(carpeta, 'obra.json'), JSON.stringify({ n: escritos.length }))
    }, ...cambios
  })
  const body = { projectId: 'p', audioPath: audio, title: 'T', format: 'vertical', estilos: [{ id: 'a' }, { id: 'b' }], guionEscenas }
  return { dir, fusion, body, escritos, transcritos, fin: () => fs.rm(dir, { recursive: true, force: true }) }
}

test('each author writes only its takes and an unchanged video asks no AI again', async () => {
  const m = await mesa()
  try {
    const eventos = []
    const { manifest } = await m.fusion.prepare(m.body, { onEvent: (e) => eventos.push(e) })
    assert.deepEqual(m.escritos.map((e) => e.id).sort(), ['a', 'b'])
    const a = m.escritos.find((e) => e.id === 'a').prompt
    assert.ok(a.includes(TEXTOS[0]) && a.includes(TEXTOS[2]) && a.includes('INSTRUCCIONES DE a') && a.includes('Corte seco obligado'))
    assert.ok(!a.includes('INSTRUCCIONES DE b'))
    assert.equal(manifest.production.status, 'ready')
    assert.equal(manifest.style, 'fusion')
    assert.equal(manifest.scenes.length, 3)
    assert.deepEqual(manifest.reparto.map((r) => r.estiloId), ['a', 'b', 'a'])
    assert.deepEqual(manifest.estilos[0].uso.scripts, ['/motor/a.mjs'])
    assert.deepEqual(eventos.filter((e) => e.tool?.name.includes('Bash')).map((e) => e.tool.id).sort(), ['a:x1', 'b:x1'])

    m.escritos.length = 0
    await m.fusion.prepare(m.body)
    assert.deepEqual(m.escritos, [])
    assert.equal(m.transcritos.length, 1)
  } finally { await m.fin() }
})

test('a change goes only to the author of the scene it names', async () => {
  const m = await mesa()
  try {
    await m.fusion.prepare(m.body)
    m.escritos.length = 0
    await m.fusion.prepare({ ...m.body, regenerate: true, steeredNotes: ['La escena 2 más rápida'] })
    assert.deepEqual(m.escritos.map((e) => e.id), ['b'])
    assert.ok(m.escritos[0].prompt.includes('La escena 2 más rápida'))
  } finally { await m.fin() }
})

test('a rejected delivery goes back with its reason and never becomes another style', async () => {
  const prompts = []
  const m = await mesa({ escribir: async ({ estilo, prompt, carpeta }) => { if (estilo.id === 'b') prompts.push(prompt); await fs.writeFile(join(carpeta, 'obra.json'), JSON.stringify({ rota: estilo.id === 'b' })) } })
  try {
    await assert.rejects(m.fusion.prepare(m.body), /Beta no pudo terminar sus tomas: la obra está rota/)
    assert.ok(prompts[1].includes('la obra está rota'))
    assert.ok(!existsSync(join(m.dir, 'video', 'manifest.json')))
  } finally { await m.fin() }
})

test('when one style cannot finish, the others stop and the reason is the one that failed', async () => {
  let parado = false
  const m = await mesa({ escribir: async ({ estilo, carpeta, signal }) => {
    if (estilo.id === 'b') return fs.writeFile(join(carpeta, 'obra.json'), JSON.stringify({ rota: true }))
    await new Promise((ok, mal) => { const t = setTimeout(ok, 8000); signal.addEventListener('abort', () => { clearTimeout(t); parado = true; mal(new Error('parado')) }) })
  } })
  try {
    await assert.rejects(m.fusion.prepare(m.body), /Beta no pudo terminar/)
    assert.ok(parado)
  } finally { await m.fin() }
})

test('missing styles, missing voice and simultaneous runs are explained', async () => {
  const m = await mesa()
  try {
    await assert.rejects(m.fusion.prepare({ ...m.body, estilos: [{ id: 'a' }, { id: 'zeta' }] }), /Ya no existe el estilo «zeta»/)
    await assert.rejects(m.fusion.prepare({ ...m.body, audioPath: 'voz.wav' }), /ruta absoluta/)
    const uno = m.fusion.prepare(m.body)
    await assert.rejects(m.fusion.prepare(m.body), /operación en curso/)
    await uno
  } finally { await m.fin() }
})

test('one style keeps its own path; the fusion starts at two', () => {
  assert.equal(esFusion({}), false)
  assert.equal(esFusion({ estilos: [{ id: 'a' }] }), false)
  assert.equal(esFusion({ estilos: [{ id: 'a' }, { id: 'b' }] }), true)
})

test('a note without scenes or styles reaches everybody', () => {
  const reparto = [{ tomaId: 'e1', escenaId: 'e1', estiloId: 'a' }, { tomaId: 'e2', escenaId: 'e2', estiloId: 'b' }]
  const con = (n) => [...estilosDelCambio(n, { estilos, reparto, escenas: guionEscenas })]
  assert.deepEqual(con('más ritmo'), ['a', 'b'])
  assert.deepEqual(con('el gancho más grande'), ['a'])
  assert.deepEqual(con('lo de Beta más oscuro'), ['b'])
})

test('only messages that just assign styles skip the AI', () => {
  assert.equal(soloReparto('Pon la escena 2 en Beta, por favor', estilos), true)
  assert.equal(soloReparto('la escena 2 en Beta y cambia el texto para hablar del precio nuevo', estilos), false)
})

test('the script prompt lists the active styles and keeps what the user chose', () => {
  const p = buildGuionFusionPrompt({ topic: 'x', format: 'vertical', durationSeconds: 30, selectedVoice: 'Fola', cwd: '/c', estilos: estilos.map((e) => ({ ...e, descripcion: 'd' })), reparto: [{ tomaId: 'e2', estiloId: 'b', origen: 'usuario' }] })
  assert.match(p, /Alfa.*ESTILO PRINCIPAL/)
  assert.match(p, /e2 → Beta/)
})

test('every combinable engine explains to its author what to deliver', () => {
  const encargo = { estilo: { nombre: 'X' }, tomas: [], total: 5, fps: 30, formato: 'vertical', cortesObligados: [] }
  for (const a of new Set(ADAPTADORES.values())) {
    assert.ok(a.fuente)
    assert.ok(buildAutorPrompt({ adaptador: a, encargo, carpeta: '/c', motorDir: '/m', skillPath: '/s/SKILL.md' }).includes('/m/'))
  }
})

test('progress of one style is its share of the whole video', () => {
  const vistos = []
  const send = avisarComo((e) => vistos.push(e), { id: 'b', nombre: 'Beta' }, { desde: 0.5, parte: 0.5 })
  send({ type: 'progress', stage: 'render', progress: 0.5 }); send({ type: 'progress', stage: 'mezcla', progress: 1 }); send({ type: 'done' }); send({ type: 'tool_complete', toolId: 't' })
  assert.deepEqual(vistos.map((e) => e.progress ?? e.toolId), [0.75, 'b:t'])
})

test('the record keeps what was really used', () => {
  const r = crearRegistro({ servidores: ['sonido-trama'] })
  r.ver({ type: 'tool_start', tool: { id: '1', name: 'mcp__navegador-trama__abrir' } })
  r.ver({ type: 'tool_start', tool: { id: '2', name: 'sonido-trama.buscar' } })
  r.ver({ type: 'tool_start', tool: { id: '3', name: 'Read', input: { file_path: '/x/skills/video-flujo/SKILL.md' } } })
  r.ver({ type: 'tool_start', tool: { id: '4', name: 'Read', input: { file_path: '/x/leido.mjs' } } })
  r.ver({ type: 'tool_start', tool: { id: '5', name: 'Bash', input: { command: 'node a/b.mjs x && python3 c.py' } } })
  assert.deepEqual(r.resumen(), { mcps: ['navegador-trama', 'sonido-trama'], skills: ['video-flujo'], scripts: ['a/b.mjs', 'c.py'] })
})
