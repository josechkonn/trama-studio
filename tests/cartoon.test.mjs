// Estilo Cartoon 3D (skill claude-animated-shorts): alineación del guion, tiempos de sonido y auditoría de la historia.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import { join, resolve } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { alinearGuion, buscarRuntime, cargarHistoria, prepararCarpeta, pythonConNumpy, resolverTiempo, vozEstimada } from '../resources/motor/cartoon/proyecto.mjs'

const execFileAsync = promisify(execFile)
import { auditarHistoria } from '../resources/motor/cartoon/comprobar-historia.mjs'
import { planSonido } from '../resources/motor/cartoon/montaje.mjs'
import { buildCartoonPrompt, formulaPara } from '../resources/motor/cartoon/prompt.mjs'

const EJEMPLO = resolve('resources/skills/video-cartoon-3d/ejemplos/puente')

test('el guion se pone sobre la transcripción: palabras mal oídas y cifras heredan su tiempo', async () => {
  const oidas = [{ text: 'En', start: 0.6, end: 0.7 }, { text: '1831,', start: 0.7, end: 1.1 }, { text: 'saltó', start: 1.2, end: 1.5 }, { text: 'un', start: 1.5, end: 1.6 }, { text: 'verbo.', start: 1.6, end: 2.0 }]
  const { words } = await alinearGuion('En mil ochocientos treinta y uno saltó un perno.', oidas)
  assert.deepEqual(words.map((w) => w.w), ['En', 'mil', 'ochocientos', 'treinta', 'y', 'uno', 'saltó', 'un', 'perno.'])
  assert.equal(words.at(-1).s, 1.6)
  for (let i = 1; i < words.length; i++) assert.ok(words[i].s >= words[i - 1].s)
  assert.ok(words[1].s >= 0.7 && words[5].e <= 1.1)
})

test('los momentos de sonido.json se resuelven a segundos con las palabras', () => {
  const w = [{ w: 'el', s: 1, e: 1.2 }, { w: 'perno', s: 2, e: 2.4 }, { w: 'el', s: 3, e: 3.1 }]
  assert.equal(resolverTiempo({ en: 'perno', dt: 0.1 }, w, 5), 2.1)
  assert.equal(resolverTiempo({ en: 'el', k: 2 }, w, 5), 3)
  assert.equal(resolverTiempo('fin', w, 5), 5)
  assert.equal(resolverTiempo({ f: 60 }, w, 5), 2)
  assert.equal(resolverTiempo({ en: 'tornillo' }, w, 5), null)
})

test('el plan de sonido junta flash, golpes y sonido.json, y avisa de palabras que no están', () => {
  const w = [{ w: 'Marchaban', s: 1, e: 1.5 }, { w: 'perno', s: 3, e: 3.4 }]
  const { plan, avisos } = planSonido({ historia: { FLASH_AT: 30, KICKS: [[3, 1]] }, sonido: { musica: [{ desde: 'inicio', estilo: 'tutti' }, { desde: { en: 'perno' }, estilo: 'silencio' }], efectos: [{ en: 'perno', tipo: 'metal-rompe' }, { en: 'nada', tipo: 'whoosh' }] }, words: w, total: 6, salida: '/tmp/x' })
  assert.deepEqual(plan.eventos.map((e) => e.tipo), ['flash', 'golpe', 'metal-rompe'])
  assert.deepEqual(plan.musica.map((m) => [m.estilo, m.desde, m.hasta]), [['tutti', 0, 3], ['silencio', 3, 6]])
  assert.equal(avisos.length, 1)
})

test('la fórmula y el prompt siguen la duración que eligió el usuario', () => {
  assert.match(formulaPara(20), /2 golpes/)
  assert.match(formulaPara(60), /Por suerte/)
  const p = buildCartoonPrompt({ instrucciones: '', direccionIA: '', skillPath: '/x/video-cartoon-3d/SKILL.md', topic: 't', format: 'horizontal', durationSeconds: 40, selectedVoice: 'Fola' })
  assert.match(p, /~40 s/)
  assert.match(p, /120 palabras/)
  assert.match(p, /comprobar-historia\.mjs \. --formato horizontal/)
})

