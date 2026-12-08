// Shot reference spec: what a style's director writes per shot (scale, angle, lens, distance, subjects, light) and the
// optical geometry that turns it into real numbers (field of view, camera distance for a scale, camera height).
// No I/O of its own; shared by the generator, the MCP and the tests.
import { OBJETOS, POSES_MANOS, formaPorTexto } from './objetos.mjs';

/** Adult standing height and eye heights used to place people (metres). */
export const ALTURA_PERSONA = { 'de-pie': 1.7, sentado: 1.3 };
export const ALTURA_OJOS = { 'de-pie': 1.6, sentado: 1.2 };

/**
 * Shot scales. `alto` = vertical span of the frame at the subject (metres); `aire` = headroom above the crown as a
 * fraction of the frame (negative crops the head; null = the subject is not framed by the head).
 */
export const ESCALAS = {
  'gran-general': { nombre: 'Gran plano general', ingles: 'extreme wide shot', alto: 12, aire: null },
  general: { nombre: 'Plano general', ingles: 'wide shot', alto: 4, aire: null },
  entero: { nombre: 'Plano entero', ingles: 'full shot, head to toe', alto: 2.1, aire: 0.08 },
  americano: { nombre: 'Plano americano', ingles: 'cowboy shot, framed from mid-thigh up', alto: 1.25, aire: 0.08 },
  medio: { nombre: 'Plano medio', ingles: 'medium shot, framed from the waist up', alto: 0.85, aire: 0.08 },
  'medio-corto': { nombre: 'Plano medio corto', ingles: 'medium close-up, framed from mid-chest up', alto: 0.6, aire: 0.07 },
  'primer-plano': { nombre: 'Primer plano', ingles: 'close-up, head and shoulders', alto: 0.38, aire: 0.05 },
  primerisimo: { nombre: 'Primerísimo primer plano', ingles: 'extreme close-up, forehead to chin', alto: 0.2, aire: -0.12 },
  detalle: { nombre: 'Plano detalle', ingles: 'insert detail shot of an object', alto: 0.15, aire: null }
};

export const ANGULOS = ['normal', 'picado', 'contrapicado', 'cenital', 'nadir', 'holandes'];
export const ORIENTACIONES = ['frente', 'tres-cuartos-izq', 'tres-cuartos-der', 'perfil-izq', 'perfil-der', 'espalda'];
export const POSTURAS = ['de-pie', 'sentado'];
export const LADOS_LUZ = ['izquierda', 'derecha', 'frente', 'detras', 'arriba'];
export const ZONAS_TEXTO = ['arriba', 'abajo', 'izquierda', 'derecha', 'ninguna'];
export const MOVIMIENTOS = ['fijo', 'push-in', 'pull-out', 'paneo-izq', 'paneo-der', 'travelling-izq', 'travelling-der', 'tilt-arriba', 'tilt-abajo', 'mano', 'orbita'];
export const FORMATOS = ['vertical', 'horizontal'];
const MAX_PLANOS = 60;
const MAX_SUJETOS = 6;
const LENTE_DEFECTO = 26;

const grados = (rad) => (rad * 180) / Math.PI;
const redondear = (n, d = 2) => +Number(n).toFixed(d);
const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const numeroEn = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

/** Sensor of a 35 mm-equivalent lens cropped to the video format (mm). */
function sensor(formato) {
  const largo = 36, corto = (36 * 9) / 16;
  return formato === 'vertical' ? { ancho: corto, alto: largo } : { ancho: largo, alto: corto };
}

/** Field of view in degrees for a 35 mm-equivalent focal length in the video format. */
export function campoVisual(lenteMm, formato = 'horizontal') {
  const s = sensor(formato);
  return {
    horizontal: redondear(grados(2 * Math.atan(s.ancho / (2 * lenteMm))), 2),
    vertical: redondear(grados(2 * Math.atan(s.alto / (2 * lenteMm))), 2)
  };
}

/** Visible width and height (metres) at a distance. */
export function cuadroVisible(lenteMm, distanciaM, formato = 'horizontal') {
  const s = sensor(formato);
  return { ancho: (distanciaM * s.ancho) / lenteMm, alto: (distanciaM * s.alto) / lenteMm };
}

