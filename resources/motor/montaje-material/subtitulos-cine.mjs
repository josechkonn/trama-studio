// Cine adaptive subtitles: the ten audiovisual treatments of the Cine style, chosen by the shot's composition and
// geometry. This module never changes the standard path (acabado.mjs); montaje.mjs picks it only for the Cine
// audiovisual style (exact `estiloUsuario.id`), with `estiloCine: false` as the explicit opt-out.
//
// Readability first: the reading rows always show every spoken word exactly once, on its spoken frame, in a safe
// spot. One quiet layout is shared by all ten treatments — real glyph extents, a gap between every pair of rows
// whatever their size tier, and the whole stack shrunk as a unit to fit the safe area — so an entering word can
// never cover a row that is already on screen. No treatment strokes a thick glyph outline: the crisp text sits on
// the soft shadow the shared painter already draws. Nothing is boxed: the Cine document declares no libass `Caja`
// (opaque box) style, because a filled box covers whatever is behind it — a closing keyword reads in accent ink
// instead. Effects are thin vector geometry placed on the row they belong to (a real four-corner selection, two
// hairlines, two side brackets), never a filled plate centred on the composition box.
//
// The loud depth treatments («behind the subject», the sandwich) are reserved for short phrases and only use a real
// silhouette clip (from espacio-texto.py) on explicitly locked framings or true stills; the decorative word is also
// clipped away from every reading row, so it never collides with readable text. Longer speech keeps the common
// stack everywhere. `colocacion: franja` and `ninguno` keep their existing meaning.
import {
  cfg, COLOR_DE, ANCLA, estiloDeFrase, linea, tamano, encajar, anchoInk, ms, tiempoAss, escapar,
  limitar, composicionDePlano, titulosEnSilencio
} from './acabado.mjs';

/** The ten alternatives, in reference order, keyed by their two-digit id. */
export const ESTILOS_CINE = {
  '01': 'detras',     // subject behind: a silhouette-clipped keyword plus the readable phrase in front
  '02': 'sandwich',   // the same clipped keyword plus a thin accent bar beside the reading block
  '03': 'pila',       // the common readable stack (clean text, soft shadow, no outline)
  '04': 'seleccion',  // a true selection frame: one square at each corner of the keyword's glyphs
  '05': 'impacto',    // the keyword in accent ink and capitals, with a small settle — no zoom, no flash
  '06': 'tarjetas',   // two hairlines above and below the keyword row
  '07': 'perspectiva', // tilted perspective text
  '08': 'recorte',    // two thin side brackets around the keyword row
  '09': 'eco',        // ghost echoes, clipped to the row band, fading in with their own spoken word
  '10': 'orbita'      // words arranged around the subject, falling back to the stack when they would collide
};

/** Short phrases that may take the louder treatments; longer ones always keep the common stack. */
const FRASE_CORTA = 3;

/**
 * Whether a project gets the adaptive Cine treatments at all. The gate is the exact Cine audiovisual style id
 * (`cine-director`) plus an explicit `estiloCine: false` opt-out. Kits resolved before the flag existed have no key
 * and still get the treatment; another style that happens to use the cinematic preset keeps the old behaviour.
 */
export function usaCineAdaptativo({ estiloId = null, subtitulos = null } = {}) {
  return estiloId === 'cine-director' && subtitulos?.estiloCine !== false;
}

/**
 * The treatment of one phrase, decided by what the shot leaves free and how stable its framing is. The common stack
 * (03) is the fallback everywhere and the only treatment for longer speech; the loud ones are reserved for short
 * phrases, and the lower band (colocacion: franja) never gets one at all.
 */
export function elegirEstiloCine({ frase, indice = 0, comp = composicionDePlano(null) }) {
  const corta = frase.palabras.length <= FRASE_CORTA;
  const profundidad = Boolean(comp.estable && comp.silueta && comp.sujeto && (comp.modo === 'lados' || comp.modo === 'lateral'));
  const abierto = comp.modo === 'abierto' || comp.modo === 'libre';
  const lados = comp.modo === 'lados';

  // Readability first: the lower band and any phrase longer than three words keep the common stack.
  if (comp.modo === 'abajo' || !corta) return '03';
  // Depth only on short, locked, silhouetted shots; the rarest treatments.
  if (profundidad && corta && indice % 5 === 0) return '01';
  if (profundidad && corta && indice % 7 === 3) return '02';
  // Around a centred subject, the words orbit it now and then.
  if (lados && corta && indice % 4 === 1) return '10';
  // Big open shots: the selection frame or the echo.
  if (abierto) return indice % 3 === 0 ? '04' : '09';
  // Lateral / sides: the common stack and its accents.
  if (indice % 3 === 0) return '03';
  if (indice % 3 === 1) return '06';
  if (corta && indice % 6 === 5) return '08';
  if (corta && indice % 5 === 4) return '05';
  return '07';
}

