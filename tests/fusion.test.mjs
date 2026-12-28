import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import { join } from 'node:path'
import { ADELANTO, FPS, aMaestro, agruparTramos, crearLinea, lineaDeEstilo } from '../resources/motor/fusion/linea.mjs'
import { asignar, repartir } from '../resources/motor/fusion/reparto.mjs'
import { resolverComun, resolverMcps } from '../resources/motor/fusion/conflictos.mjs'
import { eventosComunes, grafoDeUnion } from '../resources/motor/fusion/ensamblado.mjs'
import { agruparPalabras, documentoAss } from '../resources/motor/fusion/subtitulos.mjs'
import { carpetaDeEstilo, producirFusion } from '../resources/motor/fusion/orquestador.mjs'
import { anclarPartitura, normalizarPartitura } from '../resources/motor/flujo/partitura.mjs'

const TEXTOS = ['La primera toma abre fuerte.', 'Despues llega otra idea nueva.', 'Aqui vuelve aquel mundo conocido.', 'Finalmente cerramos juntos este viaje.']
const tomas = TEXTOS.map((texto, i) => ({ id: `t${i}`, escenaId: i < 2 ? 'e1' : 'e2', texto }))
let reloj = 0.2
const words = TEXTOS.flatMap((t) => { reloj += 0.3; return t.split(' ').map((w) => { const start = reloj; reloj += 0.37; return { text: w, start, end: reloj - 0.04 } }) })
const total = reloj + 0.1
const linea = () => crearLinea({ tomas, words, total })
const alterno = tomas.map((t, i) => ({ tomaId: t.id, estiloId: i % 2 ? 'b' : 'a' }))

test('the master timeline covers the voice with whole frames and no gaps', () => {
  const l = linea()
  assert.equal(l.tomas[0].inicio, 0)
  assert.equal(l.tomas.at(-1).fin, l.cuadros)
  assert.equal(l.cuadros, Math.ceil((total + 0.6) * FPS))
  l.tomas.slice(1).forEach((t, i) => assert.equal(t.inicio, l.tomas[i].fin))
  const llega = words.find((w) => w.text === 'Aqui')
  assert.equal(l.tomas[2].inicio, Math.round(llega.start * FPS) - ADELANTO)
})

test('takes of the same style in a row make a single span', () => {
  const tramos = agruparTramos(linea(), tomas.map((t, i) => ({ tomaId: t.id, estiloId: i < 3 ? 'a' : 'b' })))
  assert.deepEqual(tramos.map((t) => t.tomas), [['t0', 't1', 't2'], ['t3']])
  assert.throws(() => agruparTramos(linea(), [{ tomaId: 't0', estiloId: 'a' }]), /t1.*no tiene estilo/)
})

test('each style gets every one of its words once, on a clock that starts at zero', () => {
  const l = linea(), tramos = agruparTramos(l, alterno)
  const a = lineaDeEstilo(l, tramos, 'a'), b = lineaDeEstilo(l, tramos, 'b')
  assert.equal(a.words.length + b.words.length, words.length)
  assert.equal(a.cuadros + b.cuadros, l.cuadros)
  assert.equal(a.words[0].text, 'La')
  assert.deepEqual(a.cortes, [a.partes[1].local.inicio])
  for (const x of [a, b]) for (const w of x.words) assert.ok(w.start >= 0 && w.end <= x.total + 1e-3 && w.end > w.start)
  assert.equal(lineaDeEstilo(l, tramos, 'otro'), null)
})

test('a moment of a style goes back to its place in the finished video', () => {
  const l = linea(), tramos = agruparTramos(l, alterno), a = lineaDeEstilo(l, tramos, 'a')
  const local = a.words.find((w) => w.text === 'Aqui'), maestra = words.find((w) => w.text === 'Aqui')
  assert.ok(Math.abs(aMaestro(a.partes, local.start) - maestra.start) < 0.01)
  assert.equal(aMaestro(a.partes, a.total + 5), null)
})

const estilos = [{ id: 'a', nombre: 'A' }, { id: 'b', nombre: 'B', capacidades: ['personajes'] }]

