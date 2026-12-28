// Prompt de la Fase 1 del estilo «Flujo» (motion graphics): la IA investiga, busca los recursos visuales en internet,
// escribe el guion y la partitura (guiones/flujo.json), la audita con comprobar-partitura y entrega el JSON de TRAMA.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fueraDelAsar } from '../plataforma.mjs'
import { IDENTIDAD, TIPOGRAFIAS } from './partitura.mjs'
import { seccionEstiloPropio } from '../estilos-propios.mjs'
import { apisActivas } from '../apis-recursos.mjs'
import { REGLAS_COHERENCIA_GUION_COMPACTAS } from '../verificar-guion.mjs'

/** Palabras por segundo de la voz de un motion graphics (ritmo de anuncio, ~165 por minuto, pausas recortadas). */
export const PALABRAS_POR_SEGUNDO_FLUJO = 2.75

const ruta = (rel) => fueraDelAsar(fileURLToPath(new URL(rel, import.meta.url)))

/**
 * El look de los últimos videos Flujo del espacio de trabajo, en una línea cada uno: para que la IA no repita la
 * misma identidad (tipografía, paleta, superficies, movimiento) aunque el tema cambie.
 */
export function identidadesRecientes(workspaceRoot, { limite = 6 } = {}) {
  const base = join(workspaceRoot || '', 'video-projects')
  const vistos = []
  try {
    for (const nombre of readdirSync(base)) {
      const ruta = join(base, nombre, 'src', 'datos', 'partitura.json')
      try { vistos.push({ ruta, t: statSync(ruta).mtimeMs }) } catch {}
    }
  } catch { return [] }
  const lineas = []
  for (const { ruta } of vistos.sort((a, b) => b.t - a.t)) {
    if (lineas.length >= limite) break
    try {
      const p = JSON.parse(readFileSync(ruta, 'utf8'))
      if (!Array.isArray(p.escenas)) continue
      const id = p.identidad || {}
      const fondos = [...new Set(p.escenas.map((e) => e.fondo?.tipo).filter(Boolean))].slice(0, 5).join('/')
      const claros = p.escenas.filter((e) => e.fondo?.claro).length / Math.max(1, p.escenas.length)
      const rasgos = [
        id.nombre ? `«${id.nombre}»` : 'sin identidad propia (look de serie)',
        `tipografía ${p.tipografia || 'Inter'}${id.tipografiaTitulos ? ` + ${id.tipografiaTitulos}` : ''}`,
        `acento ${p.paleta?.acento ?? '?'} sobre fondos ${claros > 0.5 ? 'claros' : 'oscuros'} (${fondos})`,
        `esquinas ${id.esquinas ?? 28}px, sombra ${id.sombra ?? 'suave'}, superficie ${id.superficie ?? 'blanca'}`,
        id.movimiento && `movimiento ${id.movimiento}`, id.acabado && `acabado ${id.acabado}`,
        recursos(p)
      ].filter(Boolean)
      lineas.push(`${p.titulo || 'Sin título'}: ${rasgos.join(', ')}`)
    } catch {}
  }
  return lineas
}

/** Los recursos que más usó un video (para que el siguiente no caiga en las mismas muletillas). */
function recursos(p) {
  const n = p.escenas.length
  const hilo = p.escenas.filter((e) => e.hilo || e.transicion?.tipo === 'hilo').length
  const cuenta = {}
  for (const e of p.escenas) for (const t of new Set((e.elementos || []).map((el) => el.tipo))) cuenta[t] = (cuenta[t] || 0) + 1
  const comunes = Object.entries(cuenta).filter(([t, c]) => t !== 'texto' && t !== 'personaje' && c >= Math.max(2, n / 3)).sort((a, b) => b[1] - a[1]).map(([t, c]) => `${t} en ${c}`)
  return [hilo && `hilo de luz en ${hilo} de ${n} escenas`, comunes.length && `recursos: ${comunes.join(', ')}`].filter(Boolean).join('; ')
}

