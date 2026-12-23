#!/usr/bin/env node
// What is judged is the rendered frame, not the parameter. Extracts, for every guion shot, its middle and
// last frame at 50 % size into out/revision/, then requires out/revision.md: one row per shot written after
// LOOKING at those frames (dutch degrees measured on background verticals, cut-out halo, text over the
// face, headroom at the end of the move, text contrast). Fails until every row passes.
// Usage: node checks/fotogramas.mjs <project> [--video out/video.mp4]
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import {join} from 'node:path';
import {proyecto, leer, norm, num, recurso, salir, tablaCon, col} from './lib/comun.mjs';

const dir = proyecto();
const args = process.argv.slice(2);
const i = args.indexOf('--video');
const video = join(dir, i >= 0 ? args[i + 1] : 'out/video.mp4');
if (!fs.existsSync(video)) salir(2, [`No existe ${video}.`]);
const vocab = recurso('vocabulario.json');
const g = tablaCon(leer(dir, 'guion.md'), ['#', 't (s)', 'dur', 'fuente', 'angulo', 'texto']);
if (!g) salir(1, ['guion.md sin tabla de fichas: ejecuta primero checks/guion.mjs.']);

const out = join(dir, 'out', 'revision');
fs.mkdirSync(out, {recursive: true});
const planos = g.rows.map(f => ({id: String(num(col(f, '#'))), t: num(col(f, 't (s)')), dur: num(col(f, 'dur')), f}));
for (const p of planos) {
  for (const [nombre, ts] of [['inicio', p.t + 0.04], ['medio', p.t + p.dur / 2], ['final', p.t + p.dur - 0.06]]) {
    const png = join(out, `plano-${p.id.padStart(2, '0')}-${nombre}.png`);
    if (fs.existsSync(png)) continue;
    const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-ss', String(Math.max(0, ts)), '-i', video, '-frames:v', '1', '-vf', 'scale=iw/2:-2', '-y', png]);
    if (r.error?.code === 'ENOENT') salir(2, ['No se encontró ffmpeg en el PATH.']);
  }
}

const COLS = '| plano | holandés medido | halo al 50 % | recorte asentado | lámina sin bordes | línea entera y en foco | alto del texto % | texto fuera de cara | contraste texto | coronilla libre | gesto empieza dentro | ok |';
const rev = leer(dir, 'out/revision.md', {obligatorio: false});
if (!rev) salir(1, [`Fotogramas en out/revision/ (inicio, medio y final de cada plano, al 50 %). Ábrelos uno por uno y escribe out/revision.md con la tabla ${COLS} (una fila por plano; «—» donde no aplica).`]);
const t = tablaCon(rev, ['plano', 'holandes', 'halo', 'recorte', 'lamina', 'linea', 'alto', 'texto', 'contraste', 'coronilla', 'gesto', 'ok']);
if (!t) salir(1, [`out/revision.md necesita la tabla ${COLS}`]);

const errores = [];
const filas = new Map(t.rows.map(f => [String(num(col(f, 'plano'))), f]));
const [gmin, gmax] = vocab.holandesGrados;
for (const p of planos) {
  const P = `Plano ${p.id}`;
  const r = filas.get(p.id);
  if (!r) { errores.push(`${P}: falta su fila en out/revision.md.`); continue; }
  // A digital scene is judged by reading: its words whole and sharp, nothing on top of anything else.
  if (norm(col(p.f, 'fuente')).startsWith('digital')) {
    if (!/^si/.test(norm(col(r, 'linea')))) errores.push(`${P}: en la escena digital hay texto cortado, tapado o que no se lee en un segundo. Corrígela con previsualizar_escena_digital y vuelve a montarla.`);
    if (!/^si/.test(norm(col(r, 'ok')))) errores.push(`${P}: marcado como no aprobado en la revisión.`);
    continue;
  }
  const dutch = norm(col(p.f, 'angulo')).startsWith('holandes');
  const med = num(col(r, 'holandes'));
  if (dutch && !(med >= gmin && med <= gmax)) errores.push(`${P}: holandés medido en el fotograma «${col(r, 'holandes')}»; tiene que verse ${gmin}–${gmax}° en las verticales del fondo. Re-renderiza con más giro.`);
  const recorte = norm(col(p.f, 'fuente')).startsWith('recorte+fondo');
  if (recorte && norm(col(r, 'halo')) !== 'no') errores.push(`${P}: halo al 50 % = «${col(r, 'halo')}». Contrae el borde 1–2 px, desenfócalo, etalona al sujeto con la paleta del fondo y añade la luz de borde.`);
  if (recorte && !/^si/.test(norm(col(r, 'recorte')))) errores.push(`${P}: el recorte no está asentado: necesita sombra de contacto o degradado de suelo, grano igualado al fondo y borde inferior resuelto (viñeta o desenfoque, nunca un torso cortado en seco).`);
  if (vocab.fuentesPantalla.includes(norm(col(p.f, 'fuente')).split(/ ·|\(/)[0].trim()) && !/^si/.test(norm(col(r, 'lamina')))) errores.push(`${P}: se ve el borde de la lámina o cuñas negras. Filma la pantalla en un soporte real o déjala frontal llenando el cuadro.`);
  if (!/^(si|—|-)/.test(norm(col(r, 'gesto')))) errores.push(`${P}: el gesto ya está hecho en el fotograma de inicio. Mueve el corte de entrada antes de que empiece la acción.`);
  const tx = norm(col(p.f, 'texto'));
  if (tx && tx !== '—' && tx !== '-') {
    if (!/^si/.test(norm(col(r, 'linea')))) errores.push(`${P}: la línea que hay que leer está cortada por el borde, girada o desenfocada. Cabe entera en el 90 % seguro, frontal y en foco; ángulo y desenfoque solo a lo secundario.`);
    if (!(num(col(r, 'alto')) >= 4)) errores.push(`${P}: alto del texto «${col(r, 'alto')}»; mínimo 4 % del alto del cuadro.`);
    if (!/^si/.test(norm(col(r, 'texto')))) errores.push(`${P}: el texto toca cara, barbilla o cuerpo en el fotograma. Muévelo a su zona libre.`);
    const c = num(col(r, 'contraste'));
    if (!(c >= 7) && !/franja|sombra/.test(norm(col(r, 'contraste')))) errores.push(`${P}: contraste del texto «${col(r, 'contraste')}»; mínimo 7:1 o franja/sombra detrás.`);
  }
  if (!/^(si|—|-)/.test(norm(col(r, 'coronilla')))) errores.push(`${P}: la coronilla toca el borde o la franja en el fotograma final. Abre el encuadre o reduce el push-in.`);
  if (!/^si/.test(norm(col(r, 'ok')))) errores.push(`${P}: marcado como no aprobado en la revisión.`);
}
salir(errores.length ? 1 : 0, errores, [], `out/revision.md · ${filas.size}/${planos.length} planos revisados sobre fotogramas`);
