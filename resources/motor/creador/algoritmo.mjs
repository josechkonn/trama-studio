// Motor algorítmico de detección de tendencias de nicho, análisis de cuenta propia
// y recomendaciones estratégicas pre-video.
//
// Implementa las 5 señales convergentes:
//   1. Outlier Score (anomalía sobre mediana histórica del propio autor)
//   2. Velocidad + aceleración real entre snapshots con decaimiento por frescura
//   3. Calidad de Engagement (Shares y Saves pesan mucho más que Likes)
//   4. Minería de Intención en Comentarios (preguntas, deseo de herramientas, parte 2, objeciones)
//   5. Clustering Semántico (Tendencia Confirmada vs Formato Oculto / Cisne Negro)
//   + Detector de Fatiga de Fórmula sobre la cuenta propia de TikTok y el historial de TRAMA.

const STOPWORDS_ES_EN = new Set([
  'para', 'como', 'esto', 'esta', 'este', 'pero', 'porque', 'cuando', 'donde', 'desde', 'hasta',
  'sobre', 'entre', 'todo', 'todos', 'todas', 'toda', 'unos', 'unas', 'aqui', 'aquí', 'solo',
  'hacer', 'hace', 'tienes', 'tengo', 'puede', 'puedes', 'video', 'tiktok', 'viral', 'fyp', 'parati',
  'with', 'that', 'this', 'from', 'your', 'have', 'what', 'when', 'about', 'just', 'they', 'will',
  'more', 'into', 'than', 'very', 'some', 'only', 'also', 'then', 'como', 'mejor', 'mas', 'más'
])

export function mediana(valores = []) {
  const nums = valores.map(Number).filter((n) => Number.isFinite(n) && n >= 0).sort((a, b) => a - b)
  if (!nums.length) return 0
  const mid = Math.floor(nums.length / 2)
  return nums.length % 2 === 1 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2
}

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100

/** 1. Factor de Anomalía (Outlier Score): vistas actuales frente a mediana histórica del autor. */
export function calcularOutlierScore(video, medianaAutor = 0) {
  const vistas = Math.max(0, Number(video?.vistas ?? video?.views ?? 0))
  const seguidores = Math.max(0, Number(video?.seguidores ?? video?.followers ?? 0))
  if (medianaAutor > 0) {
    return {
      score: r2(vistas / Math.max(medianaAutor, 100)),
      base: Math.round(medianaAutor),
      metodo: 'mediana_autor'
    }
  }
  if (seguidores > 0) {
    return {
      score: r2(vistas / Math.max(seguidores, 200)),
      base: seguidores,
      metodo: 'ratio_seguidores'
    }
  }
  return { score: vistas >= 50000 ? 2.5 : vistas >= 10000 ? 1.5 : 1.0, base: 0, metodo: 'absoluto' }
}

/** 2. Velocidad y aceleración entre snapshots + factor de decaimiento por frescura. */
export function calcularVelocidad(video, snapshotPrevio = null, ahoraMs = Date.now()) {
  const vistas = Math.max(0, Number(video?.vistas ?? video?.views ?? 0))
  const publicadoMs = video?.publicadoEn ? new Date(video.publicadoEn).getTime() : NaN
  const edadHoras = Number.isFinite(publicadoMs) ? Math.max(1, (ahoraMs - publicadoMs) / 3600000) : 72
  const vistasPorHora = vistas / edadHoras

  let aceleracionPorHora = null
  if (snapshotPrevio && Number.isFinite(snapshotPrevio.vistas) && snapshotPrevio.capturadoEn) {
    const dtHoras = (ahoraMs - new Date(snapshotPrevio.capturadoEn).getTime()) / 3600000
    if (dtHoras >= 0.25) {
      aceleracionPorHora = Math.max(0, (vistas - snapshotPrevio.vistas) / dtHoras)
    }
  }

  // Decaimiento por frescura: lo que despega en <48h vale mucho más que algo viejo ya estancado.
  const frescura = edadHoras <= 24 ? 1.5
    : edadHoras <= 48 ? 1.25
    : edadHoras <= 72 ? 1.0
    : edadHoras <= 168 ? 0.7
    : edadHoras <= 336 ? 0.4
    : 0.2

  const velocidadEfectiva = aceleracionPorHora !== null
    ? Math.max(aceleracionPorHora * 1.35, vistasPorHora)
    : vistasPorHora

  return {
    edadHoras: r2(edadHoras),
    vistasPorHora: r2(vistasPorHora),
    aceleracionPorHora: aceleracionPorHora !== null ? r2(aceleracionPorHora) : null,
    frescura,
    indiceVelocidad: r2(Math.log10(velocidadEfectiva + 10) * frescura * 20)
  }
}

/** 3. Calidad de Engagement real en TikTok: Shares (x5) y Saves (x4) pesan mucho más que Likes (x0.5). */
export function calcularCalidadEngagement(video) {
  const vistas = Math.max(1, Number(video?.vistas ?? video?.views ?? 0))
  const likes = Math.max(0, Number(video?.likes ?? 0))
  const comentarios = Math.max(0, Number(video?.comentarios ?? video?.comments ?? 0))
  const guardados = Math.max(0, Number(video?.guardados ?? video?.saves ?? video?.bookmarks ?? 0))
  const compartidos = Math.max(0, Number(video?.compartidos ?? video?.shares ?? 0))

  const ponderado = (compartidos * 5) + (guardados * 4) + (comentarios * 2) + (likes * 0.5)
  const tasaPonderadaPct = (ponderado / vistas) * 100
  const tasaGuardadosPct = (guardados / vistas) * 100
  const tasaCompartidosPct = (compartidos / vistas) * 100

  return {
    indiceCalidad: r2(tasaPonderadaPct),
    tasaGuardadosPct: r2(tasaGuardadosPct),
    tasaCompartidosPct: r2(tasaCompartidosPct),
    tasaComentariosPct: r2((comentarios / vistas) * 100),
    tasaLikesPct: r2((likes / vistas) * 100)
  }
}

