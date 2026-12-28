#!/usr/bin/env node
/**
 * Limpieza y mejora profesional de voz grabada (estilo micrófono de estudio):
 *   1. Extrae audio 48 kHz PCM con FFmpeg desde cualquier video (.mp4, .mov, .mkv, .webm) o audio.
 *   2. Si existe `deep-filter` (DeepFilterNet3 neural local), aplica supresión neuronal de ruido y eco.
 *   3. Aplica cadena vocal de estudio en Python (`mejorar_voz.py`: Spotify Pedalboard + Noisereduce + Pyloudnorm),
 *      con respaldo automático en FFmpeg + masterizar.mjs si faltara el entorno Python.
 *   4. Aplica de-esser suave y verifica sonoridad final EBU R128 (-16 LUFS / <= -1.5 dBTP).
 *   5. Opcionalmente remuxea el video original con la nueva pista de voz limpia sin recodificar el video.
 *
 * Uso CLI:
 *   node limpiar-voz.mjs <entrada.(mp4|mov|wav|mp3|m4a)> <salida.wav> [--modo estudio|suave|agresivo] [--lufs -16] [--pico -1.5] [--reemplazar-video <salida.mp4>] [--sin-deepfilter] [--json]
 */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync } from 'node:fs'
import { asegurarPython } from '../python-piezas.mjs'
import { appDataDir, candidatosPython, resolverBinario, nombreEjecutable, fueraDelAsar } from '../plataforma.mjs'
import fs from 'node:fs/promises'
import os from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { ffmpegBin, ffprobeBin, measureLoudness } from '../medicion.mjs'

const execFileAsync = promisify(execFile)

const MODOS_VALIDOS = new Set(['suave', 'estudio', 'agresivo'])
const ATENUACION_DF = { suave: '24', estudio: '45', agresivo: '100' }

function encontrarDeepFilter() {
  const candidatos = [
    process.env.TRAMA_DEEP_FILTER_BIN,
    join(appDataDir(), 'bin', nombreEjecutable('deep-filter')),
    resolverBinario('deep-filter')
  ].filter(Boolean)
  return candidatos.find((p) => existsSync(p)) || null
}

function encontrarPythonAudio() {
  return candidatosPython().find((p) => existsSync(p)) || null
}

function rutaScript(rel) {
  return fueraDelAsar(fileURLToPath(new URL(rel, import.meta.url)))
}

