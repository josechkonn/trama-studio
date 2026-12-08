// REA-VIDEO structured parameters: turns the analysis folder (breakdown.json) of a reference video into measured numbers
// and a kit proposal (see catalogo.mjs) that the style architect starts from, instead of reading prose only.
// Every proposed value cites the measurement behind it in `notas`. Missing fields are omitted, never invented.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { CATALOGO_KIT, validarKit } from './catalogo.mjs';

const SATURACION_TIPICA = 0.3; // mean HSV saturation of ordinary camera footage

const AUDIBLE_DB = -40; // SFX events quieter than this are stem leakage, not designed effects.

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const redondear = (v, d = 2) => (v === null ? null : Number(v.toFixed(d)));
const media = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const acotar = (v, spec) => Math.min(spec.max, Math.max(spec.min, v));
const rango = (h, ...ruta) => ruta.reduce((s, k) => s.campos?.[k] ?? s.parametros?.[k] ?? s, CATALOGO_KIT[h]);

function percentil(ordenados, p) {
  if (!ordenados.length) return null;
  const i = (ordenados.length - 1) * p;
  const lo = Math.floor(i);
  return ordenados[lo] + (ordenados[Math.ceil(i)] - ordenados[lo]) * (i - lo);
}

function leerBreakdown(outDir) {
  const ruta = join(String(outDir || ''), 'breakdown.json');
  if (!outDir || !existsSync(ruta)) return null;
  try { return JSON.parse(readFileSync(ruta, 'utf8')); } catch { return null; }
}

/** Mean saturation / black / highlight of the shot frames with ffmpeg signalstats (fallback when breakdown has no grade). */
function medirColorConFfmpeg(outDir, { ffmpeg = 'ffmpeg', runner } = {}) {
  const carpeta = join(outDir, 'shots');
  if (!existsSync(carpeta)) return null;
  const imagenes = readdirSync(carpeta).filter((n) => /^shot_\d+\.jpg$/.test(n)).sort();
  if (!imagenes.length) return null;
  const correr = runner || ((args) => spawnSync(ffmpeg, args, { encoding: 'utf8' }).stderr || '');
  const sat = []; const bajo = []; const alto = [];
  for (const img of imagenes) {
    const salida = String(correr(['-hide_banner', '-i', join(carpeta, img), '-vf', 'signalstats,metadata=print:file=-', '-f', 'null', '-']) || '');
    const leer = (k) => Number(salida.match(new RegExp(`lavfi\\.signalstats\\.${k}=([0-9.]+)`))?.[1]);
    const s = leer('SATAVG'); const l = leer('YLOW'); const h = leer('YHIGH');
    if (Number.isFinite(s)) sat.push(s / 100); // SATAVG ~ 0-100+ scale; kept as fraction for parity with breakdown
    if (Number.isFinite(l)) bajo.push(l / 255 * 100);
    if (Number.isFinite(h)) alto.push(h / 255 * 100);
  }
  if (!sat.length && !bajo.length && !alto.length) return null;
  return { saturacion: media(sat), negrosPct: media(bajo), lucesPct: media(alto), fuente: 'ffmpeg signalstats' };
}

/**
 * Measure a REA-VIDEO analysis folder. Never throws: a missing or unreadable breakdown.json gives an empty `medido`.
 * @returns {{ medido: object, kitPropuesto: object, notas: string[] }}
 */
