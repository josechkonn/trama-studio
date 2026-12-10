// Shared helpers for the Cine de Director checks.
// Every check is run as: node checks/<name>.mjs <project-folder>   (defaults to cwd)
// Exit code 0 = pass, 1 = rule failures, 2 = missing input / cannot run.
import fs from 'node:fs';
import {join, resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
export const PAQUETE = resolve(AQUI, '..', '..');

export function proyecto() {
  const arg = process.argv.slice(2).find(a => !a.startsWith('--'));
  return resolve(arg || process.cwd());
}

export function leer(dir, rel, {obligatorio = true} = {}) {
  const ruta = join(dir, rel);
  if (!fs.existsSync(ruta)) {
    if (obligatorio) salir(2, [`Falta ${rel} en el proyecto (${dir}).`]);
    return null;
  }
  return fs.readFileSync(ruta, 'utf8');
}

export function recurso(rel) {
  return JSON.parse(fs.readFileSync(join(PAQUETE, 'recursos', rel), 'utf8'));
}

// Lowercase, strip accents and punctuation so "Qué debe sentir" == "que debe sentir".
export function norm(s) {
  return String(s ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
}

export function num(s) {
  const m = String(s ?? '').replace(',', '.').match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : NaN;
}

// Parses every Markdown table in a document. Returns [{headers, rows:[{col:value}], titulo}]
export function tablas(md) {
  const lineas = md.split(/\r?\n/);
  const out = [];
  let titulo = '';
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    if (/^#{1,6}\s/.test(l)) titulo = norm(l.replace(/^#+\s*/, ''));
    if (!/^\s*\|/.test(l) || !/^\s*\|?\s*:?-{2,}/.test(lineas[i + 1] || '')) continue;
    const celdas = x => x.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
    const headers = celdas(l).map(norm);
    const rows = [];
    i += 2;
    while (i < lineas.length && /^\s*\|/.test(lineas[i])) {
      const c = celdas(lineas[i]);
      const fila = {};
      headers.forEach((h, k) => { fila[h] = c[k] ?? ''; });
      fila.__linea = i + 1;
      rows.push(fila);
      i++;
    }
    i--;
    out.push({headers, rows, titulo});
  }
  return out;
}

// First table whose headers include every key fragment.
export function tablaCon(md, claves) {
  return tablas(md).find(t => claves.every(k => t.headers.some(h => h.startsWith(norm(k))))) || null;
}

// Value of the first column whose normalized header starts with key.
export function col(fila, clave) {
  const k = Object.keys(fila).find(h => h.startsWith(norm(clave)));
  return k ? fila[k] : '';
}

export function modoDe(dir) {
  const t = leer(dir, 'tratamiento.md');
  const m = norm(t).match(/modo:?\s*(pulso|tension|contemplativo)/);
  if (!m) salir(1, ['tratamiento.md no declara «**Modo:** Pulso | Tensión | Contemplativo».']);
  return m[1];
}

export function salir(codigo, errores = [], avisos = [], resumen = '') {
  const nombre = process.argv[1]?.split(/[\\/]/).pop();
  if (resumen) console.log(`[${nombre}] ${resumen}`);
  for (const a of avisos) console.log(`  aviso: ${a}`);
  for (const e of errores) console.error(`  FALLA: ${e}`);
  if (codigo === 0) console.log(`[${nombre}] OK`);
  else console.error(`[${nombre}] ${errores.length} problema(s). Corrige y vuelve a ejecutar.`);
  process.exit(codigo);
}
