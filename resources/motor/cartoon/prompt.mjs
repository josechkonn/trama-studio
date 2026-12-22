// Prompt de la Fase 1 del estilo «Cartoon 3D» (skill claude-animated-shorts): la IA busca la historia real, escribe
// el guion con la fórmula de la skill, copia la plantilla del puente y escribe el corto (story.ts y lo que haga falta
// del mundo y del reparto), lo audita con comprobar-historia, lo mira en fotos y entrega el JSON de TRAMA.
import { fileURLToPath } from 'node:url'
import { fueraDelAsar } from '../plataforma.mjs'
import { REGLAS_COHERENCIA_GUION_COMPACTAS } from '../verificar-guion.mjs'

/** Palabras por segundo de la voz (la referencia: 3,7 en inglés, rápida y pareja; en español ~3). */
export const PALABRAS_POR_SEGUNDO_CARTOON = 3.0

const ruta = (rel) => fueraDelAsar(fileURLToPath(new URL(rel, import.meta.url)))

/** Los tiempos de la fórmula para una duración cualquiera (la skill la midió en cortos de 55–70 s). */
export function formulaPara(segundos) {
  const corto = segundos < 35
  return corto
    ? 'gancho (la paradoja como hecho, 1 frase) → escenario (1 línea) → acción en 2 golpes que crecen → el chasquido → explicación con una analogía cotidiana (1–2 frases) → remate irónico'
    : segundos < 50
      ? 'gancho → escenario → acción en 3 golpes → chasquido → «Por suerte… / Por desgracia…» → «Verás,» + analogía cotidiana → consecuencia → remate'
      : 'gancho → escenario (año, lugar, orgullo) → acción en 3–4 golpes, cada uno un poco más grande → chasquido → «Por suerte… / Por desgracia…» → «Verás,» + analogía cotidiana → consecuencia (la regla que dejó) → remate que vuelve al principio'
}

