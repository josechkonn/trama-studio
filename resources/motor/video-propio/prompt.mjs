/**
 * Prompts de las 5 Fases del estilo audiovisual «Video Propio · Grabación Real».
 *
 *   - Fases 2 y 3 (buildVideoPropioFaseRodajePrompt):
 *       Disecciona un video viral de referencia (capturas + transcripción exacta) y genera
 *       croquis monocromáticos (blanco/gris/negro) + guía de rodaje exacta, pausando para que
 *       el usuario grabe y suba su video real.
 *   - Fases 4 y 5 (buildVideoPropioFaseEdicionPrompt):
 *       Toma la grabación real del usuario (con Modo Creador ON siguiendo croquis/viral, o con
 *       Modo Creador OFF directo desde lo que dice el video del usuario), limpia la voz a nivel
 *       micrófono de estudio, descarga imágenes/recursos, graba pantalla si hace falta, edita con
 *       ritmo dinámico, audita movimiento/audio/cuadros y entrega el MP4 final.
 */
import { join } from 'node:path'

function bloqueMarca(marca) {
  return marca && (marca.nombre || marca.habla || marca.colores || marca.paleta)
    ? `\nIDENTIDAD DE MARCA DEL USUARIO:\n- Canal/Marca: ${marca.nombre || 'Personal'} · Tono/habla: ${marca.habla || 'Español natural'}${marca.colores || marca.paleta ? ` · Colores: ${JSON.stringify(marca.colores || marca.paleta)}` : ''}\n`
    : ''
}

function bloqueSteer(steeredNotes = []) {
  return steeredNotes.length
    ? `\nINDICACIONES ENVIADAS EN MITAD DEL TURNO (PRIORIDAD MÁXIMA):\n${steeredNotes.map((s) => `- ${s}`).join('\n')}\n`
    : ''
}

