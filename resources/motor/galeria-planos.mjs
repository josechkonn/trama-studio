// One gallery entry per shot: its reference images (sheet, clean framing, AI illustration, shooting sheet of its take)
// and the real material assigned to it in material/indice.md. Pure reads of the project folder; never throws.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { planosDeGuionTecnico } from './montaje-material/plan.mjs';
import { parsearTablasMarkdown } from './proceso-estilo.mjs';

const EXTENSIONES = {
  video: ['mp4', 'mov', 'webm', 'm4v', 'mkv'],
  imagen: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'],
  audio: ['wav', 'mp3', 'm4a', 'aac', 'ogg']
};
const TIPO_POR_EXT = new Map(Object.entries(EXTENSIONES).flatMap(([tipo, exts]) => exts.map((e) => [e, tipo])));

const dos = (n) => String(n).padStart(2, '0');
const leerTexto = (ruta) => { try { return readFileSync(ruta, 'utf8'); } catch { return ''; } };
const leerJson = (ruta) => { try { return JSON.parse(readFileSync(ruta, 'utf8')); } catch { return null; } };
const tipoDe = (archivo) => TIPO_POR_EXT.get(String(archivo).split('.').pop().toLowerCase()) || 'otro';
const celdas = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const esSeparador = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);

/** Rows of material/indice.md: { archivo, id, planos } for the table that has «archivo» and «planos» columns. */
function filasDeIndice(md) {
  const lineas = String(md || '').split('\n');
  for (let i = 0; i < lineas.length - 1; i++) {
    if (!lineas[i].includes('|') || !esSeparador(lineas[i + 1])) continue;
    const cols = celdas(lineas[i]).map((c) => c.toLowerCase());
    const cArchivo = cols.indexOf('archivo');
    const cPlanos = cols.findIndex((c) => /^planos?$/.test(c));
    if (cArchivo < 0 || cPlanos < 0) continue;
    const cId = cols.findIndex((c) => /toma|fondo/.test(c));
    const filas = [];
    for (let j = i + 2; j < lineas.length && lineas[j].includes('|') && lineas[j].trim(); j++) {
      const c = celdas(lineas[j]);
      const archivo = String(c[cArchivo] || '').replace(/`/g, '').trim();
      const planos = (String(c[cPlanos] || '').match(/\d+/g) || []).map(Number);
      if (archivo && planos.length) filas.push({ archivo, id: cId >= 0 ? String(c[cId] || '').trim().toUpperCase() : '', planos });
    }
    return filas;
  }
  return [];
}

const sinAcentos = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const vacio = (v) => { const t = String(v ?? '').trim(); return !t || /^[—–-]+$/.test(t); };
const limpio = (v) => (vacio(v) ? '' : String(v).trim());

/** Direction fields of one shot row of the technical script (root guion.md): only the columns that exist and have text. */
const COLUMNAS_GUION = [
  ['escena', (c) => c === 'escena'], ['t', (c) => /^t\b|^inicio/.test(c)], ['dur', (c) => /^dur/.test(c)], ['fuente', (c) => c === 'fuente'],
  ['escala', (c) => c === 'escala'], ['angulo', (c) => c === 'angulo'], ['movimiento', (c) => /^movimiento/.test(c)],
  ['lente', (c) => /^lente/.test(c)], ['luz', (c) => c === 'luz'], ['accion', (c) => /^accion/.test(c)],
  ['narracion', (c) => /^(narracion|que digo)/.test(c)], ['texto', (c) => /^texto/.test(c)]
];
function direccionesDelGuion(md) {
  const porPlano = new Map();
  for (const tabla of parsearTablasMarkdown(md)) {
    const cNum = tabla.columnas.find((c) => ['#', 'plano', 'n'].includes(sinAcentos(c)));
    if (!cNum) continue;
    const cols = COLUMNAS_GUION.map(([campo, prueba]) => [campo, tabla.columnas.find((c) => prueba(sinAcentos(c)))]).filter(([, c]) => c);
    if (!cols.length) continue;
    for (const fila of tabla.filas) {
      const n = Number(String(fila[cNum]).replace(/\D/g, ''));
      if (!Number.isInteger(n) || !String(fila[cNum]).trim()) continue;
      const campos = {};
      for (const [campo, col] of cols) { const v = limpio(fila[col]); if (v) campos[campo] = v; }
      porPlano.set(n, campos);
    }
    if (porPlano.size) break;
  }
  return porPlano;
}

/** Shot numbers of a «planos» cell: «8», «3, 4», «5–7». */
function numerosDeCelda(texto) {
  const out = [];
  for (const m of String(texto || '').matchAll(/(\d+)\s*(?:[-–—]|a)\s*(\d+)|(\d+)/g)) {
    if (m[3]) out.push(Number(m[3]));
    else for (let n = Number(m[1]); n <= Number(m[2]) && n - Number(m[1]) < 200; n++) out.push(n);
  }
  return out;
}

/** Takes of tomas.md (shooting list) with the fields that tell the creator what to do; one entry per take. */
function tomasDeLista(md) {
  const campos = [
    ['locacion', (c) => /^locacion/.test(c)], ['posicion', (c) => /^posicion/.test(c)], ['encuadreAltura', (c) => /^encuadre/.test(c)],
    ['queHago', (c) => /^que hago/.test(c)], ['queDigo', (c) => /^que digo/.test(c)], ['grabarS', (c) => /^grabar/.test(c)]
  ];
  const tomas = [];
  for (const tabla of parsearTablasMarkdown(md)) {
    const cToma = tabla.columnas.find((c) => sinAcentos(c) === 'toma');
    const cPlanos = tabla.columnas.find((c) => /^planos?$/.test(sinAcentos(c)));
    if (!cToma || !cPlanos) continue;
    const cols = campos.map(([campo, prueba]) => [campo, tabla.columnas.find((c) => prueba(sinAcentos(c)))]).filter(([, c]) => c);
    for (const fila of tabla.filas) {
      const id = limpio(fila[cToma]).toUpperCase();
      if (!id) continue;
      const datos = { toma: id };
      for (const [campo, col] of cols) { const v = limpio(fila[col]); if (v) datos[campo] = v; }
      tomas.push({ planos: numerosDeCelda(fila[cPlanos]), datos });
    }
    if (tomas.length) break;
  }
  return tomas;
}

/**
 * Gallery of the project's shots ordered by number. `referencias` / `indiceMaterial` may be passed when already read.
 * Material counts only when the file exists in material/; a row whose file is missing keeps its shot as «sin-material».
 */
export function galeriaDePlanos(proyectoDir, { referencias, indiceMaterial } = {}) {
  try {
    const refs = referencias ?? leerJson(join(proyectoDir, 'referencias', 'indice.json')) ?? {};
    const planosRef = Array.isArray(refs.planos) ? refs.planos : [];
    const tomasRef = Array.isArray(refs.tomas) ? refs.tomas : [];
    const filas = filasDeIndice(indiceMaterial ?? leerTexto(join(proyectoDir, 'material', 'indice.md')));
    const numeros = new Set();
    for (const p of planosRef) if (Number.isInteger(p?.numero)) numeros.add(p.numero);
    for (const f of filas) f.planos.forEach((n) => numeros.add(n));
    // Shots of the technical script (guion.md, the one the montage reads) enter the gallery even without references or material; they carry audio source and phrase.
    const delGuion = new Map();
    for (const g of planosDeGuionTecnico(leerTexto(rutaGuionTecnico(proyectoDir)))) {
      if (Number.isInteger(g.numero)) { delGuion.set(g.numero, g); numeros.add(g.numero); }
    }
    const direcciones = direccionesDelGuion(leerTexto(rutaGuionTecnico(proyectoDir)));
    const tomasLista = tomasDeLista(leerTexto(join(proyectoDir, 'tomas.md')));
    for (const n of direcciones.keys()) numeros.add(n);
    const existe = (ruta) => Boolean(ruta) && existsSync(join(proyectoDir, ruta));
    return [...numeros].sort((a, b) => a - b).map((numero) => {
      const p = planosRef.find((x) => x?.numero === numero);
      const toma = tomasRef.find((t) => Array.isArray(t?.planos) && t.planos.includes(numero) && t.lamina);
      const material = filas
        .filter((f) => f.planos.includes(numero) && !/[\\/]/.test(f.archivo) && existe(`material/${f.archivo}`))
        .map((f) => ({ archivo: `material/${f.archivo}`, tipo: tipoDe(f.archivo), id: f.id }));
      const g = delGuion.get(numero);
      const frase = g ? (g.locucion || g.dialogoEscena || '') : '';
      const dirigido = tomasLista.find((t) => t.planos.includes(numero))?.datos;
      return {
        ...(direcciones.get(numero) || {}),
        ...(dirigido || {}),
        ...(g ? { audio: g.audio === 'escena' ? 'escena' : 'off' } : {}),
        ...(frase ? { frase } : {}),
        plano: `P${dos(numero)}`,
        numero,
        referencias: { ficha: p?.lamina || null, encuadre: p?.encuadre || null, ia: p?.ilustracion || null, toma: toma?.lamina || null },
        material,
        estado: material.length ? 'con-material' : 'sin-material'
      };
    });
  } catch { return []; }
}

/** The technical script the montage reads (project root guion.md); guiones/guion.md only as a fallback. */
export function rutaGuionTecnico(proyectoDir) {
  const raiz = join(proyectoDir, 'guion.md');
  return existsSync(raiz) ? raiz : join(proyectoDir, 'guiones', 'guion.md');
}
