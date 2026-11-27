#!/usr/bin/env node
/**
 * Motor de montaje del estilo «Video Propio»: de `edicion/plan-montaje.json` al MP4 final, siempre igual.
 *
 * La IA decide QUÉ va en cada tramo (composición, recurso, tarjeta, golpe); este motor decide CÓMO se corta y se pinta,
 * con las reglas medidas en TikToks tech que funcionan (ver SKILL.md):
 *
 *   1. Afina los tramos con la transcripción: corta toda pausa > 0.25 s (colchón 70 ms antes / 100 ms después).
 *   2. En cámara, cada jump-cut alterna encuadre base (1.0) ↔ cerrado (1.25); en planos de más de 2.6 s mete un
 *      punch-in sin cortar el audio, así nunca pasan más de 3 s sin un cambio visual.
 *   3. Valida gancho (primer cuadro nunca es solo la cara) y cadencia.
 *   4. Subtítulos de 2–4 palabras con la palabra activa resaltada.
 *   5. Remotion pinta CAM · CAM+TARJETA · BROLL · PANTALLA · STICKER, el título gancho, tarjetas propias y golpes.
 *   6. Voz cortada con fundidos de 15 ms + efectos del kit + música con ducking → -14 LUFS / -1 dBTP → auditoría.
 *
 * Esquema de edicion/plan-montaje.json (tiempos `desde`/`hasta` en segundos DE LA GRABACIÓN ORIGINAL;
 * rutas relativas a la carpeta del proyecto):
 * {
 *   "formato": "vertical" | "horizontal",
 *   "fuente": { "video": "fuentes/grabaciones/toma.mp4", "voz": "audio/voz-estudio.wav", "cara": { "x": 0.5, "y": 0.38 } },
 *   "palabras": "edicion/palabras.json",          // {"words":[{"text","start","end"}]} sobre la grabación original
 *   "marca": { "acento": "#FFD400", "fuente": "recursos/fuentes/Marca.woff2" },
 *   "gancho": { "titulo": "LA IA ME TIENE CANSADO", "hasta": 2.2 },
 *   "musica": { "src": "audio/musica.mp3", "db": -21 },
 *   "tramos": [
 *     { "desde": 0.4, "hasta": 3.1, "composicion": "CAM", "encuadre": "cerrado" },
 *     { "desde": 3.1, "hasta": 5.0, "composicion": "STICKER", "recurso": "recursos/logo-aws.png" },
 *     { "desde": 5.0, "hasta": 7.2, "composicion": "CAM+TARJETA",
 *       "tarjeta": { "tipo": "lista", "etiqueta": "PERFECTO PARA", "items": ["Pruebas en local", "Tests"] } },
 *     { "desde": 7.2, "hasta": 9.0, "composicion": "PANTALLA", "recurso": "recursos/pantallas/repo.mp4",
 *       "zoom": { "x": 0.3, "y": 0.2, "escala": 1.8 } },
 *     { "desde": 9.0, "hasta": 10.4, "composicion": "BROLL", "recurso": "recursos/broll.jpg", "golpe": "bn" },
 *     { "desde": 10.4, "hasta": 12.0, "composicion": "CAM", "golpe": "palabra", "palabraGolpe": "TODO" }
 *   ]
 * }
 * Tarjetas: lista {items} · codigo {lineas} · numero {valor, prefijo, sufijo, decimales} · sello {texto} · etiqueta {texto};
 * todas aceptan "etiqueta" (rótulo de sección arriba). Golpes: bn · palabra · sacudida · polaroid (con recurso) · tachado.
 *
 * Uso CLI:
 *   node montaje.mjs <proyecto> [--plan edicion/plan-montaje.json] [--runtime <video-runtime>] [--validar] [--json]
 */
