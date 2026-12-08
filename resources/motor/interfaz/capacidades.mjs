// Resolves what the studio shows for a style: native capabilities of its engine ⊕ the style's validated interfaz.json.
// Pure module (no node: imports) so the studio UI and the server share exactly the same rules.
import { CATALOGO_INTERFAZ } from './catalogo.mjs';

const { base: BASE, nativos: NATIVOS, motorAEstilo: MOTOR_A_ESTILO, modosVoz: MODOS_VOZ, edicionesGrabacion: EDICIONES_GRABACION, transcripciones: TRANSCRIPCIONES, tiposAdjunto: TIPOS_ADJUNTO } = CATALOGO_INTERFAZ;
const FORMATOS = ['vertical', 'horizontal'];
const TIPOS_CAMPO = ['select', 'toggle', 'texto', 'numero'];
const DESTINOS = ['director', 'render', 'ambos'];
const ID_CAMPO = /^[a-z][a-z0-9-]{1,39}$/;
const MAX_CAMPOS = 12;
// Motors whose builders can place a browser recording (flujo element, explicativo scene.media, video-propio recurso, libre OffthreadVideo).
const MOTORES_GRABACION_WEB = ['flujo', 'explicativo', 'video-propio', 'personalizado', 'compositor'];

// Process viewers a style can switch on (the studio shows each one inside the stage its documents belong to).
export const PANELES = ['progreso', 'documentos', 'guionTecnico', 'narracion', 'tomas', 'fondos', 'color', 'material', 'archivos', 'mesa', 'referencias'];

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clonar = (v) => JSON.parse(JSON.stringify(v));

// Deep merge where objects merge key by key and everything else (arrays included) replaces.
function fusionar(destino, origen) {
  const salida = clonar(destino);
  for (const [k, v] of Object.entries(origen || {})) {
    salida[k] = esObjeto(v) && esObjeto(salida[k]) ? fusionar(salida[k], v) : clonar(v);
  }
  return salida;
}

/** Built-in style id for a Laboratorio motorBase; null when the engine is unknown (no silent fallback). */
export function estiloDeMotor(motorBase) {
  return Object.hasOwn(MOTOR_A_ESTILO, motorBase) ? MOTOR_A_ESTILO[motorBase] : null;
}

/** What a built-in style shows today. Unknown ids get the base capabilities. Always a fresh object. */
export function capacidadesNativas(estiloId) {
  return fusionar(BASE, estiloId && Object.hasOwn(NATIVOS, estiloId) ? NATIVOS[estiloId] : {});
}

function claves(obj, permitidas, ruta, problemas) {
  for (const k of Object.keys(obj)) {
    if (!permitidas.includes(k)) problemas.push(`"${ruta ? `${ruta}.` : ''}${k}" no es una opción de la interfaz.`);
  }
}

function lista(valor, ruta, valores, problemas, { vaciaOk = false } = {}) {
  if (!Array.isArray(valor)) return problemas.push(`"${ruta}" debe ser una lista.`);
  if (!vaciaOk && valor.length === 0) problemas.push(`"${ruta}" no puede estar vacía.`);
  const malos = valor.filter((v) => !valores.includes(v));
  if (malos.length) problemas.push(`"${ruta}" tiene valores no válidos: ${malos.join(', ')} (válidos: ${valores.join(', ')}).`);
  if (new Set(valor).size !== valor.length) problemas.push(`"${ruta}" tiene valores repetidos.`);
}

function enumerado(valor, ruta, valores, problemas) {
  if (!valores.includes(valor)) problemas.push(`"${ruta}" debe ser uno de: ${valores.join(', ')}.`);
}

function booleano(valor, ruta, problemas) {
  if (typeof valor !== 'boolean') problemas.push(`"${ruta}" debe ser true o false.`);
}

const numeroValido = (v) => typeof v === 'number' && Number.isFinite(v);

