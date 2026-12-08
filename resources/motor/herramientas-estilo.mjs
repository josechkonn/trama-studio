// Catálogo modular de herramientas activables por estilo audiovisual (pure ESM, sin imports de Node).
// Permite que el Laboratorio diseñe estilos desde cero eligiendo qué herramientas encender y cuáles apagar.

export const CATALOGO_HERRAMIENTAS = {
  visual: ['2d', '3d', 'motion-graphics', 'pixel-art', 'grabaciones-reales', 'grabacion-web', 'ia-imagen', 'ia-video', 'croquis'],
  composicion: ['keyframes', 'camara-3d', 'capas-blend', 'mascaras', 'shaders-glsl', 'color-grading', 'transiciones-shader'],
  audio: ['voz-en-off', 'musica', 'sfx', 'subtitulos']
};

export const TODAS_HERRAMIENTAS = [
  ...CATALOGO_HERRAMIENTAS.visual,
  ...CATALOGO_HERRAMIENTAS.composicion,
  ...CATALOGO_HERRAMIENTAS.audio
];

export const PERFILES_HERRAMIENTAS = {
  'pixel-art-2d': ['2d', 'pixel-art', 'ia-imagen', 'keyframes', 'shaders-glsl', 'musica', 'sfx'],
  cinematografico: [
    '3d', 'motion-graphics', 'grabaciones-reales', 'ia-imagen', 'ia-video',
    'keyframes', 'camara-3d', 'capas-blend', 'mascaras', 'shaders-glsl', 'color-grading', 'transiciones-shader',
    'voz-en-off', 'musica', 'sfx', 'subtitulos'
  ],
  'motion-graphics': ['2d', 'motion-graphics', 'keyframes', 'capas-blend', 'transiciones-shader', 'voz-en-off', 'musica', 'sfx', 'subtitulos'],
  documental: ['2d', 'grabaciones-reales', 'ia-imagen', 'color-grading', 'shaders-glsl', 'voz-en-off', 'musica', 'sfx', 'subtitulos'],
  'explicativo-3d': ['3d', 'camara-3d', 'keyframes', 'voz-en-off', 'musica', 'subtitulos'],
  'edicion-propia': ['grabaciones-reales', 'croquis', 'color-grading', 'subtitulos', 'musica', 'sfx']
};

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clonar = (v) => JSON.parse(JSON.stringify(v));

export function validarHerramientasEstilo(obj) {
  const problemas = [];
  if (!esObjeto(obj)) {
    return { valido: false, problemas: ['herramientas.json debe ser un objeto JSON.'], herramientas: null };
  }
  if (obj.version !== undefined && obj.version !== 1) {
    problemas.push('"version" debe ser 1.');
  }
  if (obj.perfil !== undefined && obj.perfil !== null) {
    if (typeof obj.perfil !== 'string' || !Object.hasOwn(PERFILES_HERRAMIENTAS, obj.perfil)) {
      problemas.push(`"perfil" inválido ("${obj.perfil}"). Opciones: ${Object.keys(PERFILES_HERRAMIENTAS).join(', ')}.`);
    }
  }

  let activas;
  if (obj.activas !== undefined) {
    if (!Array.isArray(obj.activas)) {
      problemas.push('"activas" debe ser una lista de herramientas.');
      activas = [];
    } else {
      const base = obj.perfil && PERFILES_HERRAMIENTAS[obj.perfil] ? PERFILES_HERRAMIENTAS[obj.perfil] : [];
      activas = obj.perfil ? [...new Set([...base, ...obj.activas])] : [...obj.activas];
    }
  } else if (obj.perfil && PERFILES_HERRAMIENTAS[obj.perfil]) {
    activas = [...PERFILES_HERRAMIENTAS[obj.perfil]];
  } else {
    activas = [];
  }

  if (activas.length === 0) {
    problemas.push('"activas" debe incluir al menos una herramienta (o definir un "perfil" válido).');
  }
  const invalidas = activas.filter((h) => !TODAS_HERRAMIENTAS.includes(h));
  if (invalidas.length) {
    problemas.push(`Herramientas desconocidas en "activas": ${invalidas.join(', ')}.`);
  }
  if (new Set(activas).size !== activas.length) {
    problemas.push('"activas" tiene herramientas repetidas.');
  }
  if (obj.notas !== undefined && !esObjeto(obj.notas)) {
    problemas.push('"notas" debe ser un objeto { herramienta: texto }.');
  }

  return {
    valido: problemas.length === 0,
    problemas,
    herramientas: {
      version: 1,
      ...(obj.perfil ? { perfil: obj.perfil } : {}),
      activas: clonar(activas),
      ...(esObjeto(obj.notas) ? { notas: clonar(obj.notas) } : {})
    }
  };
}

