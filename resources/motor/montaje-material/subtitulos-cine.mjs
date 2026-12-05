// Cine adaptive subtitles: the ten audiovisual treatments of the Cine style, chosen by the shot's composition and
// geometry. This module never changes the standard path (acabado.mjs); montaje.mjs picks it only for the Cine
// audiovisual style (exact `estiloUsuario.id`), with `estiloCine: false` as the explicit opt-out.
//
// Readability first: the reading line always shows every spoken word exactly once, on its spoken frame, in a safe
// spot. The loud depth treatments («behind the subject», the sandwich) are reserved for short phrases and only use a
// real silhouette clip (from espacio-texto.py) on explicitly locked framings or true stills; otherwise the common
// stack is used. Longer speech keeps the common stack everywhere. `colocacion: franja` and `ninguno` keep their
// existing meaning.
import {
  cfg, COLOR_DE, ANCLA, estiloDeFrase, linea, tamano, encajar, anchoInk, ms, tiempoAss, escapar,
  limitar, composicionDePlano, eventosDeFrase, titulosEnSilencio
} from './acabado.mjs';

/** The ten alternatives, in reference order, keyed by their two-digit id. */
export const ESTILOS_CINE = {
  '01': 'detras',   // subject behind: a silhouette-clipped keyword plus the readable phrase in front
  '02': 'sandwich', // clipped keyword behind the subject, accent plate and the phrase in front
  '03': 'pila',     // thick stacked text (the common readable baseline)
  '04': 'contorno', // giant outline-only word
  '05': 'impacto',  // impact word that slams in with a selection flash
  '06': 'tarjetas', // nested cards behind the label
  '07': 'perspectiva', // tilted perspective text
  '08': 'recorte',  // negative window: a shaped scrim with a real transparency window and a solid word
  '09': 'eco',      // ghost echoes that fade in with their own spoken word
  '10': 'orbita'    // words arranged around the subject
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
  // Big open shots: giant outline or echo.
  if (abierto) return indice % 3 === 0 ? '04' : '09';
  // Lateral / sides: the common stack and its accents.
  if (indice % 3 === 0) return '03';
  if (indice % 3 === 1) return '06';
  if (corta && indice % 6 === 5) return '08';
  if (corta && indice % 5 === 4) return '05';
  return '07';
}

const px = (c, ancho, alto) => ({ x0: c.x0 * ancho, y0: c.y0 * alto, x1: c.x1 * ancho, y1: c.y1 * alto, alinear: c.alinear });
const INTERLINEA = 0.52;

const dibujoRelleno = (x0, y0, x1, y1) => `m ${Math.round(x0)} ${Math.round(y0)} l ${Math.round(x1)} ${Math.round(y0)} ${Math.round(x1)} ${Math.round(y1)} ${Math.round(x0)} ${Math.round(y1)}`;

/** A filled card with an optional transparency window, drawn in ABSOLUTE screen coordinates.
 *
 * Vector drawings under `\an5` are laid out like text and end up offset by their own bounding box, so the card is
 * drawn with `\an7\pos(0,0)` and screen pixels: it lands exactly where it is asked to land.
 *
 * `ventana` (0..0.45, fraction of `h`) carves a genuine transparency window: the outer rectangle is drawn clockwise
 * and the inner one counter-clockwise, which libass fills as a hole (non-zero winding). The video then shows through
 * the window; it is a shaped window, not a glyph-contoured knockout.
 */
export function scrim({ x, y, w, h, color, alpha = '&H00&', desde, hasta, capa, nombre = '', ventana = 0 }) {
  const x0 = x - w / 2, y0 = y - h / 2, x1 = x + w / 2, y1 = y + h / 2;
  const hueco = ventana > 0
    ? (() => {
        const dx = Math.max(2, w * ventana), dy = Math.max(2, h * ventana);
        const ix0 = x0 + dx, iy0 = y0 + dy, ix1 = x1 - dx, iy1 = y1 - dy;
        if (ix1 <= ix0 || iy1 <= iy0) return '';
        // Counter-clockwise inner contour: libass fills it as a hole.
        return ` m ${Math.round(ix0)} ${Math.round(iy0)} l ${Math.round(ix0)} ${Math.round(iy1)} ${Math.round(ix1)} ${Math.round(iy1)} ${Math.round(ix1)} ${Math.round(iy0)}`;
      })()
    : '';
  return `Dialogue: ${capa},${tiempoAss(desde)},${tiempoAss(hasta)},Base,${nombre},0,0,0,,{\\an7\\pos(0,0)\\bord0\\c${color}\\alpha${alpha}\\fad(0,90)\\p1}${dibujoRelleno(x0, y0, x1, y1)}${hueco}{\\p0}`;
}

