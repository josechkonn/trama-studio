#!/usr/bin/env node
/**
 * Auditoría integral del video final de «video-propio»:
 *   1. Técnica (ffprobe): códec H.264, yuv420p, resolución/orientación, FPS 24–60, audio estéreo 48 kHz.
 *   2. Audio (EBU R128 + silencios): sonoridad en [-17, -12] LUFS (ideal -14), True Peak <= 0 dBTP (aviso sobre -1), sin huecos muertos.
 *   3. Movimiento y continuidad (comprobar-movimiento.mjs): sin cuadros congelados, negros, destellos ni cuadros rotos (parpadeo = solo aviso).
 *   4. Hoja de revisión visual (8 fotogramas) para inspección multimodal.
 *
 * Uso CLI:
 *   node comprobar-video-propio.mjs <video.mp4> [--formato vertical|horizontal] [--quieto 2.5] [--hoja <ruta.png>] [--json]
 */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ffmpegBin, measureLoudness } from '../medicion.mjs'
import { leerCuadros, medir, parpadeos, cuadrosRotos } from '../flujo/comprobar-movimiento.mjs'

const execFileAsync = promisify(execFile)
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
const ffprobeBin = () => ffmpegBin().replace(/ffmpeg$/, 'ffprobe')

export const POLITICA_SONORIDAD_FINAL = {
  lufsObjetivo: -14,
  lufsMin: -17.0,
  lufsMax: -12.0,
  truePeakMax: -1.0
}

export async function detectarSilenciosAudio(audioPath, { minDur = 0.35, noiseDb = -38, throwOnError = true } = {}) {
  try {
    const { stderr } = await execFileAsync(ffmpegBin(), [
      '-hide_banner', '-nostats', '-i', audioPath,
      '-af', `silencedetect=noise=${noiseDb}dB:d=${minDur}`,
      '-f', 'null', '-'
    ], { maxBuffer: 16 * 1024 * 1024, timeout: 60000 })

    const silencios = []
    let inicio = null
    for (const linea of stderr.split('\n')) {
      const ms = /silence_start:\s*([0-9.]+)/.exec(linea)
      if (ms) inicio = Number(ms[1])
      const me = /silence_end:\s*([0-9.]+)\s*\|\s*silence_duration:\s*([0-9.]+)/.exec(linea)
      if (me) {
        silencios.push({
          inicio: r2(inicio ?? Math.max(0, Number(me[1]) - Number(me[2]))),
          fin: r2(Number(me[1])),
          duracionSeg: r2(Number(me[2]))
        })
        inicio = null
      }
    }
    return silencios
  } catch (err) {
    if (throwOnError) {
      throw new Error(`Fallo en silencedetect sobre ${audioPath}: ${err.message}`)
    }
    return []
  }
}

export async function generarHojaRevision(videoPath, hojaOut) {
  const hojaScript = fileURLToPath(new URL('../hoja.mjs', import.meta.url)).replace(/app\.asar(?=\/|$)/, 'app.asar.unpacked')
  await fs.mkdir(dirname(hojaOut), { recursive: true })
  if (existsSync(hojaScript)) {
    try {
      await execFileAsync(process.execPath, [hojaScript, videoPath, hojaOut, '--n', '8'], {
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        timeout: 45000
      })
      if (existsSync(hojaOut)) return hojaOut
    } catch {}
  }
  // Respaldo simple con FFmpeg
  await execFileAsync(ffmpegBin(), [
    '-nostdin', '-v', 'error', '-y',
    '-i', videoPath,
    '-vf', 'fps=1/max(0.5\\,duration/8),scale=320:-2,tile=4x2',
    '-frames:v', '1', hojaOut
  ], { timeout: 30000 }).catch(() => {})
  return existsSync(hojaOut) ? hojaOut : null
}

