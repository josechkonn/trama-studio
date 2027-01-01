// The plan of a 3D explainer: what is seen in each scene and on which spoken word it happens.
// The AI writes only this JSON; the engine decides places, camera and motion. Pure code: the server
// validates with it and the Remotion project (src/plan.mjs) resolves the same cues while rendering.
import { createCameraPlan, auditCameraPlan } from '../cinematografia.mjs';
import { CATALOGO } from '../fondos-catalogo.mjs';

export const MAX_PIEZAS = 5;
/** Longest stretch, in seconds, without a cue. */
export const MAX_QUIETO = 3.5;

export const PIEZAS = {
  objeto: 'cualquier cosa que no esté en la lista, armada con "partes"',
  pantalla: 'monitor con "lineas" (1 a 4 textos cortos) o una "imagen" del proyecto',
  documento: 'hoja con "lineas" (1 a 4) o una "imagen"',
  barras: 'gráfica 3D con "datos": [{"nombre","valor"}] (2 a 6)',
  red: 'red de nodos conectados; "nodos" (5 a 24)',
  chip: 'procesador con pines y capas; "texto" grabado',
  servidor: 'armario de servidores con luces',
  globo: 'planeta Tierra con meridianos y puntos de luz',
  cerebro: 'cerebro de dos hemisferios',
  engranaje: 'dos engranajes que encajan y giran',
  moneda: 'pila de monedas; "texto" de 1 a 3 letras o símbolo',
  frasco: 'frasco de laboratorio con líquido',
  bateria: 'batería con nivel; "nivel" de 0 a 1'
};
export const ACCIONES = {
  ilumina: 'se enciende',
  gira: 'da una vuelta',
  separa: 'se abre en sus partes',
  une: 'vuelve a armarse después de "separa"',
  crece: 'aumenta de tamaño',
  encoge: 'se reduce',
  sacude: 'tiembla: alerta, fallo, impacto',
  chispas: 'lanza chispas',
  conecta: 'manda un flujo de partículas a otra pieza ("hacia")',
  estalla: 'se rompe en fragmentos y desaparece',
  sale: 'se va de la escena'
};
/** Number of measures of each basic shape. */
export const FORMAS = {
  caja: { n: 3, uso: 'ancho, alto, fondo' },
  cilindro: { n: 2, uso: 'radio, alto' },
  cono: { n: 2, uso: 'radio, alto' },
  esfera: { n: 1, uso: 'radio' },
  capsula: { n: 2, uso: 'radio, largo' },
  toro: { n: 2, uso: 'radio, grosor' }
};
export const MATERIALES = ['plastico', 'metal', 'vidrio', 'madera', 'piedra', 'tela', 'luz'];

const HEX = /^#[0-9a-f]{6}$/i;
const ID = /^[a-z][a-z0-9_-]{0,30}$/i;
const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const numero = (v) => typeof v === 'number' && Number.isFinite(v);
const normal = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

/** Words of a scene with their second. If the voice could not be transcribed, each one takes a time according to its length. */
export function palabrasDichas(escena, medidas) {
  if (medidas?.length) return medidas;
  const palabras = String(escena.text || '').split(/\s+/).filter(Boolean);
  const total = palabras.reduce((n, p) => n + p.length + 1, 0);
  let antes = 0;
  return palabras.map((text) => {
    const t = +((antes / total) * escena.duration).toFixed(2);
    antes += text.length + 1;
    return { text, t };
  });
}