import fs from 'node:fs/promises'
import { existsSync, realpathSync, statSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'
import { ffmpegBin, masterVideo, measureLoudness } from '../medicion.mjs'
import { repararCuadrosRotos } from '../flujo/reparar-cuadros.mjs'
import { comprobarVideoPropio, detectarSilenciosAudio, POLITICA_SONORIDAD_FINAL } from './comprobar-video-propio.mjs'
import { analizarSincronizacionAudio } from './sincronizar.mjs'
import {
  escribirMetaCache,
  firmaArchivoRapida,
  firmaDirectorio,
  hashObjeto,
  leerMetaCache,
  renderIncremental
} from '../render-incremental.mjs'

const exec = promisify(execFile)
const MOTOR_DIR = dirname(fileURLToPath(import.meta.url)).replace(/app\.asar(?=\/|$)/, 'app.asar.unpacked')
const FPS = 30
const SR_AUDIO = 48000
const MUESTRAS_POR_FRAME = SR_AUDIO / FPS // 1600 muestras exactas por frame
const r3 = (v) => Math.round(v * 1000) / 1000

export const REGLAS = {
  pausaMax: 0.35, // toda pausa mayor se corta (respetando pausas naturales breves)
  colchonAntes: 0.09, // protege consonantes iniciales suaves (m, s, f, h)
  colchonDespues: 0.16, // protege finales de palabra (s, x, z, t)
  colchonCierre: 0.30, // respiro al final de la última palabra del video
  sinCambioMax: 5.0, // ningún tramo de más de 5 s sin cambio visual
  punchCada: 3.8, // en planos largos de cámara, cambio de encuadre sin marear
  escalaCerrado: 1.18,
  escalaZoomMax: 1.22,
  brollMax: 4.5,
  duracionMinVisual: { 'CAM+TARJETA': 2.2, PANTALLA: 2.4, BROLL: 1.8, STICKER: 1.8 },
  ganchoCambiosMin: 1, // en 0–3 s
  primerCambioMax: 2.2,
  sfxSeparacion: 1.2,
  lufs: POLITICA_SONORIDAD_FINAL.lufsObjetivo,
  pico: -1.5, // margen para que AAC quede <= -1.0 dBTP
  truePeakMax: POLITICA_SONORIDAD_FINAL.truePeakMax
}
export const COMPOSICIONES = ['CAM', 'CAM+TARJETA', 'BROLL', 'PANTALLA', 'STICKER']
const CON_CAMARA = new Set(['CAM', 'CAM+TARJETA', 'STICKER'])
const TARJETAS = ['lista', 'codigo', 'numero', 'sello', 'etiqueta']
const GOLPES = ['bn', 'palabra', 'sacudida', 'polaroid', 'tachado']
export const TRANSICIONES = ['auto', 'corte', 'deslizar', 'zoom', 'fundido']
const EXTS_IMAGEN = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif'])
const EXTS_VIDEO = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv'])
const KIT = {
  whoosh: ['video-flujo', 'whoosh.wav', 0.42],
  pop: ['video-flujo', 'pop.wav', 0.34],
  golpe: ['video-flujo', 'golpe.wav', 0.6],
  clic: ['video-tutorial-web', 'clic.wav', 0.32],
  riser: ['video-documental', 'ev1kit/riser_1.wav', 0.4]
}

// ───────────────────────── Lógica pura (probada en tests) ─────────────────────────

/** Acepta {"words":[...]}, una lista, y claves text/word/palabra · start/inicio · end/fin. Descarta inválidos/invertidos. */
export function normalizarPalabras(datos) {
  const lista = Array.isArray(datos) ? datos : datos?.words || datos?.palabras || []
  if (!Array.isArray(lista)) return []
  return lista
    .map((w) => ({
      texto: String(w?.text ?? w?.word ?? w?.palabra ?? w?.texto ?? '').trim(),
      inicio: Number(w?.start ?? w?.inicio),
      fin: Number(w?.end ?? w?.fin)
    }))
    .filter((w) => w.texto && Number.isFinite(w.inicio) && Number.isFinite(w.fin) && w.inicio >= 0 && w.fin > w.inicio)
    .sort((a, b) => a.inicio - b.inicio || a.fin - b.fin)
}

/** Fusiona intervalos solapados o contiguos manteniendo finGrupo = max(finGrupo, it.fin). */
export function fusionarIntervalos(intervalos = [], gapMax = 0) {
  const limpios = intervalos
    .map((x) => Array.isArray(x) ? [Number(x[0]), Number(x[1])] : [Number(x.inicio), Number(x.fin)])
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (!limpios.length) return []
  const out = [[limpios[0][0], limpios[0][1]]]
  for (let i = 1; i < limpios.length; i++) {
    const [a, b] = limpios[i]
    const ult = out[out.length - 1]
    if (a <= ult[1] + gapMax) {
      ult[1] = Math.max(ult[1], b)
    } else {
      out.push([a, b])
    }
  }
  return out
}

/** Intersecta dos listas ordenadas de intervalos [a, b]. */
export function intersectarIntervalos(listaA, listaB) {
  const A = fusionarIntervalos(listaA, 0)
  const B = fusionarIntervalos(listaB, 0)
  const res = []
  let i = 0
  let j = 0
  while (i < A.length && j < B.length) {
    const ini = Math.max(A[i][0], B[j][0])
    const fin = Math.min(A[i][1], B[j][1])
    if (fin > ini) res.push([ini, fin])
    if (A[i][1] < B[j][1]) i++
    else j++
  }
  return res
}

/** Validación estructural estricta ANTES de cualquier cálculo de piezas/planos. */
export function validarEsquemaPlan(plan, { duracionVideo = null, duracionVoz = null, existe = () => true, esArchivoValido = null, offsetVozSeg = 0, speedRatio = 1 } = {}) {
  const errores = []
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) {
    return ['El plan de montaje debe ser un objeto JSON válido.']
  }
  const formato = plan.formato || 'vertical'
  if (!['vertical', 'horizontal'].includes(formato)) {
    errores.push(`formato «${plan.formato}» no es vertical ni horizontal.`)
  }
  if (!plan.fuente?.video || typeof plan.fuente.video !== 'string') {
    errores.push('Falta fuente.video (la grabación del usuario).')
  } else if (!existe(plan.fuente.video)) {
    errores.push(`No existe la grabación ${plan.fuente.video}.`)
  }
  if (plan.fuente?.voz != null) {
    if (typeof plan.fuente.voz !== 'string' || !plan.fuente.voz.trim()) {
      errores.push('fuente.voz debe ser una ruta relativa válida.')
    } else if (!existe(plan.fuente.voz)) {
      errores.push(`No existe la voz limpia ${plan.fuente.voz}.`)
    }
  }
  if (plan.fuente?.cara != null) {
    const cx = Number(plan.fuente.cara.x)
    const cy = Number(plan.fuente.cara.y)
    if (!Number.isFinite(cx) || !Number.isFinite(cy) || cx < 0 || cx > 1 || cy < 0 || cy > 1) {
      errores.push('fuente.cara debe tener coordenadas finitas x, y entre 0 y 1.')
    }
  }
  if (plan.fuente?.offsetVozSeg != null && !Number.isFinite(Number(plan.fuente.offsetVozSeg))) {
    errores.push('fuente.offsetVozSeg debe ser un número finito.')
  }
  if (plan.gancho?.hasta != null && (!Number.isFinite(Number(plan.gancho.hasta)) || Number(plan.gancho.hasta) <= 0)) {
    errores.push('gancho.hasta debe ser un número finito positivo.')
  }
  if (!Array.isArray(plan.tramos) || !plan.tramos.length) {
    errores.push('El plan no tiene tramos.')
    return errores
  }
  if (plan.tramos.length > 200) {
    errores.push(`Demasiados tramos (${plan.tramos.length}, máximo 200).`)
    return errores
  }

  for (let i = 0; i < plan.tramos.length; i++) {
    const tr = plan.tramos[i]
    const n = `Tramo ${i + 1}`
    if (!tr || typeof tr !== 'object') {
      errores.push(`${n}: debe ser un objeto.`)
      continue
    }
    const desde = Number(tr.desde)
    const hasta = Number(tr.hasta)
    if (!Number.isFinite(desde) || !Number.isFinite(hasta) || desde < 0 || !(hasta > desde)) {
      errores.push(`${n}: exige números finitos con 0 <= desde < hasta (recibido ${tr.desde}..${tr.hasta}).`)
    } else {
      if (Number.isFinite(duracionVideo) && duracionVideo > 0 && hasta > duracionVideo + 0.05) {
        errores.push(`${n}: hasta=${hasta} s excede la duración del video (${duracionVideo.toFixed(2)} s).`)
      }
      const vozDesde = offsetVozSeg + desde * speedRatio
      const vozHasta = offsetVozSeg + hasta * speedRatio
      if (Number.isFinite(duracionVoz) && duracionVoz > 0 && vozHasta > duracionVoz + 0.05) {
        errores.push(`${n}: hasta=${vozHasta.toFixed(2)} s excede la duración de la voz (${duracionVoz.toFixed(2)} s).`)
      }
      if (Number.isFinite(duracionVoz) && duracionVoz > 0 && vozDesde < -0.05) {
        errores.push(`${n}: desde con offset (${vozDesde.toFixed(2)} s) queda antes del inicio de la voz.`)
      }
    }
    if (!COMPOSICIONES.includes(tr.composicion)) {
      errores.push(`${n}: composición «${tr.composicion}» no existe (${COMPOSICIONES.join(', ')}).`)
    }
    if (['BROLL', 'PANTALLA', 'STICKER'].includes(tr.composicion) && !tr.recurso) {
      errores.push(`${n}: ${tr.composicion} necesita «recurso».`)
    }
    if (tr.composicion === 'CAM+TARJETA' && !tr.tarjeta && !tr.recurso) {
      errores.push(`${n}: CAM+TARJETA necesita «tarjeta» o «recurso».`)
    }
    if (tr.recurso) {
      if (typeof tr.recurso !== 'string' || !existe(tr.recurso)) {
        errores.push(`${n}: no existe el recurso ${tr.recurso}.`)
      } else {
        const ext = extname(tr.recurso).toLowerCase()
        if ((tr.composicion === 'STICKER' || tr.golpe === 'polaroid') && !EXTS_IMAGEN.has(ext)) {
          errores.push(`${n}: ${tr.composicion === 'STICKER' ? 'STICKER' : 'golpe polaroid'} solo acepta imagen (${[...EXTS_IMAGEN].join(', ')}), no «${tr.recurso}».`)
        }
        if (['BROLL', 'PANTALLA', 'CAM+TARJETA'].includes(tr.composicion) && !EXTS_IMAGEN.has(ext) && !EXTS_VIDEO.has(ext)) {
          errores.push(`${n}: formato de recurso no soportado «${tr.recurso}».`)
        }
        if (esArchivoValido && !esArchivoValido(tr.recurso)) {
          errores.push(`${n}: recurso inválido o ilegible «${tr.recurso}».`)
        }
      }
    }
    if (tr.tarjeta != null) {
      if (typeof tr.tarjeta !== 'object' || !TARJETAS.includes(tr.tarjeta.tipo)) {
        errores.push(`${n}: tarjeta «${tr.tarjeta?.tipo}» no existe (${TARJETAS.join(', ')}).`)
      } else {
        if (tr.tarjeta.tipo === 'lista' && (!Array.isArray(tr.tarjeta.items) || !tr.tarjeta.items.length)) {
          errores.push(`${n}: tarjeta «lista» requiere items[] no vacío.`)
        }
        if (tr.tarjeta.tipo === 'codigo' && (!Array.isArray(tr.tarjeta.lineas) || !tr.tarjeta.lineas.length)) {
          errores.push(`${n}: tarjeta «codigo» requiere lineas[] no vacío.`)
        }
        if (tr.tarjeta.tipo === 'numero' && !Number.isFinite(Number(tr.tarjeta.valor))) {
          errores.push(`${n}: tarjeta «numero» requiere valor numérico finito.`)
        }
        if (tr.tarjeta.tipo === 'sello' && !String(tr.tarjeta.texto || '').trim()) {
          errores.push(`${n}: tarjeta «sello» requiere texto.`)
        }
        if (tr.tarjeta.tipo === 'etiqueta' && !String(tr.tarjeta.texto || tr.tarjeta.etiqueta || '').trim()) {
          errores.push(`${n}: tarjeta «etiqueta» requiere texto o etiqueta.`)
        }
      }
    }
    if (tr.zoom != null) {
      const zx = Number(tr.zoom.x)
      const zy = Number(tr.zoom.y)
      const zs = tr.zoom.escala != null ? Number(tr.zoom.escala) : 1.7
      if (!Number.isFinite(zx) || !Number.isFinite(zy) || zx < 0 || zx > 1 || zy < 0 || zy > 1 || !Number.isFinite(zs) || zs < 1 || zs > 4) {
        errores.push(`${n}: zoom inválido (x,y en [0,1], escala en [1,4]).`)
      }
    }
    if (tr.golpe && !GOLPES.includes(tr.golpe)) {
      errores.push(`${n}: golpe «${tr.golpe}» no existe (${GOLPES.join(', ')}).`)
    }
    if (tr.transicion != null && !TRANSICIONES.includes(tr.transicion)) {
      errores.push(`${n}: transicion «${tr.transicion}» no existe (${TRANSICIONES.join(', ')}).`)
    }
    if (tr.golpe === 'palabra' && !String(tr.palabraGolpe || '').trim()) {
      errores.push(`${n}: el golpe «palabra» necesita «palabraGolpe».`)
    }
    if (tr.golpe === 'polaroid' && !tr.recurso) {
      errores.push(`${n}: el golpe «polaroid» necesita «recurso» (la foto).`)
    }
  }
  return errores
}

/**
 * Ajusta los límites `desde`/`hasta` de cada tramo (en reloj de voz) para que NUNCA caigan en medio de una palabra.
 * Si dos tramos consecutivos son contiguos, ambos comparten la misma frontera limpia.
 */
function ajustarFronterasAPalabras(tramos, palabrasNorm, offsetVozSeg, speedRatio) {
  const limites = tramos.map((tr) => [offsetVozSeg + tr.desde * speedRatio, offsetVozSeg + tr.hasta * speedRatio])
  if (!palabrasNorm.length) return limites
  const palabrasNormales = palabrasNorm.filter((w) => (w.fin - w.inicio) <= 1.2)
  const snap = (t) => {
    for (const w of palabrasNormales) {
      if (t > w.inicio + 0.015 && t < w.fin - 0.015) {
        return (t - w.inicio) <= (w.fin - t) ? w.inicio : w.fin
      }
    }
    return t
  }
  const out = limites.map(([a, b]) => [a, b])
  for (let i = 0; i < out.length; i++) {
    const aSnapped = snap(out[i][0])
    const bSnapped = snap(out[i][1])
    if (bSnapped > aSnapped + 0.02) {
      out[i][0] = aSnapped
      out[i][1] = bSnapped
    }
    if (i > 0 && Math.abs(limites[i][0] - limites[i - 1][1]) < 0.05) {
      const comun = snap(limites[i][0])
      if (comun > out[i - 1][0] + 0.02 && comun < out[i][1] - 0.02) {
        out[i - 1][1] = comun
        out[i][0] = comun
      }
    }
  }
  return out
}

/**
 * Parte cada tramo del plan en piezas sin pausas > pausaMax, protegiendo siempre palabras completas
 * (nunca corta una palabra en fronteras de tramo ni amputa consonantes finales), cruzando palabras estiradas
 * con actividad acústica real y cuantizando a frames enteros de 30 fps.
 */
