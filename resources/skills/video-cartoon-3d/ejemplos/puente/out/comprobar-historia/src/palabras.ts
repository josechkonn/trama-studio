// TRAMA: la voz del video, palabra por palabra (datos/palabras.json, que escribe el montaje con la voz real; antes de
// la voz, una voz estimada). Todo se cronometra a las palabras (SKILL, paso 3): en story.ts los cuadros salen de aquí
// con pal("palabra"), nunca a mano, para que al cambiar la voz el corto se vuelva a cuadrar solo.
import datos from "./datos/palabras.json";
import formato from "./datos/formato.json";

export const FPS = 30;
export type Palabra = { w: string; s: number; e: number };
export const PALABRAS: Palabra[] = (datos as { words: Palabra[] }).words;
/** duración de la voz en segundos (el corto dura esto más la cola del final) */
export const DURACION_VOZ: number = (datos as { total: number }).total;
export const HORIZONTAL = (formato as { formato: string }).formato === "horizontal";

const limpia = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ ]/g, " ").replace(/\s+/g, " ").trim();
const W = PALABRAS.map((p) => limpia(p.w));
/** palabras que story.ts pidió y la voz no dice (comprobar-historia.mjs las marca como ✘) */
export const FALTAN: string[] = [];
/** palabras pedidas sin número que la voz dice más de una vez (pal("cuando") cae en la primera: ¿era esa?) */
export const AMBIGUAS: string[] = [];

/** índice de la k-ésima vez (1, 2, …) que la voz dice `texto` (una o varias palabras seguidas), o -1 */
export const indice = (texto: string, k = 1) => {
  const q = limpia(texto).split(" ").filter(Boolean);
  let n = 0;
  for (let i = 0; i + q.length <= W.length; i++) {
    if (q.every((x, j) => W[i + j] === x || (x.length > 3 && W[i + j].startsWith(x)))) { n++; if (n === k) return i; }
  }
  return -1;
};
const busca = (texto: string, k: number, unica = false) => {
  const i = indice(texto, k);
  if (i < 0) { FALTAN.push(k > 1 ? `${texto} (#${k})` : texto); return null; }
  if (!unica && indice(texto, 2) >= 0) AMBIGUAS.push(texto);
  return i;
};
/** cuadro donde EMPIEZA `texto`, adelantado `antes` cuadros: cada reacción cae 0–3 cuadros antes de su palabra */
export const pal = (texto: string, k?: number, antes = 2) => {
  const i = busca(texto, k ?? 1, k !== undefined);
  return i === null ? 0 : Math.max(0, Math.round(PALABRAS[i].s * FPS) - antes);
};
/** cuadro donde TERMINA `texto` (la última de sus palabras) */
export const palFin = (texto: string, k?: number) => {
  const i = busca(texto, k ?? 1, k !== undefined);
  if (i === null) return 0;
  const n = limpia(texto).split(" ").filter(Boolean).length;
  return Math.round(PALABRAS[Math.min(PALABRAS.length - 1, i + n - 1)].e * FPS);
};
/** segundo (no cuadro) donde empieza `texto`: para los tiempos de historia (tau) y los KICKS */
export const seg = (texto: string, k?: number) => { const i = busca(texto, k ?? 1, k !== undefined); return i === null ? 0 : PALABRAS[i].s; };
/** total de cuadros del corto: la voz y `cola` segundos de música al final */
export const totalCon = (cola = 0.8) => Math.ceil((DURACION_VOZ + cola) * FPS);
