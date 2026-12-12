// Audio source of each shot in guiones/guion.md: the technical table's optional «audio» column ('off' | 'escena').
// Pure text functions: setting one shot changes only that cell (or adds the column) and leaves every other byte alone.
import { origenAudio, planosDeGuionTecnico } from './montaje-material/plan.mjs';

const sinAcentos = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const esSeparador = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
const numeroDe = (v) => { const m = /\d+/.exec(String(v ?? '')); return m ? Number(m[0]) : null; };
const VALORES = ['off', 'escena'];

/** Cells of a table line keeping the raw text: { partes, desde } where cell k is partes[desde + k]. */
function trocear(linea) {
  const partes = linea.split('|');
  const desde = linea.trim().startsWith('|') ? 1 : 0;
  let fin = partes.length;
  if (linea.trim().endsWith('|')) fin -= 1;
  return { partes, desde, fin };
}

/** Finds the technical table: header line index, column indexes and the row line indexes. */
function tablaTecnica(lineas) {
  for (let i = 0; i < lineas.length - 1; i++) {
    if (!lineas[i].includes('|') || !esSeparador(lineas[i + 1])) continue;
    const t = trocear(lineas[i]);
    const cols = t.partes.slice(t.desde, t.fin).map(sinAcentos);
    const cNum = cols.findIndex((c) => c === '#' || c === 'plano' || c === 'n');
    const cT = cols.findIndex((c) => /^t\b|^t \(s\)|^inicio/.test(c));
    const cNarr = cols.findIndex((c) => /narracion|que digo/.test(c));
    if (cNum < 0 || cT < 0 || cNarr < 0) continue;
    const cAudio = cols.findIndex((c) => /^(audio|sonido)/.test(c));
    const filas = [];
    for (let j = i + 2; j < lineas.length && lineas[j].includes('|') && lineas[j].trim() !== ''; j++) filas.push(j);
    return { cab: i, cNum, cNarr, cAudio, filas };
  }
  return null;
}

const sustituir = (linea, k, texto) => {
  const t = trocear(linea);
  const idx = t.desde + k;
  while (t.partes.length <= idx) t.partes.splice(Math.max(t.fin, t.partes.length - 0), 0, '');
  const previa = t.partes[idx];
  const izq = /^\s*/.exec(previa)[0] || ' ';
  const der = /\s*$/.exec(previa)[0] || ' ';
  t.partes[idx] = previa.trim() === '' ? ` ${texto} ` : `${izq}${texto}${der}`;
  return t.partes.join('|');
};

const insertar = (linea, k, texto) => {
  const t = trocear(linea);
  const celdas = t.partes.slice(t.desde, t.fin);
  while (celdas.length < k) celdas.push(' ');
  celdas.splice(k, 0, texto);
  const pre = t.desde ? t.partes.slice(0, t.desde) : [];
  const post = t.fin < t.partes.length ? t.partes.slice(t.fin) : [];
  return [...pre, ...celdas, ...post].join('|');
};

/** guion.md with the «audio» cell of shot `numero` set to 'off' | 'escena'; adds the column after «narración» if missing. */
export function fijarAudioPlano(md, numero, valor) {
  if (!VALORES.includes(valor)) throw new Error(`Fuente de audio no válida: «${valor}». Usa «off» (voz en off) o «escena» (sonido de escena).`);
  const texto = String(md ?? '');
  const lineas = texto.split('\n');
  const tabla = tablaTecnica(lineas);
  if (!tabla) throw new Error('El guion no tiene tabla técnica de planos.');
  const objetivo = tabla.filas.find((j) => numeroDe(trocear(lineas[j]).partes[trocear(lineas[j]).desde + tabla.cNum]) === Number(numero));
  if (objetivo === undefined) throw new Error(`El plano ${numero} no existe en el guion.`);
  if (tabla.cAudio >= 0) {
    lineas[objetivo] = sustituir(lineas[objetivo], tabla.cAudio, valor);
    return lineas.join('\n');
  }
  const k = tabla.cNarr + 1;
  lineas[tabla.cab] = insertar(lineas[tabla.cab], k, ' audio ');
  lineas[tabla.cab + 1] = insertar(lineas[tabla.cab + 1], k, '---');
  for (const j of tabla.filas) lineas[j] = insertar(lineas[j], k, ` ${j === objetivo ? valor : 'off'} `);
  return lineas.join('\n');
}

/** { [shot number]: 'off' | 'escena' } for every shot of the technical table. */
export function audioDePlanos(md) {
  const salida = {};
  for (const p of planosDeGuionTecnico(md)) salida[p.numero] = origenAudio(p.audio);
  return salida;
}