function validarCampo(c, i, ids, problemas) {
  const ruta = `camposPropios[${i}]`;
  if (!esObjeto(c)) return problemas.push(`"${ruta}" debe ser un objeto.`);
  claves(c, ['id', 'tipo', 'etiqueta', 'ayuda', 'opciones', 'min', 'max', 'paso', 'defecto', 'destino'], ruta, problemas);
  if (typeof c.id !== 'string' || !ID_CAMPO.test(c.id)) problemas.push(`"${ruta}.id" debe ir en minúsculas con guiones (2–40 caracteres, empieza por letra).`);
  else if (ids.has(c.id)) problemas.push(`El campo "${c.id}" está repetido.`);
  else ids.add(c.id);
  if (!TIPOS_CAMPO.includes(c.tipo)) return problemas.push(`"${ruta}.tipo" debe ser uno de: ${TIPOS_CAMPO.join(', ')}.`);
  if (typeof c.etiqueta !== 'string' || !c.etiqueta.trim() || c.etiqueta.length > 60) problemas.push(`"${ruta}.etiqueta" es obligatoria (máx. 60 caracteres).`);
  if (c.ayuda !== undefined && (typeof c.ayuda !== 'string' || c.ayuda.length > 200)) problemas.push(`"${ruta}.ayuda" debe ser texto de máx. 200 caracteres.`);
  if (c.destino !== undefined) enumerado(c.destino, `${ruta}.destino`, DESTINOS, problemas);
  if (c.tipo !== 'select' && c.opciones !== undefined) problemas.push(`"${ruta}.opciones" solo vale para tipo select.`);
  if (c.tipo !== 'numero' && ['min', 'max', 'paso'].some((k) => c[k] !== undefined)) problemas.push(`"${ruta}" min/max/paso solo valen para tipo numero.`);
  if (c.tipo === 'select') {
    const ops = c.opciones;
    if (!Array.isArray(ops) || ops.length < 2 || ops.length > 20) return problemas.push(`"${ruta}.opciones" debe tener entre 2 y 20 opciones.`);
    const valores = new Set();
    ops.forEach((o, j) => {
      const bien = esObjeto(o) && typeof o.valor === 'string' && o.valor.trim() && o.valor.length <= 60
        && typeof o.etiqueta === 'string' && o.etiqueta.trim() && o.etiqueta.length <= 60 && Object.keys(o).every((k) => k === 'valor' || k === 'etiqueta');
      if (!bien) problemas.push(`"${ruta}.opciones[${j}]" debe ser { valor, etiqueta } (texto, máx. 60).`);
      else if (valores.has(o.valor)) problemas.push(`"${ruta}.opciones" repite el valor "${o.valor}".`);
      else valores.add(o.valor);
    });
    if (!valores.has(c.defecto)) problemas.push(`"${ruta}.defecto" debe ser el valor de una de sus opciones.`);
  } else if (c.tipo === 'toggle') {
    if (typeof c.defecto !== 'boolean') problemas.push(`"${ruta}.defecto" debe ser true o false.`);
  } else if (c.tipo === 'texto') {
    if (typeof c.defecto !== 'string' || c.defecto.length > 200) problemas.push(`"${ruta}.defecto" debe ser texto de máx. 200 caracteres.`);
  } else {
    for (const k of ['min', 'max', 'paso']) if (c[k] !== undefined && !numeroValido(c[k])) problemas.push(`"${ruta}.${k}" debe ser un número.`);
    if (c.paso !== undefined && numeroValido(c.paso) && c.paso <= 0) problemas.push(`"${ruta}.paso" debe ser mayor que 0.`);
    if (numeroValido(c.min) && numeroValido(c.max) && c.min > c.max) problemas.push(`"${ruta}" min no puede ser mayor que max.`);
    if (!numeroValido(c.defecto)) problemas.push(`"${ruta}.defecto" debe ser un número.`);
    else if ((numeroValido(c.min) && c.defecto < c.min) || (numeroValido(c.max) && c.defecto > c.max)) problemas.push(`"${ruta}.defecto" debe estar entre min y max.`);
  }
}

