import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dibujarGuia, promptDeClave } from '../resources/motor/cine/claves.mjs'
import { crearManejadorCine } from '../resources/motor/cine/mcp.mjs'
import { buildCinePrompt, buildEdicionCinePrompt } from '../resources/motor/cine/prompt.mjs'
import { pasosDe, pendientesDe, revisarSecuencia } from '../resources/motor/cine/secuencia.mjs'
import { promptDe } from '../resources/motor/cine/montaje.mjs'
import { CAPAS } from '../resources/motor/luz.mjs'
import { buscarNavegador } from '../resources/motor/plataforma.mjs'
import { buscarRuntime } from '../resources/motor/cartoon/proyecto.mjs'

const raiz = fileURLToPath(new URL('..', import.meta.url))
const tramo = (id, lugar, manos, prompt) => ({ id, segundos: 6, prompt, direccion: { lugar, cambia: `algo nuevo en ${id}`, manos } })
const plan = () => ({
  look: 'film', reparto: 'a man', decorado: 'a snow house with a yellow ball', musica: 'ninguna', iluminacion: { contraste: 'alto', ...Object.fromEntries(CAPAS.map(([k]) => [k, 'one lamp'])) }, claves: [{ id: 'k', descripcion: 'a door' }],
  direccion: { historia: 'Vuelve, pero está dolido, y al final se lo lleva', mirada: 'primera-persona', lugares: ['entrada', 'sala', 'salida'], siembra: [{ objeto: 'yellow ball', aparece: 'puerta', vuelve: 'juego' }],
    logica: [{ objeto: 'yellow ball', origen: 'by the door since the start', mueve: 'the hands', porque: 'to play with him' }], sinSonido: 'Alguien vuelve y se lo lleva' },
  tomas: [{ id: 'T1', desde: 'k', tramos: [
    tramo('puerta', 'entrada', 'la derecha empuja la puerta', 'The right hand pushes the door open'),
    tramo('juego', 'sala', 'las dos reciben la pelota', 'Both hands receive the yellow ball'),
    tramo('sale', 'salida', 'no: lo mira irse', 'The view walks out into the snow')
  ] }]
})
const avisos = (cambio) => { const p = plan(); cambio?.(p); const r = revisarSecuencia(p); assert.deepEqual(r.errores, []); return r.avisos.join('\n') }
const errores = (cambio) => { const p = plan(); cambio(p); return revisarSecuencia(p).errores.join('\n') }

test('a directed film passes clean and its direction is free', () => {
  assert.equal(avisos(), '')
  const sin = plan(); delete sin.direccion; for (const t of sin.tomas[0].tramos) delete t.direccion
  assert.deepEqual(pendientesDe(sin).map((p) => p.firma), pendientesDe(plan()).map((p) => p.firma))
})

test('a film written before direction existed still works, and is told what is missing', () => {
  assert.match(avisos((p) => { delete p.direccion; for (const t of p.tomas[0].tramos) delete t.direccion }), /Falta «direccion»/)
})

test('a flat scene is noticed before it is paid', () => {
  assert.match(avisos((p) => { p.direccion.lugares = ['sala']; for (const t of p.tomas[0].tramos) t.direccion.lugar = 'sala' }), /un solo lugar/)
  assert.match(avisos((p) => { p.tomas[0].tramos[1].direccion.manos = 'no: mira'; }), /manos se ven en 1 de 3/)
  assert.match(avisos((p) => { p.tomas[0].tramos[0].prompt = 'The door opens' }), /«puerta».*no.*prompt/)
  assert.match(avisos((p) => { p.direccion.siembra = [] }), /siembra/)
  assert.doesNotMatch(avisos((p) => { p.direccion.mirada = 'testigo'; for (const t of p.tomas[0].tramos) delete t.direccion.manos }), /manos/)
})

test('direction that does not match the film is an error', () => {
  assert.match(errores((p) => { delete p.tomas[0].tramos[1].direccion.cambia }), /juego.*cambia/)
  assert.match(errores((p) => { p.tomas[0].tramos[1].direccion.lugar = 'luna' }), /«luna»/)
  assert.match(errores((p) => { delete p.tomas[0].tramos[2].direccion.manos }), /sale.*manos/)
  assert.match(errores((p) => { p.direccion.siembra[0].vuelve = 'nada' }), /siembra/)
  assert.match(errores((p) => { p.direccion.siembra = [{ objeto: 'ball', aparece: 'juego', vuelve: 'puerta' }] }), /siembra/)
  assert.match(errores((p) => { p.direccion.mirada = 'dron' }), /mirada/)
  assert.match(errores((p) => { p.direccion = 'bonita' }), /direccion/)
})

test('both prompts send the AI to the direction skill, which exists and ships with the style', () => {
  const skillPath = join(raiz, 'resources', 'skills', 'video-cine-secuencia', 'SKILL.md'), ruta = join(raiz, 'resources', 'skills', 'direccion-cine', 'SKILL.md')
  assert.ok(existsSync(ruta))
  assert.ok(buildCinePrompt({ instrucciones: '', direccionIA: '', skillPath, topic: 'x', format: 'vertical', durationSeconds: 30, cwd: raiz }).includes(ruta))
  assert.ok(buildEdicionCinePrompt({ instrucciones: '', skillPath, notas: ['x'] }).includes(ruta))
  assert.ok(JSON.parse(readFileSync(join(raiz, 'resources', 'estilos-nativos', 'cine-secuencia', 'manifest.json'), 'utf8')).skills.includes('direccion-cine'))
})