// ───────────────────────── Real glyph metrics ─────────────────────────

// Measured on the bundled Poppins faces with the same libass the render uses: a `\fs` of T paints about 0.57·T per
// em of advance, caps reach 0.31·T above the anchor, accented capitals 0.40·T, and descenders 0.29·T below it. The
// advances below are the widest of the three faces, so the estimate is never narrower than the ink.
const EM = 0.57;
const AIRE_LATERAL = 0.08; // side bearings of the first and last glyph, in em
const ASC = 0.42;          // conservative ink height above the anchor, in `\fs` units
const DESC = 0.32;         // …and below it
const HUECO = 0.16;        // gap between two rows, as a fraction of the taller one's `\fs`
const AIRE_EFECTO = 0.04;  // padding of a row's effect rectangle, in `\fs` units
const MIN_TAM = 12;
const AVANCE_DEFECTO = 0.72;
const AVANCE_EM = {
  a: 0.68, b: 0.68, c: 0.607, d: 0.68, e: 0.62, f: 0.373, g: 0.68, h: 0.686, i: 0.308, j: 0.307,
  k: 0.647, l: 0.308, m: 1.067, n: 0.686, o: 0.64, p: 0.68, q: 0.68, r: 0.447, s: 0.568, t: 0.421,
  u: 0.686, v: 0.649, w: 0.885, x: 0.628, y: 0.655, z: 0.507, A: 0.755, B: 0.671, C: 0.772, D: 0.735,
  E: 0.548, F: 0.561, G: 0.778, H: 0.743, I: 0.308, J: 0.584, K: 0.726, L: 0.491, M: 0.935, N: 0.765,
  O: 0.787, P: 0.636, Q: 0.788, R: 0.661, S: 0.62, T: 0.604, U: 0.712, V: 0.747, W: 1.076, X: 0.739,
  Y: 0.701, Z: 0.613, '0': 0.657, '1': 0.387, '2': 0.575, '3': 0.61, '4': 0.691, '5': 0.655, '6': 0.64,
  '7': 0.548, '8': 0.653, '9': 0.63, á: 0.68, é: 0.62, í: 0.347, ó: 0.64, ú: 0.686, ü: 0.686, ñ: 0.686,
  Á: 0.755, É: 0.548, Í: 0.308, Ó: 0.787, Ú: 0.712, Ü: 0.712, Ñ: 0.765, '¿': 0.538, '?': 0.538,
  '¡': 0.423, '!': 0.423, '.': 0.301, ',': 0.314, ':': 0.302, ';': 0.366, '…': 0.815, '«': 0.588, '»': 0.588,
  '-': 0.583, '–': 0.702, '—': 0.933, '(': 0.485, ')': 0.485, "'": 0.243, '’': 0.346, '"': 0.451,
  '“': 0.595, '”': 0.595, '·': 0.324, '/': 0.486, ' ': 0.27
};

/** Width of one line's real ink, from the Poppins advances (the shared `anchoInk` stays as the fitting estimate). */
export function anchoVisual(l, tam) {
  const txt = l.palabras.map((w) => (l.mayus ? w.texto.toUpperCase() : w.texto)).join(' ');
  let suma = 0;
  for (const ch of txt) suma += AVANCE_EM[ch] ?? AVANCE_DEFECTO;
  return Math.max(tam * 0.4, tam * (suma * EM - AIRE_LATERAL));
}

const px = (c, ancho, alto) => ({ x0: c.x0 * ancho, y0: c.y0 * alto, x1: c.x1 * ancho, y1: c.y1 * alto, alinear: c.alinear });

// ───────────────────────── One quiet reading layout ─────────────────────────

