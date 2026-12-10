// Process of a Laboratorio style, read from the files its director writes in the project folder.
// The studio shows these documents inside the stage they belong to; nothing here depends on the AI engine.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';
import { galeriaDePlanos } from './galeria-planos.mjs';

const MAX_TEXTO = 60000;
const MARCADOR_RE = /pendiente de redacci[oó]n/i;

const capitalizar = (t) => t.charAt(0).toUpperCase() + t.slice(1);

function nombreDeArchivo(ruta) {
  const base = basename(ruta).replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
  return capitalizar(base);
}

/** Documents of a style: every «plantilla» section is one document of its stage, in manifest order. */
export function documentosDelManifest(manifest) {
  const docs = [];
  const vistos = new Set();
  for (const etapa of manifest?.etapas || []) {
    for (const sec of etapa.secciones || []) {
      if (sec?.tipo !== 'plantilla' || !sec.archivo) continue;
      const archivo = String(sec.listo || basename(sec.archivo)).trim();
      if (!archivo || vistos.has(archivo)) continue;
      vistos.add(archivo);
      const generico = !sec.nombre || /^plantilla$/i.test(sec.nombre);
      docs.push({ fase: etapa.fase, etapa: etapa.nombre, nombre: generico ? nombreDeArchivo(archivo) : sec.nombre, archivo, orden: docs.length });
    }
  }
  return docs;
}

const celdas = (linea) => linea.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const esSeparador = (linea) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(linea);

/** Every markdown table of a text, with the heading above it and one object per row keyed by column. */
export function parsearTablasMarkdown(texto) {
  const lineas = String(texto || '').split('\n');
  const tablas = [];
  let titulo = '';
  for (let i = 0; i < lineas.length; i++) {
    const h = /^#{1,6}\s+(.*)$/.exec(lineas[i]);
    if (h) { titulo = h[1].trim(); continue; }
    if (!lineas[i].includes('|') || !lineas[i + 1] || !esSeparador(lineas[i + 1])) continue;
    const columnas = celdas(lineas[i]);
    const filas = [];
    let j = i + 2;
    for (; j < lineas.length && lineas[j].includes('|') && lineas[j].trim() !== ''; j++) {
      const c = celdas(lineas[j]);
      filas.push(Object.fromEntries(columnas.map((col, k) => [col, c[k] ?? ''])));
    }
    tablas.push({ titulo, columnas, filas });
    i = j - 1;
  }
  return tablas;
}

const sinAcentos = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const valorDe = (fila, ...claves) => {
  for (const k of Object.keys(fila || {})) if (claves.some((c) => sinAcentos(k).includes(c))) return String(fila[k] || '');
  return '';
};

/** Framing, camera height, light and lens of a take, read from its table row; unknown parts stay null. */
export function encuadreDeToma(fila) {
  const enc = sinAcentos(`${valorDe(fila, 'encuadre', 'escala')} ${valorDe(fila, 'angulo')}`);
  const luzTxt = sinAcentos(valorDe(fila, 'luz'));
  const lente = valorDe(fila, 'lente').trim() || null;
  const mov = sinAcentos(valorDe(fila, 'movimiento'));
  let escala = null;
  if (/detalle|primerisimo/.test(enc)) escala = 'detalle';
  else if (/primer plano|close/.test(enc)) escala = 'primer';
  else if (/plano medio|medio/.test(enc)) escala = 'medio';
  else if (/plano general|general|cuerpo entero|abierto|conjunto/.test(enc)) escala = 'general';
  let altura = null;
  if (/altura de (los )?ojos|a los ojos/.test(enc)) altura = 'ojos';
  else if (/altura del pecho|pecho/.test(enc)) altura = 'pecho';
  else if (/contrapicado|desde abajo|suelo|cadera|baja/.test(enc)) altura = 'baja';
  else if (/picado|desde arriba|cenital|alta/.test(enc)) altura = 'alta';
  let lado = null;
  if (/contraluz/.test(luzTxt)) lado = 'contraluz';
  else if (/izquierda/.test(luzTxt)) lado = 'izquierda';
  else if (/derecha/.test(luzTxt)) lado = 'derecha';
  else if (/frontal/.test(luzTxt)) lado = 'frontal';
  else if (/cenital|superior|arriba/.test(luzTxt)) lado = 'arriba';
  const dureza = /suave|difusa|nublad/.test(luzTxt) ? 'suave' : /dura|directa/.test(luzTxt) ? 'dura' : null;
  const k = /(\d{4})\s*k\b/i.exec(luzTxt);
  let movimiento = null;
  if (mov) movimiento = /fijo|quiet/.test(mov) ? 'fijo' : mov.trim().slice(0, 30);
  else if (/\bfijo\b|tripode|quiet/.test(enc)) movimiento = 'fijo';
  return { escala, altura, luz: { lado, dureza, kelvin: k ? Number(k[1]) : null }, lente, movimiento };
}

const aRegex = (patron) => new RegExp(`^${patron.split('/').map((p) => (p === '**' ? '.*' : p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*'))).join('/')}$`);

function archivosDe(dir, prefijo = '', prof = 0, salida = []) {
  if (prof > 4 || !existsSync(dir)) return salida;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    if (e.isDirectory()) archivosDe(join(dir, e.name), `${prefijo}${e.name}/`, prof + 1, salida);
    else salida.push(`${prefijo}${e.name}`);
  }
  return salida;
}

function existeListo(dir, patron) {
  if (!patron) return false;
  if (!/[*]/.test(patron)) return existsSync(join(dir, patron));
  const re = aRegex(patron);
  return archivosDe(dir).some((f) => re.test(f));
}