test('la historia del ejemplo pasa la auditoría sin ✘ y una cámara quieta se detecta', { skip: !buscarRuntime() && 'sin runtime de video' }, async () => {
  const runtime = buscarRuntime()
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'cartoon-'))
  const guion = (await fs.readFile(join(EJEMPLO, 'guiones', 'guion.md'), 'utf8')).split('\n').filter((l) => !l.startsWith('#')).join(' ')
  const { words, total } = vozEstimada(guion)
  const { src } = await prepararCarpeta({ dir, fuente: join(EJEMPLO, 'cartoon'), formato: 'vertical', words, total })
  const r = auditarHistoria(await cargarHistoria({ src, runtime }), { formato: 'vertical' })
  assert.deepEqual(r.errores, [])
  assert.equal(r.tomas.shots.length, 4)
  // una toma sin empuje: hold quieto
  const historia = { ...(await cargarHistoria({ src, runtime })).historia }
  const quieta = { pos: [5, 8, -20], look: [0, 7, 0], fov: 40, roll: 0 }
  const r2 = auditarHistoria({ historia: { ...historia, camAt: () => quieta, CAMS: undefined }, voz: { DURACION_VOZ: total, FALTAN: ['tornillo'], PALABRAS: words } }, { formato: 'vertical' })
  assert.ok(r2.errores.some((e) => /quieta/.test(e)))
  assert.ok(r2.errores.some((e) => /tornillo/.test(e)))
  await fs.rm(dir, { recursive: true, force: true })
})

test('un mundo nuevo (Pisa, con escena.ts) pasa la auditoría y una palabra repetida sin número avisa', { skip: !buscarRuntime() && 'sin runtime de video' }, async () => {
  const runtime = buscarRuntime()
  const PISA = resolve('resources/skills/video-cartoon-3d/ejemplos/pisa')
  const guion = (await fs.readFile(join(PISA, 'guiones', 'guion.md'), 'utf8')).split('\n').filter((l) => !l.startsWith('#')).join(' ')
  const { words, total } = vozEstimada(guion)
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'cartoon-pisa-'))
  const { src } = await prepararCarpeta({ dir, fuente: join(PISA, 'cartoon'), formato: 'horizontal', words, total })
  const r = auditarHistoria(await cargarHistoria({ src, runtime }), { formato: 'horizontal' })
  assert.deepEqual(r.errores, [])
  assert.ok(!r.avisos.some((a) => /PRIMERA vez/.test(a)))
  // la misma historia anclada a «Cuando» (sale dos veces): la toma se rompe y el aviso dice por qué
  const story = join(src, 'story.ts')
  await fs.writeFile(story, (await fs.readFile(story, 'utf8')).replace('pal("Cuando volvieron")', 'pal("Cuando")'))
  const r2 = auditarHistoria(await cargarHistoria({ src, runtime }), { formato: 'horizontal' })
  assert.ok(r2.errores.length > 0)
  assert.ok(r2.avisos.some((a) => /pal\("Cuando"\).*PRIMERA vez/.test(a)))
  await fs.rm(dir, { recursive: true, force: true })
})

