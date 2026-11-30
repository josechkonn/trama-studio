import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Detecta si el usuario pidió saltar las paradas del Director y producir todo de corrido. */
export function esModoDirecto(texto = '') {
  const t = String(texto || '').trim();
  if (!t) return false;
  return /\b(?:haz(?:lo)?|hacer(?:lo)?|ve|ir|todo|genera(?:r)?|produce|producir)\s+directo\b|\bsin\s+(?:pausas?|paradas?|preguntar(?:\s+nada)?|confirmar)\b|\bsaltar\s+paradas?\b/i.test(t);
}

/** Detecta si la respuesta del usuario aprueba la parada actual ('idea' o 'guion'). */
export function esAprobacionFase(texto = '', fase = 'idea') {
  const t = String(texto || '').trim();
  if (!t) return false;

  const aprobacionGenerica = /^(?:s[ií]|ok|vale|dale|adelante|perfecto|aprobado|aprueba|contin[uú]a|continuar|siguiente|listo|me\s+gusta|me\s+parece\s+bien|de\s+acuerdo|va|venga)(?:[\s,]+(?:dale|adelante|perfecto|listo|por\s+favor|con\s+eso))*[.!?\s]*$/i.test(t);
  if (aprobacionGenerica) return true;

  if (fase === 'idea') {
    return /\b(?:aprobar|aprobada|aprueba|adelante|dale|s[ií]|perfecto|listo)\b[\s\S]{0,40}\b(?:idea|enfoque|propuesta|guion)\b|\b(?:escrib(?:e|ir)|haz|hacer|genera(?:r)?|pasa(?:r)?\s+a)\s+(?:el\s+)?guion\b/i.test(t);
  }

  if (fase === 'guion') {
    return /\b(?:aprobar|aprobado|aprueba|adelante|dale|s[ií]|perfecto|listo)\b[\s\S]{0,40}\b(?:guion|video|producci[oó]n|render)\b|\b(?:produc(?:e|ir)|genera(?:r)?|renderiz(?:a|ar)|haz|hacer|crea(?:r)?)\s+(?:el\s+)?video\b/i.test(t);
  }

  return false;
}

function normalizarIdea(raw, fallbackTitulo = '') {
  if (!raw || typeof raw !== 'object') return null;
  const titulo = String(raw.titulo || raw.tema || fallbackTitulo || 'Propuesta de video').trim();
  const enfoque = String(raw.enfoque || raw.angulo || '').trim();
  const comoHacerlo = String(raw.comoHacerlo || raw.planEjecucion || raw.planVisual || '').trim();
  const hook = String(raw.hook || raw.gancho || '').trim();
  const resumen = String(raw.resumen || raw.premisa || enfoque || '').trim();
  const hallazgos = Array.isArray(raw.hallazgos)
    ? raw.hallazgos.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 6)
    : Array.isArray(raw.puntosClave)
      ? raw.puntosClave.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 6)
      : [];
  const estructura = Array.isArray(raw.estructura)
    ? raw.estructura.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 8)
    : [];
  const duracionSugeridaSeg = Number(raw.duracionSugeridaSeg || raw.duracion || 0) || undefined;

  if (!titulo && !resumen && !enfoque && !hook && !comoHacerlo) return null;

  return {
    titulo,
    tema: titulo,
    resumen,
    premisa: resumen,
    enfoque,
    comoHacerlo,
    hook,
    audiencia: String(raw.audiencia || 'Audiencia general').trim(),
    hallazgos,
    puntosClave: hallazgos.length ? hallazgos : estructura,
    estructura,
    duracionSugeridaSeg
  };
}

