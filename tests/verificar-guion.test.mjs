import test from 'node:test'
import { resolverBinario } from '../resources/motor/plataforma.mjs'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { auditarGuion } from '../resources/motor/verificar-guion.mjs'
import { auditarAudioWav, auditarAudioProyecto } from '../resources/motor/verificar-audio.mjs'
import { auditarParpadeoVideo } from '../resources/motor/verificar-parpadeo.mjs'

const execFileAsync = promisify(execFile)
import { buildLibrePrompt } from '../resources/motor/libre/prompt.mjs'
import { buildCreadorRecomendacionPrompt, seccionModoCreador } from '../resources/motor/creador/prompt.mjs'
import { buildFlujoPrompt } from '../resources/motor/flujo/prompt.mjs'
import { buildCartoonPrompt } from '../resources/motor/cartoon/prompt.mjs'

test('auditarGuion detecta vacíos, jerga sin explicar, dispersión temática y errores visuales en guion disperso', () => {
  const guionMalo = [
    'NVIDIA acaba de recuperar un billón de dólares en un solo día porque volvió su CEO y no es por la bolsa. Es porque tu IA no corre sin su código.',
    'Muchos creen que su poder son solo sus tarjetas gráficas. Error.',
    'Cuando Jensen Huang se fue once días, el mercado tembló, volvió y la acción rebotó más de un treinta por ciento.',
    'El verdadero candado se llama CUDA. Casi veinte años de código que sostienen PyTorch y casi toda la IA.',
    'Y con Vera Rubin NVL72, 72 GPUs trabajan como un solo cerebro. No es solo hardware, es su ecosistema. ¿Alguien podrá romper CUDA?'
  ]

  const visualesMalos = [
    '<span>+$1.00B</span><span>BILLÓN USD</span>',
    'GPUs NVIDIA (Solo acepta CUDA)',
    '// kernel_ia.cu\nmodel.to("cuda")'
  ]

  const r = auditarGuion({
    escenas: guionMalo,
    duracionSegundos: 38,
    textosVisuales: visualesMalos
  })

  assert.equal(r.ok, false)
  const codigosErr = new Set(r.errores.map((e) => e.codigo))
  const codigosWarn = new Set(r.advertencias.map((w) => w.codigo))
  assert.ok(codigosErr.has('jerga_sin_explicar'), 'Debe detectar CUDA/PyTorch sin explicar')
  assert.ok(codigosErr.has('dispersion_tematica'), 'Debe detectar 3+ temas en 38s')
  assert.ok(codigosErr.has('gancho_contradictorio'), 'Debe detectar gancho contradictorio')
  assert.ok(codigosErr.has('unidad_duplicada'), 'Debe detectar +$1.00B BILLÓN USD')
  assert.ok(codigosErr.has('relacion_tecnica_invertida'), 'Debe detectar GPUs NVIDIA solo acepta CUDA')
  assert.ok(codigosWarn.has('codigo_extension_incompatible'), 'Debe detectar .cu con Python')
})

test('auditarGuion aprueba un guion enfocado en 1 sola tesis, con puente causal y términos aterrizados', () => {
  const guionBueno = [
    'NVIDIA recuperó un billón de dólares en un solo día cuando volvió su CEO, Jensen Huang. Pero el verdadero motivo no son solo sus tarjetas gráficas.',
    'Cuando Jensen se fue once días, el mercado entró en pánico y la acción cayó un veinticinco por ciento. Volvió, y rebotó más de un treinta por ciento.',
    '¿Por qué tanta dependencia de una sola empresa? Porque casi toda la inteligencia artificial corre sobre CUDA, el software propio que creó NVIDIA hace veinte años para que los programadores puedan usar sus chips.',
    'Ese es el verdadero candado: CUDA solo funciona en tarjetas de NVIDIA. Así que aunque la competencia fabrique chips rápidos, cambiarse implica reescribir años de código.',
    'Por eso el mercado respira cuando vuelve Jensen: no defienden solo hardware, defienden el idioma en el que corre la IA. ¿Crees que alguien logrará romper ese candado?'
  ]

  const visualesBuenos = [
    '<span>+$1</span><span>BILLÓN USD</span>',
    'CUDA solo corre en GPUs NVIDIA',
    '# train.py\nmodel.to("cuda")'
  ]

  const r = auditarGuion({
    escenas: guionBueno,
    duracionSegundos: 38,
    textosVisuales: visualesBuenos
  })

  assert.equal(r.ok, true, `No debería tener errores: ${JSON.stringify(r.errores)}`)
  assert.equal(r.errores.length, 0)
  assert.equal(r.advertencias.length, 0, `No debería tener advertencias: ${JSON.stringify(r.advertencias)}`)
})

