// Geometría de pantalla compartida por el render (world.tsx, index.tsx) y por las comprobaciones en Node.
// Todo en píxeles del formato final y sin dependencias: se copia a <proyecto>/src/encuadre-escena.mjs.
export const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
export const areaRect = r => Math.max(0, r.w) * Math.max(0, r.h);
export const interseccionRect = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const FOV = 40; // grados verticales: el mismo PerspectiveCamera de world.tsx

/** Franja que ocupan los subtítulos palabra a palabra (Captions de index.tsx). */
export function zonaSubtitulos(width, height) {
  const vertical = height > width;
  return vertical ? {x: 40, y: 300, w: width - 80, h: 270} : {x: Math.round((width - 1320) / 2), y: height - 85 - 150, w: 1320, h: 150};
}

/** Semiángulo que limita el encuadre (el menor entre vertical y horizontal) y el semilado en píxeles que le corresponde. */
function lente(width, height, fov = FOV) {
  const v = fov * Math.PI / 360, hx = Math.atan(Math.tan(v) * width / height);
  return v <= hx ? {h: v, semilado: height / 2} : {h: hx, semilado: width / 2};
}

/**
 * Zona aproximada que ocupa en pantalla lo que la cámara está enfocando en ese momento.
 * motion = sampleCamera(plan, t). Sin target, el foco es el objeto completo (radio relativo); con target es una pieza.
 */
export function zonaFoco(motion, width, height, fov = FOV) {
  const {h, semilado} = lente(width, height, fov);
  const d = Math.max(.2, Number(motion?.distance) || 1.1);
  const conPieza = !!(motion?.targetTo || motion?.targetFrom);
  // La esfera envolvente sobrestima el objeto: 0.82 se acerca a la silueta real de una caja.
  const r = semilado * (conPieza ? .5 : clampN(.82 * Math.cos(h) / d, .12, 1.05));
  const desplazamiento = (Number(motion?.targetX) || 0) * Math.cos(h) * semilado / d;
  const cx = width / 2 - desplazamiento, cy = height / 2 + (Number(motion?.targetY) || 0) * Math.cos(h) * semilado / d;
  return {x: cx - r, y: cy - r, w: 2 * r, h: 2 * r};
}

const suave = u => u * u * (3 - 2 * u);
/** Caja del personaje en el segundo t de la escena: se desplaza con una curva suave entre las posiciones planificadas. */
export function posicionPersonaje(plan, t, transicion = .7) {
  // Los planes antiguos (solo position con bottom) no traen recorrido: el presentador usa su colocación de siempre.
  const moves = plan?.moves;
  if (!Array.isArray(moves) || !moves.length) return null;
  let i = 0;
  while (i + 1 < moves.length && moves[i + 1].at <= t) i++;
  const cur = moves[i], prev = moves[i - 1];
  if (!prev) return {x: cur.x, y: cur.y, width: cur.width, height: cur.height};
  const u = suave(clampN((t - cur.at) / transicion, 0, 1));
  const m = (a, b) => a + (b - a) * u;
  return {x: m(prev.x, cur.x), y: m(prev.y, cur.y), width: m(prev.width, cur.width), height: m(prev.height, cur.height)};
}

/**
 * Coloca rótulos sin que se monten: cada etiqueta {id,x,y,w,h} (x,y = centro en píxeles) se queda donde está si cabe;
 * si no, se desplaza al hueco libre más cercano dentro del cuadro, lejos de las zonas `evitar` (personaje, subtítulos).
 * Determinista y sin estado: el mismo cuadro da siempre el mismo resultado. Devuelve [{id, dx, dy, x, y, w, h, solape}].
 */
export function separarEtiquetas(etiquetas, {width, height, margen = 14, hueco = 10, evitar = []} = {}) {
  const colocadas = [];
  const salida = [];
  const pasos = [0, 1, 2, 3, 4, 5, 6, 8];
  const dirs = [[0, -1], [0, 1], [1, 0], [-1, 0], [.75, -.75], [-.75, -.75], [.75, .75], [-.75, .75]];
  for (const e of etiquetas) {
    const w = Math.max(1, e.w), h = Math.max(1, e.h);
    const ux = w * .5 + hueco, uy = h + hueco;
    const candidatos = [];
    for (const k of pasos) for (const [dx, dy] of k ? dirs : [[0, 0]]) {
      // Siempre dentro del cuadro (con margen); si la etiqueta no cabe, se centra.
      const cx = w + 2 * margen > width ? width / 2 : clampN(e.x + dx * k * ux, margen + w / 2, width - margen - w / 2);
      const cy = h + 2 * margen > height ? height / 2 : clampN(e.y + dy * k * uy, margen + h / 2, height - margen - h / 2);
      candidatos.push({cx, cy, coste: Math.hypot(cx - e.x, cy - e.y)});
    }
    candidatos.sort((a, b) => a.coste - b.coste);
    let mejor = null;
    for (const c of candidatos) {
      const r = {x: c.cx - w / 2 - hueco / 2, y: c.cy - h / 2 - hueco / 2, w: w + hueco, h: h + hueco};
      const choque = colocadas.reduce((s, o) => s + interseccionRect(r, o), 0) / areaRect(r);
      const tapa = evitar.reduce((s, z) => s + interseccionRect(r, z), 0) / areaRect(r);
      const puntaje = choque * 1e6 + tapa * 4e3 + c.coste;
      if (!mejor || puntaje < mejor.puntaje) mejor = {...c, r, choque, puntaje};
      if (!choque && !tapa) break; // el más cercano sin conflicto
    }
    colocadas.push(mejor.r);
    salida.push({id: e.id, dx: mejor.cx - e.x, dy: mejor.cy - e.y, x: mejor.cx, y: mejor.cy, w, h, solape: mejor.choque});
  }
  return salida;
}