export function afinarTramos(tramos, palabras = [], reglas = REGLAS, opts = {}) {
  const fps = Number(opts.fps) || FPS
  const offsetVozSeg = Number(opts.offsetVozSeg) || 0
  const speedRatio = Number(opts.speedRatio) > 0 ? Number(opts.speedRatio) : 1
  const actividadAcustica = Array.isArray(opts.actividadAcustica) ? opts.actividadAcustica : null
  const duracionVozMax = Number.isFinite(Number(opts.duracionVoz)) && Number(opts.duracionVoz) > 0 ? Number(opts.duracionVoz) : null
  const palabrasNorm = normalizarPalabras(palabras)
  const fronteras = ajustarFronterasAPalabras(tramos, palabrasNorm, offsetVozSeg, speedRatio)
  const colchonCierre = reglas.colchonCierre ?? Math.max(0.28, reglas.colchonDespues)
  const piezas = []
  const avisos = []
  let frameCursor = 0

  tramos.forEach((tr, i) => {
    const [trIniVoz, trFinVoz] = fronteras[i]
    const esUltimoTramo = i === tramos.length - 1
    const contiguoAnt = i > 0 && Math.abs(trIniVoz - fronteras[i - 1][1]) < 0.03
    const contiguoSig = i < tramos.length - 1 && Math.abs(fronteras[i + 1][0] - trFinVoz) < 0.03
    // Incluir palabras cuyo centro cae dentro del tramo (evita duplicar una palabra en dos tramos contiguos)
    const dentro = palabrasNorm.filter((w) => {
      if (w.fin <= trIniVoz || w.inicio >= trFinVoz) return false
      if ((w.fin - w.inicio) <= 1.2) {
        const mid = (w.inicio + w.fin) / 2
        return mid >= trIniVoz && mid <= trFinVoz
      }
      return true
    })

    // 1. Actividad acústica del tramo (si está disponible)
    let actConColchon = null
    if (actividadAcustica) {
      const limFinAct = esUltimoTramo && duracionVozMax ? Math.min(duracionVozMax, trFinVoz + colchonCierre) : trFinVoz
      const actEnTramo = intersectarIntervalos(actividadAcustica, [[trIniVoz, limFinAct]])
      if (actEnTramo.length) {
        actConColchon = fusionarIntervalos(
          actEnTramo.map(([a, b]) => [
            Math.max(trIniVoz, a - reglas.colchonAntes),
            Math.min(limFinAct, b + reglas.colchonDespues)
          ]),
          reglas.pausaMax
        )
      }
    }

    // 2. Intervalos de habla: las palabras normales (<= 1.2 s) nunca se amputan por los bordes;
    //    solo las palabras anómalamente estiradas por Whisper (> 1.2 s) se recortan con actividadAcustica.
    let trozosFinalesVoz
    if (actividadAcustica && !actConColchon) {
      if (tr.permitirSilencio === true && ['BROLL', 'PANTALLA'].includes(tr.composicion)) {
        trozosFinalesVoz = [[trIniVoz, trFinVoz]]
      } else {
        avisos.push(`Tramo ${i + 1} (${tr.desde}–${tr.hasta} s) es completamente mudo: eliminado automáticamente.`)
        trozosFinalesVoz = []
      }
    } else if (!dentro.length) {
      trozosFinalesVoz = actConColchon || [[trIniVoz, trFinVoz]]
      if (palabrasNorm.length && !actividadAcustica) {
        avisos.push(`Tramo ${i + 1} (${tr.desde}–${tr.hasta} s) no tiene palabras: se deja entero.`)
      }
    } else {
      const intervalosPalabras = []
      for (const w of dentro) {
        const wA = Math.max(trIniVoz, w.inicio)
        const wB = Math.min(trFinVoz, w.fin)
        if (wB <= wA) continue
        if (actConColchon && (w.fin - w.inicio) > 1.2) {
          // Palabra estirada por Whisper: intersectar con actividad vocal real para cortar silencios internos
          for (const seg of intersectarIntervalos([[wA, wB]], actConColchon)) {
            intervalosPalabras.push(seg)
          }
        } else if (actConColchon) {
          // Palabra normal: verificar que tenga actividad vocal cerca, pero respetar sus bordes completos
          const tieneVoz = actConColchon.some(([a, b]) => b >= wA - 0.15 && a <= wB + 0.15)
          if (tieneVoz) intervalosPalabras.push([wA, wB])
        } else {
          intervalosPalabras.push([wA, wB])
        }
      }
      if (!intervalosPalabras.length) {
        if (tr.permitirSilencio === true && ['BROLL', 'PANTALLA'].includes(tr.composicion)) {
          trozosFinalesVoz = [[trIniVoz, trFinVoz]]
        } else {
          avisos.push(`Tramo ${i + 1} (${tr.desde}–${tr.hasta} s) sin actividad vocal útil tras recorte: eliminado.`)
          trozosFinalesVoz = []
        }
      } else {
        const fusionadas = fusionarIntervalos(intervalosPalabras, reglas.pausaMax)
        trozosFinalesVoz = fusionadas.map(([a, b], idxTrozo) => {
          const esUltimoTrozo = esUltimoTramo && idxTrozo === fusionadas.length - 1
          const padAntes = contiguoAnt && idxTrozo === 0 && (a - trIniVoz) <= reglas.colchonAntes + 0.05 ? (a - trIniVoz) : reglas.colchonAntes
          const padDespues = esUltimoTrozo ? colchonCierre : (contiguoSig && idxTrozo === fusionadas.length - 1 && (trFinVoz - b) <= reglas.colchonDespues + 0.05 ? (trFinVoz - b) : reglas.colchonDespues)
          const techo = esUltimoTrozo
            ? (duracionVozMax != null ? Math.min(duracionVozMax, Math.max(trFinVoz, b + padDespues)) : Math.max(trFinVoz, b + padDespues))
            : trFinVoz
          return [
            Math.max(trIniVoz, a - padAntes),
            Math.min(techo, b + padDespues)
          ]
        })
        trozosFinalesVoz = fusionarIntervalos(trozosFinalesVoz, 0.02)
      }
    }

    for (const [vozA, vozB] of trozosFinalesVoz) {
      const prev = piezas[piezas.length - 1]
      const esContigua = prev && Math.abs(vozA - prev.hastaVoz) < 0.045
      const vozAExact = esContigua ? prev.hastaVoz : vozA
      if (vozB <= vozAExact + 1 / (fps * 2)) continue
      const durCamSec = (vozB - vozAExact) / speedRatio
      const durFrames = Math.round(durCamSec * fps)
      if (durFrames < 1) continue
      const f0 = frameCursor
      const f1 = f0 + durFrames
      const durExact = durFrames / fps
      const camA = esContigua ? prev.hasta : Math.max(0, (vozAExact - offsetVozSeg) / speedRatio)
      const desdeFrame = esContigua ? Math.round(prev.hasta * fps) : Math.max(0, Math.round(camA * fps))
      const camDesdeExact = desdeFrame / fps
      const vozDesdeExact = esContigua ? prev.hastaVoz : Math.max(0, offsetVozSeg + camDesdeExact * speedRatio)
      piezas.push({
        indice: piezas.length,
        tramo: i,
        desde: r3(camDesdeExact),
        hasta: r3(camDesdeExact + durExact),
        desdeFrame,
        desdeVoz: r3(vozDesdeExact),
        hastaVoz: r3(vozDesdeExact + durExact * speedRatio),
        f0,
        f1,
        durFrames,
        t0: r3(f0 / fps),
        t1: r3(f1 / fps)
      })
      frameCursor = f1
    }
  })

  return { piezas, totalFrames: frameCursor, total: r3(frameCursor / fps), avisos }
}

const ES_ENFASIS_RE = /[!¡]|^\p{Lu}{4,}$/u

/**
 * Genera planos visuales (para cadencia/métricas) Y movimientos de cámara (`camaraPiezas`) limpios y naturales:
 * - Por defecto alterna encuadre base ↔ cerrado FIJO en jump-cuts reales (sin marear con zooms continuos).
 * - En CAM+TARJETA y STICKER mantiene cámara estable (base 1.0) para priorizar la lectura.
 * - Solo aplica zoom-in/zoom-out continuo sutil cuando el plan lo pide explícitamente (una vez por pieza,
 *   sin reiniciarlo en mitad del plano) o en énfasis fuerte aislado en CAM.
 */
export function planosDeCamara(piezas, tramos, reglas = REGLAS, palabras = [], cara = { x: 0.5, y: 0.38 }) {
  const planos = []
  let anterior = null
  let ultimaPiezaConZoom = -2
  const palabrasNorm = normalizarPalabras(palabras)
  const camaraPiezas = []
  const cx = Number.isFinite(Number(cara?.x)) ? Number(cara.x) : 0.5
  const cy = Number.isFinite(Number(cara?.y)) ? Number(cara.y) : 0.38

  piezas.forEach((p, idxPieza) => {
    const tr = tramos[p.tramo]
    const primeraDelTramo = !planos.length || planos[planos.length - 1].tramo !== p.tramo
    const esConGrafico = tr.composicion === 'CAM+TARJETA' || tr.composicion === 'STICKER'
    const alterno = anterior === 'cerrado' ? 'base' : 'cerrado'
    const encuadrePedido = tr.encuadre === 'base' || tr.encuadre === 'cerrado' ? tr.encuadre : null
    let encuadre = esConGrafico
      ? 'base'
      : (primeraDelTramo && encuadrePedido && encuadrePedido !== anterior ? encuadrePedido : alterno)

    const dur = p.t1 - p.t0
    const durFrames = Math.max(1, p.durFrames ?? Math.round(dur * FPS))
    const movExplicit = (tr.movimientoCamara === 'zoom-in' || tr.encuadre === 'zoom-in')
      ? 'zoom-in'
      : ((tr.movimientoCamara === 'zoom-out' || tr.encuadre === 'zoom-out') ? 'zoom-out' : null)

    // Si hay movimiento explícito o es CAM+TARJETA/STICKER, NO partir en subpiezas con saltos bruscos de zoom
    const partes = (!esConGrafico && !movExplicit && dur > reglas.sinCambioMax - 0.5)
      ? Math.ceil(dur / reglas.punchCada)
      : 1

    const movimientos = []
    const fBase = p.f0 ?? Math.round(p.t0 * FPS)
    const desdeFrameBase = p.desdeFrame ?? Math.round(p.desde * FPS)

    const vA = p.desdeVoz ?? p.desde
    const vB = p.hastaVoz ?? p.hasta
    const palabrasPieza = palabrasNorm.filter((w) => w.fin > vA && w.inicio < vB)
    const palabraEnfasis = palabrasPieza.find((w) => ES_ENFASIS_RE.test(w.texto.replace(/[.,;:]+$/, '')))

    const escalaBase = 1.0
    const escalaCerr = reglas.escalaCerrado

    for (let k = 0; k < partes; k++) {
      const fA = Math.round((durFrames * k) / partes)
      const fB = Math.round((durFrames * (k + 1)) / partes)
      if (fB <= fA) continue
      const a = p.t0 + fA / FPS
      const b = p.t0 + fB / FPS
      const segDur = (fB - fA) / FPS

      let tipoMov = 'fijo'
      let esc0 = encuadre === 'cerrado' ? escalaCerr : escalaBase
      let esc1 = esc0
      let easing = 'linear'

      if (movExplicit === 'zoom-in' && k === 0) {
        tipoMov = 'zoom-in'
        esc0 = escalaBase
        esc1 = Math.min(reglas.escalaZoomMax, 1.10)
        easing = 'easeInOut'
        ultimaPiezaConZoom = idxPieza
      } else if (movExplicit === 'zoom-out' && k === 0) {
        tipoMov = 'zoom-out'
        esc0 = Math.min(reglas.escalaZoomMax, 1.10)
        esc1 = escalaBase
        easing = 'easeInOut'
        ultimaPiezaConZoom = idxPieza
      } else if (k > 0) {
        // Cambio limpio de encuadre en planos largos (corte seco limpio, sin rebote raro)
        tipoMov = encuadre === 'cerrado' ? 'punch-in' : 'punch-out'
        esc0 = encuadre === 'cerrado' ? escalaCerr : escalaBase
        esc1 = esc0
        easing = 'linear'
      } else if (!esConGrafico && tr.composicion === 'CAM' && palabraEnfasis && segDur >= 0.9 && idxPieza - ultimaPiezaConZoom >= 2) {
        // Zoom-in sutil y aislado solo en énfasis claro (!) cuando no hubo zoom reciente
        tipoMov = 'zoom-in'
        esc0 = escalaBase
        esc1 = Math.min(reglas.escalaZoomMax, 1.08)
        easing = 'easeOut'
        ultimaPiezaConZoom = idxPieza
      }

      movimientos.push({ f0: fA, f1: fB, escala0: esc0, escala1: esc1, x0: cx, y0: cy, x1: cx, y1: cy, easing, tipo: tipoMov })

      planos.push({
        tramo: p.tramo,
        pieza: idxPieza,
        t0: r3(a),
        t1: r3(b),
        f0: fBase + fA,
        f1: fBase + fB,
        desde: r3(p.desde + fA / FPS),
        encuadre,
        punch: k > 0,
        movimiento: tipoMov
      })
      anterior = encuadre
      encuadre = encuadre === 'cerrado' ? 'base' : 'cerrado'
    }

    camaraPiezas.push({
      pieza: idxPieza,
      tramo: p.tramo,
      f0: fBase,
      f1: fBase + durFrames,
      desdeFrame: desdeFrameBase,
      movimientos
    })
  })

  planos.camaraPiezas = camaraPiezas
  return planos
}

