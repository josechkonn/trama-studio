// Dónde guarda TRAMA Studio todo lo que produce (proyectos, videos, imágenes, audio, modelos 3D…).
// La carpeta elegida en Opciones se guarda en un archivo de preferencias del disco interno, de modo que la app
// sepa adónde ir aunque esa carpeta esté en un disco externo que todavía no se ha conectado.
import fs from 'node:fs/promises';
import { existsSync, readFileSync, writeFileSync, mkdirSync, statfsSync } from 'node:fs';
import os from 'node:os';
import path, { join, dirname, resolve, relative, extname, isAbsolute, sep } from 'node:path';
import { archivoPreferenciasAlmacenamiento } from './plataforma.mjs';

export const ARCHIVO_PREFERENCIAS = archivoPreferenciasAlmacenamiento();
export const ARCHIVO_PROYECTOS = 'trama-proyectos.json';

export function leerPreferencias() {
  try { return JSON.parse(readFileSync(ARCHIVO_PREFERENCIAS, 'utf8')) || {}; } catch { return {}; }
}

export function guardarPreferencias(prefs) {
  mkdirSync(dirname(ARCHIVO_PREFERENCIAS), { recursive: true });
  const tmp = `${ARCHIVO_PREFERENCIAS}.tmp`;
  writeFileSync(tmp, JSON.stringify(prefs, null, 2));
  return fs.rename(tmp, ARCHIVO_PREFERENCIAS);
}

/** Un disco externo desconectado deja /Volumes/<nombre> sin montar: no se crea nada ahí. */
export function volumenDe(ruta) {
  const m = /^\/Volumes\/([^/]+)/.exec(ruta || '');
  return m ? { nombre: m[1], montado: existsSync(`/Volumes/${m[1]}`) } : { nombre: 'Disco interno', montado: true };
}

export function espacio(ruta) {
  try {
    let p = ruta;
    while (p && !existsSync(p)) p = dirname(p);
    const s = statfsSync(p);
    return { libre: s.bavail * s.bsize, total: s.blocks * s.bsize };
  } catch { return null; }
}

const dentroDe = (hijo, padre) => { const r = relative(padre, hijo); return r === '' || (!r.startsWith('..') && !isAbsolute(r)); };

export function validarDestino(origen, destino) {
  if (!destino || !isAbsolute(destino)) return 'Elige una carpeta con ruta completa.';
  const vol = volumenDe(destino);
  if (!vol.montado) return `El disco «${vol.nombre}» no está conectado.`;
  if (origen && resolve(origen) !== resolve(destino)) {
    if (dentroDe(destino, origen)) return 'La carpeta nueva no puede estar dentro de la actual.';
    if (dentroDe(origen, destino)) return 'La carpeta actual no puede estar dentro de la nueva.';
  }
  return null;
}

const escapar = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Cambia la raíz `viejo` por `nuevo` solo cuando es la carpeta completa (no «TRAMA Studio Old»). */
export function cambiarRaiz(texto, viejo, nuevo) {
  if (!viejo || viejo === nuevo) return texto;
  // Windows paths appear as typed (C:\a) and JSON-escaped (C:\\a) in manifests: rewrite both forms.
  const pares = [[viejo, nuevo]];
  if (viejo.includes('\\')) pares.push([viejo.replace(/\\/g, '\\\\'), nuevo.replace(/\\/g, '\\\\')]);
  let resultado = texto;
  for (const [v, n] of pares) {
    if (resultado.includes(v)) resultado = resultado.replace(new RegExp(escapar(v) + '(?=[/"\'\\\\]|$)', 'gm'), () => n);
  }
  return resultado;
}

const TEXTO = new Set(['.json', '.md', '.txt', '.html', '.js', '.mjs', '.ts', '.tsx', '.css', '.srt', '.vtt', '.yaml', '.yml']);

/** Cambia la ruta antigua por la nueva dentro de los archivos de texto (manifiestos, guiones, bundles…). */
export async function reescribirRutas(dir, viejo, nuevo) {
  let cambiados = 0;
  async function recorrer(d) {
    let entradas = [];
    try { entradas = await fs.readdir(d, { withFileTypes: true }); } catch { return; }
    for (const e of entradas) {
      const ruta = join(d, e.name);
      if (e.isSymbolicLink() || e.name === 'node_modules') continue;
      if (e.isDirectory()) { await recorrer(ruta); continue; }
      if (!e.isFile() || !TEXTO.has(extname(e.name).toLowerCase())) continue;
      const st = await fs.stat(ruta);
      if (st.size > 64 * 1024 * 1024) continue;
      const texto = await fs.readFile(ruta, 'utf8');
      const cambiado = cambiarRaiz(texto, viejo, nuevo);
      if (cambiado === texto) continue;
      await fs.writeFile(ruta, cambiado);
      await fs.utimes(ruta, st.atime, st.mtime);
      cambiados++;
    }
  }
  await recorrer(dir);
  return cambiados;
}

