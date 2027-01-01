import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { existsSync, statSync } from 'node:fs'
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'
import os from 'node:os'

import {
  mediana,
  calcularOutlierScore,
  calcularVelocidad,
  calcularCalidadEngagement,
  analizarIntencionComentarios,
  puntuarVideos,
  agruparTendencias,
  analizarCuentaPropia,
  evaluarConceptoYRecomendar,
  compararGanchosPropios,
  verificarAlineacionNicho
} from '../resources/motor/creador/algoritmo.mjs'
import {
  guardarConfigCreador,
  estadoPublicoCreador,
  leerConfigCreador,
  rutasCreador,
  detectarBinariosLocales
} from '../resources/motor/creador/config.mjs'
import { parsearVideosImportados, leerHistorialTrama } from '../resources/motor/creador/tiktok.mjs'
import { analizarRitmoVideo, extraerGancho, clasificarArquetipoGancho } from '../resources/motor/creador/deconstructor.mjs'
import { buildCreadorRecomendacionPrompt, evaluarAprobacionCreador, parseRecomendacionCreador, seccionModoCreador } from '../resources/motor/creador/prompt.mjs'
import { buildLibrePrompt, parseEntregaLibre } from '../resources/motor/libre/prompt.mjs'
import { mcpVoz } from '../resources/motor/voz-mcp.mjs'
import { recolectarEntregaLibre } from '../resources/motor/libre/entrega.mjs'

const execFileAsync = promisify(execFile)

test('algoritmo: Outlier Score, Velocidad doble-snapshot, Engagement ponderado e Intención en comentarios', () => {
  assert.equal(mediana([1000, 50000, 3000, 2000, 4000]), 3000)

  const outlier = calcularOutlierScore({ vistas: 180000, seguidores: 5000 }, 6000)
  assert.equal(outlier.score, 30)
  assert.equal(outlier.metodo, 'mediana_autor')

  const ahora = Date.parse('2026-11-21T20:00:00Z')
  const velFresco = calcularVelocidad(
    { vistas: 50000, publicadoEn: '2026-11-21T10:00:00Z' },
    { vistas: 20000, capturadoEn: '2026-11-21T17:00:00Z' },
    ahora
  )
  assert.equal(velFresco.frescura, 1.5)
  assert.equal(velFresco.aceleracionPorHora, 10000)

  const velViejo = calcularVelocidad(
    { vistas: 50000, publicadoEn: '2026-10-20T10:00:00Z' },
    null,
    ahora
  )
  assert.ok(velFresco.indiceVelocidad > velViejo.indiceVelocidad * 3)

  const engAlto = calcularCalidadEngagement({ vistas: 10000, likes: 300, comentarios: 40, guardados: 450, compartidos: 250 })
  const engSoloLikes = calcularCalidadEngagement({ vistas: 10000, likes: 1000, comentarios: 5, guardados: 10, compartidos: 5 })
  assert.ok(engAlto.indiceCalidad > engSoloLikes.indiceCalidad * 4)

  const intencion = analizarIntencionComentarios([
    '¿Cómo hiciste esa automatización?',
    'Pasa el link de la herramienta por favor',
    'Parte 2!!',
    'A mí me da error al conectarlo'
  ])
  assert.equal(intencion.totalConIntencion, 4)
  assert.equal(intencion.ratioIntencionPct, 100)
  assert.equal(intencion.ejemplos.pideParte2.length, 1)
})

