// Capas 4 y 5 del Modo Creador:
//   - Descarga selectiva de videos virales de referencia sin marca de agua (yt-dlp o TikWM fallback).
//   - Radiografía técnica del ritmo (pacing): detección automática de cortes de escena con ffmpeg,
//     duración media por plano (ASL), cortes por minuto (CPM), cortes en los primeros 3 s (hook),
//     silencios de audio y extracción de fotogramas clave para inspección multimodal de la IA.
import fs from 'node:fs/promises'
import { existsSync, statSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fueraDelAsar } from '../plataforma.mjs'
import { detectarBinariosLocales } from './config.mjs'
import { escucharAudio } from '../oido.mjs'

const execFileAsync = promisify(execFile)
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100

/** Clasifica el arquetipo retórico del gancho a partir de la frase real hablada (0–5 s). */
export function clasificarArquetipoGancho(frase = '') {
  const t = String(frase || '').trim().toLowerCase()
  if (!t) return 'sin-voz'
  if (/(?:cuidado|peligro|alerta|te\s+roba|vas\s+a\s+perder|podr[ií]as\s+perder|nunca\s+hagas|deja\s+de|no\s+uses|no\s+hagas|si\s+le\s+diste|te\s+est[aá]n|grave\s+error)/i.test(t)) return 'alerta-riesgo'
  if (/(?:gratis|gratuit[oa]|sin\s+pagar|sin\s+tarjeta|\$\s*0|0\s*(?:usd|d[oó]lares|euros|€)|te\s+regala|ahorra|vale\s+m[aá]s\s+de|desbloquear)/i.test(t)) return 'ahorro-gratis'
  if (/(?:mentira|mito|falso|est[aá]s\s+haciendo\s+mal|te\s+engañ|nadie\s+te\s+dice|casi\s+nadie\s+sabe|el\s+error|por\s+qu[eé]\s+falla|est[aá]s\s+perdiendo|obsolet)/i.test(t)) return 'mito-roto'
  if (/(?:prob[eé]|puse\s+a\s+prueba|mira\s+(?:lo\s+que|esto|c[oó]mo)|en\s+vivo|en\s+\d+\s*(?:segundos|clics|pasos)|f[ií]jate)/i.test(t)) return 'reto-visual'
  if (/(?:\d+\s*%|millones|\d+x\s+m[aá]s|r[eé]cord|acaba\s+de\s+(?:lanzar|jubilar|filtrar|romper)|hoy\s+cambi[oó])/i.test(t)) return 'dato-choque'
  if (/[¿?]/.test(t) || /^(?:c[oó]mo|por\s+qu[eé]|sab[ií]as|alguna\s+vez|harto\s+de|cansado\s+de|sigues\s+usando)/i.test(t)) return 'pregunta-directa'
  if (/(?:as[ií]\s+naci[oó]|hace\s+\d+|un\s+d[ií]a|la\s+historia|cuando\s+empec[eé])/i.test(t)) return 'historia'
  return 'explicacion-neutra'
}

/**
 * Extrae el gancho hablado exacto (0–3 s / 0–5 s), su arquetipo, demora inicial de voz y ritmo de apertura
 * a partir de una transcripción con timestamps y la radiografía de ritmo.
 */
