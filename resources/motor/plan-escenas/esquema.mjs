// Contracts for scene/take planning: the per-scene plan a planner agent writes (planes/escena-NN.json)
// and the style's planning config (planificacion.json in a Laboratorio package).
import { validarComposicion } from '../composicion/esquema.mjs';

export const DIMENSIONES_BASE = ['encuadre', 'camara', 'luz', 'imagen', 'recursos', 'tecnicaCine', 'tecnicaEdicion'];
export const TIPOS_RECURSO = ['stock', '3d', 'generado', 'grabacion', 'captura', 'digital', 'texto', 'audio'];
export const TECNICAS_ESCENA = ['composicion', '3d-threejs', 'grabacion-chrome', 'clip-grabado', 'motion-2d', 'ia-generada'];
// Steps a browser recording understands (same list as tutorial-web's Navegador.ACCIONES; a test keeps them equal, importing it here would load Playwright).
export const ACCIONES_PASO = ['ir', 'mover', 'clic', 'escribir', 'tecla', 'desplazar', 'resaltar', 'acercar', 'alejar', 'esperar'];
export const PLANIFICACION_POR_DEFECTO = {
  version: 1,
  activa: true,
  dimensiones: DIMENSIONES_BASE,
  propias: [],
  tomas: { min: 1, max: 6 },
  reglas: [],
  prompts: { cuando: 'necesario' },
  variacion: { modo: 'fija', variantes: [] }
};

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const texto = (v) => typeof v === 'string' && v.trim().length > 0;
const numero = (v) => typeof v === 'number' && Number.isFinite(v);
const clonar = (v) => JSON.parse(JSON.stringify(v));
const ID_PROPIA = /^[a-z][a-zA-Z0-9-]{1,39}$/;
// Seconds tolerance when checking that takes cover the scene in order.
const TOLERANCIA = 0.05;

// Required text fields of each structured dimension.
const CAMPOS_DIMENSION = {
  encuadre: ['plano', 'angulo', 'composicion'],
  camara: ['movimiento'],
  luz: ['esquema', 'direccion', 'temperatura', 'contraste'],
  tecnicaEdicion: ['corte', 'ritmo']
};

function validarWeb(web, ruta, problemas) {
  if (!esObjeto(web)) return problemas.push(`"${ruta}.web" debe ser { url, pasos }.`);
  if (typeof web.url !== 'string' || !/^https?:\/\/\S+$/i.test(web.url)) problemas.push(`"${ruta}.web.url" debe ser una dirección http o https.`);
  if (!Array.isArray(web.pasos) || web.pasos.length < 1 || web.pasos.length > 40) return problemas.push(`"${ruta}.web.pasos" debe tener entre 1 y 40 pasos.`);
  web.pasos.forEach((p, i) => {
    if (!esObjeto(p) || !ACCIONES_PASO.includes(p.accion)) return problemas.push(`"${ruta}.web.pasos[${i}].accion" debe ser una de: ${ACCIONES_PASO.join(', ')}.`);
    if (p.t !== undefined && (!numero(p.t) || p.t < 0)) problemas.push(`"${ruta}.web.pasos[${i}].t" debe ser segundos desde el inicio de la toma (0 o más).`);
  });
}

function validarDimension(dim, valor, ruta, problemas, grabacionesWeb) {
  if (CAMPOS_DIMENSION[dim]) {
    if (!esObjeto(valor)) return problemas.push(`"${ruta}.${dim}" falta o no es un objeto (${CAMPOS_DIMENSION[dim].join(', ')}).`);
    for (const k of CAMPOS_DIMENSION[dim]) if (!texto(valor[k])) problemas.push(`"${ruta}.${dim}.${k}" es obligatorio.`);
    return;
  }
  if (dim === 'recursos') {
    if (!Array.isArray(valor)) return problemas.push(`"${ruta}.recursos" debe ser una lista.`);
    valor.forEach((r, i) => {
      if (!esObjeto(r) || !TIPOS_RECURSO.includes(r.tipo) || !texto(r.descripcion)) {
        problemas.push(`"${ruta}.recursos[${i}]" debe ser { tipo: ${TIPOS_RECURSO.join('|')}, descripcion }.`);
      } else if (r.web !== undefined) {
        if (r.tipo !== 'captura') problemas.push(`"${ruta}.recursos[${i}].web" solo vale en recursos de tipo captura.`);
        else if (grabacionesWeb === 'no') problemas.push(`"${ruta}.recursos[${i}].web" no está permitido: este estilo no graba el navegador.`);
        else validarWeb(r.web, `${ruta}.recursos[${i}]`, problemas);
      }
    });
    return;
  }
  if (!texto(valor)) problemas.push(`"${ruta}.${dim}" es obligatorio (texto).`);
}