export function buildVideoPropioFaseRodajePrompt({
  instrucciones = '',
  topic = '',
  format = 'vertical',
  durationSeconds = 60,
  cwd,
  motorDir,
  skillPath,
  modoCreadorActivo = false,
  modoCreadorSeccion = '',
  referenciaUrls = [],
  marca = null,
  steeredNotes = [],
  incluirEjemploVoz = false
}) {
  const vertical = format !== 'horizontal'
  const croquisScript = join(motorDir, 'video-propio', 'croquis.mjs')
  const buscarScript = join(motorDir, '..', 'skills', 'video-flujo', 'scripts', 'buscar-recursos.mjs')
  const refsTexto = referenciaUrls.length
    ? `URLs de referencia detectadas:\n${referenciaUrls.map((u) => `- ${u}`).join('\n')}`
    : 'Si el tema o estrategia del Modo Creador sugiere un video viral de TikTok sin enlace directo aún, búscale una URL real o disecciona el primero disponible.'

  return `<focal>
${instrucciones}
</focal>

====================================================================
ESTILO AUDIOVISUAL: VIDEO PROPIO · FASES 2 Y 3 (DISECCIÓN VIRAL + CROQUIS B/N + GUÍA DE RODAJE)
====================================================================
Lee primero la skill oficial: "${skillPath}".
Estás preparando el **guion de rodaje y croquis visuales en blanco, negro y grises** para que EL PROPIO USUARIO se grabe en cámara (y/o audio).

PEDIDO DEL USUARIO:
«${topic}»
Formato: ${vertical ? '9:16 vertical (1080×1920)' : '16:9 horizontal (1920×1080)'} · Duración objetivo: ~${durationSeconds} s.
Carpeta del proyecto: "${cwd}"
${bloqueSteer(steeredNotes)}${modoCreadorSeccion}${bloqueMarca(marca)}
ESTADO DE MODO CREADOR: ${modoCreadorActivo ? 'ACTIVADO (clona fielmente la estructura, ritmo, planos y beats del viral seleccionado, con un toque creativo personal).' : 'DESACTIVADO (respeta exactamente la idea o referencia pedida por el usuario sin inventar otro tema).'}

TAREAS OBLIGATORIAS EN ESTE TURNO (FASES 2 Y 3):
1. **FASE 2 · DISECCIÓN DEL VIDEO VIRAL (SI HAY URL DE TIKTOK / REEL / SHORT):**
   - ${refsTexto}
   - Llama obligatoriamente a \`descargar_y_diseccionar_video\` (con \`forzar: true\`) del MCP \`creador-trama\` sobre el enlace viral principal.
   - Esta herramienta descarga el video sin marca de agua, extrae hasta 16 capturas en \`fuentes/referencias/analisis/\`, genera \`hoja-referencia.jpg\` y transcribe palabra por palabra en \`fuentes/referencias/transcripcion.txt\` + \`radiografia-ritmo.json\`.
   - **INSPECCIONA VISUALMENTE** \`fuentes/referencias/analisis/hoja-referencia.jpg\` (con tu herramienta de lectura de imágenes) y lee \`transcripcion.txt\` para copiar con precisión (añadiendo un toque creativo natural del usuario):
     * Qué dice exactamente en los primeros 3 segundos (gancho).
     * Cada cambio de plano, ángulo, gesto y ritmo de cortes por minuto.
     * Qué textos, imágenes o grabaciones de pantalla aparecen encima en cada tramo.

2. **FASE 3 · DISEÑO DE CROQUIS MONOCROMÁTICOS (SOLO BLANCOS, GRISES Y NEGROS):**
   - Escribe el archivo \`guiones/croquis.json\` dentro de "${cwd}" con este esquema exacto:
     \`\`\`json
     {
       "titulo": "Título corto del video",
       "formato": "${vertical ? 'vertical' : 'horizontal'}",
       "referenciaViral": { "url": "...", "cortesPorMinuto": 24, "notas": "..." },
       "guiaGeneral": {
         "iluminacion": "Luz principal frontal/45° suave, sin contraluz",
         "encuadre": "Cámara a la altura de los ojos, aire sobre la cabeza para subtítulos/overlays",
         "ritmo": "Habla con energía y pausas cortas; cambiaremos de plano o meteremos zoom/B-roll cada 2.5 s"
       },
       "escenas": [
         {
           "numero": 1,
           "nombre": "Gancho (0–3 s)",
           "duracionSeg": 2.5,
           "plano": "primer-plano | plano-medio | plano-americano | plano-general | cenital | sobre-hombro | pantalla-dividida | solo-pantalla | broll-lleno",
           "movimientoCamara": "fija | push-in | zoom-rapido | paneo-izq | paneo-der | handheld",
           "sujeto": { "posicion": "centro | izquierda | derecha | abajo | ninguno", "gesto": "senalar-arriba | senalar-frente | manos-abiertas | sostener-objeto | escribir-pc | sorpresa | neutro" },
           "overlays": [{ "tipo": "imagen | pantalla | texto | flecha", "posicion": "arriba | centro | abajo | esquina-der | esquina-izq", "etiqueta": "Qué se pondrá en edición aquí" }],
           "emocion": "Emoción e intensidad vocal exacta (ej. 'Energía alta · gancho intrigante', 'Cercano · explicativo ágil', 'Suspenso · pausa dramática', 'Remate seguro · entusiasmo')",
           "queDecir": "Frase exacta que el usuario debe decir a cámara (natural y lista para leerse en voz alta)",
           "queHacer": "Indicaciones físicas concretas: mirada, gesto, objeto, tono",
           "enEdicion": "Qué recursos (imágenes/capturas/grabación de pantalla) se agregarán encima en Fase 4"
         }
       ]
     }
     \`\`\`
   - Ejecuta el generador de croquis monocromáticos:
     \`node "${croquisScript}" "guiones/croquis.json" "croquis" --formato ${vertical ? 'vertical' : 'horizontal'}\`
   - Esto crea \`croquis/escena-01.png\`, \`croquis/escena-02.png\`, etc., y la hoja completa \`croquis/storyboard.png\` **estrictamente en blancos, grises y negros**.
   - **ABRE Y MIRA \`croquis/storyboard.png\`** para comprobar que cada escena es clarísima, no tapa las zonas de overlay y guía perfectamente al usuario.
   - Guarda también un resumen legible en \`guiones/guion.md\`. (Si necesitas buscar ejemplos de qué imágenes o webs usaremos luego, puedes anotarlo, aunque la descarga pesada se hace en Fase 4; \`buscar-recursos.mjs\` está en \`${buscarScript}\`).

3. **PROHIBICIONES ESTRICTAS EN ESTA FASE:**
   - **NO** sintetices voz con IA a mano (el audio final será la voz real del usuario cuando grabe${incluirEjemploVoz ? '; además, al terminar este turno TRAMA Studio generará y partirá automáticamente una locución guía de ejemplo por escena a partir de tus campos «queDecir» y «emocion», así que escríbelos naturales y expresivos' : ''}).
   - **NO** renderices ni entregues todavía un video final MP4.
   - Debes **DETENERTE aquí** pidiendo al usuario que grabe su video (y opcionalmente un audio aparte si usa otro micrófono) siguiendo los croquis y la guía.

FORMATO DE RESPUESTA AL USUARIO (en español, muy visual y accionable):
- Muestra brevemente qué aprendiste del video viral (si hubo referencia) y el plan de rodaje general (encuadre, luz, tono).
- Presenta la tabla o lista de escenas con **Qué decir** y **Qué hacer en cámara** (y referencia a cada croquis \`Escena 1\`, \`Escena 2\`...).
- Indica claramente: **"Cuando termines de grabar, adjunta aquí tu video (MP4/MOV) —y si grabaste voz aparte, también el audio— para pasar a la Fase 4 de edición profesional."**
- Incluye al final el bloque JSON compacto \`<guia_rodaje>\`:
\`\`\`
<guia_rodaje>
{
  "titulo": "...",
  "formato": "${vertical ? 'vertical' : 'horizontal'}",
  "duracionEstimadaSeg": ${durationSeconds},
  "storyboardPath": "${join(cwd, 'croquis', 'storyboard.png')}",
  "croquisJsonPath": "${join(cwd, 'guiones', 'croquis.json')}"
}
</guia_rodaje>
\`\`\`
- Termina con \`<opciones>\`:
<opciones>
Ya subí mi grabación, edita el video ahora (Fase 4)
Ajustar algunas frases o planos de los croquis
Probar con otro video viral de referencia
</opciones>`
}