export function extraerGancho({ transcripcion = null, ritmo = null, audio = null, frames = [], duracionSeg = 0, textoFallback = '' } = {}) {
  const segs = Array.isArray(transcripcion?.segmentos)
    ? transcripcion.segmentos.filter((s) => String(s?.text || '').trim())
    : []
  const textoCompleto = String(transcripcion?.textoCompleto || textoFallback || '').trim()
  const inicioVozSeg = segs.length ? r2(Math.max(0, Number(segs[0].start) || 0)) : null

  let frase0a3s = ''
  let frase0a5s = ''
  if (segs.length) {
    const segs3 = segs.filter((s) => Number(s.start) <= 3.2)
    const segs5 = segs.filter((s) => Number(s.start) <= 5.2)
    frase0a3s = (segs3.length ? segs3 : [segs[0]]).map((s) => String(s.text || '').trim()).join(' ').trim()
    frase0a5s = (segs5.length ? segs5 : [segs[0]]).map((s) => String(s.text || '').trim()).join(' ').trim()
    // Si el primer segmento de Whisper cubre >5s (sin pausas), recortar a la primera oración / ~18 palabras para 0–3s
    if (frase0a3s.split(/\s+/).length > 22) {
      const mOracion = /^(.{18,160}?[.!?…])(?:\s|$)/.exec(frase0a3s)
      frase0a3s = mOracion ? mOracion[1].trim() : frase0a3s.split(/\s+/).slice(0, 18).join(' ')
    }
  } else if (textoCompleto) {
    const mOracion = /^(.{12,180}?[.!?…])(?:\s|$)/.exec(textoCompleto)
    frase0a3s = mOracion ? mOracion[1].trim() : textoCompleto.split(/\s+/).slice(0, 18).join(' ')
    frase0a5s = textoCompleto.split(/\s+/).slice(0, 30).join(' ')
  }

  const mPrimera = /^(.{10,200}?[.!?…])(?:\s|$)/.exec(textoCompleto || frase0a5s)
  const primeraFrase = (mPrimera ? mPrimera[1] : (frase0a5s || frase0a3s)).trim()
  const palabrasEnGancho = frase0a3s ? frase0a3s.split(/\s+/).filter(Boolean).length : 0
  const totalPalabras = textoCompleto ? textoCompleto.split(/\s+/).filter(Boolean).length : 0
  const dur = Number(duracionSeg || 0)
  const palabrasPorSegundo = dur > 0 && totalPalabras > 0 ? r2(totalPalabras / dur) : 0
  const arquetipoGancho = clasificarArquetipoGancho(frase0a5s || frase0a3s || primeraFrase)

  const diagnosticoArranque = inicioVozSeg === null
    ? (textoCompleto ? 'Gancho desde guion/texto local (sin medición de silences)' : 'Sin voz detectada en la apertura')
    : inicioVozSeg <= 0.45
      ? `Arranque inmediato (${inicioVozSeg} s)`
      : inicioVozSeg <= 1.0
        ? `Demora ligera al arrancar (${inicioVozSeg} s sin voz)`
        : `Aire muerto inicial (${inicioVozSeg} s antes de la primera palabra)`

  return {
    disponible: Boolean(frase0a3s || primeraFrase),
    frase0a3s: frase0a3s.slice(0, 220),
    frase0a5s: frase0a5s.slice(0, 320),
    primeraFrase: primeraFrase.slice(0, 220),
    inicioVozSeg,
    arquetipoGancho,
    palabrasEnGancho,
    palabrasPorSegundo,
    cortesEnPrimeros3s: Number(ritmo?.cortesEnPrimeros3s ?? 0),
    cortesPorMinuto: Number(ritmo?.cortesPorMinuto ?? 0),
    densidadSonoraPct: Number(audio?.densidadSonoraPct ?? 0),
    diagnosticoArranque,
    framesGancho: (frames || []).filter((f) => Number(f.tiempoSeg) <= 3.2).map((f) => f.ruta)
  }
}

async function probe(videoPath, ffprobePath) {
  const { stdout } = await execFileAsync(ffprobePath, [
    '-v', 'error', '-show_streams', '-show_format', '-of', 'json', videoPath
  ], { maxBuffer: 8 * 1024 * 1024, timeout: 30000 })
  const data = JSON.parse(stdout)
  const video = (data.streams || []).find((s) => s.codec_type === 'video')
  const audio = (data.streams || []).find((s) => s.codec_type === 'audio')
  const duration = Number(data.format?.duration || video?.duration || 0)
  const rateParts = String(video?.avg_frame_rate || '30/1').split('/').map(Number)
  const fps = rateParts[1] ? rateParts[0] / rateParts[1] : 30
  return {
    duration: r2(duration),
    width: Number(video?.width || 0),
    height: Number(video?.height || 0),
    fps: r2(fps),
    hasVideo: Boolean(video),
    hasAudio: Boolean(audio),
    sizeBytes: existsSync(videoPath) ? statSync(videoPath).size : 0
  }
}

