// Recolector y verificador de entrega del estilo «LIBRE» (TRAMA como intermediario).
//
// Cuando la IA autónoma termina su turno, este módulo:
//   1. Localiza el MP4 real generado (libre-salida/resultado.json -> libre-salida/video.mp4 ->
//      o el MP4 más reciente creado durante el turno dentro de cwd).
//   2. Lo verifica con ffprobe (duración, resolución, FPS, peso, pistas).
//   3. Archiva una copia versionada en libre-entregas/r<rev>-<ts>/video.mp4 para preservar historial.
//   4. Genera portada.png y hoja.png (hoja de contactos) si la IA no los entregó, para que
//      PanelEntrega y GalleryView muestren el video como una producción de primera clase.
import fs from 'node:fs/promises'
import { existsSync, statSync, readdirSync, readFileSync } from 'node:fs'
import { resolverBinario } from '../plataforma.mjs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join, resolve, extname, relative, isAbsolute } from 'node:path'
import { auditarGuion, extraerContenidoProyectoParaAuditoria } from '../verificar-guion.mjs'
import { auditarAudioProyecto } from '../verificar-audio.mjs'
import { auditarParpadeoVideo } from '../verificar-parpadeo.mjs'

const execFileAsync = promisify(execFile)

const binDe = (nombre) => resolverBinario(nombre)

async function probeVideo(videoPath) {
  const ffprobe = binDe('ffprobe', 'ffprobe')
  const { stdout } = await execFileAsync(ffprobe, [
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

/** Busca el MP4 más reciente creado/modificado dentro de cwd a partir de startedAt. */
function buscarMp4Reciente(rootDir, startedAt) {
  const candidatos = []
  const ignorar = new Set(['node_modules', '.git', 'libre-entregas', 'referencias'])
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

/** Reads the script the AI saved at <cwd>/guion.txt ('' when missing or unreadable). */
export function leerGuionLibre(cwd) {
  try {
    return readFileSync(join(cwd, 'guion.txt'), 'utf8').trim()
  } catch {
    return ''
  }
}

const dentroDe = (raiz, candidato) => {
  if (!candidato) return false
  const rel = relative(resolve(raiz), resolve(candidato))
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

export async function recolectarEntregaLibre({
  cwd,
  startedAt = 0,
  motorDir = '',
  metaChat = null,
  tituloFallback = 'Video Libre IA',
  revisionPrevia = 0
}) {
  const salidaDir = join(cwd, 'libre-salida')
  let metaDisco = null
  try {
    const jsonPath = join(salidaDir, 'resultado.json')
    if (existsSync(jsonPath)) {
      metaDisco = JSON.parse(await fs.readFile(jsonPath, 'utf8'))
    }
  } catch {}
  const meta = { ...(metaDisco || {}), ...(metaChat || {}) }

  // 1. Resolver ruta del video generado por la IA
  const candidatosVideo = [
    meta.videoPath ? (isAbsolute(meta.videoPath) ? meta.videoPath : resolve(cwd, meta.videoPath)) : null,
    join(salidaDir, 'video.mp4'),
    buscarMp4Reciente(cwd, startedAt)
  ].filter(Boolean)

  const videoFuente = candidatosVideo.find((p) => existsSync(p) && dentroDe(cwd, p) && statSync(p).size > 5000)
  if (!videoFuente) {
    return null
  }

  // 2. Medir con ffprobe
  const medido = await probeVideo(videoFuente)
  const ffmpeg = binDe('ffmpeg', 'ffmpeg')

  // 3. Crear carpeta versionada de entrega (mantiene historial de iteraciones)
  const revision = Number(revisionPrevia || 0) + 1
  const entregaDir = join(cwd, 'libre-entregas', `r${revision}-${Date.now()}`)
  await fs.mkdir(entregaDir, { recursive: true })
  const finalVideo = join(entregaDir, 'video.mp4')
  await fs.copyFile(videoFuente, finalVideo)

  // 4. Portada: usar la de la IA si existe y es válida; si no, extraer un buen fotograma al 20%
  const portadaFuente = [
    meta.portadaPath ? (isAbsolute(meta.portadaPath) ? meta.portadaPath : resolve(cwd, meta.portadaPath)) : null,
    join(salidaDir, 'portada.png'),
    join(salidaDir, 'portada.jpg')
  ].find((p) => p && existsSync(p) && dentroDe(cwd, p) && statSync(p).size > 1000)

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

  // 5. Hoja de contactos (usa hoja.mjs de TRAMA si está disponible; fallback ffmpeg)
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

  // 6. Auditoría automática de coherencia narrativa, cortes de audio y parpadeos
  let auditoriaGuion = null
  let auditoriaAudio = null
  let auditoriaParpadeo = null
  try {
    const contenido = extraerContenidoProyectoParaAuditoria(cwd)
    if (contenido.texto || (Array.isArray(contenido.escenas) && contenido.escenas.length)) {
      auditoriaGuion = auditarGuion({ ...contenido, duracionSegundos: medido.duration })
    }
  } catch {}
  try {
    const audioCheck = auditarAudioProyecto(cwd)
    if (audioCheck.archivosRevisados > 0 || audioCheck.errores.length > 0 || audioCheck.advertencias.length > 0) {
      auditoriaAudio = audioCheck
    }
  } catch {}
  try {
    auditoriaParpadeo = await auditarParpadeoVideo(finalVideo, { fps: medido.fps || 30 })
  } catch {}

  const entrega = {
    titulo: String(meta.titulo || tituloFallback).trim().slice(0, 100),
    resumen: String(meta.resumen || '').trim(),
    motorUsado: String(meta.motorUsado || 'IA Autónoma (Modo Libre)').trim(),
    decisionesCreativas: Array.isArray(meta.decisionesCreativas) ? meta.decisionesCreativas.slice(0, 8) : [],
    guionTexto: leerGuionLibre(cwd),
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
    auditoriaGuion,
    auditoriaAudio,
    auditoriaParpadeo,
    revision,
    engine: 'libre',
    exportedAt: new Date().toISOString()
  }

  await fs.writeFile(join(entregaDir, 'entrega.json'), JSON.stringify(entrega, null, 2))
  return entrega
}