/** Validates one scene plan against the dimensions the style enables. */
export function validarPlanEscena(obj, { dimensiones = DIMENSIONES_BASE, propias = [], grabacionesWeb = 'no' } = {}) {
  const problemas = [];
  if (!esObjeto(obj)) return { valido: false, problemas: ['El plan de escena debe ser un objeto JSON.'], plan: null };
  if (!texto(String(obj.escena ?? ''))) problemas.push('"escena" es obligatorio.');
  if (!numero(obj.duracion) || obj.duracion <= 0) problemas.push('"duracion" debe ser un número de segundos mayor que 0.');
  if (!texto(obj.intencion)) problemas.push('"intencion" es obligatoria: qué debe sentir o entender quien mira la escena.');
  if (!Array.isArray(obj.tomas) || !obj.tomas.length) {
    problemas.push('"tomas" debe tener al menos una toma.');
    return { valido: false, problemas, plan: null };
  }
  const ajenas = DIMENSIONES_BASE.filter((d) => !dimensiones.includes(d));
  const ids = new Set();
  let cursor = 0;
  obj.tomas.forEach((t, i) => {
    const ruta = `tomas[${i}]`;
    if (!esObjeto(t)) return problemas.push(`"${ruta}" debe ser un objeto.`);
    if (!texto(t.id)) problemas.push(`"${ruta}.id" es obligatorio.`);
    else if (ids.has(t.id)) problemas.push(`La toma "${t.id}" está repetida.`);
    else ids.add(t.id);
    if (!numero(t.inicio) || !numero(t.duracion) || t.duracion <= 0) {
      problemas.push(`"${ruta}" necesita inicio y duracion en segundos.`);
    } else {
      if (Math.abs(t.inicio - cursor) > TOLERANCIA) problemas.push(`"${ruta}" empieza en ${t.inicio}s y debería empezar en ${+cursor.toFixed(2)}s: las tomas van en orden y sin hueco.`);
      cursor = t.inicio + t.duracion;
    }
    for (const d of dimensiones) validarDimension(d, t[d], ruta, problemas, grabacionesWeb);
    for (const d of ajenas) if (t[d] !== undefined) problemas.push(`"${ruta}.${d}" no es una dimensión de este estilo.`);
    for (const p of propias) if (!texto(t.extra?.[p.id])) problemas.push(`"${ruta}.extra.${p.id}" es obligatorio (${p.descripcion}).`);
    if (typeof t.necesitaPrompt !== 'boolean') problemas.push(`"${ruta}.necesitaPrompt" debe ser true o false.`);
    if (t.necesitaPrompt) {
      if (!esObjeto(t.prompt)) problemas.push(`"${ruta}.prompt" es obligatorio cuando necesitaPrompt es true.`);
      else {
        if (!['imagen', 'video'].includes(t.prompt.tipo)) problemas.push(`"${ruta}.prompt.tipo" debe ser imagen o video.`);
        if (!texto(t.prompt.texto)) problemas.push(`"${ruta}.prompt.texto" es obligatorio.`);
      }
    }
    if (t.composicion !== undefined) {
      const vc = validarComposicion(t.composicion);
      if (!vc.valido) problemas.push(...vc.problemas.map((p) => `${ruta}.composicion: ${p}`));
    }
    if (t.tecnica !== undefined && !TECNICAS_ESCENA.includes(t.tecnica)) {
      problemas.push(`"${ruta}.tecnica" inválida ("${t.tecnica}"). Opciones: ${TECNICAS_ESCENA.join(', ')}.`);
    }
  });
  if (obj.tecnica !== undefined && !TECNICAS_ESCENA.includes(obj.tecnica)) {
    problemas.push(`"tecnica" inválida ("${obj.tecnica}"). Opciones: ${TECNICAS_ESCENA.join(', ')}.`);
  }
  if (numero(obj.duracion) && Math.abs(cursor - obj.duracion) > TOLERANCIA) {
    problemas.push(`Las tomas cubren ${+cursor.toFixed(2)}s y la escena dura ${obj.duracion}s: deben cubrirla entera.`);
  }
  if (problemas.length) return { valido: false, problemas, plan: null };
  const plan = clonar(obj);
  for (const t of plan.tomas) if (!t.necesitaPrompt) delete t.prompt;
  return { valido: true, problemas: [], plan };
}

function lista(valor, ruta, problemas) {
  if (!Array.isArray(valor)) problemas.push(`"${ruta}" debe ser una lista.`);
  return Array.isArray(valor);
}

