/**
 * Verificador automático anti-cortes de voz para TRAMA Studio (100% Node.js nativo, sin dependencias).
 *
 * Detecta los 4 fallos que producen palabras cortadas o cortes bruscos en un video:
 *   1. `audio_borde_cortado`: un WAV de voz (locucion.wav o un chunk) empieza o termina en mitad
 *      de una sílaba fuerte (RMS alto en los primeros/últimos 25 ms, síntoma típico de `silenceremove`
 *      o de un recorte brusco sin margen).
 *   2. `silenceremove_prohibido`: un script de audio del proyecto aplica `silenceremove` sobre voz TTS.
 *   3. `corte_escena_en_palabra`: un cambio de escena en `timelineData.ts` ocurre en mitad de una palabra
 *      hablada según `whisper_words.json`.
 *   4. `final_audio_truncado`: la locución final termina con energía alta sin dejar respirar la última sílaba.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

/** Lee un WAV PCM (16-bit int o 32-bit float) y devuelve muestras mono normalizadas [-1, 1] + sampleRate. */
export function leerWavMono(wavPath) {
  const buf = readFileSync(wavPath)
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error(`No es un archivo WAV válido: ${wavPath}`)
  }
  let offset = 12
  let audioFormat = 1
  let numChannels = 1
  let sampleRate = 48000
  let bitsPerSample = 16
  let dataOffset = -1
  let dataSize = 0

  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4)
    const size = buf.readUInt32LE(offset + 4)
    const body = offset + 8
    if (id === 'fmt ' && size >= 16) {
      audioFormat = buf.readUInt16LE(body)
      numChannels = buf.readUInt16LE(body + 2)
      sampleRate = buf.readUInt32LE(body + 4)
      bitsPerSample = buf.readUInt16LE(body + 14)
    } else if (id === 'data') {
      dataOffset = body
      dataSize = Math.min(size, buf.length - body)
      break
    }
    offset = body + size + (size % 2)
  }

  if (dataOffset < 0 || dataSize <= 0) {
    throw new Error(`WAV sin bloque data: ${wavPath}`)
  }

  const bytesPerSample = bitsPerSample / 8
  const frameSize = bytesPerSample * numChannels
  const numFrames = Math.floor(dataSize / frameSize)
  const samples = new Float32Array(numFrames)

  for (let i = 0; i < numFrames; i++) {
    let acc = 0
    for (let ch = 0; ch < numChannels; ch++) {
      const pos = dataOffset + i * frameSize + ch * bytesPerSample
      let v = 0
      if (audioFormat === 3 && bitsPerSample === 32) {
        v = buf.readFloatLE(pos)
      } else if (bitsPerSample === 16) {
        v = buf.readInt16LE(pos) / 32768
      } else if (bitsPerSample === 24) {
        const b0 = buf[pos]
        const b1 = buf[pos + 1]
        const b2 = buf[pos + 2]
        let s = (b2 << 16) | (b1 << 8) | b0
        if (s & 0x800000) s |= ~0xffffff
        v = s / 8388608
      } else if (bitsPerSample === 32) {
        v = buf.readInt32LE(pos) / 2147483648
      }
      acc += v
    }
    samples[i] = acc / numChannels
  }

  return { samples, sampleRate, durationSec: numFrames / sampleRate }
}

function rmsVentana(samples, inicio, fin) {
  const a = Math.max(0, Math.min(samples.length, inicio))
  const b = Math.max(a, Math.min(samples.length, fin))
  if (b <= a) return 0
  let sum = 0
  for (let i = a; i < b; i++) sum += samples[i] * samples[i]
  return Math.sqrt(sum / (b - a))
}

/**
 * Audita un archivo WAV individual para verificar que no tiene palabras cortadas en el inicio o el final.
 */
export function auditarAudioWav(wavPath, {
  ventanaMs = 30,
  umbralInicioRms = 0.035,
  umbralFinalRms = 0.025
} = {}) {
  const { samples, sampleRate, durationSec } = leerWavMono(wavPath)
  const n = Math.max(1, Math.round((ventanaMs / 1000) * sampleRate))
  const headRms = rmsVentana(samples, 0, n)
  const tailRms = rmsVentana(samples, samples.length - n, samples.length)

  const problemas = []
  if (headRms > umbralInicioRms) {
    problemas.push({
      codigo: 'audio_borde_cortado',
      archivo: basename(wavPath),
      borde: 'inicio',
      rms: Number(headRms.toFixed(4)),
      mensaje: `El audio «${basename(wavPath)}» arranca en mitad de una sílaba fuerte (RMS inicial=${headRms.toFixed(3)} > ${umbralInicioRms}). Posible recorte brusco o silenceremove agresivo.`
    })
  }
  if (tailRms > umbralFinalRms) {
    problemas.push({
      codigo: 'audio_borde_cortado',
      archivo: basename(wavPath),
      borde: 'final',
      rms: Number(tailRms.toFixed(4)),
      mensaje: `El audio «${basename(wavPath)}» termina cortado en mitad de una palabra (RMS final=${tailRms.toFixed(3)} > ${umbralFinalRms}). Deja intacto el margen natural del TTS sin silenceremove.`
    })
  }

  return {
    ok: problemas.length === 0,
    archivo: basename(wavPath),
    durationSec: Number(durationSec.toFixed(3)),
    headRms: Number(headRms.toFixed(4)),
    tailRms: Number(tailRms.toFixed(4)),
    problemas
  }
}