export function buildVideoPropioFaseEdicionPrompt({
  instrucciones = '',
  topic = '',
  format = 'vertical',
  durationSeconds = 60,
  cwd,
  motorDir,
  runtimeRoot = '',
  pythonBin = 'python3',
  ffmpegBin = 'ffmpeg',
  ffprobeBin = 'ffprobe',
  grabaciones = [],
  croquisActual = null,
  modoCreadorActivo = false,
  modoCreadorSeccion = '',
  tieneNavegadorMcp = false,
  tieneSonidoMcp = false,
  tieneCreadorMcp = false,
  marca = null,
  steeredNotes = [],
  iteracionPrevio = null
}) {
  const vertical = format !== 'horizontal'
  const ancho = vertical ? 1080 : 1920
  const alto = vertical ? 1920 : 1080
  const skillPath = join(motorDir, '..', 'skills', 'video-propio', 'SKILL.md')
  const limpiarVozScript = join(motorDir, 'video-propio', 'limpiar-voz.mjs')
  const sincronizarScript = join(motorDir, 'video-propio', 'sincronizar.mjs')
  const comprobarScript = join(motorDir, 'video-propio', 'comprobar-video-propio.mjs')
  const montajeScript = join(motorDir, 'video-propio', 'montaje.mjs')
  const buscarScript = join(motorDir, '..', 'skills', 'video-flujo', 'scripts', 'buscar-recursos.mjs')
  const procesosDir = join(motorDir, '..', 'python', 'procesos')

  const salidaDir = join(cwd, 'propio-salida')
  const videoSalida = join(salidaDir, 'video.mp4')
  const portadaSalida = join(salidaDir, 'portada.png')
  const resultadoJson = join(salidaDir, 'resultado.json')

  const clipsVideo = grabaciones.filter((g) => (g.kind || 'video') === 'video')
  const audiosExternos = grabaciones.filter((g) => g.kind === 'audio')
  const requiereSincroMulti = clipsVideo.length > 1 || (clipsVideo.length >= 1 && audiosExternos.length >= 1)

  const bloqueGrabaciones = grabaciones.length
    ? [
        `Resumen detectado: ${clipsVideo.length} clip(s) de video · ${audiosExternos.length} archivo(s) de audio externo de PC.`,
        ...grabaciones.map((g, idx) => [
          `${idx + 1}. Archivo: "${g.path}" (tipo: ${g.kind || 'video'})`,
          g.width && g.height ? `   · Resolución: ${g.width}×${g.height} · FPS: ${g.fps || '?'} · Duración: ${g.duration || '?'} s` : `   · Duración: ${g.duration || '?'} s`,
          g.framesPreview?.length ? `   · Capturas de la grabación del usuario para revisar visualmente: ${g.framesPreview.join(', ')}` : '',
          g.transcripcionTexto ? `   · Lo que dice el usuario en esta grabación:\n${g.transcripcionTexto}` : ''
        ].filter(Boolean).join('\n'))
      ].join('\n\n')
    : '(No se listaron metadatos previos; inspecciona `fuentes/grabaciones/` y `fuentes/adjuntos/` dentro del proyecto.)'

  const bloqueCroquis = croquisActual
    ? `\nCROQUIS Y GUION DE RODAJE PREVIOS (FASE 3):\n- Archivo: "${join(cwd, 'guiones', 'croquis.json')}"\n- Escenas planeadas (${croquisActual.escenas?.length || 0}):\n${(croquisActual.escenas || []).map((e) => `  · Escena ${e.numero} (${e.nombre}, ${e.plano}): decir «${e.queDecir}» · en edición: ${e.enEdicion}`).join('\n')}\n`
    : `\nMODO DIRECTO SIN CROQUIS PREVIOS (Modo Creador OFF):\n- **REGLA OBLIGATORIA:** NO inventes un tema ni un guion paralelo distinto. Toma el guion, la estructura de temas, los recursos visuales y las grabaciones de pantalla **directamente de lo que el usuario dice y pide en SU grabación real**.\n`

  const iteracionBlock = iteracionPrevio?.videoPath
    ? `\n====================================================================
MODO ITERACIÓN QUIRÚRGICA SOBRE VIDEO PROPIO EXISTENTE (RÁPIDO)
====================================================================
- Video anterior: "${iteracionPrevio.videoPath}" (revisión ${iteracionPrevio.revision || 1})
- Pedido de ajuste del usuario: «${topic}»
- **NO vuelvas a ejecutar** \`sincronizar.mjs\`, \`limpiar-voz.mjs\` ni la transcripción Whisper si ya existen \`edicion/master-camara-30fps.mp4\`, \`edicion/master-voz-estudio.wav\` (o \`audio/voz-estudio.wav\`) y \`edicion/palabras.json\`, salvo que el usuario haya subido una grabación nueva o pida cambiar la voz/sincronización.
- **Edita ÚNICAMENTE los tramos afectados en \`edicion/plan-montaje.json\`** dejando intactos el resto de los tramos: \`montaje.mjs\` ahora tiene **render incremental con caché por tramo** (reutiliza cámara 30 fps, voz cortada y todos los tramos intactos sin re-renderizarlos, y los une con \`-c copy\` sin pérdida de calidad).
- Ejecuta \`node "${montajeScript}" "${cwd}" --validar\` y luego \`node "${montajeScript}" "${cwd}"${runtimeRoot ? ` --runtime "${runtimeRoot}"` : ''}\`, y entrega el nuevo MP4 en "${videoSalida}".\n`
    : ''

  const mcps = [
    '- MCP `archivos-pc`: acceso local a archivos si hace falta.',
    tieneNavegadorMcp ? '- MCP `navegador-trama`: OBLIGATORIO si la grabación menciona o muestra una página web, app, repositorio o herramienta para grabar pantalla real con cursor y clics.' : '',
    tieneSonidoMcp ? '- MCP `sonido-trama`: buscar y descargar música de fondo y efectos reales sin copyright (Openverse: Freesound CC0 + Jamendo) con perfil `video-propio`.' : '',
    tieneCreadorMcp ? '- MCP `creador-trama`: consultar estrategia/ritmo de referencia en `fuentes/referencias/radiografia-ritmo.json`.' : ''
  ].filter(Boolean).join('\n')

  return `<focal>
${instrucciones}
</focal>

====================================================================
ESTILO AUDIOVISUAL: VIDEO PROPIO · FASES 4 Y 5 (EDICIÓN PROFESIONAL + ENTREGA)
====================================================================
Lee primero la skill oficial: "${skillPath}".
Tu objetivo termina ÚNICAMENTE cuando hayas editado la grabación real del usuario, limpiado su audio a calidad de estudio, descargado e integrado motion graphics/recursos/grabaciones de pantalla, auditado movimiento y audio, y guardado el MP4 final en:
  "${videoSalida}"

PEDIDO / MENSAJE DEL USUARIO:
«${topic}»
Formato de salida exacto: ${vertical ? `9:16 vertical · ${ancho}×${alto} px` : `16:9 horizontal · ${ancho}×${alto} px`} · 30 fps CFR · H.264 \`yuv420p\` · AAC 48 kHz estéreo · \`-movflags +faststart\`.
Carpeta de trabajo: "${cwd}"
${bloqueSteer(steeredNotes)}${iteracionBlock}${modoCreadorSeccion}${bloqueMarca(marca)}
GRABACIONES REALES DEL USUARIO:
${bloqueGrabaciones}
${bloqueCroquis}
CAJA DE HERRAMIENTAS EN ESTA MÁQUINA:
- **Sincronización y unión multi-clip + audios separados de PC (OBLIGATORIO cuando hay varios clips y/o audios aparte):** empareja automáticamente qué audio de PC corresponde a cada clip del móvil con precisión sub-milisegundo (GCC-PHAT + compensación de deriva de reloj), silencia al 100% el audio del móvil, limpia la voz a Estudio Pro y genera \`edicion/master-camara-30fps.mp4\` + \`edicion/master-voz-estudio.wav\` + \`edicion/sincronizacion.json\`:
  \`node "${sincronizarScript}" "${cwd}" --formato ${vertical ? 'vertical' : 'horizontal'} --json\`
  (También acepta \`--clips c1.mp4,c2.mp4 --audios a1.wav,a2.wav\` explícitos, \`--orden entrada\` para conservar el orden de los clips, o \`--no-estricto\` si algún clip extra no tiene audio de PC y debe conservar su audio integrado.)
- Limpieza y mejora de voz Estudio Pro (DeepFilterNet3 / Noisereduce + Spotify Pedalboard + Pyloudnorm) para toma única sin audio externo:
  \`node "${limpiarVozScript}" "<archivo_grabado>" "audio/voz-estudio.wav" --modo estudio --lufs -16 --pico -1.5 --json\`
- Buscador de imágenes, íconos, logos, recortes PNG, texturas y clips reales de internet:
  \`node "${buscarScript}" foto|icono|logo|clip|recorte|textura|captura ...\`
- **Motor de montaje (OBLIGATORIO para editar):** valida y renderiza \`edicion/plan-montaje.json\` → \`propio-salida/video.mp4\` (cortes sin pausas, encuadres, composiciones, subtítulos, tarjetas, golpes, sonido, -14 LUFS y auditoría):
  \`node "${montajeScript}" "${cwd}" --validar\` y luego \`node "${montajeScript}" "${cwd}"${runtimeRoot ? ` --runtime "${runtimeRoot}"` : ''}\`
- Auditoría automática de video (técnica, sonoridad, congelamientos, cuadros rotos, parpadeos y hoja de revisión):
  \`node "${comprobarScript}" "${videoSalida}" --formato ${vertical ? 'vertical' : 'horizontal'} --hoja "${join(salidaDir, 'hoja-revision.png')}" --json\`
- Python (con \`torch\`, \`faster_whisper\`, \`pedalboard\`, \`noisereduce\`, \`pyloudnorm\`): \`${pythonBin}\`
- Procesos de transcripción palabra por palabra (Parakeet/Whisper): "${procesosDir}"
- Binarios: \`${ffmpegBin}\` y \`${ffprobeBin}\` · Runtime Node (Remotion/Canvas/Playwright disponible): "${runtimeRoot}"
- MCPs activos:
${mcps}

FLUJO OBLIGATORIO DE EDICIÓN (FASE 4):
1. **INSPECCIÓN INICIAL:** Mira las capturas de la grabación del usuario (\`framesPreview\`) para conocer su encuadre, iluminación y posición en pantalla (para no taparle la cara con overlays ni subtítulos).
2. **SINCRONIZACIÓN MULTI-CLIP / AUDIO EXTERNO DE PC Y LIMPIEZA DE VOZ (OBLIGATORIO):**
   - ${requiereSincroMulti ? '**SE DETECTARON MÚLTIPLES CLIPS Y/O AUDIOS EXTERNOS DE PC:** ' : ''}Siempre que el usuario haya subido **varios clips de video** y/o **archivos de audio separados grabados en PC** (1 audio largo continuo o varios audios sueltos), ejecuta PRIMERO:
     \`node "${sincronizarScript}" "${cwd}" --formato ${vertical ? 'vertical' : 'horizontal'} --json\`
     * Este script analiza automáticamente qué audio de PC corresponde a cada clip de video (GCC-PHAT < 1 ms + compensación de deriva de reloj), **silencia al 100% el audio del móvil**, limpia la voz maestra a Estudio Pro (\`-16 LUFS / <= -1.5 dBTP\`) y deja todo ensamblado y bloqueado muestra a muestra en \`edicion/master-camara-30fps.mp4\` y \`edicion/master-voz-estudio.wav\` (más el reporte \`edicion/sincronizacion.json\`).
     * Usa luego \`"video": "edicion/master-camara-30fps.mp4"\` y \`"voz": "edicion/master-voz-estudio.wav"\` en \`edicion/plan-montaje.json\` y transcribe \`edicion/master-voz-estudio.wav\`.
     * Si el usuario subió varios clips **sin** audios externos, \`sincronizar.mjs\` toma el audio integrado de cada clip, lo limpia y une todo sin desfase.
     * Si el usuario subió solo **1 video con su audio integrado** (sin audio externo), ejecuta \`limpiar-voz.mjs\` sobre ese video para obtener \`audio/voz-estudio.wav\`.
   - Conserva las métricas de sincronización (offset ms, deriva ppm, PSR) y limpieza de voz (\`antes\` vs \`despues\`, \`mejoraSnrDb\`) para reportarlas al usuario.
3. **TRANSCRIPCIÓN Y LIMPIEZA DE TIEMPO MUERTO:**
   - Antes de cortar, normaliza la grabación a \`fps=30\` CFR constante (los celulares graban VFR y se desfasa el audio).
   - Obtén tiempos palabra por palabra sobre \`audio/voz-estudio.wav\` (\`transcribir.py\` o \`faster_whisper\` con \`word_timestamps\`) y guárdalos en \`edicion/palabras.json\` como \`{ "words": [{ "text", "start", "end" }] }\`, en tiempos de la grabación limpia.
   - Si el audio viene de un **micrófono externo**, \`montaje.mjs\` alinea automáticamente su desfase contra el audio de la cámara (o usa \`fuente.offsetVozSeg\` si la cámara no tiene audio guía).
   - **Toda pausa > 0.35 s** se corta automáticamente respetando palabras completas (colchón 90 ms antes / 160 ms después y 300 ms al cierre del video para no cortar jamás consonantes finales ni palabras cortas, con fundidos de 15 ms solo en cortes reales de silencio). Tú decides qué muletillas o tomas falsas quedan fuera de los tramos, y pones \`desde\`/\`hasta\` entre palabras completas (nunca en mitad de una palabra).
   - Meta medible: \`comprobar-video-propio.mjs\` audita \`edicion/voz-editada.wav\` antes de mezclar música para garantizar que **no queda ninguna pausa > 0.55 s**.
4. **RECURSOS DE INTERNET + GRABACIÓN DE PANTALLA:**
   - Descarga con \`buscar-recursos.mjs\` imágenes, íconos SVG, logos de marcas, recortes PNG sin fondo y clips de B-roll para cada concepto concreto que el usuario nombra. **MIRA** cada recurso descargado antes de montarlo.
   - **Si lo que explica o pide el video involucra una web, app, repo o interfaz:** usa el MCP \`navegador-trama\` (o Playwright) para grabar pantalla real en \`recursos/pantallas/\`, con cursor visible.
5. **MONTAJE: REGLAS DE RITMO DINÁMICO Y LEGIBLE:**
   a) **Gancho (0–3 s):** el primer cuadro NUNCA es solo la cara. Lleva un título gancho grande (2–5 palabras, ~70% del ancho) o el resultado/visual que se promete (B-roll, captura, logo). La voz arranca en el cuadro 0 (sin respiración ni saludo). Primer cambio visual antes de 2.2 s.
   b) **Jump-cuts y zooms con criterio (NUNCA marear):** en cada corte de cámara, \`montaje.mjs\` alterna limpiamente entre plano base (escala 1.0) y plano cerrado (escala 1.16–1.20, centrado en la cara) **sin movimiento continuo**. **NO pongas \`movimientoCamara\` en todos los tramos** ni sobre tarjetas/stickers: reserva \`"movimientoCamara": "zoom-in"\` o \`"zoom-out"\` únicamente para 2–3 momentos clave de énfasis real por minuto.
   c) **Cadencia legible (NUNCA imágenes de 1 segundo):** un cambio visual cada **2.2–4.0 s** (máximo 5 s sin cambio). Todo elemento con texto o detalle visual necesita tiempo real para leerse y apreciarse:
      - \`CAM+TARJETA\` (listas, código): mínimo **2.5–4.5 s** · (número, etiqueta, sello): mínimo **2.2–3.5 s**.
      - \`PANTALLA\`: mínimo **2.5–4.5 s**.
      - \`STICKER\` y \`BROLL\`: mínimo **1.8–3.5 s** (jamás 1 segundo).
   d) **Composiciones** (altérnalas con intención; ninguna sin cara más de 5 s seguidos):
      - \`CAM\`: cámara completa.
      - \`CAM+TARJETA\`: ${vertical ? 'cara en la mitad superior (recorte 1080×960 centrado en la cara, cámara fija 1.0) y tarjeta/pantalla en la mitad inferior' : 'cara a la izquierda (40% del ancho, cámara fija 1.0) y tarjeta/pantalla a la derecha (60%)'}.
      - \`BROLL\`: B-roll o captura a pantalla completa con subtítulos encima (1.8–4.5 s, luego vuelve a la cara).
      - \`PANTALLA\`: grabación de pantalla con zoom y recuadro sobre la zona que se nombra (mín. 2.5 s); nunca una web entera ilegible.
      - \`STICKER\`: logo, ícono o sticker que entra con pop sobre CAM (cámara fija 1.0), en la zona libre junto a la cabeza (mín. 1.8 s).
   e) **Tarjetas propias, no solo stock:** para datos, listas, comparaciones, código, precios o pasos, genera tarjetas animadas con los colores de la marca (HTML/Canvas/Remotion en el runtime): panel de código, checklist que se va marcando, número o precio que cuenta, sello («OPEN SOURCE», «GRATIS»), etiqueta de sección («EL PROBLEMA»). Dales mínimo 2.2–4.5 s para que el espectador pueda leerlas completas.
   f) **Subtítulos (en todo el video):**
      - 2–4 palabras por bloque, cortando por sentido; máximo 2 líneas.
      - Palabra activa resaltada (color de acento de la marca o caja de color) sincronizada con la transcripción; el resto en blanco.
      - Fuente de la marca (o sans/mono gruesa), ${vertical ? '64–80 px' : '54–68 px'}, con contorno o sombra para leerse sobre cualquier fondo.
      - Posición: centro del bloque al ${vertical ? '62–68% de la altura (por encima de la interfaz de TikTok/Reels; en CAM+TARJETA, justo sobre la línea de división)' : '78–84% de la altura'}. Nunca tapan ojos ni boca; se ocultan mientras está el título gancho.
   g) **Golpes de atención (OPCIONALES, solo si la frase lo justifica):** NO los metas por cuota ni de forma aleatoria.
      - \`bn\` (blanco y negro): solo para dramatizar un tramo COMPLETO con sentido claro (un error, frustración, sarcasmo o "el antes"); se mantiene durante todo el tramo, nunca como flash raro de medio segundo.
      - \`tachado\`: úsalo sobre un \`STICKER\` (tacha el logo/concepto, nunca la cara).
      - \`palabra\`, \`polaroid\`, \`sacudida\`: solo en remates o énfasis reales, nunca repetidos seguidos.
   h) **Sonido:** \`whoosh\` en cambios de composición, \`pop\` en cada sticker/tarjeta, \`golpe\` en remates, \`clic\` en pantalla; máximo un efecto cada 1.2 s. Cama musical a \`-21 dB\` bajo la voz con ducking. Mezcla final normalizada a **\`-14 LUFS\`** (aceptado \`-17\` a \`-12\`) con pico \`<= -1 dBTP\`.
   i) **Cierre:** termina 0.30 s después de la última palabra útil (sin cortar consonantes finales ni despedida larga).
   j) **MOTOR DE MONTAJE (OBLIGATORIO, no edites a mano con ffmpeg):** escribe \`edicion/plan-montaje.json\` y renderiza con \`montaje.mjs\`. Tiempos \`desde\`/\`hasta\` en segundos de la grabación ORIGINAL, en orden; rutas relativas al proyecto:
\`\`\`json
{
  "formato": "${vertical ? 'vertical' : 'horizontal'}",
  "fuente": { "video": "fuentes/grabaciones/<toma>.mp4", "voz": "audio/voz-estudio.wav", "cara": { "x": 0.5, "y": 0.38 } },
  "palabras": "edicion/palabras.json",
  "marca": { "acento": "#FFD400", "fuente": "recursos/fuentes/<Marca>.woff2" },
  "gancho": { "titulo": "2 a 5 palabras", "hasta": 2.0 },
  "musica": { "src": "audio/musica.mp3", "db": -21 },
  "tramos": [
    { "desde": 0.3, "hasta": 2.8, "composicion": "CAM", "encuadre": "cerrado" },
    { "desde": 2.8, "hasta": 4.5, "composicion": "STICKER", "recurso": "recursos/logo.png", "posicion": "arriba-der" },
    { "desde": 4.5, "hasta": 7.0, "composicion": "CAM+TARJETA", "tarjeta": { "tipo": "lista", "etiqueta": "PERFECTO PARA", "items": ["...", "..."] } },
    { "desde": 7.0, "hasta": 9.0, "composicion": "PANTALLA", "recurso": "recursos/pantallas/demo.mp4", "zoom": { "x": 0.3, "y": 0.2, "escala": 1.8 } },
    { "desde": 9.0, "hasta": 10.8, "composicion": "BROLL", "recurso": "recursos/broll.jpg", "golpe": "bn" },
    { "desde": 10.8, "hasta": 13.0, "composicion": "CAM", "golpe": "palabra", "palabraGolpe": "TODO" }
  ]
}
\`\`\`
      - \`cara\`: centro de la cara en la grabación (0–1), mirado en las capturas: el encuadre cerrado y los recortes se centran ahí.
      - Tarjetas: \`lista {items}\` · \`codigo {titulo, lineas}\` · \`numero {valor, prefijo, sufijo, decimales, texto}\` · \`sello {texto}\` · \`etiqueta {etiqueta, texto}\`; todas aceptan \`etiqueta\` (rótulo de sección).
      - Golpes: \`bn\` · \`palabra\` (con \`palabraGolpe\`) · \`sacudida\` · \`polaroid\` (con \`recurso\`, la foto) · \`tachado\`. Efectos: el motor los pone solos; fuerza uno con \`"sfx": "whoosh|pop|golpe|clic|riser"\`.
      - Transiciones (\`"transicion": "auto" | "corte" | "deslizar" | "zoom" | "fundido"\`): en \`auto\` (por defecto), los jump-cuts \`CAM ↔ CAM\` hacen corte seco moderno, mientras los elementos generados (\`CAM+TARJETA\`, \`PANTALLA\`, \`STICKER\`, \`BROLL\`) entran y salen con animaciones fluidas tipo TikTok tech (panel deslizante con spring, pop con micro-blur, ventana flotante). Usa \`"transicion": "corte"\` solo si quieres un corte brusco deliberado sobre un recurso.
      - El motor alterna solo el encuadre base/cerrado en cada jump-cut y mete punch-ins en planos largos; tú eliges composición, recurso, transición y golpe por tramo.
      - Ejecuta primero \`--validar\`: corrige todos los \`✘\` (gancho, cadencia > 3 s sin cambio, recursos que faltan) y atiende los \`⚠\` antes de renderizar. Luego renderiza sin \`--validar\`; deja \`edicion/voz-editada.wav\`, \`edicion/informe-montaje.json\` y \`propio-salida/hoja-revision.png\`.
6. **AUDITORÍA OBLIGATORIA ANTES DE ENTREGAR:**
   - \`montaje.mjs\` ya ejecuta \`comprobar-video-propio.mjs\` y guarda el resultado en \`edicion/informe-montaje.json\`; si cambias algo a mano, vuelve a ejecutarlo sobre \`${videoSalida}\`.
   - Comprueba las pausas sobre la voz editada (antes de la música): \`${ffmpegBin} -i "${join(cwd, 'edicion', 'voz-editada.wav')}" -af silencedetect=noise=-38dB:d=0.35 -f null -\` no debe mostrar pausas en mitad del video.
   - **ABRE Y MIRA \`${join(salidaDir, 'hoja-revision.png')}\`** con tu herramienta de lectura de imágenes: gancho visual en el primer cuadro, encuadres alternados, subtítulos completos y legibles, cara sin tapar.
   - Los errores \`✘\` se corrigen y se vuelve a renderizar y auditar. Los avisos de «posible parpadeo» son informativos: si en la hoja son gestos, cortes o el resaltado de subtítulos, déjalos. **Nunca quites ritmo para silenciar un aviso.**

ENTREGA FINAL (FASE 5):
1. Guarda "${resultadoJson}":
\`\`\`json
{
  "titulo": "Título final del video (máx 60 chars)",
  "resumen": "Qué se editó, qué mejoras de voz y qué recursos/pantallas se integraron",
  "motorUsado": "Video Propio (voz Estudio + montaje.mjs/Remotion)",
  "decisionesCreativas": ["...", "...", "..."],
  "mejorasVoz": { "motor": "...", "lufsAntes": -24, "lufsDespues": -14, "mejoraSnrDb": 18 },
  "videoPath": "${videoSalida}",
  "portadaPath": "${portadaSalida}"
}
\`\`\`
2. En tu mensaje final en español, resume las mejoras aplicadas (voz antes/después, cortes, recursos descargados, grabaciones de pantalla si hubo y resultado de auditoría), incluye \`<entrega_video_propio>\` con el mismo JSON y \`<opciones>\` con 2–3 ajustes de iteración.`
}

export function parseGuiaRodaje(rawText = '') {
  const raw = String(rawText || '')
  const match = /<guia_rodaje>([\s\S]*?)<\/guia_rodaje>/i.exec(raw)
  let guia = null
  if (match) {
    try {
      guia = JSON.parse(match[1].replace(/```json|```/gi, '').trim())
    } catch {}
  }
  const limpio = raw.replace(/<guia_rodaje>[\s\S]*?<\/guia_rodaje>/gi, '').trim()
  return { limpio, guia }
}

export function parseEntregaVideoPropio(rawText = '') {
  const raw = String(rawText || '')
  const match = /<entrega_video_propio>([\s\S]*?)<\/entrega_video_propio>/i.exec(raw)
  let meta = null
  if (match) {
    try {
      meta = JSON.parse(match[1].replace(/```json|```/gi, '').trim())
    } catch {}
  }
  const limpio = raw.replace(/<entrega_video_propio>[\s\S]*?<\/entrega_video_propio>/gi, '').trim()
  return { limpio, meta }
}