export async function mejorarVozEstudio(
  entradaPath,
  salidaWavPath,
  { modo = 'estudio', lufs = -16, pico = -1.5, reemplazarVideo = null, usarDeepFilter = true } = {}
) {
  const modoNorm = MODOS_VALIDOS.has(modo) ? modo : 'estudio'
  const entrada = resolve(entradaPath)
  const salida = resolve(salidaWavPath)
  if (!existsSync(entrada)) throw new Error(`No existe el archivo de entrada: ${entrada}`)

  const ffmpeg = ffmpegBin()
  const tmpDir = await fs.mkdtemp(join(os.tmpdir(), `trama-voz-pro-${randomUUID().slice(0, 8)}-`))
  const wavCrudo = join(tmpDir, 'crudo-48k.wav')
  const wavPre = join(tmpDir, 'pre-cadena.wav')
  const wavPost = join(tmpDir, 'post-cadena.wav')

  try {
    await fs.mkdir(dirname(salida), { recursive: true })

    // 1. Extraer audio a WAV 48 kHz mono/estéreo limpio sin compresión
    await execFileAsync(ffmpeg, [
      '-nostdin', '-v', 'error', '-y',
      '-i', entrada,
      '-vn', '-ar', '48000', '-c:a', 'pcm_s24le',
      wavCrudo
    ], { timeout: 120000 })

    // deep-filter drops the last ~30 ms: the final file is padded back so it lasts exactly what the recording does.
    const duracionCruda = Number((await execFileAsync(ffprobeBin(), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wavCrudo])).stdout)
    const antesLoudness = await measureLoudness(wavCrudo).catch(() => null)

    // 2. Supresión neuronal opcional con deep-filter (DeepFilterNet3)
    const dfBin = usarDeepFilter ? encontrarDeepFilter() : null
    let usoDeepFilter = false
    let deepFilter = dfBin ? 'usado' : 'no-instalado'
    let entradaCadena = wavCrudo

    if (dfBin) {
      const dfOutDir = join(tmpDir, 'df-out')
      await fs.mkdir(dfOutDir, { recursive: true })
      try {
        // deep-filter only reads 16-bit WAV (a 24-bit one makes it panic); 3 dB of headroom avoid clipping hot takes.
        const wavDf = join(tmpDir, 'crudo-16b.wav')
        await execFileAsync(ffmpeg, ['-nostdin', '-v', 'error', '-y', '-i', wavCrudo, '-af', 'volume=-3dB', '-c:a', 'pcm_s16le', wavDf], { timeout: 120000 })
        await execFileAsync(dfBin, [
          '-D', '--pf',
          '-a', ATENUACION_DF[modoNorm] || '45',
          '-o', dfOutDir,
          wavDf
        ], { timeout: 180000, maxBuffer: 16 * 1024 * 1024 })
        const candidatoDf = join(dfOutDir, basename(wavDf))
        if (existsSync(candidatoDf)) {
          // If it took the voice away with the noise (singing, odd timbres), its result is dropped. 3 dB are the headroom.
          const tras = await measureLoudness(candidatoDf).catch(() => null)
          if (antesLoudness && tras && !(tras.lufs + 3 > antesLoudness.lufs - 5)) {
            deepFilter = 'descartado'
          } else {
            await fs.copyFile(candidatoDf, wavPre)
            entradaCadena = wavPre
            usoDeepFilter = true
          }
        }
      } catch (err) {
        console.warn('[voz] deep-filter falló; sigo con noisereduce:', String(err.message).split('\n')[0])
        entradaCadena = wavCrudo
        usoDeepFilter = false
        deepFilter = 'fallo'
      }
    }

    // 3. Cadena de estudio en Python (Pedalboard + Noisereduce + Pyloudnorm) o respaldo FFmpeg
    // Python with the studio voice chain; installed on first use, otherwise the FFmpeg fallback below.
    let pyBin = null
    try {
      pyBin = (await asegurarPython({ grupos: ['voz'] })).python
    } catch {
      pyBin = encontrarPythonAudio()
    }
    const pyScript = rutaScript('../../python/procesos/mejorar_voz.py')
    let reportePy = null
    let motor = 'ffmpeg-fallback'

    if (pyBin && existsSync(pyScript)) {
      try {
        const pyArgs = [
          pyScript,
          entradaCadena,
          wavPost,
          '--modo', modoNorm,
          '--lufs', String(lufs),
          '--pico', String(pico),
          ...(usoDeepFilter ? ['--skip-denoise'] : [])
        ]
        const { stdout } = await execFileAsync(pyBin, pyArgs, {
          timeout: 300000,
          maxBuffer: 16 * 1024 * 1024
        })
        const ultimaLinea = String(stdout || '').trim().split('\n').pop()
        reportePy = JSON.parse(ultimaLinea)
        motor = usoDeepFilter
          ? 'deepfilternet3+spotify-pedalboard+pyloudnorm'
          : 'noisereduce+spotify-pedalboard+pyloudnorm'
      } catch (err) {
        reportePy = { avisoPython: err.message }
      }
    }

    if (!existsSync(wavPost)) {
      // Respaldo 100% FFmpeg + masterizar.mjs
      const wavFfmpeg = join(tmpDir, 'ffmpeg-studio.wav')
      const filtro = [
        'highpass=f=80',
        'afftdn=nf=-25:tn=1',
        'equalizer=f=160:t=q:w=1:g=1.8',
        'equalizer=f=320:t=q:w=1.4:g=-2.8',
        'equalizer=f=3200:t=q:w=1.1:g=2.6',
        'highshelf=f=9500:g=1.5',
        'deesser=i=0.35:m=0.5:f=0.5:s=o',
        'acompressor=threshold=-18dB:ratio=3:attack=10:release=110',
        'agate=threshold=-40dB:ratio=2.2'
      ].join(',')
      await execFileAsync(ffmpeg, [
        '-nostdin', '-v', 'error', '-y',
        '-i', entradaCadena,
        '-af', filtro,
        '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s24le',
        wavFfmpeg
      ], { timeout: 180000 })

      const masterScript = rutaScript('../masterizar.mjs')
      if (existsSync(masterScript)) {
        await execFileAsync(process.execPath, [
          masterScript, wavFfmpeg, wavPost, '--lufs', String(lufs), '--pico', String(pico)
        ], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, timeout: 120000 })
      } else {
        await fs.copyFile(wavFfmpeg, wavPost)
      }
      motor = usoDeepFilter ? 'deepfilternet3+ffmpeg-studio' : 'ffmpeg-studio'
    }

    // 4. Toque final de de-esser suave + limitación y verificación EBU R128
    const linTecho = Math.min(1, Math.max(0.1, 10 ** ((pico - 0.1) / 20)))
    await execFileAsync(ffmpeg, [
      '-nostdin', '-v', 'error', '-y',
      '-i', wavPost,
      '-af', `deesser=i=0.25:m=0.5:f=0.5:s=o,aresample=192000,alimiter=limit=${linTecho.toFixed(4)}:attack=1:release=60:level=false,aresample=48000${duracionCruda > 0 ? `,apad=whole_dur=${duracionCruda}` : ''}`,
      '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s24le',
      salida
    ], { timeout: 120000 })

    // Medición EBU R128 real sobre la salida final y reajuste exacto si el de-esser movió >0.5 LU
    let despuesLoudness = await measureLoudness(salida).catch(() => null)
    if (despuesLoudness && Number.isFinite(despuesLoudness.lufs) && Math.abs(despuesLoudness.lufs - lufs) > 0.5) {
      const masterScript = rutaScript('../masterizar.mjs')
      if (existsSync(masterScript)) {
        const tmpRe = join(tmpDir, 're-master.wav')
        await execFileAsync(process.execPath, [
          masterScript, salida, tmpRe, '--lufs', String(lufs), '--pico', String(pico)
        ], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, timeout: 120000 })
        await fs.copyFile(tmpRe, salida)
        despuesLoudness = await measureLoudness(salida).catch(() => despuesLoudness)
      }
    }

    // 5. Si se pidió reemplazar el audio dentro de un video original (remux sin recodificar video)
    let videoSalida = null
    if (reemplazarVideo) {
      const outVid = resolve(reemplazarVideo)
      await fs.mkdir(dirname(outVid), { recursive: true })
      await execFileAsync(ffmpeg, [
        '-nostdin', '-v', 'error', '-y',
        '-i', entrada,
        '-i', salida,
        '-map', '0:v:0', '-map', '1:a:0',
        '-c:v', 'copy',
        '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
        '-shortest', '-movflags', '+faststart',
        outVid
      ], { timeout: 180000 })
      videoSalida = outVid
    }

    // Medir métricas reales del audio crudo (si usó deep-filter antes) y del WAV definitivo tras de-esser/remaster
    const medirConPython = async (wavPath) => {
      if (!pyBin || !existsSync(pyScript)) return null
      try {
        const { stdout } = await execFileAsync(pyBin, [
          '-c',
          `import json, soundfile as sf, sys; sys.path.insert(0, ${JSON.stringify(dirname(pyScript))}); import mejorar_voz as mv; a, s = sf.read(${JSON.stringify(wavPath)}, always_2d=False); m = mv.to_mono_48k(a, int(s)); print(json.dumps(mv.medir_metricas(m, 48000)))`
        ], { timeout: 30000 })
        return JSON.parse(stdout.trim())
      } catch {
        return null
      }
    }

    const crudoStats = usoDeepFilter
      ? ((await medirConPython(wavCrudo)) || reportePy?.antes || {})
      : (reportePy?.antes || (await medirConPython(wavCrudo)) || {})
    const finalStats = (await medirConPython(salida)) || reportePy?.despues || {}

    const antesFinal = {
      lufs: Number.isFinite(antesLoudness?.lufs) ? Number(antesLoudness.lufs.toFixed(2)) : (crudoStats.lufs ?? null),
      truePeak: Number.isFinite(antesLoudness?.truePeak) ? Number(antesLoudness.truePeak.toFixed(2)) : (crudoStats.picoDb ?? null),
      pisoRuidoDb: crudoStats.pisoRuidoDb ?? null
    }
    const despuesFinal = {
      lufs: Number.isFinite(despuesLoudness?.lufs) ? Number(despuesLoudness.lufs.toFixed(2)) : (finalStats.lufs ?? null),
      truePeak: Number.isFinite(despuesLoudness?.truePeak) ? Number(despuesLoudness.truePeak.toFixed(2)) : (finalStats.picoDb ?? null),
      pisoRuidoDb: finalStats.pisoRuidoDb ?? null
    }

    let mejoraSnrDb = reportePy?.mejoraSnrDb ?? null
    if (
      Number.isFinite(antesFinal.lufs) && Number.isFinite(antesFinal.pisoRuidoDb) &&
      Number.isFinite(despuesFinal.lufs) && Number.isFinite(despuesFinal.pisoRuidoDb)
    ) {
      const snrA = antesFinal.lufs - antesFinal.pisoRuidoDb
      const snrD = despuesFinal.lufs - despuesFinal.pisoRuidoDb
      mejoraSnrDb = Number((snrD - snrA).toFixed(2))
    }

    return {
      ok: true,
      entrada,
      salida,
      videoSalida,
      modo: modoNorm,
      motor,
      usoDeepFilter,
      deepFilter,
      duracionSeg: reportePy?.duracionSeg ?? null,
      antes: antesFinal,
      despues: despuesFinal,
      reduccionRuidoDb: mejoraSnrDb,
      mejoraSnrDb,
      tono: reportePy?.tono ?? null
    }
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {})
  }
}

