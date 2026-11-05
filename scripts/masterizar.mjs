// Masteriza el audio para redes y broadcast: −16 LUFS integrados y true peak ≤ −1.5 dBTP, en WAV de 48 kHz, 24 bits y estéreo.
const USO = `
Uso:
  node masterizar.mjs <entrada> <salida.wav> [--lufs -16] [--pico -1.5] [--tempo 1.0] [--loudnorm]

La entrada puede ser cualquier archivo con audio (WAV crudo, MP3, un MP4).
Por defecto calibra a -16 LUFS integrados y true peak <= -1.5 dBTP con filtro pasa-altos a 30 Hz
y sobremuestreo a 192 kHz.
Con --loudnorm usa el filtro estándar de dos pasadas o directo con 'loudnorm=I=-16:TP=-1.5:LRA=11'.
Con --tempo o --velocidad aplica el filtro de velocidad 'atempo'.
`
import { copyFileSync, renameSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { ffmpeg, opciones, sonoridad, uso } from './ffmpeg.mjs'

/**
 * Pone el temporal en su sitio. Si el estudio de Sloth está reproduciendo la salida, Windows no deja renombrar encima
 * (EPERM o EBUSY): se reintenta un momento y, si sigue abierta, se copia encima, que sí se puede, y se borra el temporal.
 */
function reemplazar(tmp, salida) {
  for (let i = 0; ; i++) {
    try {
      return renameSync(tmp, salida)
    } catch (e) {
      if (e.code !== 'EPERM' && e.code !== 'EBUSY') throw e
      if (i === 4) break
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200)
    }
  }
  copyFileSync(tmp, salida)
  rmSync(tmp, { force: true })
}

const o = opciones()
uso(o, 2, USO)
const entrada = resolve(o._[0])
const salida = resolve(o._[1])
const objetivo = Number(o.lufs ?? -16)
const techo = Number(o.pico ?? -1.5)
const tempo = Number(o.tempo ?? o.velocidad ?? 1.0)

const antes = sonoridad(entrada)
if (!Number.isFinite(antes.lufs)) {
  console.error('La entrada está en silencio: no hay nada que masterizar.')
  process.exit(1)
}

const tmp = salida + '.tmp.wav'
const atempoFiltro = Math.abs(tempo - 1.0) >= 0.01 ? `atempo=${tempo.toFixed(2)},` : ''

if (o.loudnorm) {
  // Masterización con loudnorm estándar broadcast: loudnorm=I=-16:TP=-1.5:LRA=11
  const filtroLoudnorm = `${atempoFiltro}loudnorm=I=${objetivo}:TP=${techo}:LRA=11,aresample=48000`
  ffmpeg(['-v', 'error', '-i', entrada, '-vn', '-af', filtroLoudnorm, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s24le', tmp])
  reemplazar(tmp, salida)
  const medida = sonoridad(salida)
  console.log(`${salida}`)
  console.log(`antes ${antes.lufs.toFixed(1)} LUFS, pico ${antes.pico.toFixed(1)} dBTP → ahora ${medida.lufs.toFixed(1)} LUFS, pico ${medida.pico.toFixed(1)} dBTP [loudnorm=I=-16:TP=-1.5:LRA=11]`)
  process.exit(0)
}

// Masterización iterativa con limitador a 192 kHz para true peak sin inter-sample clipping
let ganancia = objetivo - antes.lufs
let limite = techo - 0.3
let medida
for (let i = 0; i < 6; i++) {
  const lin = Math.min(1, Math.max(0.0625, 10 ** (limite / 20)))
  const resamplerFiltro = 'aresample=48000'
  ffmpeg(['-v', 'error', '-i', entrada, '-vn', '-af',
    `highpass=f=30,${atempoFiltro}volume=${ganancia.toFixed(2)}dB,aresample=192000,alimiter=limit=${lin.toFixed(4)}:attack=1:release=60:level=false,${resamplerFiltro}`,
    '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s24le', tmp])
  medida = sonoridad(tmp)
  const faltan = objetivo - medida.lufs
  const sobra = medida.pico - techo
  if (Math.abs(faltan) <= 0.3 && sobra <= 0) break
  ganancia += faltan
  if (sobra > 0) limite -= sobra + 0.1
}
reemplazar(tmp, salida)
const ok = Math.abs(objetivo - medida.lufs) <= 0.5 && medida.pico <= techo + 0.05
console.log(`${salida}`)
console.log(`antes ${antes.lufs.toFixed(1)} LUFS, pico ${antes.pico.toFixed(1)} dBTP → ahora ${medida.lufs.toFixed(1)} LUFS, pico ${medida.pico.toFixed(1)} dBTP`)
if (!ok) {
  // Recalibrado con loudnorm=I=-16:TP=-1.5:LRA=11 si la señal es muy dinámica
  console.warn(`Recalibrando con loudnorm=I=-16:TP=-1.5:LRA=11`)
  ffmpeg(['-v', 'error', '-i', salida, '-vn', '-af', `${atempoFiltro}loudnorm=I=${objetivo}:TP=${techo}:LRA=11,aresample=48000`, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s24le', tmp])
  reemplazar(tmp, salida)
  const finalMedida = sonoridad(salida)
  console.log(`ahora ${finalMedida.lufs.toFixed(1)} LUFS, pico ${finalMedida.pico.toFixed(1)} dBTP`)
}
