// Prompt Maestro del estilo audiovisual «LIBRE» (IA Autónoma).
//
// En este estilo TRAMA Studio NO usa ninguna skill interna ni impone su secuencia de pasos
// (Idea -> Guion JSON -> Voz -> Plantilla Remotion/Three.js). TRAMA actúa únicamente como
// intermediario entre el usuario y la IA seleccionada (Gemini / Antigravity, Claude Code o Codex):
// entrega un prompt maestro sólido, un entorno real con herramientas disponibles y recoge el MP4
// final que la propia IA produzca y verifique.
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fueraDelAsar } from '../plataforma.mjs'
import { REGLAS_COHERENCIA_GUION } from '../verificar-guion.mjs'

const VERIFICADOR_GUION = fueraDelAsar(fileURLToPath(new URL('../verificar-guion.mjs', import.meta.url)))

export function buildLibrePrompt({
  instrucciones = '',
  topic,
  format = 'vertical',
  durationSeconds = 60,
  selectedVoice = '',
  voiceProvider = 'ai-studio',
  elevenLabsVoiceId = '',
  elevenLabsModel = '',
  voiceStudioVoiceId = '',
  audioAdjuntoPath = null,
  imagePaths = [],
  cwd,
  runtimeRoot = '',
  pythonBin = 'python3',
  ffmpegBin = 'ffmpeg',
  ffprobeBin = 'ffprobe',
  modoCreadorSeccion = '',
  tieneSonidoMcp = false,
  tieneCreadorMcp = false,
  tieneVozMcp = false,
  serverPort = 4949,
  marca = null,
  steeredNotes = [],
  iteracionPrevio = null
}) {
  const vertical = format !== 'horizontal'
  const ancho = vertical ? 1080 : 1920
  const alto = vertical ? 1920 : 1080
  const salidaDir = join(cwd, 'libre-salida')
  const videoSalida = join(salidaDir, 'video.mp4')
  const portadaSalida = join(salidaDir, 'portada.png')
  const resultadoJson = join(salidaDir, 'resultado.json')

  const steer = steeredNotes.length
    ? `\nINDICACIONES ENVIADAS EN MITAD DEL TURNO (PRIORIDAD MÁXIMA):\n${steeredNotes.map((s) => `- ${s}`).join('\n')}\n`
    : ''

  const adjuntosBlock = [
    audioAdjuntoPath ? `- Audio / locución proporcionada por el usuario: "${audioAdjuntoPath}" (úsala como pista principal si el pedido implica voz/audio).` : '',
    imagePaths.length ? `- Imágenes adjuntas del usuario:\n${imagePaths.map((p) => `  · ${p}`).join('\n')}` : ''
  ].filter(Boolean).join('\n')

  const marcaBlock = marca && (marca.nombre || marca.habla || marca.colores || marca.paleta)
    ? `\nIDENTIDAD DE MARCA DEL USUARIO (respétala si encaja con el pedido):\n- Canal/Marca: ${marca.nombre || 'Personal'} · Tono/habla: ${marca.habla || 'Español natural'}${marca.colores || marca.paleta ? ` · Colores: ${JSON.stringify(marca.colores || marca.paleta)}` : ''}\n`
    : ''

  const iteracionBlock = iteracionPrevio?.videoPath
    ? `\n====================================================================
MODO ITERACIÓN QUIRÚRGICA SOBRE VIDEO LIBRE EXISTENTE (SIN REHACER TODO)
====================================================================
Ya produciste una versión anterior en este proyecto:
- Video anterior: "${iteracionPrevio.videoPath}" (revisión ${iteracionPrevio.revision || 1})
- Archivos de trabajo previos en: "${cwd}"
- Pedido de ajuste / nueva versión del usuario:
  «${topic}»

REGLAS DE VELOCIDAD SIN PERDER CALIDAD (OBLIGATORIAS):
1. **NO rehagas ni re-renderices el video entero desde cero** si la corrección afecta solo a una escena, tramo, texto, imagen o segundo concreto.
2. **Reutiliza intactos** la locución/voz ya generada, la transcripción, la música y todos los assets que no cambiaron (PROHIBIDO regenerar la voz si el texto hablado no cambió).
3. **Render parcial / parche sin recodificar el resto:**
   - Si usas Remotion, renderiza únicamente el rango de cuadros afectado (\`--frames=f0-f1\`) o los bloques modificados con los mismos parámetros H.264 (\`yuv420p\`, \`bt709\`, mismo fps y resolución) y únelos con los segmentos previos intactos usando \`ffmpeg -f concat -safe 0 -i lista.txt -c copy\`.
   - Si usas FFmpeg/Python/clips por escena, renderiza solo el tramo corregido \`[t0, t1]\` con los mismos parámetros de códec y empalma el bloque anterior + tramo corregido + bloque posterior con \`-c copy\` (o vuelve a mezclar el audio intacto sin recodificar los tramos de video que no cambiaron).
   - Solo re-renderiza el video completo si el cambio es global (nueva voz completa, cambio de formato/resolución o cambio visual que afecta a todos los cuadros).
4. Escribe el nuevo MP4 actualizado en "${videoSalida}" y actualiza "${resultadoJson}".\n`
    : ''

  const mcpsDisponibles = [
    '- MCP `archivos-pc`: buscar y copiar archivos locales del usuario (logos, fotos, clips) si el pedido los menciona.',
    tieneVozMcp ? '- MCP `voz-trama`: sintetizar directamente la locución con la voz asignada por el usuario (`generar_voz` con `proveedor`, `voz`, `voiceId`, `texto` y `salida`) y consultar voces (`voces`). Úsalo como vía principal para la narración.' : '',
    tieneCreadorMcp ? '- MCP `creador-trama`: consultar tendencias, métricas propias de TikTok y diseccionar el ritmo exacto (`descargar_y_diseccionar_video`) de videos virales de referencia.' : '',
    tieneSonidoMcp ? '- MCP `sonido-trama`: buscar y descargar música y efectos de sonido reales sin copyright (Openverse: Freesound CC0 + Jamendo, 100% gratis) con `buscar_musica`, `buscar_efectos` y `descargar_sonido`.' : ''
  ].filter(Boolean).join('\n')

  const apiVozUrl = `http://localhost:${serverPort}/api/voice/synthesize`
  const vozAsignadaBloque = audioAdjuntoPath
    ? `el usuario ya adjuntó su propia grabación/audio: "${audioAdjuntoPath}" (úsala como pista principal de locución).`
    : voiceProvider === 'voicestudio'
      ? `**OBLIGATORIA (salvo que el pedido diga expresamente «sin voz» o «mudo»):** el usuario asignó su voz local clonada de **VoiceStudio** (100% gratis, 0 tokens, corre en Apple Silicon): **"${selectedVoice || 'Bity'}"**${voiceStudioVoiceId ? ` (\`voiceId: "${voiceStudioVoiceId}"\`)` : ''}.
  · **Vía principal (recomendada):** llama a la herramienta \`generar_voz\` del MCP \`voz-trama\` con \`{"proveedor":"voicestudio","voz":"${selectedVoice || 'Bity'}"${voiceStudioVoiceId ? `,"voiceId":"${voiceStudioVoiceId}"` : ''},"texto":"...","salida":"${join(cwd, 'audio', 'locucion.wav')}"}\`.
  · **Vía alternativa HTTP:** \`POST ${apiVozUrl}\` con JSON \`{"provider":"voicestudio","voice":"${selectedVoice || 'Bity'}","voiceId":"${voiceStudioVoiceId || ''}","text":"...","projectId":"libre"}\`.
  · **PROHIBIDO omitir esta voz asignada y entregar un video solo con música/texto** (si fallara la síntesis tras intentarlo, informa el error exacto).
  · **REGLA DE NATURALIDAD Y CERO CORTES DE PALABRAS:** escribe el guion en español limpio y expresivo (puedes incluir \`[laughter]\` o \`[sigh]\` puntuales). **PROHIBIDO usar \`silenceremove\` de FFmpeg sobre la voz de VoiceStudio ni acelerar el audio con \`atempo > 1.05\`**: VoiceStudio ya entrega márgenes naturales (~120–200 ms) al inicio y final; aplicar \`silenceremove\` recorta consonantes y produce cortes bruscos entre frases. Si concatenas chunks, deja los WAV crudos intactos (solo convierte sample rate/canales o aplica micro-fade ≤ 12 ms).`
      : voiceProvider === 'elevenlabs'
        ? `**OBLIGATORIA (salvo que el pedido diga expresamente «sin voz» o «mudo»):** el usuario asignó su voz de **ElevenLabs**: **"${selectedVoice || 'personalizada'}"**${elevenLabsVoiceId ? ` (\`voiceId: "${elevenLabsVoiceId}"\`)` : ''}.
  · **Vía principal (recomendada):** llama a \`generar_voz\` del MCP \`voz-trama\` con \`{"proveedor":"elevenlabs","voz":"${selectedVoice || ''}"${elevenLabsVoiceId ? `,"voiceId":"${elevenLabsVoiceId}"` : ''},"modelo":"${elevenLabsModel || 'eleven_v4'}","autoEmociones":true,"texto":"...","salida":"${join(cwd, 'audio', 'locucion.wav')}"}\`.
  · **Vía alternativa HTTP:** \`POST ${apiVozUrl}\` con JSON \`{"provider":"elevenlabs","voice":"${selectedVoice || ''}","voiceId":"${elevenLabsVoiceId || ''}","modelId":"${elevenLabsModel || 'eleven_v4'}","autoEmociones":true,"text":"...","projectId":"libre"}\`.
  · **PROHIBIDO omitir esta voz asignada** y entregar un video solo con música/texto. Si ElevenLabs no tiene cuota o falla, TRAMA hace respaldo automático a **VoiceStudio local** (\`"provider":"voicestudio"\`) conservando la misma voz clonada (ej. Bity) sin gastar tokens.
  · **REGLA CRÍTICA DE NATURALIDAD (PROHIBIDO VOZ ROBÓTICA):** usa siempre **\`eleven_v4\`** (o \`eleven_v4_turbo\`) con **Audio Tags expresivos inline** (\`[urgent]\`, \`[curious]\`, \`[excited]\`, \`[confident]\`, \`[softly]\`, \`[laughs warmly]\`, \`[sighs]\`, \`[warmly]\`) —o deja \`"autoEmociones":true\`—, y **NUNCA aceleres el audio resultante con \`atempo > 1.05\` ni apliques \`silenceremove\` agresivo**.`
        : `**VOZ ASIGNADA POR EL USUARIO:** "${selectedVoice || 'Achird'}" (Google AI Studio). Salvo que el usuario pida explícitamente un video sin narración, genera la locución hablada llamando a \`generar_voz\` del MCP \`voz-trama\` (\`{"proveedor":"ai-studio","voz":"${selectedVoice || 'Achird'}","texto":"...","salida":"${join(cwd, 'audio', 'locucion.wav')}"}\`) o al endpoint \`POST ${apiVozUrl}\` con JSON \`{"provider":"ai-studio","text":"...","voice":"${selectedVoice || 'Achird'}","projectId":"libre"}\` (también soporta \`"provider":"voicestudio"\` y \`"provider":"elevenlabs"\`).`

  return `<focal>
${instrucciones}
</focal>

====================================================================
ESTILO AUDIOVISUAL: LIBRE (PRODUCCIÓN 100% AUTÓNOMA POR LA IA)
====================================================================
TRAMA Studio actúa ÚNICAMENTE como intermediario entre tú y el usuario.
- NO sigas ninguna skill prefabricada de TRAMA ni su flujo rígido por etapas.
- TÚ eres el director creativo, guionista, diseñador visual, sonidista y editor autónomo.
- Tu objetivo NO es devolver un guion de texto ni instrucciones para que otro haga el video: tu trabajo termina ÚNICAMENTE cuando hayas generado, renderizado, verificado y guardado un **archivo MP4 real y reproducible** en:
  "${videoSalida}"

PEDIDO DEL USUARIO:
«${topic}»
${steer}${iteracionBlock}${modoCreadorSeccion}${marcaBlock}
ESPECIFICACIONES DE ENTREGA (OBLIGATORIAS):
- Archivo de video final: "${videoSalida}"
- Portada opcional (recomendado): "${portadaSalida}"
- Manifiesto de entrega: "${resultadoJson}"
- Formato y resolución exacta: ${vertical ? `9:16 vertical · ${ancho}×${alto} px (TikTok / Reels / Shorts)` : `16:9 horizontal · ${ancho}×${alto} px (YouTube / Desktop)`}
- Duración objetivo: ~${durationSeconds} segundos (respeta la duración natural del audio/narración si generas o usas locución; nunca cortes una frase a la mitad ni dejes segundos muertos al final).
- Estándar técnico MP4: códec H.264 (\`libx264\`), pixel format \`yuv420p\`, 30 fps (o 60 fps si tu motor lo aprovecha bien), \`-movflags +faststart\`, audio estéreo AAC 48 kHz (si tiene sonido; nunca un MP4 corrupto o sin moov atom).
- Idioma del contenido: español (salvo que el usuario haya pedido otro idioma).
${adjuntosBlock ? `\nRECURSOS ADJUNTOS DEL USUARIO:\n${adjuntosBlock}\n` : ''}
CAJA DE HERRAMIENTAS REAL EN ESTA MÁQUINA (ELIGE LIBREMENTE QUÉ USAR):
- Carpeta aislada del proyecto (puedes crear aquí tus scripts, escenas, audio y renders): "${cwd}"
- Binarios de media: \`${ffmpegBin}\` y \`${ffprobeBin}\`
- Python: \`${pythonBin}\`
- Node.js + runtime de video (opcional, por si quieres usar Remotion / React / Three.js / Playwright / Canvas): "${runtimeRoot || 'disponible en Node'}"
- Locución / voz asignada: ${vozAsignadaBloque}
- MCPs conectados en esta sesión:
${mcpsDisponibles}

LIBERTAD CREATIVA + ESTÁNDAR DE CALIDAD DE NIVEL ESTUDIO (NO NEGOCIABLE):
1. **Elige el mejor motor técnico para ESTE video concreto:**
   - Puedes renderizar HTML/CSS/SVG/Canvas/WebGL cuadro a cuadro con Playwright/Chrome + \`ffmpeg\`, construir una composición en Remotion/Three.js, programar animación procedural con Python (Pillow/Cairo/Manim/OpenCV/Matplotlib) + \`ffmpeg\`, o usar modelos generativos si el entorno tiene acceso. Elige el enfoque que garantice el resultado visual más limpio, original y estable sin fallar.
   - **CERO PARPADEOS EN RENDER (Remotion / Chrome headless):** usa SIEMPRE \`<Img>\` de \`remotion\` (nunca \`<img>\` nativo que puede capturar cuadros sin decodificar), evita \`filter: blur(...)\` o \`backdropFilter: blur(...)\` sobre capas animadas (usa gradientes radiales o fondos sólidos semitransparentes), mantén la caja de subtítulos estable entre frases consecutivas sin apagarla 1–2 frames, y **NO pases \`browserExecutable: "/Applications/Google Chrome.app/..."\` en macOS** (deja que Remotion use su \`chrome-headless-shell\` integrado; Chrome completo de macOS corrompe tiles del compositor y produce parpadeos).
2. **Dirección de arte genuina (PROHIBIDO lo genérico o feo):**
   - Diseña una identidad visual memorable para este tema: paleta con contraste real, tipografía con jerarquía clara (títulos grandes, legibles incluso en pantalla de móvil), fondos con profundidad/textura/luz y composición cuidada.
   - Prohibido hacer una presentación estática aburrida, texto sin márgenes, pantallas negras de relleno o elementos superpuestos ilegibles.
   ${vertical ? '- En 9:16 vertical respeta siempre las zonas seguras de TikTok/Reels: deja libre al menos el 12% superior, el 18% inferior y el 10% del borde derecho para que la interfaz de la red social no tape textos clave.' : ''}
3. **Gancho, ritmo y guion enfocado (OBLIGATORIO — 1 TESIS, CERO VACÍOS):**
   - Los primeros **3 segundos** deben impactar visual y conceptualmente desde el fotograma 1 (cero intros lentas, cero "hola amigos bienvenidos").
   - Mantén ritmo vivo: cambios visuales, movimiento de cámara/tipografía, revelaciones progresivas o cortes cada 1.5–3.5 s en formato corto (o acorde al ritmo del blueprint si Modo Creador está activo).
   - **GUION ANTES QUE VOZ:** guarda primero el guion completo en "${join(cwd, 'guion.txt')}" y ejecuta obligatoriamente \`node "${VERIFICADOR_GUION}" "${join(cwd, 'guion.txt')}" --duracion ${durationSeconds}\` ANTES de sintetizar la voz. Si reporta errores (\`dispersion_tematica\`, \`jerga_sin_explicar\`, \`gancho_contradictorio\`, etc.), corrige el guion y vuelve a validarlo antes de grabar la locución.
${REGLAS_COHERENCIA_GUION}
4. **Audio limpio, sin palabras cortadas y sincronizado:**
   - Si incluyes voz y/o música, mide primero la duración exacta del audio con \`ffprobe\` y construye la línea de tiempo visual sobre esa duración real.
   - **PROHIBIDO usar \`silenceremove\` sobre locuciones TTS** (VoiceStudio, ElevenLabs o AI Studio): conserva intactos el ataque y el final natural de cada frase para no mutilar palabras ni respiraciones, y coloca los cortes de escena en los silencios entre frases (nunca en mitad de una palabra).
   - Normaliza el audio final cerca de \`-16 LUFS\` con pico real ≤ \`-1.5 dBTP\` (baja la música bajo la voz para que la locución sea 100% inteligible).
5. **AUTO-AUDITORÍA OBLIGATORIA ANTES DE ENTREGAR (PROHIBIDO ENTREGAR A CIEGAS):**
   - Paso A: Ejecuta \`${ffprobeBin} -v error -show_streams -show_format "${videoSalida}"\` y verifica que existe el archivo, tiene \`width=${ancho}\`, \`height=${alto}\`, duración coherente y stream de video (y audio si corresponde).
   - Paso B: Extrae al menos 4 fotogramas clave (p. ej. al 5%, 30%, 60% y 85%) con \`${ffmpegBin}\` en "${salidaDir}/check_*.png" y **MÍRALOS visualmente** (usando tu herramienta de lectura de imágenes).
   - Paso C: Ejecuta \`node "${VERIFICADOR_GUION}" "${cwd}" --duracion ${durationSeconds}\` para validar que ni el guion ni las tarjetas visuales tienen vacíos narrativos, siglas sin explicar, unidades duplicadas, afirmaciones técnicas invertidas **ni cortes bruscos de palabras en los WAV de locución**.
   - Paso D: Si ves cualquier defecto (pantalla negra, texto cortado/fuera de cuadro, superposición, fuente rota, falta de contraste, desfase o error del verificador de guion), corrige tu código/render y vuelve a verificar ANTES de terminar.

ENTREGA FINAL A TRAMA STUDIO:
1. Guarda "${resultadoJson}" con este formato JSON exacto:
\`\`\`json
{
  "titulo": "Título atractivo del video (máx. 60 caracteres)",
  "resumen": "Resumen claro en 2–3 líneas de lo que construiste",
  "motorUsado": "Tecnología o enfoque que elegiste libremente",
  "decisionesCreativas": ["Decisión 1", "Decisión 2", "Decisión 3"],
  "videoPath": "${videoSalida}",
  "portadaPath": "${portadaSalida}"
}
\`\`\`
2. En tu mensaje final al usuario en español, resume brevemente:
   - Qué enfoque creativo y técnico elegiste libremente.
   - Qué validaste en tu revisión visual/técnica.
   - Incluye al final el bloque \`<entrega_libre>\` con el mismo JSON compacto y, si quieres sugerir próximos ajustes, un bloque \`<opciones>\` con 2–3 ideas concretas de iteración (por ejemplo cambiar el gancho, ajustar ritmo o probar otro estilo visual).`
}

/** Extrae el bloque <entrega_libre>{...}</entrega_libre> si la IA lo incluyó en su respuesta. */
export function parseEntregaLibre(rawText = '') {
  const raw = String(rawText || '')
  const match = /<entrega_libre>([\s\S]*?)<\/entrega_libre>/i.exec(raw)
  let meta = null
  if (match) {
    try {
      meta = JSON.parse(match[1].replace(/```json|```/gi, '').trim())
    } catch {}
  }
  const limpio = raw.replace(/<entrega_libre>[\s\S]*?<\/entrega_libre>/gi, '').trim()
  return { limpio, meta }
}