test('what the user asked survives a new plan and beats the AI', () => {
  const uno = repartir({ tomas, estilos, propuesta: tomas.map((t) => ({ tomaId: t.id, estiloId: 'a' })) }).reparto
  const pedido = asignar(uno, { tomaId: 't2', estiloId: 'b' })
  const { reparto, avisos } = repartir({ tomas, estilos, previo: pedido, propuesta: tomas.map((t) => ({ tomaId: t.id, estiloId: 'a', motivo: 'ritmo' })) })
  assert.deepEqual(reparto.map((r) => [r.estiloId, r.origen]), [['a', 'ia'], ['a', 'ia'], ['b', 'usuario'], ['a', 'ia']])
  assert.deepEqual(avisos, [])
})

test('a take choice beats a scene choice, and a scene choice covers its takes', () => {
  const previo = [{ escenaId: 'e1', estiloId: 'b', origen: 'usuario' }, { tomaId: 't1', escenaId: 'e1', estiloId: 'a', origen: 'usuario' }]
  assert.deepEqual(repartir({ tomas, estilos, previo }).reparto.map((r) => r.estiloId), ['b', 'a', 'a', 'a'])
  assert.throws(() => asignar(alterno, { tomaId: 'nada', estiloId: 'a' }), /No existe/)
})

test('a take never falls to a style that cannot make it, and the change is told', () => {
  const con = tomas.map((t, i) => (i === 1 ? { ...t, requiere: ['personajes'] } : t))
  const r = repartir({ tomas: con, estilos, previo: [{ tomaId: 't1', estiloId: 'a', origen: 'usuario' }] })
  assert.equal(r.reparto[1].estiloId, 'b')
  assert.match(r.avisos[0].mensaje, /Pediste A.*personajes/)
  assert.throws(() => repartir({ tomas: [{ id: 'x', requiere: ['volar'] }], estilos }), /Ningún estilo activo/)
})

test('MCP servers: equal ones are shared, different ones are kept apart', () => {
  const r = resolverMcps([
    { estiloId: 'a', servidores: { voz: { command: 'v', args: ['1'] }, mapas: { command: 'm', env: { X: '1' } } } },
    { estiloId: 'b', servidores: { voz: { args: ['1'], command: 'v' }, mapas: { command: 'otro' } } }
  ])
  assert.deepEqual(Object.keys(r.servidores).sort(), ['a__mapas', 'b__mapas', 'voz'])
  assert.deepEqual(r.porEstilo.b, { voz: 'voz', mapas: 'b__mapas' })
  assert.equal(r.conflictos.length, 1)
})

test('the main style decides what is common unless the project says otherwise', () => {
  const e = [{ id: 'a', comun: { subtitulos: { color: '#ffffff' } } }, { id: 'b', comun: { subtitulos: { color: '#000000' } } }]
  assert.deepEqual(resolverComun({ estilos: e }).subtitulos, { color: '#ffffff' })
  assert.equal(resolverComun({ estilos: e }).conflictos[0].recurso, 'subtitulos')
  assert.deepEqual(resolverComun({ estilos: e, proyecto: { subtitulos: { activo: false } } }).subtitulos, { activo: false })
})

test('the join trims exact frames in the order of the video', () => {
  const g = grafoDeUnion([{ entrada: 0, inicio: 0, fin: 40 }, { entrada: 1, inicio: 0, fin: 25 }], { ancho: 1080, alto: 1920, fps: 30, conSubtitulos: true })
  assert.match(g, /\[0:v\]trim=start_frame=0:end_frame=40/)
  assert.match(g, /\[p0\]\[p1\]concat=n=2:v=1:a=0,ass=subtitulos\.ass/)
})

test('sounds of a style are translated to the main style', () => {
  const ev = [{ ancla: 2, tipo: 'llegada', estiloId: 'motion-flujo' }, { ancla: 1, tipo: 'corte', estiloId: 'motion-flujo' }, { ancla: 3, tipo: 'cadena', estiloId: 'cartoon-3d' }]
  assert.deepEqual(eventosComunes(ev, 'cartoon-3d').map((e) => e.tipo), ['golpe', 'cadena'])
})