function seccionIdentidad(previas, marca) {
  const lista = previas.length
    ? `\nLOOKS DE LOS VIDEOS ANTERIORES (NO LOS REPITAS):\n${previas.map((l, i) => `  ${i + 1}. ${l}`).join('\n')}\nTu identidad debe distinguirse de TODOS en al menos cuatro rasgos (tipografía, acento y luminosidad del fondo, forma de las superficies, carácter del movimiento, acabado), y no repitas sus recursos de muletilla (si usaron el hilo de luz o tarjetas en casi todas las escenas, este video cuenta las cosas de otra manera).\n`
    : ''
  return `
IDENTIDAD PROPIA (lo primero que decides, antes del concepto)
Cada video tiene SU forma de verse y moverse, inventada para ESTE tema y ESTE público; no la del ejemplo ni la del
video anterior. Un video sobre una terminal no se ve como uno sobre café, ni uno de finanzas como uno de magia.
Pregúntate: si este tema fuera una revista, un cartel, un objeto o una época, ¿cuál sería? (un manual técnico de los
80, un cartel suizo, una libreta a lápiz, un letrero de neón, una etiqueta de laboratorio, un fanzine fotocopiado…).
De esa imagen sale todo. Escríbela en fuentes/concepto.md (nombre, referente y por qué encaja con el tema) y ponla en
la partitura como "identidad":
  "tipografia" (texto) y "identidad.tipografiaTitulos" (titulares): la tipografía que de verdad pida el referente, de
  Google Fonts o Fontshare (node <skill>/scripts/buscar-recursos.mjs fuente "<familia>" y su bloque "fuentes"), o del
  sistema (${TIPOGRAFIAS.join(', ')}). Una display con carácter vale más que diez efectos.
  "identidad": {
    "nombre": "2–4 palabras", "porque": "una frase: qué tiene del tema",
    "tipografiaTitulos": "…", "mayusculas": true|false, "espaciado": -0.04…0.2 (em), "peso": 300…900,
    "alinear": ${IDENTIDAD.alinear.join('|')} (por defecto de los textos),
    "esquinas": 0…80 (px; 0 = cortes rectos de cartel, 60 = burbujas),
    "sombra": ${IDENTIDAD.sombra.join('|')}, "borde": 0…10 (px de tinta del color del texto),
    "superficie": ${IDENTIDAD.superficie.join('|')} (cómo son las tarjetas),
    "movimiento": ${IDENTIDAD.movimiento.join('|')} (cómo llega lo que no dice cómo entra),
    "acabado": ${IDENTIDAD.acabado.join('|')} (textura sobre toda la imagen)
  }
La identidad manda en TODA la partitura: la paleta, los fondos (no repitas el mismo tipo de fondo de serie en todas
las escenas; usa los que pegan con el referente: papel, textura, negro, una foto tratada…), las entradas y acciones
que eliges, el tratamiento de las fotos y las transiciones preferidas. Las reglas de ritmo y legibilidad del estilo
se cumplen igual; lo que cambia es el carácter. Prohibido el look de serie (Inter, fondo claro con malla, acento azul,
tarjetas blancas redondeadas con sombra suave) salvo que el tema lo pida y lo justifiques.
Los ejemplos de la skill enseñan el FORMATO del JSON, no un look a copiar: no tomes su paleta, su composición ni sus
fondos.${marca?.colores || marca?.paleta ? '\nLa marca del canal trae colores: respétalos como base y construye la identidad alrededor de ellos.' : ''}
${lista}`
}