/** The selection flash of the impact style, in screen coordinates (see `scrim` for why the anchor is 7). */
function seleccionAbsoluta({ x, y, w, h, desde, hasta, inicio, color, capa = 0, nombre = '' }) {
  const x0 = x - w / 2, y0 = y - h / 2, x1 = x + w / 2, y1 = y + h / 2;
  const g = Math.max(2, Math.round(h * 0.024));
  const r = Math.max(3, Math.round(h * 0.048));
  const rects = [];
  const caja = (ax0, ay0, ax1, ay1) => `m ${Math.round(ax0)} ${Math.round(ay0)} l ${Math.round(ax1)} ${Math.round(ay0)} ${Math.round(ax1)} ${Math.round(ay1)} ${Math.round(ax0)} ${Math.round(ay1)}`;
  for (let px = x0 + r; px < x1 - r; px += 17) rects.push(caja(px, y0 - g / 2, Math.min(x1 - r, px + 9), y0 + g / 2), caja(px, y1 - g / 2, Math.min(x1 - r, px + 9), y1 + g / 2));
  for (let py = y0 + r; py < y1 - r; py += 17) rects.push(caja(x0 - g / 2, py, x0 + g / 2, Math.min(y1 - r, py + 9)), caja(x1 - g / 2, py, x1 + g / 2, Math.min(y1 - r, py + 9)));
  for (const [qx, qy] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) rects.push(caja(qx - r, qy - r, qx + r, qy + r));
  const o = ms(inicio - desde);
  return `Dialogue: ${capa},${tiempoAss(desde)},${tiempoAss(hasta)},Base,${nombre},0,0,0,,{\\an7\\pos(0,0)\\bord0\\c${color}\\alpha&HFF&\\fscx30\\fscy30\\t(${o},${o + 110},\\alpha&H00&\\fscx100\\fscy100)\\fad(0,90)\\p1}${rects.join(' ')}{\\p0}`;
}

/** A real inverse clip (\\iclip) of the silhouette. ASS drawing clips are SCREEN-ABSOLUTE: the path is in script
 * pixels, never relative to the text position, so the silhouette coordinates are used as they are.
 */
export function iclipSilueta(silueta, ancho, alto) {
  const path = silueta.map(([x0, y0, x1, y1]) => {
    const X0 = Math.round(x0 * ancho), Y0 = Math.round(y0 * alto);
    const X1 = Math.round(x1 * ancho), Y1 = Math.round(y1 * alto);
    return `m ${X0} ${Y0} l ${X1} ${Y0} ${X1} ${Y1} ${X0} ${Y1}`;
  }).join(' ');
  return `\\iclip(${path})`;
}

/** A ghost copy: each word stays hidden and fades in on its own spoken frame, never before it is said. */
function lineaFantasma({ palabras, desde, hasta, x, y, an, tam, fuente, color, alpha, blur, nombre, capa = 0 }) {
  const txt = palabras.map((w) => {
    const o = ms(w.inicio - desde);
    return `{\\alpha&HFF&\\t(${o},${o + 140},\\alpha${alpha})}${escapar(w.texto)}`;
  }).join(' ');
  return `Dialogue: ${capa},${tiempoAss(desde)},${tiempoAss(hasta)},Base,${nombre},0,0,0,,{\\an${an}\\fn${fuente}\\fs${tam}\\fsp${-Math.round(tam * 0.04)}\\pos(${Math.round(x)},${Math.round(y)})\\bord0\\c${color}\\blur${blur}\\fad(0,90)}${txt}`;
}

/**
 * Keeps a line inside the frame: shrinks it only when its ink would overflow, then clamps its position so no glyph
 * is cut by the border (the reference's big words never bleed off screen).
 */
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
  return {
    tam: t,
    x: limitar(x, Math.min(xMin, xMax), Math.max(xMin, xMax)),
    y: limitar(y, margenY + medio, alto - margenY - medio)
  };
}