/** The safe area of a shot: its free box, trimmed by the frame margins the reference never crosses. */
export function areaSegura(caja, ancho, alto) {
  const mX = Math.round(ancho * 0.035), mY = Math.round(alto * 0.045);
  const x0 = limitar(Math.max(caja.x0, mX), 0, ancho - 16);
  const y0 = limitar(Math.max(caja.y0, mY), 0, alto - 16);
  const x1 = limitar(Math.min(caja.x1, ancho - mX), x0 + 16, ancho);
  const y1 = limitar(Math.min(caja.y1, alto - mY), y0 + 16, alto);
  return { x0, y0, x1, y1 };
}

const tamDe = (l, caja, u, sub) => tamano(l, (caja.x1 - caja.x0) * (l.caja ? 0.8 : 1), u, sub);

/** The effect rectangle of one row: its real ink, padded, so geometry is placed on the row it belongs to. */
function rectFila(l, tam, x, y, alinear) {
  const ancho = anchoVisual(l, tam);
  const aire = tam * AIRE_EFECTO;
  const x0 = alinear === 'izquierda' ? x : alinear === 'derecha' ? x - ancho : x - ancho / 2;
  return { x0: x0 - aire, x1: x0 + ancho + aire, y0: y - ASC * tam, y1: y + DESC * tam };
}

/** The keyword row of a phrase (the accent line), else its first row. */
const filaClave = (filas) => filas.find((f) => f.l.tipo === 'clave') || filas[0];

const rectUnion = (rects) => rects.reduce((a, r) => (a ? { x0: Math.min(a.x0, r.x0), y0: Math.min(a.y0, r.y0), x1: Math.max(a.x1, r.x1), y1: Math.max(a.y1, r.y1) } : { ...r }), null);

/**
 * Places the rows of a phrase in its safe area: each row keeps its size tier, the gap between two rows follows the
 * taller of them (so a giant keyword never touches the line above), and the whole stack shrinks as one unit when it
 * does not fit. Rows are returned with their real ink box, which every effect reuses.
 */
export function maquetarFilas({ lineas, caja, u, sub, ancho, alto }) {
  const area = areaSegura(caja, ancho, alto);
  const anchoArea = area.x1 - area.x0, altoArea = area.y1 - area.y0;
  // The shared fitter measures with `anchoInk`; the same conservative ink is kept inside the box horizontally.
  let tams = lineas.map((l) => tamDe(l, caja, u, sub)).map((t, i) => {
    const ink = Math.max(anchoInk(lineas[i], t), anchoVisual(lineas[i], t));
    return ink > anchoArea && t > MIN_TAM ? Math.max(MIN_TAM, Math.floor(t * anchoArea / ink)) : t;
  });
  const alturas = () => tams.map((t) => (ASC + DESC) * t);
  const huecos = () => tams.slice(0, -1).map((t, i) => Math.max(4, Math.round(HUECO * Math.max(t, tams[i + 1]))));
  const total = () => alturas().reduce((s, h) => s + h, 0) + huecos().reduce((s, h) => s + h, 0);
  // Shrink as a unit (never a single row on its own): the stack keeps its proportions and its gaps.
  for (let intento = 0; intento < 80 && total() > altoArea && tams.some((t) => t > MIN_TAM); intento++) {
    const k = altoArea / total();
    tams = tams.map((t) => Math.max(MIN_TAM, Math.floor(t * k)));
  }
  const alturasFinal = alturas(), huecosFinal = huecos();
  let cursor = area.y0 + Math.max(0, (altoArea - total()) / 2);
  const filas = lineas.map((l, i) => {
    const tam = tams[i];
    const y = cursor + ASC * tam;
    cursor += alturasFinal[i] + (huecosFinal[i] ?? 0);
    const ink = Math.max(anchoVisual(l, tam), anchoInk(l, tam));
    const alinear = caja.alinear;
    const [ini, fin] = alinear === 'izquierda' ? [area.x0, area.x1 - ink]
      : alinear === 'derecha' ? [area.x0 + ink, area.x1]
        : [area.x0 + ink / 2, area.x1 - ink / 2];
    const centro = alinear === 'izquierda' ? area.x0 : alinear === 'derecha' ? area.x1 : (area.x0 + area.x1) / 2;
    const x = limitar(centro, Math.min(ini, fin), Math.max(ini, fin));
    return { l, tam, x, y, rect: rectFila(l, tam, x, y, alinear) };
  });
  // The free room each row really has above and below: every effect is placed inside it, so geometry never lands
  // on the glyphs of the row that happens to be next to it.
  filas.forEach((f, i) => {
    f.huecoArriba = Math.max(0, i === 0 ? f.rect.y0 - area.y0 : f.rect.y0 - filas[i - 1].rect.y1);
    f.huecoAbajo = Math.max(0, i === filas.length - 1 ? area.y1 - f.rect.y1 : filas[i + 1].rect.y0 - f.rect.y1);
  });
  return filas;
}

