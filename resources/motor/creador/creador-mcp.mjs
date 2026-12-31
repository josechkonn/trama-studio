/**
 * MCP local `creador-trama` de TRAMA Studio: inteligencia de tendencias de nicho,
 * analítica de la cuenta propia de TikTok y disección de ritmo de videos virales.
 *
 * Funciona con los tres motores de IA de TRAMA (Antigravity / Gemini, Claude Code y Codex).
 * Las claves (Apify, Scrape Creators, TikHub, TikTok) se leen solo dentro de este proceso local
 * desde App Support y nunca se exponen en el texto de las respuestas.
 * JavaScript sin paquetes extra; habla MCP por stdio (JSON-RPC línea por línea).
 */
import { createInterface } from 'node:readline'
import { promises as fs, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fueraDelAsar } from '../plataforma.mjs'
import {
  leerConfigCreador,
  estadoPublicoCreador,
  leerCuentaPropia,
  leerAuditoriasPropias,
  leerUltimoPulso,
  leerBibliotecaFormulas,
  guardarBibliotecaFormulas
} from './config.mjs'
import {
  evaluarConceptoYRecomendar,
  analizarCuentaPropia,
  compararGanchosPropios,
  verificarAlineacionNicho
} from './algoritmo.mjs'
import {
  buscarEnTikTok,
  crearMotorCreador,
  leerHistorialTrama
} from './tiktok.mjs'
import { bloqueAprendizaje } from './aprendizaje.mjs'
import { descargarYDiseccionar } from './deconstructor.mjs'
import {
  consultarGrafoAntiRepeticion,
  leerGrafoMemoria,
  registrarVideoEnGrafo,
  resumenGrafoPublico,
  sincronizarGrafoMemoria
} from './grafo-memoria.mjs'
import {
  conCuentaCreador,
  cuentaAsignadaAProyecto,
  cuentaCreadorActual,
  cuentaUsaYouTube,
  existeCuenta,
  filtroProyectosDeCuenta
} from './cuentas.mjs'
import { listarDecisiones } from '../laboratorio/decisiones.mjs'
import { analizarCuentaYouTube, crearMotorYouTube, cruzarTikTokYYouTube, leerCuentaYouTube } from './youtube.mjs'

const APP_SUPPORT = process.env.TRAMA_APP_SUPPORT || undefined
const PROYECTO = process.env.TRAMA_PROYECTO ? resolve(process.env.TRAMA_PROYECTO) : null
const WORKSPACE = process.env.TRAMA_WORKSPACE ? resolve(process.env.TRAMA_WORKSPACE) : ''

const motor = crearMotorCreador(APP_SUPPORT, { workspaceRoot: () => WORKSPACE })
const motorYouTube = crearMotorYouTube(APP_SUPPORT)
const PROYECTO_ID = PROYECTO ? PROYECTO.split(/[\\/]/).pop() : ''
const historialDeCuenta = () => leerHistorialTrama(WORKSPACE, filtroProyectosDeCuenta(APP_SUPPORT))
/** The video's current account: a reused AI session must not keep an account the user already changed. */
const cuentaDelVideo = () => {
  const asignada = PROYECTO_ID && cuentaAsignadaAProyecto(APP_SUPPORT, PROYECTO_ID)
  return existeCuenta(APP_SUPPORT, asignada) ? asignada : cuentaCreadorActual(APP_SUPPORT)
}
const texto = (t) => [{ type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t, null, 2) }]