/** 4. Minería de intención en comentarios (demanda real y ángulos sin explotar). */
export function analizarIntencionComentarios(comentarios = []) {
  const lista = Array.isArray(comentarios) ? comentarios : []
  const senales = {
    preguntasComo: [],
    pideRecursoOLink: [],
    pideParte2: [],
    objecionesODolores: []
  }

  for (const c of lista) {
    const texto = String(typeof c === 'string' ? c : (c?.texto || c?.text || '')).trim()
    if (!texto) continue
    if (/\b(c[oó]mo\s+(?:lo|se|hago|puedo|hiciste)|how\s+(?:do|did|to)|paso\s+a\s+paso|tutorial|expl[ií]ca)/i.test(texto) || /\?$/.test(texto)) {
      senales.preguntasComo.push(texto.slice(0, 140))
    }
    if (/\b(link|enlace|app|herramienta|tool|prompt|nombre\s+de|cu[aá]l\s+es|d[oó]nde\s+(?:la|lo)|precio|gratis|info)\b/i.test(texto)) {
      senales.pideRecursoOLink.push(texto.slice(0, 140))
    }
    if (/\b(parte\s*2|part\s*2|segunda\s+parte|m[aá]s\s+de\s+esto|sigue|continuaci[oó]n)\b/i.test(texto)) {
      senales.pideParte2.push(texto.slice(0, 140))
    }
    if (/\b(no\s+(?:me\s+)?funciona|error|mentira|dif[ií]cil|caro|no\s+entend[ií]|problema|falla|pero\s+en)\b/i.test(texto)) {
      senales.objecionesODolores.push(texto.slice(0, 140))
    }
  }

  const totalConIntencion = new Set([
    ...senales.preguntasComo,
    ...senales.pideRecursoOLink,
    ...senales.pideParte2,
    ...senales.objecionesODolores
  ]).size

  return {
    totalRevisados: lista.length,
    totalConIntencion,
    ratioIntencionPct: lista.length ? r2((totalConIntencion / lista.length) * 100) : 0,
    ejemplos: {
      preguntasComo: senales.preguntasComo.slice(0, 4),
      pideRecursoOLink: senales.pideRecursoOLink.slice(0, 4),
      pideParte2: senales.pideParte2.slice(0, 3),
      objecionesODolores: senales.objecionesODolores.slice(0, 4)
    }
  }
}

export function extraerTokensTema(texto = '') {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[#@][\w.-]+/g, ' ')
    .split(/[^a-z0-9ñ]+/)
    .filter((w) => w.length >= 4 && !STOPWORDS_ES_EN.has(w))
}

/** Share (0–1) of significant words two texts have in common; 0 when it is too little to call them the same video. */
export function coincidenciaTexto(a = '', b = '') {
  const palabras = (s) => new Set(
    String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9ñ]+/).filter((w) => w.length >= 4)
  )
  const pa = palabras(a)
  const pb = palabras(b)
  let comunes = 0
  for (const w of pa) if (pb.has(w)) comunes++
  const parecido = comunes / Math.min(pa.size, pb.size)
  return comunes >= 2 && parecido >= 0.4 ? parecido : 0
}

/** Infiere una etiqueta de fórmula/arquetipo a partir de título, hook, estilo o duración. */
export function detectarFormula(item = {}) {
  if (item.formula && String(item.formula).trim()) return String(item.formula).trim()
  const texto = `${item.titulo || ''} ${item.hook || ''} ${item.descripcion || ''}`.toLowerCase()
  if (/(?:^|[^\p{L}])(prob[eé]|intent[eé]|puse\s+a\s+prueba|reto|24\s*h|7\s*d[ií]as|en\s+vivo|experimento)(?=$|[^\p{L}])/iu.test(texto)) return 'experimento-en-vivo'
  if (/(?:^|[^\p{L}])(no\s+hagas|deja\s+de|error|errores|por\s+qu[eé]\s+falla|est[aá]s\s+perdiendo|mentira|mito)(?=$|[^\p{L}])/iu.test(texto)) return 'contrarian-error'
  if (/(?:^|[^\p{L}])(\d+\s+(?:herramientas|apps|trucos|pasos|cosas|formas|secretos)|top\s+\d+)(?=$|[^\p{L}])/iu.test(texto)) return 'lista-rapida'
  if (/(?:^|[^\p{L}])(vs\.?|contra|comparativa|cu[aá]l\s+es\s+mejor|diferencia)(?=$|[^\p{L}])/iu.test(texto)) return 'comparativa-directa'
  if (/(?:^|[^\p{L}])(c[oó]mo\s+(?:hacer|usar|crear|lograr)|tutorial|paso\s+a\s+paso|gu[ií]a)(?=$|[^\p{L}])/iu.test(texto)) return 'tutorial-practico'
  if (/(?:^|[^\p{L}])(historia|colapso|as[ií]\s+naci[oó]|c[oó]mo\s+quebr[oó]|por\s+qu[eé]\s+desapareci[oó])(?=$|[^\p{L}])/iu.test(texto)) return 'storytelling-caso'
  if (item.estilo) return `estilo:${item.estilo}`
  return 'explicacion-directa'
}

/** Evalúa un conjunto de videos crudos: calcula línea base por autor, Outlier Score, Velocidad y Engagement. */
export function puntuarVideos(videos = [], { snapshotsPrevios = {}, umbralOutlier = 3.0, ahoraMs = Date.now() } = {}) {
  const porAutor = new Map()
  for (const v of videos) {
    const autor = String(v.autor || v.handle || 'desconocido').toLowerCase()
    if (!porAutor.has(autor)) porAutor.set(autor, [])
    porAutor.get(autor).push(Number(v.vistas ?? v.views ?? 0))
  }
  const medianaPorAutor = new Map()
  for (const [autor, vistasArr] of porAutor.entries()) {
    // Se necesita al menos 3 videos del mismo autor para usar su propia mediana confiablemente.
    medianaPorAutor.set(autor, vistasArr.length >= 3 ? mediana(vistasArr) : 0)
  }

  return videos.map((v) => {
    const autorKey = String(v.autor || v.handle || 'desconocido').toLowerCase()
    const id = String(v.id || v.url || `${autorKey}-${v.titulo || ''}`).slice(0, 120)
    const outlier = calcularOutlierScore(v, medianaPorAutor.get(autorKey) || 0)
    const velocidad = calcularVelocidad(v, snapshotsPrevios[id] || null, ahoraMs)
    const engagement = calcularCalidadEngagement(v)
    const intencion = analizarIntencionComentarios(v.comentariosLista || v.commentsList || [])
    const formula = detectarFormula(v)

    // Score compuesto 0–100 ponderando anomalía, velocidad/frescura, calidad de engagement e intención.
    const ptOutlier = Math.min(40, outlier.score * 6.5)
    const ptVelocidad = Math.min(30, velocidad.indiceVelocidad * 0.45)
    const ptEngagement = Math.min(22, engagement.indiceCalidad * 1.4)
    const ptIntencion = Math.min(8, intencion.ratioIntencionPct * 0.16)
    const scoreTotal = r2(ptOutlier + ptVelocidad + ptEngagement + ptIntencion)

    return {
      ...v,
      id,
      formula,
      outlier,
      velocidad,
      engagement,
      intencion,
      scoreTotal,
      esOutlier: outlier.score >= umbralOutlier
    }
  }).sort((a, b) => b.scoreTotal - a.scoreTotal)
}