/** Bloques de subtítulo de 2–4 palabras en tiempo de salida, remapeados sin duplicados sobre el reloj de voz de cada pieza. */
export function bloquesSubtitulo(piezas, palabras, { max = 4 } = {}) {
  const palabrasNorm = normalizarPalabras(palabras)
  const enSalida = []
  const vistas = new Set()
  for (const p of piezas) {
    const vA = p.desdeVoz ?? p.desde
    const vB = p.hastaVoz ?? p.hasta
    const escala = (vB > vA && p.t1 > p.t0) ? ((p.t1 - p.t0) / (vB - vA)) : 1
    palabrasNorm.forEach((w, idxW) => {
      if (vistas.has(idxW)) return
      if (w.fin <= vA || w.inicio >= vB) return
      // Si la palabra es normal, asignarla a la pieza que contiene su punto medio (nunca duplicar entre piezas contiguas)
      if ((w.fin - w.inicio) <= 1.2) {
        const mid = (w.inicio + w.fin) / 2
        if (mid < vA || mid > vB) return
      }
      const ini = Math.max(w.inicio, vA)
      const fin = Math.min(w.fin, vB)
      if (fin <= ini) return
      vistas.add(idxW)
      enSalida.push({ texto: w.texto, inicio: r3(p.t0 + (ini - vA) * escala), fin: r3(p.t0 + (fin - vA) * escala) })
    })
  }
  const bloques = []
  let actual = []
  const cerrar = () => { if (actual.length) bloques.push({ inicio: actual[0].inicio, fin: actual[actual.length - 1].fin, palabras: actual }); actual = [] }
  enSalida.forEach((w, i) => {
    actual.push(w)
    const sig = enSalida[i + 1]
    const puntuacion = /[.,;:!?…]$/.test(w.texto)
    const hueco = sig && sig.inicio - w.fin > 0.35
    if (actual.length >= max || hueco || (puntuacion && actual.length >= 2) || (puntuacion && /[.!?…]$/.test(w.texto))) cerrar()
  })
  cerrar()
  for (let i = 0; i < bloques.length - 1; i++) if (bloques[i + 1].inicio - bloques[i].fin < 0.35) bloques[i].fin = bloques[i + 1].inicio
  return bloques
}

/** Momentos de cambio visual (para validar cadencia y poner efectos). */
export function eventosVisuales(tramosSalida, planos) {
  const ev = []
  tramosSalida.forEach((tr, i) => { if (i > 0) ev.push({ t: tr.t0, tipo: 'composicion', tramo: i }); if (tr.golpe) ev.push({ t: tr.t0, tipo: 'golpe', tramo: i }) })
  const conCamara = new Set(tramosSalida.filter((t) => CON_CAMARA.has(t.composicion)).map((t) => t.indice))
  planos.forEach((pl, i) => { if (i > 0 && planos[i - 1].tramo === pl.tramo && conCamara.has(pl.tramo)) ev.push({ t: pl.t0, tipo: pl.punch ? 'punch' : 'jumpcut', tramo: pl.tramo }) })
  return ev.sort((a, b) => a.t - b.t)
}

/** Valida el plan ya afinado (y corre antes validarEsquemaPlan para evitar entradas imposibles). */
export function validarPlan(plan, { piezas = [], planos = [], tramosSalida = [], total = 0, duracionVideo = null, duracionVoz = null, offsetVozSeg = 0, speedRatio = 1, existe = () => true, esArchivoValido = null }, reglas = REGLAS) {
  const errores = validarEsquemaPlan(plan, { duracionVideo, duracionVoz, existe, esArchivoValido, offsetVozSeg, speedRatio })
  const avisos = []
  if (!plan?.palabras) avisos.push('Sin transcripción (palabras): no se generan subtítulos. Se usa detección acústica para cortar silencios.')
  ;(plan?.tramos || []).forEach((tr, i) => {
    if (i > 0 && Number(tr.desde) < Number(plan.tramos[i - 1].hasta) - 0.01) {
      avisos.push(`Tramo ${i + 1} empieza antes de que termine el anterior: se repetirá audio.`)
    }
  })
  if (errores.length) return { errores, avisos, metricas: {} }
  if (!piezas.length || !(total > 0)) {
    errores.push('La salida útil quedó en 0 frames tras cortar silencios (todo el audio está mudo o los tramos no tienen voz).')
    return { errores, avisos, metricas: {} }
  }

  // Gancho
  const primero = plan.tramos[0]
  const conGancho = Boolean(plan.gancho?.titulo) || primero.composicion !== 'CAM' || Boolean(primero.golpe)
  if (!conGancho) errores.push('Gancho: el primer cuadro es solo la cara. Pon «gancho.titulo» o empieza con STICKER/BROLL/PANTALLA/CAM+TARJETA.')
  if (plan.gancho?.titulo) {
    const n = plan.gancho.titulo.trim().split(/\s+/).length
    if (n > 6) avisos.push(`Título gancho de ${n} palabras: mejor 2–5.`)
  }
  const ev = eventosVisuales(tramosSalida, planos)
  const primerCambio = ev[0]?.t ?? total
  if (primerCambio > reglas.primerCambioMax) avisos.push(`Primer cambio visual en ${primerCambio.toFixed(2)} s (meta < ${reglas.primerCambioMax} s).`)
  const enGancho = ev.filter((e) => e.t < 3).length
  if (enGancho < reglas.ganchoCambiosMin && total > 4) avisos.push(`Solo ${enGancho} cambio(s) en los primeros 3 s (meta 2–4).`)

  // Cadencia: hueco máximo entre cambios
  const marcas = [0, ...ev.map((e) => e.t), total]
  let huecoMax = 0
  let huecoEn = 0
  for (let k = 1; k < marcas.length; k++) if (marcas[k] - marcas[k - 1] > huecoMax) { huecoMax = marcas[k] - marcas[k - 1]; huecoEn = marcas[k - 1] }
  if (huecoMax > reglas.sinCambioMax + 0.05) errores.push(`Cadencia: ${huecoMax.toFixed(2)} s sin cambio visual desde ${huecoEn.toFixed(2)} s (máx ${reglas.sinCambioMax} s). Parte ese tramo.`)
  tramosSalida.forEach((tr, i) => {
    const d = tr.t1 - tr.t0
    const minVis = reglas.duracionMinVisual?.[tr.composicion]
    if (minVis && d < minVis - 0.05) {
      avisos.push(`Tramo ${i + 1}: ${tr.composicion} dura solo ${d.toFixed(2)} s (mínimo recomendado ${minVis.toFixed(1)} s para apreciarlo y leerlo bien).`)
    }
    if (tr.composicion === 'BROLL' && d > reglas.brollMax + 0.05) avisos.push(`Tramo ${i + 1}: BROLL de ${d.toFixed(1)} s (máx ${reglas.brollMax} s; vuelve a la cara).`)
    if (!CON_CAMARA.has(tr.composicion) && d > 5.05) avisos.push(`Tramo ${i + 1}: ${tr.composicion} de ${d.toFixed(1)} s sin la cara (máx 5 s).`)
  })
  const golpes = tramosSalida.filter((t) => t.golpe).length
  for (let i = 1; i < tramosSalida.length; i++) if (tramosSalida[i].golpe && tramosSalida[i].golpe === tramosSalida[i - 1].golpe) avisos.push(`Tramos ${i} y ${i + 1} repiten el golpe «${tramosSalida[i].golpe}».`)

  return {
    errores,
    avisos,
    metricas: {
      duracion: r3(total),
      piezas: piezas.length,
      planos: planos.length,
      zooms: planos.filter((p) => p.movimiento && p.movimiento !== 'fijo').length,
      cambios: ev.length,
      cambioCadaSeg: r3(total / Math.max(1, ev.length + 1)),
      huecoMaxSinCambio: r3(huecoMax),
      primerCambio: r3(primerCambio),
      cambiosEnGancho: enGancho,
      golpes
    }
  }
}

/** Efectos en su momento: whoosh en cambios de composición, pop en stickers/tarjetas, golpe en golpes, clic en pantalla. */
export function planSonido(tramosSalida, plan, reglas = REGLAS) {
  const efectos = []
  tramosSalida.forEach((tr, i) => {
    let tipo = tr.sfx || null
    if (!tipo) {
      if (tr.golpe) tipo = 'golpe'
      else if (tr.composicion === 'PANTALLA') tipo = 'clic'
      else if (tr.composicion === 'STICKER' || tr.composicion === 'CAM+TARJETA') tipo = 'pop'
      else if (i > 0 && tr.composicion !== tramosSalida[i - 1].composicion) tipo = 'whoosh'
    }
    if (tipo && KIT[tipo]) efectos.push({ t: r3(tr.t0), tipo })
  })
  if (plan.gancho?.titulo) efectos.unshift({ t: 0, tipo: 'golpe' })
  const filtrados = []
  for (const e of efectos.sort((a, b) => a.t - b.t)) if (!filtrados.length || e.t - filtrados[filtrados.length - 1].t >= reglas.sfxSeparacion) filtrados.push(e)
  return filtrados
}