test('algoritmo: clustering separa Tendencias Confirmadas de Cisnes Negros y detecta fatiga de fórmula propia', () => {
  const ahora = Date.parse('2026-11-21T20:00:00Z')
  const hace18h = new Date(ahora - 18 * 3600 * 1000).toISOString()

  const crudos = [
    // Creador A historial base + outlier sobre agentes de ventas
    { id: 'a1', autor: '@creadorA', seguidores: 10000, vistas: 4000, publicadoEn: hace18h, titulo: 'Rutina de oficina' },
    { id: 'a2', autor: '@creadorA', seguidores: 10000, vistas: 4500, publicadoEn: hace18h, titulo: 'Café de la mañana' },
    { id: 'a3', autor: '@creadorA', seguidores: 10000, vistas: 120000, likes: 9000, guardados: 4200, compartidos: 1800, publicadoEn: hace18h, titulo: 'Probé reemplazar mi equipo de ventas con agentes IA', hashtags: ['#agentesia', '#ventas'], url: 'https://www.tiktok.com/@creadorA/video/1' },
    // Creador B historial base + outlier convergente en el mismo tema
    { id: 'b1', autor: '@creadorB', seguidores: 8000, vistas: 3000, publicadoEn: hace18h, titulo: 'Vlog martes' },
    { id: 'b2', autor: '@creadorB', seguidores: 8000, vistas: 3200, publicadoEn: hace18h, titulo: 'Setup escritorio' },
    { id: 'b3', autor: '@creadorB', seguidores: 8000, vistas: 95000, likes: 7000, guardados: 3500, compartidos: 1500, publicadoEn: hace18h, titulo: 'Probé agentes IA para cerrar ventas automáticas', hashtags: ['#agentesia', '#ventas'], url: 'https://www.tiktok.com/@creadorB/video/2' },
    // Creador C pequeño con un formato único explosivo (cisne negro)
    { id: 'c1', autor: '@creadorC', seguidores: 1500, vistas: 600, publicadoEn: hace18h, titulo: 'Prueba 1' },
    { id: 'c2', autor: '@creadorC', seguidores: 1500, vistas: 700, publicadoEn: hace18h, titulo: 'Prueba 2' },
    { id: 'c3', autor: '@creadorC', seguidores: 1500, vistas: 88000, likes: 6200, guardados: 5100, compartidos: 2200, publicadoEn: hace18h, titulo: 'El mito oculto de las baterías de estado sólido', hashtags: ['#energia'], url: 'https://www.tiktok.com/@creadorC/video/3' }
  ]

  const puntuados = puntuarVideos(crudos, { umbralOutlier: 3.0, ahoraMs: ahora })
  const { confirmadas, cisnesNegros } = agruparTendencias(puntuados, { umbralOutlier: 3.0 })

  assert.equal(confirmadas.length, 1)
  assert.equal(confirmadas[0].creadoresDistintos, 2)
  assert.equal(confirmadas[0].categoria, 'tendencia_confirmada')
  assert.ok(cisnesNegros.length >= 1)
  assert.equal(cisnesNegros[0].categoria, 'cisne_negro')

  // Cuenta propia: 3 videos recientes con 'lista-rapida' cayendo en cadena vs 2 outliers con 'experimento-en-vivo'
  const propios = [
    { id: 'p5', titulo: '5 herramientas de IA para hoy', vistas: 2100, guardados: 15, compartidos: 4, duracionSeg: 90, publicadoEn: '2026-11-20T12:00:00Z' },
    { id: 'p4', titulo: '7 apps gratis de productividad', vistas: 3800, guardados: 30, compartidos: 10, duracionSeg: 88, publicadoEn: '2026-11-18T12:00:00Z' },
    { id: 'p3', titulo: '3 trucos secretos de ChatGPT', vistas: 6200, guardados: 60, compartidos: 20, duracionSeg: 85, publicadoEn: '2026-11-16T12:00:00Z' },
    { id: 'p2', titulo: 'Probé crear una tienda en vivo en 24h', vistas: 48000, guardados: 1800, compartidos: 620, duracionSeg: 52, publicadoEn: '2026-11-10T12:00:00Z' },
    { id: 'p1', titulo: 'Puse a prueba un agente comercial real', vistas: 39000, guardados: 1400, compartidos: 510, duracionSeg: 48, publicadoEn: '2026-11-05T12:00:00Z' }
  ]
  const analisisPropio = analizarCuentaPropia(propios)
  assert.equal(analisisPropio.tieneDatos, true)
  assert.ok(analisisPropio.alertasFatiga.some((a) => a.formula === 'lista-rapida' && a.bajandoEnCadena))
  assert.equal(analisisPropio.mejoresFormulas[0].formula, 'experimento-en-vivo')
  assert.ok(analisisPropio.duracionOptimaSeg && analisisPropio.duracionOptimaSeg <= 60)

  // Evaluar un concepto que insiste en usar la fórmula fatigada -> debe recomendar NO usarla
  const dictamen = evaluarConceptoYRecomendar({
    concepto: '5 herramientas de IA para editar fotos',
    formato: 'vertical',
    duracion: 90,
    tendencias: { confirmadas, cisnesNegros },
    analisisPropio,
    nicho: { nombre: 'IA y Negocios' }
  })
  assert.equal(dictamen.veredicto, 'cambiar_formula')
  assert.ok(dictamen.recomendaciones.some((r) => r.tipo === 'evitar_formula'))
  assert.ok(dictamen.recomendaciones.some((r) => r.tipo === 'tema_mas_interesante'))
  assert.ok(dictamen.recomendaciones.some((r) => r.tipo === 'usar_formula_propia'))
})