export function buildFlujoPrompt({ instrucciones, direccionIA, skillPath, topic, format, durationSeconds, selectedVoice, steeredNotes = [], marca = null, characterInfo = null, temasPrevios = '', identidadesPrevias = [], estiloPropio = null }) {
  const vertical = format !== 'horizontal'
  const palabras = Math.round(durationSeconds * PALABRAS_POR_SEGUNDO_FLUJO)
  const escenas = Math.max(3, Math.round(durationSeconds / 2.6))
  const skillDir = skillPath.replace(/\/SKILL\.md$/, '')
  const director = skillDir.replace(/video-flujo$/, 'motion-video-director') + '/SKILL.md'
  const apis = apisActivas()
  const con = (id) => apis.includes(id)
  const seccionApis = `APIS DE RECURSOS CONECTADAS: ${apis.length ? apis.join(', ') : 'ninguna'} (más LottieFiles, Iconify, Openverse y Wikimedia, sin clave). El buscador las usa solo; nunca pidas ni escribas claves.`
  const motor = ruta('./')
  const despedida = marca?.despedida || marca?.cierre?.frase || ''
  const steer = steeredNotes.length ? `\nINDICACIONES ENVIADAS EN MITAD DEL TURNO (PRIORIDAD MÁXIMA):\n${steeredNotes.map((s) => `- ${s}`).join('\n')}\n` : ''
  const personaje = characterInfo?.name
    ? `- El usuario trae un personaje: ${characterInfo.name}${characterInfo.sourcePath ? ` (sus imágenes: «${characterInfo.sourcePath}»)` : ''}. Va animado como motion graphics: lee ${skillDir}/PERSONAJES.md.`
    : '- Personaje: solo si el usuario lo pide o lo trae (si lo trae, va animado: PERSONAJES.md). Si no, no hace falta ningún elemento que viaje por todo el video; si lo quieres, que salga del tema.'

  return `<focal>
${instrucciones}
</focal>

Usa la skill video-flujo (${skillPath}). Vas a dirigir un video de MOTION GRAPHICS con el estilo FLUJO: dinamismo
absoluto (nada quieto más de 1 s salvo para leer), escenas que se transforman una en otra (nunca cortes secos sin
motivo), cada movimiento anclado a la palabra que lo nombra, recursos reales buscados en internet. Es ABIERTO a lo que
proponga el usuario: si trae un personaje, una marca, una idea de animación, se hace. Nunca contestes que el estilo no
lo permite.

LAS REGLAS DEL ESTILO SON DEL CÓMO, NO DEL QUÉ: dicen cómo se mueve, se lee y se encadena el video (ritmo, curvas,
continuidad, jerarquía, legibilidad). QUÉ se ve lo inventas tú para este tema: ningún recurso es obligatorio ni es
la firma del estilo (ni el hilo de luz, ni las tarjetas blancas, ni los rayos, ni el contador, ni el chip).
CUALQUIER TÉCNICA DE MOTION GRAPHICS: tú eliges la que mejor cuente este video (2D vectorial, 3D CGI, tipografía
cinética, texto 3D, stop motion, cut-out, rotoscopia, whiteboard, isometría, compositing, cel, morphing, collage,
procedural, UI/HUD, liquid motion, mockups, cursor, stickers, partículas, Lottie…: ${skillDir}/TECNICAS.md).
ESCENAS DE AUTOR PRIMERO: las escenas importantes (el gancho, el cierre y al menos la mitad del resto) las diseñas
enteras como "lienzo" (un componente tuyo a pantalla completa, con el kit de autor y three.js, GSAP, Lottie, SVG…:
PARTITURA.md, «Escenas de autor»). Los elementos del kit (texto, chip, tarjeta, ícono, contador) son atajos para lo
sencillo y van encima; una escena hecha solo de ícono + titular + chip es una diapositiva, no motion graphics. El
listón son los ejemplos de ejemplos/autor/ (un portátil 3D sobre un cielo real, una portada editorial con un
televisor, un contador de puntos, un texto 3D con chispas, una ciudad isométrica): composición de anuncio
profesional, una idea visual fuerte por escena, mucho oficio en la luz, la tipografía y el movimiento.
Nada (personaje, línea, objeto) pasa por encima de un texto mientras se lee.

Pedido del usuario:
"${topic}"
${steer}${temasPrevios}${estiloPropio ? seccionEstiloPropio(estiloPropio) : seccionIdentidad(identidadesPrevias, marca)}
ESPECIFICACIONES
- Formato: ${vertical ? '9:16 vertical, 1080×1920 (TikTok, Reels, Shorts): una columna, texto en x≈0,47, nada importante en los 480 px de abajo ni en los 160 de la derecha' : '16:9 horizontal, 1920×1080 (YouTube): dos o tres columnas, la palabra a un lado y lo que la prueba al otro'}.
- Duración: ~${durationSeconds} s → unas ${palabras} palabras de locución (≈165 por minuto) en unas ${escenas} escenas de 1,5–4 s.
- Voz: ${selectedVoice}. Español ${marca?.habla || 'neutro, de tú'}. Cifras en letras en la locución.
${personaje}
- Carpeta de investigación: la actual. Herramientas del motor: ${motor}

DIRECCIÓN DE MOTION GRAPHICS: diriges como la skill motion-video-director, traducida al motor de Flujo en ${skillDir}/DIRECCION-MOTION.md (léela entera: intensidad por tipo de video, estructura gancho→problema→solución→prueba→llamada, principios de animación, 60-30-10, tipografía cinética, diseño sonoro, 3D solo en los picos, Lottie y librerías para componentes, recetas, control de calidad). Consulta la skill original (${director}) en sus §3, §4, §5, §7, §8, §9, §11, §12, §14 y §15; no apliques su flujo de trabajo (bienvenida, .env, esperar el MP3, su render): TRAMA lo hace.
${seccionApis}

LEE PRIMERO (en este orden): ${skillPath}, ${skillDir}/TECNICAS.md, ${skillDir}/DIRECCION-MOTION.md, ${skillDir}/PARTITURA.md, los ejemplos de escenas de autor (${skillDir}/ejemplos/autor/guiones/flujo.json y sus componentes en ${skillDir}/ejemplos/autor/flujo/componentes/, con su render en ${skillDir}/ejemplos/autor/escenas.png: ábrelo), el kit de autor (${motor}composicion/kit/autor.tsx), y ${skillDir}/CALIDAD.md (el oficio: cadena, curvas, foco, legibilidad). No uses MEDIDAS.md ni REFERENCIAS.md como guía: miden cuatro anuncios oscuros de texto pequeño y llevan justo al look genérico que hay que evitar. Para ideas de efectos con su coreografía (maquetas, despieces, tickets, tableros, antes y después…), ${skillDir}/RECETAS.md: tómalas como punto de partida, no como plantilla.

FLUJO OBLIGATORIO DE ESTE TURNO
1. INVESTIGA el tema (search_web y lectura de fuentes primarias${con('firecrawl') ? `; con Firecrawl, node ${skillDir}/scripts/buscar-recursos.mjs web "<consulta>" y leer <url> traen las páginas enteras a fuentes/web/` : ''}): fuentes/investigacion.md con las cifras y su fuente. En motion graphics cada cifra fuerte se vuelve un contador o un gráfico.
2. IDENTIDAD Y CONCEPTO VISUAL en fuentes/concepto.md (corto): primero la línea «Intensidad: N — tipo — por qué» (DIRECCION-MOTION.md, punto 1: decide la duración de las escenas, las transiciones y cuánto sonido), después «Técnica principal: … — por qué» (TECNICAS.md, la que mejor cuente ESTE tema; una o dos de apoyo como mucho), después la IDENTIDAD PROPIA (arriba), después la paleta que sale de ella (fondo, texto, UN acento, secundario), si algo viaja por el video (solo si este tema lo pide) y la CADENA de transiciones contada en una frase («el número se acerca hasta llenar la pantalla → de su color sale la frase → …»).
   En el mismo concepto, UNA LÍNEA POR ESCENA con su técnica, su idea visual (qué objeto, qué composición, qué se mueve), si es escena de autor, su encuadre y el sitio del personaje («número enorme arriba a la izquierda, gato abajo a la derecha señalándolo, rayos detrás»): ninguna escena puede ser la anterior con otro texto (CALIDAD.md, puntos 9 y 10).
3. GUION en guiones/guion.md: gancho en los primeros 2 s, frases de 3–9 palabras, una idea por escena${despedida ? `, y cierra con la despedida de la marca: «${despedida}»` : ''}.
${REGLAS_COHERENCIA_GUION_COMPACTAS}
4. RECURSOS: busca y baja lo que se ve (íconos, logos, fotos con licencia, capturas de páginas reales) con
   node ${skillDir}/scripts/buscar-recursos.mjs icono|logo|foto|captura … (desde esta carpeta; ver RECURSOS.md). ABRE cada imagen y quédate con las que se entienden en medio segundo. Lo que adjuntó el usuario va a recursos/usuario/.
   ${con('pexels') || con('pixabay') ? `Con Pexels/Pixabay conectados, busca también CLIPS de video reales (clip "<consulta>"${vertical ? ' --vertical' : ''}) para una o dos escenas clave: un fondo en movimiento real sube mucho el nivel. ` : ''}Para íconos o detalles animados, lottie "<consulta>" (LottieFiles) y el elemento "lottie". ${con('pexels') || con('unsplash') || con('pixabay') ? 'Las fotos salen primero de los bancos profesionales conectados. ' : ''}
   No te quedes en íconos: por cada cosa que nombra la voz (el lugar, el objeto, la empresa, la gente) busca su FOTO real (foto … --recortar para tener también el sujeto recortado) y al menos una TEXTURA (textura paper|concrete|metal…) para salir del neón. Las fotos van tratadas (trato: duotono, byn, tinte) para que combinen con la paleta.
5. ESCENAS DE AUTOR Y PARTITURA: escribe los lienzos en flujo/componentes/<Nombre>.tsx (uno por escena de autor, con la técnica elegida, el kit de autor y las librerías; todo en función de t, anclado a "momentos" o en('palabras')) y la partitura en guiones/flujo.json (PARTITURA.md): cada escena con su "locucion" (las mismas palabras del guion, en orden), su "lienzo" o sus elementos (o los dos), y "transicion" orgánica. Empieza por el gancho y ensáyalo pronto: es el lienzo que más tiene que brillar.
6. AUDITA: node ${motor}comprobar-partitura.mjs guiones/flujo.json --formato ${vertical ? 'vertical' : 'horizontal'}
   Corrige hasta que no quede ningún ✘ (los ⚠ que dejes, decididos a propósito).
   SONIDO: con el MCP sonido-trama decide el plan siguiendo el diseño sonoro de DIRECCION-MOTION.md (punto 6) y la intensidad.${con('freesound') ? ` Freesound conectado: buscar-recursos.mjs sfx "<sonido>" baja efectos CC0 a sonido/efectos/ para elegir los de cada categoría (whoosh, golpe, pop, tick, riser).` : ''}${con('elevenlabs') ? ' ElevenLabs conectado: genera como mucho uno o dos efectos a medida para el golpe principal (sfx --generar "…").' : ''}
7. ENSAYA Y MIRA (obligatorio, siempre): node ${motor}probar.mjs guiones/flujo.json ensayo --formato ${vertical ? 'vertical' : 'horizontal'}
   Renderiza con una voz estimada y deja en ensayo/render-*/revision/ la hoja por escena (escenas.png: tres cuadros de cada escena con su número y su locución), cada escena en grande (escena-NN.png) y REVISAR.md. ABRE escenas.png y las escena-NN.png que tengan dudas y contesta la lista de REVISAR.md escena por escena: texto tapado o cortado, lo que manda, que se vea distinta de la anterior, algo que mirar, el personaje bien puesto, entradas y salidas, gancho y cierre. Responde también el CONTROL DE CALIDAD DE DIRECTOR (DIRECCION-MOTION.md, punto 11). Anota en fuentes/revision.md lo que viste y lo que cambiaste, corrige la partitura y vuelve a ensayar hasta que todo salga sí y probar.mjs no marque ✘ de partitura ni de movimiento (como mucho tres vueltas; si algo no se arregla, dilo en la respuesta). La parte «Estilo (informativo)» del ensayo no es una meta: ignórala si choca con la escena. La pregunta de verdad: ¿cada escena está al nivel de un anuncio profesional y de los ejemplos de ejemplos/autor/? Si no, rehaz el lienzo (más luz, mejor tipografía, más aire, una idea visual más fuerte).
8. GUARDA guiones/guion.md y guiones/flujo.json y entrega el JSON de abajo: en "guion.escenas", una por escena de la partitura con su "locucion" idéntica y en "direccionVisual" lo que se ve y cómo pasa a la siguiente.

PORTADA: "portada" en la partitura ({"titulo": 2–5 palabras, "destacado": la palabra en el acento}) y, si quieres, "t" (el segundo del cuadro de portada).

${direccionIA}
Termina tu respuesta con un resumen breve en español (la identidad propia y su porqué, el concepto y la cadena de transiciones, en tres líneas) y este bloque JSON (los valores son ejemplos):

\`\`\`json
{
  "idea": {
    "tema": "Título atractivo",
    "premisa": "Qué cuenta el video y para quién, en dos frases.",
    "hook": "La primera frase exacta de la locución",
    "enfoque": "Motion graphics Flujo: la identidad propia (nombre y referente) y la cadena",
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

/**
 * Edit of an already delivered Flujo video: the user asked for a visual change in the chat. The voice is approved and
 * fixed, so the AI only rewrites what is seen (guiones/flujo.json and its canvases) and leaves every "locucion" intact.
 */
export function buildEdicionFlujoPrompt({ instrucciones, skillPath, format, notas = [], historial = [], avisos = [], characterInfo = null }) {
  const vertical = format !== 'horizontal'
  const skillDir = skillPath.replace(/\/SKILL\.md$/, '')
  const motor = ruta('./')
  const fmt = vertical ? 'vertical' : 'horizontal'
  const personaje = characterInfo?.name || characterInfo?.sourcePath
    ? `- Personaje pedido: ${characterInfo.name || ''}${characterInfo.sourcePath ? ` (sus imágenes: «${characterInfo.sourcePath}»)` : ''}.`
    : '- Si el cambio nombra un personaje (p. ej. la mascota del canal), búscalo en las notas de memoria del espacio de trabajo y en las carpetas que el usuario haya usado antes; cópialo a recursos/usuario/.'
  return `<focal>
${instrucciones}
</focal>

EDICIÓN DE UN VIDEO FLUJO YA ENTREGADO. El usuario pidió un cambio en el video y hay que APLICARLO, no preguntar.
No le pidas que elija entre opciones ni le devuelvas preguntas: decide tú con criterio de director lo que no dijo.

CAMBIO PEDIDO (prioridad máxima):
${notas.map((n) => `- ${n}`).join('\n')}
${historial.length ? `\nCONVERSACIÓN RECIENTE (contexto del pedido, del más antiguo al más nuevo):\n${historial.map((h) => `- ${h}`).join('\n')}\n` : ''}${avisos.length ? `\nAVISOS DE LA AUDITORÍA DEL ÚLTIMO VIDEO (si el pedido habla de la auditoría, los avisos o el movimiento, corrígelos todos; los que sean a propósito, dilo):\n${avisos.map((a) => `- ${a}`).join('\n')}\n` : ''}
REGLAS
- La voz ya está grabada y aprobada: NO cambies ninguna "locucion" de guiones/flujo.json (mismas palabras, mismo orden) ni guiones/guion.md.
- Cambia solo lo que el pedido toca: elementos, lienzos (flujo/componentes/*.tsx), recursos, transiciones y música. Conserva el resto.
- La calidad de la voz (volumen, ruido, graves, agudos) la mejora TRAMA por su cuenta en este mismo montaje: no proceses audio de voz ni pidas que suban archivos.
- Música: la que suena está en sonido/plan.json («musica.archivo» y «musica.inicio», en segundos de esa pista). Para quitar o adelantar una parte de una canción no la adivines por la forma de onda: escúchala con node ${ruta('../')}oido.mjs <archivo> (transcribe la letra con sus tiempos), corta con ffmpeg a un archivo NUEVO en sonido/musica/ (fundido de 0,02 s, sin tocar el original), ponlo en el plan y vuelve a escucharlo para confirmar en qué palabra abre. Si el plan ya cumple lo pedido, déjalo.
- Antes de cambiar algo mira si un turno anterior ya lo dejó hecho: verifica y completa, no lo rehagas.
${personaje} Para animarlo lee ${skillDir}/PERSONAJES.md. Nada pasa por encima de un texto mientras se lee.
- Carpeta de investigación: la actual. Skill: ${skillPath}. Partitura: ${skillDir}/PARTITURA.md.

PASOS
1. Lee guiones/flujo.json y lo que el pedido toca.
2. Aplica el cambio en guiones/flujo.json (y en los lienzos si hace falta).
3. AUDITA: node ${motor}comprobar-partitura.mjs guiones/flujo.json --formato ${fmt}  — corrige hasta que no quede ningún ✘.
4. ENSAYA una vez: node ${motor}probar.mjs guiones/flujo.json ensayo --formato ${fmt}  — abre ensayo/render-*/revision/escenas.png y confirma que el cambio se ve.
5. Responde en dos o tres líneas qué cambiaste.`
}
