// Prompts del Modo Creador de Contenido:
//   1. Fase Pre-Video (Asesoría Estratégica): investiga tendencias del nicho + analiza la cuenta
//      propia de TikTok + detecta fatiga de fórmulas y emite recomendaciones directas ANTES de generar.
//   2. Fase Producción: inyecta la estrategia validada, el blueprint de ritmo y las reglas de la cuenta
//      propia dentro de cualquier estilo de TRAMA (incluido el estilo LIBRE).

/**
 * Decide si un mensaje del usuario en el Chat Director aprueba explícitamente pasar de la
 * asesoría del Modo Creador a la producción del video/guion.
 * Regla conservadora: cualquier negación, objeción, pregunta o pedido de revisar/cambiar algo
 * mantiene al chat en la fase de estrategia y NUNCA lanza la generación del video sin orden expresa.
 */
export function evaluarAprobacionCreador(texto = '', { yaAprobada = false, tieneRecomendacion = false } = {}) {
  if (yaAprobada) return { aprobada: true, saltarRecomendacion: false, motivo: 'ya_aprobada' }
  const clean = String(texto || '').trim()
  if (!clean) return { aprobada: false, saltarRecomendacion: false, motivo: 'vacio' }

  const saltarRecomendacion = /\b(?:sin\s+recomendaci[oó]n|genera(?:lo)?\s+directo|ignora(?:r)?\s+(?:la\s+)?recomendaci[oó]n)\b/i.test(clean)
  if (saltarRecomendacion) return { aprobada: true, saltarRecomendacion: true, motivo: 'saltar_recomendacion' }
  if (!tieneRecomendacion) return { aprobada: false, saltarRecomendacion: false, motivo: 'sin_recomendacion_previa' }

  const empiezaConNegacion = /^(?:no\b|nop\b|nel\b|nah\b|espera\b|aguanta\b|para\b|alto\b|det[eé]n\w*\b|todav[ií]a\s+no\b|a[uú]n\s+no\b)/i.test(clean)
  const contieneNegacionOBloqueo = /\b(?:no\s+(?:generes|hagas|produzcas|crees|empieces|arranques|lances|lo\s+hagas|me\s+gusta|me\s+convence|quiero|apruebo|sigas)|todav[ií]a\s+no|a[uú]n\s+no|antes\s+de\s+(?:decidir|generar|producir|empezar|hacer))\b/i.test(clean)
  const esPreguntaODiagnostico = /[?¿]/.test(clean)
    || /\b(?:por\s*qu[eé]|qu[eé]\s+pas[oó]|no\s+pudiste|expl[ií]ca(?:me)?|dime\s+(?:por\s*qu[eé]|qu[eé]|c[oó]mo)|tienes\s+que\s+revisar|revisa(?:r)?\s+(?:tiktok|mi\s+cuenta|el\s+[uú]ltimo|las\s+m[eé]tricas|tendencias)|verifica(?:r)?|comprueba|sincroniza(?:r)?)\b/i.test(clean)
  const pideMasOpcionesOCambio = /\b(?:otros?\s+(?:\d+|dos|tres|cuatro)?\s*(?:temas?|[aá]ngulos?|ideas?|enfoques?|opciones?)|m[aá]s\s+ideas|otra\s+opci[oó]n|dame\s+otras?|explorar\s+otros|ver\s+otros?|(?:cambia(?:r)?|ajusta(?:r)?)\s+(?:el\s+tema|la\s+idea|el\s+enfoque|el\s+gancho)|prefiero\s+otr[oa]|mejor\s+(?:otro|hazlo\s+sobre|cambia))\b/i.test(clean)

  if (empiezaConNegacion || contieneNegacionOBloqueo || esPreguntaODiagnostico || pideMasOpcionesOCambio) {
    return { aprobada: false, saltarRecomendacion: false, motivo: 'objecion_o_consulta' }
  }

  const aprobacionExplicita = (
    /\b(?:aplicar|aplica|aprobar|aprueba|apruebo|aceptar|acepta|acepto)\b[\s\S]{0,45}\b(?:recomendaci[oó]n|estrategia|enfoque|propuesta|demo|plan|idea|video|guion|gu[ií]a|ahora|generar|producir)\b/i.test(clean)
    || /\b(?:mantener\s+mi\s+tema(?:\s+original)?\s+(?:pero|con)|producir\s+mi\s+idea\s+original)\b/i.test(clean)
    || /\b(?:genera(?:r|lo|la)?|hazlo|haz\s+el\s+video|hacer\s+el\s+video|prod[uú]ce(?:lo|la)?|producir|crea(?:r|lo)?\s+(?:el\s+video|ahora)|vamos\s+con\s+(?:es[ea]|est[ea]|(?:tu|la)\s+recomendaci[oó]n)|usa(?:r)?\s+(?:es[ea]|(?:tu|la)\s+recomendaci[oó]n)|adelante|procede|aprobado|apruebo|aprobar|luz\s+verde)\b/i.test(clean)
    || /^(?:s[ií]\b|dale\b|va\b|vale\b|ok\b|okay\b|okey\b|listo\b|perfecto\b|genial\b|de\s+acuerdo\b|me\s+parece\s+bien\b|me\s+gusta\b|empieza\b|empezar\b|arranca\b|arrancar\b)/i.test(clean)
  )

  return {
    aprobada: aprobacionExplicita,
    saltarRecomendacion: false,
    motivo: aprobacionExplicita ? 'aprobacion_explicita' : 'sin_aprobacion_explicita'
  }
}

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
  cuentaYouTube = null,
  dictamenPrevio = null,
  memoriaGrafo = null,
  memoriaContexto = '',
  recomendacionPrevia = null,
  mensajeSeguimiento = ''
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
- Fórmulas ganadoras en racha (siguen funcionando): ${(propio.formulasEnRacha || []).map((f) => `${f.formula} (${f.ratioReciente}x mediana, ${f.repeticionesRecientes} usos recientes${f.sugerirExperimento ? ' · conviene intercalar mejora/experimento' : ''})`).join(' | ') || 'ninguna en racha'}
- Alertas de fatiga / caída real: ${(propio.alertasFatiga || []).map((a) => a.mensaje).join(' | ') || 'ninguna alerta crítica'}`
    : tiktok.conectado
      ? `Cuenta de TikTok conectada (${tiktok.handle}), pero todavía sin videos sincronizados. Llama a analizar_cuenta_tiktok si procede.`
      : 'Sin cuenta de TikTok propia conectada todavía (analiza igual las tendencias del nicho y los últimos proyectos de TRAMA para elegir la mejor fórmula y buscar mejora continua).'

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

  const seccionSeguimiento = recomendacionPrevia && mensajeSeguimiento
    ? `\n====================================================================