/** Validates a style's planificacion.json; `archivos` are the package paths (rules must exist). Defaults filled. */
export function validarPlanificacion(obj, { archivos = [] } = {}) {
  const problemas = [];
  if (!esObjeto(obj)) return { valido: false, problemas: ['planificacion.json debe ser un objeto JSON.'], planificacion: null };
  const permitidas = ['version', 'activa', 'dimensiones', 'propias', 'tomas', 'reglas', 'prompts', 'variacion'];
  for (const k of Object.keys(obj)) if (!permitidas.includes(k)) problemas.push(`"${k}" no es una opción de planificacion.json.`);
  if (obj.version !== undefined && obj.version !== 1) problemas.push('"version" debe ser 1.');
  if (obj.activa !== undefined && typeof obj.activa !== 'boolean') problemas.push('"activa" debe ser true o false.');
  if (obj.dimensiones !== undefined && lista(obj.dimensiones, 'dimensiones', problemas)) {
    const malas = obj.dimensiones.filter((d) => !DIMENSIONES_BASE.includes(d));
    if (malas.length) problemas.push(`"dimensiones" tiene valores no válidos: ${malas.join(', ')} (válidos: ${DIMENSIONES_BASE.join(', ')}; las propias van en "propias").`);
  }
  if (obj.propias !== undefined && lista(obj.propias, 'propias', problemas)) {
    const ids = new Set();
    obj.propias.forEach((p, i) => {
      if (!esObjeto(p) || !ID_PROPIA.test(String(p.id || '')) || !texto(p.descripcion)) problemas.push(`"propias[${i}]" debe ser { id, descripcion }.`);
      else if (DIMENSIONES_BASE.includes(p.id) || ids.has(p.id)) problemas.push(`"propias[${i}].id" ("${p.id}") repite una dimensión.`);
      else ids.add(p.id);
    });
  }
  if (obj.tomas !== undefined) {
    const t = obj.tomas;
    if (!esObjeto(t) || !Number.isInteger(t.min ?? 1) || !Number.isInteger(t.max ?? 6) || (t.min ?? 1) < 1 || (t.max ?? 6) > 20 || (t.min ?? 1) > (t.max ?? 6)) {
      problemas.push('"tomas" debe ser { min, max } enteros con 1 ≤ min ≤ max ≤ 20.');
    }
  }
  if (obj.reglas !== undefined && lista(obj.reglas, 'reglas', problemas)) {
    for (const r of obj.reglas) if (!archivos.includes(r)) problemas.push(`"reglas" apunta a un archivo que no está en el paquete: ${r}.`);
  }
  if (obj.prompts !== undefined) {
    if (!esObjeto(obj.prompts)) problemas.push('"prompts" debe ser un objeto.');
    else {
      if (obj.prompts.cuando !== undefined && !['necesario', 'siempre', 'nunca'].includes(obj.prompts.cuando)) problemas.push('"prompts.cuando" debe ser necesario, siempre o nunca.');
      if (obj.prompts.guia !== undefined && !archivos.includes(obj.prompts.guia)) problemas.push(`"prompts.guia" apunta a un archivo que no está en el paquete: ${obj.prompts.guia}.`);
    }
  }
  if (obj.variacion !== undefined) {
    const v = obj.variacion;
    if (!esObjeto(v)) problemas.push('"variacion" debe ser un objeto.');
    else {
      if (v.modo !== undefined && !['fija', 'por-video'].includes(v.modo)) problemas.push('"variacion.modo" debe ser fija o por-video.');
      if (v.variantes !== undefined && lista(v.variantes, 'variacion.variantes', problemas)) {
        const ids = new Set();
        v.variantes.forEach((x, i) => {
          if (!esObjeto(x) || !texto(x.id) || !texto(x.nombre) || !texto(x.descripcion)) problemas.push(`"variacion.variantes[${i}]" debe ser { id, nombre, descripcion, reglas? }.`);
          else if (ids.has(x.id)) problemas.push(`La variante "${x.id}" está repetida.`);
          else ids.add(x.id);
          for (const r of (esObjeto(x) && Array.isArray(x.reglas) ? x.reglas : [])) if (!archivos.includes(r)) problemas.push(`La variante "${x.id}" apunta a un archivo que no está en el paquete: ${r}.`);
        });
      }
    }
  }
  if (problemas.length) return { valido: false, problemas, planificacion: null };
  const d = PLANIFICACION_POR_DEFECTO;
  return {
    valido: true,
    problemas: [],
    planificacion: clonar({
      version: 1,
      activa: obj.activa ?? d.activa,
      dimensiones: obj.dimensiones ?? d.dimensiones,
      propias: obj.propias ?? d.propias,
      tomas: { ...d.tomas, ...(obj.tomas || {}) },
      reglas: obj.reglas ?? d.reglas,
      prompts: { ...d.prompts, ...(obj.prompts || {}) },
      variacion: { ...d.variacion, ...(obj.variacion || {}) }
    })
  };
}
