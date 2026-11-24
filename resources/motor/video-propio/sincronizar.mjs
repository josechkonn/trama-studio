#!/usr/bin/env node
/**
 * Sincronizador y ensamblador multi-clip + audio PC separado para «Video Propio».
 *
 * Soporta los 3 flujos reales:
 *   1. Solo 1 o varios clips de video (sin audios externos): toma el audio integrado de cada clip,
 *      lo limpia a calidad de estudio y une todos los clips en 30 fps CFR con sincronía exacta.
 *   2. 1 o varios clips de móvil + 1 audio largo continuo de PC (o M audios separados):
 *      empareja automáticamente qué audio corresponde a qué clip mediante GCC-PHAT sub-milisegundo
 *      + estimación de deriva de reloj (clock drift), silencia al 100% el audio del móvil (-an),
 *      extrae y compensa los segmentos exactos del audio de PC, limpia la voz a Estudio Pro y une todo.
 *   3. Flujo mixto (`--no-estricto`): clips con match usan 100% audio de PC y clips sin audio PC
 *      conservan su audio integrado limpio.
 *
 * Salidas dentro del proyecto:
 *   - edicion/master-camara-30fps.mp4   (solo video 30 fps CFR uniforme, audio del móvil silenciado al 100%)
 *   - edicion/master-voz-cruda.wav      (audio 48 kHz estéreo sincronizado muestra a muestra antes de limpiar)
 *   - edicion/master-voz-estudio.wav    (voz final limpia Estudio Pro, misma duración exacta en muestras)
 *   - edicion/sincronizacion.json       (reporte completo de emparejamiento, offsets, deriva ppm, PSR y orden)
 *
 * Uso CLI:
 *   node sincronizar.mjs <proyecto> [--clips c1.mp4,c2.mp4] [--audios a1.wav,a2.wav] [--formato vertical|horizontal] [--orden auto|entrada] [--sin-limpiar] [--no-estricto] [--json]
 */