export async function comprobarVideoPropio(
  videoPath,
  { formato = 'vertical', quietoMax = 2.5, hojaOut = null, generarHoja = true, intencionales = [], vozEditadaPath = null, maxSilencioVoz = 0.55 } = {}
) {
  const ruta = resolve(videoPath)
  if (!existsSync(ruta)) throw new Error(`No existe el video: ${ruta}`)

  const errores = []
  const avisos = []

  // 1. Auditoría técnica con ffprobe
  const { stdout } = await execFileAsync(ffprobeBin(), [
    '-v', 'error', '-show_streams', '-show_format', '-of', 'json', ruta
  ], { maxBuffer: 8 * 1024 * 1024, timeout: 30000 })
  const probe = JSON.parse(stdout)
  const vStream = (probe.streams || []).find((s) => s.codec_type === 'video')
  const aStream = (probe.streams || []).find((s) => s.codec_type === 'audio')

  if (!vStream) errores.push('El archivo no contiene una pista de video.')
  const width = Number(vStream?.width || 0)
  const height = Number(vStream?.height || 0)
  const duration = r2(Number(probe.format?.duration || vStream?.duration || 0))
  const rateParts = String(vStream?.avg_frame_rate || vStream?.r_frame_rate || '30/1').split('/').map(Number)
  const fps = r2(rateParts[1] ? rateParts[0] / rateParts[1] : rateParts[0] || 30)

  if (duration <= 0.2) errores.push(`Duración inválida o demasiado corta (${duration} s).`)
  if (vStream) {
    if (vStream.codec_name !== 'h264') avisos.push(`Códec de video «${vStream.codec_name}» (recomendado: h264).`)
    if (vStream.pix_fmt !== 'yuv420p') errores.push(`Formato de píxel «${vStream.pix_fmt}» incompatible en móviles (se requiere yuv420p).`)
    if (fps < 23.5 || fps > 60.5) errores.push(`FPS fuera de rango estándar (${fps} fps; esperado 24–60 fps).`)

    const esperadoVertical = formato !== 'horizontal'
    const ratio = height > 0 ? width / height : 0
    const ratioEsperado = esperadoVertical ? 9 / 16 : 16 / 9
    if (esperadoVertical && width >= height) {
      errores.push(`Resolución ${width}×${height} no es vertical 9:16.`)
    } else if (!esperadoVertical && height >= width) {
      errores.push(`Resolución ${width}×${height} no es horizontal 16:9.`)
    } else if (Math.abs(ratio - ratioEsperado) > 0.08) {
      errores.push(`Relación de aspecto ${width}×${height} se desvía de ${esperadoVertical ? '9:16' : '16:9'}.`)
    } else if (Math.min(width, height) < 720) {
      avisos.push(`Resolución ${width}×${height} por debajo de HD (recomendado ${esperadoVertical ? '1080×1920' : '1920×1080'}).`)
    }
  }

  // 2. Auditoría de audio (EBU R128 + silencios muertos)
  let loudness = null
  let silencios = []
  if (!aStream) {
    errores.push('El video no contiene pista de audio.')
  } else {
    if (Number(aStream.sample_rate) !== 48000) avisos.push(`Frecuencia de muestreo ${aStream.sample_rate} Hz (recomendado 48000 Hz).`)
    if (Number(aStream.channels) < 2) avisos.push('La pista de audio es mono (se recomienda estéreo).')
    loudness = await measureLoudness(ruta).catch(() => null)
    if (!loudness || !Number.isFinite(loudness.lufs)) {
      errores.push('No se pudo medir la sonoridad EBU R128 (¿audio completamente mudo?).')
    } else {
      // Rango medido en TikToks tech con buen alcance (ideal -14 LUFS, techo obligatorio <= -1.0 dBTP).
      if (loudness.lufs < POLITICA_SONORIDAD_FINAL.lufsMin || loudness.lufs > POLITICA_SONORIDAD_FINAL.lufsMax) {
        errores.push(`Sonoridad ${loudness.lufs.toFixed(1)} LUFS fuera del rango objetivo (${POLITICA_SONORIDAD_FINAL.lufsMin} a ${POLITICA_SONORIDAD_FINAL.lufsMax} LUFS; ideal ${POLITICA_SONORIDAD_FINAL.lufsObjetivo} LUFS).`)
      }
      if (loudness.truePeak > POLITICA_SONORIDAD_FINAL.truePeakMax) {
        errores.push(`True Peak ${loudness.truePeak.toFixed(1)} dBTP supera el techo obligatorio de ${POLITICA_SONORIDAD_FINAL.truePeakMax.toFixed(1)} dBTP.`)
      }
    }
    try {
      silencios = await detectarSilenciosAudio(ruta, { minDur: 1.5, noiseDb: -42, throwOnError: true })
    } catch (err) {
      errores.push(err.message)
    }
    for (const s of silencios) {
      const enMedio = s.inicio > 0.4 && s.fin < duration - 0.4
      if (enMedio && s.duracionSeg > 2.5) {
        errores.push(`Silencio muerto de ${s.duracionSeg} s (${s.inicio}–${s.fin} s) en mitad del video.`)
      } else if (enMedio) {
        avisos.push(`Pausa silenciosa larga de ${s.duracionSeg} s (${s.inicio}–${s.fin} s).`)
      }
    }
    if (vozEditadaPath && existsSync(vozEditadaPath)) {
      try {
        const silVoz = await detectarSilenciosAudio(vozEditadaPath, { minDur: maxSilencioVoz, noiseDb: -38, throwOnError: true })
        for (const s of silVoz) {
          const enMedio = s.inicio > 0.25 && s.fin < duration - 0.25
          if (enMedio) {
            errores.push(`Pausa sin audio de ${s.duracionSeg} s (${s.inicio}–${s.fin} s) en la pista de voz editada (máx ${maxSilencioVoz} s).`)
          }
        }
      } catch (err) {
        errores.push(err.message)
      }
    }
  }

  // 3. Auditoría de movimiento, congelamientos, destellos y cuadros rotos
  const cuadros = leerCuadros(ruta)
  const m = medir(cuadros)
  const { dif, luz, corte, n } = m
  const fpsMed = m.fps

  // Tramos completamente congelados (dif < 0.15)
  const congelados = []
  let ini = -1
  for (let i = 0; i <= dif.length; i++) {
    const q = i < dif.length && dif[i] < 0.15
    if (q && ini < 0) ini = i
    if (!q && ini >= 0) {
      const d = (i - ini) / fpsMed
      if (d > 1.0) congelados.push({ desde: r2((ini + 1) / fpsMed), hasta: r2((i + 1) / fpsMed), duracionSeg: r2(d) })
      ini = -1
    }
  }
  let tramoCongeladoMax = 0
  for (const c of congelados) {
    tramoCongeladoMax = Math.max(tramoCongeladoMax, c.duracionSeg)
    if (c.duracionSeg > quietoMax) {
      errores.push(`Imagen congelada ${c.duracionSeg} s (${c.desde}–${c.hasta} s) sin variación de píxeles.`)
    } else if (c.duracionSeg > 1.5) {
      avisos.push(`Imagen muy quieta ${c.duracionSeg} s (${c.desde}–${c.hasta} s).`)
    }
  }

  // Cuadros negros accidentales en medio del video y destellos
  // Golpes que el motor de montaje pone a propósito, tipados por efecto esperado.
  const normalizadosInt = (Array.isArray(intencionales) ? intencionales : []).map((ev) => {
    if (Array.isArray(ev)) return { t0: Number(ev[0]), t1: Number(ev[1]), tipo: 'generico' }
    return { t0: Number(ev?.t0 ?? 0), t1: Number(ev?.t1 ?? 0), tipo: String(ev?.tipo || 'generico') }
  })
  const PERMISOS = {
    negro: new Set(['generico', 'palabra', 'golpe-palabra', 'bn', 'golpe-bn']),
    destello: new Set(['generico', 'bn', 'golpe-bn', 'sacudida', 'golpe-sacudida', 'palabra', 'golpe-palabra']),
    roto: new Set(['generico', 'sacudida', 'golpe-sacudida', 'palabra', 'golpe-palabra', 'polaroid', 'golpe-polaroid'])
  }
  const aProposito = (i, clase) => {
    const t = i / fpsMed
    const permitidos = PERMISOS[clase] || PERMISOS.negro
    return normalizadosInt.some((ev) => permitidos.has(ev.tipo) && t >= ev.t0 - 0.1 && t <= ev.t1 + 0.1)
  }
  const margenFinal = Math.max(2, Math.round(fpsMed * 0.6))
  for (let i = 3; i < n - margenFinal; i++) {
    if (luz[i] < 6 && luz[i - 3] > 28 && !aProposito(i, 'negro')) {
      errores.push(`Cuadro negro accidental en ${(i / fpsMed).toFixed(2)} s.`)
      break
    }
  }
  for (let i = 1; i + 2 < n; i++) {
    if (luz[i] - luz[i - 1] > 70 && luz[i] - luz[i + 2] > 70 && !aProposito(i, 'destello')) {
      errores.push(`Destello brusco en ${(i / fpsMed).toFixed(2)} s.`)
      break
    }
  }
  for (const r of cuadrosRotos(m)) {
    if (aProposito(r.desde, 'roto')) continue
    errores.push(`Cuadro roto detectado en ${(r.desde / fpsMed).toFixed(2)} s.`)
  }
  // En grabación real, manos que gesticulan, cortes cada 1–2 s y subtítulos palabra por palabra
  // dan el mismo patrón que un parpadeo: es solo aviso, a revisar en la hoja, nunca motivo para quitar ritmo.
  const tramosParpadeo = parpadeos(m, null)
  if (tramosParpadeo.length) {
    const lista = tramosParpadeo.slice(0, 3).map((p) => `${p.desde.toFixed(2)}–${p.hasta.toFixed(2)} s`).join(', ')
    avisos.push(`Posible parpadeo en ${tramosParpadeo.length} tramo(s) (${lista}${tramosParpadeo.length > 3 ? '…' : ''}). Revísalo en la hoja: si son gestos, cortes o el resaltado de subtítulos, está bien; NO bajes el ritmo por esto.`)
  }

  let sumaDif = 0
  let quietos = 0
  const cortes = []
  for (let i = 0; i < dif.length; i++) {
    sumaDif += dif[i]
    if (dif[i] < 0.35) quietos++
    if (corte[i] > 0.32 && dif[i] > 16 && (i === 0 || dif[i - 1] < dif[i] * 0.45)) {
      cortes.push(r2((i + 1) / fpsMed))
    }
  }

  const movimientoMedio = r2(sumaDif / Math.max(1, dif.length))
  const quietoPorCiento = Math.round((quietos / Math.max(1, dif.length)) * 100)
  const cortesPorMinuto = duration > 0 ? r2((cortes.length / duration) * 60) : 0

  // 4. Hoja de revisión visual
  let hojaPath = null
  if (generarHoja) {
    const destinoHoja = hojaOut ? resolve(hojaOut) : join(dirname(ruta), 'hoja-revision.png')
    hojaPath = await generarHojaRevision(ruta, destinoHoja)
  }

  return {
    ok: errores.length === 0,
    videoPath: ruta,
    hojaPath,
    tecnica: {
      width,
      height,
      fps,
      duration,
      codec: vStream?.codec_name || null,
      pixFmt: vStream?.pix_fmt || null,
      audioCodec: aStream?.codec_name || null,
      sampleRate: aStream ? Number(aStream.sample_rate) : null,
      channels: aStream ? Number(aStream.channels) : null
    },
    audio: {
      lufs: loudness && Number.isFinite(loudness.lufs) ? r2(loudness.lufs) : null,
      truePeak: loudness && Number.isFinite(loudness.truePeak) ? r2(loudness.truePeak) : null,
      silenciosLargos: silencios
    },
    movimiento: {
      movimientoMedio,
      quietoPorCiento,
      tramoCongeladoMax: r2(tramoCongeladoMax),
      cambiosPlano: cortes.length,
      cortesPorMinuto
    },
    errores,
    avisos
  }
}

const esMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))
if (esMain) {
  const args = process.argv.slice(2)
  const pos = []
  let formato = 'vertical'
  let quietoMax = 2.5
  let hojaOut = null
  let vozEditadaPath = null
  let intencionales = []
  let json = false
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--formato' && args[i + 1]) formato = args[++i]
    else if (a === '--quieto' && args[i + 1]) quietoMax = Number(args[++i])
    else if (a === '--hoja' && args[i + 1]) hojaOut = args[++i]
    else if (a === '--voz' && args[i + 1]) vozEditadaPath = args[++i]
    else if (a === '--intencionales' && args[i + 1]) {
      const val = args[++i]
      if (existsSync(val)) {
        const parsed = JSON.parse(await fs.readFile(val, 'utf8'))
        intencionales = Array.isArray(parsed) ? parsed : (parsed.intencionales || [])
      } else {
        intencionales = JSON.parse(val)
      }
    }
    else if (a === '--json') json = true
    else if (!a.startsWith('--')) pos.push(a)
  }
  if (!pos[0]) {
    console.error('Uso: node comprobar-video-propio.mjs <video.mp4> [--formato vertical|horizontal] [--quieto 2.5] [--hoja <ruta.png>] [--voz <voz-editada.wav>] [--intencionales <json|archivo>] [--json]')
    process.exit(2)
  }
  comprobarVideoPropio(pos[0], { formato, quietoMax, hojaOut, vozEditadaPath, intencionales })
    .then((res) => {
      if (json) {
        console.log(JSON.stringify(res, null, 2))
      } else {
        console.log(`Auditoría Video Propio · ${res.tecnica.width}×${res.tecnica.height} @ ${res.tecnica.fps} fps · ${res.tecnica.duration} s`)
        console.log(`  Audio: ${res.audio.lufs ?? '?'} LUFS · pico ${res.audio.truePeak ?? '?'} dBTP · silencios >1.5s: ${res.audio.silenciosLargos.length}`)
        console.log(`  Movimiento: medio ${res.movimiento.movimientoMedio} · quieto ${res.movimiento.quietoPorCiento}% · cambios de plano ${res.movimiento.cambiosPlano} (${res.movimiento.cortesPorMinuto}/min)`)
        for (const e of res.errores) console.log(`✘ ${e}`)
        for (const a of res.avisos) console.log(`⚠ ${a}`)
        if (res.ok) console.log('✔ Auditoría superada.')
      }
      process.exit(res.ok ? 0 : 1)
    })
    .catch((err) => {
      console.error(JSON.stringify({ ok: false, error: err.message }))
      process.exit(1)
    })
}
