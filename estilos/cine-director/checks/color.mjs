#!/usr/bin/env node
// Checks color.md: one row per scene with a closed intention, 3 HEX, Kelvin within the intention range,
// contrast level, a palette type allowed by the mode, and how the color passes to the next scene.
import {proyecto, leer, norm, num, recurso, salir, tablaCon, col, modoDe} from './lib/comun.mjs';

const dir = proyecto();
const md = leer(dir, 'color.md');
const modo = recurso('modos.json')[modoDe(dir)];
const intenciones = recurso('intenciones.json');
const vocab = recurso('vocabulario.json');
const t = tablaCon(md, ['escena', 'intencion', 'colores', 'k']);
const errores = [];
const avisos = [];
if (!t || !t.rows.length) salir(1, ['color.md necesita la tabla | escena | intención | paleta | colores | K | contraste | paso a la siguiente |.']);

let prevK = null;
t.rows.forEach((f, i) => {
  const esc = col(f, 'escena') || `fila ${i + 1}`;
  const int = norm(col(f, 'intencion')).split(/[ ·(]/)[0];
  if (!vocab.intenciones.includes(int)) { errores.push(`${esc}: intención «${col(f, 'intencion')}» fuera de la lista cerrada.`); return; }
  const hex = (col(f, 'colores').match(/#[0-9a-f]{6}\b/gi) || []);
  if (hex.length !== 3) errores.push(`${esc}: necesita exactamente 3 colores HEX (#RRGGBB), tiene ${hex.length}.`);
  const pal = norm(col(f, 'paleta')).split(/[ ·(]/)[0];
  if (!vocab.paletas.includes(pal)) errores.push(`${esc}: paleta «${col(f, 'paleta')}» no es ${vocab.paletas.join('/')}.`);
  else {
    if (!intenciones[int].paletas.includes(pal) && !/rompe:/i.test(col(f, 'paso'))) errores.push(`${esc}: paleta ${pal} no sirve a «${int}» (permitidas: ${intenciones[int].paletas.join(', ')}).`);
    if (modo.paletasProhibidas.includes(pal)) errores.push(`${esc}: el modo ${modo.nombre} prohíbe la paleta ${pal}.`);
  }
  const k = num(col(f, 'k'));
  const [kmin, kmax] = intenciones[int].kelvin;
  if (!Number.isFinite(k)) errores.push(`${esc}: falta la temperatura en K.`);
  else if (k < kmin || k > kmax) errores.push(`${esc}: ${k} K fuera del rango de «${int}» (${kmin}–${kmax} K).`);
  if (!/(bajo|medio|alto)/.test(norm(col(f, 'contraste')))) errores.push(`${esc}: contraste debe ser bajo, medio o alto.`);
  if (i < t.rows.length - 1 && !norm(col(f, 'paso'))) errores.push(`${esc}: falta cómo pasa el color a la escena siguiente.`);
  if (prevK && int === 'revelacion' && Math.abs(k - prevK) < 800) avisos.push(`${esc}: una revelación suele cortar de temperatura (≥ 800 K respecto a la anterior; aquí ${Math.abs(k - prevK)} K).`);
  prevK = k;
});
if (!/curva emocional/.test(norm(md))) errores.push('Falta la sección «## Curva emocional».');

salir(errores.length ? 1 : 0, errores, avisos, `color.md · ${t.rows.length} escenas · modo ${modo.nombre}`);
