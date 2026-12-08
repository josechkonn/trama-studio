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
//
// One deliberate exception is the rare glyph knockout (S9): on a short keyword, a locked silhouette shot and a real
// collision between the depth word and a reading row, the decorative word is allowed to pass behind the spoken ink
// and a thin halo — 1–3 px at 1080 — cuts it in exactly the shape of the front glyphs. The halo paints nothing by
// itself: `documentosCine` emits the rear feed and that halo as a separate mask document, and the renderer uses the
// halo as the alpha of the rear feed (see `grafoSubtitulosCine`), so what shows through it is the video itself —
// never a stroke, never a cleared rectangle. Without an eligible event the graph is the single clean feed of today.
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
const esPersonaComp = (comp) => Boolean(comp?.fuente && /persona/i.test(comp.fuente));
const esObjetoMeta = (comp) => Boolean(
  (comp?.fuente && /objeto/i.test(comp.fuente))
  || (comp?.imagen && !esPersonaComp(comp))
);
const areaSiluetaComp = (comp) => (comp?.silueta || [])
  .reduce((s, [x0, y0, x1, y1]) => s + Math.max(0, x1 - x0) * Math.max(0, y1 - y0), 0);
const anchoSiluetaComp = (comp) => {
  if (!comp?.silueta?.length) return 0;
  const x0 = Math.min(...comp.silueta.map((c) => c[0]));
  const x1 = Math.max(...comp.silueta.map((c) => c[2]));
  return Math.max(0, x1 - x0);
};
const esObjetoEstrechoCandidato = (comp) => {
  if (!comp?.estable || !comp?.silueta?.length || esPersonaComp(comp)) return false;
  const area = Number.isFinite(comp.cobertura) ? comp.cobertura : areaSiluetaComp(comp);
  const anchoS = anchoSiluetaComp(comp);
  return area > 0 && area <= 0.25 && anchoS > 0 && anchoS <= 0.26;
};