// ───────────────────────── Preparar (ffmpeg + datos) ─────────────────────────

/**
 * Contención estricta de rutas dentro de `raiz`: rechaza rutas absolutas, `..` y escapes vía symlinks.
 */
export function resolverRutaSegura(raiz, p, { permitirCrear = false } = {}) {
  if (!p || typeof p !== 'string') return null
  if (isAbsolute(p)) throw new Error(`Ruta absoluta no permitida en el plan (usa ruta relativa al proyecto): ${p}`)
  const raizReal = realpathSync(resolve(raiz))
  const objetivo = resolve(raizReal, p)
  const rel = relative(raizReal, objetivo)
  if (!rel || rel === '.' || rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`Ruta fuera del directorio del proyecto: ${p}`)
  }
  if (existsSync(objetivo)) {
    const objReal = realpathSync(objetivo)
    if (objReal !== raizReal && !objReal.startsWith(raizReal + sep)) {
      throw new Error(`Symlink fuera del directorio del proyecto: ${p}`)
    }
    return objReal
  }
  if (!permitirCrear) return objetivo
  let padre = dirname(objetivo)
  while (!existsSync(padre)) {
    const sig = dirname(padre)
    if (sig === padre) break
    padre = sig
  }
  if (existsSync(padre)) {
    const padreReal = realpathSync(padre)
    if (padreReal !== raizReal && !padreReal.startsWith(raizReal + sep)) {
      throw new Error(`Directorio destino fuera del proyecto: ${p}`)
    }
  }
  return objetivo
}

const esArchivoRegular = (p) => {
  try { return existsSync(p) && statSync(p).isFile() } catch { return false }
}

async function probeInfo(p) {
  const { stdout } = await exec(ffmpegBin().replace(/ffmpeg$/, 'ffprobe'), [
    '-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height', '-of', 'json', p
  ])
  const j = JSON.parse(stdout)
  const streams = j.streams || []
  return {
    duration: Number(j.format?.duration || 0),
    hasVideo: streams.some((s) => s.codec_type === 'video'),
    hasAudio: streams.some((s) => s.codec_type === 'audio')
  }
}

const esVideo = (p) => EXTS_VIDEO.has(extname(p).toLowerCase())

async function calcularSha256(p) {
  const buf = await fs.readFile(p)
  return createHash('sha256').update(buf).digest('hex')
}

/**
 * Invierte los intervalos de silencio detectados por FFmpeg para obtener los tramos de voz activa reales.
 * Si FFmpeg falla, lanza error en lugar de devolver vacío silenciosamente.
 */
export async function detectarActividadVocal(audioPath, duracionTotal, { minSilencio = REGLAS.pausaMax, noiseDb = -46 } = {}) {
  const silencios = await detectarSilenciosAudio(audioPath, { minDur: minSilencio, noiseDb, throwOnError: true })
  const activos = []
  let cursor = 0
  for (const s of silencios) {
    const ini = Math.max(0, s.inicio)
    const fin = Math.min(duracionTotal, s.fin)
    if (ini > cursor + 0.01) activos.push([cursor, ini])
    cursor = Math.max(cursor, fin)
  }
  if (duracionTotal > cursor + 0.01) activos.push([cursor, duracionTotal])
  return activos
}

/**
 * Alinea automáticamente un audio externo (`vozPath`) con el audio de referencia de cámara (`videoPath`).
 * Motor principal: GCC-PHAT sub-milisegundo + deriva de reloj multi-ventana (`sincronizar_audio.py`, sin límite de ±10 s).
 * Respaldo si faltara Python: correlación cruzada RMS a 100 Hz.
 * Convención: `tVoz = offsetVozSeg + speedRatio * tVideo`.
 */
export async function alinearVozConVideo(videoPath, vozPath, { maxDesfaseSeg = 10 } = {}) {
  try {
    const pyRes = await analizarSincronizacionAudio({ clips: [videoPath], audios: [vozPath] })
    const r = pyRes?.resultados?.[0]
    if (r) {
      if (!r.matched) {
        throw new Error(r.error || 'El audio externo no coincide acústicamente con la grabación de cámara. Especifica fuente.offsetVozSeg.')
      }
      return {
        offsetVozSeg: r.offset_start_sec,
        speedRatio: r.speed_ratio ?? 1,
        driftPpm: r.drift_ppm ?? 0,
        correlacion: r.env_corr ?? 1,
        psr: r.psr ?? 0,
        motor: 'gcc-phat-py'
      }
    }
  } catch (err) {
    // Si sincronizar_audio.py corrió y rechazó explícitamente el match, propagar el error (no adivinar)
    if (/coincid|audio guía|mudo|cobertura|offsetVozSeg/i.test(String(err?.message || ''))) {
      throw err
    }
  }

  const extraerEnv = async (p) => {
    const { stdout } = await exec(ffmpegBin(), [
      '-v', 'error', '-nostdin', '-t', '45', '-i', p, '-vn', '-ac', '1', '-ar', '8000', '-f', 'f32le', 'pipe:1'
    ], { encoding: 'buffer', maxBuffer: 16 * 1024 * 1024, timeout: 30000 })
    const f32 = new Float32Array(stdout.buffer, stdout.byteOffset, Math.floor(stdout.byteLength / 4))
    const step = 80 // 100 Hz (10 ms/bin)
    const bins = Math.floor(f32.length / step)
    const env = new Float32Array(bins)
    for (let i = 0; i < bins; i++) {
      let s = 0
      const base = i * step
      for (let k = 0; k < step; k++) s += f32[base + k] * f32[base + k]
      env[i] = Math.sqrt(s / step)
    }
    return env
  }

  const [envCam, envVoz] = await Promise.all([extraerEnv(videoPath), extraerEnv(vozPath)])
  if (envCam.length < 50 || envVoz.length < 50) {
    throw new Error('No hay suficiente señal de audio para alinear el micrófono externo con la cámara. Especifica fuente.offsetVozSeg.')
  }
  let energiaTotalCam = 0
  for (let i = 0; i < envCam.length; i++) energiaTotalCam += envCam[i] * envCam[i]
  let energiaTotalVoz = 0
  for (let i = 0; i < envVoz.length; i++) energiaTotalVoz += envVoz[i] * envVoz[i]
  if (energiaTotalCam <= 1e-8 || energiaTotalVoz <= 1e-8) {
    throw new Error('No hay suficiente energía de audio para alinear el micrófono externo con la cámara. Especifica fuente.offsetVozSeg.')
  }
  const denomGlobal = Math.sqrt(energiaTotalCam * energiaTotalVoz)
  const maxLag = Math.min(maxDesfaseSeg * 100, Math.floor(Math.min(envCam.length, envVoz.length) * 0.6))
  let mejorLag = 0
  let mejorScore = -1
  let mejorCorr = 0
  for (let lag = -maxLag; lag <= maxLag; lag++) {
    let dot = 0
    const start = Math.max(0, -lag)
    const end = Math.min(envCam.length, envVoz.length - lag)
    if (end - start < 40) continue
    for (let i = start; i < end; i++) {
      dot += envCam[i] * envVoz[i + lag]
    }
    const corr = dot / denomGlobal
    // Desempate sutil hacia desfases más pequeños si hay empates exactos
    const score = corr - Math.abs(lag) * 1e-5
    if (score > mejorScore) {
      mejorScore = score
      mejorCorr = corr
      mejorLag = lag
    }
  }
  if (mejorCorr < 0.28) {
    throw new Error(`Alineación de audio externo poco fiable (correlación ${mejorCorr.toFixed(2)} < 0.28). Indica fuente.offsetVozSeg explícito en el plan.`)
  }
  return { offsetVozSeg: r3(mejorLag / 100), correlacion: Math.round(mejorCorr * 100) / 100 }
}

/** Copia un archivo del usuario a public/ con prefijo propio (validando contención dentro de public/). */
async function copiarAPublic(dir, origenReal, i) {
  const pubRoot = join(dir, 'montaje', 'public')
  await fs.mkdir(join(pubRoot, 'rec'), { recursive: true })
  const destino = join(pubRoot, 'rec', `rec-${String(i).padStart(2, '0')}-${basename(origenReal).replace(/[^\w.-]+/g, '_')}`)
  const pubReal = realpathSync(pubRoot)
  const destPadreReal = realpathSync(dirname(destino))
  if (!destPadreReal.startsWith(pubReal + sep) && destPadreReal !== pubReal) {
    throw new Error(`Destino fuera de public/: ${destino}`)
  }
  if (resolve(origenReal) === resolve(destino)) return destino
  await fs.copyFile(origenReal, destino)
  return destino
}

async function prepararCarpeta(dir, runtime) {
  const src = join(dir, 'montaje', 'src')
  await fs.mkdir(join(src, 'datos'), { recursive: true })
  await fs.cp(join(MOTOR_DIR, 'composicion'), src, { recursive: true, force: true })
  const fuentesDir = join(dir, 'montaje', 'public', 'fuentes')
  await fs.mkdir(fuentesDir, { recursive: true })
  for (const f of await fs.readdir(join(MOTOR_DIR, '..', 'flujo', 'fuentes'))) if (f.endsWith('.woff2')) await fs.copyFile(join(MOTOR_DIR, '..', 'flujo', 'fuentes', f), join(fuentesDir, f))
  await fs.writeFile(join(dir, 'montaje', 'package.json'), JSON.stringify({ name: 'trama-video-propio', private: true, type: 'module' }))
  const deps = join(runtime, 'node_modules')
  const enlace = join(dir, 'montaje', 'node_modules')
  let rehacer = true
  try { const l = await fs.lstat(enlace); rehacer = l.isSymbolicLink() ? (await fs.readlink(enlace)) !== deps : false } catch {}
  if (rehacer) { await fs.rm(enlace, { force: true }).catch(() => {}); await fs.symlink(deps, enlace, 'dir') }
}