// ───────────────────────── Painting ─────────────────────────

/** A real inverse clip (\\iclip) of the silhouette. ASS drawing clips are SCREEN-ABSOLUTE: the path is in script
 * pixels, never relative to the text position, so the silhouette coordinates are used as they are.
 *
 * `excluir` adds more rectangles to the same inverse clip: the depth treatment must never paint where the reading
 * rows are, so the decorative word is dropped behind the readable text instead of competing with it.
 */
export function iclipSilueta(silueta, ancho, alto, excluir = []) {
  const caja = ([x0, y0, x1, y1]) => {
    const X0 = Math.round(x0), Y0 = Math.round(y0), X1 = Math.round(x1), Y1 = Math.round(y1);
    return `m ${X0} ${Y0} l ${X1} ${Y0} ${X1} ${Y1} ${X0} ${Y1}`;
  };
  const siluetas = silueta.map(([x0, y0, x1, y1]) => caja([x0 * ancho, y0 * alto, x1 * ancho, y1 * alto]));
  const excluidas = excluir.map((r) => caja([r.x0, r.y0, r.x1, r.y1]));
  return `\\iclip(${[...siluetas, ...excluidas].join(' ')})`;
}

const dibujoRect = (x0, y0, x1, y1) => `m ${Math.round(x0)} ${Math.round(y0)} l ${Math.round(x1)} ${Math.round(y0)} ${Math.round(x1)} ${Math.round(y1)} ${Math.round(x0)} ${Math.round(y1)}`;

/**
 * Thin vector geometry (corner squares, hairlines, side brackets) in ABSOLUTE screen coordinates.
 *
 * A drawing under `\an7\pos(0,0)` lands exactly where it is asked to land, so every effect is placed on the real
 * box of the row it belongs to instead of drifting with the text bounding box. The rectangles are clamped inside
 * the frame and none of them is filled over a glyph: they sit in the gaps the layout leaves.
 */
export function figura({ rects, desde, hasta, color, capa = 30, nombre = '', ancho, alto, alpha = '&H00&', extra = '' }) {
  const acotado = rects.map(([x0, y0, x1, y1]) => [
    limitar(x0, 1, ancho - 2), limitar(y0, 1, alto - 2), limitar(x1, 2, ancho - 1), limitar(y1, 2, alto - 1)
  ]).filter(([x0, y0, x1, y1]) => x1 > x0 && y1 > y0);
  if (!acotado.length) return null;
  return `Dialogue: ${capa},${tiempoAss(desde)},${tiempoAss(hasta)},Base,${nombre},0,0,0,,{\\an7\\pos(0,0)\\bord0\\c${color}\\alpha${alpha}${extra}\\fad(0,90)\\p1}${acotado.map((r) => dibujoRect(...r)).join(' ')}{\\p0}`;
}

/** The true selection: one square at each corner of the row's glyphs, and nothing else (no edge dashes). */
function marcoSeleccion({ fila, desde, hasta, color, nombre, ancho, alto }) {
  const { rect, tam } = fila;
  const lado = Math.max(6, Math.round(tam * 0.10));
  const libre = Math.max(3, Math.min(fila.huecoArriba, fila.huecoAbajo) - lado / 2 - 1);
  const margen = Math.max(4, Math.min(Math.round(tam * 0.12), libre));
  const x0 = rect.x0 - margen, y0 = rect.y0 - margen, x1 = rect.x1 + margen, y1 = rect.y1 + margen;
  const rects = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([cx, cy]) => [cx - lado / 2, cy - lado / 2, cx + lado / 2, cy + lado / 2]);
  return figura({ rects, desde, hasta, color, nombre, ancho, alto });
}