/**
 * Audita la carpeta de proyecto completa en busca de cortes bruscos de voz, uso de `silenceremove`
 * en scripts TTS y cambios de escena en mitad de palabras habladas.
 */
export function auditarAudioProyecto(projectDir) {
  const root = resolve(projectDir)
  const errores = []
  const advertencias = []
  const archivosRevisados = []

  const audioDir = join(root, 'audio')
  const locucionWav = join(audioDir, 'locucion.wav')

  // 1. Verificar locucion.wav principal
  if (existsSync(locucionWav)) {
    try {
      const r = auditarAudioWav(locucionWav)
      archivosRevisados.push(r)
      for (const p of r.problemas) {
        errores.push({
          ...p,
          codigo: p.borde === 'final' ? 'final_audio_truncado' : 'audio_borde_cortado'
        })
      }
    } catch {}
  }

  // 2. Verificar chunks activos (el último directorio chunks* o audio/chunks si no hay otro)
  if (existsSync(audioDir)) {
    const subdirs = readdirSync(audioDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && /^chunks/i.test(d.name))
      .map((d) => d.name)
      .sort()
    const chunkDirName = subdirs[subdirs.length - 1]
    if (chunkDirName) {
      const chunkDir = join(audioDir, chunkDirName)
      const wavs = readdirSync(chunkDir)
        .filter((f) => /\.wav$/i.test(f) && !/_raw\.wav$/i.test(f) && !/^gap\.wav$/i.test(f))
        .sort()
      for (const f of wavs) {
        try {
          const r = auditarAudioWav(join(chunkDir, f))
          archivosRevisados.push(r)
          for (const p of r.problemas) errores.push(p)
        } catch {}
      }
    }

    // 3. Detectar uso prohibido de `silenceremove` en el script más reciente de síntesis de audio
    const scriptsAudio = readdirSync(audioDir)
      .filter((f) => /\.(mjs|js|py|sh)$/i.test(f) && /synth|voz|locucion/i.test(f))
      .sort()
    const scriptActivo = scriptsAudio[scriptsAudio.length - 1]
    if (scriptActivo) {
      try {
        const src = readFileSync(join(audioDir, scriptActivo), 'utf8')
        if (/\bsilenceremove\b/i.test(src)) {
          errores.push({
            codigo: 'silenceremove_prohibido',
            archivo: scriptActivo,
            mensaje: `El script «${scriptActivo}» usa FFmpeg \`silenceremove\` sobre voz TTS. Prohibido: recorta consonantes iniciales/finales y produce cortes bruscos entre frases.`
          })
        }
      } catch {}
    }
  }

  // 4. Verificar que ningún corte de escena en timelineData.ts caiga en mitad de una palabra hablada
  const timelinePath = join(root, 'remotion-app', 'src', 'timelineData.ts')
  const whisperPath = join(audioDir, 'whisper_words.json')
  if (existsSync(timelinePath) && existsSync(whisperPath)) {
    try {
      const ts = readFileSync(timelinePath, 'utf8')
      const whisper = JSON.parse(readFileSync(whisperPath, 'utf8'))
      const fpsMatch = /"fps"\s*:\s*(\d+)/.exec(ts)
      const fps = fpsMatch ? Number(fpsMatch[1]) : 30
      const cortes = [...ts.matchAll(/"([a-zA-Z0-9_]+Start)"\s*:\s*(\d+)/g)]
        .map((m) => ({ nombre: m[1], frame: Number(m[2]), sec: Number(m[2]) / fps }))
        .filter((c) => c.frame > 0)

      const palabras = Array.isArray(whisper?.words) ? whisper.words : []
      for (const corte of cortes) {
        const palabraCortada = palabras.find((w) => {
          const s = Number(w.start)
          const e = Number(w.end)
          return Number.isFinite(s) && Number.isFinite(e) && corte.sec > s + 0.04 && corte.sec < e - 0.04
        })
        if (palabraCortada) {
          advertencias.push({
            codigo: 'corte_escena_en_palabra',
            corte: corte.nombre,
            segundo: Number(corte.sec.toFixed(3)),
            palabra: palabraCortada.word,
            mensaje: `El cambio de escena «${corte.nombre}» (${corte.sec.toFixed(2)}s) corta en mitad de la palabra «${palabraCortada.word}» (${palabraCortada.start}–${palabraCortada.end}s).`
          })
        }
      }
    } catch {}
  }

  return {
    ok: errores.length === 0,
    archivosRevisados: archivosRevisados.length,
    errores,
    advertencias
  }
}