test('mezcla.py mantiene la música bajo la voz con margen ≥ 16 LU incluso si sonido.json pide nivel muy alto', async () => {
  const py = await pythonConNumpy()
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'cartoon-mix-'))
  try {
    const vozPath = join(dir, 'voz.wav')
    // Generar 4 s de voz sintética (tono modulado en 200-1200 Hz) para simular narración activa
    await execFileAsync(py, ['-c', `
import numpy as np, sys
sys.path.insert(0, ${JSON.stringify(resolve('resources/motor/cartoon/sonido'))})
from dsp import SR, write_wav
t = np.arange(int(4.0 * SR)) / SR
env = ((t >= 0.2) & (t <= 1.8)) | ((t >= 2.1) & (t <= 3.7))
sig = (0.18 * np.sin(2*np.pi*220*t) + 0.12 * np.sin(2*np.pi*660*t) + 0.08 * np.sin(2*np.pi*1320*t)) * env
write_wav(${JSON.stringify(vozPath)}, sig)
`])
    const salida = join(dir, 'sonido')
    const planPath = join(dir, 'plan.json')
    const plan = {
      total: 4.0,
      voz: vozPath,
      palabras: [
        { w: 'hola', s: 0.2, e: 1.0 },
        { w: 'mundo', s: 1.0, e: 1.8 },
        { w: 'otra', s: 2.1, e: 2.9 },
        { w: 'frase', s: 2.9, e: 3.7 }
      ],
      salida,
      eventos: [],
      musica: [{ desde: 0, hasta: 4.0, estilo: 'tutti', nivel: -4 }],
      ambiente: [],
      tono: 'Bb',
      bpm: 120,
      semilla: 1831
    }
    await fs.writeFile(planPath, JSON.stringify(plan))
    await execFileAsync(py, [resolve('resources/motor/cartoon/sonido/mezcla.py'), planPath])
    const informe = JSON.parse(await fs.readFile(join(salida, 'informe.json'), 'utf8'))
    assert.equal(typeof informe.margenVozMusica, 'number', 'informe.json debe incluir margenVozMusica')
    assert.ok(informe.margenVozMusica >= 16.0, `La música bajo la voz quedó demasiado alta (margen ${informe.margenVozMusica} LU < 16 LU)`)
    assert.ok(Math.abs(informe.lufs - (-15.0)) <= 1.0, `LUFS fuera de objetivo: ${informe.lufs}`)
    assert.ok(informe.picoReal <= -1.0, `Pico real excede -1 dBTP: ${informe.picoReal}`)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('comprobar-sonido.py detecta música demasiado alta y --corregir la ajusta y remasteriza', async () => {
  const py = await pythonConNumpy()
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'cartoon-check-'))
  try {
    const sonidoDir = join(dir, 'sonido')
    await fs.mkdir(sonidoDir, { recursive: true })
    // Crear stems artificiales con música casi igual de fuerte que la voz (-4 LU de margen)
    await execFileAsync(py, ['-c', `
import numpy as np, sys, json, os
sys.path.insert(0, ${JSON.stringify(resolve('resources/motor/cartoon/sonido'))})
from dsp import SR, write_wav, integrated, true_peak, dbg
t = np.arange(int(4.0 * SR)) / SR
env = ((t >= 0.2) & (t <= 3.8)).astype(float)
voz = (0.22 * np.sin(2*np.pi*250*t) + 0.14 * np.sin(2*np.pi*750*t)) * env
mus = 0.16 * np.sin(2*np.pi*440*t) + 0.10 * np.sin(2*np.pi*880*t)
sfx = np.zeros_like(voz)
mix = voz + mus + sfx
g = dbg(-15.0 - integrated(mix))
d = ${JSON.stringify(sonidoDir)}
write_wav(os.path.join(d, 'pista_voz.wav'), voz * g)
write_wav(os.path.join(d, 'pista_musica.wav'), mus * g)
write_wav(os.path.join(d, 'pista_efectos.wav'), sfx * g)
write_wav(os.path.join(d, 'mezcla.wav'), mix * g)
json.dump({'lufs': round(integrated(mix * g), 2), 'picoReal': round(true_peak(mix * g), 2)}, open(os.path.join(d, 'informe.json'), 'w'))
`])
    const script = resolve('resources/motor/cartoon/comprobar-sonido.py')
    // 1) Sin --corregir debe fallar (código 1) indicando música alta
    let failed = false
    let errOut = ''
    try {
      await execFileAsync(py, [script, sonidoDir])
    } catch (e) {
      failed = e.code === 1
      errOut = (e.stdout || '') + (e.stderr || '')
    }
    assert.ok(failed, 'comprobar-sonido.py debe salir con código 1 cuando la música está muy alta')
    assert.match(errOut, /✘/)

    // 2) Con --corregir debe bajar la música, remasterizar y pasar (código 0)
    const { stdout } = await execFileAsync(py, [script, sonidoDir, '--corregir', '--json'])
    const res = JSON.parse(stdout)
    assert.equal(res.ok, true)
    assert.equal(res.corregido, true)
    assert.ok(res.margenVozMusica >= 16.0, `Margen tras corregir insuficiente: ${res.margenVozMusica}`)
    assert.ok(Math.abs(res.lufs - (-15.0)) <= 1.0, `LUFS tras corregir fuera de rango: ${res.lufs}`)
    assert.ok(res.picoReal <= -1.0, `Pico real tras corregir excede -1 dBTP: ${res.picoReal}`)

    // 3) Una segunda comprobación sin --corregir ahora debe pasar sin cambios
    const { stdout: stdout2 } = await execFileAsync(py, [script, sonidoDir, '--json'])
    const res2 = JSON.parse(stdout2)
    assert.equal(res2.ok, true)
    assert.equal(res2.corregido, false)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})
