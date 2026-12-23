// Montage plan for styles that record material: which file goes in each shot of the technical script and when.
// Pure functions: the render (montaje.mjs) only executes what this plan decides.
import { parsearTablasMarkdown } from '../proceso-estilo.mjs';
import { tokenize } from '../medicion.mjs';

export const FPS = 25;
const sinAcentos = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const numero = (v) => { const limpio = String(v ?? '').replace(',', '.').replace(/[^\d.]/g, ''); if (!limpio) return null; const n = Number(limpio); return Number.isFinite(n) ? n : null; };
const columna = (columnas, prueba) => columnas.find((c) => prueba(sinAcentos(c)));
const alCuadro = (s) => Math.round(s * FPS) / FPS;

/** Audio source of a shot from its cell: 'escena' (sound recorded in the shot itself) or 'off' (voice-over, the default). */
export function origenAudio(texto) {
  const t = sinAcentos(texto);
  return t === 'escena' || t === 'sonido de escena' || t === 'directo' ? 'escena' : 'off';
}

/** Every row of the technical script is a shot: narrated ones carry the «quoted» words, silent ones carry none. */
export function planosDeGuionTecnico(md) {
  for (const tabla of parsearTablasMarkdown(md)) {
    const cNum = columna(tabla.columnas, (c) => c === '#' || c === 'plano' || c === 'n');
    const cT = columna(tabla.columnas, (c) => /^t\b|^t \(s\)|^inicio/.test(c));
    const cNarr = columna(tabla.columnas, (c) => /narracion|que digo/.test(c));
    if (!cNum || !cT || !cNarr) continue;
    const cDur = columna(tabla.columnas, (c) => /^dur/.test(c));
    const cEsc = columna(tabla.columnas, (c) => c === 'escena');
    const cFuente = columna(tabla.columnas, (c) => c === 'fuente');
    const cAccion = columna(tabla.columnas, (c) => /^accion/.test(c));
    const cMov = columna(tabla.columnas, (c) => /^movimiento/.test(c));
    const cTexto = columna(tabla.columnas, (c) => /^texto/.test(c));
    const cTrans = columna(tabla.columnas, (c) => /^transicion/.test(c));
    const cAudio = columna(tabla.columnas, (c) => /^(audio|sonido)/.test(c));
    const celda = (f, c) => (c ? String(f[c] || '').trim() : '');
    const planos = tabla.filas
      .map((f) => {
        const audio = cAudio ? origenAudio(f[cAudio]) : 'off';
        const dicho = [...String(f[cNarr] || '').matchAll(/«([^»]+)»/g)].map((m) => m[1].trim()).join(' ');
        return {
        numero: numero(f[cNum]),
        escena: cEsc ? String(f[cEsc] || '').trim() : '',
        t: numero(f[cT]),
        dur: cDur ? numero(f[cDur]) : null,
        fuente: cFuente ? String(f[cFuente] || '').trim() : '',
        accion: cAccion ? String(f[cAccion] || '').trim() : '',
        movimiento: celda(f, cMov),
        texto: celda(f, cTexto),
        transicion: celda(f, cTrans),
        audio,
        // Words said inside the shot itself are not voice-over: they are not narrated nor anchored to the voice.
        locucion: audio === 'escena' ? '' : dicho,
        ...(audio === 'escena' ? { dialogoEscena: dicho } : {})
        };
      })
      .filter((p) => Number.isInteger(p.numero) && p.t != null);
    if (planos.length) return planos;
  }
  return [];
}

