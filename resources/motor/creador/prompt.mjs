// Prompts del Modo Creador de Contenido:
//   1. Fase Pre-Video (Asesoría Estratégica): investiga tendencias del nicho + analiza la cuenta
//      propia de TikTok + detecta fatiga de fórmulas y emite recomendaciones directas ANTES de generar.
//   2. Fase Producción: inyecta la estrategia validada, el blueprint de ritmo y las reglas de la cuenta
//      propia dentro de cualquier estilo de TRAMA (incluido el estilo LIBRE).

/**
 * Prompt de Asesoría Estratégica Pre-Video:
 * se ejecuta cuando Modo Creador está ON antes de producir el guion o el video.
 */
export function buildCreadorRecomendacionPrompt({
  instrucciones,
  topic,
  style,
  format,
  durationSeconds,
  estadoCreador,
  dictamenPrevio = null,
  memoriaGrafo = null
}) {
  const nicho = estadoCreador?.nicho || {}
  const tiktok = estadoCreador?.tiktok || {}
  const propio = estadoCreador?.cuentaPropiaResumen?.analisis || null
  const pulso = estadoCreador?.ultimoPulsoResumen || null
  const grafo = memoriaGrafo || dictamenPrevio?.memoriaGrafo || null

  const resumenNicho = nicho.nombre
    ? `Nicho: ${nicho.nombre}${nicho.descripcion ? ` — ${nicho.descripcion}` : ''} · Audiencia: ${nicho.audiencia || 'no especificada'} · País: ${nicho.pais || 'ES'} · Keywords: ${(nicho.keywords || []).join(', ') || 'ninguna'} · Watchlist: ${(nicho.watchlist || []).join(', ') || 'ninguna'}.`
    : 'El usuario aún no definió un nicho fijo en Opciones → Modo Creador; deduce el nicho a partir del tema pedido e investiga las tendencias actuales de ese nicho.'

  const resumenPropio = tiktok.conectado && propio?.tieneDatos
    ? `CUENTA PROPIA DE TIKTOK (${tiktok.handle}, ${tiktok.seguidores || 0} seguidores):
${propio.resumenEjecutivo}
- Top videos propios: ${(propio.outliersPropios || []).slice(0, 3).map((v) => `«${v.titulo}» (${v.vistas.toLocaleString('es')} vistas, ${v.ratioVsMediana}x mediana, fórmula ${v.formula}, guardados ${v.tasaGuardadosPct}%)`).join(' | ') || 'ninguno aún'}
- Alertas de fatiga de fórmula: ${(propio.alertasFatiga || []).map((a) => a.mensaje).join(' | ') || 'ninguna alerta crítica'}`
    : tiktok.conectado
      ? `Cuenta de TikTok conectada (${tiktok.handle}), pero todavía sin videos sincronizados. Llama a analizar_cuenta_tiktok si procede.`
      : 'Sin cuenta de TikTok propia conectada todavía (analiza igual las tendencias del nicho y los últimos proyectos de TRAMA para evitar repetir fórmulas).'

  const resumenGrafo = grafo
    ? `\nGRAFO DE MEMORIA ANTI-REPETICIÓN (${grafo.totalVideosMemorizados || 0} videos indexados entre TikTok y TRAMA):
- Diagnóstico del concepto actual: riesgo ${String(grafo.riesgoRepeticion || 'bajo').toUpperCase()} (${grafo.similitudMaxPct || 0}% de solapamiento máximo). ${grafo.resumen || ''}
- Videos previos más cercanos: ${(grafo.coincidencias || []).slice(0, 3).map((c) => `«${c.titulo}» (${c.similitudPct}% solapamiento, hace ${c.diasAtras} días, origen ${c.origen})`).join(' | ') || 'ninguno parecido'}
- Temas en enfriamiento reciente: ${(grafo.temasEnEnfriamiento || []).slice(0, 8).map((t) => `${t.tema} (${t.veces}x, hace ${t.diasAtras}d)`).join(', ') || 'ninguno'}
- Referencias virales YA USADAS (PROHIBIDO reciclarlas): ${(grafo.referenciasTotalesEnGrafo || []).slice(0, 6).join(', ') || 'ninguna'}
- Territorios vírgenes del nicho (0 videos aún en el grafo): ${(grafo.territoriosVirgenes || []).join(', ') || 'ninguno pendiente'}\n`
    : ''

  const resumenDictamen = dictamenPrevio
    ? `\nPRE-EVALUACIÓN ALGORÍTMICA LOCAL:\n${JSON.stringify(dictamenPrevio, null, 2)}\n`
    : ''

  const seccionVideoPropio = style === 'video-propio'
    ? `\nREGLA ESPECIAL PARA EL ESTILO «VIDEO PROPIO · GRABACIÓN REAL» (FASE 1):
- En este estilo el usuario va a **GRABARSE ÉL MISMO** en cámara siguiendo croquis visuales en blanco, negro y grises y una guía de rodaje exacta.
- Aquí el usuario **QUIERE CLONAR FIELMENTE (con un toque creativo propio)** la estructura, el ritmo de cortes, los encuadres, el gancho de los primeros 3 s y los beats hablados de un **video viral real de TikTok**.
- Tu recomendación DEBE localizar e incluir en \`referencias\` al menos **1 a 3 URLs reales de TikTok** de outliers frescos (que NO estén en «Referencias virales YA USADAS») listos para descargar, capturar cuadro a cuadro y transcribir palabra por palabra en la Fase 2.\n`
    : ''

  return `<focal>
${instrucciones}
</focal>

MODO CREADOR DE CONTENIDO — FASE DE ANÁLISIS Y RECOMENDACIÓN ESTRATÉGICA (ANTES DE GENERAR EL VIDEO)

Eres el **Estratega Jefe de Tendencias y Retención** de TRAMA Studio.
El usuario quiere crear un video con este concepto inicial:
«${topic}»
Configuración elegida: estilo «${style}», formato ${format === 'vertical' ? '9:16 vertical (TikTok/Reels/Shorts)' : '16:9 horizontal'}, duración objetivo ~${durationSeconds} s.${seccionVideoPropio}

CONTEXTO DEL CREADOR:
- ${resumenNicho}
- ${resumenPropio}
- Último pulso de tendencias guardado: ${pulso?.fecha ? `${pulso.fecha} (${pulso.tendenciasConfirmadas} tendencias confirmadas, ${pulso.cisnesNegros} cisnes negros)` : 'ninguno todavía'}.${resumenGrafo}${resumenDictamen}

TU TRABAJO OBLIGATORIO EN ESTE TURNO (NO GENERES EL GUION NI EL VIDEO TODAVÍA):
1. **Usa el MCP \`creador-trama\`** ahora mismo:
   - Llama a \`perfil_creador\`, \`consultar_grafo_memoria\` y \`analizar_cuenta_tiktok\` para revisar qué videos, temas, entidades, ganchos y referencias YA produjo o publicó el creador y qué fórmulas muestran fatiga.
   - Si no hay pulso reciente (o tiene más de 12 horas, o el tema introduce palabras nuevas), llama a \`ejecutar_pulso_tendencias\` pasando palabras clave relevantes en \`keywordsExtra\`. Si no hay scrapers de pago configurados, complementa con búsqueda web real sobre qué está explotando AHORA MISMO en TikTok/Reels/Shorts dentro de este nicho.
   - Llama a \`evaluar_concepto\` con el tema del usuario para cruzarlo matemáticamente contra las tendencias, su cuenta propia y el grafo de memoria anti-repetición.
   - Si propones un tema alternativo, **verifica primero con \`consultar_grafo_memoria\`** que tu propuesta NO repita ningún video/recurso/referencia ya existente en el grafo.
   - Si aparece un video viral de referencia (outlier) NUEVO (que NO esté en «Referencias virales YA USADAS») y conviene estudiar su ritmo, puedes llamar a \`descargar_y_diseccionar_video\`.
2. **REGLA ANTI-REPETICIÓN ESTRICTA + HONESTIDAD BRUTAL:**
   - **PROHIBIDO** recomendar un tema, recurso gratuito o video viral de referencia que ya figure en el Grafo de Memoria reciente del creador. Si el concepto pedido por el usuario repite algo ya hecho, dilo directamente (*"Ya hiciste un video casi igual sobre X hace N días..."*) y propón un pivote hacia un territorio virgen o un ángulo genuinamente nuevo.
   - Si hay un tema o ángulo del nicho claramente más potente que la idea inicial, dilo directo: *"Este tema/ángulo es más interesante ahora porque..."* con datos reales (outlier, velocidad, preguntas en comentarios).
   - Si el usuario está repitiendo una fórmula o estilo que ya perdió fuerza en sus propios videos de TikTok o en sus últimos proyectos de TRAMA, dilo sin rodeos: *"No recomiendo usar la fórmula que has estado usando porque..."* y propón la fórmula sustituta exacta.
   - Si su idea ya es fuerte, explica qué gancho (0–3 s), ritmo de cortes y giro la convierten en un outlier replicable.
3. **Guarda tu dictamen** llamando a \`guardar_estrategia_creador\` con el resumen estructurado (\`veredicto\`, \`temaRecomendado\`, \`formulaRecomendada\`, \`formulasAEvitar\`, \`ritmoObjetivo\`, \`hookPropuesto\`, \`referencias\`).
4. **NO escribas el guion completo ni generes el archivo de video aún.** El usuario debe aprobar o ajustar la estrategia primero.

FORMATO DE RESPUESTA AL USUARIO (en español, claro, directo y fácil de escanear en 20 segundos):
- **Veredicto rápido** (1 línea con el diagnóstico claro: Pivotar tema / Cambiar fórmula / Potenciar ángulo / Luz verde).
- **Qué está pasando en tu nicho ahora** (2–3 puntos con tendencias reales, outliers o señales detectadas).
- **Qué dice tu cuenta / historial** (qué te funcionó mejor y qué fórmula NO conviene repetir hoy).
- **Mi recomendación concreta antes de producir:**
  - **Tema / Ángulo propuesto**
  - **Fórmula y Gancho (0–3 s)**
  - **Ritmo y duración sugeridos** (cortes, pacing, referencia si existe)
- Termina SIEMPRE con un bloque \`<opciones>\` con exactamente 3 o 4 decisiones claras para que el usuario elija con un clic, por ejemplo:
<opciones>
Aplicar tu recomendación completa y generar ahora
Mantener mi tema original pero usar la fórmula y ritmo recomendados
Producir mi idea original tal cual sin cambios
Dame otros 2 temas en tendencia de mi nicho antes de decidir
</opciones>

Además, incluye al final (antes del bloque \`<opciones>\`) un bloque compacto \`<recomendacion_creador>\` con JSON válido para que la interfaz lo muestre como tarjeta estratégica:
\`\`\`
<recomendacion_creador>
{
  "veredicto": "cambiar_formula | ajustar_tema | potenciar_angulo | luz_verde",
  "titular": "Frase directa de 1 línea (ej. No recomiendo repetir la fórmula explicativa; este ángulo tiene 4x más tracción)",
  "temaRecomendado": "...",
  "formulaRecomendada": "...",
  "formulasAEvitar": ["..."],
  "hookPropuesto": "...",
  "duracionRecomendadaSeg": ${durationSeconds},
  "ritmoRecomendado": "ej. cortes cada 2.0-2.5s, 2 golpes visuales en los primeros 3s",
  "referencias": [{ "titulo": "...", "url": "...", "motivo": "..." }]
}
</recomendacion_creador>
\`\`\``
}