export function parametrosDesdeReaVideo(outDir, { ffmpeg, runner } = {}) {
  const b = leerBreakdown(outDir);
  const vacio = { medido: {}, kitPropuesto: { version: 1, herramientas: {} }, notas: [] };
  if (!b || typeof b !== 'object') return vacio;
  const medido = {};
  const notas = [];
  const herramientas = {};

  const duracion = num(b.summary?.duration) ?? num(b.source?.duration) ?? num(b.audio?.duration);
  if (duracion !== null) medido.duracion = redondear(duracion);

  // Shots and rhythm
  const planos = (Array.isArray(b.shots) ? b.shots : []).filter((s) => num(s?.duration) !== null && s.duration > 0);
  if (planos.length) {
    const d = planos.map((s) => s.duration).sort((x, y) => x - y);
    medido.planos = planos.length;
    medido.duracionPlano = { mediana: redondear(percentil(d, 0.5)), p10: redondear(percentil(d, 0.1)), p90: redondear(percentil(d, 0.9)) };
    const total = duracion ?? d.reduce((s, x) => s + x, 0);
    medido.cortesPorSegundo = redondear((planos.length - 1) / total);
    const inicio = planos.filter((s) => num(s.start) !== null && s.start > 0 && s.start < 2).length;
    medido.gancho = { cortesEnPrimeros2s: inicio };
    const espec = rango('ritmo', 'planoMinimo');
    const minimo = redondear(acotar(medido.duracionPlano.p10, espec));
    herramientas.ritmo = { activo: true, planoMinimo: minimo };
    notas.push(`ritmo.planoMinimo=${minimo}: el 10 % de los planos más cortos dura ${medido.duracionPlano.p10} s (${planos.length} planos, mediana ${medido.duracionPlano.mediana} s).`);
  }

  // Transitions
  const tr = {};
  for (const s of planos) if (s.transition_in && s.transition_in !== 'start') tr[s.transition_in] = (tr[s.transition_in] || 0) + 1;
  const trResumen = num(b.summary?.transitions?.cut) !== null ? Object.fromEntries(Object.entries(b.summary.transitions).filter(([k]) => k !== 'start')) : tr;
  const nTr = Object.values(trResumen).reduce((s, x) => s + (num(x) ?? 0), 0);
  if (nTr > 0) {
    medido.transiciones = trResumen;
    const secos = num(trResumen.cut) ?? 0;
    const fraccionSecos = secos / nTr;
    const suaves = (num(trResumen.blur) ?? 0) + (num(trResumen.dissolve) ?? 0);
    herramientas.transiciones = {
      activo: true,
      alternarDesenfoque: suaves / nTr >= 0.1,
      flash: (num(trResumen.flash) ?? 0) > 0,
      barrido: (num(trResumen.wipe) ?? 0) > 0
    };
    notas.push(`transiciones: ${Math.round(fraccionSecos * 100)} % cortes secos de ${nTr} (${Object.entries(trResumen).map(([k, v]) => `${k} ${v}`).join(', ')}); alternarDesenfoque=${herramientas.transiciones.alternarDesenfoque}, flash=${herramientas.transiciones.flash}, barrido=${herramientas.transiciones.barrido}.`);
  }

  // Music
  const musica = b.audio?.music;
  if (musica && musica.present !== false) {
    const bpm = num(musica.tempo_bpm);
    const cobertura = num(musica.ratio);
    medido.musica = {};
    if (bpm !== null) medido.musica.bpm = redondear(bpm, 1);
    if (cobertura !== null) medido.musica.cobertura = redondear(cobertura);
    const cambio = Array.isArray(musica.section_changes) ? num(musica.section_changes[0]) : null;
    if (cambio !== null && duracion) medido.musica.cambioDeSeccion = { segundo: redondear(cambio), posicion: redondear(cambio / duracion) };
    if (bpm !== null) {
      const modo = bpm >= 100 ? 'pulso' : bpm >= 70 ? 'contemplativo' : 'contemplativo';
      const estilo = bpm >= 100 ? 'upbeat electronic' : 'calm ambient';
      const busqueda = `${estilo} ${Math.round(bpm)} bpm`;
      herramientas.musica = { activo: true, auto: true, busquedas: { [modo]: [busqueda] } };
      notas.push(`musica.busquedas.${modo}=«${busqueda}»: tempo medido ${redondear(bpm, 1)} BPM${cobertura !== null ? `, música cubre ${Math.round(cobertura * 100)} % del video` : ''}.`);
    }
    if (cambio !== null && duracion) notas.push(`música: cambio de sección en ${redondear(cambio)} s (${Math.round(cambio / duracion * 100)} % del video).`);
  }

  // Voice
  const voz = num(b.audio?.voice?.ratio);
  if (voz !== null) { medido.voz = { cobertura: redondear(voz) }; notas.push(`voz: cubre ${Math.round(voz * 100)} % del video.`); }

  // Sound effects
  const eventos = Array.isArray(b.audio?.sfx?.events) ? b.audio.sfx.events.filter((e) => num(e?.t) !== null) : [];
  if (eventos.length) {
    const audibles = eventos.filter((e) => (num(e.level_db) ?? 0) > AUDIBLE_DB);
    const tipos = {};
    for (const e of eventos) tipos[e.type || 'otro'] = (tipos[e.type || 'otro'] || 0) + 1;
    const dings = eventos.filter((e) => e.type === 'ding');
    const dingsEnCorte = dings.filter((e) => e.on?.type === 'cut');
    medido.sfx = {
      total: eventos.length,
      audibles: audibles.length,
      tipos,
      tiempos: eventos.map((e) => redondear(e.t))
    };
    const efectos = {};
    if (dings.length) efectos.ding = { activo: true };
    if (!audibles.length) efectos.whoosh = { activo: false };
    const sfx = { activo: audibles.length > 0 };
    if (Object.keys(efectos).length) sfx.efectos = efectos;
    herramientas.sfx = sfx;
    notas.push(`sfx.activo=${sfx.activo}: ${eventos.length} eventos detectados (${Object.entries(tipos).map(([k, v]) => `${k} ${v}`).join(', ')}), ${audibles.length} audibles sobre ${AUDIBLE_DB} dB${dings.length ? `; ${dings.length} ding(s), ${dingsEnCorte.length} sobre un corte` : ''}.`);
  }

  // Text on screen
  const cues = Array.isArray(b.packaging?.text_cues) ? b.packaging.text_cues : [];
  const pistas = planos.reduce((s, p) => s + (Array.isArray(p.text?.tracks) ? p.text.tracks.length : 0), 0);
  const durCues = cues.map((c) => (num(c?.t1) ?? 0) - (num(c?.t0) ?? 0)).filter((x) => x > 0).sort((x, y) => x - y);
  const porPalabra = durCues.length >= 3 && percentil(durCues, 0.5) < 0.8;
  medido.texto = { cues: cues.length, pistas, palabraPorPalabra: porPalabra };
  if (durCues.length) medido.texto.duracionMediana = redondear(percentil(durCues, 0.5));
  if (num(b.packaging?.stickers?.length)) medido.texto.stickers = b.packaging.stickers.length;
  if (porPalabra) {
    herramientas.subtitulos = { preset: 'cinetico-espacio' };
    notas.push(`subtitulos.preset=cinetico-espacio: ${cues.length} textos en pantalla con duración mediana ${medido.texto.duracionMediana} s (palabra por palabra).`);
  } else if (cues.length + pistas > 0) {
    herramientas.subtitulos = { preset: 'minimo' };
    notas.push(`subtitulos.preset=minimo: ${cues.length + pistas} textos en pantalla, no van palabra por palabra.`);
  } else {
    // REA-VIDEO without a vision model does not read on-screen text: absence of data is not absence of text.
    // No proposal; the architect looks at the frames and decides.
    medido.texto.sinDatos = true;
    const imagenes = ['storyboard.jpg', 'shots/'].map((r) => join(outDir, r)).filter((r) => existsSync(r));
    notas.push(`subtitulos: sin propuesta. REA-VIDEO no detectó texto en pantalla (sin modelo de visión no lo lee); mira ${imagenes.length ? imagenes.join(' y ') : 'los fotogramas de la referencia'} y decide si lleva subtítulos, dónde y de qué colores.`);
  }

  // Colour: breakdown grade per shot (percent scale for black/white), else ffmpeg on the shot frames
  const grados = planos.map((s) => s.aspects?.grade?.measured).filter((g) => g && num(g.sat) !== null);
  let color = null;
  if (grados.length) {
    color = {
      saturacion: media(grados.map((g) => g.sat)),
      negrosPct: media(grados.map((g) => num(g.black)).filter((x) => x !== null)),
      lucesPct: media(grados.map((g) => num(g.white)).filter((x) => x !== null)),
      fuente: 'breakdown.json (grade por plano)'
    };
  } else {
    try { color = medirColorConFfmpeg(outDir, { ffmpeg, runner }); } catch { color = null; }
  }
  if (color) {
    medido.color = { fuente: color.fuente };
    const cfg = { activo: true };
    if (color.saturacion !== null) {
      medido.color.saturacion = redondear(color.saturacion, 3);
      // The kit value multiplies the creator's footage: relate the reference's mean saturation to typical camera
      // footage (~0.30 mean HSV saturation), within 0.6–1.3 so it never turns grey or garish.
      cfg.saturacion = redondear(acotar(Math.min(1.3, Math.max(0.6, color.saturacion / SATURACION_TIPICA)), rango('color', 'saturacion')));
      notas.push(`color.saturacion=${cfg.saturacion}: saturación media medida ${medido.color.saturacion} (${color.fuente}) frente a ${SATURACION_TIPICA} de un video de cámara típico.`);
    }
    if (color.negrosPct !== null) {
      medido.color.negrosPct = redondear(color.negrosPct);
      cfg.levantarNegros = redondear(acotar(color.negrosPct / 100, rango('color', 'levantarNegros')), 3);
      notas.push(`color.levantarNegros=${cfg.levantarNegros}: nivel de negros medio ${medido.color.negrosPct} %.`);
    }
    if (color.lucesPct !== null) {
      medido.color.lucesPct = redondear(color.lucesPct);
      cfg.techoLuces = redondear(acotar(color.lucesPct / 100, rango('color', 'techoLuces')), 3);
      notas.push(`color.techoLuces=${cfg.techoLuces}: nivel de luces medio ${medido.color.lucesPct} %.`);
    }
    if (Object.keys(cfg).length > 1) herramientas.color = cfg;
  }

  const kitPropuesto = { version: 1, herramientas };
  // Safety net: a proposal that does not validate is dropped tool by tool rather than handed to the architect.
  for (const h of Object.keys(herramientas)) {
    if (!validarKit({ version: 1, herramientas: { [h]: herramientas[h] } }).valido) {
      delete herramientas[h];
      notas.push(`${h}: la propuesta no pasó la validación del kit y se descartó.`);
    }
  }
  return { medido, kitPropuesto, notas };
}

