/**
 * Detector automático de parpadeos (single-frame flicker y cuadros negros) para TRAMA Studio.
 *
 * Decodifica el MP4 a escala reducida (180×320 o 320×180 gris) vía FFmpeg y compara cada frame `i`
 * contra sus vecinos `i-1` e `i+1` en una rejilla de 8×8 celdas:
 *   - Si una región (o el cuadro completo) cambia bruscamente en `i` y vuelve en `i+1`
 *     (ab > 14, bc > 14 y ac < 0.35 * min(ab, bc)), registra un parpadeo de 1 cuadro.
 *   - Causas típicas en Remotion/Chrome headless: usar `<img>` en lugar de `<Img>` de Remotion,
 *     `filter: blur(...)` / `backdropFilter: blur(...)` animados o cajas de subtítulos que
 *     desaparecen 1–2 frames entre frases.
 */
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

const binDe = (nombre, fallback) => {
  const cands = [`/opt/homebrew/bin/${nombre}`, `/usr/local/bin/${nombre}`]
  return cands.find((p) => existsSync(p)) || fallback
}

export async function auditarParpadeoVideo(videoPath, {
  width = 192,
  height = 320,
  umbralDelta = 14,
  ratioRetorno = 0.35,
  fps = 30
} = {}) {
  if (!videoPath || !existsSync(videoPath)) {
    throw new Error(`No existe el video para auditar parpadeo: ${videoPath}`)
  }
  const ffmpeg = binDe('ffmpeg', 'ffmpeg')
  const { stdout } = await execFileAsync(ffmpeg, [
    '-nostdin', '-v', 'error', '-i', videoPath,
    '-vf', `scale=${width}:${height}`,
    '-f', 'rawvideo', '-pix_fmt', 'gray', '-'
  ], { encoding: 'buffer', maxBuffer: 256 * 1024 * 1024, timeout: 60000 })

  const frameSize = width * height
  const totalFrames = Math.floor(stdout.length / frameSize)
  if (totalFrames < 3) {
    return { ok: true, totalFrames, parpadeos: [], framesConParpadeo: 0 }
  }

  const gh = Math.floor(height / 8)
  const gw = Math.floor(width / 8)
  const cellPixels = gh * gw
  const parpadeos = []

  for (let f = 1; f < totalFrames - 1; f++) {
    const offA = (f - 1) * frameSize
    const offB = f * frameSize
    const offC = (f + 1) * frameSize

    let celdasAfectadas = 0
    let maxDelta = 0

    for (let gy = 0; gy < 8; gy++) {
      for (let gx = 0; gx < 8; gx++) {
        let sumAB = 0
        let sumBC = 0
        let sumAC = 0
        const y0 = gy * gh
        const x0 = gx * gw
        for (let y = y0; y < y0 + gh; y++) {
          const row = y * width + x0
          for (let x = 0; x < gw; x++) {
            const p = row + x
            const a = stdout[offA + p]
            const b = stdout[offB + p]
            const c = stdout[offC + p]
            sumAB += Math.abs(a - b)
            sumBC += Math.abs(b - c)
            sumAC += Math.abs(a - c)
          }
        }
        const ab = sumAB / cellPixels
        const bc = sumBC / cellPixels
        const ac = sumAC / cellPixels
        if (ab > umbralDelta && bc > umbralDelta && ac < ratioRetorno * Math.min(ab, bc)) {
          celdasAfectadas++
          maxDelta = Math.max(maxDelta, Math.min(ab, bc))
        }
      }
    }

    if (celdasAfectadas > 0) {
      parpadeos.push({
        frame: f,
        segundo: Number((f / fps).toFixed(2)),
        celdas: celdasAfectadas,
        deltaMax: Number(maxDelta.toFixed(1))
      })
    }
  }

  return {
    ok: parpadeos.length === 0,
    totalFrames,
    framesConParpadeo: parpadeos.length,
    parpadeos: parpadeos.slice(0, 30)
  }
}