test('algoritmo: fórmula ganadora que sigue funcionando se explota buscando mejora (sin bloquearla) y tras 4+ seguidas sugiere intercalar experimento', () => {
  // 2 videos recientes con 'experimento-en-vivo' rindiendo muy por encima de la mediana (no caen)
  const propiosActiva = [
    { id: 'w5', titulo: 'Probé un flujo nuevo con IA en vivo', vistas: 55000, guardados: 2100, compartidos: 700, duracionSeg: 45, publicadoEn: '2026-11-21T12:00:00Z' },
    { id: 'w4', titulo: 'Puse a prueba este editor en tiempo real', vistas: 48000, guardados: 1800, compartidos: 600, duracionSeg: 48, publicadoEn: '2026-11-19T12:00:00Z' },
    { id: 'w3', titulo: 'Noticias de tecnología hoy', vistas: 12000, guardados: 100, compartidos: 30, duracionSeg: 50, publicadoEn: '2026-11-15T12:00:00Z' },
    { id: 'w2', titulo: 'Resumen semanal de software', vistas: 11000, guardados: 90, compartidos: 25, duracionSeg: 52, publicadoEn: '2026-11-12T12:00:00Z' },
    { id: 'w1', titulo: 'Novedades de programación', vistas: 10000, guardados: 80, compartidos: 20, duracionSeg: 50, publicadoEn: '2026-11-08T12:00:00Z' }
  ]
  const anActiva = analizarCuentaPropia(propiosActiva)
  assert.equal(anActiva.alertasFatiga.length, 0)
  assert.ok(anActiva.formulasEnRacha.some((f) => f.formula === 'experimento-en-vivo' && !f.sugerirExperimento))

  const dictActiva = evaluarConceptoYRecomendar({
    concepto: 'Probé automatizar mis deploys con un agente IA',
    formato: 'vertical',
    duracion: 48,
    analisisPropio: anActiva
  })
  assert.notEqual(dictActiva.veredicto, 'cambiar_formula')
  assert.ok(dictActiva.recomendaciones.some((r) => r.tipo === 'explotar_y_mejorar_formula'))

  // 4 videos seguidos con 'experimento-en-vivo' aún rindiendo alto -> NO cambia veredicto a cambiar_formula, pero sugiere mejorar o intercalar experimento
  const propiosLarga = [
    { id: 'l7', titulo: 'Probé generar una app en vivo en 60s', vistas: 62000, guardados: 2400, compartidos: 800, duracionSeg: 46, publicadoEn: '2026-11-22T12:00:00Z' },
    { id: 'l6', titulo: 'Puse a prueba un agente de soporte real', vistas: 58000, guardados: 2200, compartidos: 720, duracionSeg: 46, publicadoEn: '2026-11-20T12:00:00Z' },
    { id: 'l5', titulo: 'Probé reemplazar mi calendario con IA', vistas: 54000, guardados: 1900, compartidos: 610, duracionSeg: 48, publicadoEn: '2026-11-18T12:00:00Z' },
    { id: 'l4', titulo: 'Puse a prueba un editor de código nuevo', vistas: 50000, guardados: 1700, compartidos: 550, duracionSeg: 48, publicadoEn: '2026-11-16T12:00:00Z' },
    { id: 'l3', titulo: 'Noticias del sector', vistas: 11000, guardados: 90, compartidos: 25, duracionSeg: 50, publicadoEn: '2026-11-10T12:00:00Z' },
    { id: 'l2', titulo: 'Resumen tech', vistas: 10000, guardados: 80, compartidos: 20, duracionSeg: 50, publicadoEn: '2026-11-08T12:00:00Z' },
    { id: 'l1', titulo: 'Novedades', vistas: 9500, guardados: 70, compartidos: 18, duracionSeg: 50, publicadoEn: '2026-11-05T12:00:00Z' }
  ]
  const anLarga = analizarCuentaPropia(propiosLarga)
  assert.ok(anLarga.formulasEnRacha.some((f) => f.formula === 'experimento-en-vivo' && f.sugerirExperimento === true))
  const dictLarga = evaluarConceptoYRecomendar({
    concepto: 'Probé un nuevo flujo de IA en vivo',
    formato: 'vertical',
    duracion: 48,
    analisisPropio: anLarga
  })
  assert.notEqual(dictLarga.veredicto, 'cambiar_formula')
  assert.ok(dictLarga.recomendaciones.some((r) => r.tipo === 'iterar_o_explorar'))
})

