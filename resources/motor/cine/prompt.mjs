// Prompts of «Realista»: phase 1 leaves the plan, the guides and the key images; an edit changes only what was asked.
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'

const DIRECCION = (skillPath) => join(dirname(dirname(skillPath)), 'direccion-cine', 'SKILL.md')
const EMPEZADA = (cwd) => existsSync(join(cwd, 'cine', 'secuencia.json'))

export function buildCinePrompt({ instrucciones, direccionIA, skillPath, topic, format, durationSeconds, cwd, steeredNotes = [], temasPrevios = '' }) {
  return `<focal>
${instrucciones}
</focal>

Usa la skill video-cine-secuencia: lee ${skillPath} entera antes de escribir nada. Eres quien dirige: una escena realista con acabado de película, con voz o muda según lo que pida la historia, hecha con clips de Google Flow que se continúan uno a otro.

Antes de escribir la secuencia, DIRIGE: lee ${DIRECCION(skillPath)} entera. De ahí salen la historia en una frase, la lista de momentos, el recorrido por el lugar, lo que hacen las manos y el objeto que vuelve. Escríbelo en «direccion» y resuelve los avisos de dirección que dé revisar_secuencia.

Pedido del usuario:
"${topic}"
${steeredNotes.length ? `\nINDICACIONES ENVIADAS EN MITAD DEL TURNO (PRIORIDAD MÁXIMA):\n${steeredNotes.map((s) => `- ${s}`).join('\n')}\n` : ''}${temasPrevios}
ESPECIFICACIONES
- Formato: ${format === 'vertical' ? '9:16 vertical' : '16:9 horizontal'}. Duración: ~${durationSeconds} s entre todos los tramos. Con Omni cada segundo cuesta 3 créditos: no pases de la duración pedida. Si la historia pide más, dilo en el resumen con sus segundos y créditos.
- Carpeta del video: la actual. Herramientas: MCP \`cine\` (dibujar_guia, pintar_clave, escuchar_musica, revisar_secuencia) e \`imagenes-web\` (buscar_imagenes, guardar_imagen).
- VOZ: decide si alguien habla con la regla «¿Lleva voz?» de la skill y escribe SIEMPRE «voces» en la secuencia ([] si es muda). Si el usuario, su referencia o la idea aprobada llevan voz, diálogo o frases, la escena LLEVA voz: no la quites. Si es muda, di por qué en una frase de tu resumen.
- UNA SOLA ESCENA: si todo pasa en el mismo lugar y momento, una sola toma, y esa toma RECORRE el lugar: no es una cámara quieta. Un clip por acción, de 4 a 8 s: cada uno sigue del último cuadro real del anterior y se unen donde cámara y personajes están quietos. Cámara firme. Sin parpadeos: un personaje conocido enseña la cara desde la primera clave, o su giro se ve y llega a una clave de frente («hasta» y toma «unida», en la skill).
- LUZ: escribe «iluminacion» completa, capa por capa, según «La luz por capas» de direccion-cine. Con volumen, pero que se vea todo a la primera: contraste «medio» salvo que la historia pida noche. Pon las mismas fuentes en cada guía 3D con luz(…). Si pintar_clave avisa que salió plana u oscura, repinta.
- MÚSICA: no hay una fija. Sale de lo que pida el usuario, de su referencia (óyela con escuchar_musica) o de la historia, en ese orden, y va con «musicaPorque».
- INVESTIGA ANTES DE ESCRIBIR: haz la lista de TODO lo que la historia nombra y existe de verdad (personajes, el lugar por fuera y por dentro, objetos, ropa, gestos, sonidos) y mira fotos reales de cada cosa con buscar_imagenes; lee también su página (tu buscador o la wiki). Nada de memoria. Guarda las buenas y ponlas en «originales» con su «tipo» (personaje, lugar u objeto) antes de pintar: TRAMA compara personajes Y escenario con ellas antes de cobrar y después de cada clip. Deja lo que averiguaste y sus enlaces en guiones/investigacion.md.
- Lo que el usuario pida de color, música, efectos o cámara va en la secuencia tal como lo pidió; lo que no diga, lo decides tú con criterio.
- PROHIBIDO generar clips, abrir Google Flow o renderizar el video: TRAMA lo hace cuando el usuario apruebe el precio.
${EMPEZADA(cwd) ? '- YA HAY una secuencia en cine/secuencia.json: es la película en curso. Cambia SOLO lo que se pide y conserva las claves, guías e ids que no cambian.\n' : ''}
SIGUE EL «ORDEN DE TRABAJO» DE LA SKILL COMPLETO: secuencia, guiones/guion.md, TODAS las guías dibujadas y miradas, TODAS las claves pintadas y comparadas, y revisar_secuencia sin errores.

${direccionIA}
Termina con un resumen breve en español (la historia, las tomas y dónde corta) y este bloque JSON. Una escena por tramo, en orden; "locucion" son las frases de «voces» que se oyen en ese tramo, o "" si en él nadie habla:

\`\`\`json
{
  "idea": { "tema": "Título", "premisa": "Qué pasa, en dos frases", "hook": "La primera imagen", "enfoque": "Realista", "audiencia": "Para quién", "puntosClave": ["Momento 1", "Momento 2"], "cifrasClave": [], "fuentes": [], "marcas": [] },
  "guion": {
    "titulo": "Título", "duracionEstimada": ${durationSeconds}, "palabrasTotales": 9, "ppm": 36,
    "escenas": [{ "numero": 1, "nombre": "T1 · caida", "duracionSegundos": 5, "locucion": "¿Sigues aquí? Te dije que volvía en cinco minutos.", "direccionVisual": "Encuadre, acción, cámara, luz y sonido", "palabras": 9 }],
    "character": null, "textoCompletoMd": "# Título\\n\\n..."
  },
  "respuestaChat": "La historia, las tomas, los cortes y qué se oye.",
  "opciones": ["Cambiar el final", "Otro acabado de color", "Otra música"]
}
\`\`\``
}

