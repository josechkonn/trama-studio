// Finish layer of the material montage (cine-director): colour grade, transitions between takes, in-shot effects,
// kinetic subtitles and the sound events they trigger. Pure functions; montaje.mjs runs what they return.
// Numbers measured on the creator's reference (talking-head reel, 27 s, 22 shots): muted saturation, lifted blacks,
// soft highlights, defocus/flash transitions of 3–4 frames, words placed in the free space around the subject with
// mixed sizes, accent keywords, stacked lines, boxed labels and contrast words.
import { parsearTablasMarkdown } from '../proceso-estilo.mjs';
import { FPS } from './plan.mjs';
import { kitPorDefecto } from '../kit/catalogo.mjs';

// Every constant below is the default of a kit tool (kit/catalogo.mjs); each function takes that tool's `config`
// (partial is fine) and falls back to today's values, so callers that pass nothing get the original behaviour.
const POR_DEFECTO = kitPorDefecto();
export const cfg = (herramienta, config) => {
  const base = POR_DEFECTO[herramienta];
  const unir = (a, b) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v && typeof v === 'object' && !Array.isArray(v) ? unir(v, b?.[k] || {}) : b?.[k] !== undefined ? b[k] : v]));
  return unir(base, config || {});
};
// ASS colours are BGR: #RRGGBB → &HBBGGRR&.
const aAss = (hex) => `&H${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}&`.toUpperCase();

export const sinAcentos = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const r3 = (v) => Math.round(v * 1000) / 1000;

/** A take whose framing does not move, so one sampled silhouette can safely occlude the words for the whole shot.
 *
 * Silence or «en mano quiet» is not evidence: the shot must name an explicitly locked framing (`plano fijo`,
 * `trípode`, `static locked`…) or be a true still, and no in-shot transform (push-in, snap) may move the framing.
 * Without frame tracking this is the only honest basis for a whole-shot mask.
 */
const MOVIMIENTO_ESTATICO = /\b(fij[oa]s?|estatic[oa]s?|tripode|lock(?:ed)?|still)\b/;
const MOVIMIENTO_VIVO = /mano|hand|paneo|\bpan\b|dolly|zoom|push|pull|whip|travel|orbita|barrido|seguim/;
export function esTomaEstatica(movimiento = '', { imagen = false, transforma = false } = {}) {
  if (transforma) return false;
  if (imagen) return true;
  const mov = sinAcentos(movimiento);
  return MOVIMIENTO_ESTATICO.test(mov) && !MOVIMIENTO_VIVO.test(mov);
}

// ───────────────────────── Colour ─────────────────────────