/** A ghost copy: each word stays hidden and fades in on its own spoken frame, never before it is said. */
function lineaFantasma({ palabras, desde, hasta, x, y, an, tam, fuente, color, alpha, blur, nombre, capa = 0, extra = '' }) {
  const txt = palabras.map((w) => {
    const o = ms(w.inicio - desde);
    return `{\\alpha&HFF&\\t(${o},${o + 140},\\alpha${alpha})}${escapar(w.texto)}`;
  }).join(' ');
  return `Dialogue: ${capa},${tiempoAss(desde)},${tiempoAss(hasta)},Base,${nombre},0,0,0,,{\\an${an}\\fn${fuente}\\fs${tam}\\fsp${-Math.round(tam * 0.04)}\\pos(${Math.round(x)},${Math.round(y)})\\bord0\\c${color}\\blur${blur}${extra}\\fad(0,90)}${txt}`;
}

/** One reading row: the shared painter's soft shadow plus crisp text, never a glyph outline. */
function fila(ctx, f, { capa = 0, extra = '', color, fuente, colores, mayus, an } = {}) {
  return linea({
    palabras: f.l.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin,
    x: f.x, y: f.y, an: an ?? ANCLA[ctx.caja.alinear], tam: f.tam,
    fuente: fuente || f.l.fuente, color: color || f.l.color,
    colores: colores === undefined ? f.l.colores : colores,
    mayus: mayus === undefined ? f.l.mayus : mayus,
    capa, extra, nombre: ctx.nombre, c: ctx.sub
  });
}

/** All reading rows on their own layers (shadow 2+2i, text 3+2i), plus the depth layer and the geometry below. */
function eventosDeFilas(ctx, { detras = [], dibujos = [], ajuste, filas = ctx.filas } = {}) {
  const eventos = [...detras];
  filas.forEach((f, i) => {
    const o = (ajuste && ajuste(f, i)) || {};
    eventos.push(...fila(ctx, f, { an: f.an, ...o, capa: 2 + i * 2 }));
  });
  return [...eventos, ...dibujos.filter(Boolean)];
}

/** Keeps a line inside the frame: shrinks it only when its ink would overflow, then clamps its position. */
function ajustar({ l, x, y, tam, ancho, alto, alinear = 'centro' }) {
  const mayus = Boolean(l.mayus);
  const ink = (t) => anchoInk({ palabras: l.palabras.map((p) => ({ texto: mayus ? p.texto.toUpperCase() : p.texto })), mayus: false }, t);
  const margenX = ancho * 0.035;
  const maxAncho = ancho - 2 * margenX;
  let t = Math.max(10, Math.round(tam));
  if (ink(t) > maxAncho) t = Math.max(10, Math.floor(t * maxAncho / ink(t)));
  const w = ink(t);
  const [xMin, xMax] = alinear === 'izquierda'
    ? [margenX, ancho - margenX - w]
    : alinear === 'derecha'
      ? [margenX + w, ancho - margenX]
      : [margenX + w / 2, ancho - margenX - w / 2];
  const margenY = alto * 0.045;
  const medio = t * 0.62;
  return { tam: t, x: limitar(x, Math.min(xMin, xMax), Math.max(xMin, xMax)), y: limitar(y, margenY + medio, alto - margenY - medio) };
}

/** A decorative giant word of the phrase, clipped by the silhouette and away from every reading row. It is drawn
 * large enough to reach past the subject, which is what makes the depth treatment visible at all. */
function palabraDetras(ctx, { alpha = '' } = {}) {
  const clave = filaClave(ctx.filas);
  const x = (ctx.comp.sujeto?.cx ?? 0.5) * ctx.ancho, y = (ctx.comp.sujeto?.cy ?? 0.5) * ctx.alto;
  const tam = Math.max(clave.tam, Math.round(ctx.sub.tamanos.gigante * ctx.u), Math.round(ctx.u * 0.4));
  const c = ajustar({ l: clave.l, x, y, tam, ancho: ctx.ancho, alto: ctx.alto });
  const clip = iclipSilueta(ctx.comp.silueta || [], ctx.ancho, ctx.alto, ctx.filas.map((f) => f.rect));
  return linea({
    palabras: clave.l.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin, x: c.x, y: c.y, an: 5, tam: c.tam,
    fuente: clave.l.fuente, color: ctx.COLOR.acento, colores: clave.l.colores, mayus: clave.l.mayus, capa: 0,
    extra: `${clip}${alpha}`, nombre: ctx.nombre, c: ctx.sub
  });
}

