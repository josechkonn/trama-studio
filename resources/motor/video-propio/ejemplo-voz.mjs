/**
 * Generador de ejemplos de voz por escena para la fase de Idea / Rodaje de «Video Propio».
 *
 * Sintetiza una única locución continua (conservando cadencia, emoción e intensidad natural de todo el guion),
 * alinea los cortes exactos entre escenas con Parakeet/Whisper (`alignScenes` de medicion.mjs, con respaldo
 * proporcional por palabras + silencios) y recorta un WAV limpio por cada escena en `croquis/audio-escena-NN.wav`.
 */
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'
import { alignScenes, ffmpegBin } from '../medicion.mjs'
import { detectarSilenciosAudio } from './comprobar-video-propio.mjs'

const execFileAsync = promisify(execFile)
const ffprobeBin = () => ffmpegBin().replace(/ffmpeg$/, 'ffprobe')
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100

const UNIDADES_ES = [
  'cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve',
  'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve',
  'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'
]
const DECENAS_ES = { 3: 'treinta', 4: 'cuarenta', 5: 'cincuenta', 6: 'sesenta', 7: 'setenta', 8: 'ochenta', 9: 'noventa' }
const CENTENAS_ES = { 1: 'ciento', 2: 'doscientos', 3: 'trescientos', 4: 'cuatrocientos', 5: 'quinientos', 6: 'seiscientos', 7: 'setecientos', 8: 'ochocientos', 9: 'novecientos' }
const MONEDAS_ES = { '$': ['dólar', 'dólares'], '€': ['euro', 'euros'], '£': ['libra', 'libras'] }

function menorDeMilEs(n) {
  if (n < 30) return UNIDADES_ES[n]
  if (n < 100) {
    const d = Math.floor(n / 10)
    const u = n % 10
    return DECENAS_ES[d] + (u ? ` y ${UNIDADES_ES[u]}` : '')
  }
  if (n === 100) return 'cien'
  const c = Math.floor(n / 100)
  const r = n % 100
  return CENTENAS_ES[c] + (r ? ` ${menorDeMilEs(r)}` : '')
}

function apocopeEs(t) {
  if (t.endsWith('veintiuno')) return `${t.slice(0, -9)}veintiún`
  return t.endsWith('uno') ? `${t.slice(0, -3)}un` : t
}

function enteroEs(n) {
  if (n < 1000) return menorDeMilEs(n)
  if (n < 1e6) {
    const m = Math.floor(n / 1000)
    const r = n % 1000
    const cabeza = m === 1 ? 'mil' : `${apocopeEs(menorDeMilEs(m))} mil`
    return cabeza + (r ? ` ${menorDeMilEs(r)}` : '')
  }
  if (n < 1e12) {
    const m = Math.floor(n / 1e6)
    const r = n % 1e6
    const cabeza = m === 1 ? 'un millón' : `${apocopeEs(enteroEs(m))} millones`
    return cabeza + (r ? ` ${enteroEs(r)}` : '')
  }
  return String(n).split('').map((d) => UNIDADES_ES[Number(d)]).join(' ')
}

/**
 * Expande cifras, porcentajes y monedas a palabras en español (espejo de `cifras.py`) para que
 * `alignScenes` empareje 1:1 con la transcripción alineada (`cifrasEnLetra: true`).
 */
export function expandirCifrasEspanol(texto) {
  const s = String(texto || '')
  const re = /([$€£])?(\d{1,3}(?:[.,]\d{3})+(?!\d)|\d+)(?:([.,])(\d+))?(%)?/g
  return s
    .replace(re, (_full, moneda, enteroRaw, sep, frac, pct) => {
      const digitos = enteroRaw.replace(/[.,]/g, '')
      const dichas = digitos.length > 1 && digitos[0] === '0'
        ? digitos.split('').map((d) => UNIDADES_ES[Number(d)])
        : [enteroEs(Number(digitos))]
      if (frac) {
        dichas.push(sep === '.' ? 'punto' : 'coma')
        if (frac[0] === '0' || frac.length > 2) {
          dichas.push(...frac.split('').map((d) => UNIDADES_ES[Number(d)]))
        } else {
          dichas.push(enteroEs(Number(frac)))
        }
      }
      if (pct) dichas.push('por ciento')
      if (moneda && MONEDAS_ES[moneda]) {
        const [una, varias] = MONEDAS_ES[moneda]
        if (!frac) dichas[0] = apocopeEs(dichas[0])
        dichas.push(digitos.replace(/^0+/, '') === '1' && !frac ? una : varias)
      }
      return dichas.join(' ')
    })
    .replace(/(?<!\w)%/g, 'por ciento')
}