/**
 * ASS events of one phrase, treated with the Cine style chosen for its shot. Mirrors eventosDeFrase's safe fallbacks
 * (too little room beside the head → wider side → lower band) but paints through the ten treatments.
 */
export function eventosDeFraseCine(frase, { indice = 0, composicion, ancho, alto, config = {} }) {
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
  lineas = encajadas;
  const estilo = elegirEstiloCine({ frase, indice, comp });
  const cajaUnica = px(comp.cajas.length > 1
    ? [...comp.cajas].sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0))[0]
    : comp.cajas[0], ancho, alto);
  return PINTAR_POR_ID[estilo]({ frase, indice, comp, caja: cajaUnica, lineas, ancho, alto, u, sub, COLOR });
}

const tamDe = (l, caja, u, sub) => tamano(l, (caja.x1 - caja.x0) * (l.caja ? 0.8 : 1), u, sub);

/** The keyword line of a phrase (a number or the longest word), else its first line. */
function lineaClave(lineas) {
  return lineas.find((l) => l.tipo === 'clave') || lineas[0];
}

/** Stacked layout: computes each line's size and vertical position, then paints it. */
function apilar({ ctx, pintar, extraPre = [], extraPost = [], capaBase = 0 }) {
  const { lineas, caja, u, sub } = ctx;
  let tams = lineas.map((l) => tamDe(l, caja, u, sub));
  // Never let the stack run past the frame: it shrinks as a whole before its lines start bleeding.
  const total = tams.reduce((s, t) => s + t * INTERLINEA, 0);
  const maxAlto = ctx.alto * 0.88;
  if (total > maxAlto) tams = tams.map((t) => Math.max(10, Math.floor(t * maxAlto / total)));
  const alto_ = tams.reduce((s, t) => s + t * INTERLINEA, 0);
  let y = limitar((caja.y0 + caja.y1) / 2 - alto_ / 2, 0.05 * ctx.alto, 0.95 * ctx.alto - alto_) + tams[0] * INTERLINEA / 2;
  const eventos = [...extraPre];
  lineas.forEach((l, i) => {
    const x = caja.alinear === 'izquierda' ? caja.x0 : caja.alinear === 'derecha' ? caja.x1 : (caja.x0 + caja.x1) / 2;
    eventos.push(...pintar(l, x, y, i, tams[i], capaBase + i * 2));
    if (i + 1 < lineas.length) y += (tams[i] * INTERLINEA + tams[i + 1] * INTERLINEA) / 2;
  });
  return [...eventos, ...extraPost];
}