const PINTAR = {
  // 03 stack: the clean baseline — crisp text on the shared soft shadow, no outline.
  pila: (ctx) => eventosDeFilas(ctx),

  // 04 selection: a true selection frame, one square at each corner of the keyword glyphs.
  seleccion: (ctx) => {
    const clave = filaClave(ctx.filas);
    return eventosDeFilas(ctx, {
      dibujos: [marcoSeleccion({ fila: clave, desde: ctx.frase.inicio, hasta: ctx.frase.fin, color: ctx.COLOR.acento, nombre: ctx.nombre, ancho: ctx.ancho, alto: ctx.alto })]
    });
  },

  // 05 impact: accent ink and capitals on the keyword plus a small settle; no zoom, no flash, no second drawing.
  impacto: (ctx) => eventosDeFilas(ctx, {
    ajuste: (f) => {
      if (f.l.tipo !== 'clave') return {};
      const o = ms(f.l.palabras[0].inicio - ctx.frase.inicio);
      return { mayus: true, color: ctx.COLOR.acento, extra: `\\fscx106\\fscy106\\t(${o},${o + 160},\\fscx100\\fscy100)` };
    }
  }),

  // 06 cards: two hairlines above and below the keyword row, in the gaps the layout leaves for them.
  tarjetas: (ctx) => {
    const clave = filaClave(ctx.filas);
    const grosor = Math.max(2, Math.round(clave.tam * 0.035));
    const huecoArriba = Math.min(Math.round(clave.tam * 0.10), clave.huecoArriba - grosor - 1);
    const huecoAbajo = Math.min(Math.round(clave.tam * 0.10), clave.huecoAbajo - grosor - 1);
    const medio = (clave.rect.x1 - clave.rect.x0) / 2 * 0.86;
    const cx = (clave.rect.x0 + clave.rect.x1) / 2;
    const rects = [];
    if (huecoArriba >= 2) rects.push([cx - medio, clave.rect.y0 - huecoArriba - grosor, cx + medio, clave.rect.y0 - huecoArriba]);
    if (huecoAbajo >= 2) rects.push([cx - medio, clave.rect.y1 + huecoAbajo, cx + medio, clave.rect.y1 + huecoAbajo + grosor]);
    return eventosDeFilas(ctx, {
      dibujos: [figura({
        rects, desde: ctx.frase.inicio, hasta: ctx.frase.fin, color: ctx.COLOR.acento, nombre: ctx.nombre, ancho: ctx.ancho, alto: ctx.alto
      })]
    });
  },

  // 07 perspective: the keyword leans back with a shear.
  perspectiva: (ctx) => eventosDeFilas(ctx, {
    ajuste: (f, i) => (f.l.tipo === 'clave' ? { extra: `\\frz${i % 2 ? 4 : -4}\\fax${i % 2 ? -0.14 : 0.14}` } : {})
  }),

  // 08 window: two thin side brackets around the keyword row — a shape, never a filled scrim.
  recorte: (ctx) => {
    const clave = filaClave(ctx.filas);
    const grosor = Math.max(3, Math.round(clave.tam * 0.035));
    const margen = Math.max(5, Math.round(clave.tam * 0.11));
    const extra = Math.max(2, Math.min(Math.round(clave.tam * 0.08), Math.min(clave.huecoArriba, clave.huecoAbajo) / 2 - 1));
    const alto = (clave.rect.y1 - clave.rect.y0) + extra * 2;
    const cy = (clave.rect.y0 + clave.rect.y1) / 2;
    const x0 = clave.rect.x0 - margen, x1 = clave.rect.x1 + margen;
    return eventosDeFilas(ctx, {
      dibujos: [figura({
        rects: [
          [x0 - grosor, cy - alto / 2, x0, cy + alto / 2],
          [x1, cy - alto / 2, x1 + grosor, cy + alto / 2]
        ],
        desde: ctx.frase.inicio, hasta: ctx.frase.fin, color: ctx.COLOR.acento, nombre: ctx.nombre, ancho: ctx.ancho, alto: ctx.alto
      })]
    });
  },

  // 09 echo: ghosts clipped to their own row band, so they never reach the line above or below.
  eco: (ctx) => {
    const clave = filaClave(ctx.filas);
    const clip = `\\clip(0,${Math.round(limitar(clave.rect.y0 - clave.tam * 0.10, 0, ctx.alto))},${Math.round(ctx.ancho)},${Math.round(limitar(clave.rect.y1 + clave.tam * 0.10, 0, ctx.alto))})`;
    const ecos = [
      { dx: -0.10, escala: 0.92, color: ctx.COLOR.acento, alpha: '&H70&', blur: 8 },
      { dx: 0.16, escala: 0.84, color: ctx.COLOR.blanco, alpha: '&HA0&', blur: 14 }
    ];
    const detras = ecos.map((e, k) => lineaFantasma({
      palabras: clave.l.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin,
      x: clave.x + clave.tam * e.dx, y: clave.y, an: ANCLA[ctx.caja.alinear], tam: Math.max(MIN_TAM, Math.round(clave.tam * e.escala)),
      fuente: clave.l.fuente, color: e.color, alpha: e.alpha, blur: e.blur, nombre: ctx.nombre, capa: k, extra: clip
    }));
    return eventosDeFilas(ctx, { detras });
  },

  // 01 behind the subject: a decorative keyword clipped by the real silhouette and by the reading rows, plus the
  // readable phrase in front. The clipped word is a visual treatment; the reading always survives unobscured.
  detras: (ctx) => (ctx.comp.silueta ? eventosDeFilas(ctx, { detras: palabraDetras(ctx) }) : eventosDeFilas(ctx)),

  // 02 sandwich: the same clipped keyword plus a thin accent bar beside the reading block.
  sandwich: (ctx) => {
    if (!ctx.comp.silueta) return eventosDeFilas(ctx);
    const bloque = rectUnion(ctx.filas.map((f) => f.rect));
    const clave = filaClave(ctx.filas);
    const grosor = Math.max(3, Math.round(clave.tam * 0.035));
    const margen = Math.max(6, Math.round(clave.tam * 0.12));
    return eventosDeFilas(ctx, {
      detras: palabraDetras(ctx, { alpha: '\\alpha&H40&' }),
      dibujos: [figura({
        rects: [[bloque.x0 - margen - grosor, bloque.y0, bloque.x0 - margen, bloque.y1]],
        desde: ctx.frase.inicio, hasta: ctx.frase.fin, color: ctx.COLOR.acento, nombre: ctx.nombre, ancho: ctx.ancho, alto: ctx.alto
      })]
    });
  },

  // 10 orbit: short units around the subject while they keep clear of each other; otherwise the quiet stack.
  orbita: (ctx) => {
    const cx = (ctx.comp.sujeto?.cx ?? 0.5) * ctx.ancho, cy = (ctx.comp.sujeto?.cy ?? 0.5) * ctx.alto;
    const sitios = [
      { dx: -0.24, dy: -0.12 }, { dx: 0.24, dy: -0.02 }, { dx: 0, dy: 0.18 }
    ];
    const propuestas = ctx.filas.slice(0, 3).map((f, i) => {
      const s = sitios[i % sitios.length];
      const ancho = anchoVisual(f.l, f.tam);
      const ink = Math.max(ancho, anchoInk(f.l, f.tam));
      const x = limitar(cx + s.dx * ctx.ancho, ink / 2 + 2, ctx.ancho - ink / 2 - 2);
      const y = limitar(cy + s.dy * ctx.alto, (ASC + DESC) * f.tam + 2, ctx.alto - DESC * f.tam - 2);
      return { ...f, x, y, an: 5, rect: rectFila(f.l, f.tam, x, y, 'centro') };
    });
    const cabe = propuestas.every((f) => f.rect.x0 >= 1 && f.rect.x1 <= ctx.ancho - 1 && f.rect.y0 >= 1 && f.rect.y1 <= ctx.alto - 1);
    const libres = propuestas.every((a, i) => propuestas.every((b, k) => i === k
      || !(a.rect.x0 <= b.rect.x1 && b.rect.x0 <= a.rect.x1 && a.rect.y0 <= b.rect.y1 && b.rect.y0 <= a.rect.y1)));
    // A treatment that cannot keep the reading safe is dropped: the quiet stack takes over.
    if (!cabe || !libres) return eventosDeFilas(ctx);
    return eventosDeFilas(ctx, { filas: propuestas });
  }
};

