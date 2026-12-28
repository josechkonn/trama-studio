// Free creation: with no style active the chat is a creative director. It talks and explores until the user clearly
// asks for a video. Pure module, shared with the studio.

const NEGACION = /\b(?:no|todav[ií]a\s+no|a[uú]n\s+no)\s+(?:\w+\s+){0,2}(?:hagas|generes|produzcas|empieces|crees|quiero\s+(?:producir|generar))\b/i

/** A clear order to produce («hazme un video de…», «prodúcelo»). An idea, a doubt or a wish to explore is not one. */
export function pideProducir(texto = '') {
  const t = String(texto).trim()
  if (!t || NEGACION.test(t)) return false
  if (/^¿?\s*(?:qu[eé]|c[oó]mo|cu[aá]l|por\s+qu[eé]|se\s+puede|podr[ií]amos|deber[ií]a)(?![a-záéíóúñ])/i.test(t)) return false
  return /\b(?:haz(?:me|nos)?|crea(?:me|nos)?|cr[eé]ame|genera(?:me)?|gen[eé]rame|produce(?:me)?|prod[uú]ceme|prepara(?:me)?|m[oó]nta(?:me)?|quiero|necesito)\s+(?:(?:hacer|crear|generar|producir)\s+)?(?:ya\s+)?(?:un|una|el|este|ese|otro)\s+(?:\w+\s+){0,2}(?:video|v[ií]deo|reel|short|tiktok|corto|anuncio|spot|tutorial)\b/i.test(t)
    || /\b(?:prod[uú]cel[oa]|gen[eé]ral[oa]|h[aá]zl[oa]|cr[eé]al[oa]|m[oó]ntal[oa])\b/i.test(t)
    || /\b(?:vamos|empieza|empecemos|pasa|pasemos|adelante|arranca)\s+(?:a|con)\s+(?:producir|la\s+producci[oó]n|el\s+(?:gui[oó]n|video))\b/i.test(t)
    || /\b(?:escribe|redacta|prepara)(?:me)?\s+(?:el|un)\s+gui[oó]n\b/i.test(t)
}

export function buildExplorarPrompt({ topic, format = 'vertical', durationSeconds = 60, historial = [], imagenes = [], cwd = '', estilos = [] }) {
  const charla = historial.length ? `CONVERSACIÓN HASTA AHORA:\n${historial.map((m) => `- ${m.sender === 'user' ? 'Usuario' : 'Tú'}: ${String(m.text || '').slice(0, 900)}`).join('\n')}\n\n` : ''
  return `Eres la directora creativa de TRAMA Studio. El usuario no ha elegido ningún estilo: exploráis juntos, desde cero, qué video hacer y cómo se verá.

CÓMO TRABAJAS
- Conversa. No escribas el guion completo, no generes voz ni renders y no crees archivos del video todavía.
- Aporta: propón direcciones audiovisuales concretas (mundo visual, tipo de imagen, ritmo, movimiento, sonido) y di cuál elegirías y por qué. Nada de listas genéricas.
- Puedes investigar en internet y mirar los adjuntos cuando haga falta para proponer mejor.
- Haz como mucho una pregunta, y solo si cambia la propuesta.
- Recuerda lo ya decidido en la conversación y constrúyelo; no empieces de nuevo en cada mensaje.
- Responde breve, en el idioma del usuario, sin títulos grandilocuentes ni emojis.
- Cuando la idea esté clara, dilo y ofrece producirla.
${estilos.length ? `- Si uno o varios estilos guardados encajan de verdad, nómbralos y di qué escenas haría cada uno; nunca los impongas. Al producir, si el usuario no eligió ninguno, los eliges tú. Disponibles: ${estilos.map((e) => `${e.nombre} (${e.ficha?.paraQue || e.descripcion})`).join(' · ').slice(0, 2500)}\n` : ''}
Formato previsto: ${format}, unos ${durationSeconds} s.${cwd ? ` Carpeta del proyecto: ${cwd}` : ''}${imagenes.length ? `\nImágenes adjuntas: ${imagenes.join(', ')}` : ''}

${charla}MENSAJE DEL USUARIO:
${topic}

Termina con dos o tres respuestas cortas que el usuario podría darte, una por línea. Si ya se puede producir, la primera debe ser «Haz el video»:
<opciones>
…
</opciones>`
}

const SIN_ESTILO = /\bsin\s+(?:usar\s+)?(?:ning[uú]n\s+)?estilos?\b|\b(?:modo|estilo|creaci[oó]n)\s+libre\b|\b(?:look|estilo|mundo)\s+(?:visual\s+)?nuevo\b|\bdesde\s+cero\b/i
const ELIGE_TU = /\b(?:elige|escoge|decide|selecciona|reparte|asigna)\b(?:\s+(?:t[uú]|vos|por\s+m[ií]))?[^.\n]{0,30}\bestilos?\b/i

/**
 * No style is active and a video is wanted: the AI chooses from the catalogue. Not if the user asked for something with
 * no style, took away what the AI had chosen, or already has an idea that was thought as free creation.
 * `aprobado` covers the orders this module cannot see: an approved idea, a recommendation, «directo hasta el video».
 */
export function debeElegirEstilos({ texto = '', activos = [], hayIdea = false, hayGuion = false, hayVideo = false, eleccion = null, aprobado = false }) {
  if (activos.length || hayGuion || hayVideo) return false
  if (SIN_ESTILO.test(texto)) return false
  if (ELIGE_TU.test(texto)) return true
  if (eleccion?.origen === 'usuario' || (eleccion && hayIdea)) return false
  return aprobado || pideProducir(texto)
}

/** What stays of the AI's choice after the user edits the styles: with all of them taken away, it does not choose again. */
export const eleccionTrasCambio = (previa, estilos) => !estilos.length && previa?.refs.length ? { origen: 'usuario', refs: [] } : previa