import fs from 'node:fs/promises'
import { existsSync, realpathSync, statSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'
import { randomUUID } from 'node:crypto'
import { ffmpegBin } from '../medicion.mjs'
import { mejorarVozEstudio } from './limpiar-voz.mjs'

const exec = promisify(execFile)
const MOTOR_DIR = dirname(fileURLToPath(import.meta.url)).replace(/app\.asar(?=\/|$)/, 'app.asar.unpacked')
const FPS = 30
const SR_AUDIO = 48000
const MUESTRAS_POR_FRAME = SR_AUDIO / FPS // 1600 muestras exactas por frame
const r3 = (v) => Math.round(v * 1000) / 1000
const EXTS_VIDEO = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi'])
const EXTS_AUDIO = new Set(['.wav', '.mp3', '.m4a', '.aac', '.flac', '.ogg', '.opus', '.aif', '.aiff'])

function ffprobeBin() {
  return ffmpegBin().replace(/ffmpeg$/, 'ffprobe')
}

export function encontrarPythonSincronizacion() {
  const candidatos = [
    process.env.TRAMA_PYTHON_BIN,
    join(os.homedir(), 'Library', 'Application Support', 'TRAMA Studio', 'python', 'venv', 'bin', 'python3'),
    '/opt/homebrew/bin/python3',
    '/usr/bin/python3'
  ].filter(Boolean)
  return candidatos.find((p) => existsSync(p)) || 'python3'
}

function rutaScriptPython() {
  return fileURLToPath(new URL('../../python/procesos/sincronizar_audio.py', import.meta.url))
    .replace(/app\.asar(?=\/|$)/, 'app.asar.unpacked')
}

function resolverEntradaSegura(dirReal, p) {
  if (!p || typeof p !== 'string') throw new Error('Ruta de entrada inválida.')
  const abs = isAbsolute(p) ? resolve(p) : resolve(dirReal, p)
  if (!existsSync(abs)) throw new Error(`No existe el archivo: ${p}`)
  const real = realpathSync(abs)
  if (dirReal) {
    const rel = relative(dirReal, real)
    if (!rel || rel === '.' || rel.startsWith('..') || isAbsolute(rel) || !real.startsWith(dirReal + sep)) {
      throw new Error(`Archivo fuera del directorio del proyecto: ${p}`)
    }
  }
  if (!statSync(real).isFile()) throw new Error(`No es un archivo regular: ${p}`)
  return real
}

async function probeMedia(p) {
  const { stdout } = await exec(ffprobeBin(), [
    '-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height', '-of', 'json', p
  ], { maxBuffer: 8 * 1024 * 1024, timeout: 30000 })
  const j = JSON.parse(stdout || '{}')
  const streams = j.streams || []
  const vs = streams.find((s) => s.codec_type === 'video')
  const as = streams.find((s) => s.codec_type === 'audio')
  return {
    path: p,
    duration: Number(j.format?.duration || vs?.duration || as?.duration || 0),
    hasVideo: Boolean(vs),
    hasAudio: Boolean(as),
    width: Number(vs?.width || 0),
    height: Number(vs?.height || 0)
  }
}

/**
 * Invoca `sincronizar_audio.py` (GCC-PHAT sub-ms + deriva de reloj multi-ventana) para
 * emparejar N clips contra M audios externos de PC.
 */
export async function analizarSincronizacionAudio({ clips = [], audios = [], sr = 16000 } = {}) {
  if (!clips.length) throw new Error('Se necesita al menos un clip de video para sincronizar.')
  if (!audios.length) {
    return {
      ok: true,
      sr,
      clips_total: clips.length,
      audios_total: 0,
      clips_sincronizados: 0,
      resultados: []
    }
  }
  const pyBin = encontrarPythonSincronizacion()
  const script = rutaScriptPython()
  if (!existsSync(script)) throw new Error(`No se encontró el script de sincronización: ${script}`)

  const tmpSpec = join(os.tmpdir(), `trama-sync-spec-${randomUUID().slice(0, 8)}.json`)
  await fs.writeFile(tmpSpec, JSON.stringify({ clips, audios, sr }), 'utf8')
  try {
    let stdout = ''
    try {
      const res = await exec(pyBin, [script, '--spec', tmpSpec, '--json'], {
        maxBuffer: 32 * 1024 * 1024,
        timeout: 10 * 60 * 1000
      })
      stdout = res.stdout
    } catch (err) {
      // sincronizar_audio.py devuelve exit code 1 con JSON válido cuando algún clip no hace match
      if (err?.stdout && String(err.stdout).trim().startsWith('{')) {
        stdout = err.stdout
      } else {
        throw new Error(`Error ejecutando sincronizar_audio.py: ${err.stderr || err.message}`)
      }
    }
    return JSON.parse(stdout)
  } finally {
    await fs.rm(tmpSpec, { force: true }).catch(() => {})
  }
}

/**
 * Descubre automáticamente videos y audios subidos en `fuentes/grabaciones/` (respetando `index.json` si existe).
 */
export async function descubrirGrabacionesProyecto(dir) {
  const dirReal = realpathSync(resolve(dir))
  const grabDir = join(dirReal, 'fuentes', 'grabaciones')
  const indexPath = join(grabDir, 'index.json')
  const clips = []
  const audios = []
  const vistos = new Set()

  const agregar = (absPath, kindHint = null) => {
    try {
      const real = resolverEntradaSegura(dirReal, absPath)
      if (vistos.has(real)) return
      const ext = extname(real).toLowerCase()
      if (kindHint === 'video' || (!kindHint && EXTS_VIDEO.has(ext))) {
        vistos.add(real)
        clips.push(real)
      } else if (kindHint === 'audio' || (!kindHint && EXTS_AUDIO.has(ext))) {
        vistos.add(real)
        audios.push(real)
      }
    } catch {}
  }

  if (existsSync(indexPath)) {
    try {
      const lista = JSON.parse(await fs.readFile(indexPath, 'utf8'))
      if (Array.isArray(lista)) {
        for (const item of lista) {
          if (item?.path) agregar(item.path, item.kind || null)
        }
      }
    } catch {}
  }

  if (!clips.length && !audios.length && existsSync(grabDir)) {
    const entries = (await fs.readdir(grabDir)).sort()
    for (const name of entries) {
      if (name.startsWith('.') || name.endsWith('.json') || name.endsWith('.thumb.jpg')) continue
      agregar(join(grabDir, name))
    }
  }

  return { clips, audios }
}

/**
 * Sincroniza y une 1 o varios clips de video con 0, 1 o varios audios de PC en una sola toma maestra
 * bloqueada a 30 fps CFR + 48 kHz estéreo (1600 muestras/frame), con audio del móvil silenciado al 100%
 * cuando se usan audios externos.
 */
export async function sincronizarMultiClip({
  dir,
  clips = null,
  audios = null,
  formato = 'vertical',
  limpiarVoz = true,
  modoVoz = 'estudio',
  usarDeepFilter = true,
  orden = 'auto',
  estricto = true,
  log = () => {}
}) {
  if (!dir) throw new Error('Se requiere la carpeta del proyecto (`dir`).')
  const dirReal = realpathSync(resolve(dir))

  let clipsLista = Array.isArray(clips) ? clips : null
  let audiosLista = Array.isArray(audios) ? audios : null
  if (!clipsLista || !audiosLista) {
    const desc = await descubrirGrabacionesProyecto(dirReal)
    if (!clipsLista) clipsLista = desc.clips
    if (!audiosLista) audiosLista = desc.audios
  }

  const clipsReal = clipsLista.map((c) => resolverEntradaSegura(dirReal, c))
  const audiosReal = audiosLista.map((a) => resolverEntradaSegura(dirReal, a))
  if (!clipsReal.length) {
    throw new Error('No hay clips de video para sincronizar o ensamblar.')
  }

  const vertical = formato !== 'horizontal'
  const W = vertical ? 1080 : 1920
  const H = vertical ? 1920 : 1080
  const edicionDir = join(dirReal, 'edicion')
  await fs.mkdir(edicionDir, { recursive: true })

  // 1. Determinar plan de sincronización por clip
  let planClips = []
  let analisisSync = null

  if (audiosReal.length === 0) {
    // Modo A: solo videos (1 o N clips) -> usar audio integrado de cada clip
    log(`Preparando ${clipsReal.length} clip(s) con su audio integrado…`)
    for (let i = 0; i < clipsReal.length; i++) {
      const info = await probeMedia(clipsReal[i])
      if (!info.hasVideo || info.duration <= 0.1) {
        throw new Error(`El clip ${basename(clipsReal[i])} no contiene pista de video válida.`)
      }
      if (!info.hasAudio) {
        throw new Error(`El clip ${basename(clipsReal[i])} no tiene audio integrado y no se proporcionaron audios externos.`)
      }
      planClips.push({
        clipIndex: i,
        clipPath: clipsReal[i],
        fuenteAudio: 'camara-integrada',
        audioPath: clipsReal[i],
        offsetStartSec: 0,
        speedRatio: 1,
        driftPpm: 0,
        driftMsTotal: 0,
        residualMsMax: 0,
        psr: null,
        envCorr: null,
        trimClipStartSec: 0,
        trimClipEndSec: info.duration,
        audioStartSec: 0,
        audioDuration: info.duration,
        clipDuration: info.duration
      })
    }
  } else {
    // Modo B/C: videos + 1 o M audios separados de PC -> emparejamiento automático GCC-PHAT + deriva
    log(`Analizando sincronización acústica sub-ms (${clipsReal.length} clip(s) × ${audiosReal.length} audio(s) de PC)…`)
    analisisSync = await analizarSincronizacionAudio({ clips: clipsReal, audios: audiosReal })

    if (analisisSync.clips_sincronizados === 0) {
      const detalles = (analisisSync.resultados || [])
        .map((r) => `- ${basename(r.clip_path)}: ${r.error || 'sin coincidencia'}`)
        .join('\n')
      throw new Error(`Ningún clip de video coincidió con los audios de PC proporcionados:\n${detalles}`)
    }

    const noEmparejados = (analisisSync.resultados || []).filter((r) => !r.matched)
    if (noEmparejados.length && estricto) {
      const detalles = noEmparejados
        .map((r) => `- ${basename(r.clip_path)}: ${r.error || 'sin coincidencia'}`)
        .join('\n')
      throw new Error(`No se pudo sincronizar ${noEmparejados.length} clip(s) con ningún audio de PC:\n${detalles}`)
    }

    for (const r of analisisSync.resultados) {
      if (r.matched) {
        planClips.push({
          clipIndex: r.clip_index,
          clipPath: r.clip_path,
          fuenteAudio: 'audio-externo-pc',
          audioIndex: r.audio_index,
          audioPath: r.audio_path,
          offsetStartSec: r.offset_start_sec,
          offsetMs: r.offset_ms,
          speedRatio: r.speed_ratio,
          driftPpm: r.drift_ppm,
          driftMsTotal: r.drift_ms_total,
          residualMsMax: r.residual_ms_max,
          anchorsCount: r.anchors_count,
          psr: r.psr,
          envCorr: r.env_corr,
          trimClipStartSec: r.trim_clip_start_sec,
          trimClipEndSec: r.trim_clip_end_sec,
          audioStartSec: r.audio_start_sec,
          audioDuration: r.audio_duration,
          clipDuration: r.clip_duration
        })
      } else {
        // Modo mixto explícito (--no-estricto): conserva audio integrado del clip sin match
        const info = await probeMedia(r.clip_path)
        if (!info.hasAudio) {
          throw new Error(`El clip sin audio PC (${basename(r.clip_path)}) tampoco tiene audio integrado.`)
        }
        planClips.push({
          clipIndex: r.clip_index,
          clipPath: r.clip_path,
          fuenteAudio: 'camara-integrada',
          audioIndex: null,
          audioPath: r.clip_path,
          offsetStartSec: 0,
          offsetMs: 0,
          speedRatio: 1,
          driftPpm: 0,
          driftMsTotal: 0,
          residualMsMax: 0,
          anchorsCount: 0,
          psr: null,
          envCorr: null,
          trimClipStartSec: 0,
          trimClipEndSec: info.duration,
          audioStartSec: 0,
          audioDuration: info.duration,
          clipDuration: info.duration
        })
      }
    }

    // Orden cronológico automático si todos los clips provienen del mismo audio largo de PC
    if (orden === 'auto' && planClips.length > 1) {
      const audiosExternosUsados = new Set(
        planClips.filter((c) => c.fuenteAudio === 'audio-externo-pc').map((c) => c.audioPath)
      )
      const todosMismoAudioPc = planClips.every((c) => c.fuenteAudio === 'audio-externo-pc') && audiosExternosUsados.size === 1
      if (todosMismoAudioPc) {
        planClips.sort((a, b) => a.audioStartSec - b.audioStartSec)
      }
    }
  }

  // 2. Renderizar cada segmento en frames enteros exactos (video 30 fps CFR -an + audio 48 kHz muestra-exacto)
  const tmpDir = await fs.mkdtemp(join(os.tmpdir(), `trama-sync-build-${randomUUID().slice(0, 8)}-`))
  const ffmpeg = ffmpegBin()
  const segVideos = []
  const segAudios = []
  const segmentosReporte = []
  let frameCursor = 0

  try {
    for (let idx = 0; idx < planClips.length; idx++) {
      const item = planClips[idx]
      const startFrame = Math.max(0, Math.ceil(item.trimClipStartSec * FPS))
      const endFrame = Math.floor(item.trimClipEndSec * FPS)
      const durFrames = endFrame - startFrame
      if (durFrames < 1) {
        throw new Error(`El clip ${basename(item.clipPath)} quedó con duración útil < 1 frame tras sincronizar.`)
      }

      const durExact = durFrames / FPS
      const tClipStartExact = startFrame / FPS
      const speedRatio = Number(item.speedRatio || 1)
      const tAudioStartExact = Math.max(0, item.offsetStartSec + tClipStartExact * speedRatio)
      const durSamples = durFrames * MUESTRAS_POR_FRAME

      const segVid = join(tmpDir, `seg-${String(idx).padStart(3, '0')}.mp4`)
      const segAud = join(tmpDir, `seg-${String(idx).padStart(3, '0')}.wav`)

      log(`Sincronizando clip ${idx + 1}/${planClips.length}: ${basename(item.clipPath)} → ${item.fuenteAudio === 'audio-externo-pc' ? basename(item.audioPath) : 'audio integrado'} (${durExact.toFixed(2)} s, offset ${(item.offsetStartSec * 1000).toFixed(1)} ms, deriva ${item.driftPpm} ppm)…`)

      // Video: 30 fps CFR, resolución uniforme, recorte por frame exacto, SIN AUDIO (-an = 100% silenciado)
      const vf = [
        `fps=${FPS}`,
        `trim=start_frame=${startFrame}:end_frame=${endFrame}`,
        'setpts=PTS-STARTPTS',
        `scale=${W}:${H}:force_original_aspect_ratio=increase`,
        `crop=${W}:${H}`,
        'setsar=1',
        'format=yuv420p'
      ].join(',')

      await exec(ffmpeg, [
        '-nostdin', '-v', 'error', '-y',
        '-i', item.clipPath,
        '-an',
        '-vf', vf,
        '-frames:v', String(durFrames),
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-g', '15',
        '-video_track_timescale', '30000',
        segVid
      ], { maxBuffer: 32 * 1024 * 1024, timeout: 10 * 60 * 1000 })

      // Audio: extraído del audio de PC (o integrado si Modo A), con compensación exacta de clock-drift y longitud exacta en muestras
      const fadeSec = Math.min(0.005, durExact * 0.25)
      let af = ''
      if (Math.abs(item.driftPpm || 0) >= 15 && Math.abs(speedRatio - 1) > 1e-6) {
        const durLeer = durExact * speedRatio + 0.08
        const endLeer = Math.min(item.audioDuration + 0.1, tAudioStartExact + durLeer)
        const rateAdj = (SR_AUDIO * speedRatio).toFixed(6)
        af = [
          `aresample=${SR_AUDIO}`,
          'aformat=channel_layouts=stereo',
          `atrim=start=${tAudioStartExact.toFixed(6)}:end=${endLeer.toFixed(6)}`,
          'asetpts=PTS-STARTPTS',
          `asetrate=${rateAdj}`,
          `aresample=${SR_AUDIO}:resampler=soxr`,
          `apad=whole_len=${durSamples}`,
          `atrim=start_sample=0:end_sample=${durSamples}`,
          'asetpts=PTS-STARTPTS',
          `afade=t=in:d=${fadeSec.toFixed(4)}`,
          `afade=t=out:st=${Math.max(0, durExact - fadeSec).toFixed(4)}:d=${fadeSec.toFixed(4)}`
        ].join(',')
      } else {
        const startSample = Math.max(0, Math.round(tAudioStartExact * SR_AUDIO))
        const endSample = startSample + durSamples
        af = [
          `aresample=${SR_AUDIO}`,
          'aformat=channel_layouts=stereo',
          `atrim=start_sample=${startSample}:end_sample=${endSample}`,
          'asetpts=PTS-STARTPTS',
          `apad=whole_len=${durSamples}`,
          `atrim=start_sample=0:end_sample=${durSamples}`,
          'asetpts=PTS-STARTPTS',
          `afade=t=in:d=${fadeSec.toFixed(4)}`,
          `afade=t=out:st=${Math.max(0, durExact - fadeSec).toFixed(4)}:d=${fadeSec.toFixed(4)}`
        ].join(',')
      }

      await exec(ffmpeg, [
        '-nostdin', '-v', 'error', '-y',
        '-i', item.audioPath,
        '-vn',
        '-af', af,
        '-ar', String(SR_AUDIO), '-ac', '2', '-c:a', 'pcm_s16le',
        segAud
      ], { maxBuffer: 32 * 1024 * 1024, timeout: 10 * 60 * 1000 })

      segVideos.push(segVid)
      segAudios.push(segAud)

      const f0Salida = frameCursor
      const f1Salida = frameCursor + durFrames
      segmentosReporte.push({
        indiceSalida: idx,
        clipIndexOriginal: item.clipIndex,
        clipRel: relative(dirReal, item.clipPath),
        fuenteAudio: item.fuenteAudio,
        audioRel: relative(dirReal, item.audioPath),
        audioMovilSilenciado100: item.fuenteAudio === 'audio-externo-pc',
        offsetStartSeg: item.offsetStartSec,
        offsetMs: Math.round(item.offsetStartSec * 1000 * 100) / 100,
        speedRatio,
        driftPpm: item.driftPpm,
        driftMsTotal: item.driftMsTotal,
        residualMsMax: item.residualMsMax,
        psr: item.psr,
        envCorr: item.envCorr,
        trimClipStartFrame: startFrame,
        trimClipEndFrame: endFrame,
        audioStartSec: r3(tAudioStartExact),
        f0Salida,
        f1Salida,
        durFrames,
        t0Salida: r3(f0Salida / FPS),
        t1Salida: r3(f1Salida / FPS)
      })
      frameCursor = f1Salida
    }

    // 3. Concatenar video maestro (solo video CFR 30 fps, sin audio móvil) y audio maestro crudo
    const masterVideo = join(edicionDir, 'master-camara-30fps.mp4')
    const masterVozCruda = join(edicionDir, 'master-voz-cruda.wav')
    const masterVozEstudio = join(edicionDir, 'master-voz-estudio.wav')

    if (segVideos.length === 1) {
      await fs.copyFile(segVideos[0], masterVideo)
      await fs.copyFile(segAudios[0], masterVozCruda)
    } else {
      log(`Uniendo ${segVideos.length} clips sincronizados en pista maestra única…`)
      const listTxt = join(tmpDir, 'concat-video.txt')
      await fs.writeFile(listTxt, segVideos.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'), 'utf8')
      await exec(ffmpeg, [
        '-nostdin', '-v', 'error', '-y',
        '-f', 'concat', '-safe', '0', '-i', listTxt,
        '-an', '-c:v', 'copy', '-movflags', '+faststart',
        masterVideo
      ], { maxBuffer: 32 * 1024 * 1024, timeout: 10 * 60 * 1000 })

      const listAudTxt = join(tmpDir, 'concat-audio.txt')
      await fs.writeFile(listAudTxt, segAudios.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'), 'utf8')
      await exec(ffmpeg, [
        '-nostdin', '-v', 'error', '-y',
        '-f', 'concat', '-safe', '0', '-i', listAudTxt,
        '-ar', String(SR_AUDIO), '-ac', '2', '-c:a', 'pcm_s16le',
        masterVozCruda
      ], { maxBuffer: 32 * 1024 * 1024, timeout: 10 * 60 * 1000 })
    }

    // 4. Limpieza de voz Estudio Pro sobre la pista maestra (preservando duración exacta en muestras)
    let reporteVoz = null
    let vozFinal = masterVozCruda
    if (limpiarVoz) {
      log('Limpiando y mejorando la voz maestra sincronizada (Estudio Pro)…')
      const tmpLimpia = join(tmpDir, 'voz-limpia-raw.wav')
      reporteVoz = await mejorarVozEstudio(masterVozCruda, tmpLimpia, {
        modo: modoVoz,
        lufs: -16,
        pico: -1.5,
        usarDeepFilter
      })
      // Alinear duración exactamente a frameCursor * 1600 muestras (compensa si algún filtro añadió < 1 ms de cola)
      const totalSamples = frameCursor * MUESTRAS_POR_FRAME
      await exec(ffmpeg, [
        '-nostdin', '-v', 'error', '-y',
        '-i', tmpLimpia,
        '-af', `aresample=${SR_AUDIO},aformat=channel_layouts=stereo,apad=whole_len=${totalSamples},atrim=start_sample=0:end_sample=${totalSamples},asetpts=PTS-STARTPTS`,
        '-ar', String(SR_AUDIO), '-ac', '2', '-c:a', 'pcm_s16le',
        masterVozEstudio
      ], { maxBuffer: 32 * 1024 * 1024, timeout: 120000 })
      vozFinal = masterVozEstudio
    }

    // 5. Verificación final del ensamblaje
    const [probeVid, probeAud] = await Promise.all([probeMedia(masterVideo), probeMedia(vozFinal)])
    if (probeVid.hasAudio) {
      throw new Error('Error interno: master-camara-30fps.mp4 no debe contener pista de audio del móvil.')
    }
    const desfaseDuracionMs = Math.round(Math.abs(probeVid.duration - probeAud.duration) * 1000 * 100) / 100
    if (desfaseDuracionMs > 45) {
      throw new Error(`Desfase de duración inesperado entre video maestro (${probeVid.duration} s) y voz maestra (${probeAud.duration} s).`)
    }

    const reporte = {
      ok: true,
      modo: audiosReal.length > 0 ? (segmentosReporte.every((s) => s.fuenteAudio === 'audio-externo-pc') ? 'pc-externo-100%' : 'mixto') : 'audio-integrado',
      formato,
      ancho: W,
      alto: H,
      fps: FPS,
      totalFrames: frameCursor,
      duracionSeg: r3(frameCursor / FPS),
      desfaseDuracionMs,
      audioMovilEliminado: true,
      masterVideoPath: masterVideo,
      masterVideoRel: relative(dirReal, masterVideo),
      masterVozCrudaRel: relative(dirReal, masterVozCruda),
      masterVozPath: vozFinal,
      masterVozRel: relative(dirReal, vozFinal),
      clipsTotal: clipsReal.length,
      audiosExternosTotal: audiosReal.length,
      segmentos: segmentosReporte,
      mejoraVoz: reporteVoz ? {
        motor: reporteVoz.motor,
        lufsAntes: reporteVoz.antes?.lufs ?? null,
        lufsDespues: reporteVoz.despues?.lufs ?? null,
        truePeak: reporteVoz.despues?.truePeak ?? null,
        reduccionRuidoDb: reporteVoz.reduccionRuidoDb ?? null
      } : null,
      creadoEn: new Date().toISOString()
    }

    await fs.writeFile(join(edicionDir, 'sincronizacion.json'), JSON.stringify(reporte, null, 2), 'utf8')
    return reporte
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {})
  }
}

const esMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))
if (esMain) {
  const args = process.argv.slice(2)
  const pos = []
  let clips = null
  let audios = null
  let formato = 'vertical'
  let orden = 'auto'
  let limpiarVoz = true
  let modoVoz = 'estudio'
  let estricto = true
  let json = false
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--clips' && args[i + 1]) clips = args[++i].split(',').map((s) => s.trim()).filter(Boolean)
    else if (a === '--audios' && args[i + 1]) audios = args[++i].split(',').map((s) => s.trim()).filter(Boolean)
    else if (a === '--formato' && args[i + 1]) formato = args[++i]
    else if (a === '--orden' && args[i + 1]) orden = args[++i]
    else if (a === '--modo-voz' && args[i + 1]) modoVoz = args[++i]
    else if (a === '--sin-limpiar') limpiarVoz = false
    else if (a === '--no-estricto') estricto = false
    else if (a === '--json') json = true
    else if (!a.startsWith('--')) pos.push(a)
  }
  const dir = resolve(pos[0] || '.')
  sincronizarMultiClip({
    dir,
    clips,
    audios,
    formato,
    orden,
    limpiarVoz,
    modoVoz,
    estricto,
    log: (m) => !json && console.log(`· ${m}`)
  })
    .then((rep) => {
      if (json) {
        console.log(JSON.stringify(rep, null, 2))
      } else {
        console.log(`✔ Sincronización completada (${rep.modo}): ${rep.clipsTotal} clip(s) → ${rep.duracionSeg} s (${rep.totalFrames} frames @ ${rep.fps} fps)`)
        console.log(`  Video maestro (audio móvil 0%): ${rep.masterVideoRel}`)
        console.log(`  Voz maestra sincronizada: ${rep.masterVozRel}`)
        for (const s of rep.segmentos) {
          console.log(`  - [${s.t0Salida}–${s.t1Salida} s] ${basename(s.clipRel)} ← ${basename(s.audioRel)} (${s.fuenteAudio}, offset ${s.offsetMs} ms, deriva ${s.driftPpm} ppm, PSR ${s.psr ?? '—'})`)
        }
      }
      process.exit(0)
    })
    .catch((err) => {
      console.error(json ? JSON.stringify({ ok: false, error: err.message }) : `✘ ${err.message}`)
      process.exit(1)
    })
}