/** Validates a style's interfaz.json against the catalog. Problems are user-facing Spanish sentences. */
export function validarInterfaz(obj, { motorBase } = {}) {
  const problemas = [];
  if (!esObjeto(obj)) return { valido: false, problemas: ['interfaz.json debe ser un objeto JSON.'], interfaz: {} };
  if (Object.hasOwn(obj, 'modo')) problemas.push('"modo" no se configura: lo decide el motorBase del estilo.');
  claves(obj, ['version', 'modo', 'etapas', 'voz', 'entradas', 'formatos', 'duracion', 'palabrasPorSegundo', 'controles', 'paneles', 'placeholder', 'camposPropios'], '', problemas);
  if (obj.version !== undefined && obj.version !== 1) problemas.push('"version" debe ser 1.');

  if (obj.etapas !== undefined) {
    if (!esObjeto(obj.etapas)) problemas.push('"etapas" debe ser un objeto.');
    else {
      claves(obj.etapas, ['idea', 'guion'], 'etapas', problemas);
      for (const k of ['idea', 'guion']) if (obj.etapas[k] !== undefined) booleano(obj.etapas[k], `etapas.${k}`, problemas);
    }
  }
  if (obj.voz !== undefined) {
    if (!esObjeto(obj.voz)) problemas.push('"voz" debe ser un objeto.');
    else {
      claves(obj.voz, ['origen', 'modos', 'requerida', 'edicionGrabacion', 'transcripcion'], 'voz', problemas);
      if (obj.voz.origen !== undefined) {
        enumerado(obj.voz.origen, 'voz.origen', ['sintetica', 'grabacion'], problemas);
        if (obj.voz.origen === 'grabacion' && !['video-propio', 'compositor'].includes(motorBase)) problemas.push('"voz.origen": "grabacion" solo funciona con motorBase video-propio o compositor.');
      }
      if (obj.voz.modos !== undefined) lista(obj.voz.modos, 'voz.modos', MODOS_VOZ, problemas);
      if (obj.voz.requerida !== undefined) enumerado(obj.voz.requerida, 'voz.requerida', ['no', 'opcional', 'obligatoria'], problemas);
      if (obj.voz.edicionGrabacion !== undefined) enumerado(obj.voz.edicionGrabacion, 'voz.edicionGrabacion', EDICIONES_GRABACION, problemas);
      if (obj.voz.transcripcion !== undefined) enumerado(obj.voz.transcripcion, 'voz.transcripcion', TRANSCRIPCIONES, problemas);
    }
  }
  if (obj.entradas !== undefined) {
    if (!esObjeto(obj.entradas)) problemas.push('"entradas" debe ser un objeto.');
    else {
      claves(obj.entradas, ['grabacionesVideo', 'grabacionesWeb', 'adjuntos'], 'entradas', problemas);
      if (obj.entradas.grabacionesVideo !== undefined) enumerado(obj.entradas.grabacionesVideo, 'entradas.grabacionesVideo', ['no', 'opcional', 'obligatoria'], problemas);
      if (obj.entradas.grabacionesWeb !== undefined) {
        enumerado(obj.entradas.grabacionesWeb, 'entradas.grabacionesWeb', ['no', 'ia-decide', 'siempre'], problemas);
        if (obj.entradas.grabacionesWeb !== 'no' && !MOTORES_GRABACION_WEB.includes(motorBase)) problemas.push(`"entradas.grabacionesWeb" no está disponible con el motor ${motorBase ?? 'desconocido'}.`);
      }
      if (obj.entradas.adjuntos !== undefined) lista(obj.entradas.adjuntos, 'entradas.adjuntos', TIPOS_ADJUNTO, problemas, { vaciaOk: true });
    }
  }
  if (obj.formatos !== undefined) lista(obj.formatos, 'formatos', FORMATOS, problemas);
  if (obj.duracion !== undefined) {
    const d = obj.duracion;
    if (!esObjeto(d)) problemas.push('"duracion" debe ser un objeto.');
    else {
      claves(d, ['opciones', 'min', 'max', 'defecto'], 'duracion', problemas);
      const nat = capacidadesNativas(estiloDeMotor(motorBase)).duracion;
      const min = d.min ?? nat.min, max = d.max ?? nat.max, defecto = d.defecto ?? nat.defecto;
      if (![min, max, defecto].every((n) => numeroValido(n) && n >= 5 && n <= 3600)) problemas.push('"duracion" min, max y defecto deben ser segundos entre 5 y 3600.');
      else if (!(min <= defecto && defecto <= max)) problemas.push(`"duracion" debe cumplir min ≤ defecto ≤ max (ahora ${min} ≤ ${defecto} ≤ ${max}).`);
      if (d.opciones !== undefined) {
        if (!Array.isArray(d.opciones) || !d.opciones.length || !d.opciones.every(numeroValido)) problemas.push('"duracion.opciones" debe ser una lista de segundos.');
        else if (d.opciones.some((n) => n < min || n > max)) problemas.push(`"duracion.opciones" debe quedar dentro de [${min}, ${max}].`);
      }
    }
  }
  if (obj.palabrasPorSegundo !== undefined && !(numeroValido(obj.palabrasPorSegundo) && obj.palabrasPorSegundo >= 1.5 && obj.palabrasPorSegundo <= 5)) {
    problemas.push('"palabrasPorSegundo" debe ser un número entre 1.5 y 5.');
  }
  if (obj.controles !== undefined) {
    if (!esObjeto(obj.controles)) problemas.push('"controles" debe ser un objeto.');
    else {
      claves(obj.controles, ['modoCreador', 'personaje', 'tripo3d'], 'controles', problemas);
      for (const k of ['modoCreador', 'personaje', 'tripo3d']) if (obj.controles[k] !== undefined) booleano(obj.controles[k], `controles.${k}`, problemas);
    }
  }
  if (obj.paneles !== undefined) {
    if (!esObjeto(obj.paneles)) problemas.push('"paneles" debe ser un objeto.');
    else {
      claves(obj.paneles, PANELES, 'paneles', problemas);
      for (const k of PANELES) if (obj.paneles[k] !== undefined) booleano(obj.paneles[k], `paneles.${k}`, problemas);
    }
  }
  if (obj.placeholder !== undefined && obj.placeholder !== null && (typeof obj.placeholder !== 'string' || obj.placeholder.length > 200)) {
    problemas.push('"placeholder" debe ser texto de máx. 200 caracteres o null.');
  }
  if (obj.camposPropios !== undefined) {
    if (!Array.isArray(obj.camposPropios)) problemas.push('"camposPropios" debe ser una lista.');
    else {
      if (obj.camposPropios.length > MAX_CAMPOS) problemas.push(`"camposPropios" admite como máximo ${MAX_CAMPOS} controles.`);
      const ids = new Set();
      obj.camposPropios.forEach((c, i) => validarCampo(c, i, ids, problemas));
    }
  }

  if (problemas.length) return { valido: false, problemas, interfaz: {} };
  const { version, ...resto } = clonar(obj);
  if (resto.camposPropios) resto.camposPropios = resto.camposPropios.map((c) => ({ ...c, destino: c.destino || 'ambos' }));
  return { valido: true, problemas: [], interfaz: resto };
}

