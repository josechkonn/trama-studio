import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pasosDe } from '../resources/motor/cine/secuencia.mjs'
import { anotarPresupuesto, promptDe, aplicarCambioCine, crearCine, estadoDeCine, filtroDeImagen, generarClips, medirMovimiento, pistasDeClips, prepararLento } from '../resources/motor/cine/montaje.mjs'
import { ajusteDe, igualarColor, inerciaDe, velocidadDe, solapesDe } from '../resources/motor/cine/igualar.mjs'
import { PROPIOS, componer, efectosPropios, respiros } from '../resources/motor/cine/sonido.mjs'
import { resolverBinario } from '../resources/motor/plataforma.mjs'

const ff = (...a) => execFileSync(resolverBinario('ffmpeg'), ['-v', 'error', '-y', ...a])
const plan = {
  titulo: 'Prueba', look: 'film', reparto: 'nobody', claves: ['k1', 'k2', 'k3'].map((id) => ({ id, descripcion: id })),
  tomas: [{ id: 'T1', desde: 'k1', tramos: [{ id: 'a', segundos: 3, hasta: 'k2', prompt: 'one' }, { id: 'b', segundos: 3, prompt: 'two' }] }, { id: 'T2', desde: 'k3', camara: 'quieta', tramos: [{ id: 'c', segundos: 3, prompt: 'three' }] }],
  eventos: [{ tramo: 'a', en: 1.5, tipo: 'impacto' }]
}
function proyecto(t) {
  const dir = mkdtempSync(join(tmpdir(), 'cine-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, 'cine', 'claves'), { recursive: true }); mkdirSync(join(dir, 'recursos', 'omni'), { recursive: true })
  writeFileSync(join(dir, 'cine', 'secuencia.json'), JSON.stringify(plan))
  for (const [i, k] of ['k1', 'k2', 'k3'].entries()) ff('-f', 'lavfi', '-i', `testsrc2=s=320x180,hue=h=${i * 90}`, '-frames:v', '1', join(dir, 'cine', 'claves', `${k}.png`))
  return dir
}
/** Stands in for Flow: a clip that opens on the frame it was given. */
const flujo = (dir, pedidos, falla) => async (p) => {
  if (p.nombre.startsWith(`${falla}_`)) throw new Error('rechazado')
  pedidos.push(p)
  const archivo = join('recursos', 'omni', `${p.nombre}.mp4`)
  ff('-loop', '1', '-t', '3', '-i', join(dir, p.primerCuadro), '-f', 'lavfi', '-t', '3', '-i', 'sine=f=300', '-vf', 'fps=24,scale=320:180,format=yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', join(dir, archivo))
  return { archivo, creditos: 9 }
}

test('each clip gets the real last frame of the previous one, and a new take gets its own image', async (t) => {
  const dir = proyecto(t), pedidos = []
  await anotarPresupuesto(dir, 27)
  const avisos = await generarClips({ carpeta: dir, estado: await estadoDeCine(dir), pedirClip: flujo(dir, pedidos) })
  assert.deepEqual(pedidos.map((p) => [p.primerCuadro, p.ultimoCuadro]), [[join('cine', 'claves', 'k1.png'), join('cine', 'claves', 'k2.png')], [join('cine', 'cuadros', 'a_fin.png'), undefined], [join('cine', 'claves', 'k3.png'), undefined]])
  assert.ok(existsSync(join(dir, 'cine', 'cuadros', 'a_fin.png')))
  assert.deepEqual(avisos, [])
  assert.deepEqual((await estadoDeCine(dir)).pendientes, [], 'nothing is paid twice')
  assert.equal(JSON.parse(readFileSync(join(dir, 'cine', 'presupuesto.json'))).creditos, 0)
})

test('nothing is spent above the figure the user approved', async (t) => {
  const dir = proyecto(t), pedidos = []
  await assert.rejects(generarClips({ carpeta: dir, estado: await estadoDeCine(dir), pedirClip: flujo(dir, pedidos) }), /27 créditos.*aprobaste 0/)
  await anotarPresupuesto(dir, 26)
  await assert.rejects(generarClips({ carpeta: dir, estado: await estadoDeCine(dir), pedirClip: flujo(dir, pedidos) }), /No gasté nada/)
  assert.equal(pedidos.length, 0)
})

test('a clip that fails keeps the ones already paid', async (t) => {
  const dir = proyecto(t)
  await anotarPresupuesto(dir, 27)
  await assert.rejects(generarClips({ carpeta: dir, estado: await estadoDeCine(dir), pedirClip: flujo(dir, [], 'b') }), /rechazado/)
  const e = await estadoDeCine(dir)
  assert.deepEqual(e.pendientes.map((p) => p.id), ['b', 'c']); assert.equal(e.creditos, 18)
})

test('a missing key image is said before spending', async (t) => {
  const dir = proyecto(t)
  rmSync(join(dir, 'cine', 'claves', 'k2.png'))
  assert.match((await estadoDeCine(dir)).errores.join(), /«k2»/)
})

test('the finished film has the right size, length and loudness', { timeout: 120_000 }, async (t) => {
  const dir = proyecto(t), salida = join(dir, 'video')
  await anotarPresupuesto(dir, 27)
  const cine = crearCine({ dirFor: () => salida, motorDir: resolve('resources/motor') })
  const { manifest } = await cine.prepare({ projectId: 'x', researchPath: dir, format: 'vertical' })
  const r = await cine.producir({ dir: salida, manifest, send: () => {}, cancelado: () => false, pedirClip: flujo(dir, []) })
  assert.deepEqual([r.width, r.height, r.fps], [1080, 1920, 24])
  assert.ok(Math.abs(r.loudness.lufs + 14) <= 0.7, `${r.loudness.lufs}`)
  assert.ok(r.loudness.truePeak <= -0.5, `peak ${r.loudness.truePeak}`)
  const nivel = (a, d) => Number(/mean_volume: (-?[\d.]+)/.exec(spawnSync(resolverBinario('ffmpeg'), ['-ss', String(a), '-t', String(d), '-i', r.videoPath, '-af', 'volumedetect', '-vn', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)[1])
  const golpe = 1.5, antes = nivel(golpe - 0.2, 0.15), despues = nivel(golpe, 0.3)
  assert.ok(despues - antes > 4, `${antes} -> ${despues}`)
  for (const f of [r.videoPath, r.portadaPath, r.hojaPath]) assert.ok(existsSync(f), f)
})

test('the score lasts what the film lasts and holds its breath before the hit', () => {
  const total = 8, b = componer({ total, eventos: [{ t: 4, tipo: 'impacto' }], cortes: [6] })
  assert.equal((b.length - 44) / 4 / 48000, total)
  const fuerza = (a, z) => { let s = 0, n = 0; for (let i = Math.round(a * 48000); i < z * 48000; i++, n++) s += b.readInt16LE(44 + i * 4) ** 2; return Math.sqrt(s / n) }
  assert.ok(fuerza(4, 4.5) > fuerza(3.95, 3.99) * 2)
  for (const otro of [{ total: 5 }, { total: 5, animo: 'sereno' }, { total: 3, eventos: [{ t: 1.2, tipo: 'impacto' }] }]) assert.ok(componer(otro).length > 44)
})

test('the breath is kept for the big hits, and the low end does not mark every cut', () => {
  assert.deepEqual(respiros([{ t: 1, tipo: 'impacto' }, { t: 4, tipo: 'impacto' }, { t: 6, tipo: 'impacto' }, { t: 9, tipo: 'golpe' }, { t: 10, tipo: 'impacto' }]), [4, 10])
  const solo = componer({ total: 6, cortes: [1, 2, 5], musica: false })
  const en = (t) => { let m = 0; for (let i = Math.round(t * 48000); i < (t + 0.1) * 48000; i++) m = Math.max(m, Math.abs(solo.readInt16LE(44 + i * 4))); return m }
  assert.ok(en(1) > 8000 && en(5) > 8000); assert.ok(en(2) < en(1) / 2)
})

for (const extra of [{ musica: 'ninguna', acabado: { estilo: 'noir', grano: 0 } }, { musica: 'biblioteca', acabado: { estilo: 'limpio', vineta: 0 }, fundido: false }, { acabado: { estilo: 'calido', camara: 2 } }]) {
  test(`the film can be finished as ${JSON.stringify(extra)}`, { timeout: 120_000 }, async (t) => {
    const dir = proyecto(t), salida = join(dir, 'video')
    writeFileSync(join(dir, 'cine', 'secuencia.json'), JSON.stringify({ ...plan, ...extra, eventos: [{ tramo: 'a', en: 2, tipo: 'impacto' }, { tramo: 'b', en: 1, tipo: 'aire' }, { tramo: 'c', en: 1.5, tipo: 'subida' }] }))
    if (extra.musica === 'biblioteca') {
      assert.match((await estadoDeCine(dir)).errores.join(), /falta elegir la pista/)
      mkdirSync(join(dir, 'sonido')); ff('-f', 'lavfi', '-t', '4', '-i', 'sine=f=200', join(dir, 'sonido', 'x.wav'))
      writeFileSync(join(dir, 'sonido', 'plan.json'), JSON.stringify({ musica: { usar: true, motivo: 'asked', archivo: 'sonido/x.wav', inicio: 1 } }))
    }
    await anotarPresupuesto(dir, 27)
    const cine = crearCine({ dirFor: () => salida, motorDir: resolve('resources/motor') })
    const { manifest } = await cine.prepare({ projectId: 'x', researchPath: dir })
    const r = await cine.producir({ dir: salida, manifest, send: () => {}, cancelado: () => false, pedirClip: flujo(dir, []) })
    assert.ok(Math.abs(r.loudness.lufs + 14) <= 1, `${r.loudness.lufs}`)
  })
}

test('the finish keeps a grey picture grey and fills the frame', () => {
  const linea = { tramos: [{ id: 'a', toma: 'T', rangos: [[0, 23, 1]], cuadros: 24, t0: 0 }], total: 1, cortes: [], eventos: [] }
  for (const estilo of ['pelicula', 'limpio', 'noir']) {
    const crudo = execFileSync(resolverBinario('ffmpeg'), ['-v', 'error', '-f', 'lavfi', '-i', 'color=gray:s=1280x720:r=24:d=1,format=yuv420p', '-filter_complex', filtroDeImagen({ acabado: { estilo, vineta: 0, barras: false }, fundido: false }, linea, { luz: 90 }) + ';[v]scale=16:9:flags=area,format=rgb24[o]', '-map', '[o]', '-frames:v', '1', '-f', 'rawvideo', '-'])
    for (let i = 0; i < crudo.length; i += 3) {
      const [r, g, b] = crudo.subarray(i, i + 3)
      assert.ok(g > 90 && g < 180 && Math.max(r, g, b) - Math.min(r, g, b) < 16, `${estilo} pixel ${i / 3}: ${r},${g},${b}`)
    }
  }
})

test('preparing asks for the figure before any credit, and only a yes that covers it goes on', async (t) => {
  const dir = proyecto(t), cine = crearCine({ dirFor: () => join(dir, 'video'), motorDir: resolve('resources/motor'), flow: () => null })
  const pedir = (creditosAprobados) => cine.prepare({ projectId: 'p', researchPath: dir, creditosAprobados })
  assert.deepEqual((await pedir()).necesitaAprobacion, { creditos: 27, clips: 3 })
  assert.deepEqual((await pedir(26)).necesitaAprobacion, { creditos: 27, clips: 3 })
  assert.ok(!existsSync(join(dir, 'cine', 'presupuesto.json')))
  assert.equal((await pedir(27)).manifest.style, 'cine-secuencia')
  assert.equal(JSON.parse(readFileSync(join(dir, 'cine', 'presupuesto.json'))).creditos, 27)
})

test('an edit that breaks the sequence is undone', async (t) => {
  const dir = proyecto(t), ruta = join(dir, 'cine', 'secuencia.json')
  await assert.rejects(aplicarCambioCine({ carpeta: dir, editar: async () => writeFileSync(ruta, '{"tomas":[]}') }), /lo deshice/)
  assert.deepEqual(JSON.parse(readFileSync(ruta)), plan)
  await aplicarCambioCine({ carpeta: dir, editar: async () => writeFileSync(ruta, JSON.stringify({ ...plan, musica: 'ninguna' })) })
  assert.equal(JSON.parse(readFileSync(ruta)).musica, 'ninguna'); assert.ok(!existsSync(join(dir, '.cine-antes')))
})

test('the motion of a clip is measured frame by frame', async (t) => {
  const dir = proyecto(t), f = join(dir, 'm.mp4')
  ff('-f', 'lavfi', '-t', '1', '-i', 'color=black:s=320x180:r=24', '-f', 'lavfi', '-t', '1', '-i', 'color=white:s=320x180:r=24', '-filter_complex', 'concat', f)
  const m = await medirMovimiento(f)
  assert.equal(m.length, 47); assert.ok(m[23] > 150, `${m[23]}`); assert.ok(m[5] < 1)
})

test('the sound of a take runs over its joins instead of dipping', () => {
  const linea = { total: 6, tramos: [{ toma: 'T1', corte: false, rangos: [[0, 71, 1]], cuadros: 72, t0: 0 }, { toma: 'T1', corte: false, rangos: [[2, 49, 1]], cuadros: 48, t0: 3 }, { toma: 'T2', corte: true, rangos: [[0, 23, 1]], cuadros: 24, t0: 5 }] }
  const p = pistasDeClips(linea, [0, 0, 0])
  assert.match(p[0], /atrim=0:3\.3/, 'the first clip is still heard under the second')
  assert.match(p[1], /adelay=3000:all=1/); assert.match(p[1], /atrim=0:2[,\]]/, 'it stops at the cut')
})

test('every own effect sounds where it is placed and nowhere else', () => {
  for (const tipo of Object.keys(PROPIOS)) {
    const b = efectosPropios(6, [{ t: 2, tipo }]), en = (a, z) => { let m = 0; for (let i = Math.round(a * 48000); i < z * 48000; i++) m = Math.max(m, Math.abs(b.readInt16LE(44 + i * 4))); return m }
    assert.equal((b.length - 44) / 4 / 48000, 6)
    assert.ok(en(1.95, 2.6) > 4000, `${tipo} ${en(1.95, 2.6)}`); assert.equal(en(0, 0.9), 0, tipo)
  }
})

test('slow motion doubles only its part and keeps the picture moving', async (t) => {
  const dir = proyecto(t), f = join(dir, 'm.mp4'), s = join(dir, 's.mp4')
  ff('-f', 'lavfi', '-t', '3', '-i', 'testsrc2=s=320x180:r=24', '-f', 'lavfi', '-t', '3', '-i', 'sine=f=300', '-pix_fmt', 'yuv420p', f)
  await prepararLento(f, [1, 2], s)
  assert.equal((await medirMovimiento(s)).length + 1, 96)
})

test('the wide format leaves black bars, and the framing gets closer', () => {
  const linea = { total: 1, tramos: [{ toma: 'T1', corte: false, rangos: [[0, 23, 1]], cuadros: 24, t0: 0 }], eventos: [], saltos: [], cortes: [], encuadres: [{ toma: 'T1', t: 0, zoom: 1.5, x: 0.25, y: 0.5 }] }
  const px = (acabado) => execFileSync(resolverBinario('ffmpeg'), ['-v', 'error', '-f', 'lavfi', '-i', 'color=black:s=640x720:r=24:d=1[a];color=white:s=640x720:r=24:d=1[b];[a][b]hstack,format=yuv420p', '-filter_complex', filtroDeImagen({ acabado: { grano: 0, vineta: 0, camara: 0, halos: 0, destellos: 0, ...acabado }, fundido: false }, linea, { luz: 90 }) + ';[v]scale=32:18:flags=area,format=gray[o]', '-map', '[o]', '-frames:v', '1', '-f', 'rawvideo', '-'])
  const con = px({ barras: true }), sin = px({ barras: false })
  assert.ok(con[31] < 25 && sin[31] > 150, `${con[31]} ${sin[31]}`)
  // At 1.5x around a quarter of the width, the white half starts at three quarters of the picture.
  assert.ok(sin[9 * 32 + 20] < 40 && sin[9 * 32 + 29] > 150, `${sin[9 * 32 + 20]} ${sin[9 * 32 + 29]}`)
})

test('the camera is steady unless the film asks for shaking, and a blink closes the eyes', () => {
  const linea = (mas) => ({ total: 1, tramos: [{ toma: 'T1', corte: false, rangos: [[0, 23, 1]], cuadros: 24, t0: 0 }], eventos: [{ t: 0.2, tipo: 'golpe' }], saltos: [], cortes: [], encuadres: [], ...mas })
  const cuadros = (plan, l) => { const b = execFileSync(resolverBinario('ffmpeg'), ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=1:d=1,fps=24,trim=end_frame=24,format=yuv420p', '-filter_complex', filtroDeImagen({ fundido: false, ...plan, acabado: { grano: 0, halos: 0, destellos: 0, vineta: 0, ...plan.acabado } }, l, { luz: 90 }) + ';[v]scale=480:270,format=gray[o]', '-map', '[o]', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 26 }); return Array.from({ length: b.length / 129600 }, (_, i) => b.subarray(i * 129600, (i + 1) * 129600)) }
  const cambia = (f) => { let s = 0; for (let i = 5; i < 20; i++) for (let k = 0; k < 129600; k += 7) s += Math.abs(f[i][k] - f[i - 1][k]); return s }
  const firme = cambia(cuadros({ animo: 'nostalgico' }, linea())), agitada = cambia(cuadros({ acabado: { camara: 2 } }, linea())), anda = cambia(cuadros({ animo: 'nostalgico' }, linea({ pasos: [[0, 1]] })))
  assert.ok(agitada > 3 * firme, `${agitada} ${firme}`); assert.ok(anda > 1.3 * firme && anda < agitada, `${anda}`)
  const media = (x) => x.reduce((s, v) => s + v, 0) / x.length, p = cuadros({ animo: 'nostalgico' }, linea({ parpadeos: [0.5] }))
  assert.equal(p.length, 24); assert.ok(media(p[12]) < 12, `${media(p[12])}`); assert.ok(media(p[2]) > 60 && media(p[22]) > 60)
})

test('every clip is told what the characters look like, also the ones that continue', () => {
  const p = { look: 'film', reparto: 'the blue penguin, white oval eyes', tomas: [{ id: 'T1', desde: 'k', tramos: [{ id: 'a', segundos: 5, prompt: 'walks' }, { id: 'b', segundos: 5, prompt: 'turns around' }] }] }
  for (const x of pasosDe(p)) assert.match(promptDe(p, x), /exactly this design[^.]*the blue penguin, white oval eyes/)
})

test('characters are compared with their originals before paying and after every clip', async (t) => {
  const dir = proyecto(t), pedidos = [], original = join(dir, 'original.png')
  ff('-f', 'lavfi', '-i', 'color=blue:s=64x64', '-frames:v', '1', original)
  const ruta = join(dir, 'cine', 'secuencia.json'), p = JSON.parse(readFileSync(ruta)); p.originales = [{ quien: 'the penguin', imagen: 'original.png' }]; writeFileSync(ruta, JSON.stringify(p))
  await anotarPresupuesto(dir, 27)
  const hacer = async (respuestas) => generarClips({ carpeta: dir, estado: await estadoDeCine(dir), pedirClip: flujo(dir, pedidos), vision: { preguntar: async ({ imagenes, texto }) => { assert.equal(imagenes[0], original); return respuestas(texto) } } })
  const bien = { fiel: true, caraVisible: true, mostraraCara: false }, esClip = (x) => /cuadros de un clip/.test(x)
  // From behind and turning around later: the model would invent the face.
  await assert.rejects(hacer(() => ({ ...bien, caraVisible: false, mostraraCara: true })), /No gasté nada[\s\S]*no muestra su cara/)
  assert.equal(pedidos.length, 0)
  // A clip that changed them stops the one that continues from it.
  await assert.rejects(hacer((x) => (esClip(x) ? { fiel: false, motivo: 'el pico' } : bien)), /Paré antes del siguiente clip[\s\S]*el pico/)
  assert.equal(pedidos.length, 1)
  // Going on is possible, and nobody able to look does not block.
  const avisos = await hacer(() => { throw new Error('sin red') })
  assert.equal(pedidos.length, 3); assert.match(avisos.join(), /No pude comparar/)
})

test('invented characters are compared with the painted frame that opens their take', async (t) => {
  const dir = proyecto(t), vistas = []
  await anotarPresupuesto(dir, 27)
  await generarClips({ carpeta: dir, estado: await estadoDeCine(dir), pedirClip: flujo(dir, []), comparar: true, vision: { preguntar: async ({ imagenes }) => { vistas.push(imagenes[0]); return { fiel: true } } } })
  assert.deepEqual(vistas.map((v) => v.split('/').pop()), ['k1.png', 'k1.png', 'k3.png'])
})

test('a known character seen from behind passes when its turn travels to an image with the right face', async (t) => {
  const dir = proyecto(t), pedidos = [], vistas = []
  ff('-f', 'lavfi', '-i', 'color=blue:s=64x64', '-frames:v', '1', join(dir, 'original.png'))
  const ruta = join(dir, 'cine', 'secuencia.json'), p = JSON.parse(readFileSync(ruta)); p.originales = [{ quien: 'the penguin', imagen: 'original.png' }]
  p.tomas = [{ id: 'T1', desde: 'k1', tramos: [{ id: 'giro', segundos: 3, hasta: 'k2', prompt: 'turns' }] }, { id: 'T2', desde: 'k2', unida: true, tramos: [{ id: 'sigue', segundos: 3, prompt: 'goes on' }] }]; p.eventos = []
  writeFileSync(ruta, JSON.stringify(p)); await anotarPresupuesto(dir, 18)
  const avisos = await generarClips({ carpeta: dir, estado: await estadoDeCine(dir), pedirClip: flujo(dir, pedidos), vision: { preguntar: async ({ imagenes }) => { vistas.push(imagenes[1].split('/').pop()); return { fiel: true, caraVisible: false, mostraraCara: vistas.length === 1 } } } })
  assert.equal(pedidos.length, 2); assert.equal(vistas[0], 'k2.png')
  // The stand-in clip never leaves its first image: a join that will show is said.
  assert.match(avisos.join(), /giro no terminó en la imagen «k2»/)
})

test('a clip that comes back darker is given the colour of the one it continues, and a cut is left alone', async (t) => {
  const dir = proyecto(t), clip = (nombre, filtro) => { const f = join(dir, nombre); ff('-f', 'lavfi', '-i', 'testsrc2=s=180x320:r=24:d=0.5', '-vf', `format=gbrp,lutrgb=r='val*.7+30':g='val*.7+30':b='val*.7+30'${filtro},loop=loop=12:size=1,format=yuv444p`, '-frames:v', '12', '-c:v', 'libx264', '-crf', '8', f); return f }
  const videos = [clip('a.mp4', ''), clip('b.mp4', ",lutrgb=r='val-9':g='val-3':b='val*.95'"), clip('c.mp4', ",lutrgb=r='val-18':g='val-6':b='val*.9'")]
  const tramo = (id, i, corte) => ({ id, toma: 'T', plano: 'T', corte, rangos: [[0, 11, 1]], cuadros: 12, t0: i * 0.5 })
  const linea = (corte) => ({ tramos: [tramo('a', 0, false), tramo('b', 1, corte), tramo('c', 2, false)], total: 1.5, eventos: [], encuadres: [], cortes: [] })
  const tonos = await igualarColor({ linea: linea(false), videos, vertical: true, carpeta: dir })
  assert.equal(tonos[0], null)
  // The correction adds up: the third clip goes back to the first one, not to the second.
  assert.ok(Math.abs(tonos[1].suma[0] - 9) < 2.5, String(tonos[1].suma)); assert.ok(Math.abs(tonos[2].suma[0] - 18) < 3, String(tonos[2].suma)); assert.ok(tonos[2].ganancia[2] > 1.05)
  assert.equal((await igualarColor({ linea: linea(true), videos, vertical: true, carpeta: dir }))[1], null)
  const color = (tonos) => {
    const salida = join(dir, 'x.mp4'), mapas = tonos.filter((x) => x?.mapa).map((x) => x.mapa)
    ff(...[...videos, ...mapas].flatMap((v) => ['-i', v]), '-filter_complex', filtroDeImagen({ acabado: { estilo: 'limpio', camara: 0, halos: 0 }, fundido: false }, linea(false), { vertical: true, tonos }), '-map', '[v]', '-crf', '10', '-preset', 'ultrafast', salida)
    assert.equal(execFileSync(resolverBinario('ffprobe'), ['-v', 'error', '-count_frames', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', salida]).toString().replace(/\D/g, ''), '36')
    return [6, 18, 30].map((n) => [...execFileSync(resolverBinario('ffmpeg'), ['-v', 'error', '-i', salida, '-vf', `select=eq(n\\,${n}),scale=1:1:flags=area,format=rgb24`, '-frames:v', '1', '-f', 'rawvideo', '-'])])
  }
  const lejos = ([a, b, c]) => Math.max(...[b, c].flatMap((x) => x.map((v, k) => Math.abs(v - a[k]))))
  assert.ok(lejos(color([])) >= 10); assert.ok(lejos(color(tonos)) <= 2, String(color(tonos)))
})

test('what moved between two frames does not change the colour fit', () => {
  const de = Array.from({ length: 200 }, (_, i) => 20 + i), a = de.map((x, i) => (i % 10 ? x + 5 : 250))
  const { ganancia, suma } = ajusteDe(de, a); assert.ok(Math.abs(ganancia - 1) < 0.02 && Math.abs(suma - 5) < 1.5, `${ganancia} ${suma}`)
})

test('the speed of the camera is measured, and the difference at a join dies away instead of stopping dead', async (t) => {
  const dir = proyecto(t), foto = join(dir, 'foto.png')
  ff('-f', 'lavfi', '-i', 'color=gray:s=1440x2560,noise=alls=90:allf=t:all_seed=7,gblur=sigma=14,eq=contrast=6', '-frames:v', '1', foto)
  const clip = (nombre, v, baja) => { const f = join(dir, nombre); ff('-loop', '1', '-i', foto, '-vf', `zoompan=z='1.2*(1+${v}*on/24)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2+${baja}*ih/zoom*on/24':d=1:s=360x640:fps=24`, '-frames:v', '24', '-c:v', 'libx264', '-crf', '10', f); return f }
  const videos = [clip('anda.mp4', 0.2, 0.06), clip('para.mp4', 0.04, 0)]
  const anda = await velocidadDe(videos[0], 4, 7, true), para = await velocidadDe(videos[1], 1, 7, true)
  assert.ok(Math.abs(anda.zoom - 0.19) < 0.03, JSON.stringify(anda)); assert.ok(Math.abs(anda.y + 0.06) < 0.015, JSON.stringify(anda)); assert.ok(Math.abs(para.zoom - 0.04) < 0.02, JSON.stringify(para))
  const tramo = (id, i, corte) => ({ id, toma: id, plano: corte ? id : 'a', corte, rangos: [[i, 23, 1]], cuadros: 24 - i, t0: i }), linea = (corte) => ({ tramos: [tramo('a', 0, false), tramo('b', 1, corte)] })
  const [x] = await inerciaDe({ linea: linea(false), videos, vertical: true })
  assert.equal(x.t, 1); assert.ok(x.zoom > 0.06 && x.zoom < 0.11, String(x.zoom)); assert.ok(x.y > 0.02 && x.y < 0.045, String(x.y))
  assert.deepEqual(await inerciaDe({ linea: linea(true), videos, vertical: true }), [])
})

test('a whole scene is asked with its reference pictures, and a clip that came back short is said', async (t) => {
  const dir = proyecto(t), f = join(dir, 'cine', 'secuencia.json'), p = JSON.parse(readFileSync(f)), pedidos = []
  p.tomas = [{ id: 'T1', referencias: ['k1', 'k2', 'k3'], tramos: [{ id: 'todo', segundos: 12, prompt: 'the whole scene' }] }]; p.eventos = []; p.voces = []
  writeFileSync(f, JSON.stringify(p)); await anotarPresupuesto(dir, 42)
  const avisos = await generarClips({ carpeta: dir, estado: await estadoDeCine(dir), pedirClip: async (x) => { pedidos.push(x); const archivo = join('recursos', 'omni', 'todo.mp4'); ff('-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=24:d=8', '-pix_fmt', 'yuv420p', join(dir, archivo)); return { archivo, creditos: 42 } } })
  assert.deepEqual(pedidos[0].referencias, ['k1', 'k2', 'k3'].map((k) => join('cine', 'claves', `${k}.png`)))
  assert.equal(pedidos[0].primerCuadro, undefined); assert.match(pedidos[0].prompt, /^Reference images/)
  assert.match(avisos.join(), /Flow entregó 8\.0 s de los 12 s/)
  assert.deepEqual((await estadoDeCine(dir)).pendientes, [])
})

test('inside a take both clips overlap where they show the same, and never where they do not', async (t) => {
  const dir = proyecto(t), clip = (n, semilla, zoom = 1) => { const f = join(dir, `${n}.mp4`); ff('-f', 'lavfi', '-i', `nullsrc=s=360x640:r=24:d=2,format=gray,geq=lum='128+60*sin(X/17+${semilla})*cos(Y/${23 + semilla})+40*sin((X+Y)/${31 + semilla})',scale=${2 * Math.round(180 * zoom)}:-2,crop=360:640`, '-pix_fmt', 'yuv420p', '-crf', '8', f); return f }
  const a = clip('a', 0), b = clip('b', 0, 1.02), otro = clip('otro', 9)
  const linea = (usa) => ({ tramos: [{ id: 'a', rangos: [[0, usa, 1]] }, { id: 'b', rangos: [[1, 47, 1]] }] })
  const de = (videos, usa, extra = {}) => solapesDe({ linea: linea(usa), videos, cuadros: [48, 48], vertical: true, ...extra })
  // The first clip is used up to its end: it ends earlier. With frames left after its cut, those are used and nothing is lost.
  const final = (await de([a, b], 47)).b
  assert.deepEqual([final.n, final.quita, final.desde], [12, 12, 36]); assert.ok(Math.abs(final.marcas[0].zoom - 0.02) < 0.006, String(final.marcas[0].zoom))
  const cola = (await de([a, b], 33)).b
  assert.deepEqual([cola.n, cola.quita, cola.desde], [14, 0, 34])
  assert.deepEqual(await de([a, otro], 47), {}); assert.deepEqual(await de([a, b], 47, { hablan: new Set(['b']) }), {}, 'lips are never seen double')
  const filtro = filtroDeImagen({ tomas: [] }, { tramos: [{ id: 'a', toma: 'T1', rangos: [[0, 35, 1]], cuadros: 36, t0: 0 }, { id: 'b', toma: 'T1', rangos: [[1, 47, 1]], cuadros: 47, t0: 1.5 }], eventos: [], total: 83 / 24 }, { vertical: true, solapes: { b: final } })
  const salida = join(dir, 'unido.mp4'); ff('-i', a, '-i', b, '-filter_complex', filtro, '-map', '[v]', '-c:v', 'libx264', '-preset', 'ultrafast', salida)
  assert.equal((await medirMovimiento(salida)).length + 1, 83)
})

test('places are compared with their original in every image the model travels between, before paying, and after each clip', async (t) => {
  const dir = proyecto(t), pedidos = [], textos = []
  for (const f of ['original.png', 'iglu.png']) ff('-f', 'lavfi', '-i', 'color=blue:s=64x64', '-frames:v', '1', join(dir, f))
  const ruta = join(dir, 'cine', 'secuencia.json'), p = JSON.parse(readFileSync(ruta)); p.originales = [{ quien: 'the classic igloo', imagen: 'iglu.png', tipo: 'lugar' }, { quien: 'the penguin', imagen: 'original.png' }]
  p.tomas = [{ id: 'T1', desde: 'k1', tramos: [{ id: 'entra', segundos: 3, hasta: 'k2', prompt: 'goes in' }] }]; p.eventos = []
  writeFileSync(ruta, JSON.stringify(p)); await anotarPresupuesto(dir, 9)
  const hacer = async (lugar) => generarClips({ carpeta: dir, estado: await estadoDeCine(dir), pedirClip: flujo(dir, pedidos), vision: { preguntar: async ({ imagenes, texto }) => {
    textos.push({ texto, imagenes: imagenes.map((f) => f.split('/').pop()) })
    return /cuadros de un clip|lugares y objetos/.test(texto) && !/cuadros de un clip/.test(texto) ? lugar : { fiel: true, caraVisible: true, mostraraCara: false }
  } } })
  await assert.rejects(hacer({ fiel: false, motivo: 'es una cabaña de madera' }), /No gasté nada[\s\S]*cabaña de madera/)
  assert.equal(pedidos.length, 0)
  // The place is looked at in the opening and in the arrival image; the characters question never gets the igloo.
  assert.deepEqual(textos.filter((x) => /lugares y objetos/.test(x.texto)).map((x) => x.imagenes).sort(), [['iglu.png', 'k1.png'], ['iglu.png', 'k2.png']])
  assert.ok(textos.filter((x) => /caraVisible/.test(x.texto)).every((x) => !x.imagenes.includes('iglu.png')))
  textos.length = 0
  await hacer({ fiel: true })
  assert.equal(pedidos.length, 1)
  const clip = textos.find((x) => /cuadros de un clip/.test(x.texto))
  assert.deepEqual(clip.imagenes.slice(0, 2), ['original.png', 'iglu.png']); assert.match(clip.texto, /arquitectura/)
})

test('a film with only a known place is checked too', async (t) => {
  const dir = proyecto(t), pedidos = []
  ff('-f', 'lavfi', '-i', 'color=blue:s=64x64', '-frames:v', '1', join(dir, 'iglu.png'))
  const ruta = join(dir, 'cine', 'secuencia.json'), p = JSON.parse(readFileSync(ruta)); p.originales = [{ quien: 'the igloo', imagen: 'iglu.png', tipo: 'lugar' }]; writeFileSync(ruta, JSON.stringify(p))
  await anotarPresupuesto(dir, 27)
  await assert.rejects(generarClips({ carpeta: dir, estado: await estadoDeCine(dir), pedirClip: flujo(dir, pedidos), vision: { preguntar: async ({ texto }) => { assert.doesNotMatch(texto, /caraVisible/); return { fiel: false, motivo: 'otra puerta' } } } }), /otra puerta/)
  assert.equal(pedidos.length, 0)
})

test('a warning is remembered for the image that was looked at: painting it again asks again', async (t) => {
  const dir = proyecto(t), pedidos = []
  ff('-f', 'lavfi', '-i', 'color=blue:s=64x64', '-frames:v', '1', join(dir, 'original.png'))
  const ruta = join(dir, 'cine', 'secuencia.json'), p = JSON.parse(readFileSync(ruta)); p.originales = [{ quien: 'the penguin', imagen: 'original.png' }]
  p.tomas = [{ id: 'T1', desde: 'k1', tramos: [{ id: 'entra', segundos: 3, hasta: 'k2', prompt: 'goes in' }] }]; p.eventos = []
  writeFileSync(ruta, JSON.stringify(p)); await anotarPresupuesto(dir, 9)
  const hacer = async () => generarClips({ carpeta: dir, estado: await estadoDeCine(dir), pedirClip: flujo(dir, pedidos), vision: { preguntar: async () => ({ fiel: false, caraVisible: true, mostraraCara: false, motivo: 'el pico' }) } })
  await assert.rejects(hacer(), /No gasté nada[\s\S]*«k2»/)
  ff('-f', 'lavfi', '-i', 'color=green:s=720x1280', '-frames:v', '1', join(dir, 'cine', 'claves', 'k2.png'))
  await assert.rejects(hacer(), /No gasté nada/)
  assert.equal(pedidos.length, 0)
})

test('when nobody could look at the pictures it does not say they were compared', async (t) => {
  const dir = proyecto(t), dicho = []
  for (const f of ['original.png', 'iglu.png']) ff('-f', 'lavfi', '-i', 'color=blue:s=64x64', '-frames:v', '1', join(dir, f))
  const ruta = join(dir, 'cine', 'secuencia.json'), p = JSON.parse(readFileSync(ruta)); p.originales = [{ quien: 'the igloo', imagen: 'iglu.png', tipo: 'lugar' }, { quien: 'the penguin', imagen: 'original.png' }]
  p.tomas = [{ id: 'T1', desde: 'k1', tramos: [{ id: 'entra', segundos: 3, prompt: 'goes in' }] }]; p.eventos = []
  writeFileSync(ruta, JSON.stringify(p)); await anotarPresupuesto(dir, 9)
  await generarClips({ carpeta: dir, estado: await estadoDeCine(dir), pedirClip: flujo(dir, []), send: (e) => { if (e.type === 'tool_complete') dicho.push(e.output) }, vision: { preguntar: async () => { throw new Error('sin cuota') } } })
  assert.doesNotMatch(dicho.join('\n'), /Comparad/); assert.equal(dicho.filter((x) => /Sin comparar/.test(x)).length, 2)
})