test('config: guarda con permisos 600, enmascara claves y parsea CSV de TikTok Studio', async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-creador-cfg-'))
  const prevEnv = process.env.TRAMA_CREADOR_DIR
  process.env.TRAMA_CREADOR_DIR = tmp
  try {
    guardarConfigCreador({
      activoPorDefecto: true,
      nicho: {
        nombre: 'IA Aplicada',
        keywords: 'agentes ia, automatizacion',
        hashtags: 'ia, negocios',
        watchlist: 'referente1, https://www.tiktok.com/@referente2'
      },
      claves: { apify: 'apify_api_supersecreto_123456' }
    })
    const modo = statSync(rutasCreador().config).mode & 0o777
    // Windows has no POSIX file modes (always 0o666); the app still calls chmod 600 where it exists.
    if (process.platform !== 'win32') assert.equal(modo, 0o600)

    const cfgReal = leerConfigCreador()
    assert.deepEqual(cfgReal.nicho.hashtags, ['#ia', '#negocios'])
    assert.deepEqual(cfgReal.nicho.watchlist, ['@referente1', '@referente2'])

    const publico = estadoPublicoCreador()
    const apify = publico.proveedores.find((p) => p.id === 'apify')
    assert.equal(apify.configurada, true)
    assert.ok(!apify.muestra.includes('supersecreto'))
    assert.ok(!JSON.stringify(publico).includes('apify_api_supersecreto_123456'))

    const csv = 'titulo,vistas,likes,comentarios,compartidos,guardados,duracion\n"Probé esto en vivo",42000,3100,120,450,980,45\n"Error fatal al vender",19000,1200,80,190,410,55'
    const parsed = parsearVideosImportados(csv)
    assert.equal(parsed.length, 2)
    assert.equal(parsed[0].vistas, 42000)
    assert.equal(parsed[0].guardados, 980)
  } finally {
    if (prevEnv === undefined) delete process.env.TRAMA_CREADOR_DIR
    else process.env.TRAMA_CREADOR_DIR = prevEnv
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('MCP creador-trama habla JSON-RPC por stdio y expone herramientas de tendencias y evaluación', async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-creador-mcp-'))
  const projDir = join(tmp, 'proyecto')
  await fs.mkdir(projDir, { recursive: true })
  try {
    const child = spawn(process.execPath, ['resources/motor/creador/creador-mcp.mjs'], {
      env: { ...process.env, TRAMA_CREADOR_DIR: tmp, TRAMA_PROYECTO: projDir },
      stdio: ['pipe', 'pipe', 'pipe']
    })
    const respuestas = []
    let buf = ''
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (d) => {
      buf += d
      let idx
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim()
        buf = buf.slice(idx + 1)
        if (line) respuestas.push(JSON.parse(line))
      }
    })
    const enviar = (msg) => child.stdin.write(`${JSON.stringify(msg)}\n`)
    const esperarId = async (id) => {
      for (let i = 0; i < 400; i++) {
        const hit = respuestas.find((r) => r.id === id)
        if (hit) return hit
        await new Promise((r) => setTimeout(r, 50))
      }
      throw new Error(`Timeout esperando respuesta id=${id}`)
    }

    enviar({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } } })
    const r1 = await esperarId(1)
    assert.equal(r1.result.serverInfo.name, 'creador-trama')

    enviar({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })
    const r2 = await esperarId(2)
    const names = r2.result.tools.map((t) => t.name)
    assert.ok(names.includes('perfil_creador'))
    assert.ok(names.includes('ejecutar_pulso_tendencias'))
    assert.ok(names.includes('analizar_cuenta_tiktok'))
    assert.ok(names.includes('evaluar_concepto'))
    assert.ok(names.includes('descargar_y_diseccionar_video'))
    assert.ok(names.includes('guardar_estrategia_creador'))

    enviar({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'guardar_estrategia_creador', arguments: { estrategia: { veredicto: 'cambiar_formula', temaRecomendado: 'Agentes IA en vivo' }, guardarEnBiblioteca: true } }
    })
    const r3 = await esperarId(3)
    assert.equal(r3.result.isError, undefined)
    assert.ok(existsSync(join(projDir, 'fuentes', 'estrategia-creador.json')))

    child.kill()
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})