/** color.md: one row per scene with its K, three HEX and contrast. Map escena → { k, colores, contraste }. */
export function paletasDeColor(md) {
  const paletas = new Map();
  for (const tabla of parsearTablasMarkdown(md)) {
    const cEsc = tabla.columnas.find((c) => sinAcentos(c) === 'escena');
    const cK = tabla.columnas.find((c) => sinAcentos(c) === 'k');
    if (!cEsc || !cK) continue;
    const cCol = tabla.columnas.find((c) => sinAcentos(c) === 'colores');
    const cCon = tabla.columnas.find((c) => sinAcentos(c) === 'contraste');
    for (const f of tabla.filas) {
      const escena = String(f[cEsc] || '').trim();
      const k = Number(String(f[cK] || '').replace(/[^\d]/g, ''));
      if (!escena) continue;
      paletas.set(escena, {
        k: Number.isFinite(k) && k >= 1000 && k <= 40000 ? k : null,
        colores: cCol ? String(f[cCol] || '').match(/#[0-9a-f]{6}/gi) || [] : [],
        contraste: cCon ? sinAcentos(f[cCon]) : ''
      });
    }
    if (paletas.size) return paletas;
  }
  return paletas;
}

/**
 * Per-shot grade: the reference's filmic base (lifted blacks, rolled-off highlights, muted saturation, cool shadows
 * and warm highlights) plus the scene's temperature and contrast from the colour script.
 */
export function filtroColor(paleta = null, config = {}) {
  const c = cfg('color', config);
  if (!c.activo) return [];
  // color.md raises or lowers the base contrast by scene (default 1.03 → 1.08 / 0.97).
  const contraste = r3(/alto/.test(paleta?.contraste || '') ? c.contraste + 0.05 : /bajo/.test(paleta?.contraste || '') ? c.contraste - 0.06 : c.contraste);
  const filtros = [
    `curves=all='0/${c.levantarNegros} 0.25/0.23 0.75/0.75 1/${c.techoLuces}'`,
    `eq=contrast=${contraste}:saturation=${c.saturacion}`,
    'colorbalance=rs=-0.03:gs=0.012:bs=0.02:rh=0.035:gh=0.01:bh=-0.03'
  ];
  if (c.temperaturaEscena && paleta?.k && paleta.k !== 6500) filtros.push(`colortemperature=temperature=${paleta.k}:mix=${c.mezclaTemperatura}`);
  return filtros;
}

/** Textures over the joined video: soft halation on the highlights, vignette and fine grain. */
export function filtroTexturas(config = {}) {
  const c = cfg('color', config);
  if (!c.activo) return 'null';
  const partes = [];
  // The screen blend runs in RGB: on YUV it would screen the chroma planes too and tint everything magenta.
  if (c.halacion > 0) partes.push(`format=gbrp,split[base][brillo];[brillo]curves=all='0/0 0.7/0 1/1',gblur=sigma=24[halo];[base][halo]blend=all_mode=screen:all_opacity=${c.halacion},format=yuv420p`);
  if (c.vineta) partes.push('vignette=angle=PI/5.5');
  if (c.grano > 0) partes.push(`noise=alls=${c.grano}:allf=t`);
  return partes.length ? partes.join(',') : 'null';
}

// ───────────────────────── Transitions and in-shot effects ─────────────────────────


/** Kind of every cut (index i = cut between shot i-1 and shot i; index 0 is null). */
export function transicionesDe(planos, config = {}) {
  const c = cfg('transiciones', config);
  return planos.map((p, i) => {
    if (i === 0) return null;
    if (!c.activo) return 'corte';
    const previo = planos[i - 1];
    const pedido = sinAcentos(previo.transicion);
    if (/smash|flash|golpe|blanco/.test(pedido)) return c.flash ? 'flash' : 'corte';
    if (/whip|latigo/.test(pedido)) return c.barrido ? 'barrido' : 'corte';
    if (/desenfoque|fundido|disolv|barrido/.test(pedido)) return 'desenfoque';
    if (/beat|seco/.test(pedido)) return 'corte';
    if (!c.alternarDesenfoque) return 'corte';
    const largos = previo.duracion >= 0.6 && p.duracion >= 0.6;
    if (!largos) return 'corte';
    if (previo.escena && p.escena && previo.escena !== p.escena) return 'desenfoque';
    return i % 2 === 0 ? 'desenfoque' : 'corte';
  });
}

const SIGMAS = [18, 9, 3, 2, 1, 1];
const RADIOS = [48, 28, 12, 8, 4, 2];

/**
 * Filters of one shot (after framing and padding): blur or flash on its first and last frames when the cut asks
 * for it, and a slow push-in on held shots. `entrada`/`salida` are the kinds of the cut before and after it.
 */
export function filtroPlano({ duracion, entrada = null, salida = null, movimiento = '', imagen = false, ancho, alto, config = {} }) {
  const c = cfg('transiciones', config);
  const cuadros = Math.max(1, Math.round(duracion * FPS));
  const n = Math.max(0, Math.min(c.fotogramas, Math.floor(cuadros / 3)));
  const filtros = [];
  const mov = sinAcentos(movimiento);
  const esFijoOMano = /fij|estatic|mano|paneo|quiet/.test(mov);
  const esPullOut = /pull|alej|zoom out|retroces/.test(mov);
  const esPushIn = /push|acerc|dolly|zoom in|empuje/.test(mov);
  const empuje = esPushIn || esPullOut ? c.empuje.narrado : esFijoOMano ? 0 : imagen ? c.empuje.imagen : duracion >= 1.6 ? c.empuje.largo : 0;
  const snapIn = duracion >= 0.45 && (entrada === 'barrido' || (entrada === 'flash' && c.fotogramas >= 4)) ? 0.08 : 0;
  const snapOut = duracion >= 0.45 && (salida === 'barrido' || (salida === 'flash' && c.fotogramas >= 4)) ? 0.07 : 0;
  if (empuje || snapIn || snapOut) {
    const durS = duracion.toFixed(3);
    const partes = ['1'];
    if (empuje) partes.push(esPullOut ? `${empuje}*(1-t/${durS})` : `${empuje}*t/${durS}`);
    if (snapIn) partes.push(`${snapIn}*max(0\\,1-t/0.24)`);
    if (snapOut) partes.push(`${snapOut}*max(0\\,(t-${Math.max(0.05, duracion - 0.2).toFixed(3)})/0.20)`);
    const z = `(${partes.join('+')})`;
    filtros.push(`scale=w='trunc(iw*${z}/2)*2':h='trunc(ih*${z}/2)*2':eval=frame`, `crop=${ancho}:${alto}`);
  }
  const ang = Math.round((duracion * 100) % 2) ? 0 : 35;
  const borde = (tipo, cuadro, k) => {
    if (tipo === 'desenfoque') return [`gblur=sigma=${SIGMAS[k]}:enable='eq(n,${cuadro})'`];
    if (tipo === 'barrido') return [`dblur=angle=${ang}:radius=${RADIOS[k]}:enable='eq(n,${cuadro})'`];
    if (tipo === 'flash' && k < 2) return [
      `eq=brightness=${k === 0 ? 0.45 : 0.18}:contrast=0.85:enable='eq(n,${cuadro})'`,
      `gblur=sigma=${k === 0 ? 14 : 5}:enable='eq(n,${cuadro})'`,
      ...(k === 0 ? [`dblur=angle=25:radius=18:enable='eq(n,${cuadro})'`] : [])
    ];
    return [];
  };
  for (let k = 0; k < n; k++) {
    filtros.push(...borde(entrada, k, k));
    filtros.push(...borde(salida, cuadros - 1 - k, k));
  }
  return filtros;
}

// ───────────────────────── Kinetic subtitles ─────────────────────────

const CONECTORES = new Set('a al como con de del e el en entre es esa ese eso esta este esto ha la las le les lo los me mi mis o para pero por que se si su sus te tu un una uno unos unas y ya yo hay muy mas fue era son'.split(' '));
const NEGACIONES = new Set(['sin', 'no', 'nunca', 'nadie', 'nada', 'jamas', 'ni']);
const limpia = (t) => sinAcentos(t).replace(/[^\p{L}\p{N}]/gu, '');

/** What a word is in the layout: connector (small), negation (contrast), number or keyword (big), or normal. */
export function claseDePalabra(texto) {
  const w = limpia(texto);
  if (/\d/.test(texto)) return 'numero';
  if (NEGACIONES.has(w)) return 'negacion';
  if (CONECTORES.has(w) || w.length <= 2) return 'conector';
  return 'normal';
}

export const FRASE_MINIMA = 0.8; // seconds a phrase stays on screen, even when it is said faster

/**
 * Groups the spoken words into on-screen phrases. First into sentences (. ; : ? ! or a pause over 0.6 s), then
 * each sentence into even chunks of up to 4 words, never ending a chunk on a connector («para», «de», «en»): it
 * moves to the next chunk. Cuts do not split a phrase. Each phrase stays at least FRASE_MINIMA seconds, or until the
 * next one starts. `plano` is the shot where it starts.
 */
export function frasesDe(words, planos = [], config = {}) {
  const c = cfg('subtitulos', config);
  const planoEn = (t) => { let i = 0; planos.forEach((p, k) => { if (t >= p.inicio - 0.02) i = k; }); return i; };
  const oraciones = [];
  let actual = null;
  for (const w of words) {
    const crudo = String(w.text || '').trim();
    if (!crudo) continue;
    const inicio = Number(w.start) || 0;
    const fin = Number(w.end) > inicio ? Number(w.end) : inicio + 0.25;
    const previa = actual?.at(-1);
    if (!actual || previa.cierra || inicio - previa.fin > 0.6) { actual = []; oraciones.push(actual); }
    actual.push({ texto: crudo.replace(/[.,;:…]+$/, ''), inicio, fin, cierra: /[.;:?!…]$/.test(crudo), coma: /,$/.test(crudo) });
  }
  const trozos = [];
  for (const oracion of oraciones) {
    const n = oracion.length;
    let trozo = [];
    let hechas = 0;
    oracion.forEach((w, i) => {
      trozo.push(w);
      // Even chunks over what is left of the sentence, so no single word is left alone at the end.
      const quedan = n - hechas;
      const meta = Math.ceil(quedan / Math.ceil(quedan / c.maxPalabras));
      // A comma closes a chunk of 2 or more words; otherwise the chunk closes when full.
      const lleno = i < n - 1 && (trozo.length >= meta || (w.coma && trozo.length >= 2));
      if (!lleno) return;
      // Trailing connectors go with the words they introduce (a chunk of connectors only stays as it is).
      let corte = trozo.length;
      if (!w.coma) while (corte > 1 && claseDePalabra(trozo[corte - 1].texto) === 'conector') corte--;
      if (trozo.slice(0, corte).every((p) => claseDePalabra(p.texto) === 'conector')) corte = trozo.length;
      trozos.push(trozo.slice(0, corte));
      hechas += corte;
      trozo = trozo.slice(corte);
    });
    if (trozo.length) trozos.push(trozo);
  }
  return trozos.map((palabras, i) => {
    const siguiente = trozos[i + 1]?.[0].inicio ?? Infinity;
    const inicio = palabras[0].inicio;
    const fin = Math.max(palabras.at(-1).fin + 0.35, inicio + c.fraseMinima);
    return { plano: planoEn(inicio), palabras: palabras.map(({ texto, inicio: a, fin: b }) => ({ texto, inicio: a, fin: b })), inicio, fin: r3(Math.min(fin, siguiente)), final: Boolean(palabras.at(-1).cierra) };
  });
}

// ───────────────────────── Where the words go ─────────────────────────
// As in the creator's reference, the words live in the free space of each shot: beside the head when the person is
// centred, stacked in the empty side when the subject is off-centre, big over the scene when the subject is small or
// absent. `analisis` comes from espacio-texto.py (subject box, head box and coverage, as fractions of the frame).

const ANCHO_LETRA = 0.54; // average advance of Poppins bold with tight tracking, in em
// Colours (ASS is BGR), fonts and size tiers (fractions of the frame's short side) come from the subtitles config.
export const COLOR_DE = (c) => ({ blanco: aAss(c.colores.base), acento: aAss(c.colores.acento), rojo: aAss(c.colores.negacion), negro: aAss(c.colores.cajaOscura) });
const INTERLINEA = 0.52;

export const ms = (s) => Math.max(0, Math.round(s * 1000));
export const tiempoAss = (s) => {
  const cs = Math.max(0, Math.round(s * 100));
  const h = Math.floor(cs / 360000), m = Math.floor((cs % 360000) / 6000), seg = Math.floor((cs % 6000) / 100), c = cs % 100;
  return `${h}:${String(m).padStart(2, '0')}:${String(seg).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
};
export const escapar = (t) => String(t).replace(/[{}\\]/g, '');
export const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

/** The keyword of a phrase: a number first, else the longest non-connector word (≥ 5 letters); -1 if none. */
export function claveDeFrase(frase) {
  const i = frase.palabras.findIndex((w) => claseDePalabra(w.texto) === 'numero');
  if (i >= 0) return i;
  let mejor = -1;
  frase.palabras.forEach((w, k) => {
    if (claseDePalabra(w.texto) !== 'normal' || limpia(w.texto).length < 5) return;
    if (mejor < 0 || limpia(w.texto).length > limpia(frase.palabras[mejor].texto).length) mejor = k;
  });
  return mejor;
}

/**
 * How the text sits in one shot, from what is on screen:
 *  - lados: the person is centred and leaves room on both sides of the head → words split left and right of it;
 *  - lateral: the subject is off-centre → the words stack in the empty side, at head height;
 *  - abierto: the subject is small in the frame → big words over the emptier half;
 *  - libre: no clear subject (a screen, a texture) → big words in the centre;
 *  - abajo: the subject fills the frame → words in the lower band.
 * Boxes are fractions of the frame: { modo, cajas: [{x0, y0, x1, y1, alinear}] }.
 */
export function composicionDePlano(analisis, formato = 'horizontal', { estable = false } = {}) {
  const vertical = formato === 'vertical';
  const abajo = { modo: 'abajo', cajas: [{ x0: 0.08, y0: vertical ? 0.6 : 0.62, x1: 0.92, y1: vertical ? 0.78 : 0.9, alinear: 'centro' }] };
  // Without an analysis (segmentation unavailable) the lower band is the safe place: it never covers a face.
  if (!analisis || analisis.error) return { ...abajo, silueta: null, estable, sujeto: null };
  if (!analisis.caja || analisis.cobertura < 0.005) {
    return { modo: 'libre', cajas: [{ x0: 0.1, y0: 0.3, x1: 0.9, y1: 0.72, alinear: 'centro' }], silueta: null, estable, sujeto: null };
  }
  const [x0, y0, x1, y1] = analisis.caja;
  const [hx0, hy0, hx1, hy1] = analisis.cabeza || analisis.caja;
  const cx = analisis.centro?.[0] ?? (x0 + x1) / 2;
  const cy = analisis.centro?.[1] ?? (y0 + y1) / 2;
  const sujeto = { cx, cy, caja: [x0, y0, x1, y1] };
  const silueta = Array.isArray(analisis.silueta) && analisis.silueta.length ? analisis.silueta : null;
  let r;
  if (analisis.cobertura < 0.15 && y1 - y0 < 0.55) {
    // Small subject: the big words go over the half that is empty.
    r = cy > 0.5
      ? { modo: 'abierto', cajas: [{ x0: 0.1, y0: 0.1, x1: 0.9, y1: limitar(y0 - 0.02, 0.3, 0.5), alinear: 'centro' }] }
      : { modo: 'abierto', cajas: [{ x0: 0.1, y0: limitar(y1 + 0.02, 0.5, 0.7), x1: 0.9, y1: 0.9, alinear: 'centro' }] };
  } else {
    // Eye height: a little below the middle of the head box (which starts at the hair).
    const yCabeza = limitar(hy0 + (hy1 - hy0) * 0.6, 0.3, 0.62);
    const banda = (alto) => [limitar(yCabeza - alto / 2, 0.06, 0.9 - alto), limitar(yCabeza - alto / 2, 0.06, 0.9 - alto) + alto];
    const izq = hx0 - 0.05, der = 1 - hx1 - 0.05;
    if (cx > 0.36 && cx < 0.64 && izq >= 0.16 && der >= 0.16) {
      const [b0, b1] = banda(0.36);
      r = { modo: 'lados', cajas: [{ x0: 0.04, y0: b0, x1: hx0 - 0.03, y1: b1, alinear: 'derecha' }, { x0: hx1 + 0.03, y0: b0, x1: 0.96, y1: b1, alinear: 'izquierda' }] };
    } else {
      const libreIzq = x0, libreDer = 1 - x1;
      const [b0, b1] = banda(0.5);
      if (Math.max(libreIzq, libreDer) >= 0.28) {
        r = libreIzq > libreDer
          ? { modo: 'lateral', cajas: [{ x0: 0.05, y0: b0, x1: x0 - 0.03, y1: b1, alinear: 'centro' }] }
          : { modo: 'lateral', cajas: [{ x0: x1 + 0.03, y0: b0, x1: 0.95, y1: b1, alinear: 'centro' }] };
      } else if (Math.max(izq, der) >= 0.2) {
        r = izq > der
          ? { modo: 'lateral', cajas: [{ x0: 0.04, y0: b0, x1: hx0 - 0.03, y1: b1, alinear: 'centro' }] }
          : { modo: 'lateral', cajas: [{ x0: hx1 + 0.03, y0: b0, x1: 0.96, y1: b1, alinear: 'centro' }] };
      } else {
        r = abajo;
      }
    }
  }
  return { ...r, silueta, estable, sujeto };
}

/**
 * The look of a phrase: its words in reading order, grouped in lines, each line with a size tier, colour and font.
 * The keyword (a number, else the longest word) is the big accent line; negations go red in black italic capitals;
 * a sentence that closes on its keyword gets it as a label (dark box or accent box, alternating).
 */
export function estiloDeFrase(frase, indice, modo, config = {}) {
  const c = cfg('subtitulos', config);
  const COLOR = COLOR_DE(c);
  const FUENTE = c.fuentes;
  const k = claveDeFrase(frase);
  const clases = frase.palabras.map((w) => claseDePalabra(w.texto));
  const contraste = clases.includes('negacion') && frase.palabras.length <= 3;
  const grande = modo === 'abierto' || modo === 'libre';
  const etiqueta = c.etiquetas && k >= 0 && k === frase.palabras.length - 1 && frase.final && clases[k] !== 'numero' && (modo === 'lateral' || modo === 'libre' || modo === 'abajo');
  const lineas = [];
  const grupo = (palabras) => { if (palabras.length) lineas.push({ palabras, tipo: 'linea' }); };
  if (k < 0 || contraste) grupo(frase.palabras);
  else {
    grupo(frase.palabras.slice(0, k));
    lineas.push({ palabras: [frase.palabras[k]], tipo: 'clave' });
    grupo(frase.palabras.slice(k + 1));
  }
  return lineas.map((l) => {
    const soloConectores = l.palabras.every((w) => claseDePalabra(w.texto) === 'conector');
    if (contraste) return { ...l, tier: 'grande', fuente: FUENTE.contraste, mayus: true, colores: l.palabras.map((w) => (claseDePalabra(w.texto) === 'negacion' ? COLOR.rojo : COLOR.blanco)) };
    if (l.tipo === 'clave') {
      const numero = claseDePalabra(l.palabras[0].texto) === 'numero';
      if (etiqueta) return { ...l, tier: 'medio', fuente: FUENTE.fuerte, caja: indice % 2 ? 'acento' : 'oscura' };
      return { ...l, tier: numero || grande ? 'gigante' : 'grande', fuente: FUENTE.fuerte, color: COLOR.acento };
    }
    return { ...l, tier: grande ? (soloConectores ? 'medio' : 'grande') : soloConectores ? 'pequeno' : 'medio', fuente: FUENTE.media, color: COLOR.blanco };
  });
}

export function anchoInk(l, tam) {
  const txt = l.palabras.map((w) => (l.mayus ? w.texto.toUpperCase() : w.texto)).join(' ');
  let sum = 0;
  for (const ch of txt) {
    if (ch === ' ') sum += 0.26;
    else if ('iljtrf.,!¡:;'.includes(ch)) sum += 0.32;
    else if ('mwMW'.includes(ch)) sum += 0.64;
    else if (ch >= 'A' && ch <= 'Z') sum += 0.54;
    else sum += 0.46;
  }
  return sum * tam;
}

export function cajaSeleccion({ x, y, an, w, h, desde, hasta, inicio, color, capa = 0, nombre = '' }) {
  const cx = an === 4 ? x + w / 2 - h * 0.14 : an === 6 ? x - w / 2 + h * 0.14 : x;
  const cy = y;
  const g = Math.max(2, Math.round(h * 0.024));
  const r = Math.max(3, Math.round(h * 0.048));
  const seg = 9;
  const paso = 17;
  const rects = [];
  const box = (x0, y0, x1, y1) => `m ${Math.round(x0)} ${Math.round(y0)} l ${Math.round(x1)} ${Math.round(y0)} ${Math.round(x1)} ${Math.round(y1)} ${Math.round(x0)} ${Math.round(y1)}`;
  for (let px = r; px < w - r; px += paso) {
    const px2 = Math.min(w - r, px + seg);
    rects.push(box(px, -g / 2, px2, g / 2), box(px, h - g / 2, px2, h + g / 2));
  }
  for (let py = r; py < h - r; py += paso) {
    const py2 = Math.min(h - r, py + seg);
    rects.push(box(-g / 2, py, g / 2, py2), box(w - g / 2, py, w + g / 2, py2));
  }
  for (const [qx, qy] of [[0, 0], [w, 0], [w, h], [0, h]]) {
    rects.push(box(qx - r, qy - r, qx + r, qy + r));
  }
  const o = ms(inicio - desde);
  return `Dialogue: ${capa},${tiempoAss(desde)},${tiempoAss(hasta)},Base,${nombre},0,0,0,,{\\an5\\pos(${Math.round(cx)},${Math.round(cy)})\\bord0\\c${color}\\alpha&HFF&\\fscx30\\fscy30\\t(${o},${o + 110},\\alpha&H00&\\fscx106\\fscy106)\\t(${o + 110},${o + 190},\\fscx100\\fscy100)\\fad(0,90)\\p1}${rects.join(' ')}{\\p0}`;
}

/**
 * One line of words revealed one by one. Two layers: a soft blurred shadow (layer 0) and the crisp text (layer 1)
 * whose words enter from blur to sharp on their spoken frame. `an` is the ASS anchor (4 left, 5 centre, 6 right).
 */
export function linea({ palabras, desde, hasta, x, y, an, tam, fuente, color, extra = '', colores = null, mayus = false, caja = null, capa = 0, subir = false, nombre = '', c }) {
  const COLOR = COLOR_DE(c);
  color = color || COLOR.blanco;
  const seco = c.entrada === 'corte';
  const mixto = !mayus && !caja && palabras.length > 1;
  const texto = (capa) => palabras.map((w, i) => {
    const o = ms(w.inicio - desde);
    const pal = escapar(mayus ? w.texto.toUpperCase() : w.texto);
    const propio = capa === 1 && colores?.[i] ? `\\c${colores[i]}` : '';
    const peso = mixto && claseDePalabra(w.texto) === 'conector' ? `\\fnPoppins Regular\\fs${Math.round(tam * 0.74)}` : '';
    if (seco) return capa === 0 ? `{${peso}\\alpha&HFF&\\t(${o},${o + 1},\\alpha&H60&)}${pal}` : `{${peso}${propio}\\alpha&HFF&\\t(${o},${o + 1},\\alpha&H00&)}${pal}`;
    if (c.parpadeoWord && capa === 1) {
      return `{${peso}${propio}\\bord2\\3c${color}\\1a&HC0&\\alpha&HFF&\\t(${o},${o + 35},\\alpha&H15&)\\t(${o + 35},${o + 70},\\alpha&HD0&)\\t(${o + 70},${o + 115},\\alpha&H00&\\1a&H00&\\bord0)\\t(${o + 115},${o + 150},\\alpha&HB5&)\\t(${o + 150},${o + 195},\\alpha&H00&)}${pal}`;
    }
    return capa === 0
      ? `{${peso}\\alpha&HFF&\\t(${o},${o + 140},\\alpha&H60&)}${pal}`
      : `{${peso}${propio}\\alpha&HFF&\\blur14\\t(${o},${o + 140},\\alpha&H00&\\blur0)}${pal}`;
  }).join(' ');
  const base = `\\an${an}\\fn${fuente}\\fs${tam}\\fsp${-Math.round(tam * 0.04)}\\fad(0,90)`;
  if (caja) {
    // A label: text on a filled box, slightly tilted (reference: «ventana», «ESTILO»). No separate shadow.
    const fondo = caja === 'acento' ? COLOR.acento : COLOR.negro;
    const tinta = caja === 'acento' ? COLOR.negro : COLOR.blanco;
    return [`Dialogue: ${capa + 1},${tiempoAss(desde)},${tiempoAss(hasta)},Caja,${nombre},0,0,0,,{${base}\\pos(${Math.round(x)},${Math.round(y)})\\bord${Math.round(tam * 0.16)}\\3c${fondo}\\c${tinta}\\frz${caja === 'acento' ? 2 : -3}${extra}}${texto(1)}`];
  }
  const sombra = Math.max(3, Math.round(tam * 0.04));
  const o0 = ms(palabras[0].inicio - desde);
  const dy = Math.round(tam * 0.42);
  const posTag = (dx, dyy) => subir && !seco
    ? `\\move(${Math.round(x + dx)},${Math.round(y + dyy + dy)},${Math.round(x + dx)},${Math.round(y + dyy)},${o0},${o0 + 180})\\clip(${Math.round(x - tam * 12)},${Math.round(y - tam * 0.56)},${Math.round(x + tam * 12)},${Math.round(y + tam * 0.56)})`
    : `\\pos(${Math.round(x + dx)},${Math.round(y + dyy)})`;
  return [
    `Dialogue: ${capa},${tiempoAss(desde)},${tiempoAss(hasta)},Base,${nombre},0,0,0,,{${base}\\bord0${posTag(sombra, sombra)}\\c&H000000&\\blur${Math.round(tam * 0.1)}${extra}}${texto(0)}`,
    `Dialogue: ${capa + 1},${tiempoAss(desde)},${tiempoAss(hasta)},Base,${nombre},0,0,0,,{${base}\\bord0${posTag(0, 0)}\\c${color}${extra}}${texto(1)}`
  ];
}

export const ANCLA = { izquierda: 4, centro: 5, derecha: 6 };

const anchoTexto = (l, tam) => l.palabras.map((w) => w.texto).join(' ').length * ANCHO_LETRA * tam;

export { anchoTexto };

/** Pixel size of a line's tier, reduced (never below `reduccionMaxima`, 0.85 by default) only when it does not fit its box. */
export function tamano(l, anchoCaja, u, c) {
  const nominal = Math.round(c.tamanos[l.tier] * u);
  return Math.max(Math.round(nominal * c.reduccionMaxima), Math.min(nominal, Math.floor(anchoCaja / Math.max(1, anchoTexto(l, 1)))));
}

/** Lines that fit a box: a line too wide even reduced is split into its words; null when a single word cannot fit. */
export function encajar(lineas, anchoCaja, u, c) {
  const salida = [];
  for (const l of lineas) {
    const cabe = (x) => anchoTexto(x, Math.round(c.tamanos[x.tier] * u * c.reduccionMaxima)) <= anchoCaja * (x.caja ? 0.8 : 1);
    if (cabe(l)) { salida.push(l); continue; }
    if (l.palabras.length === 1) return null;
    for (const w of l.palabras) {
      const sola = { ...l, palabras: [w], colores: l.colores ? [l.colores[l.palabras.indexOf(w)]] : null };
      if (!cabe(sola)) return null;
      salida.push(sola);
    }
  }
  return salida;
}

/** ASS events of one phrase placed in its shot's composition. */
export function eventosDeFrase(frase, { indice = 0, composicion, ancho, alto, config = {} }) {
  const sub = cfg('subtitulos', config);
  let comp = composicion || composicionDePlano(null);
  const u = Math.min(ancho, alto);
  const px = (c) => ({ x0: c.x0 * ancho, y0: c.y0 * alto, x1: c.x1 * ancho, y1: c.y1 * alto, alinear: c.alinear });
  let lineas = estiloDeFrase(frase, indice, comp.modo, sub);
  // Readable first: when the words do not fit beside the head, they stack in the wider side; when they do not
  // fit there either, they go to the lower band.
  if (comp.modo === 'lados' && comp.cajas.some((c) => !encajar(lineas, (c.x1 - c.x0) * ancho, u, sub))) {
    const ancha = [...comp.cajas].sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0))[0];
    comp = { modo: 'lateral', cajas: [{ ...ancha, alinear: 'centro' }] };
    lineas = estiloDeFrase(frase, indice, comp.modo, sub);
  }
  let encajadas = comp.modo === 'lados' ? lineas : encajar(lineas, (comp.cajas[0].x1 - comp.cajas[0].x0) * ancho, u, sub);
  if (!encajadas) {
    comp = composicionDePlano(null);
    lineas = estiloDeFrase(frase, indice, comp.modo, sub);
    encajadas = encajar(lineas, (comp.cajas[0].x1 - comp.cajas[0].x0) * ancho, u, sub) || lineas;
  }
  lineas = encajadas;
  const cajas = comp.cajas.map(px);
  const eventos = [];
  const pintar = (l, caja, y, i = 0) => {
    const tam = tamano(l, (caja.x1 - caja.x0) * (l.caja ? 0.8 : 1), u, sub);
    const x = caja.alinear === 'izquierda' ? caja.x0 : caja.alinear === 'derecha' ? caja.x1 : (caja.x0 + caja.x1) / 2;
    const o = ms(l.palabras[0].inicio - frase.inicio);
    const subir = l.tipo === 'linea' && !l.caja && indice >= 2 && indice % 3 === 2;
    const contornee = l.tipo === 'clave' && !l.caja && indice >= 1 && indice % 10 === 1;
    const parpadeo = l.tipo === 'clave' && !l.caja && !contornee && indice >= 4 && indice % 10 === 4;
    const pop = contornee
      ? `\\fscx76\\fscy76\\t(${o},${o + 110},\\fscx106\\fscy106)\\t(${o + 110},${o + 190},\\fscx100\\fscy100)`
      : l.tipo === 'clave' && !l.caja
        ? `\\fscx112\\fscy112\\t(${o},${o + 180},\\fscx100\\fscy100)`
        : '';
    if (contornee) {
      const wBox = Math.round(anchoInk(l, tam) + tam * 0.16);
      const hBox = Math.round(tam * 0.62);
      eventos.push(cajaSeleccion({ x, y, an: ANCLA[caja.alinear], w: wBox, h: hBox, desde: frase.inicio, hasta: frase.fin, inicio: l.palabras[0].inicio, color: COLOR_DE(sub).acento, capa: i * 2 }));
    }
    eventos.push(...linea({ palabras: l.palabras, desde: frase.inicio, hasta: frase.fin, x, y, an: ANCLA[caja.alinear], tam, fuente: l.fuente, color: l.color, colores: l.colores, mayus: l.mayus, caja: l.caja, capa: i * 2, subir, extra: pop, c: { ...sub, parpadeoWord: parpadeo } }));
    return tam;
  };
  if (comp.modo === 'lados' && cajas.length === 2) {
    // Beside the head: the lines alternate sides (left, right, left…), stepping down from head height, as in
    // «cómo puedes | pasar»; a phrase of single short words scatters them around the head the same way.
    const unidades = lineas.length >= 2 ? lineas : lineas[0].palabras.length >= 2 && lineas[0].tipo === 'linea'
      ? [{ ...lineas[0], palabras: lineas[0].palabras.slice(0, Math.ceil(lineas[0].palabras.length / 2)) }, { ...lineas[0], palabras: lineas[0].palabras.slice(Math.ceil(lineas[0].palabras.length / 2)) }]
      : lineas;
    const yMedio = (cajas[0].y0 + cajas[0].y1) / 2;
    const paso = sub.tamanos.medio * u * 0.9;
    const filas = Math.ceil(unidades.length / 2);
    unidades.forEach((l, i) => {
      const fila = Math.floor(i / 2) - (filas - 1) / 2;
      // The right-hand word sits a little lower than its left partner, like the reference.
      pintar(l, cajas[i % 2], yMedio + fila * paso * 1.05 + (i % 2) * paso * 0.25, i);
    });
    return eventos;
  }
  // Stacked in one box, centred on it vertically.
  const caja = cajas[0];
  const tams = lineas.map((l) => tamano(l, (caja.x1 - caja.x0) * (l.caja ? 0.8 : 1), u, sub));
  const conContornee = indice >= 1 && indice % 10 === 1;
  const extraPaso = (i) => {
    const a = lineas[i], b = lineas[i + 1];
    if (a?.caja || b?.caja) return Math.round(Math.max(tams[i], tams[i + 1]) * 0.34);
    if (conContornee) return Math.round(Math.max(tams[i], tams[i + 1]) * 0.14);
    return 0;
  };
  const pasoLinea = (i) => (tams[i] * INTERLINEA + tams[i + 1] * INTERLINEA) / 2 + extraPaso(i);
  const alto_ = tams.reduce((s, t) => s + t * INTERLINEA, 0) + lineas.slice(0, -1).reduce((s, _, i) => s + extraPaso(i), 0);
  let y = limitar((caja.y0 + caja.y1) / 2 - alto_ / 2, 0.05 * alto, 0.95 * alto - alto_) + tams[0] * INTERLINEA / 2;
  lineas.forEach((l, i) => { pintar(l, caja, y, i); if (i + 1 < lineas.length) y += pasoLinea(i); });
  return eventos;
}

/** Titles of the «texto · zona» column («LINE / LINE»), or null. Shown in the same band as the subtitles. */
export function tituloDeGuion(texto) {
  const citado = [...String(texto || '').matchAll(/«([^»]+)»/g)].map((m) => m[1]).join(' / ');
  if (!citado.trim()) return null;
  return { lineas: citado.split('/').map((l) => l.trim()).filter(Boolean) };
}

export const LECTURA_TITULO = 1.2; // seconds a title needs on screen

/**
 * A script title only appears where nothing is being said (the spoken words always win: the text follows the
 * audio), held at least LECTURA_TITULO seconds and never over the next phrase.
 */
export function titulosEnSilencio(titulos, frases, config = {}) {
  const lectura = cfg('subtitulos', config).lecturaTitulo;
  return titulos.flatMap((t) => {
    const siguiente = frases.find((f) => f.fin > t.inicio)?.inicio ?? Infinity;
    const ocupado = frases.some((f) => f.inicio < t.inicio + lectura && f.fin > t.inicio);
    if (ocupado || siguiente - t.inicio < lectura) return [];
    return [{ ...t, fin: Math.min(Math.max(t.fin, t.inicio + lectura), siguiente) }];
  });
}

/** The whole .ass document: spoken phrases word by word, each in its shot's composition, plus silent titles. */
export function subtitulosAss({ frases, titulos = [], composiciones = [], ancho, alto, config = {} }) {
  const sub = cfg('subtitulos', config);
  // colocacion: ninguno = no events; franja = always the lower band (never beside the subject).
  const ninguno = !sub.activo || sub.colocacion === 'ninguno';
  const banda = sub.colocacion === 'franja' ? composicionDePlano(null, alto > ancho ? 'vertical' : 'horizontal') : null;
  const sitio = (plano) => banda || composiciones[plano];
  const eventos = ninguno ? [] : frases.flatMap((f, indice) => eventosDeFrase(f, { indice, composicion: sitio(f.plano), ancho, alto, config: sub }));
  (ninguno || sub.titulosGuion === 'nunca' ? [] : titulosEnSilencio(titulos, frases, sub)).forEach((t, k) => {
    const palabras = t.lineas.map((texto, i) => ({ texto, inicio: t.inicio + i * 0.12, fin: t.fin }));
    // A title reads as a sentence whose keyword is its last line.
    const frase = { palabras, inicio: t.inicio, fin: t.fin, final: false };
    eventos.push(...eventosDeFrase(frase, { indice: k, composicion: sitio(t.plano), ancho, alto, config: sub }));
  });
  return [
    '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${ancho}`, `PlayResY: ${alto}`, 'WrapStyle: 2', 'ScaledBorderAndShadow: yes', '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: Base,Poppins SemiBold,80,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1',
    'Style: Caja,Poppins ExtraBold,80,&H00FFFFFF,&H00FFFFFF,&H00141414,&H00141414,0,0,0,0,100,100,0,0,3,12,0,5,0,0,0,1',
    '',
    '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...eventos, ''
  ].join('\n');
}

