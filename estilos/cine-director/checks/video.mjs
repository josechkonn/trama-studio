#!/usr/bin/env node
// Measures out/video.mp4 with ffprobe/ffmpeg: format, fps, duration vs guion, measured cuts vs the mode's
// mean shot length, loudness (−14 LUFS ±1.5, true peak ≤ −1 dBTP) and that the music ends with the video.
// Usage: node checks/video.mjs <project> [--video out/video.mp4] [--umbral 0.3]
import {execFileSync, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import {join} from 'node:path';
import {proyecto, leer, norm, num, recurso, salir, tablaCon, col, modoDe} from './lib/comun.mjs';

const dir = proyecto();
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const video = join(dir, opt('--video', 'out/video.mp4'));
if (!fs.existsSync(video)) salir(2, [`No existe ${video}.`]);
// ffprobe output (stdout)
const run = (bin, a) => { try { return execFileSync(bin, a, {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64e6}); } catch (e) { if (e.code === 'ENOENT') salir(2, [`No se encontró ${bin} en el PATH.`]); salir(2, [`${bin} falló: ${String(e.stderr || e.message).slice(0, 300)}`]); } };
// ffmpeg filters log to stderr
const ffErr = (a) => { const r = spawnSync('ffmpeg', a, {encoding: 'utf8', maxBuffer: 64e6}); if (r.error?.code === 'ENOENT') salir(2, ['No se encontró ffmpeg en el PATH.']); return r.stderr || ''; };

const errores = [];
const avisos = [];
const modo = recurso('modos.json')[modoDe(dir)];

const info = JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', video]));
const v = info.streams.find(s => s.codec_type === 'video');
const a = info.streams.find(s => s.codec_type === 'audio');
const dur = Number(info.format.duration);
if (!v) salir(1, ['El archivo no tiene pista de video.']);
const [fn, fd] = String(v.r_frame_rate).split('/').map(Number);
const fps = fn / (fd || 1);
const fmt = `${v.width}x${v.height}`;
if (!['1080x1920', '1920x1080'].includes(fmt)) errores.push(`Resolución ${fmt}; debe ser 1080x1920 (9:16) o 1920x1080 (16:9).`);
if (![24, 25, 30].some(f => Math.abs(fps - f) < 0.05)) errores.push(`${fps.toFixed(2)} fps; usa 24, 25 o 30.`);
if (!a) errores.push('El video no tiene audio.');

// Duration vs guion
const g = tablaCon(leer(dir, 'guion.md'), ['#', 't (s)', 'dur']);
const planos = g.rows.map(f => ({t: num(col(f, 't (s)')), dur: num(col(f, 'dur')), digital: /^digital/.test(norm(col(f, 'fuente')))}));
const durGuion = planos.at(-1).t + planos.at(-1).dur;
if (Math.abs(dur - durGuion) > 0.2) errores.push(`El video dura ${dur.toFixed(2)} s y el guion ${durGuion.toFixed(2)} s (tolerancia 0,2 s).`);

// Measured cuts (scene detection). Internal changes in long shots can add cuts: compared with tolerance.
const umbral = opt('--umbral', '0.3');
const sc = ffErr(['-hide_banner', '-i', video, '-filter:v', `select='gt(scene,${umbral})',showinfo`, '-an', '-f', 'null', '-']);
const cortes = [...sc.matchAll(/pts_time:([\d.]+)/g)].map(m => Number(m[1]));
// A digital scene moves without cutting: its time and its inner changes stay out of the measured rhythm.
const enDigital = t => planos.some(p => p.digital && t > p.t + 0.12 && t < p.t + p.dur - 0.12);
const tDigital = planos.slice(0, -1).filter(p => p.digital).reduce((a, p) => a + p.dur, 0);
const nDigital = planos.slice(0, -1).filter(p => p.digital).length;
const nPlanosMed = cortes.filter(t => !enDigital(t)).length + 1;
const cierre = planos.at(-1).dur;
const mediaMed = (dur - cierre - tDigital) / Math.max(1, nPlanosMed - 1 - nDigital);
const [mmin, mmax] = modo.durMedia;
if (nPlanosMed - 1 - nDigital > 0 && (mediaMed < mmin * 0.7 || mediaMed > mmax * 1.3)) errores.push(`Plano medio medido ${mediaMed.toFixed(2)} s (${nPlanosMed} cortes detectados) fuera de ${modo.nombre} ${mmin}–${mmax} s ±30 %.`);
if (Math.abs(nPlanosMed - planos.length) > Math.max(3, planos.length * 0.35)) avisos.push(`Se detectaron ${nPlanosMed} planos y el guion tiene ${planos.length}: revisa que el montaje siga el guion (o baja/sube --umbral).`);

// Loudness
if (a) {
  const eb = ffErr(['-hide_banner', '-nostats', '-i', video, '-filter_complex', 'ebur128=peak=true', '-f', 'null', '-']);
  const I = Number((eb.match(/I:\s+(-?[\d.]+) LUFS/g) || []).at(-1)?.match(/-?[\d.]+/)[0]);
  const TP = Number((eb.match(/Peak:\s+(-?[\d.]+) dBFS/g) || []).at(-1)?.match(/-?[\d.]+/)[0]);
  if (Number.isFinite(I) && Math.abs(I + 14) > 1.5) errores.push(`Sonoridad integrada ${I} LUFS; objetivo −14 ±1,5.`);
  if (Number.isFinite(TP) && TP > -1) errores.push(`Pico real ${TP} dBTP; máximo −1 dBTP (la referencia 2 y 3 llegan a 0,0 dBFS: no copiar).`);
  // Music must end with the video: last 0.5 s quieter than the previous 2 s is fine; silence before the end is not.
  const tail = ffErr(['-hide_banner', '-ss', String(Math.max(0, dur - 1.5)), '-i', video, '-af', 'silencedetect=n=-50dB:d=0.6', '-f', 'null', '-']);
  if (/silence_start/.test(tail) && !/silence_end/.test(tail)) avisos.push('Hay más de 0,6 s de silencio al final: la música debe terminar justo con el video.');
  // The music must close on an event (accent, resolution or ≥ 0.5 s fade): the last 0.15 s has to sit ≥ 6 dB below the second before.
  const vol = (ss, t) => Number((ffErr(['-hide_banner', '-ss', String(Math.max(0, ss)), '-t', String(t), '-i', video, '-vn', '-af', 'volumedetect', '-f', 'null', '-']).match(/mean_volume:\s*(-?[\d.]+|-inf)/) || [])[1]);
  const antes = vol(dur - 1.6, 1.0), final = vol(dur - 0.15, 0.15);
  if (Number.isFinite(antes) && Number.isFinite(final) && final > antes - 6) errores.push(`La música se corta con el archivo: los últimos 0,15 s suenan a ${final} dB y el segundo anterior a ${antes} dB. Cierra con acento, resolución o fade ≥ 0,5 s (caída ≥ 6 dB).`);
}

salir(errores.length ? 1 : 0, errores, avisos, `${fmt} · ${fps.toFixed(2)} fps · ${dur.toFixed(2)} s · ${nPlanosMed} planos medidos · media ${mediaMed.toFixed(2)} s · modo ${modo.nombre}`);