/** 5. Clustering semántico: separa Tendencias Confirmadas del Nicho de Formatos Ocultos (Cisnes Negros). */
export function agruparTendencias(videosPuntuados = [], { umbralOutlier = 3.0 } = {}) {
  const candidatos = videosPuntuados.filter((v) => v.esOutlier || v.scoreTotal >= 45)
  const grupos = []

  const similitud = (a, b) => {
    if (a.audioId && b.audioId && a.audioId === b.audioId) return 1.0
    const tagsA = new Set((a.hashtags || []).map((t) => String(t).toLowerCase()))
    const tagsB = new Set((b.hashtags || []).map((t) => String(t).toLowerCase()))
    const tokA = new Set(extraerTokensTema(`${a.titulo || ''} ${a.descripcion || ''}`))
    const tokB = new Set(extraerTokensTema(`${b.titulo || ''} ${b.descripcion || ''}`))
    let comunes = 0
    for (const t of tokA) if (tokB.has(t)) comunes++
    let tagsComunes = 0
    for (const t of tagsA) if (tagsB.has(t)) tagsComunes++
    const unionTok = Math.max(1, new Set([...tokA, ...tokB]).size)
    return (comunes / unionTok) + (tagsComunes * 0.18)
  }

  for (const v of candidatos) {
    let destino = null
    let mejorSim = 0
    for (const g of grupos) {
      const sim = similitud(v, g.semilla)
      if (sim >= 0.28 && sim > mejorSim) {
        mejorSim = sim
        destino = g
      }
    }
    if (destino) destino.videos.push(v)
    else grupos.push({ semilla: v, videos: [v] })
  }

  const confirmadas = []
  const cisnesNegros = []

  for (const g of grupos) {
    const ordenados = [...g.videos].sort((a, b) => b.scoreTotal - a.scoreTotal)
    const creadores = new Set(ordenados.map((v) => String(v.autor || v.handle || v.id).toLowerCase()))
    const edadMediaHoras = mediana(ordenados.map((v) => v.velocidad?.edadHoras || 72))
    const acelerando = ordenados.some((v) => (v.velocidad?.aceleracionPorHora || 0) > 100) || edadMediaHoras <= 48
    const cicloVida = edadMediaHoras <= 36 ? 'naciente'
      : (acelerando && creadores.size <= 8) ? 'acelerando'
      : creadores.size > 12 || edadMediaHoras > 240 ? 'saturada'
      : 'en_caida'

    const freqTok = new Map()
    for (const v of ordenados) {
      for (const tok of extraerTokensTema(`${v.titulo || ''} ${v.descripcion || ''}`)) {
        freqTok.set(tok, (freqTok.get(tok) || 0) + 1)
      }
    }
    const palabrasTema = [...freqTok.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([w]) => w)
    const formulaDominante = ordenados[0]?.formula || 'explicacion-directa'
    const topVideo = ordenados[0]

    const cluster = {
      id: `trend_${topVideo.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)}`,
      tema: topVideo.titulo || topVideo.descripcion?.slice(0, 80) || palabrasTema.join(' '),
      palabrasClave: palabrasTema,
      formulaDominante,
      audioId: topVideo.audioId || null,
      audioNombre: topVideo.audioNombre || null,
      creadoresDistintos: creadores.size,
      totalVideos: ordenados.length,
      cicloVida,
      scoreMedio: r2(ordenados.reduce((s, x) => s + x.scoreTotal, 0) / ordenados.length),
      outlierMax: Math.max(...ordenados.map((x) => x.outlier?.score || 0)),
      engagementMedio: r2(ordenados.reduce((s, x) => s + (x.engagement?.indiceCalidad || 0), 0) / ordenados.length),
      videosTop: ordenados.slice(0, 3).map((x) => ({
        id: x.id,
        url: x.url,
        autor: x.autor || x.handle || '',
        titulo: x.titulo || x.descripcion?.slice(0, 90) || '',
        vistas: Number(x.vistas ?? x.views ?? 0),
        outlierScore: x.outlier?.score || 0,
        engagementCalidad: x.engagement?.indiceCalidad || 0,
        duracionSeg: Number(x.duracionSeg || x.duration || 0),
        formula: x.formula,
        intencionComentarios: x.intencion?.ejemplos || null
      }))
    }

    if (creadores.size >= 2) {
      confirmadas.push({ ...cluster, categoria: 'tendencia_confirmada' })
    } else if (topVideo.outlier?.score >= umbralOutlier * 1.5 || topVideo.scoreTotal >= 58) {
      cisnesNegros.push({ ...cluster, categoria: 'cisne_negro' })
    }
  }

  confirmadas.sort((a, b) => b.scoreMedio - a.scoreMedio)
  cisnesNegros.sort((a, b) => b.outlierMax - a.outlierMax)
  return { confirmadas, cisnesNegros }
}