/** Second (inside the scene) in which a word or phrase is said; "word#2" is its second time. Null when it is not said. */
export function cuando(palabras, en) {
  const [, frase, vez] = /^(.*?)(?:#(\d+))?$/.exec(String(en ?? '').trim()) || [];
  const buscadas = String(frase || '').split(/\s+/).map(normal).filter(Boolean);
  if (!buscadas.length) return null;
  const dichas = (palabras || []).map((p) => ({ n: normal(p.text), t: p.t })).filter((p) => p.n);
  let quedan = Number(vez) || 1;
  for (let i = 0; i + buscadas.length <= dichas.length; i++) {
    if (buscadas.every((b, j) => dichas[i + j].n === b) && --quedan === 0) return dichas[i].t;
  }
  return null;
}

/** Where each piece goes (units of one piece) so that none covers another. */
export function repartir(n, vertical) {
  const filas = {
    1: [1], 2: vertical ? [1, 1] : [2], 3: vertical ? [1, 2] : [3], 4: [2, 2], 5: vertical ? [2, 1, 2] : [3, 2]
  }[Math.max(1, Math.min(MAX_PIEZAS, n))];
  const PASO = 1.3;
  return filas.flatMap((cuantas, f) => Array.from({ length: cuantas }, (_, c) => ({
    x: (c - (cuantas - 1) / 2) * PASO, y: ((filas.length - 1) / 2 - f) * PASO
  })));
}

const LLENO = 0.92;
/** Free band of the picture, as fractions of its height: captions go on top in vertical and at the bottom in horizontal. */
const banda = (vertical, personaje) => (vertical ? (personaje ? [0.27, 0.7] : [0.27, 0.86]) : [0.07, 0.82]);

/**
 * Box the camera must fit so that the pieces stay clear of the captions and the character. The unit is one piece
 * alone on screen; the camera fits the box in 92% of the picture, so its empty part keeps the rest free.
 */
export function marcoDe(vertical, personaje) {
  const [desde, hasta] = banda(vertical, personaje);
  const alto = 1.3 * LLENO / (hasta - desde);
  return { alto, ancho: alto * (vertical ? 9 / 16 : 16 / 9), y: ((desde + hasta) / 2 - 0.5) * alto / LLENO };
}

/** Second at which a piece leaves the screen for good. */
export const seVa = (acciones) => Math.min(Infinity, ...acciones.filter((a) => a.hace === 'sale' || a.hace === 'estalla').map((a) => a.t));

const CAMBIO = 0.6, ANTES = 0.4;
/** Place and size of every piece at second t: those on screen share the band, and slide when one enters or leaves. */
export function lugaresEn(piezas, t, vertical, personaje) {
  const ancho = marcoDe(vertical, personaje).ancho * 0.94;
  // Room is made just before a piece enters, so it never appears on top of another.
  const desde = (p) => (p.entra > 0 ? Math.max(0.01, p.entra - ANTES) : 0);
  const reparto = (en) => {
    // A leaving piece keeps its place while its exit is still being seen.
    const estan = piezas.filter((p) => desde(p) <= en && en < p.sale + 0.5);
    // Of the two layouts (stacked or in rows), the one that leaves the pieces bigger.
    const [{ lugares, k }] = [vertical, !vertical].map((v) => {
      const lugares = repartir(estan.length || 1, v);
      const mide = (eje) => 2 * Math.max(...lugares.map((l) => Math.abs(l[eje]))) + 1;
      return { lugares, k: Math.min(1, ancho / mide('x'), 1 / mide('y')) };
    }).sort((a, b) => b.k - a.k);
    return Object.fromEntries(estan.map((p, i) => [p.id, { x: lugares[i].x * k, y: lugares[i].y * k, k }]));
  };
  const cambios = [...new Set(piezas.flatMap((p) => [desde(p), p.sale + 0.5]))].filter((c) => c > 0 && c <= t).sort((a, b) => a - b);
  let lugares = reparto(0);
  for (const c of cambios) {
    const nuevos = reparto(c), u = Math.min(1, (t - c) / CAMBIO), m = u * u * (3 - 2 * u);
    for (const [id, l] of Object.entries(nuevos)) {
      const antes = lugares[id];
      if (antes) nuevos[id] = { x: antes.x + (l.x - antes.x) * m, y: antes.y + (l.y - antes.y) * m, k: antes.k + (l.k - antes.k) * m };
    }
    lugares = { ...lugares, ...nuevos };
  }
  return lugares;
}

function revisarTexto(valor, ruta, max, di) {
  if (typeof valor !== 'string' || !valor.trim()) di(`${ruta} debe ser un texto.`);
  else if (valor.length > max) di(`${ruta} es demasiado largo (máximo ${max} caracteres).`);
}

function revisarPartes(partes, ruta, di) {
  if (!Array.isArray(partes) || partes.length < 3 || partes.length > 40) di(`${ruta}.partes necesita entre 3 y 40 formas para que el objeto se reconozca.`);
  for (const [i, p] of (Array.isArray(partes) ? partes : []).entries()) {
    const r = `${ruta}.partes[${i}]`;
    const f = Object.hasOwn(FORMAS, p?.forma) ? FORMAS[p.forma] : null;
    if (!f) { di(`${r}.forma "${p?.forma}" no existe. Usa: ${Object.keys(FORMAS).join(', ')}.`); continue; }
    if (!Array.isArray(p.medidas) || p.medidas.length !== f.n || !p.medidas.every((m) => numero(m) && m > 0 && m <= 20)) di(`${r}.medidas de ${p.forma} son ${f.n} números mayores que 0: ${f.uso}.`);
    for (const k of ['pos', 'rot']) if (p[k] !== undefined && !(Array.isArray(p[k]) && p[k].length === 3 && p[k].every(numero))) di(`${r}.${k} debe ser [x, y, z].`);
    if (p.color !== undefined && !HEX.test(p.color)) di(`${r}.color debe ser #rrggbb.`);
    if (p.material !== undefined && !MATERIALES.includes(p.material)) di(`${r}.material debe ser: ${MATERIALES.join(', ')}.`);
  }
}

function revisarPieza(p, ruta, imagenes, di) {
  if (!Object.hasOwn(PIEZAS, p.tipo)) return di(`${ruta}.tipo "${p.tipo}" no existe. Usa: ${Object.keys(PIEZAS).join(', ')}.`);
  if (p.color !== undefined && !HEX.test(p.color)) di(`${ruta}.color debe ser #rrggbb.`);
  if (p.etiqueta !== undefined) revisarTexto(p.etiqueta, `${ruta}.etiqueta`, 24, di);
  if (p.texto !== undefined) revisarTexto(p.texto, `${ruta}.texto`, p.tipo === 'moneda' ? 3 : 14, di);
  if (p.tipo === 'objeto') revisarPartes(p.partes, ruta, di);
  if (p.tipo === 'pantalla' || p.tipo === 'documento') {
    if (p.imagen !== undefined) {
      if (!imagenes.includes(p.imagen)) di(`${ruta}.imagen "${p.imagen}" no está en el proyecto. Disponibles: ${imagenes.join(', ') || 'ninguna'}.`);
    } else if (!Array.isArray(p.lineas) || !p.lineas.length || p.lineas.length > 4) di(`${ruta} necesita "lineas" (1 a 4) o "imagen".`);
    else p.lineas.forEach((l, i) => revisarTexto(l, `${ruta}.lineas[${i}]`, 28, di));
  }
  if (p.tipo === 'barras') {
    if (!Array.isArray(p.datos) || p.datos.length < 2 || p.datos.length > 6) di(`${ruta}.datos necesita entre 2 y 6 barras.`);
    else p.datos.forEach((d, i) => {
      revisarTexto(d?.nombre, `${ruta}.datos[${i}].nombre`, 12, di);
      if (!numero(d?.valor) || d.valor < 0) di(`${ruta}.datos[${i}].valor debe ser un número de 0 en adelante.`);
    });
  }
  if (p.nodos !== undefined && !(Number.isInteger(p.nodos) && p.nodos >= 5 && p.nodos <= 24)) di(`${ruta}.nodos va de 5 a 24.`);
  if (p.nivel !== undefined && !(numero(p.nivel) && p.nivel >= 0 && p.nivel <= 1)) di(`${ruta}.nivel va de 0 a 1.`);
}

/** Seconds at which something happens in the scene, in order: pieces that enter and actions. */
export function golpesDe(plan, escena) {
  return [
    ...(plan.piezas || []).filter((p) => p?.en !== undefined).map((p) => ({ t: cuando(escena.palabras, p.en), pieza: p.id })),
    ...(plan.acciones || []).map((a) => ({ t: cuando(escena.palabras, a?.en), pieza: a?.pieza, hace: a?.hace }))
  ].filter((g) => g.t !== null).sort((a, b) => a.t - b.t);
}

/** Backgrounds the engine can draw, as "type/variant". */
export const FONDOS = Object.entries(CATALOGO).flatMap(([tipo, v]) => Object.keys(v).map((variante) => `${tipo}/${variante}`));

function revisarEscena(plan, escena, imagenes, di) {
  if (!FONDOS.includes(plan.fondo)) di(`fondo "${plan.fondo}" no existe. Usa: ${FONDOS.join(', ')}.`);
  const piezas = Array.isArray(plan.piezas) ? plan.piezas.filter(esObjeto) : [];
  const acciones = Array.isArray(plan.acciones) ? plan.acciones.filter(esObjeto) : [];
  if (!piezas.length || piezas.length > MAX_PIEZAS) di(`necesita entre 1 y ${MAX_PIEZAS} piezas.`);
  const entrada = new Map();
  for (const [i, p] of piezas.entries()) {
    const ruta = `piezas[${i}]`;
    if (!ID.test(String(p.id))) di(`${ruta}.id debe empezar por letra y llevar solo letras sin acento, números y guiones.`);
    else if (entrada.has(p.id)) di(`la pieza "${p.id}" está repetida.`);
    const t = p.en === undefined ? 0 : cuando(escena.palabras, p.en);
    if (t === null) di(`${ruta}.en "${p.en}" no se dice en esta escena.`);
    entrada.set(p.id, t ?? 0);
    revisarPieza(p, ruta, imagenes, di);
  }
  if (piezas.length && piezas.every((p) => p.en !== undefined)) di('al menos una pieza debe estar desde el inicio (sin "en").');
  for (const [i, a] of acciones.entries()) {
    const ruta = `acciones[${i}]`;
    const t = cuando(escena.palabras, a.en);
    if (t === null) di(`${ruta}.en "${a.en}" no se dice en esta escena.`);
    if (!Object.hasOwn(ACCIONES, a.hace)) di(`${ruta}.hace "${a.hace}" no existe. Usa: ${Object.keys(ACCIONES).join(', ')}.`);
    if (!entrada.has(a.pieza)) di(`${ruta}.pieza "${a.pieza}" no es una pieza de la escena.`);
    else if (t !== null && t < entrada.get(a.pieza)) di(`${ruta}: "${a.pieza}" actúa antes de entrar.`);
    if (a.hace === 'conecta' && (!entrada.has(a.hacia) || a.hacia === a.pieza)) di(`${ruta}.hacia debe ser otra pieza de la escena.`);
  }
  // Without cues there is nothing to sync with; the voice sets how many are possible.
  let antes = 0;
  for (const t of [...golpesDe(plan, escena).map((g) => g.t), Number(escena.duration) || 0]) {
    if (t - antes > MAX_QUIETO) di(`pasan ${(t - antes).toFixed(1)} s sin que pase nada (del ${antes.toFixed(1)} al ${t.toFixed(1)}); añade una acción o una pieza en ese tramo.`);
    antes = Math.max(antes, t);
  }
}

/** Checks the whole plan and returns every problem at once, so one correction is enough. */
export function validarPlan(plan, escenas, { imagenes = [] } = {}) {
  const problemas = [];
  if (!esObjeto(plan) || !Array.isArray(plan.escenas)) return { valido: false, problemas: ['El plan debe ser {"version":1,"escenas":[…]}.'] };
  for (const e of plan.escenas) if (!escenas.some((s) => s.id === e?.id)) problemas.push(`La escena "${e?.id}" no existe en el video.`);
  for (const escena of escenas) {
    const suyas = plan.escenas.filter((e) => e?.id === escena.id);
    if (suyas.length !== 1) problemas.push(suyas.length ? `La escena "${escena.id}" está repetida.` : `Falta la escena "${escena.id}".`);
    else revisarEscena(suyas[0], escena, imagenes, (p) => problemas.push(`${escena.id}: ${p}`));
  }
  return { valido: !problemas.length, problemas };
}

const MOVIMIENTOS = ['truck', 'orbit', 'rise'];
/** Camera moves for a scene, cut on its words. Everything stays in frame: the pieces make room for each other on their own. */
export function camaraDelPlan(plan, escena, indice = 0) {
  const duracion = Number(escena.duration);
  const cortes = [0];
  for (const { t } of golpesDe(plan, escena)) if (t - cortes.at(-1) >= 1.1 && duracion - t >= 0.8) cortes.push(t);
  // Closer than the box allows: the engine backs off until it fits, so the pieces fill the picture.
  const armar = (tipos) => ({ moves: cortes.map((t, i) => ({ type: tipos[(i + indice) % tipos.length], distance: 0.6, duration: (cortes[i + 1] ?? duracion) - t })) });
  const variada = armar(MOVIMIENTOS);
  return auditCameraPlan(createCameraPlan(escena, indice, variada)).passed ? variada : armar(['truck', 'orbit']);
}