/** Lee el plan, valida esquema/rutas/duraciones/alineación, detecta actividad acústica real y afina en frames enteros. */
export async function analizarPlan(dir, planPath = 'edicion/plan-montaje.json') {
  const dirReal = realpathSync(resolve(dir))
  const planFile = resolverRutaSegura(dirReal, planPath)
  const plan = JSON.parse(await fs.readFile(planFile, 'utf8'))
  plan.formato = plan.formato || 'vertical'

  const existeSeguro = (relPath) => {
    try {
      const abs = resolverRutaSegura(dirReal, relPath)
      return esArchivoRegular(abs)
    } catch {
      return false
    }
  }
  const rutaSeguro = (relPath) => resolverRutaSegura(dirReal, relPath)

  // Medir fuentes reales si existen
  let infoVideo = null
  let infoVoz = null
  let videoReal = null
  let vozReal = null
  const erroresRuta = []
  try {
    if (plan.fuente?.video) {
      videoReal = rutaSeguro(plan.fuente.video)
      if (esArchivoRegular(videoReal)) infoVideo = await probeInfo(videoReal)
    }
  } catch (err) { erroresRuta.push(err.message) }
  try {
    if (plan.fuente?.voz) {
      vozReal = rutaSeguro(plan.fuente.voz)
      if (esArchivoRegular(vozReal)) infoVoz = await probeInfo(vozReal)
    }
  } catch (err) { erroresRuta.push(err.message) }

  // Alineación de audio externo vs cámara
  let offsetVozSeg = 0
  let alineacionInfo = null
  if (!erroresRuta.length && videoReal && vozReal && resolve(videoReal) !== resolve(vozReal)) {
    if (plan.fuente?.offsetVozSeg != null && Number.isFinite(Number(plan.fuente.offsetVozSeg))) {
      offsetVozSeg = Number(plan.fuente.offsetVozSeg)
      alineacionInfo = { offsetVozSeg, modo: 'explicito' }
    } else if (infoVideo?.hasAudio && infoVoz?.hasAudio) {
      try {
        alineacionInfo = await alinearVozConVideo(videoReal, vozReal)
        offsetVozSeg = alineacionInfo.offsetVozSeg
      } catch (err) {
        erroresRuta.push(err.message)
      }
    } else if (infoVideo && infoVoz && Math.abs(infoVideo.duration - infoVoz.duration) > 0.5) {
      erroresRuta.push(`La cámara (${infoVideo.duration.toFixed(2)} s) y el audio externo (${infoVoz.duration.toFixed(2)} s) difieren y la cámara no tiene audio guía para alinear. Especifica fuente.offsetVozSeg.`)
    }
  }

  // Validar recursos referenciados contra symlinks externos antes de seguir
  for (let i = 0; i < (plan.tramos || []).length; i++) {
    const rec = plan.tramos[i]?.recurso
    if (rec) {
      try { rutaSeguro(rec) } catch (err) { erroresRuta.push(`Tramo ${i + 1}: ${err.message}`) }
    }
  }
  if (plan.marca?.fuente) {
    try { rutaSeguro(plan.marca.fuente) } catch (err) { erroresRuta.push(`marca.fuente: ${err.message}`) }
  }
  if (plan.musica?.src) {
    try { rutaSeguro(plan.musica.src) } catch (err) { erroresRuta.push(`musica.src: ${err.message}`) }
  }

  const duracionVideo = infoVideo?.duration ?? null
  const duracionVoz = infoVoz?.duration ?? duracionVideo

  // Validación previa ANTES de afinarTramos/planosDeCamara (previene hangs con Infinity, negativos o fuera de rango)
  const speedRatioPrev = Number(alineacionInfo?.speedRatio) > 0 ? Number(alineacionInfo.speedRatio) : 1
  const erroresPrevios = [...erroresRuta, ...validarEsquemaPlan(plan, {
    duracionVideo,
    duracionVoz,
    offsetVozSeg,
    speedRatio: speedRatioPrev,
    existe: existeSeguro,
    esArchivoValido: existeSeguro
  })]

  if (erroresPrevios.length) {
    return { plan, palabras: [], piezas: [], planos: [], camaraPiezas: [], tramosSalida: [], total: 0, totalFrames: 0, offsetVozSeg, alineacionInfo, errores: erroresPrevios, avisos: [], metricas: {} }
  }

  plan.tramos = plan.tramos.map((t) => ({ ...t, desde: Number(t.desde), hasta: Number(t.hasta) }))

  let palabras = []
  if (plan.palabras) {
    const p = rutaSeguro(plan.palabras)
    if (esArchivoRegular(p)) palabras = normalizarPalabras(JSON.parse(await fs.readFile(p, 'utf8')))
  }

  // Detección acústica obligatoria sobre la fuente de voz
  const audioParaActividad = vozReal || (infoVideo?.hasAudio ? videoReal : null)
  let actividadAcustica = null
  if (audioParaActividad && duracionVoz > 0) {
    actividadAcustica = await detectarActividadVocal(audioParaActividad, duracionVoz)
  }

  const speedRatio = Number(alineacionInfo?.speedRatio) > 0 ? Number(alineacionInfo.speedRatio) : 1
  const driftPpm = Number(alineacionInfo?.driftPpm || 0)
  const { piezas, totalFrames, total, avisos: avisosAfinado } = afinarTramos(plan.tramos, palabras, REGLAS, { actividadAcustica, offsetVozSeg, speedRatio, duracionVoz, fps: FPS })
  const planos = planosDeCamara(piezas, plan.tramos, REGLAS, palabras, plan.fuente?.cara)
  const camaraPiezas = planos.camaraPiezas || []
  const tramosSalida = plan.tramos.map((tr, i) => {
    const mias = piezas.filter((p) => p.tramo === i)
    return mias.length ? { ...tr, indice: i, t0: mias[0].t0, t1: mias[mias.length - 1].t1, f0: mias[0].f0, f1: mias[mias.length - 1].f1 } : null
  }).filter(Boolean)

  const v = validarPlan(plan, {
    piezas,
    planos,
    tramosSalida,
    total,
    duracionVideo,
    duracionVoz,
    offsetVozSeg,
    speedRatio,
    existe: existeSeguro,
    esArchivoValido: existeSeguro
  })
  if (plan.palabras && !palabras.length) v.avisos.unshift(`No se pudieron leer palabras de ${plan.palabras}.`)

  return {
    plan,
    palabras,
    piezas,
    planos,
    camaraPiezas,
    tramosSalida,
    total,
    totalFrames,
    offsetVozSeg,
    alineacionInfo,
    errores: v.errores,
    avisos: [...avisosAfinado, ...v.avisos],
    metricas: v.metricas
  }
}

/**
 * Agrupa piezas contiguas en el audio fuente (cambios visuales sin corte de silencio) en un solo bloque continuo
 * para evitar aplicar fade-out/fade-in artificiales en mitad de una palabra o frase.
 */
export function agruparPiezasAudioContiguas(piezas, speedRatio = 1) {
  const bloques = []
  for (const p of piezas) {
    const durFrames = Math.max(1, p.durFrames ?? Math.round((p.t1 - p.t0) * FPS))
    const desdeVoz = Math.max(0, Number(p.desdeVoz ?? p.desde))
    const hastaVoz = desdeVoz + (durFrames / FPS) * speedRatio
    const prev = bloques[bloques.length - 1]
    if (prev && Math.abs(desdeVoz - prev.hastaVoz) < 0.035) {
      prev.durFrames += durFrames
      prev.hastaVoz = prev.desdeVoz + (prev.durFrames / FPS) * speedRatio
    } else {
      bloques.push({ desdeVoz, hastaVoz, durFrames })
    }
  }
  return bloques
}

/** Corta la voz por bloques continuos en muestras exactas (1600/frame a 48 kHz) con compensación opcional de deriva y fundidos de 15 ms solo en cortes reales. */
async function cortarVoz(origen, piezas, salida, { speedRatio = 1, driftPpm = 0 } = {}) {
  const f = 0.015
  const corregirDeriva = Math.abs(driftPpm) >= 15 && Math.abs(speedRatio - 1) > 1e-6
  const bloques = agruparPiezasAudioContiguas(piezas, speedRatio)
  const partes = bloques.map((b, i) => {
    const durSamples = Math.max(MUESTRAS_POR_FRAME, b.durFrames * MUESTRAS_POR_FRAME)
    const d = durSamples / SR_AUDIO
    const fadeDur = Math.min(f, d * 0.45)
    if (corregirDeriva) {
      const startSec = Math.max(0, b.desdeVoz)
      const endSec = startSec + d * speedRatio + 0.05
      const rateAdj = (SR_AUDIO * speedRatio).toFixed(6)
      return `[0:a]aresample=${SR_AUDIO},aformat=channel_layouts=stereo,atrim=start=${startSec.toFixed(6)}:end=${endSec.toFixed(6)},asetpts=PTS-STARTPTS,asetrate=${rateAdj},aresample=${SR_AUDIO}:resampler=soxr,apad=whole_len=${durSamples},atrim=start_sample=0:end_sample=${durSamples},asetpts=PTS-STARTPTS,afade=t=in:d=${r3(fadeDur)},afade=t=out:st=${r3(Math.max(0, d - fadeDur))}:d=${r3(fadeDur)}[a${i}]`
    }
    const startSample = Math.max(0, Math.round(b.desdeVoz * SR_AUDIO))
    const endSample = startSample + durSamples
    return `[0:a]aresample=${SR_AUDIO},aformat=channel_layouts=stereo,atrim=start_sample=${startSample}:end_sample=${endSample},asetpts=PTS-STARTPTS,apad=whole_len=${durSamples},atrim=start_sample=0:end_sample=${durSamples},asetpts=PTS-STARTPTS,afade=t=in:d=${r3(fadeDur)},afade=t=out:st=${r3(Math.max(0, d - fadeDur))}:d=${r3(fadeDur)}[a${i}]`
  })
  const filtro = `${partes.join(';')};${bloques.map((_, i) => `[a${i}]`).join('')}concat=n=${bloques.length}:v=0:a=1[out]`
  if (bloques.length > 25) {
    const tmpScript = join(os.tmpdir(), `trama-cortar-voz-${process.pid}-${Date.now()}.txt`)
    await fs.writeFile(tmpScript, filtro, 'utf8')
    try {
      await exec(ffmpegBin(), ['-v', 'error', '-y', '-i', origen, '-filter_complex_script', tmpScript, '-map', '[out]', '-c:a', 'pcm_s16le', salida], { maxBuffer: 32 * 1024 * 1024 })
    } finally {
      await fs.rm(tmpScript, { force: true }).catch(() => {})
    }
  } else {
    await exec(ffmpegBin(), ['-v', 'error', '-y', '-i', origen, '-filter_complex', filtro, '-map', '[out]', '-c:a', 'pcm_s16le', salida], { maxBuffer: 32 * 1024 * 1024 })
  }
}