/** The ten alternatives, keyed by id so the selector can call them directly. */
const PINTAR_POR_ID = {
  '01': PINTAR.detras, '02': PINTAR.sandwich, '03': PINTAR.pila, '04': PINTAR.seleccion, '05': PINTAR.impacto,
  '06': PINTAR.tarjetas, '07': PINTAR.perspectiva, '08': PINTAR.recorte, '09': PINTAR.eco, '10': PINTAR.orbita
};

/** A closing keyword keeps the accent ink: the shared look's opaque box is translated, never painted. */
function sinCaja(l, color) {
  return l.caja ? { ...l, caja: null, color } : l;
}

/**
 * ASS events of one phrase, treated with the Cine style chosen for its shot. Mirrors eventosDeFrase's safe fallbacks
 * (too little room beside the head → wider side → lower band) but paints through the ten treatments.
 */
export function eventosDeFraseCine(frase, { indice = 0, composicion, ancho, alto, config = {}, estilo = null }) {
  const sub = cfg('subtitulos', config);
  const COLOR = COLOR_DE(sub);
  const u = Math.min(ancho, alto);
  let comp = composicion || composicionDePlano(null);
  let lineas = estiloDeFrase(frase, indice, comp.modo, sub);
  const lado = (c) => (c.x1 - c.x0) * ancho;
  // Fit against the box that will actually hold the words (the wider side when the subject splits the frame):
  // the split result is kept, and only when not even a single word fits does the layout move elsewhere.
  let destino = comp.cajas.length > 1 ? [...comp.cajas].sort((a, b) => lado(b) - lado(a))[0] : comp.cajas[0];
  let encajadas = encajar(lineas, lado(destino), u, sub);
  if (!encajadas) {
    if (comp.modo === 'lados') {
      comp = { ...comp, modo: 'lateral', cajas: [{ ...destino, alinear: 'centro' }] };
      lineas = estiloDeFrase(frase, indice, comp.modo, sub);
      destino = comp.cajas[0];
    }
    encajadas = encajar(lineas, lado(destino), u, sub);
  }
  if (!encajadas) {
    comp = composicionDePlano(null, alto > ancho ? 'vertical' : 'horizontal', { estable: comp.estable });
    lineas = estiloDeFrase(frase, indice, comp.modo, sub);
    encajadas = encajar(lineas, lado(comp.cajas[0]), u, sub) || lineas;
  }
  lineas = encajadas.map((l) => sinCaja(l, COLOR.acento));
  const eleccion = estilo || elegirEstiloCine({ frase, indice, comp });
  const cajaUnica = px(comp.cajas.length > 1
    ? [...comp.cajas].sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0))[0]
    : comp.cajas[0], ancho, alto);
  const ctx = { frase, indice, comp, caja: cajaUnica, lineas, ancho, alto, u, sub, COLOR, nombre: `cine-${eleccion}` };
  ctx.filas = maquetarFilas(ctx);
  return PINTAR_POR_ID[eleccion](ctx);
}