const nombreLibre = (ruta) => {
  const ext = extname(ruta), base = ruta.slice(0, ruta.length - ext.length);
  for (let i = 2; ; i++) { const c = `${base} (${i})${ext}`; if (!existsSync(c)) return c; }
};

/**
 * Mueve el contenido de `origen` a `destino` sin sobrescribir nada: si un archivo ya existe con otro
 * contenido, el que llega se guarda como «nombre (2).ext». Solo borra el origen cuando todo se copió.
 */
export async function moverContenido(origen, destino, avisar = () => {}) {
  const resumen = { archivos: 0, bytes: 0, duplicados: [], renombrados: [], errores: [] };
  await fs.mkdir(destino, { recursive: true });
  const mismoDisco = (await fs.stat(origen)).dev === (await fs.stat(destino)).dev;

  async function mover(o, d) {
    const st = await fs.lstat(o);
    if (st.isSymbolicLink()) {
      if (!existsSync(d)) await fs.symlink(await fs.readlink(o), d);
      await fs.unlink(o);
      return;
    }
    if (st.isDirectory()) {
      if (!existsSync(d) && mismoDisco) { await fs.rename(o, d); resumen.archivos++; return; }
      await fs.mkdir(d, { recursive: true });
      for (const nombre of await fs.readdir(o)) {
        try { await mover(join(o, nombre), join(d, nombre)); }
        catch (error) { resumen.errores.push(`${join(o, nombre)}: ${error.message}`); }
      }
      await fs.rmdir(o).catch(() => {});
      return;
    }
    let final = d;
    if (existsSync(d)) {
      const sd = await fs.stat(d);
      if (sd.size === st.size) { resumen.duplicados.push(d); await fs.unlink(o); return; }
      final = nombreLibre(d);
      resumen.renombrados.push(final);
    }
    if (mismoDisco) await fs.rename(o, final);
    else {
      await fs.copyFile(o, final);
      await fs.utimes(final, st.atime, st.mtime);
      if ((await fs.stat(final)).size !== st.size) throw new Error('la copia quedó incompleta');
      await fs.unlink(o);
    }
    resumen.archivos++;
    resumen.bytes += st.size;
    if (resumen.archivos % 200 === 0) avisar(resumen);
  }

  for (const nombre of await fs.readdir(origen)) {
    try { await mover(join(origen, nombre), join(destino, nombre)); }
    catch (error) { resumen.errores.push(`${join(origen, nombre)}: ${error.message}`); }
  }
  if (!resumen.errores.length) await fs.rmdir(origen).catch(() => {});
  return resumen;
}

/** Si una ruta guardada apuntaba a una carpeta anterior y ya no existe, la busca en la actual. */
/** A file the UI asks for: absolute paths stay as they are (C:\… on Windows too), relative ones hang from the workspace. */
export function rutaEnTrabajo(ruta, raiz, platform = process.platform) {
  const p = platform === 'win32' ? path.win32 : path.posix;
  return p.isAbsolute(ruta) ? p.resolve(ruta) : p.resolve(raiz, ruta);
}

/** Is `ruta` the folder `raiz` or inside it? On Windows paths are case-insensitive and use either slash. */
export function estaDentroDe(raiz, ruta, platform = process.platform) {
  const p = platform === 'win32' ? path.win32 : path.posix;
  const norm = (x) => (platform === 'win32' ? p.resolve(x).toLowerCase() : p.resolve(x));
  const r = norm(raiz);
  const t = norm(ruta);
  return t === r || t.startsWith(r.endsWith(p.sep) ? r : r + p.sep);
}

export function rutaVigente(ruta, actual, anteriores = []) {
  if (!ruta || existsSync(ruta)) return ruta;
  for (const viejo of anteriores) {
    if (viejo && (ruta === viejo || ruta.startsWith(viejo + sep))) {
      const candidata = join(actual, ruta.slice(viejo.length));
      if (existsSync(candidata)) return candidata;
    }
  }
  return ruta;
}