/** Descarga un video público de TikTok (u otra plataforma soportada por yt-dlp) sin marca de agua. */
export async function descargarVideoReferencia(url, carpetaDestino, { fetchImpl = globalThis.fetch } = {}) {
  const limpia = String(url || '').trim()
  if (!/^https?:\/\//i.test(limpia)) throw new Error('Se requiere una URL válida (https://...).')
  await fs.mkdir(carpetaDestino, { recursive: true })

  const bins = detectarBinariosLocales()
  const hash = createHash('sha256').update(limpia).digest('hex').slice(0, 12)
  const videoOut = join(carpetaDestino, `ref-${hash}.mp4`)
  let meta = { url: limpia, metodo: null }

  if (existsSync(videoOut) && statSync(videoOut).size > 20000) {
    return { videoPath: videoOut, reutilizado: true, meta }
  }

  // 1. Camino preferido: yt-dlp (soporta TikTok sin marca, YouTube Shorts, Instagram Reels)
  if (bins.ytDlp) {
    try {
      await execFileAsync(bins.ytDlp, [
        '--no-playlist',
        '--no-warnings',
        '-f', 'mp4/bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best',
        '--merge-output-format', 'mp4',
        '-o', videoOut,
        limpia
      ], { timeout: 120000, maxBuffer: 16 * 1024 * 1024 })
      if (existsSync(videoOut) && statSync(videoOut).size > 10000) {
        meta.metodo = 'yt-dlp'
        return { videoPath: videoOut, reutilizado: false, meta }
      }
    } catch (err) {
      meta.ytDlpError = err.message
    }
  }

  // 2. Respaldo para enlaces públicos de TikTok sin requerir API key ni yt-dlp: TikWM HD sin marca de agua
  if (/tiktok\.com/i.test(limpia)) {
    const apiRes = await fetchImpl(`https://www.tikwm.com/api/?url=${encodeURIComponent(limpia)}&hd=1`, {
      headers: { 'User-Agent': 'TRAMA-Studio/1.0' },
      signal: AbortSignal.timeout(25000)
    })
    if (!apiRes.ok) throw new Error(`No se pudo resolver la descarga de TikTok (HTTP ${apiRes.status}).`)
    const json = await apiRes.json()
    const d = json?.data
    const playUrl = d?.hdplay || d?.play
    if (!playUrl) throw new Error(json?.msg || 'No se encontró la URL de descarga HD sin marca de agua.')
    const mediaRes = await fetchImpl(playUrl, { signal: AbortSignal.timeout(90000) })
    if (!mediaRes.ok) throw new Error(`Falló la descarga del MP4 (HTTP ${mediaRes.status}).`)
    const buf = Buffer.from(await mediaRes.arrayBuffer())
    if (buf.length < 10000) throw new Error('El archivo descargado está vacío o dañado.')
    await fs.writeFile(videoOut, buf)
    meta = {
      ...meta,
      metodo: 'tikwm-hd',
      titulo: d?.title || '',
      autor: d?.author?.unique_id ? `@${d.author.unique_id}` : '',
      vistas: Number(d?.play_count || 0),
      likes: Number(d?.digg_count || 0),
      comentarios: Number(d?.comment_count || 0),
      compartidos: Number(d?.share_count || 0),
      guardados: Number(d?.collect_count || 0),
      duracionSeg: Number(d?.duration || 0),
      audioNombre: d?.music_info?.title || ''
    }
    return { videoPath: videoOut, reutilizado: false, meta }
  }

  throw new Error('Para descargar videos fuera de TikTok instala yt-dlp (brew install yt-dlp).')
}

/**
 * Ejecuta la radiografía técnica de ritmo sobre un MP4 usando ffmpeg/ffprobe:
 *   - Cortes de escena exactos (timestamps, cortes/minuto, duración media por plano, cortes en los primeros 3 s)
 *   - Silencios / pausas de audio
 *   - Transcripción palabra/frase con tiempos (qué dice el video viral)
 *   - Fotogramas clave (incluidos 0.2 s, 1.5 s, 3.0 s y puntos medios de cada corte) y hoja de contactos para inspección visual multimodal.
 */
export async function analizarRitmoVideo(videoPath, carpetaSalida, { umbralEscena = 0.30, maxFrames = 16, transcribir = true, procesosDir = null } = {}) {
  const ruta = resolve(videoPath)
  if (!existsSync(ruta)) throw new Error(`No existe el video: ${ruta}`)
  const bins = detectarBinariosLocales()
  if (!bins.ffmpeg || !bins.ffprobe) throw new Error('Se requieren ffmpeg y ffprobe instalados para analizar el ritmo.')

  await fs.mkdir(carpetaSalida, { recursive: true })
  const info = await probe(ruta, bins.ffprobe)
  if (!info.hasVideo || info.duration <= 0) throw new Error('El archivo no contiene una pista de video válida.')

  // 1. Detección determinística de cortes de escena
  const timestampsCortes = []
  try {
    const { stderr } = await execFileAsync(bins.ffmpeg, [
      '-nostdin', '-i', ruta,
      '-vf', `select='gt(scene,${umbralEscena})',showinfo`,
      '-f', 'null', '-'
    ], { timeout: 120000, maxBuffer: 32 * 1024 * 1024 })
    for (const linea of stderr.split('\n')) {
      const m = /pts_time:([0-9.]+)/.exec(linea)
      if (m) {
        const t = r2(Number(m[1]))
        if (t > 0.15 && (!timestampsCortes.length || t - timestampsCortes[timestampsCortes.length - 1] >= 0.25)) {
          timestampsCortes.push(t)
        }
      }
    }
  } catch (err) {
    // ffmpeg devuelve info por stderr aunque acabe bien; ignorar solo si no hubo salida fatal.
    const texto = String(err.stderr || '')
    for (const linea of texto.split('\n')) {
      const m = /pts_time:([0-9.]+)/.exec(linea)
      if (m) {
        const t = r2(Number(m[1]))
        if (t > 0.15 && (!timestampsCortes.length || t - timestampsCortes[timestampsCortes.length - 1] >= 0.25)) {
          timestampsCortes.push(t)
        }
      }
    }
  }

  // Calcular planos y métricas de ritmo
  const limites = [0, ...timestampsCortes, info.duration]
  const planos = []
  for (let i = 0; i < limites.length - 1; i++) {
    const dur = r2(limites[i + 1] - limites[i])
    if (dur > 0.05) planos.push({ plano: i + 1, inicio: r2(limites[i]), fin: r2(limites[i + 1]), duracionSeg: dur })
  }
  const totalCortes = timestampsCortes.length
  const duracionMediaPlanoSeg = planos.length ? r2(info.duration / planos.length) : info.duration
  const cortesPorMinuto = info.duration > 0 ? r2((totalCortes / info.duration) * 60) : 0
  const cortesEnPrimeros3s = timestampsCortes.filter((t) => t <= 3.0).length

  // 2. Detección de silencios/pausas de audio (si tiene audio)
  const silencios = []
  if (info.hasAudio) {
    try {
      const { stderr } = await execFileAsync(bins.ffmpeg, [
        '-nostdin', '-i', ruta,
        '-af', 'silencedetect=noise=-35dB:d=0.35',
        '-f', 'null', '-'
      ], { timeout: 60000, maxBuffer: 16 * 1024 * 1024 })
      let inicioActual = null
      for (const linea of stderr.split('\n')) {
        const ms = /silence_start:\s*([0-9.]+)/.exec(linea)
        if (ms) inicioActual = Number(ms[1])
        const me = /silence_end:\s*([0-9.]+)\s*\|\s*silence_duration:\s*([0-9.]+)/.exec(linea)
        if (me) {
          silencios.push({
            inicio: r2(inicioActual ?? Math.max(0, Number(me[1]) - Number(me[2]))),
            fin: r2(Number(me[1])),
            duracionSeg: r2(Number(me[2]))
          })
          inicioActual = null
        }
      }
    } catch {}
  }
  const totalSilencioSeg = r2(silencios.reduce((s, x) => s + x.duracionSeg, 0))
  const densidadSonoraPct = info.duration > 0 ? r2(Math.max(0, Math.min(100, (1 - totalSilencioSeg / info.duration) * 100))) : 0

  // 3. Extraer fotogramas clave cubriendo gancho (0.2, 1.5, 3.0), toda la línea temporal (cubetas uniformes
  //    ajustadas al corte de plano más cercano) y el cierre del video, para no amputar la segunda mitad.
  const hookMuestras = [
    Math.min(0.2, info.duration * 0.05),
    Math.min(1.5, info.duration * 0.12),
    Math.min(3.0, info.duration * 0.22)
  ]
  const cierreMuestra = info.duration > 3.5 ? [r2(Math.max(0, info.duration - 0.5))] : []
  const reservadas = [...hookMuestras, ...cierreMuestra]
    .map((t) => r2(Math.max(0, Math.min(Math.max(0, info.duration - 0.1), t))))
  const tiemposBase = []
  for (const t of reservadas.sort((a, b) => a - b)) {
    if (!tiemposBase.some((prev) => Math.abs(prev - t) < 0.25)) tiemposBase.push(t)
  }

  const cupoRestante = Math.max(0, maxFrames - tiemposBase.length)
  const midPlanos = planos.map((pl) => r2((pl.inicio + pl.fin) / 2))
  const iniDist = Math.min(info.duration * 0.25, 3.2)
  const finDist = Math.max(iniDist + 0.3, info.duration - 0.6)
  const extras = []
  for (let i = 0; i < cupoRestante; i++) {
    const a = iniDist + ((finDist - iniDist) * i) / Math.max(1, cupoRestante)
    const b = iniDist + ((finDist - iniDist) * (i + 1)) / Math.max(1, cupoRestante)
    const centro = (a + b) / 2
    const enCubeta = midPlanos.filter((t) => t >= a && t <= b)
    const elegido = enCubeta.length
      ? enCubeta.sort((x, y) => Math.abs(x - centro) - Math.abs(y - centro))[0]
      : centro
    extras.push(r2(Math.max(0, Math.min(Math.max(0, info.duration - 0.1), elegido))))
  }

  const tiemposMuestra = []
  for (const t of [...tiemposBase, ...extras].sort((a, b) => a - b)) {
    if (!tiemposMuestra.some((prev) => Math.abs(prev - t) < 0.25)) {
      tiemposMuestra.push(t)
      if (tiemposMuestra.length >= maxFrames) break
    }
  }
  if (tiemposMuestra.length < 2 && info.duration > 0.2) {
    tiemposMuestra.push(r2(Math.max(0, info.duration - 0.15)))
  }

  const frames = []
  for (let i = 0; i < tiemposMuestra.length; i++) {
    const t = tiemposMuestra[i]
    const outFrame = join(carpetaSalida, `frame-${String(i + 1).padStart(2, '0')}-${String(t).replace('.', '_')}s.jpg`)
    try {
      await execFileAsync(bins.ffmpeg, [
        '-nostdin', '-v', 'error', '-y',
        '-ss', String(t), '-i', ruta,
        '-frames:v', '1', '-q:v', '3', '-vf', 'scale=540:-2', outFrame
      ], { timeout: 20000 })
      if (existsSync(outFrame)) frames.push({ tiempoSeg: t, ruta: outFrame })
    } catch {}
  }

  // Hoja de contactos adaptable (respeta si el video es horizontal 16:9 o vertical 9:16)
  let hojaPath = null
  if (frames.length >= 2) {
    const candidatoHoja = join(carpetaSalida, 'hoja-referencia.jpg')
    const cols = Math.min(4, frames.length)
    const esHoriz = info.width > info.height
    const cellW = esHoriz ? 480 : 360
    const cellH = esHoriz ? 270 : 640
    try {
      const inputs = frames.flatMap((f) => ['-i', f.ruta])
      const filter = `${frames.map((_, i) => `[${i}:v]scale=${cellW}:${cellH}:force_original_aspect_ratio=decrease,pad=${cellW}:${cellH}:(ow-iw)/2:(oh-ih)/2:color=black[v${i}]`).join(';')};${frames.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${frames.length}:layout=${frames.map((_, i) => `${(i % cols) * cellW}_${Math.floor(i / cols) * cellH}`).join('|')}`
      await execFileAsync(bins.ffmpeg, [
        '-nostdin', '-v', 'error', '-y', ...inputs,
        '-filter_complex', filter, '-frames:v', '1', '-q:v', '3', candidatoHoja
      ], { timeout: 30000 })
      if (existsSync(candidatoHoja)) hojaPath = candidatoHoja
    } catch {}
  }

  // 4. Transcripción palabra/frase del audio viral (qué se dice exactamente y en qué segundo)
  let transcripcion = {
    disponible: false,
    idioma: null,
    textoCompleto: '',
    segmentos: [],
    bloqueMarkdown: ''
  }
  if (transcribir && info.hasAudio) {
    try {
      const dirProcesos = procesosDir || fueraDelAsar(fileURLToPath(new URL('../../python/procesos', import.meta.url)))
      const oido = await escucharAudio(ruta, { procesosDir: dirProcesos, nombre: 'referencia-viral' })
      const segs = Array.isArray(oido?.transcripcion?.segmentos) ? oido.transcripcion.segmentos : []
      transcripcion = {
        disponible: segs.length > 0,
        idioma: oido?.transcripcion?.idioma || null,
        textoCompleto: segs.map((s) => String(s.text || '').trim()).filter(Boolean).join(' '),
        segmentos: segs.map((s) => ({ start: r2(s.start), end: r2(s.end), text: String(s.text || '').trim() })),
        bloqueMarkdown: oido?.texto || ''
      }
    } catch (err) {
      transcripcion = { ...transcripcion, error: err.message }
    }
  }

  const diagnosticoRitmo = cortesPorMinuto >= 30
    ? 'Ritmo muy rápido / alta retención (cortes cada <2 s)'
    : cortesPorMinuto >= 18
      ? 'Ritmo ágil estilo TikTok/Reels (cortes cada 2–3.5 s)'
      : cortesPorMinuto >= 8
        ? 'Ritmo narrativo moderado (cortes cada 4–7 s)'
        : 'Ritmo pausado / plano continuo (pocos cortes de cámara)'

  const ritmo = {
    totalCortes,
    cortesPorMinuto,
    duracionMediaPlanoSeg,
    cortesEnPrimeros3s,
    diagnosticoRitmo,
    timestampsCortes: timestampsCortes.slice(0, 60),
    planos: planos.slice(0, 40)
  }
  const audio = {
    tieneAudio: info.hasAudio,
    pausasDetectadas: silencios.length,
    totalSilencioSeg,
    densidadSonoraPct,
    silencios: silencios.slice(0, 20)
  }
  const gancho = extraerGancho({ transcripcion, ritmo, audio, frames, duracionSeg: info.duration })

  return {
    videoPath: ruta,
    info,
    ritmo,
    audio,
    gancho,
    transcripcion,
    frames,
    hojaPath
  }
}

export async function descargarYDiseccionar(url, carpetaDestino, opciones = {}) {
  const descarga = await descargarVideoReferencia(url, carpetaDestino, opciones)
  const carpetaFrames = join(carpetaDestino, 'analisis')
  const analisis = await analizarRitmoVideo(descarga.videoPath, carpetaFrames, opciones)
  let transcripcionPath = null
  if (analisis.transcripcion?.bloqueMarkdown || analisis.transcripcion?.textoCompleto) {
    transcripcionPath = join(carpetaDestino, 'transcripcion.txt')
    const cuerpo = [
      `URL: ${url}`,
      analisis.transcripcion.idioma ? `Idioma: ${analisis.transcripcion.idioma}` : '',
      '',
      '=== GANCHO DETECTADO (0–3 s) ===',
      `Frase 0–3 s: ${analisis.gancho?.frase0a3s || '(sin detectar)'}`,
      `Arquetipo: ${analisis.gancho?.arquetipoGancho || 'desconocido'} · Arranque: ${analisis.gancho?.diagnosticoArranque || '—'} · Cortes 0–3 s: ${analisis.gancho?.cortesEnPrimeros3s ?? 0}`,
      '',
      '=== TEXTO COMPLETO ===',
      analisis.transcripcion.textoCompleto || '(sin voz detectada)',
      '',
      '=== SEGMENTOS CON TIEMPO ===',
      ...(analisis.transcripcion.segmentos || []).map((s) => `[${s.start.toFixed(2)}s - ${s.end.toFixed(2)}s] ${s.text}`)
    ].filter((l) => l !== undefined).join('\n')
    await fs.writeFile(transcripcionPath, cuerpo, 'utf8')
  }
  const resultado = {
    url,
    ...descarga,
    ...analisis,
    transcripcionPath
  }
  await fs.writeFile(join(carpetaDestino, 'radiografia-ritmo.json'), JSON.stringify(resultado, null, 2))
  return resultado
}
