// MCP `mesa-trama`: the director's visible table. Whatever it finishes or wants the creator to see goes here as a card
// (note, checklist, progress, table, file or link) and the studio shows it in the Mesa tab, updating by itself.
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { rutaSegura } from './archivos-proyecto.mjs';
import { servirMcp } from './mcp-stdio.mjs';

export const ARCHIVO_MESA = 'mesa.json';
export const TIPOS_TARJETA = ['nota', 'checklist', 'progreso', 'tabla', 'archivo', 'enlace'];
export const ESTADOS_TARJETA = ['en-curso', 'listo', 'aviso'];
const MAX_TARJETAS = 200;
const ID_VALIDO = /^[a-z0-9][a-z0-9_-]{0,48}$/i;

export function leerMesa(proyectoDir) {
  try {
    const v = JSON.parse(readFileSync(join(proyectoDir, ARCHIVO_MESA), 'utf8'));
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}

function escribirMesa(proyectoDir, tarjetas) {
  const destino = join(proyectoDir, ARCHIVO_MESA);
  const tmp = `${destino}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(tarjetas, null, 2));
  renameSync(tmp, destino);
}

const HERRAMIENTAS = [
  {
    name: 'publicar',
    description: 'Pone o actualiza una tarjeta en la Mesa que el creador ve en el estudio. Úsala cada vez que termines algo (un archivo, una prueba, un clip, un documento) o quieras mostrar avance, y ANTES de decirle que «ya lo tiene en el panel». Con el mismo id actualiza la tarjeta en vez de duplicarla.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Identificador estable (letras, números, - y _) para actualizar la misma tarjeta después. Opcional.' },
        titulo: { type: 'string', description: 'Título corto (máx. 80).' },
        tipo: { type: 'string', enum: TIPOS_TARJETA, description: 'nota (markdown) | checklist (items) | progreso (porcentaje) | tabla (markdown) | archivo (ruta dentro del proyecto: imagen, video, audio o documento) | enlace (url http/https).' },
        contenido: { type: 'string', description: 'Markdown para nota y tabla; texto opcional de apoyo en los demás tipos.' },
        items: { type: 'array', items: { type: 'object', properties: { texto: { type: 'string' }, hecho: { type: 'boolean' } }, required: ['texto'] }, description: 'Para checklist.' },
        porcentaje: { type: 'number', description: 'Para progreso, de 0 a 100.' },
        ruta: { type: 'string', description: 'Para archivo: ruta relativa a la carpeta del proyecto, p. ej. material/RC01_prueba.png.' },
        url: { type: 'string', description: 'Para enlace.' },
        etapa: { type: 'string', enum: ['idea', 'guion', 'voz', 'video', 'entrega'], description: 'Etapa a la que pertenece; sin etapa se ve en todas.' },
        estado: { type: 'string', enum: ESTADOS_TARJETA, description: 'en-curso | listo | aviso. Por defecto: listo (en-curso si el progreso no llega a 100).' }
      },
      required: ['titulo', 'tipo']
    }
  },
  { name: 'listar', description: 'Lista las tarjetas que hay ahora en la Mesa.', inputSchema: { type: 'object', properties: {} } },
  { name: 'retirar', description: 'Quita una tarjeta de la Mesa por su id.', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } }
];

const texto = (v, max) => String(v ?? '').trim().slice(0, max);

export function crearManejadorMesaMcp({ proyectoDir }) {
  const handlers = {
    async publicar(args = {}) {
      const titulo = texto(args.titulo, 80);
      if (!titulo) throw new Error('Falta el título de la tarjeta.');
      if (!TIPOS_TARJETA.includes(args.tipo)) throw new Error(`El tipo debe ser uno de: ${TIPOS_TARJETA.join(', ')}.`);
      const t = { titulo, tipo: args.tipo };
      if (args.contenido !== undefined) t.contenido = texto(args.contenido, 20000);
      if ((args.tipo === 'nota' || args.tipo === 'tabla') && !t.contenido) throw new Error(`El tipo ${args.tipo} necesita "contenido" en markdown.`);
      if (args.tipo === 'checklist') {
        const items = Array.isArray(args.items) ? args.items.filter((i) => i && texto(i.texto, 200)).slice(0, 50) : [];
        if (!items.length) throw new Error('El checklist necesita items con texto.');
        t.items = items.map((i) => ({ texto: texto(i.texto, 200), hecho: i.hecho === true }));
      }
      if (args.tipo === 'progreso') {
        const n = Number(args.porcentaje);
        if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error('El porcentaje debe estar entre 0 y 100.');
        t.porcentaje = Math.round(n);
      }
      if (args.tipo === 'archivo') {
        const rel = texto(args.ruta, 300);
        if (!rel) throw new Error('El tipo archivo necesita "ruta".');
        if (/^[\\/]/.test(rel) || /(^|[\\/])\.\.([\\/]|$)/.test(rel)) throw new Error('La ruta debe estar dentro de la carpeta del proyecto.');
        if (!existsSync(join(proyectoDir, rel))) throw new Error(`El archivo "${rel}" no existe en el proyecto.`);
        if (!rutaSegura(proyectoDir, rel)) throw new Error('La ruta debe estar dentro de la carpeta del proyecto.');
        t.ruta = rel;
      }
      if (args.tipo === 'enlace') {
        const url = texto(args.url, 500);
        if (!/^https?:\/\//i.test(url)) throw new Error('El enlace debe empezar por http:// o https://.');
        t.url = url;
      }
      if (args.etapa !== undefined) {
        if (!['idea', 'guion', 'voz', 'video', 'entrega'].includes(args.etapa)) throw new Error('La etapa debe ser idea, guion, voz, video o entrega.');
        t.etapa = args.etapa;
      }
      t.estado = ESTADOS_TARJETA.includes(args.estado) ? args.estado : (args.tipo === 'progreso' && t.porcentaje < 100 ? 'en-curso' : 'listo');
      const tarjetas = leerMesa(proyectoDir);
      const id = ID_VALIDO.test(String(args.id || '')) ? String(args.id) : `m-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      const ahora = new Date().toISOString();
      const previa = tarjetas.findIndex((x) => x.id === id);
      const tarjeta = { id, ...t, creado: previa >= 0 ? tarjetas[previa].creado || ahora : ahora, actualizado: ahora };
      if (previa >= 0) tarjetas[previa] = tarjeta; else tarjetas.push(tarjeta);
      escribirMesa(proyectoDir, tarjetas.slice(-MAX_TARJETAS));
      return JSON.stringify({ ok: true, id, total: Math.min(tarjetas.length, MAX_TARJETAS) });
    },
    async listar() {
      return JSON.stringify({ tarjetas: leerMesa(proyectoDir).map(({ id, titulo, tipo, estado, etapa }) => ({ id, titulo, tipo, estado, etapa })) });
    },
    async retirar(args = {}) {
      const tarjetas = leerMesa(proyectoDir);
      if (!tarjetas.some((x) => x.id === args.id)) throw new Error(`La tarjeta "${args.id}" no existe en la Mesa.`);
      escribirMesa(proyectoDir, tarjetas.filter((x) => x.id !== args.id));
      return JSON.stringify({ ok: true });
    }
  };
  return {
    tools: HERRAMIENTAS,
    async call(name, args) {
      const fn = handlers[name];
      if (!fn) throw new Error(`Herramienta desconocida: ${name}`);
      return fn(args || {});
    }
  };
}

/** Descriptor for the engines' `mcpExtra` ({name, command, args, env}). */
export function mcpMesa({ proyecto }) {
  if (!proyecto) return [];
  let script = fileURLToPath(import.meta.url);
  if (script.includes('app.asar/') && !script.includes('app.asar.unpacked')) script = script.replace('app.asar/', 'app.asar.unpacked/');
  return [{ name: 'mesa-trama', command: process.execPath, args: [script], env: { ELECTRON_RUN_AS_NODE: '1', TRAMA_PROYECTO: String(proyecto) } }];
}

const esPrincipal = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (esPrincipal) servirMcp({ nombre: 'mesa-trama', manejador: crearManejadorMesaMcp({ proyectoDir: resolve(process.env.TRAMA_PROYECTO || '.') }) });
