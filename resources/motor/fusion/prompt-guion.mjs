// The script of a video made with several styles. It is written once, by the director, before any style works: each
// scene says which style makes it and why.
import { REGLAS_COHERENCIA_GUION_COMPACTAS } from '../verificar-guion.mjs'

const ficha = (e, i) => [
  `${i + 1}. ${e.nombre} · referencia "${e.ref}"${i === 0 ? ' · ESTILO PRINCIPAL (manda en voz, subtítulos, color, música y formato)' : ''}`,
  `   Para qué: ${e.ficha?.paraQue || e.descripcion}`,
  e.ficha?.domina?.length ? `   Domina: ${[].concat(e.ficha.domina).join('; ')}` : '',
  e.ficha?.evita ? `   Evita: ${[].concat(e.ficha.evita).join('; ')}` : ''
].filter(Boolean).join('\n')

/** What the director has to know in every other turn (idea, chat, edits) when several styles are active. */
export function seccionEstilosActivos(estilos, reparto = []) {
  const nombre = (ref) => estilos.find((e) => e.ref === ref)?.nombre || ref
  return `ESTE VIDEO MEZCLA VARIOS ESTILOS. Cada escena la produce de verdad el motor de su estilo y todas comparten una sola voz.
${estilos.map(ficha).join('\n')}
${reparto.length ? `Reparto actual: ${reparto.map((r) => `${r.tomaId} → ${nombre(r.estiloId)}${r.origen === 'usuario' ? ' (lo eligió el usuario)' : ''}`).join('; ')}.\n` : ''}El usuario puede cambiar el estilo de una escena diciéndolo («la escena 3 en ${estilos.at(-1).nombre}») o pulsándola en la etapa Guion.\n\n`
}

export function buildGuionFusionPrompt({ instrucciones = '', topic, format, durationSeconds, selectedVoice, estilos, reparto = [], cwd, marca = null, steeredNotes = [], esEdicion = false, guionPrevio = null }) {
  const palabras = Math.round(durationSeconds * 2.7)
  const pedidas = reparto.filter((r) => r.origen === 'usuario')
  const nombre = (ref) => estilos.find((e) => e.ref === ref)?.nombre || ref
  return `${instrucciones}

GUION DE UN VIDEO HECHO CON VARIOS ESTILOS. En este turno solo escribes el guion y repartes las escenas: no sintetices
voz, no escribas código, no renderices. Después, cada estilo producirá de verdad las escenas que le toquen con su
propio motor, y se unirán sobre una sola voz.

Carpeta del proyecto: "${cwd}"
Formato: ${format} · Duración: ~${durationSeconds} s (unas ${palabras} palabras) · Voz: ${selectedVoice}${marca?.habla ? ` · Español ${marca.habla}` : ''}

ESTILOS ACTIVOS (solo puedes usar estos)
${estilos.map(ficha).join('\n')}

CÓMO REPARTIR
- Lo que el usuario pida sobre un estilo en un momento concreto se cumple siempre: esa escena lleva "estiloPedido": true.${pedidas.length ? `\n- Ya eligió: ${pedidas.map((r) => `${r.tomaId} → ${nombre(r.estiloId)}`).join('; ')}. Consérvalo.` : ''}
- En lo demás decides tú con criterio de director: qué necesita ese momento de la historia y qué estilo lo domina.
  Usa todos los estilos activos al menos una vez si la duración lo permite, pero no alternes por alternar: un cambio de
  estilo es un corte fuerte y debe caer donde la historia gira (del problema a la explicación, de la escena al dato).
- Cada tramo seguido de un mismo estilo dura 3 s o más: por debajo no da tiempo a entrar en su mundo.
- Escribe "direccionVisual" pensada para el estilo que hará la escena, y di qué elemento, forma, color o gesto une el
  final de una escena con el principio de la siguiente cuando cambia el estilo.
- Si dentro de una escena conviene cambiar de estilo, añade "tomas": [{"locucion","direccionVisual","estilo","motivoEstilo"}];
  sus locuciones, unidas, son exactamente la de la escena.
${REGLAS_COHERENCIA_GUION_COMPACTAS}
${esEdicion && guionPrevio ? `\nGUION ACTUAL. Cambia solo lo que pide el usuario y conserva el resto, también el estilo de cada escena:\n${JSON.stringify(guionPrevio, null, 1)}\n` : ''}${steeredNotes.length ? `\nINDICACIONES ENVIADAS EN MITAD DEL TURNO (mandan):\n${steeredNotes.map((s) => `- ${s}`).join('\n')}\n` : ''}
PEDIDO DEL USUARIO
"${topic}"

Investiga lo necesario (los datos con su fuente en fuentes/investigacion.md). Termina con dos o tres frases que expliquen
el reparto y este bloque JSON (los valores son ejemplos):

\`\`\`json
{
  "idea": { "tema": "Título", "premisa": "Qué cuenta y para quién", "hook": "La primera frase exacta", "enfoque": "Cómo se cuenta", "audiencia": "Para quién", "puntosClave": ["…"], "cifrasClave": [], "fuentes": [{ "titulo": "Fuente", "url": "https://…" }] },
  "guion": {
    "titulo": "Título", "duracionEstimada": ${durationSeconds}, "palabrasTotales": ${palabras}, "ppm": 162, "subtitulos": false,
    "escenas": [
      { "numero": 1, "nombre": "Gancho", "duracionSegundos": 5, "locucion": "Texto exacto hablado, cifras en letras.", "direccionVisual": "Qué se ve y cómo se mueve", "palabras": 9, "estilo": "${estilos[0].ref}", "motivoEstilo": "Una frase: por qué este estilo aquí" }
    ],
    "character": null
  },
  "voz": { "textoFonetico": "Toda la locución seguida.", "vozRecomendada": "${selectedVoice}", "ppm": 162 },
  "respuestaChat": "El reparto y su porqué, en dos frases."
}
\`\`\`
"subtitulos": true solo si el usuario los pide.
<opciones>
Aprobar guion y generar la voz con ${selectedVoice}
Cambiar el estilo de una escena
Grabar mi propia voz
</opciones>`
}