SEGUIMIENTO DE ESTRATEGIA (EL USUARIO NO APROBÓ PRODUCIR EL VIDEO TODAVÍA)
====================================================================
Ya presentaste una recomendación previa para el concepto original («${recomendacionPrevia.conceptoOriginal || topic}»):
${JSON.stringify({
  veredicto: recomendacionPrevia.veredicto,
  titular: recomendacionPrevia.titular,
  temaRecomendado: recomendacionPrevia.temaRecomendado,
  formulaRecomendada: recomendacionPrevia.formulaRecomendada,
  hookPropuesto: recomendacionPrevia.hookPropuesto
}, null, 2)}

RESPUESTA / PREGUNTA / OBJECIÓN ACTUAL DEL USUARIO:
«${mensajeSeguimiento}»

REGLAS OBLIGATORIAS PARA ESTE TURNO DE SEGUIMIENTO:
- El usuario **NO** te ordenó generar el video ni el guion todavía. **PROHIBIDO** crear scripts de render, generar MP4 o empezar la producción.
- Responde PRIMERO y de forma directa, honesta y concreta a lo que el usuario acaba de preguntar, corregir o pedir (por ejemplo: si pidió revisar TikTok, llama ahora a \`analizar_cuenta_tiktok\` con \`sincronizar: true\` si hace falta y \`ejecutar_pulso_tendencias\`, y muestra datos reales verificados).
- Después, actualiza o reafirma tu recomendación estratégica en base a lo revisado y vuelve a pedir su visto bueno explícito con \`<opciones>\` antes de producir.\n`
    : ''

  const resumenYouTube = (() => {
    if (!cuentaYouTube?.videos?.length) return ''
    const ch = cuentaYouTube.canal || {}
    const ana = cuentaYouTube.analisis || {}
    const esHorizontal = format === 'horizontal'
    const grupo = esHorizontal ? ana.largos : ana.shorts
    const etiqueta = esHorizontal ? 'YouTube Largo (16:9)' : 'YouTube Shorts (9:16)'
    const lineas = [
      `\nCANAL PROPIO DE YOUTUBE (${ch.titulo || 'YouTube'}${ch.handle ? ` · ${ch.handle}` : ''}, ${ch.suscriptores || 0} suscriptores):`,
      esHorizontal
        ? '- Enfoque de formato 16:9: prioriza las métricas y retención de **YouTube Largo** (no apliques reglas de duración de Shorts/TikTok de 25 s a un video largo).'
        : '- Enfoque cruzado 9:16: cruza **TikTok + YouTube Shorts** para validar qué temas, ganchos y fórmulas rinden mejor en ambas plataformas.'
    ]
    if (grupo) {
      lineas.push(`- ${etiqueta}: ${grupo.totalVideos} videos · mediana ${Number(grupo.medianaVistas || 0).toLocaleString('es')} vistas · % medio visto ${grupo.porcentajeMedioVisto != null ? `${grupo.porcentajeMedioVisto}%` : 'n/d'} · +${grupo.suscriptoresGanados || 0} suscriptores.`)
      if (grupo.topVideos?.length) {
        lineas.push(`- Top ${etiqueta}: ${grupo.topVideos.slice(0, 3).map((v) => `«${v.titulo}» (${Number(v.vistas || 0).toLocaleString('es')} vistas${v.porcentajeMedioVisto != null ? `, ${v.porcentajeMedioVisto}% visto` : ''}${v.suscriptoresGanados ? `, +${v.suscriptoresGanados} subs` : ''})`).join(' | ')}`)
      }
    }
    if (cuentaYouTube.terminosBusqueda28d?.length) {
      lineas.push(`- Búsquedas en YouTube (28d): ${cuentaYouTube.terminosBusqueda28d.slice(0, 5).map((b) => `«${b.termino}» (${b.vistas})`).join(', ')}`)
    }
    return `${lineas.join('\n')}\n`
  })()

  const seccionMemoria = `${memoriaContexto ? `\n${memoriaContexto.trim()}\n` : ''}${estadoCreador?.bloqueAprendizaje || ''}`

  return `<focal>
${instrucciones}
</focal>

MODO CREADOR DE CONTENIDO — FASE DE ANÁLISIS Y RECOMENDACIÓN ESTRATÉGICA (ANTES DE GENERAR EL VIDEO)

Eres el **Estratega Jefe de Tendencias y Retención** de TRAMA Studio.
El usuario quiere crear un video con este concepto inicial:
«${recomendacionPrevia?.conceptoOriginal || topic}»
Configuración elegida: estilo «${style}», formato ${format === 'vertical' ? '9:16 vertical (TikTok/Reels/Shorts)' : '16:9 horizontal'}, duración objetivo ~${durationSeconds} s.${seccionVideoPropio}${seccionSeguimiento}

CONTEXTO DEL CREADOR:
- ${resumenNicho}
- ${resumenPropio}${resumenYouTube}
- Último pulso de tendencias guardado: ${pulso?.fecha ? `${pulso.fecha} (${pulso.tendenciasConfirmadas} tendencias confirmadas, ${pulso.cisnesNegros} cisnes negros)` : 'ninguno todavía'}.${seccionMemoria}${resumenGrafo}${resumenDictamen}

TU TRABAJO OBLIGATORIO EN ESTE TURNO (NO GENERES EL GUION NI EL VIDEO TODAVÍA):
1. **Usa el MCP \`creador-trama\`** ahora mismo:
   - Llama a \`perfil_creador\`, \`consultar_grafo_memoria\`, \`analizar_cuenta_tiktok\` (pasa \`sincronizar: true\` si la última sincronización tiene más de 6 horas), \`analizar_canal_youtube\` (si YouTube está conectado) y \`auditar_ganchos_propios\` (usa caché por video, así que es rápido) para conocer los **ganchos hablados reales (0–3 s)**, arranque de voz y ritmo de tus mejores videos frente a los más flojos y diagnosticar si el cuello de botella está en el gancho, el ritmo, el audio o el tema.
   - **Búsqueda global en todo TikTok + auto-gestión de watchlist:** además de \`ejecutar_pulso_tendencias\`, usa búsqueda web en vivo (\`WebSearch\` / \`search_web\`) para explorar **todo TikTok** en tu nicho (nuevos creadores virales, hashtags y videos recientes fuera de tu watchlist actual). Cuando descubras nuevos creadores reales de TikTok relevantes en este nicho (o detectes cuentas rotas/inactivas), **llama a \`gestionar_watchlist\`** para añadirlos y limpiar automáticamente la lista — TRAMA valida cada cuenta con \`yt-dlp\`, protege siempre los creadores fijados manualmente por el usuario y los referentes más grandes del nicho (\`watchlistFijos\`), y te devuelve sus top videos al instante.
   - Llama a \`evaluar_concepto\` con el tema del usuario para cruzarlo matemáticamente contra las tendencias, su cuenta propia y el grafo de memoria anti-repetición.
   - Si propones un tema alternativo, **verifica primero con \`consultar_grafo_memoria\`** que tu propuesta NO repita ningún video/recurso/referencia ya existente en el grafo.
   - **Descarga y disección visual + transcripción obligatoria del mejor video de referencia:** si \`ejecutar_pulso_tendencias\` (o tu búsqueda) devuelve al menos un video viral de TikTok (outlier) NUEVO que NO esté en «Referencias virales YA USADAS», **llama SIEMPRE a \`descargar_y_diseccionar_video\` (con \`forzar: true\`)** sobre el video de referencia más relevante para descargar el MP4 completo, obtener su **gancho hablado literal (0–3 s)** (\`gancho.frase0a3s\`, \`arquetipoGancho\`, \`inicioVozSeg\`), cortes/ritmo/transcripción y hoja de capturas; **inspecciona visualmente esas capturas** para decirle al usuario con precisión **qué gancho literal usa y qué elementos exactos conviene clonar** (primeros 3 s, encuadre, ritmo de cortes, recursos visuales o remate).
2. **DECISIONES DEL LABORATORIO (RETROALIMENTACIÓN VIVA) + CANDADO DE NICHO + REPETICIÓN INTELIGENTE:**
   - **DECISIONES DEL LABORATORIO (SE RESPETAN Y SE AUDITAN CON DATOS REALES):** Si arriba o en \`consultar_grafo_memoria\` aparecen \`Decisiones del creador (Laboratorio)\` vigentes (o notas manuales del creador en la bóveda), **tienen prioridad** sobre tendencias generales, estrategias pasadas del Modo Creador o la duración por defecto del formulario mientras sigan en curso (salvo que el usuario pida ignorarlas en este mensaje). Ajusta tema, fórmula, duración (\`duracionRecomendadaSeg\`), palabras, arranque \`0:00\` y uso de personaje/voz a esas decisiones. **Nunca** confundas estrategias anteriores guardadas en \`perfil_creador\` con decisiones del Laboratorio.
   - **CUÁNDO DESCARTAR O EVOLUCIONAR UNA DECISIÓN DEL LABORATORIO (NO QUEDARSE ATASCADO):** Las decisiones del Laboratorio son hipótesis medibles, no dogmas eternos. Cruza siempre su fecha (\`desde YYYY-MM-DD\`) y su criterio de éxito contra los videos publicados después de esa fecha y sus métricas reales:
     * **Si sigue en prueba** (aún faltan videos del lote o está mejorando hacia la meta): **aplícala fielmente** e indica en qué punto del ciclo vas (ej. video 1 de 5).
     * **Si ya cumplió su ciclo, ya alcanzó la meta o tras probarla NO mejora las métricas:** **no la repitas en piloto automático ni la ignores en silencio**. Señálalo explícitamente con datos (*"La decisión del Laboratorio ya cumplió sus N videos / ya superó la meta / no movió la retención porque..."*), propón **retirarla en el Laboratorio** y avanzar a un formato/tema nuevo más ambicioso, y ofrece ambas vías en \`<opciones>\` (mantener la regla vs. graduarla y pasar a lo nuevo).
   - **CANDADO ESTRICTO DE NICHO (NO NEGOCIABLE):** Todo tema o ángulo que propongas DEBE pertenecer de lleno al nicho configurado del creador (\`${nicho.nombre || 'el nicho del usuario'}\`, keywords: \`${(nicho.keywords || []).join(', ') || 'las del pedido'}\`, audiencia: \`${nicho.audiencia || 'su audiencia objetivo'}\`). **PROHIBIDO** salirse del nicho (por ejemplo inventar trucos de ofimática/Excel genérico, cocina o temas ajenos en un canal de programación, software, IA, nube y ciberseguridad) solo para conseguir "0 % de solapamiento".
   - **TEMAS Y REFERENCIAS (guía flexible, NO prohibición rígida):** Evitar repetición es una medida orientativa para no copiar en piloto automático, **NO un bloqueo obligatorio**. **SÍ puedes repetir o retomar un tema (o una referencia) si hay una lógica estratégica clara detrás**: por ejemplo, una parte 2 o actualización de un tema que rindió bien, un relanzamiento con gancho y prueba visual mucho más potentes, o un ángulo complementario. Si no aporta nada nuevo, entonces sí pivota a otro subtema o territorio virgen **DENTRO del mismo nicho**.
   - **USO JUSTIFICADO DE CREADORES DE REFERENCIA:**
     * **SÍ puedes repetir creadores** de la watchlist que ya tienen una fórmula ganadora probada, siempre que **justifiques explícitamente la lógica detrás**: por qué ese creador y ese video concretos merecen usarse hoy (ratio outlier, gancho 0–3 s, ritmo o encuadre a clonar) en vez de elegirlo por pura inercia.
     * Revisa \`creadoresReferenciaRecientes\` en el grafo de memoria para saber a quién vienes usando y, cuando haya otros creadores de la watchlist o de búsqueda web en vivo con mejores outliers del nicho, incorpóralos también.
   - **FÓRMULAS (explotar lo que funciona hasta que deje de funcionar, buscando siempre mejora):**
     * **Si una fórmula ESTÁ FUNCIONANDO bien** en la cuenta (rinde sobre la mediana y no está cayendo): **NO prohíbas repetirla**. Al contrario, recomiéndale **exprimir esa fórmula ganadora mientras siga rindiendo**, pero **metiendo siempre al menos una mejora concreta** (gancho más afilado, prueba visual más potente, mejor ritmo o un giro nuevo) en vez de copiarla en piloto automático.
     * **No repetir indefinidamente sin evolucionar:** si una fórmula ya lleva 3–4+ videos seguidos en racha, propón además de vez en cuando (~1 de cada 4 videos) **probar una evolución o fórmula más ambiciosa** buscando un techo todavía mejor antes de que la actual se agote.
     * **Corte rápido cuando deja de funcionar:** si los datos muestran que una fórmula empezó a caer o perdió fuerza en sus últimos videos (caída en cadena o bajo la mediana), ahí SÍ dilo sin rodeos (*"Esta fórmula ya dejó de funcionar porque..."*) y pivota a una fórmula sustituta.
   - Si hay un tema o ángulo del nicho claramente más potente que la idea inicial, dilo directo: *"Este tema/ángulo es más interesante ahora porque..."* con datos reales (outlier, velocidad, preguntas en comentarios).
   - Si su idea ya es fuerte, explica qué gancho (0–3 s), ritmo de cortes y mejora concreta la convierten en un outlier replicable.
   - **1 VIDEO CORTO = 1 SOLA TESIS (PROHIBIDO TEMAS FRANKENSTEIN):** en videos de ≤ 60 s propón **UN solo tema y UNA sola explicación principal** (por ejemplo: explicar qué es CUDA y cómo explica el rebote de NVIDIA, SIN meter además otra arquitectura de hardware nueva al final). **PROHIBIDO** apilar con «+» varios conceptos técnicos independientes en \`temaRecomendado\` (si hay otro ángulo fuerte, guárdalo para un segundo video aparte). Además, el \`hookPropuesto\` debe ser **100% coherente** (jamás afirmes una causa «porque X» y enseguida la niegues sin puente «y no es por...» en la misma frase).
3. **Guarda tu dictamen** llamando a \`guardar_estrategia_creador\` con el resumen estructurado (\`veredicto\`, \`temaRecomendado\`, \`formulaRecomendada\`, \`formulasAEvitar\`, \`ritmoObjetivo\`, \`hookPropuesto\`, \`referencias\`).
4. **NO escribas el guion completo ni generes el archivo de video aún.** El usuario debe aprobar o ajustar la estrategia primero.

FORMATO DE RESPUESTA AL USUARIO (en español, claro, directo y fácil de escanear en 20 segundos):
- **Veredicto rápido** (1 línea con el diagnóstico claro: Pivotar tema / Cambiar fórmula / Potenciar ángulo / Luz verde).
- **Qué está pasando en tu nicho ahora** (2–3 puntos con tendencias reales, outliers o señales detectadas **dentro del nicho configurado**). **OBLIGATORIO:** siempre que \`ejecutar_pulso_tendencias\` devuelva videos/outliers de TikTok con URL real, muéstralos con **enlaces Markdown clicables** (\`[@autor · Título breve (vistas · ratio×)](https://www.tiktok.com/@.../video/...)\`) y, para el video viral diseccionado, cita su **gancho hablado literal (0–3 s)**, su ritmo de cortes, **por qué elegiste justificadamente a ese creador/video** (métrica/fórmula que lo hace superior hoy) y **qué clonar exactamente**.
- **Qué dice tu cuenta / auditoría de ganchos propios** (qué ganchos hablados reales de tus mejores videos funcionaron vs. qué falló en tus videos más flojos —gancho, arranque de voz, cortes/min o tema— incluyendo enlaces clicables a tus videos clave de TikTok).
- **Mi recomendación concreta antes de producir:**
  - **Tema / Ángulo propuesto**
  - **Fórmula y Gancho (0–3 s)**
  - **Ritmo y duración sugeridos** (cortes, pacing, referencia clicable si existe)
- Termina SIEMPRE con un bloque \`<opciones>\` con exactamente 3 o 4 decisiones claras para que el usuario elija con un clic, por ejemplo:
<opciones>
Aplicar tu recomendación completa y generar ahora
Mantener mi tema original pero usar la fórmula y ritmo recomendados
Producir mi idea original tal cual sin cambios
Dame otros 2 temas en tendencia de mi nicho antes de decidir
</opciones>

Además, incluye al final (antes del bloque \`<opciones>\`) un bloque compacto \`<recomendacion_creador>\` con JSON válido para que la interfaz lo muestre como tarjeta estratégica (en \`referencias\` incluye **siempre** las URLs reales de los 1–3 videos de TikTok más relevantes del pulso/watchlist, no solo documentación web):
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
    if (propio.formulasEnRacha?.length) {
      lineas.push(`- FÓRMULA GANADORA ACTIVA (explotar hasta que deje de funcionar, siempre metiendo una mejora concreta): ${propio.formulasEnRacha.map((f) => f.mensaje).join(' ')}`)
    }
    const fatigasReales = (propio.alertasFatiga || []).filter((a) => a.caidaReal !== false)
    if (fatigasReales.length) {
      lineas.push(`- ANTI-FATIGA OBLIGATORIO (fórmula en caída real): ${fatigasReales.map((a) => a.mensaje).join(' ')}`)
    }
  }
  if (estadoCreador?.bloqueAprendizaje) lineas.push(estadoCreador.bloqueAprendizaje.trim())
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
  lineas.push('- REGLA DE FOCO NARRATIVO (OBLIGATORIA): este video desarrolla UNA sola tesis de principio a fin (sin apilar subtemas o productos secundarios desconectados), con puente causal explícito entre la noticia y la explicación, y definiendo en lenguaje sencillo cualquier sigla técnica la primera vez que aparece.')
  lineas.push(
    permitirClonacionCreativa
      ? '- Tienes disponible el MCP `creador-trama`: si hay un video de referencia con URL y aún no se ha diseccionado su ritmo y transcripción en `fuentes/referencias/radiografia-ritmo.json`, llama a `descargar_y_diseccionar_video` (con `forzar: true`). Puedes replicar fielmente la estructura, el ritmo de cortes, los planos, el gancho y los beats hablados del video viral de referencia, añadiendo un toque creativo y naturalidad propia del usuario.'
      : '- Tienes disponible el MCP `creador-trama`: si hay un video de referencia con URL y aún no se ha diseccionado su ritmo en `fuentes/referencias/radiografia-ritmo.json`, llama a `descargar_y_diseccionar_video` para clonar exactamente su cadencia de cortes, estructura de los primeros 3 segundos y ritmo narrativo (adaptando el contenido 100% original al usuario, nunca plagiando el texto literal).'
  )

  return lineas.join('\n') + '\n'
}