/** Analiza los videos propios de TikTok + historial de TRAMA para encontrar outliers propios y fatiga de fórmula. */
export function analizarCuentaPropia(videosPropios = [], historialTrama = []) {
  const lista = [...(Array.isArray(videosPropios) ? videosPropios : [])].sort((a, b) => {
    const ta = a.publicadoEn ? new Date(a.publicadoEn).getTime() : 0
    const tb = b.publicadoEn ? new Date(b.publicadoEn).getTime() : 0
    return tb - ta
  })

  if (!lista.length) {
    return {
      tieneDatos: false,
      totalVideos: 0,
      medianaVistas: 0,
      tasaGuardadosMediaPct: 0,
      tasaCompartidosMediaPct: 0,
      outliersPropios: [],
      mejoresFormulas: [],
      peoresFormulas: [],
      formulasEnRacha: [],
      alertasFatiga: [],
      duracionOptimaSeg: null,
      resumenEjecutivo: 'Todavía no hay videos propios sincronizados para evaluar tu rendimiento histórico.'
    }
  }

  const medianaVistas = Math.round(mediana(lista.map((v) => Number(v.vistas ?? v.views ?? 0))))
  const enriquecidos = lista.map((v) => {
    const vistas = Math.max(0, Number(v.vistas ?? v.views ?? 0))
    const eng = calcularCalidadEngagement(v)
    const formula = detectarFormula(v)
    const ratioVsMediana = medianaVistas > 0 ? r2(vistas / medianaVistas) : 1
    return { ...v, vistas, formula, eng, ratioVsMediana }
  })

  const tasaGuardadosMediaPct = r2(enriquecidos.reduce((s, v) => s + v.eng.tasaGuardadosPct, 0) / enriquecidos.length)
  const tasaCompartidosMediaPct = r2(enriquecidos.reduce((s, v) => s + v.eng.tasaCompartidosPct, 0) / enriquecidos.length)

  // Outliers propios (>= 1.6x sobre la propia mediana o top 3 más efectivos)
  const outliersPropios = enriquecidos
    .filter((v) => v.ratioVsMediana >= 1.6)
    .sort((a, b) => b.ratioVsMediana - a.ratioVsMediana)
    .slice(0, 5)
    .map((v) => ({
      titulo: v.titulo || v.descripcion?.slice(0, 90) || 'Sin título',
      url: v.url || '',
      vistas: v.vistas,
      ratioVsMediana: v.ratioVsMediana,
      tasaGuardadosPct: v.eng.tasaGuardadosPct,
      tasaCompartidosPct: v.eng.tasaCompartidosPct,
      duracionSeg: Number(v.duracionSeg || v.duration || 0),
      formula: v.formula
    }))

  // Rendimiento agrupado por fórmula
  const porFormula = new Map()
  for (const v of enriquecidos) {
    if (!porFormula.has(v.formula)) porFormula.set(v.formula, [])
    porFormula.get(v.formula).push(v)
  }
  const formulasResumen = [...porFormula.entries()].map(([formula, items]) => {
    const med = Math.round(mediana(items.map((x) => x.vistas)))
    const ratio = medianaVistas > 0 ? r2(med / medianaVistas) : 1
    const engMedio = r2(items.reduce((s, x) => s + x.eng.indiceCalidad, 0) / items.length)
    return { formula, cantidad: items.length, medianaVistas: med, ratioVsMediana: ratio, engagementMedio: engMedio }
  }).sort((a, b) => b.ratioVsMediana - a.ratioVsMediana)

  // Detector de fatiga real vs fórmulas ganadoras en racha (explotar mientras funcione + mejorar/explorar):
  // 1) En los últimos 6 videos propios de TikTok:
  //    - Si una fórmula se repitió >= 3 veces y rindió <= 0.82x de la mediana o cayó en cadena -> fatiga REAL (dejar de usarla).
  //    - Si una fórmula rinde >= 1.15x de la mediana y NO cae en cadena -> sigue funcionando (explotarla buscando mejora; tras 4+ seguidas, sugerir intercalar un experimento mejor).
  const alertasFatiga = []
  const formulasEnRacha = []
  const recientes = enriquecidos.slice(0, 6)
  const recientesPorFormula = new Map()
  for (const v of recientes) {
    if (!recientesPorFormula.has(v.formula)) recientesPorFormula.set(v.formula, [])
    recientesPorFormula.get(v.formula).push(v)
  }
  for (const [formula, items] of recientesPorFormula.entries()) {
    const mediaReciente = items.reduce((s, x) => s + x.vistas, 0) / items.length
    const ratioReciente = medianaVistas > 0 ? r2(mediaReciente / medianaVistas) : 1
    const caidaPct = medianaVistas > 0 ? Math.round((1 - mediaReciente / medianaVistas) * 100) : 0
    const bajandoEnCadena = items.length >= 3 && items[0].vistas < items[1].vistas && items[1].vistas < items[2].vistas
    if (items.length >= 3 && (caidaPct >= 18 || bajandoEnCadena)) {
      alertasFatiga.push({
        formula,
        repeticionesRecientes: items.length,
        caidaPct: Math.max(0, caidaPct),
        bajandoEnCadena,
        caidaReal: true,
        mensaje: bajandoEnCadena
          ? `La fórmula «${formula}» ya dejó de funcionar: lleva ${items.length} videos seguidos cayendo en vistas (${Math.round(items[2].vistas).toLocaleString('es')} → ${Math.round(items[1].vistas).toLocaleString('es')} → ${Math.round(items[0].vistas).toLocaleString('es')}). Cambia de fórmula.`
          : `La fórmula «${formula}» está perdiendo tracción: en tus últimos ${items.length} videos rindió un ${caidaPct}% por debajo de tu mediana (${medianaVistas.toLocaleString('es')} vistas). Conviene cambiarla.`
      })
    } else if (!bajandoEnCadena && (ratioReciente >= 1.15 || (ratioReciente >= 0.95 && formula === formulasResumen[0]?.formula))) {
      // Contar racha consecutiva más reciente
      let rachaSeguida = 0
      for (const v of recientes) {
        if (v.formula === formula) rachaSeguida++
        else break
      }
      formulasEnRacha.push({
        formula,
        repeticionesRecientes: items.length,
        rachaSeguida,
        ratioReciente,
        sugerirExperimento: rachaSeguida >= 4 || items.length >= 4,
        mensaje: (rachaSeguida >= 4 || items.length >= 4)
          ? `Tu fórmula «${formula}» sigue funcionando bien (${ratioReciente}x sobre tu mediana), pero ya lleva ${Math.max(rachaSeguida, items.length)} usos recientes: puedes seguir usándola mejorándola, o intercalar ahora un experimento más ambicioso para buscar un techo más alto.`
          : `Tu fórmula «${formula}» está funcionando (${ratioReciente}x sobre tu mediana). Síguela explotando mientras mantenga tracción, pero busca mejorar un elemento concreto (gancho, ritmo o prueba visual) en cada video.`
      })
    }
  }

  // 2) En proyectos recientes de TRAMA: repetir el mismo estilo NO es error si funciona,
  //    pero a partir de 4 seguidos sugerimos (sin bloquear) introducir una mejora o intercalar un experimento.
  if (Array.isArray(historialTrama) && historialTrama.length >= 4) {
    const ultimosTrama = historialTrama.slice(0, 4)
    const mismoEstilo = ultimosTrama.every((p) => p.estilo && p.estilo === ultimosTrama[0].estilo)
    if (mismoEstilo) {
      alertasFatiga.push({
        formula: `estilo:${ultimosTrama[0].estilo}`,
        repeticionesRecientes: ultimosTrama.length,
        caidaPct: 0,
        bajandoEnCadena: false,
        caidaReal: false,
        mensaje: `Llevas ${ultimosTrama.length} proyectos seguidos con «${ultimosTrama[0].estilo}». Si te está funcionando, puedes mantenerlo mejorando el gancho o el formato visual, pero conviene intercalar pronto un experimento distinto para seguir subiendo el techo.`
      })
    }
  }

  // Duración óptima entre tus mejores videos
  const conDuracion = enriquecidos.filter((v) => Number(v.duracionSeg || v.duration || 0) > 5)
  let duracionOptimaSeg = null
  if (conDuracion.length >= 3) {
    const topMitad = [...conDuracion].sort((a, b) => b.vistas - a.vistas).slice(0, Math.max(2, Math.ceil(conDuracion.length / 3)))
    duracionOptimaSeg = Math.round(mediana(topMitad.map((v) => Number(v.duracionSeg || v.duration))))
  }

  const mejor = formulasResumen[0]
  const resumenEjecutivo = [
    `Cuenta analizada con ${lista.length} videos propios (mediana: ${medianaVistas.toLocaleString('es')} vistas · guardados: ${tasaGuardadosMediaPct}% · compartidos: ${tasaCompartidosMediaPct}%).`,
    mejor ? `Tu fórmula más efectiva hasta ahora es «${mejor.formula}» (${mejor.ratioVsMediana}x sobre tu mediana).` : '',
    duracionOptimaSeg ? `Tu duración más rentable ronda los ${duracionOptimaSeg} s.` : '',
    alertasFatiga.length ? `⚠ ${alertasFatiga[0].mensaje}` : ''
  ].filter(Boolean).join(' ')

  return {
    tieneDatos: true,
    totalVideos: lista.length,
    medianaVistas,
    tasaGuardadosMediaPct,
    tasaCompartidosMediaPct,
    outliersPropios,
    mejoresFormulas: formulasResumen.slice(0, 3),
    peoresFormulas: formulasResumen.filter((f) => f.ratioVsMediana < 0.85).slice(-3),
    formulasEnRacha,
    alertasFatiga,
    duracionOptimaSeg,
    resumenEjecutivo
  }
}

const palabras = (t) => t.split(' ')
/**
 * Technology split into areas. A niche opens only the areas it names, so two tech accounts (one about
 * cybersecurity and cloud, another about building apps in public) do not accept each other's topics.
 */