export function elegirEstiloCine({ frase, indice = 0, comp = composicionDePlano(null) }) {
  const corta = frase.palabras.length <= FRASE_CORTA;
  const objeto = esObjetoMeta(comp);
  const profundidad = Boolean(
    comp.estable && comp.silueta && comp.sujeto
    && (comp.modo === 'lados' || comp.modo === 'lateral')
    && (!objeto || esObjetoEstrechoCandidato(comp))
  );
  const abierto = comp.modo === 'abierto' || comp.modo === 'libre';
  const lados = comp.modo === 'lados';

  // Readability first: the lower band and any phrase longer than three words keep the common stack.
  if (comp.modo === 'abajo' || !corta) return '03';
  // Real object or still B-roll: occasional behind-object on narrow stable objects, else clear stack.
  if (objeto && corta && indice % 2 === 0) return esObjetoEstrechoCandidato(comp) ? '01' : '03';
  // Depth only on short, locked, silhouetted shots; the rarest treatments.
  if (profundidad && corta && indice % 5 === 0) return '01';
  if (profundidad && corta && indice % 7 === 3) return '02';
  // Around a centred subject, the words orbit it now and then.
  if (lados && corta && indice % 4 === 1) return '10';
  // Big open shots: occasional editorial stack, selection frame or echo.
  if (abierto && corta && !esPersonaComp(comp) && indice % 4 === 2) return '03';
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
const HUECO = 0.07;        // compact gap between two related rows, as a fraction of the taller one's `\fs`
const HUECO_EDITORIAL = 0.045; // tighter vertical gap for large bold editorial stacks
const AIRE_EFECTO = 0.04;  // padding of a row's effect rectangle, in `\fs` units
const MIN_TAM = 12;

// The glyph knockout (S9) is rare and tightly bounded: a short keyword of a short phrase, a locked silhouette shot
// and a real collision between the visible depth word and a reading row.
const HALO_1080 = 2;      // thickness of the knockout halo at 1080, in pixels
const HALO_MAX = 3;       // …never thicker than this at any frame size
const CLAVE_PALABRA = 12; // the knocked-out keyword is a short word, in characters
const CRUCE_MINIMO = 20;  // hard pixel floor for tiny frames
const CRUCE_BASE_1080 = 1800; // scale-aware overlap floor at 1080p: conservative layout boxes, not exact pixels
const CRUCE_FRACCION_FILAS = 0.08; // minimum share of the phrase's reading-row boxes to avoid negligible grazing
const UMBRAL_RIESGO_FONDO = 0.30;  // bright + high-frequency region where light subtitles lose contrast
const MARGEN_MEJORA_FONDO = 0.18;  // require a real contrast gain before relocating an ordinary shot

/** Thickness of the knockout halo: 1–3 px, scaled from the 1080 baseline. */
export const haloRecorte = (alto) => limitar(Math.round(HALO_1080 * alto / 1080), 1, HALO_MAX);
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

const TIENE_ACENTO_MAYUS = /[ÁÉÍÓÚÜÑ]/;
const TIENE_ACENTO_MINUS = /[áéíóúüñ]/;
const TIENE_ASC_ALTA = /[A-Z0-9bdfhklt¡¿!?]/;
const TIENE_DESC = /[gjpqy,;()_]/;

/** Actual ascender/descender share of one line's glyphs, keeping full accent/descender headroom without empty air. */
function extremosLinea(l) {
  const txt = l.palabras.map((w) => (l.mayus ? w.texto.toUpperCase() : w.texto)).join(' ');
  const asc = TIENE_ACENTO_MAYUS.test(txt) ? ASC
    : TIENE_ACENTO_MINUS.test(txt) ? 0.35
      : TIENE_ASC_ALTA.test(txt) ? 0.32
        : 0.28;
  const desc = TIENE_DESC.test(txt) ? 0.31 : 0.17;
  return { asc, desc };
}

/** The effect rectangle of one row: its real ink, padded, so geometry is placed on the row it belongs to. */
function rectFila(l, tam, x, y, alinear) {
  const ancho = anchoVisual(l, tam);
  const aire = tam * AIRE_EFECTO;
  const { asc, desc } = extremosLinea(l);
  const x0 = alinear === 'izquierda' ? x : alinear === 'derecha' ? x - ancho : x - ancho / 2;
  return { x0: x0 - aire, x1: x0 + ancho + aire, y0: y - asc * tam, y1: y + desc * tam };
}

/** The keyword row of a phrase (the accent line), else its first row. */
const filaClave = (filas) => filas.find((f) => f.l.tipo === 'clave') || filas[0];

const rectArea = (r) => Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
const rectSolape = (a, b) => ({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });

const rectUnion = (rects) => rects.reduce((a, r) => (a ? { x0: Math.min(a.x0, r.x0), y0: Math.min(a.y0, r.y0), x1: Math.max(a.x1, r.x1), y1: Math.max(a.y1, r.y1) } : { ...r }), null);

/**
 * Places the rows of a phrase in its safe area: each row keeps its size tier, the gap between two rows follows the
 * taller of them (so a giant keyword never touches the line above), and the whole stack shrinks as one unit when it
 * does not fit. Rows are returned with their real ink box, which every effect reuses.
 */
export function maquetarFilas({ lineas, caja, u, sub, ancho, alto, hueco = HUECO }) {
  const area = areaSegura(caja, ancho, alto);
  const anchoArea = area.x1 - area.x0, altoArea = area.y1 - area.y0;
  // The shared fitter measures with `anchoInk`; the same conservative ink is kept inside the box horizontally.
  let tams = lineas.map((l) => tamDe(l, caja, u, sub)).map((t, i) => {
    const ink = Math.max(anchoInk(lineas[i], t), anchoVisual(lineas[i], t));
    return ink > anchoArea && t > MIN_TAM ? Math.max(MIN_TAM, Math.floor(t * anchoArea / ink)) : t;
  });
  const ext = lineas.map(extremosLinea);
  const alturas = () => tams.map((t, i) => (ext[i].asc + ext[i].desc) * t);
  const huecos = () => tams.slice(0, -1).map((t, i) => Math.max(4, Math.round(hueco * Math.max(t, tams[i + 1]))));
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
    const y = cursor + ext[i].asc * tam;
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

/** The true selection: a thin lightly dashed rectangle around the keyword's glyphs with one luminous square on each corner. */
function marcoSeleccion({ fila, desde, hasta, color, nombre, ancho, alto }) {
  const { rect, tam } = fila;
  const disponible = Math.max(4, Math.min(fila.huecoArriba, fila.huecoAbajo) - 1);
  const lado = Math.max(6, Math.min(Math.round(tam * 0.09), Math.max(8, Math.floor(disponible * 1.35))));
  const medioLado = lado / 2;
  const libre = Math.max(2, disponible - medioLado);
  const margen = Math.max(2, Math.min(Math.round(tam * 0.11), libre));
  const x0 = rect.x0 - margen, y0 = rect.y0 - margen, x1 = rect.x1 + margen, y1 = rect.y1 + margen;
  const esquinas = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([cx, cy]) => [
    cx - medioLado, cy - medioLado, cx + medioLado, cy + medioLado
  ]);
  const g = Math.max(2, Math.round(tam * 0.018));
  const mg = g / 2;
  const seg = Math.max(8, Math.round(tam * 0.09));
  const gap = Math.max(7, Math.round(tam * 0.08));
  const paso = seg + gap;
  const guiones = [];
  for (let x = x0 + medioLado + gap * 0.6; x < x1 - medioLado - gap * 0.6; x += paso) {
    const xe = Math.min(x1 - medioLado - gap * 0.6, x + seg);
    if (xe - x >= 3) guiones.push([x, y0 - mg, xe, y0 + mg], [x, y1 - mg, xe, y1 + mg]);
  }
  for (let y = y0 + medioLado + gap * 0.6; y < y1 - medioLado - gap * 0.6; y += paso) {
    const ye = Math.min(y1 - medioLado - gap * 0.6, y + seg);
    if (ye - y >= 3) guiones.push([x0 - mg, y, x0 + mg, ye], [x1 - mg, y, x1 + mg, ye]);
  }
  return [
    figura({ rects: guiones, desde, hasta, color, capa: 29, nombre, ancho, alto, alpha: '&H28&' }),
    figura({ rects: esquinas, desde, hasta, color, capa: 30, nombre, ancho, alto, alpha: '&H00&' })
  ].filter(Boolean);
}

/** A ghost copy: each word stays hidden and fades in on its own spoken frame, never before it is said. */
function lineaFantasma({ palabras, desde, hasta, x, y, an, tam, fuente, color, alpha, blur, nombre, capa = 0, extra = '' }) {
  const txt = palabras.map((w) => {
    const o = ms(w.inicio - desde);
    return `{\\alpha&HFF&\\t(${o},${o + 140},\\alpha${alpha})}${escapar(w.texto)}`;
  }).join(' ');
  return `Dialogue: ${capa},${tiempoAss(desde)},${tiempoAss(hasta)},Base,${nombre},0,0,0,,{\\an${an}\\fn${fuente}\\fs${tam}\\fsp${-Math.round(tam * 0.04)}\\pos(${Math.round(x)},${Math.round(y)})\\bord0\\c${color}\\blur${blur}${extra}\\fad(0,90)}${txt}`;
}

const ESTILOS_SUBIDA = new Set(['01', '03', '05', '07']);

function elegibleSubida(ctx, eleccion) {
  if (ctx.sub?.entrada === 'corte' || ctx.editorial) return false;
  const modo = ctx.comp?.modo;
  if (modo !== 'lateral' && modo !== 'abierto' && modo !== 'libre') return false;
  if (!ESTILOS_SUBIDA.has(eleccion)) return false;
  if (eleccion === '03') return ctx.indice % 2 === 1;
  return true;
}

function subidaDeFila(ctx, f, i, filas) {
  if (!ctx.animarSubida) return null;
  const maxAbajo = i === filas.length - 1
    ? Math.max(0, ctx.alto - 6 - Math.ceil(f.rect.y1))
    : Math.max(0, Math.floor(f.huecoAbajo) - 1);
  const dy = Math.min(Math.round(f.tam * 0.24), maxAbajo);
  if (dy < 4) return null;
  const o0 = ms(f.l.palabras[0].inicio - ctx.frase.inicio);
  return { dy, o0, dur: 220 };
}

/** Applies Cine-local soft-rise \\move as the first position tag (so ASS honors it and never keeps a preceding \\pos). */
function aplicarSubida(eventos, subida) {
  if (!subida || !subida.dy) return eventos;
  return eventos.map((ev) => ev.replace(/\\pos\((-?\d+),(-?\d+)\)/, (_, x, y) => (
    `\\move(${x},${Number(y) + subida.dy},${x},${y},${subida.o0},${subida.o0 + subida.dur})`
  )));
}

/** One reading row: the shared painter's soft shadow plus crisp text, never a glyph outline. */
function fila(ctx, f, { capa = 0, extra = '', color, fuente, colores, mayus, an, subida = null } = {}) {
  return aplicarSubida(linea({
    palabras: f.l.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin,
    x: f.x, y: f.y, an: an ?? ANCLA[ctx.caja.alinear], tam: f.tam,
    fuente: fuente || f.l.fuente, color: color || f.l.color,
    colores: colores === undefined ? f.l.colores : colores,
    mayus: mayus === undefined ? f.l.mayus : mayus,
    capa, extra, nombre: ctx.nombre, c: ctx.sub
  }), subida);
}

/** All reading rows on their own layers (shadow 2+2i, text 3+2i), plus the depth layer and the geometry below.
 *
 * Every reading row is recorded as it is painted (`ctx.legibles`), so the knockout mask and the reading track are
 * built from the very same ink — its position, its size, its reveal — and never from a second layout.
 */
function eventosDeFilas(ctx, { detras = [], dibujos = [], ajuste, filas = ctx.filas } = {}) {
  const eventos = [...detras];
  const legibles = [];
  filas.forEach((f, i) => {
    const subida = subidaDeFila(ctx, f, i, filas);
    const o = { ...(subida ? { subida } : {}), ...((ajuste && ajuste(f, i)) || {}) };
    const capa = 2 + i * 2;
    const pintada = fila(ctx, f, { an: f.an, ...o, capa });
    legibles.push({ f, o, capa, eventos: pintada });
    eventos.push(...pintada);
  });
  ctx.legibles = legibles;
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

/** Where the decorative word of the depth treatment lands: its position, its size and its real ink box. */
function sitioPalabraDetras(ctx) {
  const clave = filaClave(ctx.filas);
  const x = (ctx.comp.sujeto?.cx ?? 0.5) * ctx.ancho, y = (ctx.comp.sujeto?.cy ?? 0.5) * ctx.alto;
  const tam = Math.max(clave.tam, Math.round(ctx.sub.tamanos.gigante * ctx.u), Math.round(ctx.u * 0.4));
  const c = ajustar({ l: clave.l, x, y, tam, ancho: ctx.ancho, alto: ctx.alto });
  return { clave, ...c, rect: rectFila(clave.l, c.tam, c.x, c.y, 'centro') };
}

/** A decorative giant word of the phrase, clipped by the silhouette. `excluir` drops it from the reading rows — the
 * common case — and is empty only for the phrase whose rare knockout cuts it by shape instead of by rectangle. */
function palabraDetras(ctx, { alpha = '', excluir = ctx.filas.map((f) => f.rect) } = {}) {
  const sitio = sitioPalabraDetras(ctx);
  const clip = iclipSilueta(ctx.comp.silueta || [], ctx.ancho, ctx.alto, excluir);
  return linea({
    palabras: sitio.clave.l.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin, x: sitio.x, y: sitio.y, an: 5, tam: sitio.tam,
    fuente: sitio.clave.l.fuente, color: ctx.COLOR.acento, colores: sitio.clave.l.colores, mayus: sitio.clave.l.mayus, capa: 0,
    extra: `${clip}${alpha}`, nombre: ctx.nombre, c: ctx.sub
  });
}

/**
 * The rare intentional overlap (S9): the depth word is allowed to pass behind the spoken ink, and a thin glyph halo
 * cuts it around the front glyphs so the reading never loses contrast. It is limited on purpose — only the depth
 * treatment, only a short phrase with a single short keyword, only a locked silhouette shot, and only where the word
 * really collides with a reading row. Everywhere else the rectangle exclusion stays exactly as it was.
 *
 * The depth word is painted outside the subject silhouette (`\iclip`), so the collision is measured on the ink that
 * is really visible: the word's box minus the silhouette cells. Both `f.rect` and `sitio.rect` are conservative
 * layout geometry (`ASC`/`DESC`/`anchoVisual`), not exact rendered glyph pixels, so a scale-aware overlap floor and
 * a reading-row area fraction filter out negligible estimated contact that would not actually intersect on screen.
 */
function recorteElegible(ctx, eleccion) {
  if (eleccion !== '01') return null;
  if (!ctx.comp?.silueta?.length || !ctx.comp?.sujeto) return null;
  if (ctx.frase.palabras.length > FRASE_CORTA) return null;
  const sitio = sitioPalabraDetras(ctx);
  if (sitio.clave.l.palabras.length !== 1 || String(sitio.clave.l.palabras[0].texto).length > CLAVE_PALABRA) return null;
  const celdas = ctx.comp.silueta.map(([x0, y0, x1, y1]) => ({ x0: x0 * ctx.ancho, y0: y0 * ctx.alto, x1: x1 * ctx.ancho, y1: y1 * ctx.alto }));
  let cruce = 0;
  let areaFilas = 0;
  for (const f of ctx.filas) {
    areaFilas += rectArea(f.rect);
    const comun = rectSolape(f.rect, sitio.rect);
    let area = rectArea(comun);
    if (!area) continue;
    for (const celda of celdas) area -= rectArea(rectSolape(comun, celda));
    cruce += Math.max(0, area);
  }
  const pisoEscala = Math.max(CRUCE_MINIMO, Math.round(CRUCE_BASE_1080 * (ctx.u / 1080) ** 2));
  if (cruce < pisoEscala || (areaFilas > 0 && cruce < areaFilas * CRUCE_FRACCION_FILAS)) return null;
  return { halo: haloRecorte(ctx.alto), cruce, sitio };
}

/** One reading row as the knockout mask paints it: the same ink, in white, grown by the halo and with no shadow. */
function filaMascara(ctx, { f, o, capa }, halo) {
  const [, texto] = fila(ctx, f, {
    ...o, capa, color: '&HFFFFFF&', colores: null, extra: `${o.extra || ''}\\bord${halo}\\3c&HFFFFFF&\\shd0`
  });
  return texto;
}

const PINTAR = {
  // 03 stack: the clean baseline — crisp text on the shared soft shadow, no outline.
  pila: (ctx) => eventosDeFilas(ctx, {
    ajuste: ctx.editorial?.clip ? () => ({ extra: ctx.editorial.clip }) : undefined
  }),

  // 04 selection: a thin lightly dashed rectangle outside the keyword glyphs with four luminous corner squares.
  seleccion: (ctx) => {
    const clave = filaClave(ctx.filas);
    return eventosDeFilas(ctx, {
      dibujos: marcoSeleccion({ fila: clave, desde: ctx.frase.inicio, hasta: ctx.frase.fin, color: ctx.COLOR.acento, nombre: ctx.nombre, ancho: ctx.ancho, alto: ctx.alto })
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
    const grosor = Math.max(2, Math.round(clave.tam * 0.03));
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
    const aire = Math.min(clave.huecoArriba, clave.huecoAbajo);
    const extra = aire >= 4 ? Math.max(2, Math.min(Math.round(clave.tam * 0.08), aire / 2 - 1)) : Math.max(0, aire - 1);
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
    const padArriba = Math.max(0, Math.min(clave.tam * 0.10, clave.huecoArriba - 1));
    const padAbajo = Math.max(0, Math.min(clave.tam * 0.10, clave.huecoAbajo - 1));
    const clip = `\\clip(0,${Math.round(limitar(clave.rect.y0 - padArriba, 0, ctx.alto))},${Math.round(ctx.ancho)},${Math.round(limitar(clave.rect.y1 + padAbajo, 0, ctx.alto))})`;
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

  // 01 behind the subject: either an editorial compact stack clipped behind a narrow stable object, or a decorative
  // keyword clipped by the real silhouette plus the readable phrase in front.
  detras: (ctx) => {
    if (ctx.editorial?.clip) {
      return eventosDeFilas(ctx, { ajuste: () => ({ extra: ctx.editorial.clip }) });
    }
    return ctx.comp.silueta
      ? eventosDeFilas(ctx, { detras: ctx.recorte ? [] : palabraDetras(ctx) })
      : eventosDeFilas(ctx);
  },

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
      const ext = extremosLinea(f.l);
      const x = limitar(cx + s.dx * ctx.ancho, ink / 2 + 2, ctx.ancho - ink / 2 - 2);
      const y = limitar(cy + s.dy * ctx.alto, (ext.asc + ext.desc) * f.tam + 2, ctx.alto - ext.desc * f.tam - 2);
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

/** Area-weighted [mean, p90, edge] contrast risk of light subtitles inside a normalized box. */
function riesgoCajaFondo(box, fondo) {
  const filas = fondo.length, cols = fondo[0].length;
  let peso = 0, sMedia = 0, sP90 = 0, sTex = 0;
  for (let f = 0; f < filas; f++) {
    const ry0 = f / filas, ry1 = (f + 1) / filas;
    const oy = Math.max(0, Math.min(box.y1, ry1) - Math.max(box.y0, ry0));
    if (!oy) continue;
    for (let c = 0; c < cols; c++) {
      const cx0 = c / cols, cx1 = (c + 1) / cols;
      const ox = Math.max(0, Math.min(box.x1, cx1) - Math.max(box.x0, cx0));
      if (!ox) continue;
      const cel = fondo[f][c];
      if (!Array.isArray(cel) || cel.length < 3) continue;
      const w = ox * oy;
      sMedia += w * cel[0]; sP90 += w * cel[1]; sTex += w * cel[2];
      peso += w;
    }
  }
  if (!peso) return 0;
  const media = sMedia / peso, p90 = sP90 / peso, tex = sTex / peso;
  return Math.max(0, media - 0.30) + Math.max(0, p90 - 0.62) * 1.1 + Math.max(0, tex - 0.10) * 1.5;
}

function riesgoVisualCaja(caja, fondo) {
  if (!Array.isArray(fondo) || !fondo.length || !Array.isArray(fondo[0])) return 0;
  let riesgo = riesgoCajaFondo(caja, fondo);
  // Centered wide boxes sit in the middle of the frame; dark side margins must not mask a busy centre.
  if (caja.alinear === 'centro' && caja.x1 - caja.x0 > 0.5) {
    const dx = (caja.x1 - caja.x0) * 0.2;
    riesgo = Math.max(riesgo, riesgoCajaFondo({ ...caja, x0: caja.x0 + dx, x1: caja.x1 - dx }, fondo));
  }
  return riesgo;
}

/**
 * One phrase painted for a Cine render: its main-track events plus, when the rare glyph knockout applies, the layers
 * that live on their own feeds — the rear ink (`retro`) and the thin halo mask (`mascara`) — and the foreground glyph
 * events the readable track is made of (`lectura`, exactly as they were painted).
 *
 * Mirrors eventosDeFrase's safe fallbacks (too little room beside the head → wider side → lower band).
 */
function solapeObjetoEditorial(filas, comp, ancho, alto) {
  if (!comp?.silueta?.length || !filas.length) return false;
  const celdas = comp.silueta.map(([x0, y0, x1, y1]) => ({
    x0: x0 * ancho, y0: y0 * alto, x1: x1 * ancho, y1: y1 * alto
  }));
  let areaFilas = 0, cruceTotal = 0, maxFraccionFila = 0, maxAnchoCruce = 0;
  for (const f of filas) {
    const areaF = rectArea(f.rect);
    if (!areaF) continue;
    areaFilas += areaF;
    let cruceFila = 0, anchoCruceFila = 0;
    for (const celda of celdas) {
      const sol = rectSolape(f.rect, celda);
      const a = rectArea(sol);
      if (!a) continue;
      cruceFila += a;
      anchoCruceFila = Math.max(anchoCruceFila, Math.min(f.rect.x1, celda.x1) - Math.max(f.rect.x0, celda.x0));
    }
    cruceTotal += cruceFila;
    maxFraccionFila = Math.max(maxFraccionFila, cruceFila / areaF);
    maxAnchoCruce = Math.max(maxAnchoCruce, anchoCruceFila / ancho);
  }
  return cruceTotal > 0 && areaFilas > 0 && cruceTotal / areaFilas <= 0.25 && maxFraccionFila <= 0.35 && maxAnchoCruce <= 0.24;
}

function lineasEditorialesDe(frase, sub, COLOR) {
  const k = estiloDeFrase(frase, 0, 'libre', sub).findIndex((l) => l.tipo === 'clave');
  const palabras = frase.palabras;
  if (palabras.length < 2 || palabras.length > FRASE_CORTA) return null;
  const baseLineas = estiloDeFrase(frase, 0, 'libre', sub);
  if (baseLineas.some((l) => l.colores?.length)) return null;
  let claveIdx = -1;
  if (k >= 0) {
    const wClave = baseLineas[k].palabras[0];
    claveIdx = palabras.indexOf(wClave);
  }
  if (claveIdx < 0) return null;
  const antes = palabras.slice(0, claveIdx);
  const despues = palabras.slice(claveIdx + 1);
  const grupos = [];
  if (antes.length === 2 && despues.length === 0) {
    grupos.push({ palabras: [antes[0]], tipo: 'linea' }, { palabras: [antes[1]], tipo: 'linea' });
  } else if (antes.length) {
    grupos.push({ palabras: antes, tipo: 'linea' });
  }
  grupos.push({ palabras: [palabras[claveIdx]], tipo: 'clave' });
  if (despues.length === 2 && antes.length === 0) {
    grupos.push({ palabras: [despues[0]], tipo: 'linea' }, { palabras: [despues[1]], tipo: 'linea' });
  } else if (despues.length) {
    grupos.push({ palabras: despues, tipo: 'linea' });
  }
  if (grupos.length < 2 || grupos.length > 3) return null;
  return grupos.map((g) => ({
    ...g,
    tier: 'gigante',
    fuente: sub.fuentes.fuerte,
    color: g.tipo === 'clave' ? COLOR.acento : COLOR.blanco
  }));
}

function planEditorialCine({ frase, indice, comp, ancho, alto, u, sub, COLOR, estilo }) {
  if (estilo || comp.modo === 'abajo') return null;
  if (frase.palabras.length < 2 || frase.palabras.length > FRASE_CORTA) return null;
  const objeto = esObjetoMeta(comp);
  const abierto = comp.modo === 'abierto' || comp.modo === 'libre';
  const detrasObjeto = objeto && esObjetoEstrechoCandidato(comp) && indice % 2 === 0;
  const editorialClaro = !objeto && !esPersonaComp(comp) && abierto && indice % 4 === 2;
  if (!detrasObjeto && !editorialClaro) return null;
  const lineas = lineasEditorialesDe(frase, sub, COLOR);
  if (!lineas) return null;
  const vertical = alto > ancho;
  const cajaNorm = { x0: 0.06, y0: vertical ? 0.22 : 0.14, x1: 0.94, y1: vertical ? 0.78 : 0.86, alinear: 'centro' };
  if (riesgoVisualCaja(cajaNorm, comp.fondo) >= UMBRAL_RIESGO_FONDO) return null;
  const caja = px(cajaNorm, ancho, alto);
  const filas = maquetarFilas({ lineas, caja, u, sub, ancho, alto, hueco: HUECO_EDITORIAL });
  if (filas.some((f) => f.tam < Math.round(sub.tamanos.grande * u * 0.85))) return null;
  if (detrasObjeto) {
    if (!solapeObjetoEditorial(filas, comp, ancho, alto)) return null;
    return {
      eleccion: '01',
      comp: { ...comp, modo: 'libre', cajas: [cajaNorm] },
      caja,
      lineas,
      filas,
      clip: iclipSilueta(comp.silueta, ancho, alto, [])
    };
  }
  return {
    eleccion: '03',
    comp: { ...comp, modo: 'libre', cajas: [cajaNorm] },
    caja,
    lineas,
    filas,
    clip: null
  };
}

export function escenaDeFraseCine(frase, { indice = 0, composicion, ancho, alto, config = {}, estilo = null }) {
  const sub = cfg('subtitulos', config);
  const COLOR = COLOR_DE(sub);
  const u = Math.min(ancho, alto);
  let comp = composicion || composicionDePlano(null);
  const editorial = planEditorialCine({ frase, indice, comp, ancho, alto, u, sub, COLOR, estilo });
  if (editorial) {
    const eleccion = editorial.eleccion;
    const ctx = {
      frase, indice, comp: editorial.comp, caja: editorial.caja, lineas: editorial.lineas, filas: editorial.filas,
      ancho, alto, u, sub, COLOR, nombre: `cine-${eleccion}`, editorial, recorte: null, animarSubida: false
    };
    const eventos = PINTAR_POR_ID[eleccion](ctx);
    const legibles = ctx.legibles || [];
    return {
      estilo: eleccion,
      eventos,
      lectura: legibles.map((r) => r.eventos.at(-1)),
      retro: [],
      mascara: [],
      recorte: null
    };
  }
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
    destino = comp.cajas[0];
    encajadas = encajar(lineas, lado(destino), u, sub) || lineas;
  }
  // Content-derived contrast guard (Cine only): when the sampled luminance/texture grid shows the chosen box is
  // bright and visually busy, prefer a clean lower region and the quiet readable stack instead of painting strokes.
  const riesgoActual = !estilo ? riesgoVisualCaja(destino, comp.fondo) : 0;
  if (riesgoActual >= UMBRAL_RIESGO_FONDO) {
    const vertical = alto > ancho;
    const candidatas = [
      ...comp.cajas.filter((c) => c !== destino).map((c) => ({ caja: c, modo: comp.modo })),
      ...[
        { x0: 0.08, y0: vertical ? 0.66 : 0.76, x1: 0.92, y1: vertical ? 0.84 : 0.955, alinear: 'centro' },
        { x0: 0.08, y0: vertical ? 0.60 : 0.62, x1: 0.92, y1: vertical ? 0.78 : 0.90, alinear: 'centro' },
        { x0: 0.05, y0: vertical ? 0.64 : 0.68, x1: 0.44, y1: vertical ? 0.84 : 0.94, alinear: 'centro' },
        { x0: 0.56, y0: vertical ? 0.64 : 0.68, x1: 0.95, y1: vertical ? 0.84 : 0.94, alinear: 'centro' }
      ].map((caja) => ({ caja, modo: 'abajo' }))
    ];
    let mejor = null;
    for (const op of candidatas) {
      const r = riesgoVisualCaja(op.caja, comp.fondo);
      if (r > riesgoActual - MARGEN_MEJORA_FONDO) continue;
      const linOp = estiloDeFrase(frase, indice, op.modo, sub);
      const encOp = encajar(linOp, lado(op.caja), u, sub);
      if (!encOp) continue;
      if (r < 0.12) { mejor = { ...op, lineas: linOp, encajadas: encOp, r }; break; }
      if (!mejor || r < mejor.r) mejor = { ...op, lineas: linOp, encajadas: encOp, r };
    }
    if (mejor) {
      comp = { ...comp, modo: mejor.modo, cajas: [mejor.caja] };
      destino = mejor.caja;
      lineas = mejor.lineas;
      encajadas = mejor.encajadas;
    }
  }
  lineas = encajadas.map((l) => sinCaja(l, COLOR.acento));
  const eleccion = estilo || elegirEstiloCine({ frase, indice, comp });
  const cajaUnica = px(destino, ancho, alto);
  const ctx = { frase, indice, comp, caja: cajaUnica, lineas, ancho, alto, u, sub, COLOR, nombre: `cine-${eleccion}` };
  // Reserve additional leading for the dashed frame and handles, not for ordinary compact stacks.
  ctx.filas = maquetarFilas(eleccion === '04' ? { ...ctx, hueco: 0.16 } : ctx);
  ctx.animarSubida = elegibleSubida(ctx, eleccion);
  // The knockout decision comes before painting: the depth treatment must know whether its word may cross the rows.
  ctx.recorte = recorteElegible(ctx, eleccion);
  const eventos = PINTAR_POR_ID[eleccion](ctx);
  const legibles = ctx.legibles || [];
  return {
    estilo: eleccion,
    eventos,
    lectura: legibles.map((r) => r.eventos.at(-1)),
    retro: ctx.recorte ? palabraDetras(ctx, { excluir: [] }) : [],
    mascara: ctx.recorte ? legibles.map((r) => filaMascara(ctx, r, ctx.recorte.halo)) : [],
    recorte: ctx.recorte ? { halo: ctx.recorte.halo, cruce: Math.round(ctx.recorte.cruce) } : null
  };
}

/** The ASS events of one phrase on the main track (the rear ink of a knocked-out phrase travels on its own feed). */
export function eventosDeFraseCine(frase, opciones = {}) {
  return escenaDeFraseCine(frase, opciones).eventos;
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

/** Every Cine phrase (and script title) painted for one render, in reading order. */
function escenasCine({ frases, titulos = [], composiciones = [], ancho, alto, sub }) {
  const ninguno = !sub.activo || sub.colocacion === 'ninguno';
  const banda = sub.colocacion === 'franja' ? composicionDePlano(null, alto > ancho ? 'vertical' : 'horizontal') : null;
  const sitio = (plano) => banda || composiciones[plano];
  const escenas = ninguno ? [] : frases.map((f, indice) => escenaDeFraseCine(f, { indice, composicion: sitio(f.plano), ancho, alto, config: sub }));
  (ninguno || sub.titulosGuion === 'nunca' ? [] : titulosCine(titulos, frases, sub)).forEach((t, k) => {
    const palabras = t.lineas.map((texto, i) => ({ texto, inicio: t.inicio + i * 0.12, fin: t.fin }));
    const frase = { palabras, inicio: t.inicio, fin: t.fin, final: false };
    escenas.push(escenaDeFraseCine(frase, { indice: k, composicion: sitio(t.plano), ancho, alto, config: sub, estilo: '03' }));
  });
  return escenas;
}

const CABECERA_ASS = (ancho, alto) => [
  '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${ancho}`, `PlayResY: ${alto}`, 'WrapStyle: 2', 'ScaledBorderAndShadow: yes', '',
  '[V4+ Styles]',
  'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
  'Style: Base,Poppins SemiBold,80,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1',
  '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'
];

/**
 * Every document a Cine render writes, from one single pass of the same painting:
 *
 *  - `principal` — the main track: reading rows, geometry and ghosts (never the rear ink of a knocked-out phrase).
 *  - `trasero` — the rear ink of the knocked-out phrases, burned on its own feed over the clean video.
 *  - `mascara` — the thin glyph halo of their spoken ink, as a white mask on black (the alpha of the rear feed).
 *  - `lectura` — only the foreground glyphs, for auditing the reading (T6) without any decoration.
 *
 * `recortes` is how many phrases are knocked out: at 0 the render keeps the single clean feed and none of the extra
 * documents is needed, so the common case stays exactly as it was.
 */
export function documentosCine({ frases, titulos = [], composiciones = [], ancho, alto, config = {} }) {
  const sub = cfg('subtitulos', config);
  const escenas = escenasCine({ frases, titulos, composiciones, ancho, alto, sub });
  const documento = (eventos) => [...CABECERA_ASS(ancho, alto), ...eventos, ''].join('\n');
  return {
    principal: documento(escenas.flatMap((e) => e.eventos)),
    trasero: documento(escenas.flatMap((e) => e.retro)),
    mascara: documento(escenas.flatMap((e) => e.mascara)),
    lectura: documento(escenas.flatMap((e) => e.lectura)),
    recortes: escenas.filter((e) => e.recorte).length
  };
}

/** The whole .ass document of the main Cine track: phrases through the ten treatments, titles kept readable. */
export function subtitulosAssCine(opciones) {
  return documentosCine(opciones).principal;
}

/**
 * The FFmpeg filter graph of a Cine render, in the work folder (relative names, `fontsdir=fuentes`).
 *
 * Without an eligible knockout it is the single clean feed the render has always used. With one, the clean textured
 * video is split: one feed burns the rear ink, a black feed renders only the thin glyph halo as a mask, and the rear
 * feed is composited back with that mask as its alpha — so the halo is not painted, it is the clean video showing
 * through, pixel for pixel. The mask is thresholded to pure black and white: a half-covered pixel would let rear ink
 * and video blend instead of switching. The main document paints the spoken ink on top.
 *
 * `maskedmerge` would read as the natural filter, but it merges the chroma planes half and half whatever the mask says
 * (observed on FFmpeg 9.1: a white mask still averages U/V), which would tint the rear ink; the alpha composite keeps
 * the ink's own colour.
 */
export function grafoSubtitulosCine({
  texturas = 'null', ancho, alto, fps, recortes = 0,
  principal = 'subtitulos.ass', trasero = 'subtitulos-trasero.ass', mascara = 'subtitulos-mascara.ass'
} = {}) {
  if (!recortes) return `[0:v]${texturas},ass=${principal}:fontsdir=fuentes[v]`;
  return [
    `[0:v]${texturas},format=yuv420p[rec_video]`,
    '[rec_video]split=2[rec_bajo][rec_atras]',
    `[rec_atras]ass=${trasero}:fontsdir=fuentes,format=yuva420p[rec_tinta]`,
    `color=black:s=${ancho}x${alto}:r=${fps},ass=${mascara}:fontsdir=fuentes,format=gray,negate,lut=y='if(gt(val,127),255,0)'[rec_halo]`,
    '[rec_tinta][rec_halo]alphamerge[rec_capa]',
    '[rec_bajo][rec_capa]overlay=format=yuv420[rec_plano]',
    `[rec_plano]ass=${principal}:fontsdir=fuentes[v]`
  ].join(';');
}