/** Spanish block for the architect prompt: the measurements and the proposed kit. */
export function resumenParametrosParaArquitecto(parametros) {
  const { medido = {}, kitPropuesto, notas = [] } = parametros || {};
  if (!Object.keys(medido).length) return '';
  const l = [];
  l.push('MEDIDO EN LA REFERENCIA (números del análisis, no opiniones):');
  if (medido.duracion !== undefined) l.push(`- Duración: ${medido.duracion} s.`);
  if (medido.planos) l.push(`- Planos: ${medido.planos}; duración mediana ${medido.duracionPlano.mediana} s (p10 ${medido.duracionPlano.p10} s, p90 ${medido.duracionPlano.p90} s); ${medido.cortesPorSegundo} cortes por segundo; ${medido.gancho.cortesEnPrimeros2s} cortes en los primeros 2 s.`);
  if (medido.transiciones) l.push(`- Transiciones: ${Object.entries(medido.transiciones).map(([k, v]) => `${k} ${v}`).join(', ')}.`);
  if (medido.musica) {
    const m = medido.musica;
    l.push(`- Música: ${m.bpm !== undefined ? `${m.bpm} BPM` : 'tempo desconocido'}${m.cobertura !== undefined ? `, cubre ${Math.round(m.cobertura * 100)} % del video` : ''}${m.cambioDeSeccion ? `, cambio de sección en ${m.cambioDeSeccion.segundo} s (${Math.round(m.cambioDeSeccion.posicion * 100)} %)` : ''}.`);
  }
  if (medido.voz) l.push(`- Voz: cubre ${Math.round(medido.voz.cobertura * 100)} % del video.`);
  if (medido.sfx) l.push(`- Efectos de sonido: ${medido.sfx.total} detectados, ${medido.sfx.audibles} audibles (${Object.entries(medido.sfx.tipos).map(([k, v]) => `${k} ${v}`).join(', ')}) en ${medido.sfx.tiempos.join(', ')} s.`);
  if (medido.texto) l.push(`- Texto en pantalla: ${medido.texto.cues} textos${medido.texto.palabraPorPalabra ? ', palabra por palabra' : ''}${medido.texto.stickers ? `, ${medido.texto.stickers} stickers` : ''}.`);
  if (medido.color) l.push(`- Color (${medido.color.fuente}): saturación ${medido.color.saturacion ?? '?'}, negros ${medido.color.negrosPct ?? '?'} %, luces ${medido.color.lucesPct ?? '?'} %.`);
  l.push('', 'KIT PROPUESTO (derivado de esas medidas; cada valor cita su medida):');
  l.push('```json', JSON.stringify(kitPropuesto, null, 2), '```');
  if (notas.length) l.push('', 'Por qué cada valor:', ...notas.map((n) => `- ${n}`));
  l.push('', 'Regla: puedes ajustar el kit para la identidad del estilo, pero conserva los números medidos salvo que expliques por qué te apartas de ellos.');
  return l.join('\n');
}
