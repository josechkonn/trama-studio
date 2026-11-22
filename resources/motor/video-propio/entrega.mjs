/**
 * Recolector de croquis (Fase 3) y entrega final verificada (Fase 5) para el estilo «video-propio».
 */
import fs from 'node:fs/promises'
import { existsSync, statSync, readdirSync, readFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join, resolve, extname, relative, isAbsolute } from 'node:path'
import { ffmpegBin } from '../medicion.mjs'
import { comprobarVideoPropio } from './comprobar-video-propio.mjs'

const execFileAsync = promisify(execFile)
const ffprobeBin = () => ffmpegBin().replace(/ffmpeg$/, 'ffprobe')
const fileUrl = (p) => `/api/workspace/file?path=${encodeURIComponent(p)}&t=${Date.now()}`

const dentroDe = (raiz, candidato) => {
  if (!candidato) return false
  const rel = relative(resolve(raiz), resolve(candidato))
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

export async function leerEstadoVideoPropio(cwd) {
  const ruta = join(cwd, 'fuentes', 'video-propio-estado.json')
  try {
    if (existsSync(ruta)) return JSON.parse(await fs.readFile(ruta, 'utf8'))
  } catch {}
  return { fase: 'inicio', grabaciones: [] }
}

export async function guardarEstadoVideoPropio(cwd, estado) {
  const dir = join(cwd, 'fuentes')
  await fs.mkdir(dir, { recursive: true })
  const ruta = join(dir, 'video-propio-estado.json')
  const actual = await leerEstadoVideoPropio(cwd)
  const nuevo = { ...actual, ...estado, actualizadoEn: new Date().toISOString() }
  await fs.writeFile(ruta, JSON.stringify(nuevo, null, 2), 'utf8')
  return nuevo
}

export async function leerGrabacionesUsuario(cwd) {
  const ruta = join(cwd, 'fuentes', 'grabaciones', 'index.json')
  try {
    if (existsSync(ruta)) {
      const lista = JSON.parse(await fs.readFile(ruta, 'utf8'))
      if (Array.isArray(lista)) {
        return lista.filter((g) => g?.path && existsSync(g.path))
      }
    }
  } catch {}
  return []
}

export function recolectarCroquisProyecto(cwd) {
  const croquisJsonPath = join(cwd, 'guiones', 'croquis.json')
  const croquisDir = join(cwd, 'croquis')
  let parsed = null
  try {
    if (existsSync(croquisJsonPath)) parsed = JSON.parse(readFileSync(croquisJsonPath, 'utf8'))
  } catch {}

  const storyboardPath = existsSync(join(croquisDir, 'storyboard.png')) ? join(croquisDir, 'storyboard.png') : null
  let escenasRaw = Array.isArray(parsed?.escenas) ? parsed.escenas : []

  if (!escenasRaw.length && existsSync(croquisDir)) {
    const pngs = readdirSync(croquisDir)
      .filter((f) => /^escena-\d+\.png$/i.test(f))
      .sort()
    escenasRaw = pngs.map((f, idx) => ({
      numero: idx + 1,
      nombre: `Escena ${idx + 1}`,
      plano: 'plano-medio',
      duracionSeg: 3
    }))
  }

  if (!escenasRaw.length && !storyboardPath) return null

  const escenas = escenasRaw.map((e, i) => {
    const numero = e.numero ?? (i + 1)
    const numStr = String(numero).padStart(2, '0')
    const pngCand = join(croquisDir, `escena-${numStr}.png`)
    const svgCand = join(croquisDir, `escena-${numStr}.svg`)
    const pngPath = existsSync(pngCand) ? pngCand : null
    const svgPath = existsSync(svgCand) ? svgCand : null
    return {
      numero,
      nombre: e.nombre || `Escena ${numero}`,
      plano: e.plano || 'plano-medio',
      duracionSeg: Number(e.duracionSeg) || 3,
      movimientoCamara: e.movimientoCamara || 'fija',
      queDecir: e.queDecir || e.locucion || '',
      queHacer: e.queHacer || e.direccionVisual || '',
      enEdicion: e.enEdicion || '',
      pngPath,
      svgPath,
      croquisUrl: pngPath ? fileUrl(pngPath) : undefined
    }
  })

  const completo = Boolean(storyboardPath && escenas.length > 0 && escenas.every((e) => Boolean(e.pngPath)))
  if (!storyboardPath && !escenas.some((e) => Boolean(e.pngPath))) {
    return null
  }

  return {
    titulo: parsed?.titulo || 'Guía de rodaje',
    formato: parsed?.formato || 'vertical',
    referenciaViral: parsed?.referenciaViral || null,
    guiaGeneral: parsed?.guiaGeneral || null,
    storyboardPath,
    storyboardUrl: storyboardPath ? fileUrl(storyboardPath) : undefined,
    completo,
    escenas
  }
}

async function probeVideo(videoPath) {
  const { stdout } = await execFileAsync(ffprobeBin(), [
    '-v', 'error', '-show_streams', '-show_format', '-of', 'json', videoPath
  ], { maxBuffer: 8 * 1024 * 1024, timeout: 30000 })
  const data = JSON.parse(stdout)
  const vStream = (data.streams || []).find((s) => s.codec_type === 'video')
  const aStream = (data.streams || []).find((s) => s.codec_type === 'audio')
  const duration = Number(data.format?.duration || vStream?.duration || 0)
  if (!vStream || !Number.isFinite(duration) || duration <= 0.1) {
    throw new Error('El archivo MP4 generado no tiene una pista de video válida o tiene duración 0.')
  }
  const rate = String(vStream.avg_frame_rate || vStream.r_frame_rate || '30/1').split('/').map(Number)
  const fps = rate[1] ? rate[0] / rate[1] : 30
  return {
    width: Number(vStream.width || 0),
    height: Number(vStream.height || 0),
    fps: Math.round(fps * 100) / 100,
    duration: Math.round(duration * 100) / 100,
    hasAudio: Boolean(aStream),
    sizeBytes: statSync(videoPath).size
  }
}

function buscarMp4Reciente(rootDir, startedAt) {
  const candidatos = []
  const ignorar = new Set(['node_modules', '.git', 'propio-entregas', 'libre-entregas', 'fuentes', 'croquis', 'referencias'])
  const recorrer = (dir, nivel = 0) => {
    if (nivel > 4) return
    let entradas = []
    try { entradas = readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const e of entradas) {
      if (ignorar.has(e.name) || e.name.startsWith('.')) continue
      const p = join(dir, e.name)
      if (e.isDirectory()) {
        recorrer(p, nivel + 1)
      } else if (e.isFile() && ['.mp4', '.mov', '.webm'].includes(extname(e.name).toLowerCase())) {
        try {
          const st = statSync(p)
          if (st.size > 10000 && st.mtimeMs >= startedAt - 5000) {
            candidatos.push({ path: p, mtimeMs: st.mtimeMs, size: st.size })
          }
        } catch {}
      }
    }
  }
  recorrer(rootDir)
  candidatos.sort((a, b) => b.mtimeMs - a.mtimeMs || b.size - a.size)
  return candidatos[0]?.path || null
}

export async function recolectarEntregaVideoPropio({
  cwd,
  startedAt = 0,
  motorDir = '',
  formato = 'vertical',
  metaChat = null,
  tituloFallback = 'Video Propio',
  revisionPrevia = 0
}) {
  const salidaDir = join(cwd, 'propio-salida')
  const esFresco = (p, minBytes = 1000) => {
    if (!p || !existsSync(p) || !dentroDe(cwd, p)) return false
    try {
      const st = statSync(p)
      if (st.size <= minBytes) return false
      return startedAt <= 0 || st.mtimeMs >= startedAt - 2000
    } catch {
      return false
    }
  }

  let metaDisco = null
  try {
    const jsonPath = join(salidaDir, 'resultado.json')
    if (esFresco(jsonPath, 10)) {
      metaDisco = JSON.parse(await fs.readFile(jsonPath, 'utf8'))
    }
  } catch {}
  const meta = { ...(metaDisco || {}), ...(metaChat || {}) }

  const candidatosVideo = [
    meta.videoPath ? (isAbsolute(meta.videoPath) ? meta.videoPath : resolve(cwd, meta.videoPath)) : null,
    join(salidaDir, 'video.mp4'),
    buscarMp4Reciente(cwd, startedAt)
  ].filter(Boolean)

  const videoFuente = candidatosVideo.find((p) => esFresco(p, 5000))
  if (!videoFuente) return null

  const medido = await probeVideo(videoFuente)
  let audit
  try {
    audit = await comprobarVideoPropio(videoFuente, { formato, generarHoja: false })
  } catch (err) {
    return {
      ok: false,
      error: `No se pudo ejecutar la auditoría técnica del video: ${err.message}`,
      audit: { ok: false, errores: [err.message], avisos: [] },
      videoPath: videoFuente
    }
  }
  if (!audit?.ok) {
    return {
      ok: false,
      error: (audit?.errores || []).join(' | ') || 'El video no superó la auditoría de calidad.',
      audit,
      videoPath: videoFuente
    }
  }

  const ffmpeg = ffmpegBin()
  const revision = Number(revisionPrevia || 0) + 1
  const entregaDir = join(cwd, 'propio-entregas', `r${revision}-${Date.now()}`)
  await fs.mkdir(entregaDir, { recursive: true })
  const finalVideo = join(entregaDir, 'video.mp4')
  await fs.copyFile(videoFuente, finalVideo)

  // Portada
  const portadaFuente = [
    meta.portadaPath ? (isAbsolute(meta.portadaPath) ? meta.portadaPath : resolve(cwd, meta.portadaPath)) : null,
    join(salidaDir, 'portada.png'),
    join(salidaDir, 'portada.jpg')
  ].find((p) => esFresco(p, 1000))

  const portadaFinal = join(entregaDir, 'portada.png')
  if (portadaFuente) {
    await fs.copyFile(portadaFuente, portadaFinal)
  } else {
    const tCover = Math.max(0.2, Math.min(medido.duration - 0.1, medido.duration * 0.2))
    await execFileAsync(ffmpeg, [
      '-nostdin', '-v', 'error', '-y',
      '-ss', String(tCover), '-i', finalVideo,
      '-frames:v', '1', portadaFinal
    ], { timeout: 20000 }).catch(() => {})
  }

  // Hoja de contactos
  let hojaFinal = undefined
  const hojaDestino = join(entregaDir, 'hoja.png')
  const hojaScript = motorDir ? join(motorDir, 'hoja.mjs') : ''
  if (hojaScript && existsSync(hojaScript)) {
    try {
      await execFileAsync(process.execPath, [hojaScript, finalVideo, hojaDestino, '--n', '8'], {
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        timeout: 45000
      })
      if (existsSync(hojaDestino)) hojaFinal = hojaDestino
    } catch {}
  }

  const loudness = (audit?.audio?.lufs != null)
    ? {
        lufs: audit.audio.lufs,
        truePeak: audit.audio.truePeak ?? -1.5,
        target: -16,
        peakCeiling: -1.5
      }
    : undefined

  const entrega = {
    ok: true,
    titulo: String(meta.titulo || tituloFallback).trim().slice(0, 100),
    resumen: String(meta.resumen || '').trim(),
    motorUsado: String(meta.motorUsado || 'Video Propio (Cámara Real + Voz Estudio + Motion Overlays)').trim(),
    decisionesCreativas: Array.isArray(meta.decisionesCreativas) ? meta.decisionesCreativas.slice(0, 8) : [],
    mejorasVoz: meta.mejorasVoz || null,
    videoPath: finalVideo,
    videoUrl: `/api/workspace/file?path=${encodeURIComponent(finalVideo)}`,
    portadaPath: existsSync(portadaFinal) ? portadaFinal : undefined,
    hojaPath: hojaFinal,
    hojaUrl: hojaFinal ? `/api/workspace/file?path=${encodeURIComponent(hojaFinal)}` : undefined,
    width: medido.width,
    height: medido.height,
    fps: medido.fps,
    duration: medido.duration,
    hasAudio: medido.hasAudio,
    sizeBytes: medido.sizeBytes,
    loudness,
    audioAudit: audit?.audio || null,
    movimientoAudit: audit?.movimiento || null,
    auditoriaOk: true,
    revision,
    engine: 'video-propio',
    exportedAt: new Date().toISOString()
  }

  await fs.writeFile(join(entregaDir, 'entrega.json'), JSON.stringify(entrega, null, 2))
  return entrega
}