function leerTexto(ruta) {
  try { return readFileSync(ruta, 'utf8'); } catch { return null; }
}

function materialGrabado(dir) {
  const carpeta = join(dir, 'material');
  if (!existsSync(carpeta)) return [];
  return readdirSync(carpeta)
    .map((f) => { const m = /^(T\d+)_([a-z0-9]+)\.[a-z0-9]+$/i.exec(f); return m ? { toma: m[1].toUpperCase(), variante: m[2].toLowerCase(), archivo: `material/${f}` } : null; })
    .filter(Boolean)
    .sort((a, b) => a.toma.localeCompare(b.toma) || a.variante.localeCompare(b.variante));
}

// Tables that describe the camera (framing, scale, lens, light) get one parsed framing per row, for the studio's sketches.
// Words to say: what sits between «» in the narration / "qué digo" column of each row (the whole cell when there are no quotes).
function dichosDe(tabla) {
  const columna = tabla.columnas.find((c) => /narracion|que digo/.test(sinAcentos(c)));
  if (!columna) return {};
  const esNarracion = /narracion/.test(sinAcentos(columna));
  const dichos = tabla.filas.map((fila) => {
    const celda = String(fila[columna] || '').trim();
    const citas = [...celda.matchAll(/«([^»]+)»/g)].map((m) => m[1].trim());
    if (citas.length) return citas;
    // Without quotes only a narration cell counts as words; a "qué digo o dónde miro" cell is usually where to look.
    return esNarracion && celda && !/^[—–-]+$/.test(celda) ? [celda] : [];
  });
  return { dichos };
}

// A row that says "mismo encuadre/altura de T01" inherits what it leaves unsaid from the previous row.
function conEncuadres(tabla) {
  if (!tabla.columnas.some((c) => /encuadre|escala|lente/.test(sinAcentos(c)))) return tabla;
  const encuadres = [];
  tabla.filas.forEach((fila, i) => {
    const e = encuadreDeToma(fila);
    const prev = encuadres[i - 1];
    if (prev && /\bmismo\b.*\b(encuadre|plano|altura)\b/.test(sinAcentos(Object.values(fila).join(' ')))) {
      e.escala = e.escala ?? prev.escala;
      e.altura = e.altura ?? prev.altura;
      e.movimiento = e.movimiento ?? prev.movimiento;
      e.lente = e.lente ?? prev.lente;
    }
    encuadres.push(e);
  });
  return { ...tabla, encuadres, ...dichosDe(tabla) };
}

/** State of the style's documents and stages for one project folder. */
export function leerProceso({ proyectoDir, manifest }) {
  const base = documentosDelManifest(manifest);
  const listoAntes = [];
  const documentos = base.map((d) => {
    const ruta = join(proyectoDir, d.archivo);
    const texto = leerTexto(ruta);
    const existe = texto !== null && texto.trim().length > 0;
    const marcador = existe && texto.length < 1500 && MARCADOR_RE.test(texto);
    const completo = existe && !marcador;
    const faltante = listoAntes.find((p) => !p.completo);
    let estado;
    if (completo) estado = faltante ? 'adelantado' : 'listo';
    else estado = faltante ? 'bloqueado' : 'pendiente';
    listoAntes.push({ nombre: d.nombre, completo });
    let actualizado = null;
    if (existe) { try { actualizado = statSync(ruta).mtimeMs; } catch { /* file vanished between reads */ } }
    return {
      ...d,
      existe,
      estado,
      ...(faltante && estado !== 'listo' ? { bloqueadoPor: faltante.nombre } : {}),
      actualizado,
      ...(completo ? { texto: texto.slice(0, MAX_TEXTO), tablas: parsearTablasMarkdown(texto).map(conEncuadres) } : {})
    };
  });
  const etapas = (manifest?.etapas || []).map((e) => ({ nombre: e.nombre, fase: e.fase, listo: e.listo || null, hecho: existeListo(proyectoDir, e.listo) }));
  return { etapas, documentos, material: materialGrabado(proyectoDir), galeria: galeriaDePlanos(proyectoDir) };
}

/** Prompt block with the real state of the style's documents, read from disk, so the director never guesses. */
export function resumenProcesoParaDirector(proceso) {
  const docs = proceso?.documentos || [];
  if (!docs.length) return '';
  const etiqueta = { listo: 'listo', pendiente: 'pendiente', bloqueado: 'bloqueado', adelantado: 'escrito antes de tiempo' };
  const lineas = docs.map((d) => `- ${d.archivo} (${d.nombre}): ${etiqueta[d.estado] || d.estado}${d.bloqueadoPor && d.estado !== 'listo' ? ` — falta «${d.bloqueadoPor}»` : ''}`);
  const siguiente = docs.find((d) => d.estado === 'pendiente' || d.estado === 'bloqueado');
  const resto = siguiente ? docs.filter((d) => d.orden > siguiente.orden && d.estado !== 'listo' && d.estado !== 'adelantado').map((d) => d.archivo) : [];
  const cierre = siguiente
    ? `Siguiente documento permitido: ${siguiente.nombre} (${siguiente.archivo}).${resto.length ? ` No escribas todavía: ${resto.join(', ')}.` : ''}`
    : 'Todos los documentos están listos.';
  return `\nESTADO REAL DE LOS DOCUMENTOS (leído del disco en este turno; es la única fuente de verdad, no tu memoria):\n${lineas.join('\n')}\n${cierre}\n`;
}
