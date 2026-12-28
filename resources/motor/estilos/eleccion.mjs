// With no style active, the AI of the turn chooses which ones make the video: one, several to be mixed by scene, or none
// (it creates a new look for this video). Later the script gives each scene its style, exactly as if the user had chosen them.
import { capacidadesNativas } from '../interfaz/capacidades.mjs'

const MAX_ESTILOS = 4
/** Below this a style has no time to enter its world. */
const SEGUNDOS_POR_ESTILO = 5

/** Styles that can really work on this video: right format, tried without failing, with the recording or permission they need. */
export function aptosPara({ catalogo, formato, hayGrabacion = false, bloqueados = [] }) {
  return catalogo.filter((e) => (e.formatos || capacidadesNativas(e.motor).formatos).includes(formato)
    && e.verificacion?.pasa !== false && !bloqueados.includes(e.ref) && (e.motor !== 'video-propio' || hayGrabacion))
}

const linea = (e) => [
  `- ${e.nombre} · referencia "${e.ref}"${e.combinable ? '' : ' · solo puede ir solo, sin otros estilos'}`,
  `  Para qué: ${String(e.ficha?.paraQue || e.descripcion).slice(0, 260)}`,
  e.ficha?.domina?.length ? `  Domina: ${[].concat(e.ficha.domina).join('; ').slice(0, 260)}` : '',
  e.ficha?.evita ? `  Evita: ${[].concat(e.ficha.evita).join('; ').slice(0, 200)}` : ''
].filter(Boolean).join('\n')

export function promptEleccion({ texto, historial = [], aptos, formato, duracion, max }) {
  return `Eres la directora de TRAMA Studio. El usuario quiere un video y no ha elegido estilos: los eliges tú. No escribas archivos, no uses herramientas y no produzcas nada: solo decide.

VIDEO: ${formato}, unos ${duracion} s.
${historial.length ? `CONVERSACIÓN:\n${historial.map((m) => `- ${m.sender === 'user' ? 'Usuario' : 'Tú'}: ${String(m.text || '').slice(0, 700)}`).join('\n')}\n` : ''}PEDIDO: ${texto}

ESTILOS DISPONIBLES
${aptos.map(linea).join('\n') || '(ninguno sirve para este video)'}

CÓMO DECIDIR
- Piensa las escenas que pide esta historia y qué estilo domina cada momento.
- Un solo estilo si cuenta bien toda la historia. Varios (hasta ${max}) solo cuando hay momentos que piden técnicas distintas: un personaje y un dato, una explicación y una web real. Cada uno debe ganarse su sitio.
- El primero es el principal: marca la voz, los subtítulos, el color y la música.
- Si el usuario nombró un estilo o ya acordasteis uno, respétalo.
- Crear uno nuevo es tan válido como elegir: hazlo si lo que pide o lo acordado es un aspecto propio, o si ningún estilo de la lista le hace justicia a esta historia. Entonces "estilos" va vacío y "nuevo" describe el estilo que inventas. No lo mezcles con los de la lista.
- "nuevo" es concreto y se puede producir con código, 3D, imagen o video generado: mundo visual y materiales, paleta con colores exactos, letra, cámara y movimiento, ritmo, sonido, y qué evitar. Nada que ya sea uno de la lista con otro nombre.

Responde solo con este JSON:
{"estilos":[{"ref":"referencia exacta","motivo":"qué momentos hace y por qué, en una frase"}],"nuevo":null,"motivo":"por qué esta decisión, en una frase para el usuario"}
Si creas uno: {"estilos":[],"nuevo":{"nombre":"2 o 3 palabras","direccion":"el estilo en 80 a 160 palabras"},"motivo":"…"}`
}

const extraer = (texto) => { try { return JSON.parse(String(texto).slice(String(texto).indexOf('{'), String(texto).lastIndexOf('}') + 1)) } catch { return null } }

/** The look the AI invented, for the prompts that write and make the video. */
export function seccionEstiloNuevo(nuevo) {
  if (!nuevo?.direccion) return ''
  return `ESTILO NUEVO DE ESTE VIDEO, creado para él: «${String(nuevo.nombre || 'Sin nombre').slice(0, 80)}».
${String(nuevo.direccion).slice(0, 2400)}
Mantén este aspecto en todas las escenas; el usuario podrá guardarlo después como estilo. Si pide otra cosa, manda lo que pida.\n\n`
}

/** @returns {Promise<{estilos: object[], nuevo?: {nombre: string, direccion: string}, motivo: string}>} main style first; none means a new look */
export async function elegirEstilos({ texto, historial, catalogo, formato = 'vertical', duracion = 60, hayGrabacion, bloqueados, preguntar }) {
  const aptos = aptosPara({ catalogo, formato, hayGrabacion, bloqueados })
  const max = Math.max(1, Math.min(MAX_ESTILOS, Math.floor(duracion / SEGUNDOS_POR_ESTILO)))
  const r = extraer(await preguntar(promptEleccion({ texto, historial, aptos, formato, duracion, max })))
  const pedidos = Array.isArray(r?.estilos) ? r.estilos : null
  let elegidos = []
  for (const p of pedidos || []) {
    const e = aptos.find((x) => x.ref === p?.ref)
    if (e && !elegidos.some((x) => x.e === e)) elegidos.push({ e, motivo: String(p.motivo || '').slice(0, 300) })
  }
  if (!pedidos || (pedidos.length && !elegidos.length)) throw new Error('La IA no pudo elegir los estilos.')
  const nuevo = !elegidos.length && r.nuevo?.direccion ? { nombre: String(r.nuevo.nombre || '').slice(0, 80), direccion: String(r.nuevo.direccion).slice(0, 2400) } : null
  if (elegidos.length > 1) elegidos = elegidos[0].e.combinable ? elegidos.filter((x) => x.e.combinable) : elegidos.slice(0, 1)
  return {
    estilos: elegidos.slice(0, max).map(({ e, motivo }) => ({ ref: e.ref, id: e.id, nombre: e.nombre, version: e.version, motor: e.motor, clase: e.clase, motivo })),
    ...(nuevo ? { nuevo } : {}),
    motivo: String(r.motivo || '').slice(0, 400)
  }
}
