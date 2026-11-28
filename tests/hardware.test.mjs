import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  leerEquipo,
  detectarCodificadores,
  perfilRendimiento,
  argsH264Intermedio,
  prepararPerfil,
  perfilActual,
  reiniciarPerfil
} from '../resources/motor/hardware.mjs'

const GB = 1024 ** 3
const fakeOs = (nucleos, ramGB, modelo = 'CPU X') => ({
  availableParallelism: () => nucleos,
  cpus: () => Array.from({ length: nucleos }, () => ({ model: modelo })),
  totalmem: () => ramGB * GB,
  freemem: () => (ramGB / 2) * GB,
  platform: () => 'darwin',
  arch: () => 'arm64'
})

test('leerEquipo reads cores, RAM and CPU model', () => {
  const eq = leerEquipo({ os: fakeOs(10, 16, 'Apple M2 Pro') })
  assert.equal(eq.nucleos, 10)
  assert.equal(eq.ramGB, 16)
  assert.equal(eq.modeloCpu, 'Apple M2 Pro')
  assert.equal(eq.plataforma, 'darwin')
})

test('detectarCodificadores keeps only hardware encoders that ffmpeg lists AND can actually encode with', async () => {
  const llamadas = []
  const ejecutar = async (bin, args) => {
    llamadas.push(args.join(' '))
    if (args.includes('-encoders')) return { stdout: ' V....D h264_nvenc  NVIDIA\n V....D h264_qsv  Intel\n V....D libx264  x264\n' }
    if (args.includes('h264_qsv')) throw new Error('no Intel GPU')
    return { stdout: '' }
  }
  const lista = await detectarCodificadores({ ffmpeg: 'ffmpeg', plataforma: 'win32', ejecutar })
  assert.deepEqual(lista, ['h264_nvenc'])
  assert.ok(!llamadas.some(l => l.includes('h264_amf')), 'never probes encoders ffmpeg does not list')
  assert.ok(!llamadas.some(l => l.includes('videotoolbox')), 'VideoToolbox is only probed on macOS')
})

test('detectarCodificadores returns [] when ffmpeg is missing', async () => {
  const lista = await detectarCodificadores({ ffmpeg: 'ffmpeg', plataforma: 'linux', ejecutar: async () => { throw new Error('ENOENT') } })
  assert.deepEqual(lista, [])
})

test('perfilRendimiento: a big machine gets the high tier and more render threads, and keeps x264 (fast CPU, measured no gain)', () => {
  const p = perfilRendimiento({ plataforma: 'darwin', nucleos: 12, ramGB: 32 }, ['h264_videotoolbox'])
  assert.equal(p.nivel, 'alto')
  assert.equal(p.remotion.concurrencia, 6)
  assert.equal(p.remotion.concurrenciaPesada, 4)
  assert.equal(p.remotion.gl, 'angle')
  assert.equal(p.video.codificador, 'libx264')
  assert.deepEqual(p.video.disponibles, ['h264_videotoolbox'], 'the detected encoder is still reported')
})

test('perfilRendimiento: a weaker CPU uses the working hardware encoder for intermediates', () => {
  const p = perfilRendimiento({ plataforma: 'win32', nucleos: 6, ramGB: 16 }, ['h264_nvenc', 'h264_qsv'])
  assert.equal(p.nivel, 'medio')
  assert.equal(p.video.codificador, 'h264_nvenc')
  assert.equal(p.video.aceleradoPorHardware, true)
})

test('perfilRendimiento: RAM limits render threads even with many cores', () => {
  const p = perfilRendimiento({ plataforma: 'win32', nucleos: 16, ramGB: 8 }, [])
  assert.equal(p.nivel, 'medio')
  assert.equal(p.remotion.concurrencia, 3, '8 GB leaves room for about 3 Chrome tabs')
  assert.equal(p.remotion.concurrenciaPesada, 2)
  assert.equal(p.video.codificador, 'libx264')
})

test('perfilRendimiento: a small machine gets the low tier and never less than one thread', () => {
  const p = perfilRendimiento({ plataforma: 'linux', nucleos: 2, ramGB: 4, gpuLinux: false }, [])
  assert.equal(p.nivel, 'bajo')
  assert.equal(p.remotion.concurrencia, 1)
  assert.equal(p.remotion.concurrenciaPesada, 1)
  assert.equal(p.remotion.gl, 'swangle', 'software GL when Linux has no GPU')
  assert.equal(perfilRendimiento({ plataforma: 'linux', nucleos: 8, ramGB: 16, gpuLinux: true }, []).remotion.gl, 'angle-egl')
})

test('perfilRendimiento honors TRAMA_NIVEL as a manual override', () => {
  const p = perfilRendimiento({ plataforma: 'darwin', nucleos: 12, ramGB: 32 }, ['h264_videotoolbox'], { TRAMA_NIVEL: 'bajo' })
  assert.equal(p.nivel, 'bajo')
  assert.equal(p.remotion.concurrencia, 1)
})

test('argsH264Intermedio uses the hardware encoder with a quality setting, or x264 veryfast crf 16', () => {
  assert.deepEqual(argsH264Intermedio({ video: { codificador: 'libx264' } }), ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16'])
  assert.deepEqual(argsH264Intermedio({ video: { codificador: 'h264_nvenc' } }).slice(0, 2), ['-c:v', 'h264_nvenc'])
  assert.deepEqual(argsH264Intermedio({ video: { codificador: 'h264_videotoolbox' } }), ['-c:v', 'h264_videotoolbox', '-q:v', '80'], 'constant quality: a fixed bitrate dropped SSIM to 0.50 on grainy footage')
})

test('prepararPerfil caches the detection in hardware.json and perfilActual returns it synchronously', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-hw-'))
  try {
    reiniciarPerfil()
    let sondeos = 0
    const ejecutar = async (bin, args) => { sondeos++; return { stdout: args.includes('-encoders') ? ' V h264_videotoolbox VT\n' : '' } }
    const opciones = { dir, ffmpeg: 'ffmpeg', os: fakeOs(6, 16), plataforma: 'darwin', ejecutar }
    const p1 = await prepararPerfil(opciones)
    assert.equal(p1.video.codificador, 'h264_videotoolbox')
    const guardado = JSON.parse(readFileSync(join(dir, 'hardware.json'), 'utf8'))
    assert.equal(guardado.equipo.nucleos, 6)
    const antes = sondeos
    reiniciarPerfil()
    const p2 = await prepararPerfil(opciones)
    assert.equal(sondeos, antes, 'same machine and ffmpeg: no new probes')
    assert.deepEqual(p2, p1)
    assert.deepEqual(perfilActual(), p1)
    reiniciarPerfil()
    await prepararPerfil({ ...opciones, os: fakeOs(4, 16) })
    assert.ok(sondeos > antes, 'different hardware: probes again')
  } finally {
    reiniciarPerfil()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('perfilActual works before detection with a safe software-only profile', () => {
  reiniciarPerfil()
  const p = perfilActual({ os: fakeOs(8, 16), plataforma: 'darwin' })
  assert.equal(p.video.codificador, 'libx264')
  assert.ok(p.remotion.concurrencia >= 1)
})