test('los prompts de Estilo Libre, Modo Creador, Flujo y Cartoon incluyen reglas anti-vacíos y 1 sola tesis', () => {
  const libre = buildLibrePrompt({ topic: 'NVIDIA y CUDA', cwd: '/tmp/test-libre', durationSeconds: 38 })
  assert.match(libre, /1 VIDEO CORTO = 1 SOLA TESIS/i)
  assert.match(libre, /verificar-guion\.mjs/)

  const creador = buildCreadorRecomendacionPrompt({
    instrucciones: '',
    topic: 'NVIDIA y CUDA',
    style: 'libre',
    format: 'vertical',
    durationSeconds: 35,
    estadoCreador: {}
  })
  assert.match(creador, /PROHIBIDO TEMAS FRANKENSTEIN/i)

  const secCreador = seccionModoCreador({ estadoCreador: {} })
  assert.match(secCreador, /UNA sola tesis/i)

  const flujo = buildFlujoPrompt({
    instrucciones: '',
    direccionIA: '',
    skillPath: '/tmp/video-flujo/SKILL.md',
    topic: 'NVIDIA',
    format: 'vertical',
    durationSeconds: 35,
    selectedVoice: 'Bity'
  })
  assert.match(flujo, /COHERENCIA NARRATIVA/i)

  const cartoon = buildCartoonPrompt({
    instrucciones: '',
    direccionIA: '',
    skillPath: '/tmp/video-cartoon-3d/SKILL.md',
    topic: 'NVIDIA',
    format: 'vertical',
    durationSeconds: 40,
    selectedVoice: 'Bity'
  })
  assert.match(cartoon, /COHERENCIA NARRATIVA/i)
})

function escribirWavPrueba(ruta, { sampleRate = 24000, durSec = 1.0, leadSilSec = 0.15, trailSilSec = 0.15, amp = 0.45 } = {}) {
  const n = Math.round(sampleRate * durSec)
  const buf = Buffer.alloc(44 + n * 2)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + n * 2, 4)
  buf.write('WAVE', 8)
  buf.write('fmt ', 12)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(sampleRate, 24)
  buf.writeUInt32LE(sampleRate * 2, 28)
  buf.writeUInt16LE(2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(n * 2, 40)
  const ini = Math.round(leadSilSec * sampleRate)
  const fin = n - Math.round(trailSilSec * sampleRate)
  for (let i = 0; i < n; i++) {
    const val = (i >= ini && i < fin) ? Math.sin(2 * Math.PI * 220 * (i / sampleRate)) * amp : 0
    buf.writeInt16LE(Math.round(val * 32767), 44 + i * 2)
  }
  writeFileSync(ruta, buf)
}

test('auditarAudioWav y auditarAudioProyecto detectan bordes cortados, silenceremove y cortes de escena en palabra', () => {
  const tmp = mkdtempSync(join(os.tmpdir(), 'trama-audio-audit-'))
  try {
    mkdirSync(join(tmp, 'audio', 'chunks_r2'), { recursive: true })
    mkdirSync(join(tmp, 'remotion-app', 'src'), { recursive: true })

    // WAV limpio con márgenes naturales -> pasa
    const limpio = join(tmp, 'limpio.wav')
    escribirWavPrueba(limpio, { leadSilSec: 0.15, trailSilSec: 0.15 })
    assert.equal(auditarAudioWav(limpio).ok, true)

    // WAV cortado al inicio y al final -> falla
    const cortado = join(tmp, 'audio', 'chunks_r2', 'c1.wav')
    escribirWavPrueba(cortado, { leadSilSec: 0, trailSilSec: 0 })
    assert.equal(auditarAudioWav(cortado).ok, false)

    // locucion.wav cortada al final
    escribirWavPrueba(join(tmp, 'audio', 'locucion.wav'), { leadSilSec: 0.15, trailSilSec: 0 })

    // Script prohibido con silenceremove
    writeFileSync(join(tmp, 'audio', 'synth_r2.mjs'), 'ffmpeg -af silenceremove=start_periods=1')

    // Corte de escena cayendo justo en medio de una palabra
    writeFileSync(join(tmp, 'audio', 'whisper_words.json'), JSON.stringify({
      words: [{ word: 'CUDA', start: 4.8, end: 5.3 }]
    }))
    writeFileSync(join(tmp, 'remotion-app', 'src', 'timelineData.ts'), 'export const TIMELINE = { "fps": 30, "cudaStart": 150 };')

    const res = auditarAudioProyecto(tmp)
    assert.equal(res.ok, false)
    const errCodes = new Set(res.errores.map((e) => e.codigo))
    const warnCodes = new Set(res.advertencias.map((w) => w.codigo))
    assert.ok(errCodes.has('audio_borde_cortado'))
    assert.ok(errCodes.has('final_audio_truncado'))
    assert.ok(errCodes.has('silenceremove_prohibido'))
    assert.ok(warnCodes.has('corte_escena_en_palabra'))
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('auditarParpadeoVideo detecta parpadeos de 1 frame y aprueba video continuo', async () => {
  const tmp = mkdtempSync(join(os.tmpdir(), 'trama-flicker-audit-'))
  try {
    const ffmpeg = resolverBinario('ffmpeg')
    const smoothMp4 = join(tmp, 'smooth.mp4')
    const flickerMp4 = join(tmp, 'flicker.mp4')

    await execFileAsync(ffmpeg, [
      '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'color=c=0x1E293B:s=192x320:d=0.3:r=30',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', smoothMp4
    ])
    const okRes = await auditarParpadeoVideo(smoothMp4, { fps: 30 })
    assert.equal(okRes.ok, true)
    assert.equal(okRes.framesConParpadeo, 0)

    // Inyectar exactamente 1 frame blanco en medio (frame n=4)
    await execFileAsync(ffmpeg, [
      '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'color=c=0x101820:s=192x320:d=0.3:r=30',
      '-vf', "drawbox=enable='eq(n,4)':x=0:y=0:w=iw:h=ih:color=white:t=fill",
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', flickerMp4
    ])
    const badRes = await auditarParpadeoVideo(flickerMp4, { fps: 30 })
    assert.equal(badRes.ok, false)
    assert.ok(badRes.framesConParpadeo >= 1)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})


