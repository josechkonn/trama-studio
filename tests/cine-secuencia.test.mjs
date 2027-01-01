import test from 'node:test'
import assert from 'node:assert/strict'
import { revisarSecuencia, pasosDe, pendientesDe, costeDePasos, lineaDeTiempo } from '../resources/motor/cine/secuencia.mjs'

const plan = (extra = {}) => ({
  titulo: 'Rescate', look: 'underexposed 16 mm film', reparto: 'a man in an orange jacket',
  claves: [{ id: 'cae', descripcion: 'the man falls' }, { id: 'agarre', descripcion: 'the being holds him' }, { id: 'mar', descripcion: 'they fly' }, { id: 'orilla', descripcion: 'the shore' }],
  tomas: [
    { id: 'T1', desde: 'cae', tramos: [{ id: 'a', segundos: 3, hasta: 'agarre', prompt: 'he falls and is caught' }, { id: 'b', segundos: 3, hasta: 'mar', prompt: 'they dive' }] },
    { id: 'T2', desde: 'orilla', tramos: [{ id: 'c', segundos: 4, prompt: 'the being leaves' }] }
  ],
  eventos: [{ tramo: 'a', en: 1, tipo: 'impacto' }], ...extra
})
const sha = (id) => `sha-${id}`
const hechos = (p) => Object.fromEntries(pendientesDe(p, {}, sha).map((x) => [x.id, { firma: x.firma, archivo: `${x.id}.mp4` }]))

test('a clip starts on the last frame of the previous one; only a new shot starts on its own image', () => {
  const p = pasosDe(plan())
  assert.deepEqual(p.map((x) => [x.id, x.previo, x.desde, x.hasta]), [['a', null, 'cae', 'agarre'], ['b', 'a', null, 'mar'], ['c', null, 'orilla', null]])
})

test('a good plan passes and a broken one says what is wrong before spending', () => {
  assert.deepEqual(revisarSecuencia(plan()).errores, [])
  const mal = (cambio, re) => { const p = plan(); cambio(p); assert.match(revisarSecuencia(p).errores.join('\n'), re) }
  mal((p) => { p.tomas = [] }, /toma/)
  mal((p) => { delete p.tomas[0].desde }, /T1.*desde/)
  mal((p) => { p.tomas[0].tramos[0].hasta = 'nada' }, /«nada»/)
  mal((p) => { p.tomas[0].tramos[1].desde = 'mar' }, /último cuadro/)
  mal((p) => { p.tomas[0].tramos[0].segundos = 12 }, /3 a 10/)
  mal((p) => { p.tomas[1].tramos[0].id = 'a' }, /repetido/)
  mal((p) => { p.tomas[0].tramos[0].id = '../x' }, /letras/)
  mal((p) => { p.eventos[0].tramo = 'z' }, /evento/)
  mal((p) => { p.tomas[0].tramos[0].prompt = '' }, /prompt/)
  assert.match(revisarSecuencia(null).errores.join(), /secuencia\.json/)
})

test('Omni is the default and Veo only makes free shots', () => {
  assert.equal(pasosDe(plan())[0].modelo, 'Omni 1.2 Flash')
  const p = plan()
  p.tomas[1] = { id: 'T2', tramos: [{ id: 'c', segundos: 8, prompt: 'a stormy sea', modelo: 'veo' }] }
  assert.deepEqual(revisarSecuencia(p).errores, [])
  assert.match(pasosDe(p)[2].modelo, /^Veo/)
  p.tomas[0].tramos[0].modelo = 'veo'
  assert.match(revisarSecuencia(p).errores.join(), /Veo/)
})

test('a change redoes that clip and the ones that continue from it, nothing else', () => {
  const ya = hechos(plan())
  assert.deepEqual(pendientesDe(plan(), ya, sha), [])
  const p = plan(); p.tomas[0].tramos[0].prompt = 'another action'
  assert.deepEqual(pendientesDe(p, ya, sha).map((x) => x.id), ['a', 'b'])
  const q = plan(); q.tomas[0].tramos[1].version = 2
  assert.deepEqual(pendientesDe(q, ya, sha).map((x) => x.id), ['b'])
  assert.deepEqual(pendientesDe(plan(), ya, (id) => (id === 'orilla' ? 'new' : sha(id))).map((x) => x.id), ['c'])
  const m = plan({ eventos: [] }); m.tomas[0].tramos[0].usar = [0.5, 2.5]
  assert.deepEqual(pendientesDe(m, ya, sha), [], 'the edit alone costs nothing')
})

test('the price is the one of Flow', () => {
  assert.equal(costeDePasos(pasosDe(plan())), 30)
  const p = plan(); p.tomas[1] = { id: 'T2', tramos: [{ id: 'c', segundos: 8, prompt: 'sea', modelo: 'veo' }] }
  assert.equal(costeDePasos(pasosDe(p)), 28)
})