// ───────────────────────── Sound events ─────────────────────────

/**
 * Sound events of the finish for the cine-director profile. Only deliberate visual changes get an accent: a hit on a
 * flash, a swish on a whip pan and one air pass when the shot really changes scene. A word no longer makes a sound by
 * itself, and a defocus that stays in the same scene is silent. `separacionDing` is the minimum spacing between two
 * automatic accents, so a fast montage never machine-guns. A cue sheet (sonido/eventos.json) replaces all of this,
 * including an intentionally empty sheet.
 */
export function eventosSonido({ planos, transiciones, frases = [], config = {}, direccion = undefined }) {
  const c = cfg('sfx', config);
  if (!c.activo) return [];
  // A directed cue sheet replaces the heuristic, including an intentionally empty sheet.
  if (direccion !== undefined) {
    const tipos = new Set(['transicion', 'barrido', 'golpe', 'clave']);
    if (!Array.isArray(direccion) || direccion.some((e) => !e || !Number.isFinite(e.ancla) || e.ancla < 0 || !tipos.has(e.tipo)
      || typeof e.motivo !== 'string' || !e.motivo.trim() || (e.vol !== undefined && (!Number.isFinite(e.vol) || e.vol < 0 || e.vol > 1)))) {
      throw new Error('La dirección sonora necesita eventos con ancla válida, tipo conocido, motivo y volumen entre 0 y 1.');
    }
    const fin = Math.max(0, ...planos.map((p) => p.inicio + p.duracion));
    return direccion.filter((e) => e.ancla < fin).map((e) => ({ ...e, ancla: r3(e.ancla) })).sort((a, b) => a.ancla - b.ancla);
  }
  const eventos = [];
  let ultimo = -Infinity;
  transiciones.forEach((tipo, i) => {
    if (!tipo || tipo === 'corte') return;
    const previo = planos[i - 1];
    const plano = planos[i];
    // What the script asked for (flash, whip pan) always earns its accent; a defocus only when the scene changes.
    const cambioDeEscena = Boolean(previo?.escena && plano?.escena && previo.escena !== plano.escena);
    const clase = tipo === 'flash' ? 'golpe' : tipo === 'barrido' ? 'barrido' : cambioDeEscena ? 'transicion' : null;
    if (!clase) return;
    const ancla = r3(plano.inicio);
    if (ancla - ultimo < c.separacionDing) return;
    ultimo = ancla;
    eventos.push({ ancla, tipo: clase });
  });
  return eventos.sort((a, b) => a.ancla - b.ancla);
}