const AREAS_TECH = [
  { // Artificial intelligence
    activan: palabras('ia ai llm artificial'),
    vocabulario: palabras('ia ai llm gpt chatgpt claude gemini openai anthropic google meta deepseek qwen llama copilot codex cursor antigravity agente agentes prompt prompts modelo modelos mcp seedance openclaw jev vibe remotion automatizacion')
  },
  { // Programming
    activan: palabras('programacion programar programador codigo desarrollo desarrolloweb desarrollador'),
    vocabulario: palabras('codigo programacion programar programador programadores dev developer frontend backend fullstack javascript typescript python html css sql react nextjs node api apis web app apps bug debug opensource replit')
  },
  { // Software engineering and developer tools
    activan: palabras('software devops git github linux terminal'),
    vocabulario: palabras('software code coding git github gitlab jujutsu jj linux terminal bash shell powershell vscode ide cli sdk devtools rust golang java php flexbox dialog modal accesibilidad')
  },
  { // Cloud and servers
    activan: palabras('cloud nube aws azure gcp servidores devops'),
    vocabulario: palabras('cloud nube aws azure gcp vercel cloudflare supabase docker kubernetes servidor servidores deploy')
  },
  { // Security
    activan: palabras('ciberseguridad hacking hacker'),
    vocabulario: palabras('ciberseguridad seguridad hacking hacker phishing malware vulnerabilidad token apikey oauth vpn ssh firewall')
  },
  { // Hardware
    activan: palabras('nvidia gpu gpus hardware'),
    vocabulario: palabras('nvidia gpu gpus cuda hardware')
  }
]
/** Words and hashtags that almost any tech video carries: alone they do not prove a topic belongs to the niche. */
const TECH_GENERICAS = new Set(palabras('ia ai inteligencia artificial inteligenciaartificial tecnologia tech programacion programar programador programadores aprendeaprogramar desarrolloweb codigo google'))
/** Filler of niche descriptions ("each step", "from zero", "real projects") that says nothing about the topic. */
const RELLENO_NICHO = new Set(palabras('cada paso pasos cero primera primer persona real reales forma manera quieren hice proceso aprender aprendi honesta mostrando actual clara practica'))

/**
 * Comprueba si un concepto o tema concreto pertenece realmente al nicho configurado del creador.
 * Evita que, por buscar 0 % de repetición, el agente se escape a temas ajenos (ej. Excel de oficina en un canal de programación/IA).
 */
export function verificarAlineacionNicho(concepto = '', nicho = null) {
  const texto = String(concepto || '').trim()
  if (!texto) return { alineado: true, esPedidoAbierto: true, coincidencias: [] }
  if (!nicho || (!nicho.nombre && !nicho.descripcion && !(nicho.keywords || []).length)) {
    return { alineado: true, esPedidoAbierto: false, coincidencias: [] }
  }

  // Pedidos abiertos sin tema concreto ("hazme un nuevo video con bity", "qué me recomiendas") no están fuera de nicho
  const esPedidoAbierto = /^(?:ok\b|hola\b|oye\b|por\s*favor\b|bueno\b|\s)*(?:haz(?:me)?|crea(?:me)?|quiero\s+(?:hacer|crear)|ay[uú]da(?:me)?|dame|prop[oó]n|qu[eé]\s+me\s+recomiendas|un\s+nuevo\s+video|nuevo\s+video)/i.test(texto)
    && !/\b(?:sobre|acerca\s+de|de\s+(?:excel|cocina|finanzas|crypto|gimnasio|maquillaje))\b/i.test(texto)
    && texto.split(/\s+/).length <= 28
  if (esPedidoAbierto) {
    return { alineado: true, esPedidoAbierto: true, coincidencias: [] }
  }

  const SHORT_TECH = new Set(['ia', 'ai', 'js', 'ts', 'ui', 'ux', 'qa', 'ci', 'cd', 'os', 'db', 'ip', 'ml', 'go', 'jj', 'css', 'sql', 'git', 'api', 'sdk', 'cli', 'mcp', 'ide', 'llm', 'gpt', 'aws', 'gcp', 'vpn', 'ssh', 'gpu', 'php', 'web', 'app', 'dev', 'bug'])
  const normalizarTokens = (s) => String(s || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\bcodigo\s+(?:postal|de\s+barras|de\s+descuento|promocional)\b/g, ' ')
    .split(/[^a-z0-9ñ]+/)
    .filter((w) => (SHORT_TECH.has(w) || w.length >= 4) && !STOPWORDS_ES_EN.has(w) && !RELLENO_NICHO.has(w))

  const fuenteNicho = [
    nicho.nombre || '',
    nicho.descripcion || '',
    ...(nicho.keywords || []),
    ...(nicho.hashtags || [])
  ].join(' ')
  const tokensNicho = new Set(normalizarTokens(fuenteNicho))
  // A niche called just "Tech" covers every area.
  const todas = normalizarTokens(nicho.nombre).some((t) => t === 'tech' || t === 'tecnologia')
  const abiertas = AREAS_TECH.filter((a) => todas || a.activan.some((t) => tokensNicho.has(t)))
  for (const a of abiertas) for (const t of a.vocabulario) tokensNicho.add(t)

  const tokensConcepto = normalizarTokens(texto)
  const coincidencias = [...new Set(tokensConcepto.filter((t) => tokensNicho.has(t)))]
  // "NVIDIA dominates AI" shares only "AI" with a niche that never names hardware: when the areas the niche
  // does not name weigh more than what is specific of it, the topic is another account's.
  const deOtrasAreas = abiertas.length ? new Set(tokensConcepto.filter((t) => !tokensNicho.has(t) && AREAS_TECH.some((a) => a.vocabulario.includes(t)))).size : 0
  const propias = coincidencias.filter((t) => !TECH_GENERICAS.has(t)).length
  const deOtraArea = deOtrasAreas > propias
  const alineado = coincidencias.length > 0 && !deOtraArea
  return {
    alineado,
    esPedidoAbierto: false,
    deOtraArea,
    coincidencias,
    pilaresNicho: nicho.nombre || (nicho.keywords || []).slice(0, 5).join(', ')
  }
}

/** Whether a creator fits the niche: some video does and most of them are not about tech areas the niche does not name. */
export function creadorAlineado(videos = [], nicho = null) {
  const textos = videos.map((v) => `${v.titulo || ''} ${v.descripcion || ''}`.trim()).filter(Boolean)
  const juicios = textos.map((t) => verificarAlineacionNicho(t, nicho))
  const encajan = juicios.filter((j) => j.alineado).length
  const ajenos = juicios.filter((j) => j.deOtraArea).length
  return {
    alineado: !textos.length || (encajan > 0 && ajenos * 2 <= textos.length),
    encajan,
    total: textos.length,
    pilaresNicho: nicho?.nombre || (nicho?.keywords || []).slice(0, 5).join(', ')
  }
}

/**
 * Cruza un concepto propuesto por el usuario con las tendencias activas del nicho y el análisis
 * de su propia cuenta de TikTok para emitir recomendaciones concretas ANTES de generar el video.
 */