export function buildCartoonPrompt({ instrucciones, direccionIA, skillPath, topic, format, durationSeconds, selectedVoice, steeredNotes = [], marca = null, temasPrevios = '' }) {
  const vertical = format !== 'horizontal'
  const palabras = Math.round(durationSeconds * PALABRAS_POR_SEGUNDO_CARTOON)
  const tomas = Math.max(3, Math.round(durationSeconds / 4.4))
  const skillDir = skillPath.replace(/\/SKILL\.md$/, '')
  const motor = ruta('./')
  const fmt = vertical ? 'vertical' : 'horizontal'
  const steer = steeredNotes.length ? `\nINDICACIONES ENVIADAS EN MITAD DEL TURNO (PRIORIDAD MÁXIMA):\n${steeredNotes.map((s) => `- ${s}`).join('\n')}\n` : ''

  return `<focal>
${instrucciones}
</focal>

Usa la skill video-cartoon-3d (${skillPath}): es la skill claude-animated-shorts tal cual, en TRAMA. Vas a hacer un CORTO
ANIMADO de historia: personajes 2D planos con tinta en un mundo 3D pintado (three.js dentro de Remotion), contorno negro
en el mundo, desenfoque de lente, cámaras que se deslizan y empujan sin parar, voz narrada, banda y efectos sintetizados.
La historia, los personajes y la voz son SIEMPRE propios: la referencia es solo para el look.

Pedido del usuario:
"${topic}"
${steer}${temasPrevios}
ESPECIFICACIONES
- Formato: ${vertical ? '9:16 vertical, 1080×1920 (TikTok, Reels, Shorts)' : '16:9 horizontal, 1920×1080 (YouTube): encuadres más abiertos, el sujeto a un tercio y el mundo a los lados'}.
- Duración: ~${durationSeconds} s (la elige el usuario) → unas ${palabras} palabras (~3 por segundo, ritmo rápido y parejo, casi sin pausas) en unas ${tomas} tomas.
- Fórmula para ${durationSeconds} s: ${formulaPara(durationSeconds)}. El video acaba en la última palabra.
- Voz: ${selectedVoice}, un solo tono. Español ${marca?.habla || 'neutro'}. Cifras en letras en la locución.
- Sin subtítulos ni rótulos dentro del video. Los chistes son datos reales investigados.
- Carpeta del video: la actual. Herramientas del motor: ${motor}

LEE PRIMERO (en este orden): ${skillPath}, ${skillDir}/HISTORIA.md, y mira los ejemplos ${skillDir}/ejemplos/puente/ (el mundo del puente reutilizado) y ${skillDir}/ejemplos/pisa/ (un mundo y personajes nuevos con escena.ts).

FLUJO OBLIGATORIO DE ESTE TURNO
1. TEMA Y DATOS: una historia real y sorprendente con causa y efecto físicos (que se vea) y una analogía cotidiana que la explique. Los datos con su fuente arriba de fuentes/investigacion.md.
2. GUION en guiones/guion.md (solo la locución, una frase por línea): la fórmula de arriba; nunca describas lo que ya se ve.
${REGLAS_COHERENCIA_GUION_COMPACTAS}
3. EL CORTO: copia la plantilla (cp -R ${motor}plantilla cartoon) y escribe cartoon/story.ts con la historia (SHOTS, XFADE, FLASH_AT, CAMS, KICKS, DOF, FOREGROUND), todo anclado a las palabras con pal("palabra") / seg("palabra") de palabras.ts (nunca cuadros a mano; ancla a palabras, no a cifras).
   EL SITIO Y LA GENTE SON LIBRES: la historia puede pasar donde sea y con quien sea. Si no es el pueblo del puente, escribe cartoon/escena.ts (construir / animar / reparto) y cambia world.ts por el escenario genérico; inventa los personajes con Outfit (+ sombrero / encima) o con un dibujo propio en Pen. El look (lights, shade, ink, lensblur, grade, cardshade, escenario) no se toca. Detalles y lo aprendido en HISTORIA.md.
   Además cartoon/sonido.json (música por secciones, efectos y ambientes anclados a palabras) y cartoon/portada.json ({"titulo": 2–5 palabras, "destacado": una de ellas, "en": la palabra del cuadro de portada}).
4. AUDITA: node ${motor}comprobar-historia.mjs . --formato ${fmt} --voz-estimada
   Corrige hasta que no quede ningún ✘ (los ⚠ que dejes, decididos a propósito y anotados en fuentes/revision.md).
5. MIRA (obligatorio): node ${motor}fotos.mjs . out/fotos/x_ <un cuadro por toma, separados por comas> 0.5 --formato ${fmt} --voz-estimada
   ABRE cada foto y revisa las trampas de lectura (cámaras dentro de casas, objetos gigantes pegados a la lente, caras tapadas, gente fuera de cuadro, nada legible) y mide el look: python3 ${motor}comprobar-look.py out/fotos/x_*.jpg (arregla los ⚠ con sus consejos: relieve de verdad para la tinta, albedos con croma, nada lavado). Corrige y vuelve a mirar (como mucho tres vueltas). Si tienes las referencias (node ${motor}traer-referencias.mjs), compara con python3 ${motor}hoja-comparada.py.
6. GUARDA y entrega el JSON de abajo: en "guion.escenas", una por toma de SHOTS con su "locucion" (las palabras de la voz que caen en ella) y en "direccionVisual" el encuadre, la acción y la cámara.

${direccionIA}
Termina tu respuesta con un resumen breve en español (la historia y las tomas en dos líneas) y este bloque JSON (los valores son ejemplos):

\`\`\`json
{
  "idea": {
    "tema": "Título atractivo",
    "premisa": "Qué cuenta el corto y para quién, en dos frases.",
    "hook": "La primera frase exacta de la locución",
    "enfoque": "Cartoon 3D: la historia real, la analogía y el remate",
    "audiencia": "Para quién es",
    "puntosClave": ["Golpe 1", "Golpe 2", "Golpe 3"],
    "cifrasClave": [{ "dato": "Qué mide", "valor": "Cifra", "fuente": "Fuente primaria" }],
    "fuentes": [{ "titulo": "Fuente", "url": "https://...", "citas": [] }],
    "marcas": []
  },
  "guion": {
    "titulo": "Título del corto",
    "duracionEstimada": ${durationSeconds},
    "palabrasTotales": ${palabras},
    "ppm": 180,
    "escenas": [
      {
        "numero": 1,
        "nombre": "Gancho",
        "duracionSegundos": 4.5,
        "locucion": "Setenta y cuatro soldados tiraron un puente de hierro solo caminando.",
        "direccionVisual": "3/4 de frente a la columna que marcha; corte a la primera fila a la altura de los ojos; flash blanco.",
        "palabras": 11
      }
    ],
    "character": null,
    "textoCompletoMd": "# Título\\n\\nSetenta y cuatro soldados ..."
  },
  "voz": {
    "textoFonetico": "Toda la locución seguida, con cifras en letras.",
    "vozRecomendada": "${selectedVoice}",
    "lufsObjetivo": -15.0,
    "ppm": 180
  },
  "respuestaChat": "La historia, las tomas y lo que se revisó en las fotos.",
  "opciones": [
    "Aprobar guion y generar la voz con ${selectedVoice}",
    "Gancho más fuerte",
    "Otra analogía para la explicación",
    "Grabar mi propia voz"
  ]
}
\`\`\`
Termina tu respuesta con las opciones en el bloque <opciones>...</opciones>.`
}
