// Montaje del estilo «Cartoon 3D» (skill claude-animated-shorts): de la voz aprobada y el código del corto al MP4.
//
//   preparar   1. transcribe la voz palabra por palabra (todo se cronometra a las palabras) y la deja en voz/palabras.json
//              2. arma el proyecto de Remotion: la plantilla del puente + lo que escribió la IA (cartoon/) + la voz + el formato
//              3. audita la historia con la voz real (comprobar-historia): una palabra que falte o un hold quieto paran aquí
//   renderizar 4. Remotion pinta el corto con three.js (tinta → lente → bloom → tono NEUTRAL → grade, MSAA 4), en paralelo
//              5. sonido de la skill: tabla de eventos (flash, golpes y cartoon/sonido.json) → efectos sintetizados + banda
//                 original bajo la voz → mezcla a -15 LUFS / -1 dBTP; mux con -map 0:v:0 -map 1:a:0
//              6. portada, hoja de 16 cuadros, comprobar.mjs de video-base y el QA cuadro a cuadro (comprobar-video.py)
import fs from 'node:fs/promises'
import { existsSync, statSync } from 'node:fs'
import { perfilActual } from '../hardware.mjs'
import { resolverBinario } from '../plataforma.mjs'
import { basename, isAbsolute, join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import os from 'node:os'
import { ffmpegBin } from '../medicion.mjs'
import { pintarMiniatura, tituloCorto } from '../miniatura.mjs'
import { estiloUsuarioParaManifest } from '../estilo-usuario-runtime.mjs'
import { AQUI, CHROME, COMPOSICION, FPS, alinearGuion, cargarHistoria, locucion, normalizarPalabras, prepararCarpeta, pythonConNumpy, resolverTiempo } from './proyecto.mjs'
import { auditarHistoria } from './comprobar-historia.mjs'
import { leerSubtitulos } from './subtitulos.mjs'
import { repararCuadrosRotos } from '../flujo/reparar-cuadros.mjs'
import { dividirSegmentosPorTope, firmaDirectorio, hashObjeto, renderIncremental } from '../render-incremental.mjs'

const exec = promisify(execFile)
const ffprobeBin = () => resolverBinario('ffprobe')
async function digest(path) { return createHash('sha256').update(await fs.readFile(path)).digest('hex') }
async function duracion(path) {
  const { stdout } = await exec(ffprobeBin(), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', path])
  const d = Number(stdout.trim())
  if (!Number.isFinite(d) || d <= 0) throw new Error(`No se pudo medir ${basename(path)}.`)
  return d
}
async function atomico(path, valor) { const tmp = `${path}.${process.pid}.tmp`; await fs.writeFile(tmp, JSON.stringify(valor, null, 2)); await fs.rename(tmp, path) }
const herramienta = (send, id, name, target, input = {}) => send({ type: 'tool_start', tool: { id, name, target, status: 'running', input } })
const terminada = (send, id, output) => send({ type: 'tool_complete', toolId: id, output })
const redondear = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d

// ───────────────────────── Sonido ─────────────────────────

/**
 * La tabla de eventos del corto para sonido/mezcla.py: los de la historia (flash tras el gancho, golpes de KICKS) y
 * los de cartoon/sonido.json (efectos, música por secciones, ambientes) anclados a palabras.
 */
export function planSonido({ historia, sonido = null, words, total, voz = null, salida }) {
  const avisos = []
  const t = (ref, que) => { const v = resolverTiempo(ref, words, total); if (v === null) avisos.push(`sonido.json: ${que} pide «${typeof ref === 'object' ? ref.en : ref}» y la voz no lo dice.`); return v }
  const eventos = []
  const flash = Number(historia.FLASH_AT)
  if (Number.isFinite(flash) && flash > 0 && sonido?.flash !== false) eventos.push({ t: flash / FPS, tipo: 'flash' })
  for (const [t0, g] of historia.KICKS ?? []) if (sonido?.golpes !== false) eventos.push({ t: Number(t0), tipo: 'golpe', nivel: -8 + 6 * Math.log10(Math.max(0.3, Number(g) || 1)) })
  for (const e of sonido?.efectos ?? []) {
    const v = t(e.en !== undefined ? { en: e.en, k: e.k, dt: e.dt, fin: e.fin } : e.f !== undefined ? { f: e.f, dt: e.dt } : { t: e.t ?? 0, dt: e.dt }, `el efecto «${e.tipo}»`)
    if (v !== null) eventos.push({ t: Math.max(0, Math.min(total - 0.05, v)), tipo: e.tipo, ...(e.nivel !== undefined ? { nivel: e.nivel } : {}), ...(e.pan !== undefined ? { pan: e.pan } : {}), ...(e.dur ? { dur: e.dur } : {}) })
  }
  const tramos = (lista, que, defecto) => {
    const crudos = (lista?.length ? lista : defecto).map((s) => ({ ...s, desde: t(s.desde ?? 0, `${que} «${s.estilo ?? s.tipo}»`), hasta: s.hasta !== undefined ? t(s.hasta, `${que} «${s.estilo ?? s.tipo}»`) : null })).filter((s) => s.desde !== null)
    crudos.sort((a, b) => a.desde - b.desde)
    return crudos.map((s, i) => ({ ...s, hasta: Math.min(total, s.hasta ?? (crudos[i + 1]?.desde ?? total)) })).filter((s) => s.hasta > s.desde)
  }
  const musica = tramos(sonido?.musica, 'la música', [{ desde: 0, estilo: 'marcha' }]).map(({ desde, hasta, estilo, nivel }) => ({ desde, hasta, estilo, ...(nivel !== undefined ? { nivel } : {}) }))
  const ambiente = tramos(sonido?.ambiente, 'el ambiente', [{ desde: 0, tipo: 'dia' }]).map(({ desde, hasta, tipo, nivel }) => ({ desde, hasta, tipo, ...(nivel !== undefined ? { nivel } : {}) }))
  return {
    plan: { total, voz, palabras: words, salida, eventos, musica, ambiente, tono: sonido?.tono || 'Bb', bpm: Number(sonido?.bpm) || 120, semilla: Number(sonido?.semilla) || 1831 },
    avisos
  }
}

export async function mezclar(plan, trabajo) {
  const archivo = join(trabajo, 'plan-sonido.json')
  await fs.writeFile(archivo, JSON.stringify(plan))
  const py = await pythonConNumpy()
  await exec(py, [join(AQUI, 'sonido', 'mezcla.py'), archivo], { maxBuffer: 64 * 1024 * 1024, timeout: 30 * 60 * 1000 })
  let control = null
  try {
    const { stdout } = await exec(py, [join(AQUI, 'comprobar-sonido.py'), plan.salida, '--plan', archivo, '--corregir', '--json'], { maxBuffer: 8 * 1024 * 1024, timeout: 5 * 60 * 1000 })
    control = JSON.parse(stdout)
  } catch (e) {
    try { control = JSON.parse(e.stdout || '{}') } catch {}
    if (!control?.ok) throw new Error(`El balance de sonido no pasó el control automático:\n${(control?.errores || [e.message]).join('\n')}`)
  }
  const informe = JSON.parse(await fs.readFile(join(plan.salida, 'informe.json'), 'utf8'))
  return { ...informe, controlSonido: control }
}

// ───────────────────────── Preparar ─────────────────────────

async function leerJson(path) { try { return JSON.parse(await fs.readFile(path, 'utf8')) } catch { return null } }

/**
 * Prepara un corto en `dir`. `investigacion` es la carpeta del video (cartoon/, guiones/, sonido.json); `audio` la voz
 * aprobada (o null para una prueba: `words`/`total` estimados).
 */
export async function prepararCartoon({ dir, investigacion, formato = 'vertical', audio = null, words = null, total = null, transcribe = null, cortes = [], sinSubtitulos = false, runtime, titulo = null, prior = null, estiloUsuario = null, send = () => {}, signal } = {}) {
  const fuente = join(investigacion, 'cartoon')
  if (!existsSync(join(fuente, 'story.ts'))) throw Object.assign(new Error('Falta el corto: cartoon/story.ts en la carpeta del video (la IA copia la plantilla y escribe la historia).'), { status: 400 })
  await fs.mkdir(join(investigacion, 'voz'), { recursive: true })
  if (audio) {
    herramienta(send, 't_transcribir', 'Transcripción palabra por palabra', 'Parakeet sobre la voz aprobada')
    const huella = await digest(audio)
    const cache = join(investigacion, 'voz', 'palabras.json')
    const previo = await leerJson(cache)
    if (previo?.huella === huella && previo.words?.length) { words = previo.words; total = previo.total }
    else {
      if (!transcribe) throw new Error('No hay transcriptor para medir la voz.')
      const guion = existsSync(join(investigacion, 'guiones', 'guion.md')) ? locucion(await fs.readFile(join(investigacion, 'guiones', 'guion.md'), 'utf8')) : ''
      const terminos = [...new Set(guion.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter((w) => w.length > 3))].slice(0, 200)
      const oidas = normalizarPalabras(await transcribe(audio, { terminos, signal }))
      total = await duracion(audio)
      // El guion sobre la transcripción: pal() busca las palabras del guion aunque el transcriptor oyera otra cosa.
      const alineado = guion ? await alinearGuion(guion, oidas) : { words: oidas, emparejadas: 1 }
      words = alineado.words
      await atomico(cache, { huella, total, words, oidas, emparejadas: alineado.emparejadas })
      if (alineado.emparejadas < 0.6) send({ type: 'tool_progress', toolId: 't_transcribir', message: `⚠ Solo el ${Math.round(alineado.emparejadas * 100)} % del guion se oye tal cual en la voz: ¿la voz lee otro texto?` })
    }
    terminada(send, 't_transcribir', `${words.length} palabras con tiempo (${Number(total).toFixed(2)} s de voz) → voz/palabras.json.`)
  }
  if (!words?.length || !total) throw new Error('Faltan las palabras con tiempo de la voz.')

  herramienta(send, 't_proyecto', 'Proyecto Remotion', 'plantilla del puente + cartoon/ + voz + formato')
  const subtitulos = sinSubtitulos ? { ...leerSubtitulos(investigacion), activo: false } : leerSubtitulos(investigacion)
  const { src } = await prepararCarpeta({ dir, fuente, formato, words, total, runtime, subtitulos })
  terminada(send, 't_proyecto', `Proyecto listo (${formato}${subtitulos.activo ? ', con subtítulos' : ''}).`)

  herramienta(send, 't_historia', 'Auditoría de la historia', 'comprobar-historia: palabras, tomas, cámara, lente, montaje')
  let mod
  try { mod = await cargarHistoria({ src, runtime }) } catch (e) { throw Object.assign(new Error(`story.ts no compila:\n${e.message.slice(0, 2000)}`), { status: 400 }) }
  const auditoria = auditarHistoria(mod, { formato, cortes })
  const m = auditoria.metricas
  terminada(send, 't_historia', [`${m.tomas} tomas en ${m.duracion} s, toma media ${m.tomaMedia} s, pico ${m.picoPx} px/cuadro, DOF ${m.dofPorCiento} %.`, ...auditoria.errores.map((e) => `✘ ${e}`), ...auditoria.avisos.map((a) => `⚠ ${a}`)].join('\n'))
  if (auditoria.errores.length) throw Object.assign(new Error(`La historia no cuadra con la voz:\n- ${auditoria.errores.slice(0, 10).join('\n- ')}`), { status: 400 })
  await fs.writeFile(join(dir, 'tomas.json'), JSON.stringify(auditoria.tomas, null, 1))

  const TOTAL = Number(mod.historia.TOTAL)
  const manifest = {
    schema: 1, style: 'cartoon-3d', projectDir: dir, revision: (prior?.revision || 0) + 1, title: titulo || 'Corto cartoon',
    format: formato, fps: FPS, width: formato === 'horizontal' ? 1920 : 1080, height: formato === 'horizontal' ? 1080 : 1920, duration: TOTAL / FPS,
    audio: audio ? { path: audio, duration: total, sha256: await digest(audio) } : null, words: words.length, voz: total,
    timing: audio ? 'phonetic-alignment' : 'estimated', researchPath: investigacion,
    portada: { ...(await leerJson(join(fuente, 'portada.json')) ?? {}) },
    auditoria: { errores: auditoria.errores, avisos: auditoria.avisos, metricas: auditoria.metricas },
    scenes: mod.historia.SHOTS.map((s) => ({ id: `toma-${s.id}`, title: `Toma ${s.id} (${s.light})`, text: words.filter((w) => w.s * FPS >= s.a && w.s * FPS < s.b).map((w) => w.w).join(' '), duration: redondear((s.b - s.a) / FPS) })),
    character: null, subtitulos,
    production: { status: 'ready', engine: 'cartoon' }
  }
  if (prior?.render) manifest.render = prior.render
  { const estilo = estiloUsuario ?? estiloUsuarioParaManifest(null, prior); if (estilo) manifest.estiloUsuario = estilo }
  await atomico(join(dir, 'manifest.json'), manifest)
  return { manifest, auditoria, historia: mod.historia, words, total }
}

// ───────────────────────── Renderizar ─────────────────────────

export async function renderizarCartoon({ dir, manifest, runtime, motorDir, send = () => {}, cancelado = () => false, mudo = null }) {
  const req = createRequire(join(runtime, 'package.json'))
  const { bundle } = req('@remotion/bundler')
  const { renderMedia, renderStill, selectComposition, openBrowser } = req('@remotion/renderer')
  const browserExecutable = CHROME.find(existsSync)
  if (!browserExecutable) throw new Error('Se requiere Google Chrome instalado para renderizar.')
  const trabajo = join(dir, `render-trabajo-r${manifest.revision}`)
  await fs.rm(trabajo, { recursive: true, force: true })
  await fs.mkdir(trabajo, { recursive: true })
  const chromiumOptions = { gl: perfilActual().remotion.gl }
  const vertical = manifest.format !== 'horizontal'
  const palabras = JSON.parse(await fs.readFile(join(dir, 'src', 'datos', 'palabras.json'), 'utf8'))

  herramienta(send, 't_bundle', 'Remotion', 'bundle src/index.tsx (three.js + postprocessing)')
  const serveUrl = await bundle({ entryPoint: join(dir, 'src', 'index.tsx'), rootDir: dir, publicDir: join(dir, 'public'), outDir: join(trabajo, 'bundle'), onProgress: (v) => send({ type: 'progress', stage: 'bundle', progress: v / 100 }) })
  terminada(send, 't_bundle', 'Composición compilada.')
  const mod = await cargarHistoria({ src: join(dir, 'src'), runtime })
  if (cancelado()) throw new Error('Render cancelado.')

  const navegador = await openBrowser('chrome', { browserExecutable, chromiumOptions, logLevel: 'error' })
  try {
    const composition = await selectComposition({ serveUrl, id: COMPOSICION, browserExecutable, chromiumOptions, puppeteerInstance: navegador })
    // WebGL con sombras 4096 y MSAA: pocos hilos rinden más que muchos.
    const concurrency = perfilActual().remotion.concurrenciaPesada
    herramienta(send, 't_render', 'Remotion', `${composition.durationInFrames} cuadros a ${composition.fps} FPS · ${composition.width}×${composition.height} · ${concurrency} hilos · GL ${chromiumOptions.gl}`)
    const soloVideo = join(trabajo, 'video-solo.mp4')
    const srcHash = await firmaDirectorio(join(dir, 'src'))
    const pubHash = await firmaDirectorio(join(dir, 'public'))
    // v 2: los trozos guardados antes no se revisaban y pueden traer cuadros rotos.
    const baseCfg = { v: 2, srcHash, pubHash, width: composition.width, height: composition.height, fps: composition.fps, crf: 16 }
    const tomasJson = join(dir, 'tomas.json')
    let rangos = []
    try {
      const tomas = JSON.parse(await fs.readFile(tomasJson, 'utf8'))
      const lista = Array.isArray(tomas) ? tomas : (tomas?.tomas || [])
      let cursor = 0
      for (let i = 0; i < lista.length && cursor < composition.durationInFrames; i++) {
        const tm = lista[i]
        const fin = i === lista.length - 1
          ? composition.durationInFrames - 1
          : Math.min(composition.durationInFrames - 1, Math.max(cursor, Math.round((Number(tm.fin ?? tm.end ?? 0)) * composition.fps) - 1))
        if (fin >= cursor) {
          rangos.push({ id: `toma-${i}`, start: cursor, end: fin, clave: hashObjeto({ baseCfg, start: cursor, end: fin }) })
          cursor = fin + 1
        }
      }
    } catch {}
    if (!rangos.length) {
      rangos = dividirSegmentosPorTope([{ id: 'bloque', start: 0, end: composition.durationInFrames - 1, clave: hashObjeto(baseCfg) }], 300)
    } else if (rangos[rangos.length - 1].end < composition.durationInFrames - 1) {
      const ult = rangos[rangos.length - 1]
      ult.end = composition.durationInFrames - 1
      ult.clave = hashObjeto({ baseCfg, start: ult.start, end: ult.end })
    }
    const cacheDir = join(dir, 'render-cache-cartoon')
    let ultimo = 0
    const rotos = { reparados: [], sinArreglo: [] }
    const resInc = await renderIncremental({
      cacheDir,
      segmentos: rangos,
      totalFrames: composition.durationInFrames,
      salida: soloVideo,
      cancelado,
      onProgress: (progress) => {
        if (Date.now() - ultimo > 250 || progress >= 1) {
          ultimo = Date.now()
          send({ type: 'progress', stage: 'render', progress })
        }
      },
      renderSegmento: async (seg, tmpPath, onSegProgress) => {
        await renderMedia({
          serveUrl, composition, browserExecutable, chromiumOptions, puppeteerInstance: navegador, codec: 'h264', crf: 16, pixelFormat: 'yuv420p', colorSpace: 'bt709',
          muted: true, outputLocation: tmpPath, concurrency, timeoutInMilliseconds: 240000, logLevel: 'error',
          frameRange: [seg.start, seg.end],
          onProgress: ({ progress }) => { onSegProgress(progress); if (cancelado()) throw new Error('Render cancelado.') }
        })
      },
      verificarSegmento: async (seg, segPath) => {
        const r = await repararCuadrosRotos({
          video: segPath,
          trabajo: join(trabajo, `rotos-${seg.id}`),
          crf: 16,
          renderCuadro: (localF, output) => {
            if (cancelado()) throw new Error('Render cancelado.')
            return renderStill({ serveUrl, composition, browserExecutable, chromiumOptions, puppeteerInstance: navegador, output, frame: seg.start + localF, imageFormat: 'png', overwrite: true })
          }
        })
        rotos.reparados.push(...r.reparados.map((f) => seg.start + f))
        rotos.sinArreglo.push(...r.sinArreglo.map((f) => seg.start + f))
      }
    })
    terminada(
      send,
      't_render',
      resInc.reutilizados > 0
        ? `Render incremental: ${resInc.reutilizados}/${resInc.totalSegmentos} tomas reutilizadas del caché (${resInc.framesRenderizados} cuadros nuevos).`
        : `${composition.durationInFrames} cuadros renderizados.`
    )

    const enSegundos = (lista) => lista.map((f) => `${(f / composition.fps).toFixed(2)} s`).join(', ')
    herramienta(send, 't_rotos', 'Cuadros rotos', 'verificación en los trozos recién renderizados')
    terminada(send, 't_rotos', [
      rotos.reparados.length ? `${rotos.reparados.length} cuadro(s) roto(s) rehecho(s): ${enSegundos(rotos.reparados)}.` : 'Ningún cuadro roto.',
      ...(rotos.sinArreglo.length ? [`⚠ No se pudieron rehacer: ${enSegundos(rotos.sinArreglo)}.`] : [])
    ].join('\n'))

    // Fused videos only need the silent picture and the sound events: the final step mixes the whole video.
    if (mudo) {
      if (composition.durationInFrames < mudo.cuadros) throw new Error(`Cartoon hizo ${composition.durationInFrames} cuadros y se necesitan ${mudo.cuadros}.`)
      const video = join(dir, 'mudo.mp4')
      await fs.rename(soloVideo, video)
      await fs.rm(trabajo, { recursive: true, force: true }).catch(() => {})
      const sonido = planSonido({ historia: mod.historia, sonido: await leerJson(join(manifest.researchPath, 'cartoon', 'sonido.json')), words: palabras.words, total: composition.durationInFrames / composition.fps })
      return { video, cuadros: composition.durationInFrames, plan: sonido.plan, avisos: sonido.avisos, rotos, cache: resInc.reutilizados === resInc.totalSegmentos }
    }

    // Portada: el cuadro que pida cartoon/portada.json ({"cuadro": n} o {"en": "palabra"}), si no el final del gancho.
    const total = composition.durationInFrames / composition.fps
    const p = manifest.portada || {}
    const tPortada = Number.isFinite(Number(p.cuadro)) ? Number(p.cuadro) / FPS : (p.en ? resolverTiempo({ en: p.en }, palabras.words, total) : null)
    const fPortada = Math.min(composition.durationInFrames - 1, Math.round((tPortada ?? Math.max(0.6, (Number(mod.historia.FLASH_AT) || 60) / FPS - 0.4)) * FPS))
    const fotoPortada = join(trabajo, 'portada-cuadro.png')
    await renderStill({ serveUrl, composition, browserExecutable, chromiumOptions, puppeteerInstance: navegador, output: fotoPortada, frame: fPortada, imageFormat: 'png' })

    herramienta(send, 't_sonido', 'Sonido de la skill', 'efectos sintetizados · banda original bajo la voz · -15 LUFS')
    const sonidoJson = await leerJson(join(manifest.researchPath, 'cartoon', 'sonido.json'))
    const voz = manifest.audio?.path && existsSync(manifest.audio.path) ? manifest.audio.path : null
    const { plan, avisos: avisosSonido } = planSonido({ historia: mod.historia, sonido: sonidoJson, words: palabras.words, total, voz, salida: join(trabajo, 'sonido') })
    const informe = await mezclar(plan, trabajo)
    const videoPath = join(trabajo, 'video.mp4')
    await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-i', soloVideo, '-i', join(trabajo, 'sonido', 'mezcla.wav'), '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-movflags', '+faststart', videoPath])
    const margenTxt = typeof informe.margenVozMusica === 'number' ? ` · margen voz/música +${informe.margenVozMusica} LU` : ''
    const ajusteTxt = informe.controlSonido?.corregido ? ` · música autoajustada (${informe.controlSonido.ajusteMusicaDb} dB)` : ''
    terminada(send, 't_sonido', `Mezcla ${informe.lufs} LUFS · pico ${informe.picoReal} dBTP${margenTxt}${ajusteTxt} · ${informe.eventos} efectos y ambientes · música ${plan.musica.map((s) => s.estilo).join(' → ')}.${avisosSonido.length ? `\n⚠ ${avisosSonido.join('\n⚠ ')}` : ''}`)

    herramienta(send, 't_portada', 'Portada', vertical ? 'primer fotograma 1080×1920' : 'miniatura 1280×720 para YouTube')
    const portada = join(trabajo, 'portada.png')
    const tituloPortada = tituloCorto(p.titulo || manifest.title)
    try {
      await pintarMiniatura({ salida: portada, vertical, titulo: tituloPortada, destacado: p.destacado, acento: p.acento || '#FFB36B', imagen: `data:image/png;base64,${(await fs.readFile(fotoPortada)).toString('base64')}` })
    } catch (e) {
      console.warn('[cartoon] Miniatura con título no salió, uso el cuadro:', e.message)
      if (vertical) await fs.copyFile(fotoPortada, portada)
      else await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-i', fotoPortada, '-vf', 'scale=1280:720:flags=lanczos', portada])
    }
    if (vertical && motorDir) await exec(process.execPath, [join(motorDir, 'portada.mjs'), videoPath, portada], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
    terminada(send, 't_portada', vertical ? `Portada «${tituloPortada}» como primer fotograma.` : `Miniatura «${tituloPortada}» lista (no va dentro del video).`)

    herramienta(send, 't_auditoria', 'Comprobaciones', 'comprobar.mjs (técnica) · comprobar-video.py (cuadro a cuadro) · comprobar-look.py (look) · hoja')
    const hoja = join(trabajo, 'hoja.png')
    if (motorDir) await exec(process.execPath, [join(motorDir, 'hoja.mjs'), videoPath, hoja, '--n', '16'], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }).catch(() => {})
    let tecnica = ''
    const comprobar = motorDir && join(motorDir, '..', 'skills', 'video-base', 'scripts', 'comprobar.mjs')
    if (comprobar && existsSync(comprobar)) {
      try {
        const frames = composition.durationInFrames + (vertical ? 1 : 0)
        const r = await exec(process.execPath, [comprobar, videoPath, '--duracion', String(frames / composition.fps), '--fps', String(composition.fps), '--tamano', `${composition.width}x${composition.height}`, '--lufs', '-15', '--pico', '-1'], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
        tecnica = r.stdout.trim()
      } catch (e) { throw new Error(`El video no pasó la auditoría técnica:\n${e.stdout || e.message}`) }
    }
    const qaDir = join(trabajo, 'qa')
    // El QA mira el corto sin la portada-fotograma (en vertical va pegada delante y no es un cuadro de la historia).
    const videoQa = join(trabajo, 'video-qa.mp4')
    await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-i', soloVideo, '-i', join(trabajo, 'sonido', 'mezcla.wav'), '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', videoQa])
    let qa = ''
    try { qa = (await exec(await pythonConNumpy(), [join(AQUI, 'comprobar-video.py'), videoQa, qaDir, tomasJson], { maxBuffer: 32 * 1024 * 1024 })).stdout } catch (e) { qa = e.stdout || e.message }
    // El look (comprobar-look.py): un cuadro por toma contra los rangos de la referencia (sobre todo para mundos nuevos).
    let look = ''
    try { look = (await exec(await pythonConNumpy(), [join(AQUI, 'comprobar-look.py'), videoQa, tomasJson], { maxBuffer: 8 * 1024 * 1024 })).stdout } catch (e) { look = e.stdout || e.message }
    const qaMal = [...qa.split('\n'), ...look.split('\n').map((l) => (l.startsWith('✘') || l.startsWith('⚠') ? `${l.slice(0, 2)}Look · ${l.slice(2)}` : l))].filter((l) => l.startsWith('✘') || l.startsWith('⚠'))
    terminada(send, 't_auditoria', [tecnica || 'Auditoría técnica aprobada.', ...(qaMal.length ? qaMal : ['✔ QA cuadro a cuadro sin errores.'])].join('\n'))

    const salida = join(dir, `render-r${manifest.revision}-${Date.now()}`)
    await fs.mkdir(salida)
    const finalVideo = join(salida, 'video.mp4')
    await fs.rename(videoPath, finalVideo)
    await fs.rename(portada, join(salida, 'portada.png'))
    if (existsSync(hoja)) await fs.rename(hoja, join(salida, 'hoja.png'))
    if (existsSync(qaDir)) await fs.rename(qaDir, join(salida, 'qa'))
    await fs.copyFile(join(trabajo, 'sonido', 'cues.md'), join(salida, 'sonido.md')).catch(() => {})
    if (look) await fs.writeFile(join(salida, 'look.md'), look)
    await fs.writeFile(join(salida, 'auditoria.json'), JSON.stringify({ historia: manifest.auditoria, sonido: informe, qa: qaMal }, null, 2))
    await fs.rm(trabajo, { recursive: true, force: true }).catch(() => {})
    return {
      videoPath: finalVideo, videoUrl: `/api/workspace/file?path=${encodeURIComponent(finalVideo)}`,
      portadaPath: join(salida, 'portada.png'), hojaPath: join(salida, 'hoja.png'), hojaUrl: `/api/workspace/file?path=${encodeURIComponent(join(salida, 'hoja.png'))}`,
      qaPath: join(salida, 'qa', 'informe.md'),
      duration: await duracion(finalVideo), engine: 'cartoon', fps: composition.fps, width: composition.width, height: composition.height,
      sizeBytes: statSync(finalVideo).size, revision: manifest.revision, exportedAt: new Date().toISOString(), loudness: { lufs: informe.lufs, truePeak: informe.picoReal },
      avisos: [...qaMal.map((l) => l.slice(2)), ...avisosSonido], audioPath: manifest.audio?.path ?? null, previewOnly: false
    }
  } finally {
    await navegador.close({ silent: true }).catch(() => {})
  }
}

// ───────────────────────── El módulo para el servidor ─────────────────────────

export function crearCartoon({ dirFor, transcribe, motorDir, runtime }) {
  const ocupados = new Set()
  async function prepare(body = {}, { onEvent = () => {}, signal } = {}) {
    const dir = dirFor(body.projectId, body.workspace || body.customWorkspacePath)
    if (typeof body.audioPath !== 'string' || !isAbsolute(body.audioPath) || !existsSync(body.audioPath)) throw Object.assign(new Error('Se requiere la ruta absoluta de la locución aprobada.'), { status: 400 })
    const investigacion = [body.researchPath, body.workspace].filter(Boolean).find((p) => existsSync(join(p, 'cartoon', 'story.ts')))
    if (!investigacion) throw Object.assign(new Error('No encuentro el corto (cartoon/story.ts). Pídele al director que lo escriba y lo compruebe.'), { status: 400 })
    if (ocupados.has(dir)) throw Object.assign(new Error('El proyecto tiene una operación en curso.'), { status: 409 })
    ocupados.add(dir)
    try {
      let prior = null
      try { prior = JSON.parse(await fs.readFile(join(dir, 'manifest.json'), 'utf8')) } catch {}
      const { manifest } = await prepararCartoon({ dir, investigacion, formato: body.format === 'horizontal' ? 'horizontal' : 'vertical', audio: body.audioPath, transcribe, runtime: runtime(), titulo: body.title, prior, estiloUsuario: estiloUsuarioParaManifest(body, prior), send: onEvent, signal })
      return { success: true, manifest, projectDir: dir }
    } finally { ocupados.delete(dir) }
  }
  async function render(req, res, { manifest, dir, onCancel } = {}) {
    if (ocupados.has(dir)) throw Object.assign(new Error('El video ya se está renderizando.'), { status: 409 })
    ocupados.add(dir)
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
      res.setHeader('Cache-Control', 'no-cache, no-transform')
      res.flushHeaders?.()
    }
    const send = (d) => { if (!res.destroyed) res.write(`data: ${JSON.stringify(d)}\n\n`) }
    let cortado = false
    if (typeof onCancel === 'function') onCancel(() => { cortado = true })
    res.on('close', () => { if (!res.writableEnded) cortado = true })
    try {
      if (manifest.audio && (!existsSync(manifest.audio.path) || await digest(manifest.audio.path) !== manifest.audio.sha256)) throw new Error('La voz cambió después de preparar el video. Vuelve a producirlo.')
      const data = await renderizarCartoon({ dir, manifest, runtime: runtime(), motorDir, send, cancelado: () => cortado })
      manifest.render = data
      await atomico(join(dir, 'manifest.json'), manifest)
      send({ type: 'done', ...data })
    } catch (e) {
      send({ type: 'error', message: e.message, cancelled: cortado })
    } finally {
      ocupados.delete(dir)
      res.end()
    }
  }
  return { prepare, render }
}
