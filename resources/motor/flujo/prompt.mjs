// Prompt de la Fase 1 del estilo «Flujo» (motion graphics): la IA investiga, busca los recursos visuales en internet,
// escribe el guion y la partitura (guiones/flujo.json), la audita con comprobar-partitura y entrega el JSON de TRAMA.
import { fileURLToPath } from 'node:url'

/** Palabras por segundo de la voz de un motion graphics (ritmo de anuncio, ~165 por minuto, pausas recortadas). */
export const PALABRAS_POR_SEGUNDO_FLUJO = 2.75

const ruta = (rel) => fileURLToPath(new URL(rel, import.meta.url)).replace(/app\.asar(?=\/|$)/, 'app.asar.unpacked')

export function buildFlujoPrompt({ instrucciones, direccionIA, skillPath, topic, format, durationSeconds, selectedVoice, steeredNotes = [], marca = null, characterInfo = null, temasPrevios = '' }) {
  const vertical = format !== 'horizontal'
  const palabras = Math.round(durationSeconds * PALABRAS_POR_SEGUNDO_FLUJO)
  const escenas = Math.max(3, Math.round(durationSeconds / 2.6))
  const skillDir = skillPath.replace(/\/SKILL\.md$/, '')
  const motor = ruta('./')
  const despedida = marca?.despedida || marca?.cierre?.frase || ''
  const steer = steeredNotes.length ? `\nINDICACIONES ENVIADAS EN MITAD DEL TURNO (PRIORIDAD MÁXIMA):\n${steeredNotes.map((s) => `- ${s}`).join('\n')}\n` : ''
  const personaje = characterInfo?.name
    ? `- El usuario trae un personaje: ${characterInfo.name}${characterInfo.sourcePath ? ` (sus imágenes: «${characterInfo.sourcePath}»)` : ''}. Va animado como motion graphics: lee ${skillDir}/PERSONAJES.md.`
    : '- Personaje: solo si el usuario lo pide o lo trae (si lo trae, va animado: PERSONAJES.md). Si no, el elemento conductor es otro (el hilo de luz, el logo, una forma).'

  return `<focal>
${instrucciones}
</focal>

Usa la skill video-flujo (${skillPath}). Vas a dirigir un video de MOTION GRAPHICS con el estilo FLUJO: dinamismo
absoluto (nada quieto más de 1 s salvo para leer), escenas que se transforman una en otra (nunca cortes secos sin
motivo), cada movimiento anclado a la palabra que lo nombra, recursos reales buscados en internet. Es ABIERTO a lo que
proponga el usuario: si trae un personaje, una marca, una idea de animación, se hace (con un componente propio si no
cabe en los elementos de serie). Nunca contestes que el estilo no lo permite.

Pedido del usuario:
"${topic}"
${steer}${temasPrevios}
ESPECIFICACIONES
- Formato: ${vertical ? '9:16 vertical, 1080×1920 (TikTok, Reels, Shorts): una columna, texto en x≈0,47, nada importante en los 480 px de abajo ni en los 160 de la derecha' : '16:9 horizontal, 1920×1080 (YouTube): dos o tres columnas, la palabra a un lado y lo que la prueba al otro'}.
- Duración: ~${durationSeconds} s → unas ${palabras} palabras de locución (≈165 por minuto) en unas ${escenas} escenas de 1,5–4 s.
- Voz: ${selectedVoice}. Español ${marca?.habla || 'neutro, de tú'}. Cifras en letras en la locución.
${personaje}
- Carpeta de investigación: la actual. Herramientas del motor: ${motor}

LEE PRIMERO (en este orden): ${skillPath}, ${skillDir}/CALIDAD.md, ${skillDir}/MEDIDAS.md (los números de las referencias: escenas de ~0,8 s, 1–3 palabras que viven ≤ 1 s, un solo acento, mucho aire, movimientos que salen rápido y frenan, eventos en el pulso), ${skillDir}/PARTITURA.md, y mira ${skillDir}/ejemplos/apps/guiones/flujo-${vertical ? 'vertical' : 'horizontal'}.json.

FLUJO OBLIGATORIO DE ESTE TURNO
1. INVESTIGA el tema (search_web y lectura de fuentes primarias): fuentes/investigacion.md con las cifras y su fuente. En motion graphics cada cifra fuerte se vuelve un contador o un gráfico.
2. CONCEPTO VISUAL en fuentes/concepto.md (corto): paleta (fondo, texto, UN acento, secundario), el elemento conductor que cose el video y la CADENA de transiciones contada en una frase («el número se acerca hasta llenar la pantalla → de su color sale la frase → …»).
   En el mismo concepto, UNA LÍNEA POR ESCENA con su encuadre, su fondo y el sitio del personaje («número enorme arriba a la izquierda, gato abajo a la derecha señalándolo, rayos detrás»): ninguna escena puede ser la anterior con otro texto (CALIDAD.md, puntos 9 y 10).
3. GUION en guiones/guion.md: gancho en los primeros 2 s, frases de 3–9 palabras, una idea por escena${despedida ? `, y cierra con la despedida de la marca: «${despedida}»` : ''}.
4. RECURSOS: busca y baja lo que se ve (íconos, logos, fotos con licencia, capturas de páginas reales) con
   node ${skillDir}/scripts/buscar-recursos.mjs icono|logo|foto|captura … (desde esta carpeta; ver RECURSOS.md). ABRE cada imagen y quédate con las que se entienden en medio segundo. Lo que adjuntó el usuario va a recursos/usuario/.
   No te quedes en íconos: por cada cosa que nombra la voz (el lugar, el objeto, la empresa, la gente) busca su FOTO real (foto … --recortar para tener también el sujeto recortado) y al menos una TEXTURA (textura paper|concrete|metal…) para salir del neón. Las fotos van tratadas (trato: duotono, byn, tinte) para que combinen con la paleta.
5. PARTITURA en guiones/flujo.json (formato en PARTITURA.md): cada escena con su "locucion" (las mismas palabras del guion, en orden), fondo, cámara, elementos con "entra"/"acciones" anclados con "en" a palabras de su locución, y "transicion" orgánica que nace de un elemento ("de"/"a"). Si algo no cabe, escribe un componente propio en flujo/componentes/<Nombre>.tsx.
6. AUDITA: node ${motor}comprobar-partitura.mjs guiones/flujo.json --formato ${vertical ? 'vertical' : 'horizontal'}
   Corrige hasta que no quede ningún ✘ (los ⚠ que dejes, decididos a propósito).
7. ENSAYA Y MIRA (obligatorio, siempre): node ${motor}probar.mjs guiones/flujo.json ensayo --formato ${vertical ? 'vertical' : 'horizontal'}
   Renderiza con una voz estimada y deja en ensayo/render-*/revision/ la hoja por escena (escenas.png: tres cuadros de cada escena con su número y su locución), cada escena en grande (escena-NN.png) y REVISAR.md. ABRE escenas.png y las escena-NN.png que tengan dudas y contesta la lista de REVISAR.md escena por escena: texto tapado o cortado, lo que manda, que se vea distinta de la anterior, algo que mirar, el personaje bien puesto, entradas y salidas, gancho y cierre. Anota en fuentes/revision.md lo que viste y lo que cambiaste, corrige la partitura y vuelve a ensayar hasta que todo salga sí y probar.mjs no marque ✘ (como mucho tres vueltas; si algo no se arregla, dilo en la respuesta).
8. GUARDA guiones/guion.md y guiones/flujo.json y entrega el JSON de abajo: en "guion.escenas", una por escena de la partitura con su "locucion" idéntica y en "direccionVisual" lo que se ve y cómo pasa a la siguiente.

PORTADA: "portada" en la partitura ({"titulo": 2–5 palabras, "destacado": la palabra en el acento}) y, si quieres, "t" (el segundo del cuadro de portada).

${direccionIA}
Termina tu respuesta con un resumen breve en español (el concepto y la cadena de transiciones en dos líneas) y este bloque JSON (los valores son ejemplos):

\`\`\`json
{
  "idea": {
    "tema": "Título atractivo",
    "premisa": "Qué cuenta el video y para quién, en dos frases.",
    "hook": "La primera frase exacta de la locución",
    "enfoque": "Motion graphics Flujo: el elemento conductor y la cadena",
    "audiencia": "Para quién es",
    "puntosClave": ["Idea 1", "Idea 2", "Idea 3"],
    "cifrasClave": [{ "dato": "Qué mide", "valor": "Cifra", "fuente": "Fuente primaria" }],
    "fuentes": [{ "titulo": "Fuente", "url": "https://...", "citas": [] }],
    "marcas": []
  },
  "guion": {
    "titulo": "Título del video",
    "duracionEstimada": ${durationSeconds},
    "palabrasTotales": ${palabras},
    "ppm": 165,
    "escenas": [
      {
        "numero": 1,
        "nombre": "Gancho",
        "duracionSegundos": 2.5,
        "locucion": "Cada día nacen cien mil apps nuevas.",
        "direccionVisual": "El contador rueda hasta cien mil y la cámara lo atraviesa (zoom) hacia el golpe de color.",
        "palabras": 7
      }
    ],
    "character": null,
    "textoCompletoMd": "# Título\\n\\nCada día nacen cien mil apps nuevas. ..."
  },
  "voz": {
    "textoFonetico": "Toda la locución seguida, con cifras en letras.",
    "vozRecomendada": "${selectedVoice}",
    "lufsObjetivo": -16.0,
    "ppm": 165
  },
  "respuestaChat": "El concepto, la cadena de transiciones y los recursos que se buscaron.",
  "opciones": [
    "Aprobar guion y generar la voz con ${selectedVoice}",
    "Más ritmo: escenas más cortas",
    "Cambiar la paleta",
    "Grabar mi propia voz"
  ]
}
\`\`\`
Termina tu respuesta con las opciones en el bloque <opciones>...</opciones>.`
}