/** Native capabilities of the engine ⊕ the validated interfaz; an invalid interfaz is ignored entirely. */
export function resolverCapacidades({ motorBase, interfaz } = {}) {
  const nativas = capacidadesNativas(estiloDeMotor(motorBase));
  if (!interfaz) return nativas;
  const val = validarInterfaz(interfaz, { motorBase });
  return val.valido ? fusionar(nativas, val.interfaz) : nativas;
}

/** Duration to keep when a style is chosen: out of [min, max] → the style's default. */
export function ajustarDuracion(actual, cap) {
  const { min, max, defecto } = cap.duracion;
  return actual < min || actual > max ? defecto : actual;
}

export function valoresCamposPorDefecto(cap) {
  return Object.fromEntries((cap.camposPropios || []).map((c) => [c.id, c.defecto]));
}

function coercionar(c, v) {
  if (c.tipo === 'select') return c.opciones.some((o) => o.valor === v) ? v : c.defecto;
  if (c.tipo === 'toggle') return v === true || v === 'true' ? true : v === false || v === 'false' ? false : c.defecto;
  if (c.tipo === 'texto') return v === undefined || v === null ? c.defecto : String(v).slice(0, 200);
  const n = typeof v === 'number' ? v : Number(v);
  if (v === undefined || v === null || v === '' || !Number.isFinite(n)) return c.defecto;
  if ((numeroValido(c.min) && n < c.min) || (numeroValido(c.max) && n > c.max)) return c.defecto;
  return n;
}

/** Keeps only the style's declared fields, coerced to their type; anything invalid falls back to the default. */
export function normalizarValoresCampos(cap, valores = {}) {
  const v = esObjeto(valores) ? valores : {};
  return Object.fromEntries((cap.camposPropios || []).map((c) => [c.id, coercionar(c, v[c.id])]));
}

/** Example interfaz.json for an edit-only style (motorBase video-propio). */
export const EJEMPLO_INTERFAZ = {
  version: 1,
  etapas: { idea: false, guion: false },
  voz: { origen: 'grabacion', requerida: 'obligatoria' },
  entradas: { grabacionesVideo: 'obligatoria', adjuntos: ['video', 'audio'] },
  formatos: ['vertical'],
  duracion: { opciones: [30, 60, 90], min: 15, max: 90, defecto: 60 },
  controles: { modoCreador: false, tripo3d: false },
  placeholder: 'Sube tus clips y cuéntame qué quieres destacar',
  camposPropios: [
    {
      id: 'intensidad-cortes',
      tipo: 'select',
      etiqueta: 'Intensidad de cortes',
      ayuda: 'Cada cuánto cambia el plano.',
      opciones: [{ valor: 'suave', etiqueta: 'Suave' }, { valor: 'media', etiqueta: 'Media' }, { valor: 'frenetica', etiqueta: 'Frenética' }],
      defecto: 'media',
      destino: 'ambos'
    },
    { id: 'subtitulos-grandes', tipo: 'toggle', etiqueta: 'Subtítulos grandes', defecto: true, destino: 'render' }
  ]
};

/** Spanish summary of the catalog for the Laboratorio architect prompt. */
export function resumenCatalogoParaIA() {
  const lineas = CATALOGO_INTERFAZ.capacidades.map((c) => `- \`${c.ruta}\` (${c.tipo}${c.valores ? `: ${c.valores.join(' | ')}` : ''}) — ${c.descripcion}`);
  return [
    'CATÁLOGO DE LA INTERFAZ DEL ESTUDIO (interfaz.json en la raíz del paquete):',
    ...lineas,
    'Reglas: declara solo lo que cambia respecto al motor base (lo demás se hereda); claves desconocidas invalidan el archivo; "modo" no se declara (lo decide motorBase).',
    `Valores por defecto (base): ${JSON.stringify(BASE)}`,
    'Ejemplo (estilo de solo edición con motorBase video-propio):',
    JSON.stringify(EJEMPLO_INTERFAZ, null, 2)
  ].join('\n');
}