/** Silent script titles: same quiet layout, never an opaque box and never two titles on screen at once. */
function titulosCine(titulos, frases, sub) {
  const aceptados = [];
  for (const t of titulosEnSilencio(titulos, frases, sub)) {
    if (aceptados.some((a) => a.inicio < t.fin && t.inicio < a.fin)) continue;
    aceptados.push(t);
  }
  return aceptados;
}

/** The whole .ass document for the Cine treatment: phrases through the ten treatments, script titles kept readable. */
export function subtitulosAssCine({ frases, titulos = [], composiciones = [], ancho, alto, config = {} }) {
  const sub = cfg('subtitulos', config);
  const ninguno = !sub.activo || sub.colocacion === 'ninguno';
  const banda = sub.colocacion === 'franja' ? composicionDePlano(null, alto > ancho ? 'vertical' : 'horizontal') : null;
  const sitio = (plano) => banda || composiciones[plano];
  const eventos = ninguno ? [] : frases.flatMap((f, indice) => eventosDeFraseCine(f, { indice, composicion: sitio(f.plano), ancho, alto, config: sub }));
  (ninguno || sub.titulosGuion === 'nunca' ? [] : titulosCine(titulos, frases, sub)).forEach((t, k) => {
    const palabras = t.lineas.map((texto, i) => ({ texto, inicio: t.inicio + i * 0.12, fin: t.fin }));
    const frase = { palabras, inicio: t.inicio, fin: t.fin, final: false };
    eventos.push(...eventosDeFraseCine(frase, { indice: k, composicion: sitio(t.plano), ancho, alto, config: sub, estilo: '03' }));
  });
  return [
    '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${ancho}`, `PlayResY: ${alto}`, 'WrapStyle: 2', 'ScaledBorderAndShadow: yes', '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: Base,Poppins SemiBold,80,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1',
    '',
    '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...eventos, ''
  ].join('\n');
}