const PINTAR = {
  // 03 thick stack: the common baseline with a thick dark outline.
  pila: (ctx) => apilar({
    ctx,
    pintar: (l, x, y, i, tam, capa) => linea({
      palabras: l.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin, x, y, an: ANCLA[ctx.caja.alinear], tam,
      fuente: l.fuente, color: l.color, colores: l.colores, mayus: l.mayus, caja: l.caja, capa,
      extra: l.caja ? '' : `\\bord${Math.round(tam * 0.18)}\\3c${ctx.COLOR.negro}`, nombre: 'cine-03', c: ctx.sub
    })
  }),

  // 04 giant outline: transparent fill, thick outline, always inside the frame.
  contorno: (ctx) => apilar({
    ctx,
    pintar: (l, x, y, i, tam, capa) => {
      const bruto = l.tipo === 'clave' ? Math.round(ctx.sub.tamanos.gigante * ctx.u) : tam;
      const c = ajustar({ l, x, y, tam: bruto, ancho: ctx.ancho, alto: ctx.alto, alinear: ctx.caja.alinear });
      return linea({
        palabras: l.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin, x: c.x, y: c.y, an: ANCLA[ctx.caja.alinear], tam: c.tam,
        fuente: l.fuente, color: ctx.COLOR.acento, colores: l.colores, mayus: l.mayus, capa,
        extra: `\\bord${Math.round(c.tam * 0.14)}\\3c${ctx.COLOR.blanco}\\1a&HFF&`, nombre: 'cine-04', c: ctx.sub
      });
    }
  }),

  // 05 impact word: the keyword slams with a selection flash.
  impacto: (ctx) => apilar({
    ctx,
    pintar: (l, x, y, i, tam, capa) => {
      const esClave = l.tipo === 'clave';
      const o = ms(l.palabras[0].inicio - ctx.frase.inicio);
      const extra = esClave ? `\\fscx128\\fscy128\\t(${o},${o + 140},\\fscx100\\fscy100)` : '';
      const eventos = [];
      if (esClave) {
        const wBox = Math.round(anchoInk(l, tam) + tam * 0.2), hBox = Math.round(tam * 0.66);
        eventos.push(seleccionAbsoluta({ x, y, w: wBox, h: hBox, desde: ctx.frase.inicio, hasta: ctx.frase.fin, inicio: l.palabras[0].inicio, color: ctx.COLOR.acento, capa, nombre: 'cine-05' }));
      }
      eventos.push(...linea({
        palabras: l.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin, x, y, an: ANCLA[ctx.caja.alinear], tam,
        fuente: l.fuente, color: l.color, colores: l.colores, mayus: l.mayus, capa, extra, nombre: 'cine-05', c: ctx.sub
      }));
      return eventos;
    }
  }),

  // 06 nested cards: two filled cards behind the label.
  tarjetas: (ctx) => apilar({
    ctx,
    capaBase: 2,
    extraPre: (() => {
      const l = lineaClave(ctx.lineas);
      const tam = tamDe(l, ctx.caja, ctx.u, ctx.sub);
      const x = ctx.caja.x0 + (ctx.caja.x1 - ctx.caja.x0) / 2, y = ctx.caja.y0 + (ctx.caja.y1 - ctx.caja.y0) / 2;
      const w = Math.min(ctx.ancho * 0.9, anchoInk(l, tam) + tam * 0.7), h = tam * 0.78;
      return [
        scrim({ x: limitar(x + tam * 0.06, w / 2, ctx.ancho - w / 2), y: limitar(y + tam * 0.06, h, ctx.alto - h * 0.2), w, h, color: ctx.COLOR.negro, alpha: '&H20&', desde: ctx.frase.inicio, hasta: ctx.frase.fin, capa: 0, nombre: 'cine-06' }),
        scrim({ x: limitar(x, w / 2, ctx.ancho - w / 2), y, w: w - tam * 0.16, h: h - tam * 0.14, color: ctx.COLOR.acento, alpha: '&HC0&', desde: ctx.frase.inicio, hasta: ctx.frase.fin, capa: 1, nombre: 'cine-06' })
      ];
    })(),
    pintar: (l, x, y, i, tam, capa) => linea({
      palabras: l.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin, x, y, an: ANCLA[ctx.caja.alinear], tam,
      fuente: l.fuente, color: l.color, colores: l.colores, mayus: l.mayus, caja: l.caja, capa,
      nombre: 'cine-06', c: ctx.sub
    })
  }),

  // 07 perspective: the keyword leans back with a shear.
  perspectiva: (ctx) => apilar({
    ctx,
    pintar: (l, x, y, i, tam, capa) => {
      const esClave = l.tipo === 'clave';
      return linea({
        palabras: l.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin, x, y, an: ANCLA[ctx.caja.alinear], tam,
        fuente: l.fuente, color: l.color, colores: l.colores, mayus: l.mayus, caja: l.caja, capa,
        extra: esClave ? `\\frz${i % 2 ? 4 : -4}\\fax${i % 2 ? -0.14 : 0.14}` : '', nombre: 'cine-07', c: ctx.sub
      });
    }
  }),

  // 08 ventana negativa: a scrim with a REAL transparency window (the video shows through) and a solid word.
  // The window is a shape, not a glyph-contoured knockout: ASS cannot cut a hole in the shape of the letters.
  recorte: (ctx) => apilar({
    ctx,
    capaBase: 2,
    extraPre: (() => {
      const l = lineaClave(ctx.lineas);
      const tam = tamDe(l, ctx.caja, ctx.u, ctx.sub);
      const x = ctx.caja.x0 + (ctx.caja.x1 - ctx.caja.x0) / 2, y = ctx.caja.y0 + (ctx.caja.y1 - ctx.caja.y0) / 2;
      const w = Math.min(ctx.ancho * 0.9, anchoInk(l, tam) + tam * 0.6), h = tam * 0.86;
      return [scrim({ x: limitar(x, w / 2, ctx.ancho - w / 2), y, w, h, color: ctx.COLOR.negro, alpha: '&H18&', desde: ctx.frase.inicio, hasta: ctx.frase.fin, capa: 0, nombre: 'cine-08', ventana: 0.1 })];
    })(),
    pintar: (l, x, y, i, tam, capa) => linea({
      palabras: l.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin, x, y, an: ANCLA[ctx.caja.alinear], tam,
      fuente: l.fuente, color: l.color, colores: l.colores, mayus: l.mayus, capa,
      extra: `\\bord${Math.max(2, Math.round(tam * 0.05))}\\3c${ctx.COLOR.negro}`, nombre: 'cine-08', c: ctx.sub
    })
  }),

  // 09 echo: ghost copies that fade in word by word, never before the word is said.
  eco: (ctx) => apilar({
    ctx,
    capaBase: 2,
    pintar: (l, x, y, i, tam, capa) => {
      const eventos = [];
      const esClave = l.tipo === 'clave';
      if (esClave) {
        const ecos = [
          { dx: 0.9, escala: 0.92, color: ctx.COLOR.acento, alpha: '&H70&', blur: 8 },
          { dx: 1.7, escala: 0.82, color: ctx.COLOR.blanco, alpha: '&HA0&', blur: 14 }
        ];
        ecos.forEach((e, k) => {
          const c = ajustar({ l, x: x - tam * e.dx, y, tam: Math.round(tam * e.escala), ancho: ctx.ancho, alto: ctx.alto, alinear: ctx.caja.alinear });
          eventos.push(lineaFantasma({ palabras: l.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin, x: c.x, y: c.y, an: ANCLA[ctx.caja.alinear], tam: c.tam, fuente: l.fuente, color: e.color, alpha: e.alpha, blur: e.blur, nombre: 'cine-09', capa: 0 + k }));
        });
      }
      eventos.push(...linea({
        palabras: l.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin, x, y, an: ANCLA[ctx.caja.alinear], tam,
        fuente: l.fuente, color: l.color, colores: l.colores, mayus: l.mayus, caja: l.caja, capa,
        nombre: 'cine-09', c: ctx.sub
      }));
      return eventos;
    }
  }),

  // 01 behind the subject: a decorative keyword clipped by the real silhouette, plus the readable phrase in front.
  // The clipped word is a visual treatment; the reading always survives in an unobscured line.
  detras: (ctx) => {
    const clave = lineaClave(ctx.lineas);
    const x = (ctx.comp.sujeto?.cx ?? 0.5) * ctx.ancho, y = (ctx.comp.sujeto?.cy ?? 0.5) * ctx.alto;
    const decor = ajustar({ l: clave, x, y, tam: Math.round(ctx.sub.tamanos.gigante * ctx.u), ancho: ctx.ancho, alto: ctx.alto });
    const clip = iclipSilueta(ctx.comp.silueta, ctx.ancho, ctx.alto);
    const detras = linea({
      palabras: clave.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin, x: decor.x, y: decor.y, an: 5, tam: decor.tam,
      fuente: clave.fuente, color: ctx.COLOR.acento, colores: clave.colores, mayus: clave.mayus, capa: 0,
      extra: clip, nombre: 'cine-01', c: ctx.sub
    });
    const legible = apilar({
      ctx,
      capaBase: 2,
      pintar: (l, x2, y2, i, tam, capa) => linea({
        palabras: l.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin, x: x2, y: y2, an: ANCLA[ctx.caja.alinear], tam,
        fuente: l.fuente, color: l.color, colores: l.colores, mayus: l.mayus, caja: l.caja, capa,
        extra: l.caja ? '' : `\\bord${Math.round(tam * 0.14)}\\3c${ctx.COLOR.negro}`, nombre: 'cine-01', c: ctx.sub
      })
    });
    return [...detras, ...legible];
  },

  // 02 sandwich: a clipped keyword behind the subject, an accent plate and the phrase in front of both.
  sandwich: (ctx) => {
    const clave = lineaClave(ctx.lineas);
    const x = (ctx.comp.sujeto?.cx ?? 0.5) * ctx.ancho, y = (ctx.comp.sujeto?.cy ?? 0.5) * ctx.alto;
    const decor = ajustar({ l: clave, x, y, tam: Math.round(ctx.sub.tamanos.gigante * ctx.u), ancho: ctx.ancho, alto: ctx.alto });
    const clip = iclipSilueta(ctx.comp.silueta, ctx.ancho, ctx.alto);
    const detras = linea({
      palabras: clave.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin, x: decor.x, y: decor.y, an: 5, tam: decor.tam,
      fuente: clave.fuente, color: ctx.COLOR.acento, colores: clave.colores, mayus: clave.mayus, capa: 0,
      extra: `${clip}\\alpha&H60&`, nombre: 'cine-02', c: ctx.sub
    });
    const anchoCaja = ctx.caja.x1 - ctx.caja.x0, altoCaja = Math.max(tamDe(clave, ctx.caja, ctx.u, ctx.sub) * 1.5, 40);
    const placa = scrim({
      x: limitar((ctx.caja.x0 + ctx.caja.x1) / 2, anchoCaja / 2, ctx.ancho - anchoCaja / 2),
      y: ctx.caja.y0 + (ctx.caja.y1 - ctx.caja.y0) / 2,
      w: anchoCaja, h: altoCaja, color: ctx.COLOR.negro, alpha: '&H30&',
      desde: ctx.frase.inicio, hasta: ctx.frase.fin, capa: 1, nombre: 'cine-02'
    });
    const delante = apilar({
      ctx,
      capaBase: 2,
      pintar: (l, x2, y2, i, tam, capa) => linea({
        palabras: l.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin, x: x2, y: y2, an: ANCLA[ctx.caja.alinear], tam,
        fuente: l.fuente, color: l.color, colores: l.colores, mayus: l.mayus, caja: l.caja, capa, nombre: 'cine-02', c: ctx.sub
      })
    });
    return [...detras, placa, ...delante];
  },

  // 10 orbit: short units arranged around the subject, always kept inside the frame.
  orbita: (ctx) => {
    const unidades = ctx.lineas.slice(0, 3);
    const cx = (ctx.comp.sujeto?.cx ?? 0.5) * ctx.ancho, cy = (ctx.comp.sujeto?.cy ?? 0.5) * ctx.alto;
    const radios = [
      { an: 6, dx: -0.22, dy: -0.1 },
      { an: 4, dx: 0.22, dy: -0.1 },
      { an: 5, dx: 0, dy: 0.16 }
    ];
    const eventos = [];
    unidades.forEach((l, i) => {
      const r = radios[i % radios.length];
      const c = ajustar({ l, x: cx + r.dx * ctx.ancho, y: cy + r.dy * ctx.alto, tam: tamDe(l, ctx.caja, ctx.u, ctx.sub), ancho: ctx.ancho, alto: ctx.alto, alinear: r.an === 6 ? 'derecha' : r.an === 4 ? 'izquierda' : 'centro' });
      eventos.push(...linea({
        palabras: l.palabras, desde: ctx.frase.inicio, hasta: ctx.frase.fin, x: c.x, y: c.y, an: r.an, tam: c.tam,
        fuente: l.fuente, color: l.color, colores: l.colores, mayus: l.mayus, capa: i * 2, nombre: 'cine-10', c: ctx.sub
      }));
    });
    return eventos;
  }
};