/** Elimina bloques JSON cercados o sueltos de la respuesta visible en el chat conservando la prosa. */
export function limpiarJsonDeChat(texto = '') {
  const raw = String(texto || '').replace(/\r\n/g, '\n');
  if (!raw) return '';
  return raw
    .replace(/```(?:json)?\s*[\s\S]*?```/gi, '')
    .replace(/```(?:json)?\s*\{[\s\S]*$/gi, '')
    .replace(/(?:^|\n)\s*\{\s*"(?:idea|guion|titulo)"[\s\S]*$/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Lee `idea.json` del directorio del proyecto o extrae el bloque JSON de la respuesta del agente. */
export function parseIdeaPropuesta(chatText = '', cwd = '', fallbackTitulo = '') {
  if (cwd) {
    const ruta = join(cwd, 'idea.json');
    if (existsSync(ruta)) {
      try {
        const parsed = JSON.parse(readFileSync(ruta, 'utf8'));
        const norm = normalizarIdea(parsed, fallbackTitulo);
        if (norm) return norm;
      } catch {}
    }
  }

  const texto = String(chatText || '');
  const bloque = /```json\s*([\s\S]*?)```/i.exec(texto) || /(\{[\s\S]*"titulo"[\s\S]*\})/i.exec(texto);
  if (bloque) {
    try {
      const parsed = JSON.parse(bloque[1].trim());
      const norm = normalizarIdea(parsed, fallbackTitulo);
      if (norm) return norm;
    } catch {}
  }

  const limpio = texto.replace(/<opciones>[\s\S]*?<\/opciones>/gi, '').trim();
  if (!limpio) return null;
  return normalizarIdea({
    titulo: fallbackTitulo || 'Propuesta inicial',
    resumen: limpio.split('\n').slice(0, 3).join(' ').slice(0, 280),
    enfoque: 'Enfoque propuesto en el chat',
    hook: ''
  }, fallbackTitulo);
}

/** Guarda `idea.json` en el workspace del proyecto para que el guion y el render lo reutilicen. */
export function guardarIdeaPropuesta(cwd, idea) {
  if (!cwd || !idea) return;
  try {
    writeFileSync(join(cwd, 'idea.json'), JSON.stringify(idea, null, 2), 'utf8');
  } catch {}
}

/** Construye la sección de contexto cuando ya existe una idea aprobada en `idea.json`. */
export function buildIdeaContextSection(cwd = '') {
  if (!cwd) return '';
  const idea = parseIdeaPropuesta('', cwd);
  if (!idea) return '';
  const partes = [
    `Título: ${idea.titulo}`,
    idea.resumen ? `Qué se va a hacer: ${idea.resumen}` : '',
    idea.enfoque ? `Enfoque aprobado: ${idea.enfoque}` : '',
    idea.comoHacerlo ? `Cómo se va a ejecutar: ${idea.comoHacerlo}` : '',
    idea.hook ? `Hook propuesto: ${idea.hook}` : '',
    idea.hallazgos?.length ? `Hallazgos clave:\n${idea.hallazgos.map((h) => `- ${h}`).join('\n')}` : '',
    idea.estructura?.length ? `Estructura acordada:\n${idea.estructura.map((e, i) => `${i + 1}. ${e}`).join('\n')}` : ''
  ].filter(Boolean).join('\n');
  return `\n\n====================================================================\nIDEA E INVESTIGACIÓN APROBADAS POR EL USUARIO (ÚSALAS COMO BASE):\n====================================================================\n${partes}\n`;
}

/** Prompt para la Parada 1 (Investigación + Idea) aplicable a todos los estilos. */
export function buildPropuestaIdeaPrompt({
  instrucciones = '',
  topic = '',
  style = 'explicativo-3d',
  format = 'vertical',
  durationSeconds = 60,
  marca = null,
  imagePaths = [],
  cwd = '',
  ajustePrevio = false,
  ideaPrevia = null
}) {
  const rutaIdea = cwd ? join(cwd, 'idea.json') : 'idea.json';
  const marcaTxt = marca && (marca.nombre || marca.habla)
    ? `\nMarca/Canal: ${marca.nombre || 'Personal'} · Tono: ${marca.habla || 'Español natural'}`
    : '';
  const adjuntosTxt = imagePaths.length
    ? `\nImágenes/referencias adjuntas:\n${imagePaths.map((p) => `- ${p}`).join('\n')}`
    : '';
  const previaTxt = ajustePrevio && ideaPrevia
    ? `\nPropuesta anterior que el usuario quiere ajustar:\n${JSON.stringify(ideaPrevia, null, 2)}\n`
    : '';

  return `${instrucciones}

====================================================================
PARADA 1 DE 2 · INVESTIGACIÓN E IDEA (${String(style).toUpperCase()})
====================================================================
Carpeta del proyecto: "${cwd}"
Formato: ${format} · Duración objetivo: ~${durationSeconds} s${marcaTxt}${adjuntosTxt}${previaTxt}

Pedido del usuario:
«${topic}»

TAREA EN ESTA PARADA:
1. Investiga el tema o analiza los archivos/adjuntos necesarios (si usas herramientas, emite una línea breve "» ..." cada 3-5 pasos).
2. NO escribas todavía el guion completo ni sintetices voz ni renderices video. Solo define la **investigación y propuesta de idea**.
3. Guarda el archivo "${rutaIdea}" con JSON válido:
{
  "titulo": "Título claro y atractivo",
  "resumen": "Qué se va a hacer en el video en 2-3 frases concretas",
  "enfoque": "Ángulo o tesis principal que diferencia este video",
  "comoHacerlo": "Cómo se va a ejecutar (estilo visual, ritmo, recursos/escenas, música/efectos y narración)",
  "hook": "Frase de gancho de los primeros 3 segundos",
  "hallazgos": ["Dato o hallazgo verificado 1", "Dato 2", "Dato 3"],
  "estructura": ["Bloque 1: Gancho", "Bloque 2: Desarrollo", "Bloque 3: Cierre"],
  "duracionSugeridaSeg": ${Number(durationSeconds) || 60}
}
4. Responde en el chat de forma humana y clara explicando **qué se va a hacer**, **cómo se va a hacer** (visual, ritmo y narración), los hallazgos clave, el enfoque/hook y la estructura en 3-5 puntos. **NO pegues el JSON crudo en el chat** (basta con guardarlo en "${rutaIdea}"). Cierra exactamente con:
<opciones>
Aprobar idea y escribir guion
Ajustar el enfoque o ángulo
Hacerlo directo hasta el video
</opciones>`;
}

/** Prompt para la Parada 2 en Estilo Libre: redactar solo el guion antes de producir el MP4. */
export function buildLibreGuionPrompt({
  instrucciones = '',
  topic = '',
  format = 'vertical',
  durationSeconds = 60,
  cwd = '',
  ideaContexto = '',
  esEdicion = false,
  guionPrevio = null
}) {
  const edicionTxt = esEdicion && guionPrevio
    ? `\nGuion actual que el usuario pide ajustar:\n${JSON.stringify(guionPrevio, null, 2)}\n`
    : '';

  return `${instrucciones}

====================================================================
PARADA 2 DE 2 · GUION PARA ESTILO LIBRE (SIN RENDERIZAR VIDEO AÚN)
====================================================================
Carpeta del proyecto: "${cwd}"
Formato: ${format} · Duración objetivo: ~${durationSeconds} s
${ideaContexto}${edicionTxt}
Pedido del usuario:
«${topic}»

TAREA EN ESTA PARADA:
1. Redacta el guion completo escena por escena respetando la idea aprobada (emite líneas "» ..." cada 3-5 pasos si haces búsquedas o archivos).
2. NO sintetices voz todavía ni renderices el MP4 todavía: el usuario revisará este guion antes de producir.
3. Incluye al final un bloque \`\`\`json ... \`\`\` con esta estructura exacta:
{
  "idea": {
    "tema": "Título",
    "premisa": "Premisa corta",
    "hook": "Hook inicial",
    "enfoque": "Enfoque",
    "audiencia": "Audiencia",
    "puntosClave": ["Punto 1", "Punto 2"]
  },
  "guion": {
    "titulo": "Título del video",
    "duracionEstimada": ${Number(durationSeconds) || 60},
    "palabrasTotales": 140,
    "ppm": 150,
    "escenas": [
      {
        "numero": 1,
        "nombre": "Gancho",
        "tiempoInicio": "0:00",
        "tiempoFin": "0:05",
        "duracionSegundos": 5,
        "locucion": "Texto exacto hablado...",
        "direccionVisual": "Qué se ve y cómo se mueve en pantalla...",
        "palabras": 15
      }
    ]
  }
}
4. En el chat, resume el guion brevemente y pregunta si lo aprueba para empezar la producción del video, con:
<opciones>
Aprobar guion y producir video
Ajustar el guion
</opciones>`;
}