/** Cuenta cuántas veces aparece cada @creador en las URLs de referencia ya usadas en el grafo. */
function resumirCreadoresReferencia(urls = []) {
  const conteo = {}
  for (const u of (Array.isArray(urls) ? urls : [])) {
    const m = /tiktok\.com\/(@[^/?#]+)/i.exec(String(u || ''))
    if (!m) continue
    const h = m[1].toLowerCase()
    conteo[h] = (conteo[h] || 0) + 1
  }
  return Object.entries(conteo)
    .sort((a, b) => b[1] - a[1])
    .map(([creador, usos]) => ({ creador, usos }))
}

/** Tools that need neither the niche nor the connected account: the only ones offered outside Creator Mode. */
const SOLO_TIKTOK = ['buscar_en_tiktok', 'descargar_y_diseccionar_video']

export const HERRAMIENTAS_CREADOR = [
  {
    name: 'buscar_en_tiktok',
    description: 'Busca en TikTok en vivo. Con `cuentas` lista los videos recientes de cualquier canal público (gratis, sin clave): enlace, texto, vistas, likes, duración y música usada. Con `palabras` busca por tema (necesita clave de Scrape Creators o Apify; si no hay, explica la alternativa). Úsala siempre que el usuario nombre un canal, un video o una tendencia de TikTok, en vez de abrir tiktok.com con WebFetch.',
    inputSchema: {
      type: 'object',
      properties: {
        cuentas: { type: 'array', items: { type: 'string' }, description: 'Canales (@usuario o enlace del perfil), hasta 5.' },
        palabras: { type: 'string', description: 'Tema o frase que buscar.' },
        maximo: { type: 'number', description: 'Videos por canal o búsqueda (12 por defecto, máximo 30).' }
      }
    }
  },
  {
    name: 'perfil_creador',
    description: 'Lee la configuración actual del Modo Creador: perfil del nicho (keywords, hashtags, watchlist, umbral de outlier), estado de la cuenta propia de TikTok, resumen de rendimiento propio, alertas de fatiga de fórmula, último pulso de tendencias y biblioteca de fórmulas guardadas.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'ejecutar_pulso_tendencias',
    description: 'Ejecuta un pulso de tendencias en tiempo real combinando las fuentes configuradas (Apify, Scrape Creators, TikHub y señales web de Reddit/Noticias), calcula Outlier Score, Velocidad con doble snapshot, Calidad de Engagement e Intención en comentarios, y agrupa en Tendencias Confirmadas y Cisnes Negros.',
    inputSchema: {
      type: 'object',
      properties: {
        keywordsExtra: {
          type: 'array',
          items: { type: 'string' },
          description: 'Palabras clave adicionales relacionadas con el tema que pidió el usuario (opcional).'
        }
      }
    }
  },
  {
    name: 'analizar_cuenta_tiktok',
    description: 'Devuelve el análisis completo de la cuenta de TikTok propia conectada: mediana de vistas, tasa de guardados y compartidos, videos outliers propios, alertas de fatiga y el comparativo de ganchos/ritmo propios si ya fueron auditados.',
    inputSchema: {
      type: 'object',
      properties: {
        sincronizar: {
          type: 'boolean',
          description: 'Si es true, intenta refrescar primero los videos desde TikTok/yt-dlp antes de devolver el análisis.'
        },
        auditarGanchos: {
          type: 'boolean',
          description: 'Si es true, ejecuta también la auditoría de gancho hablado (0–3 s) y ritmo sobre los Top 3 ganadores y 3 bajos (usa caché local por video).'
        }
      }
    }
  },
  {
    name: 'auditar_ganchos_propios',
    description: 'Transcribe y audita los Top 3 mejores videos propios de TikTok frente a los 3 más flojos (con caché por videoId; reutiliza MP4 locales de TRAMA en 0 s si existen). Extrae el gancho hablado exacto (0–3 s), demora de arranque, arquetipo, cortes/min y densidad sonora, y devuelve un diagnóstico comparativo para determinar si el cuello de botella está en el gancho, el ritmo, el audio o el tema.',
    inputSchema: {
      type: 'object',
      properties: {
        topN: { type: 'number', description: 'Cantidad de mejores videos propios a auditar (por defecto 3).' },
        bajosN: { type: 'number', description: 'Cantidad de videos propios más flojos a auditar (por defecto 3).' },
        forzar: { type: 'boolean', description: 'Si es true, re-audita ignorando la caché.' }
      }
    }
  },
  {
    name: 'evaluar_concepto',
    description: 'Cruza la idea o concepto propuesto por el usuario con las tendencias del nicho y el rendimiento real de su propia cuenta de TikTok. Devuelve un dictamen claro: si conviene cambiar de tema, evitar una fórmula fatigada o ajustar duración/ángulo, con videos de referencia.',
    inputSchema: {
      type: 'object',
      required: ['concepto'],
      properties: {
        concepto: { type: 'string', description: 'Tema, idea o premisa propuesta por el usuario.' },
        estilo: { type: 'string', description: 'Estilo audiovisual elegido (opcional).' },
        formato: { type: 'string', enum: ['vertical', 'horizontal'], description: 'Formato del video.' },
        duracionSeg: { type: 'number', description: 'Duración objetivo en segundos.' }
      }
    }
  },
  {
    name: 'descargar_y_diseccionar_video',
    description: 'Descarga un video viral de referencia (TikTok/Short/Reel) sin marca de agua dentro de fuentes/referencias/ del proyecto y ejecuta la radiografía técnica con ffmpeg: cortes exactos por segundo, cortes/minuto, duración media de plano, cortes en los primeros 3 s, pausas de audio, transcripción exacta con tiempos de lo que dice el video y hoja de contactos visual (hasta 16 capturas) para inspeccionarlo y clonar su ritmo y estructura.',
    inputSchema: {
      type: 'object',
      required: ['url'],
      properties: {
        url: { type: 'string', description: 'URL pública del video de referencia.' },
        forzar: { type: 'boolean', description: 'Si es true, descarga y disecciona aunque deconstruirRitmo esté desactivado en ajustes.' }
      }
    }
  },
  {
    name: 'guardar_estrategia_creador',
    description: 'Guarda la estrategia/recomendación aprobada en fuentes/estrategia-creador.json del proyecto, la registra en el Grafo de Memoria anti-repetición y opcionalmente guarda el blueprint en la biblioteca viva de fórmulas.',
    inputSchema: {
      type: 'object',
      required: ['estrategia'],
      properties: {
        estrategia: { type: 'object', description: 'Objeto con veredicto, temaRecomendado, formulaRecomendada, formulasAEvitar, ritmoObjetivo, hookPropuesto y referencias.' },
        guardarEnBiblioteca: { type: 'boolean', description: 'Si es true, añade la fórmula a la biblioteca viva del Modo Creador.' }
      }
    }
  },
  {
    name: 'consultar_grafo_memoria',
    description: 'Consulta el Grafo de Memoria Anti-Repetición del creador (videos propios de TikTok + proyectos de TRAMA + temas + entidades + fórmulas + ganchos + referencias virales usadas). Detecta si un concepto o referencia repite algo reciente y muestra territorios vírgenes del nicho con 0 videos.',
    inputSchema: {
      type: 'object',
      properties: {
        concepto: { type: 'string', description: 'Idea, título o ángulo que quieres comprobar contra el grafo de memoria.' },
        formula: { type: 'string', description: 'Fórmula narrativa planeada (opcional).' },
        gancho: { type: 'string', description: 'Gancho de apertura planeado (opcional).' },
        referenciaUrl: { type: 'string', description: 'URL de un video viral de referencia para comprobar si ya fue usado antes.' },
        sincronizar: { type: 'boolean', description: 'Si es true, reindexa TikTok y proyectos de TRAMA antes de consultar.' }
      }
    }
  },
  {
    name: 'gestionar_watchlist',
    description: 'Añade automáticamente nuevos creadores virales de TikTok descubiertos en búsquedas globales (validándolos en vivo con yt-dlp + alineación con el nicho y devolviendo sus top videos) y elimina cuentas inactivas, rotas o que ya no aportan.',
    inputSchema: {
      type: 'object',
      properties: {
        agregar: {
          type: 'array',
          items: { type: 'string' },
          description: 'Handles de TikTok (@creador) descubiertos en todo TikTok para validar y sumar a la watchlist.'
        },
        eliminar: {
          type: 'array',
          items: { type: 'string' },
          description: 'Handles de TikTok (@creador) rotos, inactivos o fuera de nicho para eliminar.'
        },
        motivo: {
          type: 'string',
          description: 'Motivo breve del ajuste automático.'
        }
      }
    }
  },
  {
    name: 'analizar_canal_youtube',
    description: 'Devuelve las métricas oficiales de YouTube (Data API v3 + YouTube Analytics API): Shorts vs. Videos Largos 16:9, vistas, % promedio visto, duración media vista, curvas de retención segundo a segundo, suscriptores ganados por video, fuentes de tráfico, búsquedas en YouTube, comentarios recientes, videos programados y comparativa cruzada contra TikTok.',
    inputSchema: {
      type: 'object',
      properties: {
        sincronizar: {
          type: 'boolean',
          description: 'Si es true, refresca primero el canal y YouTube Analytics antes de devolver el análisis.'
        }
      }
    }
  },
  {
    name: 'registrar_en_grafo_memoria',
    description: 'Registra manualmente un video producido o estrategia aprobada como nodo en el Grafo de Memoria Anti-Repetición junto con sus temas, entidades, fórmula, gancho y referencias usadas.',
    inputSchema: {
      type: 'object',
      required: ['titulo'],
      properties: {
        titulo: { type: 'string', description: 'Título final del video.' },
        tema: { type: 'string', description: 'Tema o ángulo central.' },
        entidades: { type: 'array', items: { type: 'string' }, description: 'Marcas, herramientas o recursos citados (opcional).' },
        formula: { type: 'string', description: 'Fórmula narrativa usada.' },
        gancho: { type: 'string', description: 'Arquetipo o frase de gancho inicial.' },
        referenciaUrl: { type: 'string', description: 'URL del video viral de referencia usado (si hubo).' },
        estiloVisual: { type: 'string', description: 'Estilo visual usado (ej. libre, motion-flujo, cartoon-3d).' }
      }
    }
  }
]

const LLAMADAS = {
  async buscar_en_tiktok({ cuentas = [], palabras = '', maximo = 12 } = {}) {
    return texto(await buscarEnTikTok({ cuentas, palabras, maximo }, { claves: leerConfigCreador(APP_SUPPORT).claves || {} }))
  },

  async perfil_creador() {
    const estado = estadoPublicoCreador(APP_SUPPORT)
    const bib = leerBibliotecaFormulas(APP_SUPPORT)
    const historialTrama = historialDeCuenta().slice(0, 8)
    const { grafo } = sincronizarGrafoMemoria({ appSupportDir: APP_SUPPORT, workspaceRoot: WORKSPACE })
    const grafoResumen = resumenGrafoPublico(APP_SUPPORT, { nicho: estado.nicho })
    const ytEstado = cuentaUsaYouTube(APP_SUPPORT) ? motorYouTube.estadoPublico() : {}
    return texto({
      ...estado,
      cuentas: undefined, // the other accounts are none of this video's business
      aprendizaje: bloqueAprendizaje(APP_SUPPORT),
      youtubeResumen: ytEstado.conectado ? {
        canal: ytEstado.canal,
        ultimaSincronizacion: ytEstado.ultimaSincronizacion,
        totalVideos: ytEstado.totalVideos,
        resumen28d: ytEstado.resumen28d,
        shorts: ytEstado.analisis?.shorts || null,
        largos: ytEstado.analisis?.largos || null,
        programados: ytEstado.analisis?.programados || [],
        proximoHorarioSugerido: ytEstado.proximoHorarioSugerido
      } : null,
      ultimosProyectosTrama: historialTrama,
      formulasRecientesBiblioteca: (bib?.formulas || []).slice(0, 5),
      grafoMemoria: {
        estadisticas: grafoResumen.estadisticas,
        temasEnEnfriamiento: grafoResumen.temasEnEnfriamiento,
        territoriosVirgenes: grafoResumen.territoriosVirgenes,
        referenciasUsadas: grafoResumen.referenciasUsadas,
        creadoresReferenciaRecientes: resumirCreadoresReferencia(grafoResumen.referenciasUsadas),
        ultimosVideos: grafoResumen.ultimosVideos.slice(0, 8),
        totalNodos: grafo.nodos.length
      }
    })
  },

  async ejecutar_pulso_tendencias({ keywordsExtra = [] } = {}) {
    const pulso = await motor.ejecutarPulsoTendencias({ keywordsExtra })
    return texto(pulso)
  },

  async analizar_cuenta_tiktok({ sincronizar = false, auditarGanchos = false } = {}) {
    let syncResultado = null
    if (sincronizar) {
      try { syncResultado = await motor.sincronizarCuentaPropia() }
      catch (e) { syncResultado = { sincronizado: false, aviso: e.message } }
    }
    const cfg = leerConfigCreador(APP_SUPPORT)
    const cuenta = leerCuentaPropia(APP_SUPPORT)
    const historial = historialDeCuenta()
    const analisis = cuenta?.videos?.length
      ? analizarCuentaPropia(cuenta.videos, historial)
      : analizarCuentaPropia([], historial)
    let comparativoGanchos = null
    if (auditarGanchos) {
      try { comparativoGanchos = await motor.auditarVideosPropios({ topN: 3, bajosN: 3 }) }
      catch (e) { comparativoGanchos = { disponible: false, error: e.message } }
    } else if (cuenta?.videos?.length) {
      const cacheAud = leerAuditoriasPropias(APP_SUPPORT)
      if (Object.keys(cacheAud?.porVideo || {}).length >= 2) {
        comparativoGanchos = compararGanchosPropios(cuenta.videos, cacheAud.porVideo)
      }
    }
    return texto({
      cuentaConectada: cfg.tiktok.conectado,
      handle: cfg.tiktok.handle,
      seguidores: cfg.tiktok.seguidores,
      ultimaSincronizacion: cfg.tiktok.ultimaSincronizacion,
      syncResultado,
      analisis,
      comparativoGanchos,
      ultimosVideosPropios: (cuenta?.videos || []).slice(0, 10),
      ultimosProyectosTrama: historial.slice(0, 8)
    })
  },

  async auditar_ganchos_propios({ topN = 3, bajosN = 3, forzar = false } = {}) {
    const res = await motor.auditarVideosPropios({
      topN: Math.min(5, Math.max(1, Number(topN) || 3)),
      bajosN: Math.min(5, Math.max(1, Number(bajosN) || 3)),
      forzar: Boolean(forzar)
    })
    return texto(res)
  },

  async evaluar_concepto({ concepto, estilo = '', formato = 'vertical', duracionSeg = 60 } = {}) {
    const cfg = leerConfigCreador(APP_SUPPORT)
    const pulso = leerUltimoPulso(APP_SUPPORT)
    const cuenta = leerCuentaPropia(APP_SUPPORT)
    const historial = historialDeCuenta()
    const analisisPropio = cuenta?.videos?.length
      ? analizarCuentaPropia(cuenta.videos, historial)
      : cuenta?.analisis || null
    const { grafo } = sincronizarGrafoMemoria({ appSupportDir: APP_SUPPORT, workspaceRoot: WORKSPACE })
    const projActualId = PROYECTO ? PROYECTO.split(/[\\/]/).pop() : ''
    const memoriaGrafo = consultarGrafoAntiRepeticion(grafo, {
      concepto,
      nicho: cfg.nicho,
      excluirProyectoId: projActualId
    })
    const dictamen = evaluarConceptoYRecomendar({
      concepto,
      estilo,
      formato,
      duracion: Number(duracionSeg) || 60,
      tendencias: pulso?.tendencias || null,
      analisisPropio,
      historialTrama: historial,
      nicho: cfg.nicho,
      memoriaGrafo
    })
    return texto({
      dictamen,
      pulsoFecha: pulso?.fecha || null,
      senalesExternas: (pulso?.senalesExternas || []).slice(0, 5)
    })
  },

  async descargar_y_diseccionar_video({ url, forzar = false } = {}) {
    if (!PROYECTO) throw new Error('Este MCP no tiene carpeta de proyecto configurada.')
    const cfg = leerConfigCreador(APP_SUPPORT)
    if (!cfg.deconstruirRitmo && !forzar) {
      return texto({ desactivado: true, mensaje: 'La disección de video está desactivada en Ajustes → Modo Creador.' })
    }
    const grafo = leerGrafoMemoria(APP_SUPPORT)
    const projActualId = PROYECTO ? PROYECTO.split(/[\\/]/).pop() : ''
    const checkRef = consultarGrafoAntiRepeticion(grafo, { referenciaUrls: [url], excluirProyectoId: projActualId })
    const carpeta = join(PROYECTO, 'fuentes', 'referencias')
    const res = await descargarYDiseccionar(url, carpeta, { maxFrames: 16, transcribir: true })
    return texto({
      ...res,
      alertaGrafoReferencia: checkRef.referenciasYaUsadas.length
        ? '⚠️ Esta URL de referencia ya se utilizó en un video anterior de tu Grafo de Memoria. Conviene elegir otro outlier fresco.'
        : null
    })
  },

  async guardar_estrategia_creador({ estrategia, guardarEnBiblioteca = false } = {}) {
    if (!estrategia || typeof estrategia !== 'object') throw new Error('Falta el objeto estrategia.')
    let rutaProyecto = null
    if (PROYECTO) {
      const dirFuentes = join(PROYECTO, 'fuentes')
      await fs.mkdir(dirFuentes, { recursive: true })
      rutaProyecto = join(dirFuentes, 'estrategia-creador.json')
      await fs.writeFile(rutaProyecto, JSON.stringify({ ...estrategia, guardadaEn: new Date().toISOString() }, null, 2))
    }
    if (guardarEnBiblioteca) {
      const bib = leerBibliotecaFormulas(APP_SUPPORT)
      const entrada = {
        id: `form_${Date.now()}`,
        guardadaEn: new Date().toISOString(),
        estado: estrategia.cicloVida || 'acelerando',
        ...estrategia
      }
      guardarBibliotecaFormulas({ formulas: [entrada, ...(bib?.formulas || [])].slice(0, 60) }, APP_SUPPORT)
    }
    // Registrar automáticamente en el Grafo de Memoria Anti-Repetición
    let nodoGrafo = null
    try {
      const projId = PROYECTO ? PROYECTO.split(/[\\/]/).pop() : undefined
      nodoGrafo = registrarVideoEnGrafo({
        proyectoId: projId,
        origen: 'estrategia',
        titulo: estrategia.temaRecomendado || estrategia.titular || estrategia.conceptoOriginal || 'Estrategia Creador',
        tema: estrategia.temaRecomendado || '',
        hook: estrategia.hookPropuesto || '',
        formula: estrategia.formulaRecomendada || undefined,
        referencias: estrategia.referencias || []
      }, APP_SUPPORT)
    } catch {}
    const cfg = leerConfigCreador(APP_SUPPORT)
    const alineacionNicho = verificarAlineacionNicho(estrategia.temaRecomendado || estrategia.titular || '', cfg.nicho)
    return texto({
      ok: true,
      rutaProyecto,
      guardadaEnBiblioteca: Boolean(guardarEnBiblioteca),
      nodoGrafo,
      alineacionNicho,
      ...(alineacionNicho.alineado ? {} : {
        alertaFueraDeNicho: `⚠️ Atención: «${estrategia.temaRecomendado || estrategia.titular}» parece salirse del nicho configurado (${alineacionNicho.pilaresNicho}). Reconsidera y elige un tema estrictamente dentro del nicho.`
      })
    })
  },

  async consultar_grafo_memoria({ concepto = '', formula = '', gancho = '', referenciaUrl = '', sincronizar = false } = {}) {
    const cfg = leerConfigCreador(APP_SUPPORT)
    const grafo = sincronizar
      ? sincronizarGrafoMemoria({ appSupportDir: APP_SUPPORT, workspaceRoot: WORKSPACE }).grafo
      : leerGrafoMemoria(APP_SUPPORT)
    const projActualId = PROYECTO ? PROYECTO.split(/[\\/]/).pop() : ''
    const diagnostico = consultarGrafoAntiRepeticion(grafo, {
      concepto,
      formula,
      gancho,
      referenciaUrls: referenciaUrl ? [referenciaUrl] : [],
      nicho: cfg.nicho,
      excluirProyectoId: projActualId
    })
    let decisionesLaboratorioVigentes = []
    try {
      if (WORKSPACE) {
        decisionesLaboratorioVigentes = listarDecisiones(WORKSPACE)
          .filter((d) => d.estado === 'vigente')
          .map(({ titulo, ambito, regla, estilos, fecha }) => ({ titulo, ambito, regla, estilos, fecha }))
      }
    } catch {}
    return texto({
      ...diagnostico,
      alineacionNicho: verificarAlineacionNicho(concepto, cfg.nicho),
      creadoresReferenciaRecientes: resumirCreadoresReferencia(diagnostico.referenciasTotalesEnGrafo),
      decisionesLaboratorioVigentes
    })
  },

  async gestionar_watchlist({ agregar = [], eliminar = [], motivo = '' } = {}) {
    const res = await motor.gestionarWatchlist({ agregar, eliminar, motivo })
    return texto(res)
  },

  async analizar_canal_youtube({ sincronizar = false } = {}) {
    if (!cuentaUsaYouTube(APP_SUPPORT)) return texto({ conectado: false, mensaje: 'El canal de YouTube conectado pertenece a otra cuenta de TikTok: no lo uses para esta.' })
    let cuenta = leerCuentaYouTube(APP_SUPPORT)
    if (sincronizar || !cuenta?.videos?.length) {
      try { cuenta = await motorYouTube.sincronizarTodo() } catch (e) {
        if (!cuenta) return texto({ conectado: false, error: e.message })
      }
    }
    if (!cuenta) return texto({ conectado: false, mensaje: 'YouTube aún no está conectado.' })
    const ttCuenta = leerCuentaPropia(APP_SUPPORT)
    return texto({
      conectado: true,
      canal: cuenta.canal,
      actualizadoEn: cuenta.actualizadoEn,
      resumen28d: cuenta.resumen28d,
      analisis: cuenta.analisis || analizarCuentaYouTube(cuenta.videos),
      fuentesTrafico28d: cuenta.fuentesTrafico28d || [],
      terminosBusqueda28d: cuenta.terminosBusqueda28d || [],
      cruceConTikTok: cruzarTikTokYYouTube(ttCuenta?.videos || [], cuenta.videos || []),
      ultimosVideos: (cuenta.videos || []).slice(0, 12).map((v) => ({
        id: v.id,
        titulo: v.titulo,
        esShort: v.esShort,
        privacidad: v.privacidad,
        publishAt: v.publishAt,
        duracionSeg: v.duracionSeg,
        vistas: v.vistas,
        likes: v.likes,
        comentarios: v.comentarios,
        analytics: v.analytics,
        comentariosTop: v.comentariosTop,
        url: v.url
      }))
    })
  },

  async registrar_en_grafo_memoria({ titulo, tema = '', entidades = [], formula = '', gancho = '', referenciaUrl = '', estiloVisual = '' } = {}) {
    const projId = PROYECTO ? PROYECTO.split(/[\\/]/).pop() : undefined
    const res = registrarVideoEnGrafo({
      proyectoId: projId,
      origen: 'trama',
      titulo,
      tema,
      entidades,
      formula,
      gancho,
      referenciaUrl,
      estiloVisual
    }, APP_SUPPORT)
    return texto({ ok: true, ...res })
  }
}

/** Construye la entrada mcpExtra para Claude Code, Codex y Antigravity ACP. */
export function mcpCreador({ proyecto, appSupport, workspace = '', soloTikTok = false }) {
  const script = fueraDelAsar(fileURLToPath(new URL('./creador-mcp.mjs', import.meta.url)))
  if (!existsSync(script)) return []
  const env = {
    ELECTRON_RUN_AS_NODE: '1',
    TRAMA_PROYECTO: String(proyecto || ''),
    TRAMA_WORKSPACE: String(workspace || ''),
    TRAMA_CREADOR_CUENTA: cuentaCreadorActual(appSupport)
  }
  if (soloTikTok) env.TRAMA_SOLO_TIKTOK = '1'
  if (appSupport) env.TRAMA_APP_SUPPORT = String(appSupport)
  if (process.env.TRAMA_CREADOR_DIR) env.TRAMA_CREADOR_DIR = process.env.TRAMA_CREADOR_DIR
  return [{ name: 'creador-trama', command: process.execPath, args: [script], env }]
}

/**
 * Lets every project chat search TikTok, also with Creator Mode off. Internal jobs (cuts, niche, styles) and turns
 * that already carry the full server are returned untouched.
 */
export function conTikTok(body, { proyecto, appSupport, workspace = '' }) {
  if (!/^proj_/.test(String(body.projectId || '')) || (body.mcpExtra || []).some((m) => m.name === 'creador-trama')) return body
  const mcp = mcpCreador({ proyecto, appSupport, workspace, soloTikTok: true })
  if (!mcp.length) return body
  return {
    ...body,
    text: `${body.text || ''}\n\nTIKTOK: si el usuario menciona un canal, video o tendencia de TikTok, usa el MCP \`creador-trama\`: \`buscar_en_tiktok\` para ver canales y videos, y \`descargar_y_diseccionar_video\` para analizar uno. No digas que no puedes entrar en TikTok sin haberlo intentado.\n`,
    mcpExtra: [...(body.mcpExtra || []), ...mcp]
  }
}

// ───────────────────────── Bucle JSON-RPC por stdio (cuando se ejecuta como proceso MCP) ─────────────────────────
const esMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))