/** Camera-to-subject distance (metres) that frames a scale with a lens. */
export function distanciaParaEscala(escala, lenteMm, formato = 'horizontal') {
  const e = ESCALAS[escala];
  if (!e) return null;
  return redondear((e.alto * lenteMm) / sensor(formato).alto, 2);
}

/** Scale closest to what a lens actually shows at a distance (compared in log space). */
export function escalaPorDistancia(lenteMm, distanciaM, formato = 'horizontal') {
  const alto = cuadroVisible(lenteMm, distanciaM, formato).alto;
  let mejor = null, dif = Infinity;
  for (const [id, e] of Object.entries(ESCALAS)) {
    const d = Math.abs(Math.log(alto / e.alto));
    if (d < dif) { dif = d; mejor = id; }
  }
  return mejor;
}

/** Default camera height for an angle and the main subject's posture. */
export function alturaCamaraPorAngulo(angulo, postura = 'de-pie') {
  const ojos = ALTURA_OJOS[postura] ?? ALTURA_OJOS['de-pie'];
  switch (angulo) {
    case 'picado': return redondear(ojos + 0.5);
    case 'contrapicado': return redondear(Math.max(0.4, ojos - 0.8));
    case 'cenital': return redondear(ALTURA_PERSONA[postura] + 1);
    case 'nadir': return 0.3;
    default: return ojos;
  }
}

/** Heights of the visible frame at the subject: crown, frame top/bottom and aim point (metres above the floor). */
/** Real size of an object subject (metres), from its class or its tamanoM (height). */
export function medidasObjeto(s, objetos = OBJETOS) {
  const def = objetos[s.forma] || objetos.generico || OBJETOS.generico;
  const dims = def.dimsPorPose?.[s.pose] || def.dims;
  const k = typeof s.tamanoM === 'number' ? s.tamanoM / Math.max(0.01, dims.alto) : 1;
  return { ancho: dims.ancho * k, alto: dims.alto * k, fondo: dims.fondo * k, apoyo: def.apoyo };
}

/** Height (m) of the centre of the first object: what a shot without a person is aimed at. */
export function centroObjetos(sujetos, objetos = OBJETOS) {
  const o = sujetos.find((s) => s.tipo === 'objeto');
  if (!o) return 0.9;
  const m = medidasObjeto(o, objetos);
  return m.apoyo + m.alto / 2;
}

export function alturasDelCuadro(plano, objetos = OBJETOS) {
  const e = ESCALAS[plano.escala];
  const principal = plano.sujetos.find((s) => s.tipo === 'persona');
  const corona = ALTURA_PERSONA[principal?.postura || 'de-pie'];
  let arriba;
  if (principal && e.aire !== null) arriba = corona + e.aire * e.alto;
  else if (plano.escala === 'detalle' || !principal) arriba = centroObjetos(plano.sujetos, objetos) + e.alto / 2;
  else arriba = Math.max(e.alto * 0.85, corona + e.alto * 0.25);
  return { corona, arriba, abajo: arriba - e.alto, centro: arriba - e.alto / 2 };
}

/** Camera tilt in degrees (negative = looking down). */
export function inclinacionPlano(plano, objetos = OBJETOS) {
  if (plano.angulo === 'cenital') return -90;
  const alt = alturasDelCuadro(plano, objetos);
  return Math.round((Math.atan2(alt.centro - plano.alturaCamaraM, plano.distanciaM) * 180) / Math.PI);
}

