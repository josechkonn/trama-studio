// What each TikTok account learns from its own videos.
//
// Every video made in Modo Creador is recorded with its topic, hook and formula. Once it is published and has had
// time to collect views, its real result is matched back to that record. Those results feed the next videos and the
// changes to the niche, which are kept in a history so any of them can be undone.
import { existsSync, readFileSync, renameSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { randomBytes } from 'node:crypto'
import { cuentaAsignadaAProyecto, cuentaCreadorActual } from './cuentas.mjs'
import { analizarCuentaPropia, coincidenciaTexto, detectarFormula, mediana } from './algoritmo.mjs'
import { guardarConfigCreador, leerConfigCreador, leerCuentaPropia, rutasCreador } from './config.mjs'

const HORAS_PARA_MEDIR = 48
const DIA_MS = 86_400_000
/** Niche fields the AI may change; the user's own text and hand-picked references are never in here. */
export const CAMPOS_AJUSTABLES = ['nombre', 'descripcion', 'audiencia', 'pais', 'idioma', 'keywords', 'hashtags', 'estrategia']

const leerCrudo = (appSupport) => {
  const { aprendizaje } = rutasCreador(appSupport)
  return existsSync(aprendizaje) ? JSON.parse(readFileSync(aprendizaje, 'utf8')) : {}
}

/** Whether the project of a record still belongs to the account in use. */
const esDeEstaCuenta = (appSupport) => {
  const actual = cuentaCreadorActual(appSupport)
  return (v) => (cuentaAsignadaAProyecto(appSupport, v.proyectoId) || actual) === actual
}

export function leerAprendizaje(appSupport) {
  const raw = leerCrudo(appSupport)
  // A project moved to another account stops teaching this one.
  const videos = (raw.videos || []).filter(esDeEstaCuenta(appSupport))
  return { videos, ajustes: raw.ajustes || [], huella: raw.huella || '' }
}

export function guardarAprendizaje(datos, appSupport) {
  const { aprendizaje } = rutasCreador(appSupport)
  const propio = esDeEstaCuenta(appSupport)
  const videos = [...datos.videos, ...(leerCrudo(appSupport).videos || []).filter((v) => !propio(v))]
  mkdirSync(dirname(aprendizaje), { recursive: true })
  const tmp = `${aprendizaje}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify({ ...datos, videos: videos.slice(0, 200), ajustes: datos.ajustes.slice(0, 40) }, null, 2))
  renameSync(tmp, aprendizaje)
}

/** Records (or updates, when the same project is iterated) what a video is trying. */
export function registrarVideoCreado(entrada, appSupport) {
  const datos = leerAprendizaje(appSupport)
  const previo = datos.videos.find((v) => v.proyectoId === entrada.proyectoId)
  const video = {
    proyectoId: String(entrada.proyectoId),
    titulo: String(entrada.titulo || entrada.tema || '').trim(),
    tema: String(entrada.tema || '').trim(),
    hook: String(entrada.hook || '').trim(),
    formula: entrada.formula || detectarFormula(entrada),
    estilo: entrada.estilo || '',
    duracionSeg: Math.round(Number(entrada.duracionSeg) || 0),
    fecha: previo?.fecha || new Date().toISOString(),
    resultado: previo?.resultado || null
  }
  guardarAprendizaje({ ...datos, videos: [video, ...datos.videos.filter((v) => v !== previo)] }, appSupport)
  return video
}

/** When a video was published, in ms. Without a date, TikTok ids carry it in their high 32 bits. */
function publicadoMs(v) {
  if (v.publicadoEn) return Date.parse(v.publicadoEn)
  const segundos = /^\d{15,20}$/.test(String(v.id)) ? Number(BigInt(v.id) >> 32n) : 0
  return segundos > 1.4e9 ? segundos * 1000 : null
}
const maduro = (v, ahora) => publicadoMs(v) === null || ahora - publicadoMs(v) >= HORAS_PARA_MEDIR * 3600_000

/** Published videos old enough to judge. */
export const videosMedibles = (appSupport, ahora = Date.now()) =>
  (leerCuentaPropia(appSupport)?.videos || []).filter((v) => Number(v.vistas) > 0 && maduro(v, ahora))

const nivelDe = (ratio) => (ratio >= 1.3 ? 'funciono' : ratio < 0.7 ? 'flojo' : 'normal')

/** Matches recorded videos with the published ones and stores their real result against the account's median. */
export function medirResultados(appSupport, ahora = Date.now()) {
  const datos = leerAprendizaje(appSupport)
  const publicados = videosMedibles(appSupport, ahora)
  if (!publicados.length || !datos.videos.length) return datos
  const centro = mediana(publicados.map((v) => Number(v.vistas))) || 1
  const usados = new Set(datos.videos.map((v) => v.resultado?.videoId).filter(Boolean))
  datos.videos = datos.videos.map((video) => {
    let publicado = publicados.find((p) => p.id === video.resultado?.videoId)
    if (!publicado && !video.resultado) {
      let mejor = 0
      for (const p of publicados) {
        if (usados.has(p.id) || publicadoMs(p) === null || publicadoMs(p) < Date.parse(video.fecha) - DIA_MS) continue
        const parecido = coincidenciaTexto(`${video.titulo} ${video.tema} ${video.hook}`, `${p.titulo || ''} ${p.descripcion || ''}`)
        if (parecido > mejor) { mejor = parecido; publicado = p }
      }
    }
    if (!publicado) return video
    usados.add(publicado.id)
    const vistas = Number(publicado.vistas)
    const ratio = Math.round((vistas / centro) * 100) / 100
    return {
      ...video,
      resultado: {
        videoId: publicado.id,
        url: publicado.url || '',
        vistas,
        ratio,
        guardadosPct: Math.round((Number(publicado.guardados || 0) / vistas) * 1000) / 10,
        nivel: nivelDe(ratio)
      }
    }
  })
  guardarAprendizaje(datos, appSupport)
  return datos
}

const soloAjustables = (nicho) => Object.fromEntries(CAMPOS_AJUSTABLES.map((c) => [c, nicho[c]]))
export const nichoAjustable = (appSupport) => soloAjustables(leerConfigCreador(appSupport).nicho)

/** Applies changes to the niche and writes them in the history. Returns the entry, or null when nothing changes. */
export function aplicarAjuste({ cambios, motivo, resumen }, appSupport) {
  const antes = nichoAjustable(appSupport)
  const nicho = Object.fromEntries(CAMPOS_AJUSTABLES.filter((c) => cambios[c] !== undefined).map((c) => [c, cambios[c]]))
  const despues = soloAjustables(guardarConfigCreador({ nicho }, appSupport).nicho)
  const campos = CAMPOS_AJUSTABLES.filter((c) => JSON.stringify(antes[c]) !== JSON.stringify(despues[c]))
  if (!campos.length) return null
  const elegir = (o) => Object.fromEntries(campos.map((c) => [c, o[c]]))
  const ajuste = {
    id: `aj_${Date.now().toString(36)}${randomBytes(2).toString('hex')}`,
    fecha: new Date().toISOString(),
    motivo,
    resumen: String(resumen || '').slice(0, 400),
    antes: elegir(antes),
    despues: elegir(despues)
  }
  const datos = leerAprendizaje(appSupport)
  guardarAprendizaje({ ...datos, ajustes: [ajuste, ...datos.ajustes] }, appSupport)
  return ajuste
}

/** Undoes the latest change of the niche, except what the user edited by hand afterwards. */
export function deshacerUltimoAjuste(appSupport) {
  const datos = leerAprendizaje(appSupport)
  const [ultimo, ...resto] = datos.ajustes
  if (!ultimo) throw new Error('No hay ajustes que deshacer.')
  const ahora = nichoAjustable(appSupport)
  const intactos = Object.keys(ultimo.antes).filter((c) => JSON.stringify(ahora[c]) === JSON.stringify(ultimo.despues[c]))
  guardarConfigCreador({ nicho: Object.fromEntries(intactos.map((c) => [c, ultimo.antes[c]])) }, appSupport)
  guardarAprendizaje({ ...datos, ajustes: resto }, appSupport)
  return ultimo
}

const porNivel = (videos, nivel) => videos.filter((v) => v.resultado?.nivel === nivel).slice(0, 5)

/** Learning of the account for the interface. */
export function resumenAprendizaje(appSupport) {
  const { videos, ajustes } = leerAprendizaje(appSupport)
  return {
    creados: videos.length,
    medidos: videos.filter((v) => v.resultado).length,
    videos: videos.slice(0, 12),
    ajustes: ajustes.slice(0, 8)
  }
}

const linea = (v) => `«${v.titulo}» (${v.formula}, ${v.resultado.ratio}x tu mediana, ${v.resultado.guardadosPct}% guardados${v.hook ? `, gancho: ${v.hook.slice(0, 90)}` : ''})`

/** Learning of the account for the prompts that plan and produce its next video. */
export function bloqueAprendizaje(appSupport) {
  const { nicho, tiktok } = leerConfigCreador(appSupport)
  const { videos } = leerAprendizaje(appSupport)
  const l = []
  if (nicho.relato) l.push(`- Lo que el creador cuenta de su cuenta (manda sobre cualquier deducción): «${nicho.relato}»`)
  if (nicho.estrategia.length) l.push('- Reglas vigentes de esta cuenta, sacadas de sus resultados:', ...nicho.estrategia.map((e) => `  · ${e}`))
  const bien = porNivel(videos, 'funciono')
  const mal = porNivel(videos, 'flojo')
  if (bien.length) l.push(`- Videos hechos aquí que funcionaron: ${bien.map(linea).join(' | ')}`)
  if (mal.length) l.push(`- Videos hechos aquí que rindieron flojo (no repetir igual): ${mal.map(linea).join(' | ')}`)
  const pendientes = videos.filter((v) => !v.resultado).slice(0, 3)
  if (pendientes.length) l.push(`- Todavía sin resultado (no saques conclusiones): ${pendientes.map((v) => `«${v.titulo}» (${v.formula})`).join(' | ')}`)
  return l.length ? `\nAPRENDIZAJE DE ESTA CUENTA${tiktok.handle ? ` (${tiktok.handle})` : ''}:\n${l.join('\n')}\n` : ''
}

/** Short feedback shown in the chat after making a video in Modo Creador. */
export function feedbackDeVideo(video, appSupport) {
  const { tiktok } = leerConfigCreador(appSupport)
  const { videos } = leerAprendizaje(appSupport)
  const propios = leerCuentaPropia(appSupport)?.videos || []
  const l = [`**📈 Aprendizaje de ${tiktok.handle || 'tu cuenta'}**`]
  const conFormula = videosMedibles(appSupport).filter((v) => detectarFormula(v) === video.formula)
  const centro = mediana(propios.map((v) => Number(v.vistas || 0)).filter(Boolean))
  if (conFormula.length && centro) {
    const ratio = Math.round((conFormula.reduce((n, v) => n + Number(v.vistas), 0) / conFormula.length / centro) * 100) / 100
    l.push(`- **Este video** usa la fórmula «${video.formula}», que en tu cuenta rinde **${ratio}x** tu mediana (${conFormula.length} ${conFormula.length === 1 ? 'video' : 'videos'}).`)
  } else {
    l.push(`- **Este video** prueba la fórmula «${video.formula}», que tu cuenta todavía no ha medido.`)
  }
  const { duracionOptimaSeg } = analizarCuentaPropia(propios, [])
  if (duracionOptimaSeg && video.duracionSeg && Math.abs(video.duracionSeg - duracionOptimaSeg) > duracionOptimaSeg * 0.35) {
    l.push(`- **Duración:** ${video.duracionSeg} s; tus mejores videos rondan los ${duracionOptimaSeg} s.`)
  }
  const medidos = videos.filter((v) => v.resultado && v.proyectoId !== video.proyectoId).slice(0, 3)
  if (medidos.length) l.push(`- **Tus anteriores:** ${medidos.map((v) => `«${v.titulo}» ${v.resultado.ratio}x`).join(' · ')}.`)
  l.push(`- Cuando lo publiques y pasen ${HORAS_PARA_MEDIR} horas, mediré su resultado para ajustar el nicho y la estrategia.`)
  return l.join('\n')
}