if (esMain) {
  const ofrecida = (nombre) => process.env.TRAMA_SOLO_TIKTOK !== '1' || SOLO_TIKTOK.includes(nombre)
  const enviar = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`)
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })

  rl.on('line', async (linea) => {
    const t = linea.trim()
    if (!t) return
    let req
    try { req = JSON.parse(t) } catch { return }
    const { id, method, params } = req
    if (method === 'notifications/initialized') return
    try {
      if (method === 'initialize') {
        enviar({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2025-06-18',
            capabilities: { tools: {} },
            serverInfo: { name: 'creador-trama', version: '1.0.0' }
          }
        })
        return
      }
      if (method === 'tools/list') {
        enviar({ jsonrpc: '2.0', id, result: { tools: HERRAMIENTAS_CREADOR.filter((h) => ofrecida(h.name)) } })
        return
      }
      if (method === 'tools/call') {
        const nombre = params?.name
        const fn = ofrecida(nombre) && LLAMADAS[nombre]
        if (!fn) {
          enviar({ jsonrpc: '2.0', id, result: { isError: true, content: texto(`Herramienta desconocida: ${nombre}`) } })
          return
        }
        try {
          const content = await conCuentaCreador(cuentaDelVideo(), () => fn(params?.arguments || {}))
          enviar({ jsonrpc: '2.0', id, result: { content } })
        } catch (err) {
          enviar({ jsonrpc: '2.0', id, result: { isError: true, content: texto(`Error en ${nombre}: ${err.message}`) } })
        }
        return
      }
      if (id !== undefined) {
        enviar({ jsonrpc: '2.0', id, error: { code: -32601, message: `Método no soportado: ${method}` } })
      }
    } catch (err) {
      if (id !== undefined) {
        enviar({ jsonrpc: '2.0', id, error: { code: -32603, message: err.message } })
      }
    }
  })
}