/** The ten alternatives, keyed by id so the selector can call them directly. */
const PINTAR_POR_ID = {
  '01': PINTAR.detras, '02': PINTAR.sandwich, '03': PINTAR.pila, '04': PINTAR.contorno, '05': PINTAR.impacto,
  '06': PINTAR.tarjetas, '07': PINTAR.perspectiva, '08': PINTAR.recorte, '09': PINTAR.eco, '10': PINTAR.orbita
};

/** The whole .ass document for the Cine treatment: phrases through the ten treatments, script titles kept readable. */
export function subtitulosAssCine({ frases, titulos = [], composiciones = [], ancho, alto, config = {} }) {
  const sub = cfg('subtitulos', config);
  const ninguno = !sub.activo || sub.colocacion === 'ninguno';
  const banda = sub.colocacion === 'franja' ? composicionDePlano(null, alto > ancho ? 'vertical' : 'horizontal') : null;
  const sitio = (plano) => banda || composiciones[plano];
  const eventos = ninguno ? [] : frases.flatMap((f, indice) => eventosDeFraseCine(f, { indice, composicion: sitio(f.plano), ancho, alto, config: sub }));
  (ninguno || sub.titulosGuion === 'nunca' ? [] : titulosEnSilencio(titulos, frases, sub)).forEach((t, k) => {
    const palabras = t.lineas.map((texto, i) => ({ texto, inicio: t.inicio + i * 0.12, fin: t.fin }));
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