test('the timeline joins a take without repeating its frame, speeds the settle up and places cuts and events', () => {
  const l = lineaDeTiempo(plan(), () => 96)
  const [a, b, c] = l.tramos
  assert.equal(a.t0, 0)
  assert.deepEqual(a.rangos, [[0, 71, 1], [72, 95, 2]])
  assert.deepEqual(b.rangos, [[2, 13, 2], [14, 95, 1]])
  assert.deepEqual(c.rangos, [[0, 95, 1]])
  assert.equal(b.t0, a.cuadros / 24)
  assert.deepEqual(l.cortes, [c.t0])
  assert.deepEqual(l.eventos, [{ tipo: 'impacto', t: 1 }])
  assert.equal(l.total, (a.cuadros + b.cuadros + c.cuadros) / 24)
  const p = plan(); p.tomas[0].tramos[0].ritmo = 'natural'; p.tomas[0].tramos[0].usar = [0.5, 3]; p.eventos[0].en = 1.5
  const n = lineaDeTiempo(p, () => 96)
  assert.deepEqual(n.tramos[0].rangos, [[12, 71, 1]])
  assert.equal(n.eventos[0].t, 1)
})

test('look, music and effects are checked, and changing them costs nothing', () => {
  const bueno = plan({ musica: 'ninguna', acabado: { estilo: 'noir', grano: 0, camara: 2 }, eventos: [{ tramo: 'b', en: 1, tipo: 'aire' }] })
  assert.deepEqual(revisarSecuencia(bueno).errores, [])
  assert.deepEqual(pendientesDe(bueno, hechos(plan()), sha), [])
  for (const [x, re] of [[{ musica: 'reggaeton' }, /musica/], [{ acabado: { estilo: 'vhs' } }, /acabado\.estilo/], [{ acabado: { grano: 9 } }, /grano/]]) assert.match(revisarSecuencia(plan(x)).errores.join(), re)
})

test('a film where every clip is a new take is pointed out: the norm is to continue', () => {
  const suelta = (id) => ({ id, desde: 'k1', tramos: [{ id: `x${id}`, segundos: 3, prompt: 'runs' }] })
  assert.match(revisarSecuencia(plan({ tomas: [suelta('T1'), suelta('T2')], eventos: [] })).avisos.join(), /ningún clip continúa/i)
  assert.doesNotMatch(revisarSecuencia(plan()).avisos.join(), /ningún clip continúa/i)
})

test('the hold around a join is skipped by how much the picture moves, and a real movement is left alone', () => {
  // Omni reaches the end pose early and freezes there; the next clip starts from rest.
  const mueve = { a: [...Array(60).fill(4), ...Array(35).fill(0.3)], b: [...Array(12).fill(0.4), ...Array(83).fill(4)], c: Array(95).fill(0.4) }
  const l = lineaDeTiempo(plan(), () => 96, (id) => mueve[id]), [a, b, c] = l.tramos
  const vistos = (t) => t.rangos.flatMap(([x, y, paso]) => Array.from({ length: Math.floor((y - x) / paso) + 1 }, (_, i) => x + i * paso))
  assert.deepEqual(vistos(a).slice(0, 60), Array.from({ length: 60 }, (_, i) => i), 'what moves plays as it came')
  assert.ok(vistos(a).length <= 73, `${vistos(a).length}`); assert.ok(vistos(b).filter((f) => f < 14).length <= 5)
  assert.equal(vistos(b)[0], 2); assert.equal(vistos(a).at(-1) >= 93, true)
  assert.equal(c.cuadros, 96, 'a still shot that joins nothing is not touched')
  assert.equal(a.cuadros, vistos(a).length)
  const con = (ritmo) => { const p = plan(); p.tomas[0].tramos[0].ritmo = ritmo; return lineaDeTiempo(p, () => 96, (id) => mueve[id]).tramos[0].cuadros }
  assert.equal(con('natural'), a.cuadros, 'an old plan does not keep the freeze'); assert.equal(con('pausa'), 96, 'a hold asked on purpose stays')
  const vivo = lineaDeTiempo(plan(), () => 96, () => Array(95).fill(4))
  assert.deepEqual(vivo.tramos.map((t) => t.cuadros), [96, 94, 96], 'without a hold nothing is skipped')
})

test('a cut that the model made inside a clip is found and placed in the film', () => {
  const con = (i, v) => { const m = Array(95).fill(3); m[i] = v; return m }
  const l = lineaDeTiempo(plan(), () => 96, (id) => (id === 'b' ? con(50, 40) : Array(95).fill(3)))
  assert.equal(l.saltos.length, 1); assert.equal(l.saltos[0].tramo, 'b')
  assert.ok(Math.abs(l.saltos[0].t - (l.tramos[1].t0 + 49 / 24)) < 0.001, `${l.saltos[0].t}`)
  assert.deepEqual(lineaDeTiempo(plan(), () => 96, () => con(50, 7)).saltos, [], 'a fast gesture is not a cut')
})