test('prompts de Modo Creador y Estilo LIBRE + parsers + deconstructor y recolectarEntregaLibre con MP4 real', async () => {
  // 1. Prompt Modo Creador Recomendación y parser
  const pRec = buildCreadorRecomendacionPrompt({
    instrucciones: 'Habla en español.',
    topic: '5 herramientas de IA',
    style: 'libre',
    format: 'vertical',
    durationSeconds: 45,
    estadoCreador: { nicho: { nombre: 'IA' }, tiktok: { conectado: false } }
  })
  assert.ok(pRec.includes('NO GENERES EL GUION NI EL VIDEO TODAVÍA'))
  assert.ok(pRec.includes('<recomendacion_creador>'))
  const parsedRec = parseRecomendacionCreador('Texto humano\n<recomendacion_creador>{"veredicto":"cambiar_formula","temaRecomendado":"Prueba real"}</recomendacion_creador>')
  assert.equal(parsedRec.recomendacion.veredicto, 'cambiar_formula')
  assert.equal(parsedRec.limpio, 'Texto humano')

  // 2. Prompt Estilo LIBRE (sin skills, con contrato MP4 y self-QA)
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-libre-test-'))
  try {
    const pLibre = buildLibrePrompt({
      instrucciones: 'Habla en español.',
      topic: 'Explica qué es MCP en 30 segundos',
      format: 'vertical',
      durationSeconds: 30,
      cwd: tmp,
      modoCreadorSeccion: seccionModoCreador({ estadoCreador: { nicho: { nombre: 'IA' } }, decisionUsuario: 'Aplicar recomendación' }),
      tieneCreadorMcp: true
    })
    assert.ok(pLibre.includes('NO sigas ninguna skill prefabricada de TRAMA'))
    assert.ok(pLibre.includes(join(tmp, 'libre-salida', 'video.mp4')))
    assert.ok(pLibre.includes('AUTO-AUDITORÍA OBLIGATORIA'))
    assert.ok(pLibre.includes('MODO CREADOR DE CONTENIDO ACTIVO'))

    const parsedEntrega = parseEntregaLibre('Listo!\n<entrega_libre>{"titulo":"MCP en 30s","motorUsado":"Canvas + FFmpeg"}</entrega_libre>')
    assert.equal(parsedEntrega.meta.titulo, 'MCP en 30s')

    // 3. Crear un MP4 real con 2 cambios de color bruscos usando ffmpeg para probar deconstructor y recolectarEntregaLibre
    const bins = detectarBinariosLocales()
    assert.ok(bins.ffmpeg && bins.ffprobe, 'ffmpeg/ffprobe deben estar disponibles')

    const salidaDir = join(tmp, 'libre-salida')
    await fs.mkdir(salidaDir, { recursive: true })
    const mp4 = join(salidaDir, 'video.mp4')
    await execFileAsync(bins.ffmpeg, [
      '-nostdin', '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'color=c=red:s=360x640:d=1.2:r=30',
      '-f', 'lavfi', '-i', 'color=c=blue:s=360x640:d=1.2:r=30',
      '-f', 'lavfi', '-i', 'color=c=green:s=360x640:d=1.2:r=30',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3.6',
      '-filter_complex', '[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]',
      '-map', '[v]', '-map', '3:a',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '48000', '-movflags', '+faststart',
      mp4
    ], { timeout: 30000 })
    await fs.writeFile(join(salidaDir, 'resultado.json'), JSON.stringify({
      titulo: 'Prueba Libre Real',
      resumen: 'Video generado en test',
      motorUsado: 'FFmpeg Direct',
      videoPath: mp4
    }))

    // Probar deconstructor técnico de ritmo sobre el MP4 real (debe detectar 2 cortes en ~1.2s y ~2.4s)
    const ritmo = await analizarRitmoVideo(mp4, join(tmp, 'analisis-test'))
    assert.equal(ritmo.info.width, 360)
    assert.equal(ritmo.info.height, 640)
    assert.ok(ritmo.ritmo.totalCortes >= 2, `Esperaba >=2 cortes, detectó ${ritmo.ritmo.totalCortes}`)
    assert.ok(ritmo.ritmo.cortesEnPrimeros3s >= 2)
    assert.ok(ritmo.frames.length >= 2)

    // Probar recolector de entrega del estilo LIBRE
    const entrega = await recolectarEntregaLibre({
      cwd: tmp,
      startedAt: Date.now() - 10000,
      motorDir: join(process.cwd(), 'resources', 'motor'),
      tituloFallback: 'Fallback',
      revisionPrevia: 0
    })
    assert.ok(entrega, 'Debe recolectar el MP4 generado')
    assert.equal(entrega.titulo, 'Prueba Libre Real')
    assert.equal(entrega.engine, 'libre')
    assert.equal(entrega.revision, 1)
    assert.equal(entrega.width, 360)
    assert.equal(entrega.height, 640)
    assert.ok(entrega.duration >= 3.4)
    assert.ok(existsSync(entrega.videoPath))
    assert.ok(entrega.portadaPath && existsSync(entrega.portadaPath))
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})


test('Modo Creador: objeciones o preguntas NUNCA aprueban generación de video; seguimiento conserva concepto original', () => {
  const noDebeAprobar = [
    'no, pero tienes que revisar tiktok por que no pudiste?',
    'espera, revisa mi cuenta de tiktok primero',
    '¿por qué no conectaste con tiktok?',
    'no generes el video todavía',
    'Dame otros 2 temas en tendencia de mi nicho antes de decidir',
    'Ver otros dos ángulos antes de decidir',
    'Ver otros dos ángulos para Jev',
    'Ajustar el gancho antes de producir',
    'Mantener Jev, pero cambiar el gancho',
    'Mantener el tema y ajustar el gancho',
    'cambia el tema mejor',
    'todavía no, explícame por qué elegiste ese ángulo'
  ]
  for (const msg of noDebeAprobar) {
    const r = evaluarAprobacionCreador(msg, { tieneRecomendacion: true })
    assert.equal(r.aprobada, false, `NO debía aprobar: "${msg}" (motivo=${r.motivo})`)
  }

  const debeAprobar = [
    'Aplicar tu recomendación completa y generar ahora',
    'Aplicar la recomendación y generar ahora',
    'Aprobar esta estrategia y generar ahora',
    'Aprobar la demo del ticket y generar',
    'Aprobar y generar con Bity normal',
    'Mantener mi tema con la fórmula recomendada',
    'Mantener mi tema original pero usar la fórmula y ritmo recomendados',
    'Producir mi idea original tal cual sin cambios',
    'sí, dale haz el video',
    'perfecto, adelante',
    'ok hazlo así'
  ]
  for (const msg of debeAprobar) {
    const r = evaluarAprobacionCreador(msg, { tieneRecomendacion: true })
    assert.equal(r.aprobada, true, `Debía aprobar: "${msg}" (motivo=${r.motivo})`)
  }

  assert.equal(evaluarAprobacionCreador('sin recomendación, genéralo directo', { tieneRecomendacion: false }).aprobada, true)
  assert.equal(evaluarAprobacionCreador('ok dale', { tieneRecomendacion: false }).aprobada, false)

  const promptSeguimiento = buildCreadorRecomendacionPrompt({
    instrucciones: 'Base',
    topic: 'Hazme un video con Bity normal',
    style: 'libre',
    format: 'vertical',
    durationSeconds: 30,
    estadoCreador: { nicho: { nombre: 'Tech' }, tiktok: { conectado: true, handle: '@academiabitalier' } },
    recomendacionPrevia: {
      veredicto: 'potenciar_angulo',
      titular: 'Bity centra un botón',
      temaRecomendado: 'Flexbox',
      conceptoOriginal: 'Hazme un video con Bity normal'
    },
    mensajeSeguimiento: 'no, pero tienes que revisar tiktok por que no pudiste?'
  })
  assert.match(promptSeguimiento, /SEGUIMIENTO DE ESTRATEGIA/)
  assert.match(promptSeguimiento, /Hazme un video con Bity normal/)
  assert.match(promptSeguimiento, /no, pero tienes que revisar tiktok por que no pudiste\?/)
  assert.match(promptSeguimiento, /PROHIBIDO.*generar MP4/i)
})

test('Estilo Libre + voz-trama MCP: voz asignada VoiceStudio es obligatoria y leerHistorialTrama soporta { proyectos }', async () => {
  const promptLibre = buildLibrePrompt({
    instrucciones: 'Base',
    topic: 'Video con Bity',
    format: 'vertical',
    durationSeconds: 30,
    selectedVoice: 'Bity',
    voiceProvider: 'voicestudio',
    voiceStudioVoiceId: 'b0dcf34f',
    cwd: '/tmp/proj-test',
    tieneCreadorMcp: true,
    tieneVozMcp: true,
    serverPort: 4949
  })
  assert.match(promptLibre, /MCP `voz-trama`/)
  assert.match(promptLibre, /generar_voz/)
  assert.match(promptLibre, /"voiceId":"b0dcf34f"/)
  assert.match(promptLibre, /OBLIGATORIA/)
  assert.match(promptLibre, /PROHIBIDO omitir esta voz asignada/)

  const mcps = mcpVoz({ serverUrl: 'http://127.0.0.1:4949' })
  assert.equal(mcps.length, 1)
  assert.equal(mcps[0].name, 'voz-trama')
  assert.equal(mcps[0].env.TRAMA_URL, 'http://127.0.0.1:4949')

  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-hist-'))
  try {
    await fs.writeFile(join(tmp, 'trama-proyectos.json'), JSON.stringify({
      guardado: new Date().toISOString(),
      proyectos: [{ id: 'p1', titulo: 'ItsFree.dev', estilo: 'libre', formato: 'vertical', duracionSegundos: 30, videoGenerado: true }]
    }))
    const hist = leerHistorialTrama(tmp)
    assert.equal(hist.length, 1)
    assert.equal(hist[0].titulo, 'ItsFree.dev')
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('extraerGancho y compararGanchosPropios: detectan arquetipo, aire muerto y diagnostican ganadores vs bajos', () => {
  assert.equal(clasificarArquetipoGancho('¡Cuidado! Si le diste tu API Key a una IA puedes perder tu cuenta'), 'alerta-riesgo')
  assert.equal(clasificarArquetipoGancho('Tu correo estudiantil vale más de $540 y te sale gratis'), 'ahorro-gratis')
  assert.equal(clasificarArquetipoGancho('¿Sigues usando piensa paso a paso en tus prompts?'), 'pregunta-directa')

  const gRapido = extraerGancho({
    transcripcion: {
      textoCompleto: '¡Cuidado! Si usas Claude desde Venezuela podrías perder tus proyectos. Te explico cómo respaldarlos.',
      segmentos: [
        { start: 0.12, end: 2.8, text: '¡Cuidado! Si usas Claude desde Venezuela podrías perder tus proyectos.' },
        { start: 2.9, end: 5.1, text: 'Te explico cómo respaldarlos.' }
      ]
    },
    ritmo: { cortesEnPrimeros3s: 2, cortesPorMinuto: 26 },
    audio: { densidadSonoraPct: 94 },
    duracionSeg: 38
  })
  assert.equal(gRapido.disponible, true)
  assert.equal(gRapido.arquetipoGancho, 'alerta-riesgo')
  assert.equal(gRapido.inicioVozSeg, 0.12)
  assert.match(gRapido.frase0a3s, /Cuidado/)

  const gLento = extraerGancho({
    transcripcion: {
      textoCompleto: '¿Sabías que puedes ordenar un arreglo? Hoy vamos a verlo paso a paso.',
      segmentos: [
        { start: 1.4, end: 4.5, text: '¿Sabías que puedes ordenar un arreglo?' },
        { start: 4.8, end: 8.0, text: 'Hoy vamos a verlo paso a paso.' }
      ]
    },
    ritmo: { cortesEnPrimeros3s: 0, cortesPorMinuto: 10 },
    audio: { densidadSonoraPct: 78 },
    duracionSeg: 42
  })
  assert.equal(gLento.arquetipoGancho, 'pregunta-directa')
  assert.equal(gLento.inicioVozSeg, 1.4)

  const comp = compararGanchosPropios(
    [
      { id: 'v1', titulo: 'Claude alerta', vistas: 1057, guardados: 20, duracionSeg: 38, url: 'https://tiktok.com/@a/video/1' },
      { id: 'v2', titulo: 'Google gratis', vistas: 502, guardados: 11, duracionSeg: 37, url: 'https://tiktok.com/@a/video/2' },
      { id: 'v3', titulo: 'Arreglo lento', vistas: 63, guardados: 0, duracionSeg: 42, url: 'https://tiktok.com/@a/video/3' },
      { id: 'v4', titulo: 'Otro lento', vistas: 87, guardados: 1, duracionSeg: 41, url: 'https://tiktok.com/@a/video/4' }
    ],
    {
      v1: { gancho: gRapido, ritmo: { cortesEnPrimeros3s: 2, cortesPorMinuto: 26 }, audio: { densidadSonoraPct: 94 }, duracionRealSeg: 38 },
      v2: { gancho: gRapido, ritmo: { cortesEnPrimeros3s: 2, cortesPorMinuto: 24 }, audio: { densidadSonoraPct: 92 }, duracionRealSeg: 37 },
      v3: { gancho: gLento, ritmo: { cortesEnPrimeros3s: 0, cortesPorMinuto: 10 }, audio: { densidadSonoraPct: 78 }, duracionRealSeg: 42 },
      v4: { gancho: gLento, ritmo: { cortesEnPrimeros3s: 0, cortesPorMinuto: 12 }, audio: { densidadSonoraPct: 80 }, duracionRealSeg: 41 }
    }
  )
  assert.equal(comp.disponible, true)
  assert.equal(comp.ganadores.length, 2)
  assert.equal(comp.bajos.length, 2)
  assert.ok(comp.causasProbables.some((c) => c.eje === 'gancho'))
  assert.ok(comp.causasProbables.some((c) => c.eje === 'ritmo'))
  assert.ok(comp.resumenDiagnostico.length > 20)
})

test('verificarAlineacionNicho: bloquea temas fuera de nicho (Excel) y aprueba temas tech o pedidos abiertos', () => {
  const nichoTech = {
    nombre: 'Educación Tech: Programación, Software, Nube, IA y Ciberseguridad',
    keywords: ['inteligencia artificial', 'desarrollo de software', 'ciberseguridad', 'cloud computing']
  }
  assert.equal(verificarAlineacionNicho('Importar el código postal 08001 de un CSV sin perder el cero inicial en Excel', nichoTech).alineado, false)
  assert.equal(verificarAlineacionNicho('Receta rápida de pasta carbonara en 5 minutos', nichoTech).alineado, false)
  assert.equal(verificarAlineacionNicho('Cómo Vibe Coding está cambiando equipos de software y código en producción', nichoTech).alineado, true)
  assert.equal(verificarAlineacionNicho('Ok porfavor hazme un nuevo video usando a bity eso no se te olvide', nichoTech).alineado, true)
})

test('gestionarWatchlist: elimina handles rotos automáticamente y conserva lista limpia', async () => {
  const { crearMotorCreador } = await import('../resources/motor/creador/tiktok.mjs')
  const { HERRAMIENTAS_CREADOR } = await import('../resources/motor/creador/creador-mcp.mjs')
  assert.ok(HERRAMIENTAS_CREADOR.some((h) => h.name === 'gestionar_watchlist'))
  assert.ok(HERRAMIENTAS_CREADOR.some((h) => h.name === 'auditar_ganchos_propios'))

  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-wl-'))
  try {
    guardarConfigCreador({ nicho: { nombre: 'Programación e IA', watchlist: ['@midudev', '@cuenta_rota_xyz'] } }, tmp)
    const motor = crearMotorCreador(tmp)
    const r = await motor.gestionarWatchlist({ eliminar: ['@cuenta_rota_xyz'], motivo: 'Cuenta inexistente' })
    assert.equal(r.ok, true)
    assert.deepEqual(r.eliminados, ['@cuenta_rota_xyz'])
    assert.deepEqual(r.watchlistActual, ['@midudev'])
    assert.deepEqual(leerConfigCreador(tmp).nicho.watchlist, ['@midudev'])
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})
