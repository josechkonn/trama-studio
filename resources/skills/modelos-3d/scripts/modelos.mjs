// Library of 3D models: the ones the user already has, kept from other videos, and the ones that come with TRAMA.
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const AYUDA = `
Biblioteca de modelos 3D. Se usa desde la carpeta del proyecto de video.

  node modelos.mjs buscar [palabras...] [--biblioteca <carpeta>]   sin palabras, enseña todos
  node modelos.mjs usar <id> [<id>...]  [--biblioteca <carpeta>]   los copia a src/modelos/

--biblioteca es la carpeta modelos-3d del usuario. Si no se dice, se busca subiendo desde el proyecto.
Los modelos nuevos no se guardan a mano: TRAMA guarda lo que haya en src/modelos/ al terminar el video.
`;

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const COMUN = 'comun.tsx';
const RESULTADOS = 12;

const plano = (t) => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const leerFicha = (ruta) => { try { return JSON.parse(readFileSync(ruta, 'utf8')); } catch { return {}; } };

function carpetaDelUsuario() {
  for (let c = process.cwd(); c !== dirname(c); c = dirname(c)) if (existsSync(join(c, 'modelos-3d'))) return join(c, 'modelos-3d');
  return null;
}

/** Models by id. TRAMA's have their own folder with files; the user's are a .tsx with its card and its picture. */
function catalogo(biblioteca) {
  const modelos = new Map();
  const propios = join(SKILL, 'modelos');
  for (const id of readdirSync(propios).filter((n) => existsSync(join(propios, n, `${n}.tsx`)))) {
    modelos.set(id, { id, codigo: join(propios, id, `${id}.tsx`), archivos: join(propios, id, 'archivos'), vista: join(propios, id, 'vista.webp'), ...describir(leerFicha(join(propios, id, 'modelo.json'))) });
  }
  if (biblioteca && existsSync(biblioteca)) for (const nombre of readdirSync(biblioteca).filter((n) => n.endsWith('.tsx') && n !== COMUN)) {
    const id = basename(nombre, '.tsx');
    modelos.set(id, { id, codigo: join(biblioteca, nombre), vista: join(biblioteca, `${id}.png`), ...describir(leerFicha(join(biblioteca, `${id}.json`))) });
  }
  return [...modelos.values()].map((m) => {
    const codigo = readFileSync(m.codigo, 'utf8');
    // Many cards only say which video the model is from: its opening comment says what it is.
    const cabecera = codigo.match(/^\s*((?:\/\/.*\n\s*)+|\/\*[\s\S]*?\*\/)/)?.[1].replace(/[/*]+/g, ' ').replace(/\s+/g, ' ').trim() ?? '';
    return { ...m, cabecera, exporta: [...codigo.matchAll(/^export\s+(?:const|function)\s+(\w+)/gm)].map((e) => e[1]).filter((e) => e !== 'Muestra'), usa: [...codigo.matchAll(/from\s+['"]\.\/([\w-]+)['"]/g)].map((e) => e[1]) };
  });
}

const describir = ({ nombre, categoria, descripcion, hace, etiquetas }) => ({ nombre, categoria, descripcion, hace, etiquetas });

function buscar(palabras, modelos) {
  // "monedas" also finds "moneda", and "servidores", "servidor".
  const raices = palabras.map((p) => plano(p).replace(/(?<=.{4})(es|s)$/, ''));
  const peso = (m) => raices.reduce((suma, r) => suma + (plano([m.id, m.nombre, m.etiquetas].flat().join(' ')).includes(r) ? 3 : plano([m.categoria, m.descripcion, m.hace, m.cabecera, m.exporta].flat().join(' ')).includes(r) ? 1 : 0), 0);
  const hallados = modelos.map((m) => ({ m, puntos: peso(m) })).filter((h) => !raices.length || h.puntos).sort((a, b) => b.puntos - a.puntos || a.m.id.localeCompare(b.m.id));
  if (!hallados.length) return console.log(`No hay ningún modelo parecido a «${palabras.join(' ')}» entre los ${modelos.length} de la biblioteca: créalo.`);
  for (const { m } of raices.length ? hallados.slice(0, RESULTADOS) : hallados) {
    console.log([`${m.id}${m.categoria ? ` (${m.categoria})` : ''}: ${(m.cabecera || m.descripcion || m.nombre || 'sin descripción').slice(0, 220)}`, m.hace?.length && `  hace: ${m.hace.join(', ')}`, existsSync(m.vista) && `  imagen: ${m.vista}`].filter(Boolean).join('\n'));
  }
  console.log(`\n${hallados.length} de ${modelos.length} modelos. Mira la imagen antes de elegir.`);
}

function usar(ids, modelos) {
  if (!existsSync('package.json')) throw new Error('Usa esta orden desde la carpeta del proyecto de video.');
  const destino = join('src', 'modelos');
  mkdirSync(destino, { recursive: true });
  // What the project already has is not replaced: it may have been adapted to the video.
  const copiar = (de, a) => { if (existsSync(a)) return false; copyFileSync(de, a); return true; };
  const pendientes = [...ids], vistos = new Set();
  while (pendientes.length) {
    const id = pendientes.shift();
    if (vistos.has(id)) continue;
    vistos.add(id);
    if (id === 'comun') { copiar(join(SKILL, COMUN), join(destino, COMUN)); continue; }
    const m = modelos.find((x) => x.id === id);
    if (!m) {
      if (ids.includes(id)) throw new Error(`No existe el modelo «${id}». Míralos con: node modelos.mjs buscar`);
      console.log(`Aviso: falta ./${id}, que usa otro modelo y no está en la biblioteca. Quita ese import o escríbelo.`);
      continue;
    }
    const nuevo = copiar(m.codigo, join(destino, `${id}.tsx`));
    if (m.archivos && existsSync(m.archivos)) cpSync(m.archivos, join('public', 'modelos', id), { recursive: true, force: false });
    console.log(`${id}: import { ${m.exporta.join(', ')} } from './modelos/${id}'${nuevo ? '' : ' (el proyecto ya lo tenía y no se cambió)'}`);
    pendientes.push(...m.usa);
  }
}

try {
  const { values, positionals: [orden, ...resto] } = parseArgs({ allowPositionals: true, options: { biblioteca: { type: 'string' } } });
  const modelos = () => catalogo(values.biblioteca ? resolve(values.biblioteca) : carpetaDelUsuario());
  if (orden === 'buscar') buscar(resto, modelos());
  else if (orden === 'usar' && resto.length) usar(resto, modelos());
  else { console.error(AYUDA.trim()); process.exitCode = 2; }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