export async function prepararMontaje({ dir, planPath = 'edicion/plan-montaje.json', runtime, log = () => {} }) {
  const dirReal = realpathSync(resolve(dir))
  const a = await analizarPlan(dirReal, planPath)
  if (a.errores.length) throw Object.assign(new Error(`El plan de montaje no pasa:\n- ${a.errores.join('\n- ')}`), { analisis: a })
  await prepararCarpeta(dirReal, runtime)
  const pub = join(dirReal, 'montaje', 'public')
  const { plan } = a
  const vertical = plan.formato !== 'horizontal'

  const camara = join(pub, 'rec', 'rec-camara-30fps.mp4')
  await fs.mkdir(dirname(camara), { recursive: true })
  const videoFuenteReal = resolverRutaSegura(dirReal, plan.fuente.video)
  const camMetaPath = join(pub, 'rec', '.camara-30fps-cache.json')
  const camFirma = await firmaArchivoRapida(videoFuenteReal)
  const camCache = await leerMetaCache(camMetaPath, camara)
  if (camFirma && camCache?.firma === camFirma) {
    log('Cámara 30 fps CFR reutilizada del caché.')
  } else {
    log('Cámara a 30 fps CFR…')
    await exec(ffmpegBin(), ['-v', 'error', '-y', '-i', videoFuenteReal, '-an', '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-g', '15', camara], { maxBuffer: 32 * 1024 * 1024 })
    if (camFirma) await escribirMetaCache(camMetaPath, { firma: camFirma })
  }

  await fs.mkdir(join(dirReal, 'edicion'), { recursive: true })
  const voz = join(dirReal, 'edicion', 'voz-editada.wav')
  const vozFuenteReal = resolverRutaSegura(dirReal, plan.fuente.voz || plan.fuente.video)
  const vozMetaPath = join(dirReal, 'edicion', '.voz-editada-cache.json')
  const vozClave = hashObjeto({
    fuente: await firmaArchivoRapida(vozFuenteReal),
    piezas: a.piezas,
    speedRatio: a.alineacionInfo?.speedRatio ?? 1,
    driftPpm: a.alineacionInfo?.driftPpm ?? 0
  })
  const vozCache = await leerMetaCache(vozMetaPath, voz)
  if (vozCache?.clave === vozClave) {
    log('Voz editada reutilizada del caché.')
  } else {
    log('Voz cortada sin pausas (exacto por muestras)…')
    await cortarVoz(vozFuenteReal, a.piezas, voz, {
      speedRatio: a.alineacionInfo?.speedRatio ?? 1,
      driftPpm: a.alineacionInfo?.driftPpm ?? 0
    })
    await escribirMetaCache(vozMetaPath, { clave: vozClave })
  }

  // Recursos -> public/rec con nombre propio y contención verificada
  const mapa = {}
  let n = 0
  for (const tr of plan.tramos) {
    if (tr.recurso && !mapa[tr.recurso]) {
      mapa[tr.recurso] = await copiarAPublic(dirReal, resolverRutaSegura(dirReal, tr.recurso), ++n)
    }
  }
  let fuenteMarca = null
  if (plan.marca?.fuente) {
    const fm = resolverRutaSegura(dirReal, plan.marca.fuente)
    if (esArchivoRegular(fm)) fuenteMarca = await copiarAPublic(dirReal, fm, ++n)
  }
  const rel = (p) => p.slice(pub.length + 1)

  const datos = {
    formato: plan.formato,
    ancho: vertical ? 1080 : 1920,
    alto: vertical ? 1920 : 1080,
    fps: FPS,
    duracion: a.total,
    camara: rel(camara),
    cara: { x: plan.fuente.cara?.x ?? 0.5, y: plan.fuente.cara?.y ?? 0.38 },
    escalaCerrado: REGLAS.escalaCerrado,
    marca: { acento: plan.marca?.acento || '#FFD400', fuente: fuenteMarca ? rel(fuenteMarca) : null },
    gancho: plan.gancho?.titulo ? { titulo: plan.gancho.titulo, hasta: Math.min(Number(plan.gancho.hasta) || 2.2, a.total) } : null,
    planos: a.planos,
    camaraPiezas: a.camaraPiezas,
    tramos: a.tramosSalida.map((t) => ({
      indice: t.indice, composicion: t.composicion, t0: t.t0, t1: t.t1, f0: t.f0, f1: t.f1, golpe: t.golpe || null, palabraGolpe: t.palabraGolpe || null,
      transicion: t.transicion || 'auto',
      tarjeta: t.tarjeta || null, zoom: t.zoom || null, posicion: t.posicion || null,
      recurso: t.recurso ? { src: rel(mapa[t.recurso]), video: esVideo(t.recurso) } : null
    })),
    subtitulos: bloquesSubtitulo(a.piezas, a.palabras)
  }
  await fs.writeFile(join(dirReal, 'montaje', 'src', 'datos', 'montaje.json'), JSON.stringify(datos, null, 2))
  return { ...a, datos, voz }
}

// ───────────────────────── Render + sonido + auditoría ─────────────────────────

const CHROME = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Volumes/Externo/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']

async function mezclar({ voz, efectos, musica, total, salida }) {
  const entradas = ['-i', voz]
  const filtros = ['[0:a]aformat=sample_rates=48000:channel_layouts=stereo[voz]']
  const mezcla = ['[vozm]']
  let idx = 1
  const usados = []
  for (const e of efectos) {
    const [estilo, archivo, vol] = KIT[e.tipo]
    const p = join(MOTOR_DIR, '..', '..', 'skills', estilo, 'sfx', archivo)
    if (!existsSync(p)) continue
    entradas.push('-i', p)
    const ms = Math.max(0, Math.round(e.t * 1000))
    filtros.push(`[${idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=${vol},adelay=${ms}|${ms}[s${idx}]`)
    mezcla.push(`[s${idx}]`)
    usados.push(e)
    idx++
  }
  if (musica && existsSync(musica.src)) {
    entradas.push('-stream_loop', '-1', '-i', musica.src)
    const db = Number(musica.db ?? -21)
    filtros.push('[voz]asplit=2[vozm][vozsc]')
    filtros.push(`[${idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:${total},volume=${db}dB,afade=t=in:d=0.8,afade=t=out:st=${Math.max(0, total - 2)}:d=2[mus]`)
    filtros.push('[mus][vozsc]sidechaincompress=threshold=0.03:ratio=6:attack=60:release=450[musd]')
    mezcla.push('[musd]')
  } else {
    filtros.push('[voz]anull[vozm]')
  }
  filtros.push(`${mezcla.join('')}amix=inputs=${mezcla.length}:normalize=0:duration=first,atrim=0:${total}[out]`)
  await exec(ffmpegBin(), ['-v', 'error', '-y', ...entradas, '-filter_complex', filtros.join(';'), '-map', '[out]', '-c:a', 'pcm_s16le', salida], { maxBuffer: 32 * 1024 * 1024 })
  return usados
}

async function construirSegmentosVideoPropio(raiz, datos, totalFrames) {
  const pub = join(raiz, 'public')
  const codeHash = await firmaDirectorio(join(raiz, 'src'), { excluir: ['datos/montaje.json'] })
  const camHash = await firmaArchivoRapida(join(pub, datos.camara))
  const fuenteHash = datos.marca?.fuente ? await firmaArchivoRapida(join(pub, datos.marca.fuente)) : null
  const recHashes = new Map()
  for (const tr of datos.tramos || []) {
    if (tr.recurso?.src && !recHashes.has(tr.recurso.src)) {
      recHashes.set(tr.recurso.src, await firmaArchivoRapida(join(pub, tr.recurso.src)))
    }
  }
  const baseGlobal = {
    v: 1,
    codeHash,
    camHash,
    fuenteHash,
    formato: datos.formato,
    ancho: datos.ancho,
    alto: datos.alto,
    fps: datos.fps,
    cara: datos.cara,
    escalaCerrado: datos.escalaCerrado,
    marcaAcento: datos.marca?.acento || null,
    crf: 17,
    x264Preset: 'medium'
  }
  const ganchoFrames = datos.gancho ? Math.max(1, Math.round(datos.gancho.hasta * datos.fps)) : 0
  const tramos = datos.tramos || []
  if (!tramos.length) {
    return [{ id: 'completo', start: 0, end: totalFrames - 1, clave: hashObjeto({ baseGlobal, datos }) }]
  }
  const segmentos = []
  let cursor = 0
  for (let i = 0; i < tramos.length && cursor < totalFrames; i++) {
    const tr = tramos[i]
    const esUltimo = i === tramos.length - 1
    const f1Esperado = Math.round(tr.f1 ?? (tr.t1 * datos.fps))
    const end = esUltimo
      ? totalFrames - 1
      : Math.min(totalFrames - 1, Math.max(cursor, f1Esperado - 1))
    const start = cursor
    cursor = end + 1
    const planosTramo = (datos.planos || []).filter((p) => p.t1 > tr.t0 && p.t0 < tr.t1)
    const camPiezasTramo = (datos.camaraPiezas || []).filter((pz) => pz.tramo === tr.indice)
    const subtitulosTramo = (datos.subtitulos || []).filter((b) => b.fin > tr.t0 && b.inicio < tr.t1)
    const ganchoAfecta = datos.gancho && start < ganchoFrames ? datos.gancho : null
    const { recurso, ...trSinRec } = tr
    const clave = hashObjeto({
      baseGlobal,
      start,
      end,
      tr: trSinRec,
      recurso: recurso ? { video: recurso.video, hash: recHashes.get(recurso.src) || recurso.src } : null,
      prevComp: i > 0 ? tramos[i - 1].composicion : null,
      nextComp: i < tramos.length - 1 ? tramos[i + 1].composicion : null,
      planosTramo,
      camPiezasTramo,
      subtitulosTramo,
      ganchoAfecta
    })
    segmentos.push({ id: `tramo-${i}`, start, end, clave })
  }
  if (cursor < totalFrames && segmentos.length) {
    const ult = segmentos[segmentos.length - 1]
    ult.end = totalFrames - 1
    ult.clave = hashObjeto({ base: ult.clave, tailEnd: ult.end })
  }
  return segmentos
}