async function medirDuracionAudio(audioPath) {
  const { stdout } = await execFileAsync(ffprobeBin(), [
    '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', audioPath
  ], { timeout: 15000 })
  const d = Number(String(stdout || '').trim())
  return Number.isFinite(d) && d > 0 ? d : 0
}

/**
 * Construye la instrucción de emoción e intensidad global para el motor TTS a partir de las escenas y guía general.
 */
export function construirInstruccionEmocionCroquis(croquis = {}, marca = null) {
  const escenas = Array.isArray(croquis?.escenas) ? croquis.escenas : []
  const emociones = escenas
    .map((e, i) => (e?.emocion ? `Escena ${e.numero ?? i + 1}: ${e.emocion}` : null))
    .filter(Boolean)
  const partes = [
    'Habla en español natural y expresivo como creador de videos verticales de alto impacto (TikTok/Reels), con variación real de emoción, ritmo e intensidad entre el gancho inicial, la explicación y el remate final.',
    croquis?.guiaGeneral?.ritmo ? `Ritmo de referencia: ${croquis.guiaGeneral.ritmo}.` : '',
    marca?.habla ? `Tono del canal: ${marca.habla}.` : '',
    emociones.length ? `Arco emocional por escena: ${emociones.join(' | ')}.` : 'Empieza con energía y gancho fuerte en la primera escena, explica con claridad y entusiasmo en el desarrollo, y cierra con intensidad segura.'
  ].filter(Boolean)
  return partes.join(' ')
}

/**
 * Calcula cortes de respaldo proporcionales al número de palabras, ajustándolos a la pausa silenciosa más cercana
 * si existe una dentro de ±0.45 s.
 */
export function cortesProporcionalesConSilencios(textos, duracionTotal, silencios = []) {
  const conteos = textos.map((t) => Math.max(1, String(t || '').trim().split(/\s+/).filter(Boolean).length))
  const totalPal = conteos.reduce((a, b) => a + b, 0) || 1
  const cortes = [0]
  let acum = 0
  for (let i = 0; i < conteos.length - 1; i++) {
    acum += conteos[i]
    let estimado = (acum / totalPal) * duracionTotal
    // Buscar silencio real cercano para no cortar una palabra
    let mejorSil = null
    let mejorDist = 0.45
    for (const s of silencios) {
      const mid = (Number(s.inicio) + Number(s.fin)) / 2
      const dist = Math.abs(mid - estimado)
      if (dist < mejorDist && mid > cortes[cortes.length - 1] + 0.25 && mid < duracionTotal - 0.25) {
        mejorDist = dist
        mejorSil = mid
      }
    }
    if (mejorSil != null) estimado = mejorSil
    cortes.push(Math.max(cortes[cortes.length - 1] + 0.2, Math.min(duracionTotal - 0.2 * (conteos.length - 1 - i), estimado)))
  }
  cortes.push(duracionTotal)
  return cortes
}

/**
 * Genera la locución completa de ejemplo y la parte en `croquis/audio-escena-NN.wav`.
 */