function texto(v, max) {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function validarSujeto(s, ruta, problemas) {
  if (!esObjeto(s)) { problemas.push(`"${ruta}" debe ser un objeto.`); return null; }
  if (!['persona', 'objeto'].includes(s.tipo)) problemas.push(`"${ruta}.tipo" debe ser persona u objeto.`);
  if (s.x !== undefined && !numeroEn(s.x, 0, 1)) problemas.push(`"${ruta}.x" es la posición horizontal en el cuadro: un número de 0 (borde izquierdo) a 1 (borde derecho).`);
  if (s.orientacion !== undefined && !ORIENTACIONES.includes(s.orientacion)) problemas.push(`"${ruta}.orientacion" debe ser uno de: ${ORIENTACIONES.join(', ')}.`);
  if (s.postura !== undefined && !POSTURAS.includes(s.postura)) problemas.push(`"${ruta}.postura" debe ser de-pie o sentado.`);
  if (s.profundidadM !== undefined && !numeroEn(s.profundidadM, -5, 50)) problemas.push(`"${ruta}.profundidadM" (metros detrás del sujeto principal; negativo = delante) debe estar entre -5 y 50.`);
  if (s.tamanoM !== undefined && !numeroEn(s.tamanoM, 0.01, 10)) problemas.push(`"${ruta}.tamanoM" (alto del objeto en metros) debe estar entre 0.01 y 10.`);
  if (s.forma !== undefined && !(typeof s.forma === 'string' && /^[a-z][a-z0-9-]{1,39}$/.test(s.forma))) problemas.push(`"${ruta}.forma" debe ser el id de un objeto (${Object.keys(OBJETOS).join(', ')} o uno del estilo).`);
  if (s.pose !== undefined && !POSES_MANOS.includes(s.pose)) problemas.push(`"${ruta}.pose" (de las manos) debe ser uno de: ${POSES_MANOS.join(', ')}.`);
  const forma = s.tipo !== 'objeto' ? null : typeof s.forma === 'string' && /^[a-z][a-z0-9-]{1,39}$/.test(s.forma) ? s.forma : formaPorTexto(s.etiqueta);
  return {
    tipo: s.tipo,
    etiqueta: texto(s.etiqueta, 40) || (s.tipo === 'objeto' ? OBJETOS[forma]?.nombre || 'objeto' : 'persona'),
    x: numeroEn(s.x, 0, 1) ? s.x : 0.5,
    orientacion: ORIENTACIONES.includes(s.orientacion) ? s.orientacion : 'frente',
    postura: POSTURAS.includes(s.postura) ? s.postura : 'de-pie',
    profundidadM: numeroEn(s.profundidadM, -5, 50) ? s.profundidadM : 0,
    ...(s.tipo === 'objeto' ? {
      forma,
      ...(numeroEn(s.tamanoM, 0.01, 10) ? { tamanoM: s.tamanoM } : {}),
      ...(POSES_MANOS.includes(s.pose) ? { pose: s.pose } : {})
    } : {})
  };
}

function validarPlano(p, i, formato, problemas, avisos, objetos) {
  const ruta = `planos[${i}]`;
  if (!esObjeto(p)) { problemas.push(`"${ruta}" debe ser un objeto.`); return null; }
  if (!Number.isInteger(p.numero) || p.numero < 1) problemas.push(`"${ruta}.numero" debe ser un entero desde 1.`);
  if (!Object.hasOwn(ESCALAS, p.escala)) problemas.push(`"${ruta}.escala" debe ser uno de: ${Object.keys(ESCALAS).join(', ')}.`);
  if (p.angulo !== undefined && !ANGULOS.includes(p.angulo)) problemas.push(`"${ruta}.angulo" debe ser uno de: ${ANGULOS.join(', ')}.`);
  if (p.lenteMm !== undefined && !numeroEn(p.lenteMm, 10, 300)) problemas.push(`"${ruta}.lenteMm" (focal equivalente a 35 mm) debe estar entre 10 y 300.`);
  if (p.distanciaM !== undefined && !numeroEn(p.distanciaM, 0.05, 200)) problemas.push(`"${ruta}.distanciaM" debe estar entre 0.05 y 200 metros.`);
  if (p.alturaCamaraM !== undefined && !numeroEn(p.alturaCamaraM, 0.05, 20)) problemas.push(`"${ruta}.alturaCamaraM" debe estar entre 0.05 y 20 metros.`);
  if (p.inclinacionGrados !== undefined && !numeroEn(p.inclinacionGrados, -45, 45)) problemas.push(`"${ruta}.inclinacionGrados" debe estar entre -45 y 45.`);
  if (p.zonaTexto !== undefined && !ZONAS_TEXTO.includes(p.zonaTexto)) problemas.push(`"${ruta}.zonaTexto" debe ser uno de: ${ZONAS_TEXTO.join(', ')}.`);
  if (p.movimiento !== undefined && !MOVIMIENTOS.includes(p.movimiento)) problemas.push(`"${ruta}.movimiento" debe ser uno de: ${MOVIMIENTOS.join(', ')}.`);
  if (p.luz !== undefined) {
    if (!esObjeto(p.luz)) problemas.push(`"${ruta}.luz" debe ser un objeto {lado, tipo, kelvin}.`);
    else {
      if (p.luz.lado !== undefined && !LADOS_LUZ.includes(p.luz.lado)) problemas.push(`"${ruta}.luz.lado" debe ser uno de: ${LADOS_LUZ.join(', ')}.`);
      if (p.luz.kelvin !== undefined && !numeroEn(p.luz.kelvin, 1500, 12000)) problemas.push(`"${ruta}.luz.kelvin" debe estar entre 1500 y 12000.`);
    }
  }
  let sujetos = [];
  if (p.sujetos !== undefined) {
    if (!Array.isArray(p.sujetos)) problemas.push(`"${ruta}.sujetos" debe ser una lista.`);
    else if (p.sujetos.length > MAX_SUJETOS) problemas.push(`"${ruta}.sujetos" admite como máximo ${MAX_SUJETOS}.`);
    else sujetos = p.sujetos.map((s, k) => validarSujeto(s, `${ruta}.sujetos[${k}]`, problemas)).filter(Boolean);
  }
  if (!Object.hasOwn(ESCALAS, p.escala)) return null;

  const angulo = ANGULOS.includes(p.angulo) ? p.angulo : 'normal';
  const lenteMm = numeroEn(p.lenteMm, 10, 300) ? p.lenteMm : LENTE_DEFECTO;
  const principal = sujetos.find((s) => s.tipo === 'persona');
  const calculada = distanciaParaEscala(p.escala, lenteMm, formato);
  const escrita = numeroEn(p.distanciaM, 0.05, 200) ? p.distanciaM : null;
  if (escrita !== null && (escrita / calculada > 1.5 || calculada / escrita > 1.5)) {
    const vista = escalaPorDistancia(lenteMm, escrita, formato);
    avisos.push(`plano ${p.numero}: con ${lenteMm} mm a ${escrita} m se ve un ${ESCALAS[vista].nombre.toLowerCase()}, no un ${ESCALAS[p.escala].nombre.toLowerCase()}; la distancia para esa escala es ~${calculada} m.`);
  }
  const distanciaM = escrita ?? calculada;
  if (distanciaM < 0.2) avisos.push(`plano ${p.numero}: a ${distanciaM} m un móvil no enfoca (mínimo ~0,15–0,2 m); usa el tele (${Math.round(lenteMm * 3)} mm ≈ 3x) a ~${+(distanciaM * 3).toFixed(2)} m.`);
  // Overhead: the camera hangs above the subject (person crown or a prop on a 0.75 m table) at the shot distance.
  for (const s of sujetos) {
    if (s.tipo === 'objeto' && !objetos[s.forma]) {
      avisos.push(`plano ${p.numero}: no hay dibujo para el objeto «${s.forma}»; se dibuja genérico (formas: ${Object.keys(objetos).join(', ')}).`);
      s.forma = 'generico';
    }
  }
  // Without a person the camera is aimed at the first object; with one, at the person (eye-height rules).
  const centro = centroObjetos(sujetos, objetos);
  const alturaSinPersona = { normal: centro, holandes: centro, picado: centro + distanciaM * 0.7, contrapicado: Math.max(0.1, centro - distanciaM * 0.5), nadir: 0.3, cenital: centro + distanciaM };
  const encima = principal ? ALTURA_PERSONA[principal.postura] : centro + (sujetos.find((s) => s.tipo === 'objeto') ? medidasObjeto(sujetos.find((s) => s.tipo === 'objeto'), objetos).alto / 2 : 0);
  const luz = esObjeto(p.luz) ? {
    lado: LADOS_LUZ.includes(p.luz.lado) ? p.luz.lado : 'izquierda',
    tipo: texto(p.luz.tipo, 60),
    ...(numeroEn(p.luz.kelvin, 1500, 12000) ? { kelvin: p.luz.kelvin } : {})
  } : null;
  return {
    numero: p.numero,
    nombre: texto(p.nombre, 60),
    escala: p.escala,
    angulo,
    inclinacionGrados: angulo === 'holandes' ? (numeroEn(p.inclinacionGrados, -45, 45) ? p.inclinacionGrados : 12) : 0,
    lenteMm,
    distanciaM,
    distanciaCalculada: escrita === null,
    alturaCamaraM: numeroEn(p.alturaCamaraM, 0.05, 20) ? p.alturaCamaraM : angulo === 'cenital' ? redondear(encima + distanciaM) : principal ? alturaCamaraPorAngulo(angulo, principal.postura) : redondear(alturaSinPersona[angulo]),
    sujetos,
    luz,
    zonaTexto: ZONAS_TEXTO.includes(p.zonaTexto) ? p.zonaTexto : 'ninguna',
    movimiento: MOVIMIENTOS.includes(p.movimiento) ? p.movimiento : 'fijo',
    accion: texto(p.accion, 240),
    lugar: texto(p.lugar, 240)
  };
}

/**
 * Validates and completes a references spec {titulo?, formato?, planos: [...]}.
 * Returns { valido, problemas, avisos, formato, titulo, planos } with missing distance and camera height computed.
 */
export function validarReferencias(spec, { objetos = OBJETOS } = {}) {
  const problemas = [], avisos = [];
  if (!esObjeto(spec)) return { valido: false, problemas: ['La especificación debe ser un objeto {formato, planos: [...]}.'], avisos, planos: [] };
  if (spec.formato !== undefined && !FORMATOS.includes(spec.formato)) problemas.push('"formato" debe ser vertical u horizontal.');
  const formato = FORMATOS.includes(spec.formato) ? spec.formato : 'vertical';
  if (!Array.isArray(spec.planos) || !spec.planos.length) problemas.push('"planos" debe ser una lista con al menos un plano.');
  else if (spec.planos.length > MAX_PLANOS) problemas.push(`"planos" admite como máximo ${MAX_PLANOS}.`);
  const planos = Array.isArray(spec.planos) && spec.planos.length <= MAX_PLANOS
    ? spec.planos.map((p, i) => validarPlano(p, i, formato, problemas, avisos, objetos)).filter(Boolean)
    : [];
  const numeros = planos.map((p) => p.numero);
  if (new Set(numeros).size !== numeros.length) problemas.push('Hay planos con el mismo "numero".');
  // Takes: what is physically shot. Each one covers one or more shots of the script (same camera position).
  const tomas = [];
  if (spec.tomas !== undefined) {
    if (!Array.isArray(spec.tomas) || spec.tomas.length > MAX_PLANOS) problemas.push(`"tomas" debe ser una lista de como máximo ${MAX_PLANOS}.`);
    else spec.tomas.forEach((t, i) => {
      const ruta = `tomas[${i}]`;
      if (!esObjeto(t)) return problemas.push(`"${ruta}" debe ser un objeto {id, planos, fondo?, notas?}.`);
      if (!/^T\d{2,3}$/.test(String(t.id || ''))) problemas.push(`"${ruta}.id" debe ser T01, T02…`);
      const lista = Array.isArray(t.planos) ? t.planos : [];
      if (!lista.length || lista.some((n) => !numeros.includes(n))) problemas.push(`"${ruta}.planos" debe listar números de planos que existen (${numeros.join(', ')}).`);
      const posicion = /^P\d{1,2}$/i.test(String(t.posicion || '')) ? String(t.posicion).toUpperCase() : '';
      tomas.push({ id: String(t.id || ''), planos: lista, ...(posicion ? { posicion } : {}), ...(texto(t.fondo, 120) ? { fondo: texto(t.fondo, 120) } : {}), ...(texto(t.notas, 200) ? { notas: texto(t.notas, 200) } : {}) });
    });
    if (new Set(tomas.map((t) => t.id)).size !== tomas.length) problemas.push('Hay tomas con el mismo "id".');
  }
  return { valido: problemas.length === 0, problemas, avisos, formato, titulo: texto(spec.titulo, 80), planos, tomas };
}
