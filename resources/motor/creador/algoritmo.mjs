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

/** Infiere una etiqueta de fórmula/arquetipo a partir de título, hook, estilo o duración. */
export function detectarFormula(item = {}) {
  if (item.formula && String(item.formula).trim()) return String(item.formula).trim()
  const texto = `${item.titulo || ''} ${item.hook || ''} ${item.descripcion || ''}`.toLowerCase()
  if (/\b(prob[eé]|intent[eé]|puse\s+a\s+prueba|reto|24\s*h|7\s*d[ií]as|en\s+vivo|experimento)\b/i.test(texto)) return 'experimento-en-vivo'
  if (/\b(no\s+hagas|deja\s+de|error|errores|por\s+qu[eé]\s+falla|est[aá]s\s+perdiendo|mentira|mito)\b/i.test(texto)) return 'contrarian-error'
  if (/\b(\d+\s+(?:herramientas|apps|trucos|pasos|cosas|formas|secretos)|top\s+\d+)\b/i.test(texto)) return 'lista-rapida'
  if (/\b(vs\.?|contra|comparativa|cu[aá]l\s+es\s+mejor|diferencia)\b/i.test(texto)) return 'comparativa-directa'
  if (/\b(c[oó]mo\s+(?:hacer|usar|crear|lograr)|tutorial|paso\s+a\s+paso|gu[ií]a)\b/i.test(texto)) return 'tutorial-practico'
  if (/\b(historia|colapso|as[ií]\s+naci[oó]|c[oó]mo\s+quebr[oó]|por\s+qu[eé]\s+desapareci[oó])\b/i.test(texto)) return 'storytelling-caso'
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

  // Detector de fatiga de fórmula:
  // 1) En los últimos 5 videos propios de TikTok: si una fórmula se repitió >= 3 veces y rindió <= 0.85x de la mediana (o cayó secuencialmente)
  const alertasFatiga = []
  const recientes = enriquecidos.slice(0, 6)
  const recientesPorFormula = new Map()
  for (const v of recientes) {
    if (!recientesPorFormula.has(v.formula)) recientesPorFormula.set(v.formula, [])
    recientesPorFormula.get(v.formula).push(v)
  }
  for (const [formula, items] of recientesPorFormula.entries()) {
    if (items.length < 3) continue
    const mediaReciente = items.reduce((s, x) => s + x.vistas, 0) / items.length
    const caidaPct = medianaVistas > 0 ? Math.round((1 - mediaReciente / medianaVistas) * 100) : 0
    const bajandoEnCadena = items.length >= 3 && items[0].vistas < items[1].vistas && items[1].vistas < items[2].vistas
    if (caidaPct >= 18 || bajandoEnCadena) {
      alertasFatiga.push({
        formula,
        repeticionesRecientes: items.length,
        caidaPct: Math.max(0, caidaPct),
        bajandoEnCadena,
        mensaje: bajandoEnCadena
          ? `No recomiendo usar la fórmula «${formula}» que has estado usando: lleva ${items.length} videos seguidos cayendo en vistas (${Math.round(items[2].vistas).toLocaleString('es')} → ${Math.round(items[1].vistas).toLocaleString('es')} → ${Math.round(items[0].vistas).toLocaleString('es')}).`
          : `No recomiendo usar la fórmula «${formula}» que has estado repitiendo: en tus últimos ${items.length} videos rindió un ${caidaPct}% por debajo de tu mediana (${medianaVistas.toLocaleString('es')} vistas).`
      })
    }
  }

  // 2) También revisar fatiga por repetición de estilo/fórmula en proyectos recientes de TRAMA
  if (Array.isArray(historialTrama) && historialTrama.length >= 3) {
    const ultimosTrama = historialTrama.slice(0, 4)
    const mismoEstilo = ultimosTrama.every((p) => p.estilo && p.estilo === ultimosTrama[0].estilo)
    if (mismoEstilo) {
      alertasFatiga.push({
        formula: `estilo:${ultimosTrama[0].estilo}`,
        repeticionesRecientes: ultimosTrama.length,
        caidaPct: 0,
        bajandoEnCadena: false,
        mensaje: `Has producido los últimos ${ultimosTrama.length} proyectos seguidos con el mismo estilo («${ultimosTrama[0].estilo}»). Conviene variar el formato o ritmo visual para evitar fatiga de audiencia.`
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
    alertasFatiga,
    duracionOptimaSeg,
    resumenEjecutivo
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

  // 0. Verificar Grafo de Memoria Anti-Repetición (evitar repetir temas, entidades o referencias ya hechas)
  if (memoriaGrafo?.bloqueaRepeticion) {
    const topDup = memoriaGrafo.coincidencias?.[0]
    recomendaciones.push({
      tipo: 'evitar_repeticion',
      prioridad: 'alta',
      titulo: `Repetición detectada en tu grafo de memoria (${memoriaGrafo.similitudMaxPct}%)`,
      detalle: topDup
        ? `Ya hiciste «${topDup.titulo}» hace ${topDup.diasAtras} días (${topDup.origen}, temas en común: ${(topDup.temasComunes || []).join(', ') || 'similares'}). Pivota hacia un ángulo distinto o hacia un territorio virgen de tu nicho${memoriaGrafo.territoriosVirgenes?.length ? ` (${memoriaGrafo.territoriosVirgenes.slice(0, 4).join(', ')})` : ''}.`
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

  // 1. Verificar fatiga de fórmula / repetición
  const fatigaCoincidente = alertasFatiga.find((a) => a.formula === formulaPropuesta || a.formula === `estilo:${estilo}`)
  if (fatigaCoincidente) {
    recomendaciones.push({
      tipo: 'evitar_formula',
      prioridad: 'alta',
      titulo: 'Fórmula desgastada en tu cuenta',
      detalle: fatigaCoincidente.mensaje
    })
  } else if (alertasFatiga.length > 0) {
    recomendaciones.push({
      tipo: 'alerta_fatiga',
      prioridad: 'media',
      titulo: 'Alerta de repetición detectada',
      detalle: alertasFatiga[0].mensaje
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

  const veredicto = memoriaGrafo?.bloqueaRepeticion
    ? 'ajustar_tema'
    : fatigaCoincidente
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