function parseCli(argv) {
  const pos = []
  const opts = { modo: 'estudio', lufs: -16, pico: -1.5, usarDeepFilter: true, json: false, reemplazarVideo: null }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--modo' && argv[i + 1]) opts.modo = argv[++i]
    else if (a === '--lufs' && argv[i + 1]) opts.lufs = Number(argv[++i])
    else if (a === '--pico' && argv[i + 1]) opts.pico = Number(argv[++i])
    else if (a === '--reemplazar-video' && argv[i + 1]) opts.reemplazarVideo = argv[++i]
    else if (a === '--sin-deepfilter') opts.usarDeepFilter = false
    else if (a === '--json') opts.json = true
    else if (!a.startsWith('--')) pos.push(a)
  }
  return { pos, opts }
}

const esMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))
if (esMain) {
  const { pos, opts } = parseCli(process.argv.slice(2))
  if (pos.length < 2) {
    console.error('Uso: node limpiar-voz.mjs <entrada> <salida.wav> [--modo estudio|suave|agresivo] [--lufs -16] [--pico -1.5] [--reemplazar-video <out.mp4>] [--sin-deepfilter] [--json]')
    process.exit(1)
  }
  mejorarVozEstudio(pos[0], pos[1], opts)
    .then((res) => {
      console.log(JSON.stringify(res, null, opts.json ? 0 : 2))
    })
    .catch((err) => {
      console.error(JSON.stringify({ ok: false, error: err.message }))
      process.exit(1)
    })
}