test('subtitles never overlap and break at the end of a sentence', () => {
  const grupos = agruparPalabras(words)
  assert.ok(grupos.every((g) => g.length <= 4 && g.slice(0, -1).every((w) => !w.text.endsWith('.'))))
  const doc = documentoAss([{ text: '{\\b1}hola', start: 0, end: 0.5 }], { ancho: 1080, alto: 1920, total: 1, look: {} })
  assert.match(doc, /b1hola/)
  assert.doesNotMatch(doc, /\{\\b1\}/)
})

test('Flujo cuts exactly on the frame where the video goes to another style', () => {
  const { partitura } = normalizarPartitura({
    paleta: { fondo: '#000000', texto: '#ffffff', acento: '#ff0000' },
    escenas: TEXTOS.map((locucion, i) => ({ locucion, elementos: [{ id: `x${i}`, tipo: 'texto', texto: 'x', x: 0.5, y: 0.5, entra: { t: 0 } }], ...(i < 3 ? { transicion: { tipo: 'fundido' } } : {}) }))
  }, { formato: 'vertical' })
  const corte = linea().tomas[2].inicio
  const r = anclarPartitura(partitura, words, total, { cortes: [corte] })
  const p = r.partitura ?? r
  assert.equal(Math.ceil(p.escenas[1].fin * FPS), corte)
  assert.equal(p.escenas[1].transicion.tipo, 'corte')
  assert.equal(p.escenas[0].transicion.tipo, 'fundido')
  assert.throws(() => anclarPartitura(partitura, words, total, { cortes: [corte + 25] }), /cambiar de escena/)
})

test('the orchestrator prepares every style before rendering any and records what happened', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'fusion-'))
  try {
    const pasos = []
    const falso = (id) => ({
      id, scripts: [`${id}.mjs`], skill: `video-${id}`,
      preparar: async ({ local }) => { pasos.push(`prep ${id} ${local.cuadros}`); return { comprobaciones: [{ id: 'guion', pasa: true }] } },
      renderizar: async ({ local }) => { pasos.push(`render ${id}`); return { video: `${id}.mp4`, cuadros: local.cuadros, eventos: [{ ancla: local.words[0].start, tipo: 'golpe' }], comprobaciones: [] } }
    })
    let recibidos
    const opts = {
      dir, linea: linea(), reparto: alterno.map((r) => ({ ...r, origen: 'ia', motivo: 'm' })), estilos: [{ id: 'a', carpeta: dir, version: '1.2.0' }, { id: 'b', carpeta: dir }],
      ensamblar: { unirImagen: async () => {}, ponerSonido: async ({ eventos }) => { recibidos = eventos; return {} } }
    }
    await producirFusion({ ...opts, adaptadores: new Map([['a', falso('a')], ['b', falso('b')]]) })
    assert.deepEqual(pasos.map((p) => p.split(' ').slice(0, 2).join(' ')), ['prep a', 'prep b', 'render a', 'render b'])
    assert.ok(Math.abs(recibidos[1].ancla - words.find((w) => w.text === 'Despues').start) < 0.01)
    const registro = JSON.parse(await fs.readFile(join(dir, 'procedencia.json'), 'utf8'))
    assert.equal(registro.tramos.length, 4)
    assert.deepEqual(registro.tramos[0].estilo, { id: 'a', version: '1.2.0' })
    assert.deepEqual(registro.tramos[1].scripts, ['b.mjs'])
    assert.notEqual(carpetaDeEstilo(dir, 'a'), carpetaDeEstilo(dir, 'b'))

    pasos.length = 0
    const roto = { ...falso('b'), preparar: async () => { throw new Error('falta la partitura') } }
    await assert.rejects(producirFusion({ ...opts, adaptadores: new Map([['a', falso('a')], ['b', roto]]) }), /b: falta la partitura/)
    assert.ok(!pasos.some((p) => p.startsWith('render')))
    await assert.rejects(producirFusion({ ...opts, adaptadores: new Map([['a', falso('a')]]) }), /todavía no se puede combinar/)
  } finally { await fs.rm(dir, { recursive: true, force: true }) }
})
