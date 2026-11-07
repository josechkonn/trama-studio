// Prompt de la Fase 1 del estilo «Tutorial web»: la IA explora la web con el MCP navegador-trama, escribe el guion
// con la locución y los pasos del cursor anclados a sus palabras, ensaya cada escena y entrega el JSON del proyecto.
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'

/** Palabras por segundo de una locución de tutorial: más pausada que un explicativo (≈ 140 por minuto). */
export const PALABRAS_POR_SEGUNDO_TUTORIAL = 2.35

/** El MCP navegador-trama para el proyecto `cwd`, en el formato común {name, command, args, env} de los motores. */
export function mcpNavegador(cwd, formato = 'horizontal') {
  let script = fileURLToPath(new URL('../navegador-mcp.mjs', import.meta.url))
  if (script.includes('app.asar/') && !script.includes('app.asar.unpacked')) script = script.replace('app.asar/', 'app.asar.unpacked/')
  if (!existsSync(script)) return []
  return [{ name: 'navegador-trama', command: process.execPath, args: [script], env: { ELECTRON_RUN_AS_NODE: '1', TRAMA_PROYECTO: String(cwd), TRAMA_FORMATO: formato === 'vertical' ? 'vertical' : 'horizontal' } }]
}

export function buildTutorialWebPrompt({ instrucciones, direccionIA, skillPath, topic, format, durationSeconds, selectedVoice, steeredNotes = [], marca = null }) {
  const minutos = Math.round(durationSeconds / 60 * 10) / 10
  const palabras = Math.round(durationSeconds * PALABRAS_POR_SEGUNDO_TUTORIAL)
  const escenas = Math.max(3, Math.round(durationSeconds / 40))
  const vertical = format === 'vertical'
  const despedida = marca?.despedida || marca?.cierre?.frase || ''
  const steer = steeredNotes.length ? `\nINDICACIONES ENVIADAS EN MITAD DEL TURNO (PRIORIDAD MÁXIMA):\n${steeredNotes.map((s) => `- ${s}`).join('\n')}\n` : ''

  return `<focal>
${instrucciones}
</focal>

Usa la skill video-tutorial-web (${skillPath}). Vas a dirigir un TUTORIAL WEB grabado en pantalla: cómo usar o cómo funciona una página o aplicación web.
Pedido del usuario:
"${topic}"
${steer}
ESPECIFICACIONES
- Estilo: tutorial-web (screencast con cursor, SIN subtítulos y SIN personaje). La voz y el cursor cuentan juntos.
- Formato: ${vertical ? '9:16 vertical (ventana móvil 432×768, video 1080×1920)' : '16:9 YouTube (ventana 1280×720, video 1920×1080)'}.
- DURACIÓN OBLIGATORIA: ${minutos} min (${durationSeconds} s) → entre ${Math.round(palabras * 0.9)} y ${Math.round(palabras * 1.15)} palabras de locución (≈140 por minuto) en unas ${escenas} escenas de 25–60 s. Es lo que pidió el usuario: un guion más corto es un guion incompleto, no se entrega. Si la web parece pequeña, cubre cada sección, cada formulario campo por campo, los filtros, la configuración, los casos de uso reales, los errores comunes y los consejos; nunca rellenes con frases vacías.
- Voz: ${selectedVoice}. Español ${marca?.habla || 'neutro, de tú'}.

TIENES UN NAVEGADOR: el MCP «navegador-trama» (Chrome visible con cursor que se ve en el video).
- abrir_navegador(url, formato="${vertical ? 'vertical' : 'horizontal'}") → captura + elementos interactivos con su selector sugerido.
- ver_pagina, ir_a, hacer_paso(paso) para explorar; ensayar_escena(url, pasos) para comprobar una escena entera; grabar_prueba si quieres ver cómo queda; cerrar_navegador al final.
- Si el usuario no dio la URL, búscala (sitio oficial) antes de abrirla.

FLUJO OBLIGATORIO DE ESTE TURNO
1. MAPEA LA WEB. Abre la URL y recórrela con ver_pagina / hacer_paso: secciones, menús, formularios, flujos principales y secundarios. Anota en fuentes/investigacion.md el mapa (URL de cada pantalla, qué hace, elementos clave con su selector). Lee la skill para las reglas finas.
2. DISEÑA EL RECORRIDO. Un hilo claro de principio a fin: gancho (qué vas a lograr y por qué importa, mostrando el resultado o la pantalla principal), luego tarea por tarea en el orden en que alguien la haría, y cierre con resumen${despedida ? ` y la despedida del canal: «${despedida}»` : ''}. Si es largo, agrupa en capítulos.
3. ESCRIBE LA LOCUCIÓN Y LOS PASOS JUNTOS. Cada escena trae:
   - "locucion": lo que se dice, en segunda persona y presente, natural, como quien enseña a un amigo ("Ahora entra en Configuración… aquí ves…"). Explica el porqué, no solo el dónde. Cifras en letras. Nada de "en este video vamos a ver" ni saludos vacíos.
   - "url": dónde empieza la escena (se carga ANTES de grabar, no se ve la carga). Omítela solo si la escena sigue exactamente donde terminó la anterior.
   - "pasos": lo que hace el cursor. Cada paso: {"accion": ..., objetivo, "ancla": "palabras EXACTAS de la locución"}.
     · acciones: mover (señalar), clic, escribir (+ "valor", "enter": true/false), tecla (+ "tecla"), desplazar (+ "cantidad" px u objetivo), resaltar (+ "segundos"), acercar (+ "nivel" 1.3–2), alejar, esperar (+ "segundos"), ir (+ "url").
     · objetivo: "selector" CSS estable (el que te dio ver_pagina) o "texto" visible, o "rol"+"nombre", "etiqueta", "placeholder"; "indice" si hay varios iguales.
     · "ancla": 1–4 palabras copiadas tal cual de la locución de esa escena; la acción ocurre EXACTAMENTE cuando la voz dice esas palabras. LEY: nunca hagas clic antes de nombrarlo; el ancla de un clic es el nombre de lo que se pulsa ("haz clic en Guardar cambios" → ancla "Guardar cambios"). Anclas en orden y sin repetir la misma palabra dos veces seguidas.
     · Ritmo: una acción cada 3–8 s; entre acciones la voz explica lo que se ve. Usa resaltar/acercar para lo que la voz describe sin pulsar (un dato, un campo, un gráfico) y alejar después de acercar.
   - "capitulo": título corto del capítulo cuando la escena abre uno (sale como rótulo 3 s arriba a la izquierda; es lo único escrito en pantalla), o null.
4. ENSAYA CADA ESCENA en orden con ensayar_escena(url, pasos). Si un paso falla (✘), mira la vista, corrige selector/texto/orden y vuelve a ensayar hasta que TODAS den ✔. Las escenas sin url empiezan donde acabó la anterior: ensáyalas en secuencia.
5. COMPRUEBA LA DURACIÓN antes de guardar: cuenta las palabras de todas las locuciones (p. ej. con un script o wc -w). Si hay menos de ${Math.round(palabras * 0.9)}, vuelve al paso 1 y amplía con más secciones y flujos hasta llegar; solo entonces sigue.
6. GUARDA: guiones/guion.md (locución legible por escenas), guiones/tutorial.json ({"titulo", "sitio", "portada": {"titulo", "destacado"}, "escenas": [...]}) con los pasos ensayados, y cierra el navegador (cerrar_navegador).

SEGURIDAD Y DATOS
- INICIAR SESIÓN: si el usuario te dio usuario y contraseña de SU sitio, entra sin pedir permiso. Primero llama a guardar_credenciales(usuario, clave, sitio) y desde ahí escribe SIEMPRE con marcadores: "valor": "{{usuario}}" y "valor": "{{clave}}" (también al explorar con hacer_paso). Así los valores reales no quedan en el guion y en el video esos campos salen tapados con un cuadro negro. El login puede ser una escena del tutorial si ayuda a entender ("entra con tu usuario y tu contraseña"), pero la locución NUNCA dice el usuario ni la contraseña, y ningún archivo (guiones/, fuentes/) los lleva escritos. Recorre a fondo lo privado (el panel /admin, etc.), que suele ser lo más valioso del tutorial. Solo si el login muestra un captcha o un segundo factor, o no hay credenciales, no entres: guioniza a fondo lo público hasta la duración pedida y di en respuestaChat qué faltó.
- Nunca escribas tarjetas, contraseñas que no te dio el usuario ni datos personales reales.
- En formularios usa datos de ejemplo evidentes (Ana Pérez, ana@ejemplo.com). No envíes pagos, compras, mensajes reales ni borres nada que no sea de una cuenta de demostración que el usuario haya indicado; si el flujo lo exige, muestra el formulario lleno y explica el botón final sin pulsarlo.

PORTADA: "portada": {"titulo": 2–5 palabras que prometen el resultado ("Domina Notion en 10 minutos"), "destacado": la palabra a pintar en color}.

${direccionIA}
Termina tu respuesta con un resumen breve en español y este bloque JSON (los valores son ejemplos; las escenas, las tuyas ya ensayadas):

\`\`\`json
{
  "idea": {
    "tema": "Cómo crear tu primera base de datos en Notion",
    "premisa": "Qué se aprende y para quién, en dos frases.",
    "hook": "La primera frase exacta de la locución",
    "enfoque": "Tutorial web paso a paso",
    "audiencia": "Quién lo necesita",
    "puntosClave": ["Tarea 1", "Tarea 2", "Tarea 3"],
    "cifrasClave": [],
    "fuentes": [{ "titulo": "Sitio oficial", "url": "https://...", "citas": [] }],
    "marcas": ["marca-de-la-web"]
  },
  "guion": {
    "titulo": "Título del video",
    "sitio": "https://...",
    "portada": { "titulo": "Domina Notion rápido", "destacado": "Notion" },
    "duracionEstimada": ${durationSeconds},
    "palabrasTotales": ${palabras},
    "ppm": 140,
    "escenas": [
      {
        "numero": 1,
        "nombre": "Gancho",
        "capitulo": "Qué vas a lograr",
        "url": "https://...",
        "tiempoInicio": "00:00",
        "tiempoFin": "00:30",
        "duracionSegundos": 30,
        "locucion": "Así se ve un tablero de proyectos terminado. En unos minutos tendrás el tuyo. Empieza en la barra lateral y pulsa Nueva página.",
        "direccionVisual": "Resumen en una línea de lo que hace el cursor",
        "pasos": [
          { "accion": "resaltar", "selector": "main", "segundos": 2, "ancla": "tablero de proyectos" },
          { "accion": "mover", "texto": "Nueva página", "ancla": "barra lateral" },
          { "accion": "clic", "texto": "Nueva página", "ancla": "Nueva página" }
        ],
        "palabras": 30
      }
    ],
    "character": null,
    "textoCompletoMd": "# Título\\n\\n## Escena 1\\n..."
  },
  "voz": {
    "textoFonetico": "Toda la locución seguida, con cifras en letras.",
    "vozRecomendada": "${selectedVoice}",
    "lufsObjetivo": -16.0,
    "ppm": 140
  },
  "respuestaChat": "Resumen directo: qué web, qué recorrido, cuántas escenas ensayadas y si hace falta que el usuario inicie sesión.",
  "opciones": [
    "Aprobar guion y generar la voz con ${selectedVoice}",
    "Hacer el recorrido más corto y directo",
    "Añadir un flujo avanzado",
    "Grabar mi propia voz"
  ]
}
\`\`\`
Termina tu respuesta con las opciones en el bloque <opciones>...</opciones>.`
}