export async function renderizarMontaje({ dir, preparado, runtime, salida = join(dir, 'propio-salida', 'video.mp4'), log = () => {} }) {
  const dirReal = realpathSync(resolve(dir))
  const req = createRequire(join(runtime, 'package.json'))
  const { bundle } = req('@remotion/bundler')
  const { renderMedia, renderStill, selectComposition, openBrowser } = req('@remotion/renderer')
  const browserExecutable = CHROME.find(existsSync)
  if (!browserExecutable) throw new Error('Se requiere Google Chrome instalado para renderizar.')
  const trabajo = join(dirReal, 'montaje', 'trabajo')
  await fs.rm(trabajo, { recursive: true, force: true })
  await fs.mkdir(trabajo, { recursive: true })
  await fs.mkdir(dirname(salida), { recursive: true })

  const raiz = join(dirReal, 'montaje')
  const datos = preparado.datos || JSON.parse(await fs.readFile(join(raiz, 'src', 'datos', 'montaje.json'), 'utf8'))
  const totalFrames = Math.max(1, Math.round(datos.duracion * datos.fps))
  const segmentos = await construirSegmentosVideoPropio(raiz, datos, totalFrames)
  const cacheDir = join(raiz, 'render-cache')
  const soloVideo = join(trabajo, 'video-solo.mp4')
  const chromiumOptions = { gl: 'angle' }
  const concurrency = Math.max(2, Math.min(8, Math.floor(os.cpus().length / 2)))

  // Compilar bundle y abrir Chrome SOLO si al menos 1 tramo necesita renderizarse
  let serveUrl = null
  let navegador = null
  let composition = null
  let totalReparados = 0
  const asegurarMotor = async () => {
    if (composition) return
    log('Compilando composición…')
    serveUrl = await bundle({ entryPoint: join(raiz, 'src', 'index.tsx'), rootDir: raiz, publicDir: join(raiz, 'public'), outDir: join(trabajo, 'bundle') })
    navegador = await openBrowser('chrome', { browserExecutable, chromiumOptions, logLevel: 'error' })
    composition = await selectComposition({ serveUrl, id: 'VideoPropio', browserExecutable, chromiumOptions, puppeteerInstance: navegador })
  }

  try {
    const resInc = await renderIncremental({
      cacheDir,
      segmentos,
      totalFrames,
      salida: soloVideo,
      renderSegmento: async (seg, tmpPath) => {
        await asegurarMotor()
        log(`Renderizando ${seg.id} (cuadros ${seg.start}–${seg.end}, ${concurrency} hilos)…`)
        await renderMedia({
          serveUrl, composition, browserExecutable, chromiumOptions, puppeteerInstance: navegador,
          codec: 'h264', crf: 17, pixelFormat: 'yuv420p', colorSpace: 'bt709', x264Preset: 'medium',
          muted: true, outputLocation: tmpPath, concurrency, timeoutInMilliseconds: 120000, logLevel: 'error',
          frameRange: [seg.start, seg.end]
        })
      },
      verificarSegmento: async (seg, segPath) => {
        const rotos = await repararCuadrosRotos({
          video: segPath,
          trabajo: join(trabajo, `rotos-${seg.id}`),
          renderCuadro: (localFrame, output) => renderStill({
            serveUrl, composition, browserExecutable, chromiumOptions, puppeteerInstance: navegador,
            output, frame: seg.start + localFrame, imageFormat: 'png', overwrite: true
          })
        })
        totalReparados += rotos.reparados.length
      }
    })
    if (resInc.reutilizados > 0) {
      log(`Render incremental: ${resInc.reutilizados}/${resInc.totalSegmentos} tramos reutilizados del caché (${resInc.framesReutilizados}/${resInc.framesTotales} cuadros sin re-renderizar).`)
    } else {
      log(`Render completado: ${resInc.framesTotales} cuadros en ${resInc.totalSegmentos} tramos.`)
    }
    if (totalReparados > 0) {
      log(`Reparados ${totalReparados} cuadro(s) roto(s) automáticamente.`)
    }
  } finally {
    if (navegador) await navegador.close({ silent: true }).catch(() => {})
  }

  log('Mezclando voz, efectos y música…')
  const { plan, total } = preparado
  const efectos = planSonido(preparado.tramosSalida, plan)
  const mezcla = join(trabajo, 'mezcla.wav')
  const musica = plan.musica?.src ? { src: resolverRutaSegura(dirReal, plan.musica.src), db: plan.musica.db } : null
  const usados = await mezclar({ voz: preparado.voz, efectos, musica, total, salida: mezcla })
  const crudo = join(trabajo, 'video-crudo.mp4')
  await exec(ffmpegBin(), ['-v', 'error', '-y', '-i', soloVideo, '-i', mezcla, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', crudo])

  log('Masterizando a -14 LUFS (techo <= -1.0 dBTP)…')
  const tmpFinal = join(dirname(salida), `.video-final-${Date.now()}.tmp.mp4`)
  let sonoridad = await masterVideo(crudo, tmpFinal, { lufs: REGLAS.lufs, peak: REGLAS.pico })
  if (sonoridad.truePeak > REGLAS.truePeakMax) {
    const tmpRe = join(dirname(salida), `.video-final-re-${Date.now()}.tmp.mp4`)
    sonoridad = await masterVideo(crudo, tmpRe, { lufs: REGLAS.lufs, peak: -2.0 })
    await fs.rename(tmpRe, tmpFinal)
  }

  log('Auditando video final y pista de voz editada…')
  const DURA_GOLPE = { palabra: 0.9, sacudida: 0.35, tachado: 0.5, polaroid: 0.4 }
  const intencionales = preparado.tramosSalida
    .filter((t) => t.golpe)
    .map((t) => ({
      t0: t.t0,
      t1: t.golpe === 'bn' ? t.t1 : r3(Math.min(t.t1, t.t0 + (DURA_GOLPE[t.golpe] || 0.4))),
      tipo: `golpe-${t.golpe}`
    }))

  const auditoria = await comprobarVideoPropio(tmpFinal, {
    formato: plan.formato,
    hojaOut: join(dirname(salida), 'hoja-revision.png'),
    intencionales,
    vozEditadaPath: preparado.voz
  })

  if (!auditoria.ok) {
    await fs.rm(tmpFinal, { force: true }).catch(() => {})
  } else {
    await fs.rename(tmpFinal, salida)
    const sha256 = await calcularSha256(salida)
    const st = statSync(salida)
    await fs.writeFile(join(dirname(salida), 'manifiesto.json'), JSON.stringify({
      version: 1,
      videoPath: salida,
      sha256,
      sizeBytes: st.size,
      mtimeMs: st.mtimeMs,
      intencionales,
      sonoridad,
      createdAt: new Date().toISOString()
    }, null, 2))
  }

  const informe = {
    videoPath: salida,
    duracion: total,
    metricas: preparado.metricas,
    avisosPlan: preparado.avisos,
    efectos: usados,
    sonoridad,
    intencionales,
    auditoria: { ok: auditoria.ok, errores: auditoria.errores, avisos: auditoria.avisos, hoja: auditoria.hojaPath }
  }
  await fs.writeFile(join(dirReal, 'edicion', 'informe-montaje.json'), JSON.stringify(informe, null, 2))
  return informe
}

function buscarRuntime() {
  const candidatos = [
    process.env.TRAMA_VIDEO_RUNTIME,
    join(MOTOR_DIR, '..', '..', 'video-runtime'),
    '/Volumes/Externo/Proyectos/trama-studio/resources/video-runtime',
    '/Volumes/Externo/Applications/TRAMA Studio.app/Contents/Resources/video-runtime'
  ].filter(Boolean)
  return candidatos.find((c) => existsSync(join(c, 'node_modules', 'remotion', 'package.json'))) || null
}

const esMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))
if (esMain) {
  const args = process.argv.slice(2)
  const pos = []
  let planPath = 'edicion/plan-montaje.json'
  let runtime = null
  let soloValidar = false
  let json = false
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--plan') planPath = args[++i]
    else if (args[i] === '--runtime') runtime = args[++i]
    else if (args[i] === '--validar') soloValidar = true
    else if (args[i] === '--json') json = true
    else pos.push(args[i])
  }
  const dir = resolve(pos[0] || '.')
  const salir = (obj, code) => { console.log(json ? JSON.stringify(obj, null, 2) : obj.texto); process.exit(code) }
  ;(async () => {
    const a = await analizarPlan(dir, planPath)
    const resumen = [
      `Plan: ${a.tramosSalida.length} tramos → ${a.piezas.length} piezas sin pausas, ${a.planos.length} planos · ${a.total.toFixed(1)} s`,
      a.metricas.cambios != null ? `Cadencia: cambio cada ${a.metricas.cambioCadaSeg} s · hueco máx ${a.metricas.huecoMaxSinCambio} s · ${a.metricas.cambiosEnGancho} cambios en 0–3 s · ${a.metricas.golpes} golpes` : '',
      ...a.errores.map((e) => `✘ ${e}`),
      ...a.avisos.map((e) => `⚠ ${e}`)
    ].filter(Boolean).join('\n')
    if (a.errores.length || soloValidar) salir({ ok: !a.errores.length, errores: a.errores, avisos: a.avisos, metricas: a.metricas, texto: resumen }, a.errores.length ? 1 : 0)
    runtime = runtime || buscarRuntime()
    if (!runtime) throw new Error('No encuentro el runtime de Remotion (video-runtime). Pásalo con --runtime.')
    if (!json) console.log(resumen)
    const preparado = await prepararMontaje({ dir, planPath, runtime, log: (m) => !json && console.log(`· ${m}`) })
    const informe = await renderizarMontaje({ dir, preparado, runtime, log: (m) => !json && console.log(`· ${m}`) })
    salir({ ok: informe.auditoria.ok, ...informe, texto: [
      `✔ ${informe.videoPath}`,
      `  Sonoridad ${informe.sonoridad.lufs} LUFS · pico ${informe.sonoridad.truePeak} dBTP · ${informe.efectos.length} efectos`,
      ...informe.auditoria.errores.map((e) => `✘ ${e}`),
      ...informe.auditoria.avisos.map((e) => `⚠ ${e}`),
      `  Hoja de revisión: ${informe.auditoria.hoja}`
    ].join('\n') }, informe.auditoria.ok ? 0 : 1)
  })().catch((err) => { console.error(json ? JSON.stringify({ ok: false, error: err.message }) : `✘ ${err.message}`); process.exit(1) })
}