export async function generarEjemplosVozCroquis({
  cwd,
  croquis,
  sintetizarVoz,
  transcribe = null,
  marca = null,
  estiloInstruccion = '',
  log = () => {}
}) {
  if (!cwd || !croquis?.escenas?.length) {
    throw new Error('No hay escenas en croquis para generar ejemplos de voz.')
  }
  if (typeof sintetizarVoz !== 'function') {
    throw new Error('Falta la función sintetizarVoz para generar el ejemplo de audio.')
  }

  const croquisDir = join(cwd, 'croquis')
  await fs.mkdir(croquisDir, { recursive: true })

  const escenasConTexto = croquis.escenas
    .map((e, i) => ({
      numero: e.numero ?? (i + 1),
      nombre: e.nombre || `Escena ${e.numero ?? (i + 1)}`,
      texto: String(e.queDecir || e.locucion || '').trim(),
      emocion: String(e.emocion || '').trim()
    }))
    .filter((e) => e.texto.length > 0)

  if (!escenasConTexto.length) {
    throw new Error('Las escenas de croquis no contienen texto «queDecir» para sintetizar.')
  }

  const textoCompleto = escenasConTexto
    .map((e) => (/[.!?…,;:]$/.test(e.texto) ? e.texto : `${e.texto}.`))
    .join('\n\n')

  const instruccionFinal = estiloInstruccion.trim() || construirInstruccionEmocionCroquis(croquis, marca)
  const audioCompletoPath = join(croquisDir, 'ejemplo-voz-completo.wav')

  log(`Sintetizando ejemplo de voz completo (${escenasConTexto.length} escenas)…`)
  const synthRes = await sintetizarVoz({
    texto: textoCompleto,
    estiloInstruccion: instruccionFinal,
    salida: audioCompletoPath
  })

  const rutaAudioReal = synthRes?.audioPath && existsSync(synthRes.audioPath) ? synthRes.audioPath : audioCompletoPath
  if (!existsSync(rutaAudioReal)) {
    throw new Error('El motor de voz no generó el archivo de ejemplo.')
  }

  const duracionTotal = await medirDuracionAudio(rutaAudioReal)
  if (!(duracionTotal > 0.1)) {
    throw new Error('El audio de ejemplo generado tiene duración inválida.')
  }

  // Calcular cortes exactos por escena: primero alineación real palabra-por-palabra con cifras en letra
  // (para que el alineador fonético no desplace números/porcentajes); si no, respaldo con silencios.
  let cuts = null
  let metodoAlineacion = 'proporcional'
  let alineadoConPalabras = false
  if (typeof transcribe === 'function') {
    try {
      log('Midiendo cortes exactos por escena con transcripción…')
      const words = await transcribe(rutaAudioReal, { cifrasEnLetra: true })
      if (Array.isArray(words) && words.length > 0) {
        const wordsConDigitos = words.some((w) => /\d/.test(String(w?.text || '')))
        const textosAlineacion = wordsConDigitos
          ? escenasConTexto.map((e) => e.texto)
          : escenasConTexto.map((e) => expandirCifrasEspanol(e.texto))
        const aligned = alignScenes(textosAlineacion, words, duracionTotal, { minCoverage: 0.3, minScene: 0.25 })
        if (Array.isArray(aligned?.cuts) && aligned.cuts.length === escenasConTexto.length + 1) {
          cuts = aligned.cuts
          alineadoConPalabras = true
          metodoAlineacion = `transcripcion (${Math.round((aligned.coverage || 0) * 100)}%)`
        }
      }
    } catch {}
  }

  if (!cuts) {
    const silencios = await detectarSilenciosAudio(rutaAudioReal, { minDur: 0.18, noiseDb: -40, throwOnError: false }).catch(() => [])
    cuts = cortesProporcionalesConSilencios(escenasConTexto.map((e) => e.texto), duracionTotal, silencios)
    metodoAlineacion = silencios.length ? 'proporcional+silencios' : 'proporcional'
  }

  // Cortar un WAV limpio por cada escena usando atrim + asetpts=PTS-STARTPTS antes de afade
  // (evita que afade=t=out use los timestamps originales y silencie las escenas posteriores).
  const ffmpeg = ffmpegBin()
  const resultadosEscenas = []
  for (let i = 0; i < escenasConTexto.length; i++) {
    const esc = escenasConTexto[i]
    const numStr = String(esc.numero).padStart(2, '0')
    const outWav = join(croquisDir, `audio-escena-${numStr}.wav`)
    const padIni = alineadoConPalabras ? 0 : (i > 0 ? 0.02 : 0)
    const padFin = alineadoConPalabras ? 0 : (i < escenasConTexto.length - 1 ? 0.02 : 0)
    const ini = Math.max(0, Number(cuts[i]) - padIni)
    const fin = Math.min(duracionTotal, Math.max(ini + 0.15, Number(cuts[i + 1]) + padFin))
    const dur = Math.max(0.05, fin - ini)
    const fade = Math.min(0.012, dur * 0.25)

    await execFileAsync(ffmpeg, [
      '-nostdin', '-v', 'error', '-y',
      '-i', rutaAudioReal,
      '-af', `atrim=start=${ini.toFixed(3)}:end=${fin.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=${fade.toFixed(3)},afade=t=out:st=${Math.max(0, dur - fade).toFixed(3)}:d=${fade.toFixed(3)}`,
      '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le',
      outWav
    ], { timeout: 20000 })

    resultadosEscenas.push({
      numero: esc.numero,
      nombre: esc.nombre,
      emocion: esc.emocion || undefined,
      audioPath: outWav,
      inicioSeg: r2(ini),
      finSeg: r2(fin),
      duracionSeg: r2(dur)
    })
  }

  const meta = {
    generadoEn: new Date().toISOString(),
    voz: synthRes?.voice || synthRes?.vozNombre || 'Voz Guía',
    proveedor: synthRes?.provider || synthRes?.origen || 'tts',
    estiloInstruccion: instruccionFinal,
    metodoAlineacion,
    duracionTotal: r2(duracionTotal),
    audioCompletoPath: rutaAudioReal,
    escenas: resultadosEscenas
  }
  await fs.writeFile(join(croquisDir, 'ejemplo-voz.json'), JSON.stringify(meta, null, 2), 'utf8')
  return meta
}