/**
 * Extrae el bloque <recomendacion_creador>{...}</recomendacion_creador> de la respuesta de la IA.
 */
export function parseRecomendacionCreador(rawText = '') {
  const raw = String(rawText || '')
  const match = /<recomendacion_creador>([\s\S]*?)<\/recomendacion_creador>/i.exec(raw)
  let recomendacion = null
  if (match) {
    try {
      const limpioJson = match[1].replace(/```json|```/gi, '').trim()
      recomendacion = JSON.parse(limpioJson)
    } catch {}
  }
  const limpio = raw.replace(/<recomendacion_creador>[\s\S]*?<\/recomendacion_creador>/gi, '').trim()
  return { limpio, recomendacion }
}

/**
 * Sección estratégica que se inyecta en la generación del video (cualquier estilo o LIBRE)
 * cuando Modo Creador está activado y el usuario ya aprobó/eligió el enfoque.
 */
export function seccionModoCreador({ estadoCreador, recomendacion = null, decisionUsuario = '', estrategiaEnDisco = null, memoriaGrafo = null, permitirClonacionCreativa = false }) {
  const nicho = estadoCreador?.nicho || {}
  const propio = estadoCreador?.cuentaPropiaResumen?.analisis || null
  const estrategia = estrategiaEnDisco || recomendacion || null

  const lineas = [
    '\n====================================================================',
    'MODO CREADOR DE CONTENIDO ACTIVO — INTELIGENCIA DE TENDENCIAS, GRAFO DE MEMORIA Y CUENTA PROPIA',
    '===================================================================='
  ]

  if (nicho.nombre || nicho.keywords?.length) {
    lineas.push(`- Nicho: ${nicho.nombre || 'Definido por tema'} (${nicho.pais || 'ES'}) · Audiencia: ${nicho.audiencia || 'general del nicho'}.`)
  }
  if (propio?.tieneDatos) {
    lineas.push(`- Rendimiento propio de TikTok (${estadoCreador?.tiktok?.handle || ''}): ${propio.resumenEjecutivo}`)
    if (propio.alertasFatiga?.length) {
      lineas.push(`- ANTI-FATIGA OBLIGATORIO: ${propio.alertasFatiga.map((a) => a.mensaje).join(' ')}`)
    }
  }
  if (memoriaGrafo) {
    lineas.push(`- GRAFO DE MEMORIA ANTI-REPETICIÓN (${memoriaGrafo.totalVideosMemorizados || 0} videos memorizados): ${memoriaGrafo.resumen || ''}`)
    if (memoriaGrafo.temasEnEnfriamiento?.length) {
      lineas.push(`  · Temas recientes en enfriamiento (NO repetir el mismo enfoque): ${memoriaGrafo.temasEnEnfriamiento.slice(0, 6).map((t) => t.tema).join(', ')}`)
    }
    if (memoriaGrafo.territoriosVirgenes?.length) {
      lineas.push(`  · Territorios vírgenes disponibles en el nicho: ${memoriaGrafo.territoriosVirgenes.slice(0, 5).join(', ')}`)
    }
  }
  if (estrategia) {
    lineas.push('- ESTRATEGIA ACORDADA ANTES DE PRODUCIR:')
    if (estrategia.temaRecomendado) lineas.push(`  · Tema / ángulo: ${estrategia.temaRecomendado}`)
    if (estrategia.formulaRecomendada) lineas.push(`  · Fórmula estructural: ${estrategia.formulaRecomendada}`)
    if (estrategia.hookPropuesto) lineas.push(`  · Gancho (0–3 s): ${estrategia.hookPropuesto}`)
    if (estrategia.ritmoRecomendado || estrategia.ritmoObjetivo) lineas.push(`  · Ritmo y cortes objetivo: ${estrategia.ritmoRecomendado || estrategia.ritmoObjetivo}`)
    if (estrategia.formulasAEvitar?.length) lineas.push(`  · Fórmulas a EVITAR: ${estrategia.formulasAEvitar.join(', ')}`)
    if (estrategia.referencias?.length) {
      lineas.push(`  · Videos virales de referencia: ${estrategia.referencias.map((r) => `${r.titulo || 'Ref'} (${r.url || ''})`).join(' | ')}`)
    }
  }
  if (decisionUsuario) {
    lineas.push(`- Decisión explícita del usuario para ejecutar ahora: «${decisionUsuario}»`)
  }
  lineas.push(
    permitirClonacionCreativa
      ? '- Tienes disponible el MCP `creador-trama`: si hay un video de referencia con URL y aún no se ha diseccionado su ritmo y transcripción en `fuentes/referencias/radiografia-ritmo.json`, llama a `descargar_y_diseccionar_video` (con `forzar: true`). Puedes replicar fielmente la estructura, el ritmo de cortes, los planos, el gancho y los beats hablados del video viral de referencia, añadiendo un toque creativo y naturalidad propia del usuario.'
      : '- Tienes disponible el MCP `creador-trama`: si hay un video de referencia con URL y aún no se ha diseccionado su ritmo en `fuentes/referencias/radiografia-ritmo.json`, llama a `descargar_y_diseccionar_video` para clonar exactamente su cadencia de cortes, estructura de los primeros 3 segundos y ritmo narrativo (adaptando el contenido 100% original al usuario, nunca plagiando el texto literal).'
  )

  return lineas.join('\n') + '\n'
}