/** material/indice.md: one row per file with the shots it covers ("18, 24"). */
export function materialDeIndice(md) {
  for (const tabla of parsearTablasMarkdown(md)) {
    const cArchivo = columna(tabla.columnas, (c) => c === 'archivo');
    const cPlanos = columna(tabla.columnas, (c) => /^planos?$/.test(c));
    if (!cArchivo || !cPlanos) continue;
    const cTipo = columna(tabla.columnas, (c) => c === 'tipo');
    const cToma = columna(tabla.columnas, (c) => /toma/.test(c));
    return tabla.filas
      .map((f) => ({
        archivo: String(f[cArchivo] || '').replace(/`/g, '').trim(),
        tipo: cTipo ? String(f[cTipo] || '').trim().toLowerCase() : '',
        toma: cToma ? String(f[cToma] || '').trim() : '',
        planos: String(f[cPlanos] || '').split(/[,;y\s]+/).map(Number).filter(Number.isInteger)
      }))
      .filter((m) => m.archivo && m.planos.length);
  }
  return [];
}

// What fills the frame best: the director's processed cutout, then the take, captures, generated shots, and a still last.
const PRIORIDAD = ['recorte', 'rodaje', 'captura', 'ia', '3d', 'digital', 'fondo'];
const rango = (tipo) => { const i = PRIORIDAD.findIndex((p) => sinAcentos(tipo).includes(p)); return i < 0 ? PRIORIDAD.length : i; };

/** A shot covered by a scene built in 2D (escena-digital/): it brings its own words, colours and timing. */
export const esDigital = (p) => sinAcentos(p?.tipo || '').includes('digital');

// A material file is a plain name inside material/: no folders, no way out of it.
const propio = (archivo) => !/[\\/]/.test(archivo) && archivo !== '..' && archivo !== '.';

/**
 * Picks the file for every shot. `existe(archivo)` says whether the file is in material/.
 * A processed cutout over a generated background is used only when the shot's own take was shot on a green screen
 * (`conCroma(archivo)`); otherwise the take keeps its real background.
 * Never leaves a gap: shots without a usable file are returned in `faltan` («plano 5: falta GR01.mp4»).
 */
export function asignarMaterial(planos, material, existe, { conCroma = () => false } = {}) {
  const asignados = [];
  const faltan = [];
  for (const plano of planos) {
    // The script decides the medium: a digital shot never falls back to a filmed screen, nor a filmed one to a scene.
    // A take retouched with Omni («rodaje retocado») goes before the take it comes from.
    const primero = (m) => (sinAcentos(plano.fuente || '').includes('digital') && esDigital(m) ? -1 : rango(m.tipo) - (/retoca/.test(sinAcentos(m.tipo)) ? 0.5 : 0));
    const candidatos = material.filter((m) => m.planos.includes(plano.numero)).sort((a, b) => primero(a) - primero(b));
    const toma = candidatos.find((m) => rango(m.tipo) === 1 && propio(m.archivo) && existe(m.archivo));
    const elegido = candidatos.find((m) => propio(m.archivo) && existe(m.archivo) && !(rango(m.tipo) === 0 && toma && !conCroma(toma.archivo)));
    if (elegido) asignados.push({ ...plano, archivo: elegido.archivo, tipo: elegido.tipo });
    else faltan.push(candidatos.length ? `plano ${plano.numero}: falta ${candidatos[0].archivo}` : `plano ${plano.numero}: sin material en material/indice.md`);
  }
  return { asignados, faltan };
}

function distancia(a, b) {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let previo = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, previo + (a[i - 1] === b[j - 1] ? 0 : 1)); previo = t; }
  }
  return d[b.length];
}
// A creator's voice drifts from the script («Quería» → «Creía»): close words count as the same word.
const parecida = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && distancia(a, b) <= (Math.min(a.length, b.length) >= 6 ? 2 : 1));

/**
 * Index where the spoken line of `texto` starts, from `desde`, or -1: two of its first four words heard in their
 * places (close spellings allowed), or its first word followed shortly by two more of them.
 */
function buscar(dichas, texto, desde) {
  const t = tokenize(texto).slice(0, 4);
  if (!t.length) return -1;
  const necesarias = Math.min(2, t.length);
  for (let i = desde; i < dichas.length; i++) {
    const enOrden = t.filter((w, j) => dichas[i + j] && parecida(dichas[i + j], w)).length;
    if (enOrden >= necesarias) return i;
    if (parecida(dichas[i], t[0]) && t.length > 2) {
      const cerca = dichas.slice(i + 1, i + 7);
      if (t.slice(1).filter((w) => cerca.some((d) => parecida(d, w))).length >= 2) return i;
    }
  }
  return -1;
}

/**
 * Real start and length of every shot over the voice. Narrated shots start on their first spoken word; the planned
 * timeline between those anchors is stretched linearly, so silent shots keep their planned share of each gap.
 */
export function cronometrar(planos, words, total) {
  if (planos.some((p) => p.audio === 'escena')) return cronometrarConEscena(planos, words, total);
  const dichas = words.map((w) => tokenize(w.text)[0] || '');
  const ultimo = planos.at(-1);
  const finPlan = Math.max((ultimo?.t ?? 0) + (ultimo?.dur ?? 0), ultimo?.t ?? 0) || 1;
  const anclas = [[0, 0]];
  let cursor = 0;
  let anclados = 0;
  const avisos = [];
  for (const p of planos) {
    if (!p.locucion) continue;
    const i = buscar(dichas, p.locucion, cursor);
    if (i < 0) { avisos.push(`plano ${p.numero}: no encontré «${p.locucion.slice(0, 40)}» en la voz`); continue; }
    cursor = i + tokenize(p.locucion).length;
    anclados++;
    const [x, y] = anclas.at(-1);
    if (p.t > x && words[i].start > y) anclas.push([p.t, words[i].start]);
  }
  const [xf, yf] = anclas.at(-1);
  if (finPlan > xf && total > yf) anclas.push([finPlan, total]);
  const real = (x) => {
    for (let k = 1; k < anclas.length; k++) {
      const [x0, y0] = anclas[k - 1];
      const [x1, y1] = anclas[k];
      if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
    return total;
  };
  const cuadro = 1 / FPS;
  const inicios = [];
  planos.forEach((p, i) => {
    const previo = inicios.at(-1);
    const deseado = i === 0 ? 0 : alCuadro(real(p.t));
    inicios.push(previo == null ? 0 : Math.max(deseado, previo + cuadro));
  });
  const fin = alCuadro(total);
  return {
    anclados,
    avisos,
    planos: planos.map((p, i) => {
      const inicio = Math.min(inicios[i], fin - (planos.length - i) * cuadro);
      const siguiente = i + 1 < planos.length ? Math.min(inicios[i + 1], fin - (planos.length - i - 1) * cuadro) : total;
      return { ...p, inicio, duracion: Math.max(cuadro, siguiente - inicio) };
    })
  };
}

/**
 * Length of a «sound of the scene» shot: the clip segment the director chose (`desde`/`hasta`), else its planned
 * `dur`, never longer than what is left of the clip after `desde` (`largo` 0 = still or unknown length).
 */
export function duracionEscena(plano, { largo = 0, desde = 0, hasta = null } = {}) {
  const inicio = Number.isFinite(Number(desde)) ? Math.max(0, Number(desde)) : 0;
  const elegido = Number.isFinite(Number(hasta)) && hasta !== null && Number(hasta) > inicio ? Number(hasta) - inicio : null;
  let d = elegido ?? (Number(plano.dur) > 0 ? Number(plano.dur) : 2);
  if (largo > 0) d = Math.min(d, Math.max(0, largo - inicio));
  return Math.max(1 / FPS, alCuadro(d));
}

/**
 * Timeline when some shots carry their own scene sound. Those shots last their own segment and are not anchored to
 * any word: the voice-over shots are timed as if the scene shots did not exist (so they keep their anchoring) and
 * every scene segment is then inserted where its script position falls in the voice, pushing the voice-over later.
 * `cortes` lists those insertions ({numero, en: voice-over second where the segment goes, dur}) for the sound bus
 * and for shifting the voice-over words onto the montage timeline.
 */
function cronometrarConEscena(planos, words, total) {
  const esc = (p) => p.audio === 'escena';
  const durEsc = (p) => alCuadro(Math.max(1 / FPS, Number(p.duracionEscena ?? p.dur) || 0));
  let quitado = 0;
  const voz = [];
  planos.forEach((p, i) => {
    if (esc(p)) { quitado += Number.isFinite(Number(p.dur)) && p.dur !== null ? Number(p.dur) : Math.max(0, (planos[i + 1]?.t ?? p.t) - p.t); return; }
    voz.push({ ...p, t: p.t - quitado });
  });
  const base = voz.length ? cronometrar(voz, words, total) : { anclados: 0, avisos: [], planos: [] };
  const medidos = new Map(base.planos.map((p) => [p.numero, p]));
  const finVoz = voz.length ? total : 0;
  let desp = 0;
  const cortes = [];
  const salida = planos.map((p, i) => {
    if (!esc(p)) { const m = medidos.get(p.numero); return { ...m, inicio: m.inicio + desp }; }
    const siguiente = planos.slice(i + 1).find((q) => !esc(q));
    const en = siguiente ? medidos.get(siguiente.numero).inicio : finVoz;
    const dur = durEsc(p);
    cortes.push({ numero: p.numero, en, dur });
    const inicio = en + desp;
    desp += dur;
    return { ...p, inicio, duracion: dur };
  });
  return { anclados: base.anclados, avisos: base.avisos, planos: salida, cortes, total: finVoz + desp };
}

/** Where a voice-over second lands on the montage timeline once the scene segments are inserted. */
export function desplazarVoz(t, cortes = []) {
  return t + cortes.reduce((s, c) => s + (t >= c.en - 0.021 ? c.dur : 0), 0);
}

const ENTRADA = 0.12; // the action starts a few frames after the cut

/**
 * In-point of every shot. `montaje` is the director's material/montaje.json ({planos: [{numero, desde}]}): it may
 * only move where a take starts, never swap or drop it. `largos` maps each file to its length (0 for stills).
 * Without a choice the take starts just after its first frames when it is long enough.
 */
export function aplicarTramos(planos, montaje, largos) {
  const avisos = [];
  const elegidos = new Map();
  for (const e of Array.isArray(montaje?.planos) ? montaje.planos : []) {
    if (!planos.some((p) => p.numero === e?.numero)) { avisos.push(`plano ${e?.numero}: no está en el guion técnico; ignoro su tramo`); continue; }
    if (Number.isFinite(Number(e.desde))) elegidos.set(e.numero, Number(e.desde));
  }
  return {
    avisos,
    planos: planos.map((p) => {
      const largo = Number(largos[p.archivo]) || 0;
      const maximo = Math.max(0, largo - p.duracion);
      if (!largo || esDigital(p)) return { ...p, desde: 0 };
      if (!elegidos.has(p.numero)) return { ...p, desde: largo > p.duracion + 0.2 ? ENTRADA : 0 };
      const pedido = elegidos.get(p.numero);
      const desde = Math.round(Math.min(Math.max(0, pedido), maximo) * 100) / 100;
      if (desde !== pedido) avisos.push(`plano ${p.numero}: el tramo pedido (${pedido} s) no cabe en ${p.archivo}; empieza en ${String(desde).replace('.', ',')} s`);
      return { ...p, desde };
    })
  };
}

export const PLANO_MINIMO = 0.45; // a burst shot of a real take needs ~11 frames to be recognised
export const NARRADO_MINIMO = 0.8; // a narrated shot gives time to a burst, but keeps at least this much

const conTitulo = (p) => /«[^»]+»/.test(p.texto || '');
const prescindible = (p) => !p.locucion && !conTitulo(p);

/**
 * Readable pace over the voice, keeping the shape of the edit. Inside each stretch that starts on a narrated shot
 * (whose start is anchored to its words), shots shorter than `minimo` (a hook burst planned at 0.2 s) grow to it,
 * and the time comes from the longer shots of the same stretch (a narrated shot keeps NARRADO_MINIMO). The stretch
 * keeps its start and end, so the next narrated shot still lands on its words. Only when a stretch cannot hold every
 * shot at `minimo` are silent shots without a title left out, last first.
 */
export function ritmoLegible(planos, { minimo = PLANO_MINIMO, narrado = NARRADO_MINIMO } = {}) {
  const avisos = [];
  const tramos = [];
  // A scene-sound shot keeps its own length: it is a stretch by itself and the shots after it start another one.
  let previoEscena = false;
  for (const p of planos) {
    const escena = p.audio === 'escena';
    if (!tramos.length || p.locucion || escena || previoEscena) tramos.push([]);
    tramos.at(-1).push({ ...p });
    previoEscena = escena;
  }
  const piso = (p) => (p.locucion ? narrado : minimo);
  const salida = [];
  for (let tramo of tramos) {
    if (tramo[0].audio === 'escena') { salida.push(...tramo); continue; }
    const inicio = tramo[0].inicio;
    const total = tramo.reduce((s, p) => s + p.duracion, 0);
    // Too many shots for the stretch even at the minimum: leave out silent ones until they fit.
    while (tramo.reduce((s, p) => s + piso(p), 0) > total + 1e-6) {
      const k = tramo.findLastIndex(prescindible);
      if (k < 0) break;
      const [fuera] = tramo.splice(k, 1);
      avisos.push(`plano ${fuera.numero} fuera del montaje: no cabe a un ritmo que se alcance a ver`);
    }
    const falta = tramo.reduce((s, p) => s + Math.max(0, minimo - p.duracion), 0);
    if (falta > 1e-6) {
      const sobra = tramo.reduce((s, p) => s + Math.max(0, p.duracion - Math.max(piso(p), minimo)), 0);
      const factor = sobra > 0 ? Math.min(1, falta / sobra) : 0;
      for (const p of tramo) {
        if (p.duracion < minimo) p.duracion = minimo;
        else p.duracion -= (p.duracion - Math.max(piso(p), minimo)) * factor;
      }
    }
    // Same total as before (dropped shots' time spread evenly), starts recomputed in order, snapped to frames.
    const suma = tramo.reduce((s, p) => s + p.duracion, 0);
    let t = inicio;
    tramo.forEach((p, i) => {
      const d = i === tramo.length - 1 ? inicio + total - t : alCuadro(p.duracion * (total / suma));
      p.inicio = t;
      p.duracion = d;
      t += d;
    });
    salida.push(...tramo);
  }
  return { planos: salida, avisos };
}