export function buildEdicionCinePrompt({ instrucciones, skillPath, notas = [], historial = [], avisos = [] }) {
  return `<focal>
${instrucciones}
</focal>

EDICIÓN DE UN VIDEO «REALISTA» YA ESCRITO. Lee ${skillPath}. El usuario pidió un cambio y hay que APLICARLO en cine/secuencia.json, no preguntar.

CAMBIO PEDIDO (prioridad máxima):
${notas.map((n) => `- ${n}`).join('\n')}
${historial.length ? `\nCONVERSACIÓN RECIENTE:\n${historial.map((h) => `- ${h}`).join('\n')}\n` : ''}${avisos.length ? `\nAVISOS DEL ÚLTIMO VIDEO:\n${avisos.map((a) => `- ${a}`).join('\n')}\n` : ''}
Si el cambio toca lo que pasa en la escena (más vida, más movimiento, otra historia, «se siente plana»), lee antes ${DIRECCION(skillPath)} y rehaz los momentos y «direccion», no solo los adjetivos.

REGLAS
- Cada clip ya está pagado. Elige el camino más barato que cumpla el pedido: primero acabado, eventos, música, ritmo y «usar» (gratis); solo si no alcanza, el prompt o la clave de un tramo.
- Las frases con quien «off» (texto, momento, tono) y «subtitulos» se cambian gratis. Una frase «camara» va dentro del clip: tocarla lo vuelve a pagar. Si piden voz o palabras y la escena es muda, añade «voces» en off sin tocar los clips.
- Si la cámara tiembla, baja «acabado.camara»; si un cambio se nota, recorta con «usar»; si una caminata parece flotar, marca «paso». Las tres cosas son gratis. Si no alcanza, une las dos partes con un clip puente corto (toma «unida», en la skill) y di su precio. Si tampoco se puede, un cambio de encuadre o de cámara con motivo; «parpadeo» es la última opción.
- No toques el look, la iluminación, el reparto ni los prompts de los tramos que no cambian: volverían a costar.
- Si piden otra música, cambia «musica» y «animo» según lo pedido o la referencia (escuchar_musica): es gratis.
- Si un personaje, un lugar o un objeto conocido no se parece, busca su original (buscar_imagenes), ponlo en «originales» con su «tipo» y repinta las claves donde sale; di que esos clips se vuelven a pagar.
- Si cambia una clave, corrige su guía, dibújala, píntala con las otras claves como referencia y mírala.
- PROHIBIDO generar clips o renderizar: lo hace TRAMA después.
Termina con revisar_secuencia sin errores y responde solo con lo que cambiaste.`
}