export function evaluarConceptoYRecomendar({
  concepto = '',
  estilo = '',
  formato = 'vertical',
  duracion = 60,
  tendencias = null,
  analisisPropio = null,
  historialTrama = [],
  nicho = null,
  memoriaGrafo = null
} = {}) {
  const formulaPropuesta = detectarFormula({ titulo: concepto, estilo })
  const tokensConcepto = new Set(extraerTokensTema(concepto))
  const confirmadas = tendencias?.confirmadas || []
  const cisnes = tendencias?.cisnesNegros || []
  const todosClusters = [...confirmadas, ...cisnes]

  // Comprobar afinidad del concepto con las tendencias actuales
  const clustersConAfinidad = todosClusters.map((c) => {
    const tokCluster = new Set([...(c.palabrasClave || []), ...extraerTokensTema(c.tema)])
    let solape = 0
    for (const t of tokensConcepto) if (tokCluster.has(t)) solape++
    return { cluster: c, solape }
  }).sort((a, b) => b.solape - a.solape || b.cluster.scoreMedio - a.cluster.scoreMedio)

  const clusterAlineado = clustersConAfinidad[0]?.solape > 0 ? clustersConAfinidad[0].cluster : null
  const mejorTendencia = confirmadas[0] || cisnes[0] || null

  const recomendaciones = []
  const alertasFatiga = analisisPropio?.alertasFatiga || []
  const alineacionNicho = verificarAlineacionNicho(concepto, nicho)

  if (!alineacionNicho.alineado) {
    recomendaciones.push({
      tipo: 'fuera_de_nicho',
      prioridad: 'alta',
      titulo: 'Tema fuera de tu nicho configurado',
      detalle: `«${concepto}» no encaja con los pilares de tu canal (${alineacionNicho.pilaresNicho}). No sacrifiques tu nicho para evitar repeticiones: elige un ángulo o territorio virgen DENTRO de tus pilares reales.`
    })
  }

  // 0. Revisar Grafo de Memoria (guía inteligente: permite repetir/evolucionar con lógica o pivotar dentro del nicho)
  if (memoriaGrafo?.bloqueaRepeticion) {
    const topDup = memoriaGrafo.coincidencias?.[0]
    recomendaciones.push({
      tipo: 'evitar_repeticion',
      prioridad: 'media',
      titulo: `Tema parecido ya tratado en tu historial (${memoriaGrafo.similitudMaxPct}%)`,
      detalle: topDup
        ? `Ya hiciste «${topDup.titulo}» hace ${topDup.diasAtras} días (${topDup.origen}). Puedes retomarlo si hay una lógica clara (parte 2, actualización, nuevo gancho o mejor prueba visual); si prefieres frescura, pivota hacia otro territorio DENTRO de tu nicho${memoriaGrafo.territoriosVirgenes?.length ? ` (${memoriaGrafo.territoriosVirgenes.slice(0, 4).join(', ')})` : ''}.`
        : memoriaGrafo.resumen
    })
  } else if (memoriaGrafo?.riesgoRepeticion === 'medio' && memoriaGrafo.coincidencias?.[0]) {
    const topDup = memoriaGrafo.coincidencias[0]
    recomendaciones.push({
      tipo: 'solapamiento_parcial',
      prioridad: 'media',
      titulo: `Solapamiento parcial en memoria (${memoriaGrafo.similitudMaxPct}%)`,
      detalle: `Se acerca a «${topDup.titulo}» (hace ${topDup.diasAtras} días). Cambia el ángulo, el gancho o el caso práctico para no repetirte.`
    })
  }

  // 1. Verificar fatiga REAL de fórmula vs fórmula ganadora en racha
  const formulasEnRacha = analisisPropio?.formulasEnRacha || []
  const fatigaCoincidente = alertasFatiga.find((a) => a.formula === formulaPropuesta || a.formula === `estilo:${estilo}`)
  const fatigaRealCoincidente = fatigaCoincidente && fatigaCoincidente.caidaReal !== false ? fatigaCoincidente : null
  const rachaCoincidente = formulasEnRacha.find((f) => f.formula === formulaPropuesta)

  if (fatigaRealCoincidente) {
    recomendaciones.push({
      tipo: 'evitar_formula',
      prioridad: 'alta',
      titulo: 'Fórmula desgastada en tu cuenta (dejó de funcionar)',
      detalle: fatigaRealCoincidente.mensaje
    })
  } else if (rachaCoincidente) {
    recomendaciones.push({
      tipo: rachaCoincidente.sugerirExperimento ? 'iterar_o_explorar' : 'explotar_y_mejorar_formula',
      prioridad: rachaCoincidente.sugerirExperimento ? 'media' : 'positiva',
      titulo: rachaCoincidente.sugerirExperimento
        ? 'Fórmula ganadora en racha: mejórala o intercala un experimento'
        : 'Fórmula ganadora activa: síguela exprimiendo con una mejora',
      detalle: rachaCoincidente.mensaje
    })
  } else if (fatigaCoincidente) {
    // Repetición de estilo sin caída real: sugerencia de mejora/exploración, nunca bloqueo
    recomendaciones.push({
      tipo: 'iterar_o_explorar',
      prioridad: 'media',
      titulo: 'Sugerencia de mejora / exploración',
      detalle: fatigaCoincidente.mensaje
    })
  } else if (alertasFatiga.some((a) => a.caidaReal !== false)) {
    const primeraReal = alertasFatiga.find((a) => a.caidaReal !== false)
    recomendaciones.push({
      tipo: 'alerta_fatiga',
      prioridad: 'media',
      titulo: 'Fórmula en caída detectada en tu cuenta',
      detalle: primeraReal.mensaje
    })
  }

  // 2. Comparar el tema propuesto con la tendencia más fuerte del nicho
  if (mejorTendencia && (!clusterAlineado || mejorTendencia.scoreMedio > clusterAlineado.scoreMedio + 12)) {
    recomendaciones.push({
      tipo: 'tema_mas_interesante',
      prioridad: 'alta',
      titulo: 'Este tema del nicho tiene más tracción ahora',
      detalle: `«${mejorTendencia.tema}» está ${mejorTendencia.cicloVida === 'naciente' ? 'naciendo' : 'acelerando'} en ${nicho?.nombre || 'tu nicho'} (outlier ${mejorTendencia.outlierMax}x, ${mejorTendencia.creadoresDistintos} creadores, fórmula «${mejorTendencia.formulaDominante}»). Considera pivotar tu enfoque hacia ese ángulo o cruzarlo con tu idea.`
    })
  } else if (clusterAlineado) {
    recomendaciones.push({
      tipo: 'tema_validado',
      prioridad: 'positiva',
      titulo: 'Buen timing: tu tema coincide con una tendencia activa',
      detalle: `Tu idea conecta con «${clusterAlineado.tema}» (${clusterAlineado.cicloVida}, outlier ${clusterAlineado.outlierMax}x). La fórmula ganadora en ese clúster es «${clusterAlineado.formulaDominante}».`
    })
  }

  // 3. Recomendación basada en lo que ya funcionó en su propia cuenta de TikTok
  if (analisisPropio?.tieneDatos) {
    const mejorPropia = analisisPropio.mejoresFormulas?.[0]
    if (mejorPropia && mejorPropia.formula !== formulaPropuesta && mejorPropia.ratioVsMediana >= 1.35) {
      recomendaciones.push({
        tipo: 'usar_formula_propia',
        prioridad: 'alta',
        titulo: 'Fórmula ganadora en tu propia cuenta',
        detalle: `En tu TikTok, la fórmula «${mejorPropia.formula}» rinde ${mejorPropia.ratioVsMediana}x sobre tu mediana (${mejorPropia.medianaVistas.toLocaleString('es')} vistas). En lugar de «${formulaPropuesta}», adapta este tema a «${mejorPropia.formula}».`
      })
    }
    if (analisisPropio.duracionOptimaSeg && Math.abs(duracion - analisisPropio.duracionOptimaSeg) > 25) {
      recomendaciones.push({
        tipo: 'ajustar_duracion',
        prioridad: 'media',
        titulo: 'Ajuste de duración según tu audiencia',
        detalle: `Tus videos con mejor rendimiento en TikTok rondan los ${analisisPropio.duracionOptimaSeg} s, mientras que ahora elegiste ${duracion} s.`
      })
    }
  }

  // 4. Comprobar formato vertical para TikTok
  if (formato === 'horizontal') {
    recomendaciones.push({
      tipo: 'formato',
      prioridad: 'media',
      titulo: 'Formato horizontal seleccionado',
      detalle: 'Tienes elegido 16:9 horizontal. Si este video va para TikTok/Reels/Shorts, cámbialo a 9:16 vertical.'
    })
  }

  const veredicto = (!alineacionNicho.alineado || memoriaGrafo?.bloqueaRepeticion)
    ? 'ajustar_tema'
    : fatigaRealCoincidente
      ? 'cambiar_formula'
      : (mejorTendencia && !clusterAlineado)
        ? 'ajustar_tema'
        : recomendaciones.some((r) => r.prioridad === 'alta')
          ? 'potenciar_angulo'
          : 'luz_verde'

  const refsYaUsadas = new Set((memoriaGrafo?.referenciasTotalesEnGrafo || []).map((u) => String(u).split('?')[0].replace(/\/+$/, '')))
  const videosReferencia = [
    ...(clusterAlineado?.videosTop || []),
    ...(mejorTendencia && mejorTendencia !== clusterAlineado ? mejorTendencia.videosTop || [] : []),
    ...(cisnes[0]?.videosTop || [])
  ]
    .filter((v, idx, arr) => v?.url && arr.findIndex((x) => x.url === v.url) === idx)
    .map((v) => ({ ...v, yaUsadaEnGrafo: refsYaUsadas.has(String(v.url).split('?')[0].replace(/\/+$/, '')) }))
    .sort((a, b) => Number(a.yaUsadaEnGrafo) - Number(b.yaUsadaEnGrafo))
    .slice(0, 3)

  return {
    veredicto,
    conceptoOriginal: concepto,
    alineacionNicho,
    formulaDetectada: formulaPropuesta,
    recomendaciones,
    memoriaGrafo: memoriaGrafo || null,
    temasAlternativos: todosClusters.slice(0, 3).map((c) => ({
      tema: c.tema,
      categoria: c.categoria,
      cicloVida: c.cicloVida,
      outlierMax: c.outlierMax,
      formulaDominante: c.formulaDominante
    })),
    videosReferencia,
    alertasFatiga,
    resumenPropio: analisisPropio?.resumenEjecutivo || null
  }
}