const carpeta = (t) => { const dir = mkdtempSync(join(tmpdir(), 'direccion-')); t.after(() => rmSync(dir, { recursive: true, force: true })); mkdirSync(join(dir, 'cine', 'guias'), { recursive: true }); mkdirSync(join(dir, 'cine', 'claves')); return dir }

test('the review reads the scene back beat by beat', async (t) => {
  const dir = carpeta(t); writeFileSync(join(dir, 'cine', 'secuencia.json'), JSON.stringify(plan())); writeFileSync(join(dir, 'cine', 'claves', 'k.png'), 'x')
  assert.match(await crearManejadorCine({ url: '', proyecto: dir }).call('revisar_secuencia'), /puerta.*entrada.*algo nuevo en puerta.*empuja la puerta/)
})

test('a guide can put the hands of the viewer in the picture, within reach', { skip: !buscarNavegador() || !buscarRuntime() }, async (t) => {
  const dir = carpeta(t), guia = join(dir, 'cine', 'guias', 'k.js')
  const escribe = (m) => writeFileSync(guia, `export default ({ suelo, manos, encuadrar }) => { suelo(); ${m}; encuadrar({ desde: [0, 1.6, 0], hacia: [0, 1.2, -3], lente: 24 }) }`)
  escribe(''); const vacia = readFileSync(await dibujarGuia({ carpeta: dir, clave: 'k', formato: 'vertical' }))
  escribe("manos({ derecha: { en: [0.7, 0.7], gesto: 'alcanza' }, izquierda: { en: [0.3, 0.75], gesto: 'ofrece' } })")
  assert.notDeepEqual(readFileSync(await dibujarGuia({ carpeta: dir, clave: 'k', formato: 'vertical' })), vacia)
  escribe("manos({ derecha: { en: [0.7, 0.7], lejos: 2 } })")
  await assert.rejects(dibujarGuia({ carpeta: dir, clave: 'k', formato: 'vertical' }), /0\.75/)
  escribe("manos({ derecha: { gesto: 'vuela' } })")
  await assert.rejects(dibujarGuia({ carpeta: dir, clave: 'k', formato: 'vertical' }), /gesto/)
})

test('a guide is never saved empty when the graphics card drops it: it is drawn again without the card', { skip: !buscarNavegador() || !buscarRuntime() }, async (t) => {
  const dir = carpeta(t), png = join(dir, 'cine', 'guias', 'k.png')
  const pierde = (cuando) => writeFileSync(join(dir, 'cine', 'guias', 'k.js'), `export default ({ suelo, manos, encuadrar }) => {
    const gl = document.querySelector('canvas').getContext('webgl2'), tarjeta = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    if (${cuando}) gl.getExtension('WEBGL_lose_context').loseContext()
    suelo(); manos({ derecha: { en: [0.7, 0.7], gesto: 'alcanza' } }); encuadrar({ desde: [0, 1.6, 0], hacia: [0, 1.2, -3], lente: 24 }) }`)
  const dibujar = () => dibujarGuia({ carpeta: dir, clave: 'k', formato: 'vertical' })
  pierde('true'); await assert.rejects(dibujar(), /tarjeta gráfica/); assert.ok(!existsSync(png), 'no empty guide is left')
  // At this size an empty picture takes 23 KB; the hand alone takes it well over 30.
  pierde("!/SwiftShader/.test(tarjeta)"); assert.ok(readFileSync(await dibujar()).length > 30_000)
})

test('a known character without the real look of its place is warned about; each kind has its limit', () => {
  const o = (tipo, i = 0) => ({ quien: `x${i}`, imagen: `x${i}.png`, ...(tipo ? { tipo } : {}) })
  const ver = (originales) => revisarSecuencia({ ...plan(), originales })
  assert.match(ver([o()]).avisos.join(), /lugar[\s\S]*buscar_imagenes/)
  assert.doesNotMatch(ver([o(), o('lugar', 1)]).avisos.join(), /buscar_imagenes/)
  assert.doesNotMatch(ver([o(), o('', 1), o('', 2), o('lugar', 3), o('lugar', 4), o('objeto', 5)]).errores.join(), /originales/)
  assert.match(ver([o('lugar'), o('lugar', 1), o('objeto', 2), o('objeto', 3)]).errores.join(), /originales/)
  assert.match(ver([o('planeta')]).errores.join(), /originales/)
})

test('every object that moves says where it comes from, who moves it and why', () => {
  const logica = [{ objeto: 'yellow ball', origen: 'on the floor since the first frame', mueve: 'the right hand', porque: 'to call him' }]
  const completa = (p) => { p.direccion.logica = logica; p.direccion.sinSonido = 'Alguien vuelve y él lo perdona' }
  assert.doesNotMatch(avisos(completa), /logica|sinSonido/)
  assert.match(avisos((p) => { completa(p); delete p.direccion.logica }), /Falta «direccion\.logica»/)
  assert.match(avisos((p) => { completa(p); delete p.direccion.sinSonido }), /sinSonido/)
  for (const mala of [{}, [{ objeto: 'ball' }], [{ ...logica[0], porque: ' ' }]]) assert.match(errores((p) => { completa(p); p.direccion.logica = mala }), /direccion\.logica/)
})

test('pictures and clips are asked to look filmed, with living eyes and a set that stays put', () => {
  const p = plan(), clave = promptDeClave({ plan: p, clave: 'k', referencias: 0, originales: [{ quien: 'the Puffle', imagen: 'a.png' }], formato: 'vertical' })
  assert.match(clave, /real camera/); assert.match(clave, /wet/); assert.doesNotMatch(clave, /glossy animal eyes/)
  const clip = promptDe(p, pasosDe(p)[0])
  assert.match(clip, /real camera/); assert.match(clip, /fixed to the ground/)
})