export function derivarConfigDesdeHerramientas(herramientas) {
  const activas = Array.isArray(herramientas?.activas) ? herramientas.activas : [];
  const has = (h) => activas.includes(h);

  const usaCompositor = [
    'shaders-glsl', 'color-grading', 'keyframes', 'capas-blend',
    'mascaras', 'pixel-art', 'camara-3d', 'transiciones-shader'
  ].some(has);

  let motorBaseSugerido = 'flujo';
  if (has('grabaciones-reales') && !has('3d') && !usaCompositor) {
    motorBaseSugerido = 'video-propio';
  } else if (usaCompositor) {
    motorBaseSugerido = 'compositor';
  } else if (has('3d')) {
    motorBaseSugerido = 'explicativo';
  }

  const interfazSugerida = {
    controles: { tripo3d: has('3d') },
    entradas: {
      grabacionesVideo: has('grabaciones-reales') ? 'opcional' : 'no',
      grabacionesWeb: has('grabacion-web') ? 'ia-decide' : 'no'
    },
    voz: { requerida: has('voz-en-off') ? 'obligatoria' : 'no' }
  };

  const recursosSet = new Set();
  if (has('3d')) recursosSet.add('3d');
  if (has('grabaciones-reales')) recursosSet.add('grabacion');
  if (has('grabacion-web')) recursosSet.add('captura');
  if (has('ia-imagen') || has('ia-video') || has('pixel-art')) recursosSet.add('generado');
  if (has('2d') || has('motion-graphics')) recursosSet.add('texto');
  if (has('musica') || has('sfx') || has('voz-en-off')) recursosSet.add('audio');
  if (has('grabaciones-reales') || has('2d')) recursosSet.add('stock');

  const desactivadas = TODAS_HERRAMIENTAS.filter((h) => !has(h));

  return {
    motorBaseSugerido,
    interfazSugerida,
    recursosPermitidos: [...recursosSet],
    desactivadas
  };
}

export function resumenHerramientasParaDirector(herramientas) {
  if (!herramientas || !Array.isArray(herramientas.activas) || !herramientas.activas.length) return '';
  const { desactivadas } = derivarConfigDesdeHerramientas(herramientas);
  const notasTxt = herramientas.notas && Object.keys(herramientas.notas).length
    ? `\n- Notas por herramienta: ${Object.entries(herramientas.notas).map(([k, v]) => `${k}: ${v}`).join(' | ')}`
    : '';
  return `CAJA DE HERRAMIENTAS DEL ESTILO (herramientas.json — respétala estrictamente):
- HERRAMIENTAS ACTIVAS: ${herramientas.activas.join(', ')}
- HERRAMIENTAS DESACTIVADAS (NO USAR): ${desactivadas.join(', ') || 'ninguna'}${notasTxt}`;
}

export function resumenHerramientasParaIA() {
  return `CAJA DE HERRAMIENTAS MODULAR (herramientas.json):
Al diseñar un estilo desde cero, decide qué herramientas enciendes y cuáles apagas según su identidad (ej. un estilo pixel-art solo activa 2d/pixel-art/keyframes/shaders-glsl/musica/sfx y apaga 3d, motion-graphics y voz-en-off; un estilo cinematográfico enciende todo).
Con "motorBase": "compositor", todas las técnicas (Three.js 3d, grabación en Chrome grabacion-web, clips grabados grabaciones-reales, motion-graphics 2d, IA y shaders-glsl) funcionan como HERRAMIENTAS COMBINABLES escena por escena dentro del mismo estilo (definiendo "tecnica" y "composicion" por toma en el plan de escenas).
- visual: ${CATALOGO_HERRAMIENTAS.visual.join(', ')}
- composicion: ${CATALOGO_HERRAMIENTAS.composicion.join(', ')}
- audio: ${CATALOGO_HERRAMIENTAS.audio.join(', ')}
- perfiles base sugeridos: ${Object.keys(PERFILES_HERRAMIENTAS).join(', ')}
Forma de herramientas.json: { "version": 1, "perfil"?: "...", "activas": ["2d", "pixel-art", ...], "notas"?: { "shaders-glsl": "solo CRT sutil" } }.`;
}