/**
 * Compara tus propios videos ganadores vs. los más flojos usando sus auditorías reales de audio/gancho/ritmo
 * para diagnosticar si el cuello de botella está en el gancho hablado (0–3 s), el ritmo de cortes,
 * la densidad sonora o el tema/duración.
 */
export function compararGanchosPropios(videosPropios = [], auditoriasPorVideo = {}) {
  const todos = Array.isArray(videosPropios) ? videosPropios.filter((v) => v && Number(v.vistas || 0) > 0) : []
  const medVistas = mediana(todos.map((v) => Number(v.vistas || 0))) || 1
  const auditados = todos
    .filter((v) => auditoriasPorVideo?.[v.id]?.gancho?.disponible)
    .map((v) => {
      const a = auditoriasPorVideo[v.id]
      const vistas = Number(v.vistas || 0)
      return {
        id: v.id,
        url: v.url || a.url || '',
        titulo: v.titulo || a.titulo || '',
        vistas,
        ratioVsMediana: r2(vistas / medVistas),
        tasaGuardadosPct: vistas > 0 ? r2((Number(v.guardados || 0) / vistas) * 100) : 0,
        duracionSeg: r2(Number(a.duracionRealSeg || v.duracionSeg || 0)),
        origenMedia: a.origenMedia || 'tiktok-descarga',
        gancho: a.gancho,
        ritmo: a.ritmo || {},
        audio: a.audio || {}
      }
    })
    .sort((a, b) => b.vistas - a.vistas)

  if (auditados.length < 2) {
    return {
      disponible: false,
      totalAuditados: auditados.length,
      medianaVistas: Math.round(medVistas),
      ganadores: auditados,
      bajos: [],
      causasProbables: [],
      resumenDiagnostico: auditados.length === 1
        ? `Solo hay 1 video propio auditado todavía («${auditados[0].gancho.frase0a3s}»). Hacen falta al menos 2 para comparar ganadores contra bajos.`
        : 'Todavía no hay videos propios auditados con transcripción de gancho.'
    }
  }

  const mitad = Math.max(1, Math.floor(auditados.length / 2))
  let ganadores = auditados.filter((v) => v.ratioVsMediana >= 1.2).slice(0, 4)
  if (!ganadores.length) ganadores = auditados.slice(0, mitad)
  const idsGanadores = new Set(ganadores.map((g) => g.id))
  let bajos = [...auditados].reverse().filter((v) => !idsGanadores.has(v.id) && v.ratioVsMediana <= 0.9).slice(0, 4)
  if (!bajos.length) bajos = [...auditados].reverse().filter((v) => !idsGanadores.has(v.id)).slice(0, mitad)

  const avg = (arr, fn) => {
    const vals = arr.map(fn).filter((x) => Number.isFinite(x))
    return vals.length ? r2(vals.reduce((s, x) => s + x, 0) / vals.length) : null
  }
  const contarArquetipos = (arr) => {
    const m = {}
    for (const v of arr) {
      const k = v.gancho?.arquetipoGancho || 'explicacion-neutra'
      m[k] = (m[k] || 0) + 1
    }
    return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([arquetipo, veces]) => ({ arquetipo, veces }))
  }

  const metricas = {
    ganadores: {
      cantidad: ganadores.length,
      vistasMedia: Math.round(avg(ganadores, (v) => v.vistas) || 0),
      inicioVozMedioSeg: avg(ganadores, (v) => v.gancho?.inicioVozSeg),
      palabrasGanchoMedia: avg(ganadores, (v) => v.gancho?.palabrasEnGancho),
      cortes0a3sMedio: avg(ganadores, (v) => v.ritmo?.cortesEnPrimeros3s),
      cortesPorMinutoMedio: avg(ganadores, (v) => v.ritmo?.cortesPorMinuto),
      densidadSonoraMediaPct: avg(ganadores, (v) => v.audio?.densidadSonoraPct),
      duracionMediaSeg: avg(ganadores, (v) => v.duracionSeg),
      arquetipos: contarArquetipos(ganadores)
    },
    bajos: {
      cantidad: bajos.length,
      vistasMedia: Math.round(avg(bajos, (v) => v.vistas) || 0),
      inicioVozMedioSeg: avg(bajos, (v) => v.gancho?.inicioVozSeg),
      palabrasGanchoMedia: avg(bajos, (v) => v.gancho?.palabrasEnGancho),
      cortes0a3sMedio: avg(bajos, (v) => v.ritmo?.cortesEnPrimeros3s),
      cortesPorMinutoMedio: avg(bajos, (v) => v.ritmo?.cortesPorMinuto),
      densidadSonoraMediaPct: avg(bajos, (v) => v.audio?.densidadSonoraPct),
      duracionMediaSeg: avg(bajos, (v) => v.duracionSeg),
      arquetipos: contarArquetipos(bajos)
    }
  }

  const causasProbables = []
  const g = metricas.ganadores
  const b = metricas.bajos

  // Eje 1: Gancho hablado (arquetipo + arranque de voz)
  const topArqG = g.arquetipos[0]?.arquetipo
  const topArqB = b.arquetipos[0]?.arquetipo
  if (topArqG && topArqB && topArqG !== topArqB) {
    causasProbables.push({
      eje: 'gancho',
      impacto: 'alto',
      titulo: `El tipo de gancho marca la diferencia («${topArqG}» vs. «${topArqB}»)`,
      detalle: `Tus mejores videos arrancan con gancho «${topArqG}» (${g.vistasMedia} vistas de media), mientras que los más bajos abrieron con «${topArqB}» (${b.vistasMedia} vistas de media).`
    })
  }
  if (g.inicioVozMedioSeg !== null && b.inicioVozMedioSeg !== null && b.inicioVozMedioSeg - g.inicioVozMedioSeg >= 0.45) {
    causasProbables.push({
      eje: 'gancho',
      impacto: 'alto',
      titulo: 'Aire muerto al inicio en los videos con menos vistas',
      detalle: `Tus ganadores empiezan a hablar en ${g.inicioVozMedioSeg} s de media, frente a ${b.inicioVozMedioSeg} s en los videos bajos.`
    })
  }

  // Eje 2: Ritmo visual (cortes en 0-3s y CPM)
  if (g.cortes0a3sMedio !== null && b.cortes0a3sMedio !== null && g.cortes0a3sMedio - b.cortes0a3sMedio >= 0.7) {
    causasProbables.push({
      eje: 'ritmo',
      impacto: 'medio',
      titulo: 'Menos estímulo visual en los primeros 3 segundos',
      detalle: `Tus mejores videos meten ${g.cortes0a3sMedio} cortes en 0–3 s (${g.cortesPorMinutoMedio} cortes/min), frente a ${b.cortes0a3sMedio} cortes en 0–3 s (${b.cortesPorMinutoMedio} cortes/min) en los bajos.`
    })
  } else if (g.cortesPorMinutoMedio !== null && b.cortesPorMinutoMedio !== null && Math.abs(g.cortesPorMinutoMedio - b.cortesPorMinutoMedio) >= 8) {
    const masRapidoG = g.cortesPorMinutoMedio > b.cortesPorMinutoMedio
    causasProbables.push({
      eje: 'ritmo',
      impacto: 'medio',
      titulo: masRapidoG ? 'Tus videos ganadores tienen ritmo más ágil' : 'Tus videos bajos cortan demasiado rápido sin dejar respirar la prueba',
      detalle: `Ganadores: ${g.cortesPorMinutoMedio} cortes/min vs. bajos: ${b.cortesPorMinutoMedio} cortes/min.`
    })
  }

  // Eje 3: Audio / densidad sonora
  if (g.densidadSonoraMediaPct !== null && b.densidadSonoraMediaPct !== null && g.densidadSonoraMediaPct - b.densidadSonoraMediaPct >= 8) {
    causasProbables.push({
      eje: 'audio',
      impacto: 'medio',
      titulo: 'Más pausas o silencios en los videos bajos',
      detalle: `Densidad sonora en ganadores: ${g.densidadSonoraMediaPct}% vs. bajos: ${b.densidadSonoraMediaPct}%.`
    })
  }

  // Eje 4: Duración / tema si no hubo diferencias fuertes en gancho ni ritmo
  if (g.duracionMediaSeg !== null && b.duracionMediaSeg !== null && Math.abs(g.duracionMediaSeg - b.duracionMediaSeg) >= 10) {
    causasProbables.push({
      eje: 'duracion_tema',
      impacto: 'medio',
      titulo: 'Diferencia notable de duración',
      detalle: `Tus ganadores promedian ${g.duracionMediaSeg} s frente a ${b.duracionMediaSeg} s en los videos bajos.`
    })
  }
  if (!causasProbables.length) {
    causasProbables.push({
      eje: 'duracion_tema',
      impacto: 'medio',
      titulo: 'El ritmo y arranque son parecidos: el factor diferencial está en el tema/promesa',
      detalle: `Tanto ganadores (${g.cortesPorMinutoMedio} cortes/min, arranque ${g.inicioVozMedioSeg ?? '—'} s) como bajos (${b.cortesPorMinutoMedio} cortes/min, arranque ${b.inicioVozMedioSeg ?? '—'} s) tienen montaje similar; prioriza promesas más concretas y urgentes en los primeros 3 s.`
    })
  }

  const resumenDiagnostico = causasProbables.slice(0, 2).map((c) => `${c.titulo}: ${c.detalle}`).join(' ')

  return {
    disponible: true,
    totalAuditados: auditados.length,
    medianaVistas: Math.round(medVistas),
    metricas,
    ganadores: ganadores.map((v) => ({
      id: v.id,
      url: v.url,
      titulo: v.titulo,
      vistas: v.vistas,
      ratioVsMediana: v.ratioVsMediana,
      duracionSeg: v.duracionSeg,
      gancho0a3s: v.gancho.frase0a3s,
      arquetipoGancho: v.gancho.arquetipoGancho,
      inicioVozSeg: v.gancho.inicioVozSeg,
      cortes0a3s: v.ritmo.cortesEnPrimeros3s,
      cortesPorMinuto: v.ritmo.cortesPorMinuto,
      densidadSonoraPct: v.audio.densidadSonoraPct
    })),
    bajos: bajos.map((v) => ({
      id: v.id,
      url: v.url,
      titulo: v.titulo,
      vistas: v.vistas,
      ratioVsMediana: v.ratioVsMediana,
      duracionSeg: v.duracionSeg,
      gancho0a3s: v.gancho.frase0a3s,
      arquetipoGancho: v.gancho.arquetipoGancho,
      inicioVozSeg: v.gancho.inicioVozSeg,
      cortes0a3s: v.ritmo.cortesEnPrimeros3s,
      cortesPorMinuto: v.ritmo.cortesPorMinuto,
      densidadSonoraPct: v.audio.densidadSonoraPct
    })),
    causasProbables,
    resumenDiagnostico
  }
}
