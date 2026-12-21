#!/usr/bin/env node
// Checks rodaje.md + tomas.md: every shot that needs a shoot has a take, takes record enough footage,
// carry 2 variants, are grouped by location, and cut-out takes copy the light of their generated
// background (light-continuity rule: the background defines the light first, then you shoot the same).
import {proyecto, leer, norm, num, recurso, salir, tablaCon, col} from './lib/comun.mjs';

const dir = proyecto();
const vocab = recurso('vocabulario.json');
const errores = [];
const avisos = [];

const g = tablaCon(leer(dir, 'guion.md'), ['#', 'fuente', 'dur']);
if (!g) salir(1, ['guion.md sin tabla de fichas: ejecuta primero checks/guion.mjs.']);
const planos = new Map(g.rows.map(f => [String(num(col(f, '#'))), {angulo: norm(col(f, 'angulo')).split(/ ·|\(/)[0].trim(), fuente: norm(col(f, 'fuente')).split(/ ·|\(/)[0].trim(), dur: num(col(f, 'dur')), luz: norm(col(f, 'luz')), escala: norm(col(f, 'escala')).split(/ ·|\(/)[0].trim()}]));

const rod = leer(dir, 'rodaje.md');
const fondosT = tablaCon(rod, ['fondo', 'planos', 'luz', 'k', 'prompt']);
const fondos = new Map((fondosT?.rows || []).map(f => [norm(col(f, 'fondo')).match(/f\d+/)?.[0], {luz: norm(col(f, 'luz')), k: num(col(f, 'k'))}]));
for (const s of ['## locaciones', '## objetos', '## vestuario', '## equipo', '## orden de grabacion']) if (!norm(rod).includes(s)) errores.push(`rodaje.md: falta la sección «${s.replace('## ', '## ')}».`);

const tm = leer(dir, 'tomas.md');
const hayRodaje = [...planos.values()].some(p => vocab.fuentesDeRodaje.includes(p.fuente));
const digitales = [...planos.values()].filter(p => p.fuente === 'digital').length;
const t = tablaCon(tm, ['toma', 'planos', 'locacion', 'posicion', 'encuadre', 'lente', 'luz', 'que hago', 'que digo', 'grabar', 'fondo', 'variantes', 'hecha']);
if (!hayRodaje) salir(0, [], [], 'tomas.md · nada que grabar: todo el video es digital o generado');
if (!t || !t.rows.length) salir(1, ['tomas.md necesita la tabla | toma | planos | locación | posición de cámara | encuadre y altura | lente | luz | acción y gesto | qué digo o dónde miro | grabar (s) | fondo liso | variantes | hecha | (ver plantillas/tomas.md).']);

const DIRS = ['izquierda', 'derecha', 'frontal', 'lateral', 'contraluz', 'cenital', 'abajo', 'arriba'];
const cubiertos = new Set();
const locVistas = [];
const posiciones = new Set();
let hayObjeto = false;
for (const f of t.rows) {
  const T = col(f, 'toma') || '¿toma?';
  if (!/^T\d{2}$/i.test(T.trim())) errores.push(`Toma «${T}»: el número debe ser T01, T02…`);
  const ids = (col(f, 'planos').match(/\d+/g) || []);
  if (!ids.length) errores.push(`${T}: no indica a qué planos del guion pertenece.`);
  const loc = norm(col(f, 'locacion'));
  if (locVistas.length && locVistas.at(-1) !== loc && locVistas.includes(loc)) avisos.push(`${T}: vuelve a la locación «${loc}» — agrupa las tomas por locación y luz.`);
  locVistas.push(loc);
  for (const c of ['encuadre', 'lente', 'luz', 'que hago', 'que digo']) if (!norm(col(f, c))) errores.push(`${T}: columna «${c}» vacía.`);
  const pos = norm(col(f, 'posicion')).match(/^p\d+/)?.[0];
  if (!pos) errores.push(`${T}: «posición de cámara» empieza por P1, P2… (dónde está el trípode) y dice el eje, p. ej. «P2 · lateral 45° a la derecha».`);
  // One take = one shot = one action = one file, named after its shot (T08 = shot 8).
  if (ids.length !== 1) errores.push(`${T}: cubre ${ids.length} planos (${ids.join(', ')}). Una toma es un plano y una sola acción: separa una toma por plano y agrúpalas por «posición de cámara».`);
  else if (Number((T.match(/\d+/) || [])[0]) !== Number(ids[0])) errores.push(`${T}: graba el plano ${Number(ids[0])}; se llama T${String(Number(ids[0])).padStart(2, '0')} (la toma lleva el número de su plano).`);
  // Each take is shot at the scale of its shots: one take cannot serve two scales (that would be a > 1.3x digital reframe).
  const escalas = new Set(ids.map(id => planos.get(String(Number(id)))?.escala).filter(Boolean));
  if (escalas.size > 1) errores.push(`${T}: sirve a planos de escalas distintas (${[...escalas].join(', ')}). Reencuadrar no pasa de ${vocab.reencuadreMax}x: graba una toma por escala.`);
  // A take is one phone position: shots with another vertical angle (picado, contrapicado, cenital…) need their own take.
  const angulos = new Set(ids.map(id => planos.get(String(Number(id)))?.angulo).filter(Boolean));
  if (angulos.size > 1) errores.push(`${T}: junta planos con ángulos distintos (${[...angulos].join(', ')}). Una toma es una posición del móvil: graba una toma por ángulo.`);
  const v = norm(col(f, 'variantes'));
  if (!/\ba[:)]/.test(v) || !/\bb[:)]/.test(v)) errores.push(`${T}: necesita 2 variantes escritas como «a: principal; b: seguridad».`);
  if (!/\[[ x]\]/i.test(col(f, 'hecha'))) errores.push(`${T}: la columna «hecha» lleva una casilla «[ ]» o «[x]».`);
  const grabar = num(col(f, 'grabar'));
  for (const id of ids) {
    const p = planos.get(String(Number(id)));
    if (!p) { errores.push(`${T}: el plano ${id} no existe en guion.md.`); continue; }
    cubiertos.add(String(Number(id)));
    if (pos && ['rodaje-persona', 'recorte+fondo'].includes(p.fuente)) posiciones.add(pos);
    if (vocab.fuentesDeHecho.includes(p.fuente) || vocab.escalasDeHecho.includes(p.escala)) hayObjeto = true;
    const min = Math.max(5, 3 * p.dur + 4);
    if (!Number.isFinite(grabar) || grabar + 1e-6 < min) errores.push(`${T}: graba ${col(f, 'grabar') || '?'} s; el plano ${id} (${p.dur} s) pide al menos ${min.toFixed(1)} s (3× + 2 s de colchón antes y después, mínimo 5 s).`);
    if (p.fuente === 'recorte+fondo') {
      const fondo = norm(col(f, 'fondo'));
      if (!/(liso|verde|gris|blanco|negro|azul)/.test(fondo)) errores.push(`${T}: el plano ${id} es recorte+fondo y necesita fondo liso (verde, gris, blanco o negro).`);
      const fid = fondo.match(/f\d+/)?.[0];
      const F = fid && fondos.get(fid);
      if (!F) { errores.push(`${T}: el plano ${id} debe citar su fondo generado (F01…) definido en rodaje.md «## Fondos».`); continue; }
      const luzT = norm(col(f, 'luz'));
      const faltan = DIRS.filter(d => F.luz.includes(d) && !luzT.includes(d));
      if (faltan.length) errores.push(`${T}: continuidad de luz rota con ${fid.toUpperCase()}: el fondo tiene luz «${F.luz}» y la toma no menciona ${faltan.join(', ')}.`);
      for (const d of ['dura', 'suave']) if (F.luz.includes(d) && !luzT.includes(d)) errores.push(`${T}: el fondo ${fid.toUpperCase()} es de luz ${d}; la toma también debe serlo.`);
      if (Number.isFinite(F.k) && !luzT.includes(String(F.k))) errores.push(`${T}: indica la temperatura del fondo ${fid.toUpperCase()} (${F.k} K) en la luz de la toma.`);
    }
  }
}
for (const [id, p] of planos) if (vocab.fuentesDeRodaje.includes(p.fuente) && !cubiertos.has(id)) errores.push(`El plano ${id} (${p.fuente}) no tiene toma en tomas.md.`);
if (!hayObjeto && !digitales) errores.push('La lista no tiene ninguna toma de objeto, pantalla o detalle: sin ellas el video solo muestra el ánimo, no la historia.');
// Shot references (paneles.referencias): each take should carry the distance and height from its reference sheet.
let indiceRef = null;
try { indiceRef = JSON.parse(leer(dir, 'referencias/indice.json', {obligatorio: false}) || 'null'); } catch {}
if (indiceRef?.planos?.length) {
  const sinRef = t.rows.filter(f => !/referencias\/p\d+/i.test(col(f, 'encuadre'))).map(f => col(f, 'toma'));
  if (sinRef.length) avisos.push(`Tomas sin su referencia de plano en «encuadre y altura de cámara» (referencias/P0N.png con distancia y altura): ${sinRef.join(', ')}.`);
} else if (!indiceRef) avisos.push('No hay referencias de plano (referencias/indice.json): genéralas con generar_referencias antes de grabar.');
const conPersona = [...planos.values()].filter(p => vocab.fuentesPersona.includes(p.fuente)).length;
if (conPersona > 1 && posiciones.size < 2) errores.push(`Las tomas de la persona salen de ${posiciones.size} posición de cámara; hacen falta al menos 2 (P1, P2) con otro eje físico. Reencuadrar la misma toma no es un segundo ángulo.`);
const n = norm(tm);
if (!n.includes('## checklist de rodaje')) errores.push('tomas.md: falta «## Checklist de rodaje».');
if (!n.includes('## nomenclatura')) errores.push('tomas.md: falta «## Nomenclatura» (T01_a.mov, T01_b.mov…).');

salir(errores.length ? 1 : 0, errores, avisos, `tomas.md · ${t.rows.length} tomas · ${cubiertos.size} planos cubiertos · ${fondos.size} fondos`);
