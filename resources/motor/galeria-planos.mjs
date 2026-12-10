// One gallery entry per shot: its reference images (sheet, clean framing, AI illustration, shooting sheet of its take)
// and the real material assigned to it in material/indice.md. Pure reads of the project folder; never throws.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { planosDeGuionTecnico } from './montaje-material/plan.mjs';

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
    const existe = (ruta) => Boolean(ruta) && existsSync(join(proyectoDir, ruta));
    return [...numeros].sort((a, b) => a - b).map((numero) => {
      const p = planosRef.find((x) => x?.numero === numero);
      const toma = tomasRef.find((t) => Array.isArray(t?.planos) && t.planos.includes(numero) && t.lamina);
      const material = filas
        .filter((f) => f.planos.includes(numero) && !/[\\/]/.test(f.archivo) && existe(`material/${f.archivo}`))
        .map((f) => ({ archivo: `material/${f.archivo}`, tipo: tipoDe(f.archivo), id: f.id }));
      const g = delGuion.get(numero);
      const frase = g ? (g.locucion || g.dialogoEscena || '') : '';
      return {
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