test('a moment can be covered with a whip on request, for free, and it is not reported as a jump', () => {
  const p = plan(); p.tomas[0].tramos[1].tapar = [2]
  assert.deepEqual(revisarSecuencia(p).errores, [])
  assert.deepEqual(pendientesDe(p, hechos(plan()), sha), [])
  const l = lineaDeTiempo(p, () => 96, () => Array(95).fill(3))
  assert.deepEqual(l.saltos, [{ tramo: 'b', t: l.tramos[1].t0 + 46 / 24, pedido: true }])
  p.tomas[0].tramos[1].tapar = [9]
  assert.match(revisarSecuencia(p).errores.join(), /tapar/)
})

test('framing, slow motion and the wide format are direction: checked, and free', () => {
  const p = plan({ acabado: { barras: true, destellos: 1 }, eventos: [{ tramo: 'c', en: 3, tipo: 'relampago' }, { tramo: 'b', en: 1, tipo: 'latido' }] })
  p.tomas[0].tramos[0].encuadre = [{ en: 0, zoom: 1 }, { en: 2, zoom: 1.3, x: 0.4, y: 0.4 }]; p.tomas[1].tramos[0].lento = [1, 2]
  assert.deepEqual(revisarSecuencia(p).errores, []); assert.deepEqual(pendientesDe(p, hechos(plan()), sha), [])
  const antes = lineaDeTiempo(plan(), () => 96), l = lineaDeTiempo(p, () => 96), c = l.tramos[2]
  assert.equal(c.cuadros, 96 + 24, 'one second at half speed lasts two')
  assert.equal(l.eventos.find((e) => e.tipo === 'relampago').t, c.t0 + 4, 'what comes after the slow part moves with it')
  assert.equal(l.tramos[0].cuadros, antes.tramos[0].cuadros)
  assert.deepEqual(l.encuadres.map((e) => [e.toma, e.zoom, e.x, e.y]), [['T1', 1, 0.5, 0.5], ['T1', 1.3, 0.4, 0.4]])
  const mal = (f, re) => { const q = plan(); f(q); assert.match(revisarSecuencia(q).errores.join(), re) }
  mal((q) => { q.tomas[0].tramos[0].encuadre = [{ en: 0, zoom: 3 }] }, /encuadre/)
  mal((q) => { q.tomas[0].tramos[0].lento = [2, 1] }, /lento/)
  mal((q) => { q.acabado = { barras: 'si' } }, /barras/)
})

test('the set is written once for the whole film, and only a film that has it pays for changing it', () => {
  assert.match(revisarSecuencia(plan()).avisos.join(), /decorado/)
  const p = plan({ decorado: 'one lamp post on the left, a white railing with three bars' })
  assert.doesNotMatch(revisarSecuencia(p).avisos.join(), /decorado/)
  assert.equal(pendientesDe(p, hechos(plan()), sha).length, 3)
  assert.deepEqual(pendientesDe(p, hechos(p), sha), [])
  const q = plan(); q.tomas[0].decorado = 'a deck'; q.tomas[1].decorado = 'a beach'
  assert.doesNotMatch(revisarSecuencia(q).avisos.join(), /decorado/)
  delete q.tomas[1].decorado
  assert.deepEqual(pendientesDe(q, hechos(plan()), sha).map((x) => x.id), ['a', 'b'], 'another place is not paid again')
})

test('a blink takes a stretch out, walking is timed on the film, and a forced key is warned about', () => {
  const p = plan(), n = 96
  const base = lineaDeTiempo(p, () => n)
  const t = structuredClone(p); t.tomas[0].tramos[0].parpadeo = [[1, 1.5]]; t.tomas[0].tramos[0].paso = [0, 1]
  const l = lineaDeTiempo(t, () => n)
  assert.ok(Math.abs(base.total - l.total - 0.5) < 0.06, `${base.total} ${l.total}`)
  assert.ok(Math.abs(l.parpadeos[0] - 1) < 0.06); assert.deepEqual(l.pasos.map((x) => x.map(Math.round)), [[0, 1]])
  assert.deepEqual(base.parpadeos, []); assert.deepEqual(base.pasos, [])
  t.tomas[0].tramos[0].paso = [3, 1]; t.tomas[0].tramos[0].parpadeo = [[0, 99]]
  assert.match(revisarSecuencia(t).errores.join(), /«paso»[\s\S]*«parpadeo»/)
  const forzado = structuredClone(p); forzado.tomas[0].tramos[0].hasta = forzado.claves[0].id
  assert.match(revisarSecuencia(forzado).avisos.join(), /«hasta»/)
})

