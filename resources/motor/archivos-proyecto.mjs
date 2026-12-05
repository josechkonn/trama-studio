// Every file the director creates in a project folder, classified for the studio's Material view.
// Nothing here is style-specific: the studio shows what exists on disk, so nothing the AI makes stays invisible.
import { existsSync, readdirSync, statSync, realpathSync } from 'node:fs';
import { join, extname, resolve, sep } from 'node:path';

const TIPOS = {
  imagen: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'avif'],
  video: ['mp4', 'mov', 'webm', 'm4v', 'mkv'],
  audio: ['wav', 'mp3', 'm4a', 'aac', 'ogg', 'flac'],
  documento: ['md', 'txt', 'pdf'],
  datos: ['json', 'csv']
};
const TIPO_POR_EXT = new Map(Object.entries(TIPOS).flatMap(([tipo, exts]) => exts.map((e) => [e, tipo])));

// Names of well-known file prefixes (F01.png → Fondos). Unknown prefixes fall back to the folder.
const PREFIJOS = { F: 'Fondos', T: 'Tomas grabadas', RC: 'Pruebas de recorte', P: 'Planos', V: 'Videos' };

const OMITIR_CARPETAS = new Set(['node_modules', '.git']);
const MAX_PROFUNDIDAD = 5;

function grupoDe(ruta, nombre) {
  const carpeta = ruta.includes('/') ? ruta.slice(0, ruta.lastIndexOf('/')) : '';
  const prefijo = /^([A-Za-z]{1,3})\d+/.exec(nombre)?.[1]?.toUpperCase();
  if (prefijo && PREFIJOS[prefijo] && carpeta === 'material') return PREFIJOS[prefijo];
  return carpeta ? carpeta.split('/')[0] : 'Raíz del proyecto';
}

function recorrer(base, rel, prof, salida) {
  if (prof > MAX_PROFUNDIDAD) return;
  let entradas;
  try { entradas = readdirSync(join(base, rel), { withFileTypes: true }); } catch { return; }
  for (const e of entradas) {
    if (e.name.startsWith('.')) continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) { if (!OMITIR_CARPETAS.has(e.name)) recorrer(base, r, prof + 1, salida); continue; }
    if (!e.isFile() || /\.thumb\.jpe?g$/i.test(e.name)) continue;
    let st;
    try { st = statSync(join(base, r)); } catch { continue; }
    const ext = extname(e.name).slice(1).toLowerCase();
    salida.push({ ruta: r, nombre: e.name, ext, tipo: TIPO_POR_EXT.get(ext) || 'otro', tam: st.size, actualizado: st.mtimeMs, grupo: grupoDe(r, e.name) });
  }
}

/** Files of a project folder, newest first. */
export function listarArchivosProyecto(dir, { max = 400, tipos = null } = {}) {
  if (!dir || !existsSync(dir)) return [];
  const salida = [];
  recorrer(dir, '', 0, salida);
  return salida.filter((a) => !tipos || tipos.includes(a.tipo)).sort((a, b) => b.actualizado - a.actualizado).slice(0, max);
}

/** Absolute path of a file inside the project, or null when it escapes (.., absolute path, symlink) or does not exist. */
export function rutaSegura(dir, ruta) {
  const rel = String(ruta || '');
  if (!rel || rel.startsWith('/') || rel.startsWith('\\') || /(^|[\\/])\.\.([\\/]|$)/.test(rel)) return null;
  try {
    const base = realpathSync(resolve(dir));
    const real = realpathSync(resolve(base, rel));
    return real === base || real.startsWith(base + sep) ? real : null;
  } catch { return null; }
}
