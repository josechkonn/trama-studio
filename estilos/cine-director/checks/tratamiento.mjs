#!/usr/bin/env node
// Checks tratamiento.md: limits declared before the mode, a closed mode, logline, 3 acts with intention + reference.
import {proyecto, leer, norm, recurso, salir, modoDe} from './lib/comun.mjs';

const dir = proyecto();
const md = leer(dir, 'tratamiento.md');
const n = norm(md);
const errores = [];
const vocab = recurso('vocabulario.json');

for (const [clave, txt] of [['formato:', 'Formato'], ['duracion:', 'Duración'], ['equipo:', 'Equipo'], ['rodable sin ayuda:', 'Rodable sin ayuda']]) {
  if (!n.includes(clave)) errores.push(`Falta el límite «${txt}:» en la sección «## Límites» (se fija antes de elegir modo).`);
}
const iLim = n.indexOf('## limites');
const iModo = n.search(/modo:/);
if (iLim < 0) errores.push('Falta la sección «## Límites».');
else if (iModo >= 0 && iModo < iLim) errores.push('Los límites deben escribirse ANTES del modo.');

modoDe(dir);
if (!/logline:\s*\S/.test(n)) errores.push('Falta «**Logline:**» de una frase.');
if (!/tema emocional:\s*\S/.test(n)) errores.push('Falta «**Tema emocional:**».');
if (!/sello:\s*\S/.test(n)) errores.push('Falta «**Sello:**» (cómo abre el plano 1 y el conflicto antes de 1,5 s).');

// Personal stories come from the creator's testimony, never invented.
if (/testimonio/.test(n) === false && /\b(mi|mis|yo|me)\b/.test((n.match(/logline:[^\n]*/) || [''])[0])) errores.push('La logline es personal: añade «**Testimonio:**» con los hitos reales que contó el creador (cuándo, qué pasó, qué sintió).');
const actos = ['gancho', 'desarrollo', 'cierre'];
for (const a of actos) {
  const re = new RegExp(`###\\s*acto\\s*\\d\\s*[—–-]\\s*${a}([\\s\\S]*?)(?=###|$)`);
  const m = n.match(re);
  if (!m) { errores.push(`Falta «### Acto N — ${a[0].toUpperCase() + a.slice(1)}».`); continue; }
  const cuerpo = m[1];
  const int = cuerpo.match(/intencion:\s*([a-z]+)/);
  if (!int || !vocab.intenciones.includes(int[1])) errores.push(`Acto ${a}: «Intención:» debe ser una de ${vocab.intenciones.join(', ')}.`);
  if (!/referencia visual:\s*\S/.test(cuerpo)) errores.push(`Acto ${a}: falta «Referencia visual:».`);
  // Story, not mood: each act names a concrete fact that the camera can record or that exists as a file (object, screen, action or file).
  const hecho = (cuerpo.match(/hecho que se ve:\s*([^\n]*)/) || [])[1] || '';
  // Viewer-readable: each act states, in plain words, what a non-technical viewer must understand.
  const dato = (cuerpo.match(/dato legible:\s*([^\n]*)/) || [])[1] || '';
  if (!/[a-z]{3}/.test(dato)) errores.push(`Acto ${a}: falta «Dato legible:» (qué es la idea, qué problema resuelve o qué se decidió, en palabras de cualquiera).`);
  const j = vocab.jerga.find(w => new RegExp(`(^|[^a-z])${w}([^a-z]|$)`).test(dato));
  if (j) errores.push(`Acto ${a}: el dato legible usa «${j}»; tradúcelo a palabras de un espectador no técnico.`);
  if (!/(objeto|pantalla|accion|archivo):\s*\S/.test(hecho)) errores.push(`Acto ${a}: falta «Hecho que se ve: objeto|pantalla|acción|archivo: …» (un hecho concreto de la historia que se graba o ya existe como archivo, no un estado de ánimo).`);
}

salir(errores.length ? 1 : 0, errores, [], `tratamiento.md · modo ${modoDe(dir)}`);