test('a joined take is not a cut, and a blink is reported as an interruption', () => {
  const tomas = (extra) => [{ id: 'T1', desde: 'cae', tramos: [{ id: 'a', segundos: 3, usar: [0, 2], prompt: 'x', encuadre: [{ en: 0, zoom: 1 }] }] }, { id: 'T2', desde: 'agarre', unida: true, tramos: [{ id: 'giro', segundos: 3, hasta: 'orilla', prompt: 'turns' }] }, { id: 'T3', desde: 'orilla', ...extra, tramos: [{ id: 'c', segundos: 4, prompt: 'y', encuadre: [{ en: 3, zoom: 1.2 }] }] }]
  const p = (extra) => plan({ tomas: tomas(extra) }), avisos = (x) => revisarSecuencia(p(x)).avisos.filter((a) => /corte|parpadeo|hasta»|continúa al anterior/.test(a))
  assert.deepEqual(revisarSecuencia(p({ unida: true })).errores, []); assert.deepEqual(avisos({ unida: true }), [])
  assert.match(avisos({ parpadeo: true }).join(), /interrumpe la toma/)
  // A blink can also go over a join: nothing of the picture is lost and it falls in the middle of the overlap.
  const encima = p({ unida: true, parpadeo: true }), tapada = lineaDeTiempo(encima, () => 96, () => null, (id) => (id === 'giro' ? 8 : 0)), sigue = tapada.tramos.find((x) => x.id === 'c')
  assert.deepEqual(revisarSecuencia(encima).errores, []); assert.match(avisos({ unida: true, parpadeo: true }).join(), /interrumpe la toma/)
  assert.equal(sigue.corte, false); assert.ok(Math.abs(tapada.parpadeos[0] - (sigue.t0 + 4 / 24)) < 0.001)
  const l = lineaDeTiempo(p({ unida: true }), () => 72)
  assert.deepEqual(l.cortes, []); assert.deepEqual(l.tramos.map((t) => t.plano), ['T1', 'T1', 'T1']); assert.deepEqual(l.encuadres.map((e) => e.toma), ['T1', 'T1'])
  // The frame that both clips share plays once.
  assert.deepEqual(l.tramos.slice(1).map((t) => t.rangos), [[[1, 71, 1]], [[1, 71, 1]]])
  // What is already paid is not paid again for joining it.
  const firmas = (x) => pendientesDe(p(x), {}, sha).map((c) => c.firma); assert.deepEqual(firmas({ unida: true }), firmas({}))
})

test('a whole scene in one clip: reference pictures instead of a first frame, up to 15 s, and priced as Flow does', () => {
  const p = (extra = {}, tramo = {}) => plan({ eventos: [], tomas: [{ id: 'T1', referencias: ['cae', 'agarre', 'mar'], ...extra, tramos: [{ id: 'todo', segundos: 15, prompt: 'the whole scene', ...tramo }] }] })
  assert.deepEqual(revisarSecuencia(p()).errores, [])
  assert.deepEqual(pasosDe(p())[0].referencias, ['cae', 'agarre', 'mar'])
  assert.equal(costeDePasos(pasosDe(p())), 60); assert.equal(costeDePasos(pasosDe(p({}, { segundos: 10 }))), 30)
  const mal = (x, re) => assert.match(revisarSecuencia(x).errores.join(), re)
  mal(p({ desde: 'cae' }), /referencias/); mal(p({ referencias: ['cae'] }), /referencias/); mal(p({ referencias: ['cae', 'nada'] }), /«nada»/); mal(p({}, { hasta: 'mar' }), /referencias/); mal(p({}, { segundos: 16 }), /15/)
  mal(plan({ tomas: [{ id: 'T1', desde: 'cae', tramos: [{ id: 'a', segundos: 12, hasta: 'mar', prompt: 'x' }] }] }), /3 a 10/)
  // Another reference picture is another clip.
  assert.notEqual(pendientesDe(p(), {}, sha)[0].firma, pendientesDe(p({ referencias: ['cae', 'agarre', 'orilla'] }), {}, sha)[0].firma)
})

test('several stretches of a clip can play at half speed', () => {
  const p = plan({ eventos: [], tomas: [{ id: 'T1', desde: 'cae', tramos: [{ id: 'a', segundos: 10, usar: [2, 10], lento: [[2, 4], [8, 10]], prompt: 'x' }] }], voces: [{ tramo: 'a', en: 5, texto: 'Hola.', quien: 'off' }] })
  assert.deepEqual(revisarSecuencia(p).errores, [])
  const l = lineaDeTiempo(p, () => 240)
  assert.equal(l.total, 12); assert.equal(l.voces[0].t, 5)
  p.tomas[0].tramos[0].lento = [[8, 10], [2, 4]]; assert.match(revisarSecuencia(p).errores.join(), /lento/)
})
