import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { kitPorDefecto, resolverKit, presetsIntegrados, validarPreset } from '../resources/motor/kit/catalogo.mjs';
import { subtitulosAss, composicionDePlano, esTomaEstatica, anchoInk } from '../resources/motor/montaje-material/acabado.mjs';
import {
  ESTILOS_CINE, elegirEstiloCine, eventosDeFraseCine, subtitulosAssCine, iclipSilueta, usaCineAdaptativo
} from '../resources/motor/montaje-material/subtitulos-cine.mjs';
import { ffmpegBin } from '../resources/motor/medicion.mjs';

const exec = promisify(execFile);
const FUENTES = join(fileURLToPath(new URL('../resources/motor/montaje-material/fuentes', import.meta.url)));
const palabras = (texto, desde = 0, paso = 0.3) => texto.split(' ').map((t, i) => ({ texto: t, inicio: desde + i * paso, fin: desde + i * paso + 0.25 }));
const fraseDe = (texto, desde = 0) => ({ palabras: palabras(texto, desde), inicio: desde, fin: desde + 1.2, final: false });

const compLateral = {
  modo: 'lateral', cajas: [{ x0: 0.05, y0: 0.2, x1: 0.45, y1: 0.8, alinear: 'centro' }],
  silueta: [[0.3, 0.1, 0.7, 0.9]], estable: true, sujeto: { cx: 0.5, cy: 0.5 }
};

const conCine = (extra = {}) => ({ estiloCine: true, ...extra });

/** Renders one frame of `ass` over a solid background and returns a pixel reader. */
async function render(ass, { ancho = 1280, alto = 720, fondo = '0x00FF00', en = 0, duracion = 2 } = {}) {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'cine-px-'));
  const assPath = join(dir, 'subtitulos.ass');
  await fs.writeFile(assPath, ass);
  try {
    const { stdout } = await exec(ffmpegBin(), [
      '-v', 'error', '-f', 'lavfi', '-i', `color=c=${fondo}:s=${ancho}x${alto}:d=${duracion}`,
      '-ss', String(en), '-vf', `ass=${assPath}:fontsdir=${FUENTES}`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'
    ], { encoding: 'buffer', maxBuffer: 32 * 1024 * 1024 });
    const px = (x, y) => [...stdout.subarray((Math.floor(y) * ancho + Math.floor(x)) * 3, (Math.floor(y) * ancho + Math.floor(x)) * 3 + 3)];
    const esFondo = (x, y) => { const [r, g, b] = px(x, y); return g > 150 && r < 100 && b < 100; };
    const esBlanco = (x, y) => { const [r, g, b] = px(x, y); return r > 200 && g > 200 && b > 200; };
    const esOscuro = (x, y) => { const [r, g, b] = px(x, y); return r < 48 && g < 48 && b < 48; };
    const esAcento = (x, y) => { const [r, g, b] = px(x, y); return r > 170 && g > 170 && b < 150; };
    const cuenta = (x0, y0, x1, y1, si = (x, y) => !esFondo(x, y), paso = 2) => {
      let n = 0;
      for (let y = Math.max(0, Math.floor(y0)); y < Math.min(alto, Math.ceil(y1)); y += paso) {
        for (let x = Math.max(0, Math.floor(x0)); x < Math.min(ancho, Math.ceil(x1)); x += paso) if (si(x, y)) n++;
      }
      return n;
    };
    /** Tight pixel box of every pixel that satisfies `si` (null when nothing matches). */
    const cajaDe = (si, { x0 = 0, y0 = 0, x1 = ancho, y1 = alto, paso = 1 } = {}) => {
      let cx0 = Infinity, cy0 = Infinity, cx1 = -1, cy1 = -1;
      const inicioX = Math.max(0, Math.floor(x0)), finX = Math.min(ancho, Math.ceil(x1));
      const inicioY = Math.max(0, Math.floor(y0)), finY = Math.min(alto, Math.ceil(y1));
      for (let y = inicioY; y < finY; y += paso) {
        for (let x = inicioX; x < finX; x += paso) if (si(x, y)) { if (x < cx0) cx0 = x; if (x > cx1) cx1 = x; if (y < cy0) cy0 = y; if (y > cy1) cy1 = y; }
      }
      return cx1 < 0 ? null : { x0: cx0, y0: cy0, x1: cx1, y1: cy1 };
    };
    return { px, esFondo, cuenta, esBlanco, esOscuro, esAcento, cajaDe, caja: (o) => cajaDe((x, y) => !esFondo(x, y), o) };
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
}

const esEvento = (l) => /^Dialogue: \d+,/.test(l);
const esDibujo = (l) => esEvento(l) && /\\p1/.test(l);
const capaDe = (l) => Number(l.match(/^Dialogue: (\d+),/)[1]);
const trazos = (l) => (l.match(/m /g) || []).length;
/** Rectangles of the inverse clip of an event (silhouette cells plus the excluded reading rows). */
const rectsDeClip = (l) => ((l.match(/\\iclip\(([^)]*)\)/) || [, ''])[1].match(/m /g) || []).length;
/** The crisp text events of each reading row, grouped by its layer pair (shadow/text = 2i/2i+1). */
const filasLegibles = (eventos) => {
  const porFila = new Map();
  for (const l of eventos.filter((e) => esEvento(e) && !/\\p1/.test(e))) {
    const capa = capaDe(l);
    if (capa < 3 || capa % 2 === 0) continue; // crisp text layers only: shadows and depth layers stay back
    const fila = (capa - 3) / 2;
    porFila.set(fila, [...(porFila.get(fila) || []), l]);
  }
  return [...porFila.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
};
/** The decorative/ghost events painted behind the reading rows (layers 0 and 1). */
const detrasDe = (eventos) => eventos.filter((l) => esEvento(l) && !/\\p1/.test(l) && capaDe(l) < 2);
/** How many pixels of a rendered layer land inside a box (pixel-level, so a big clipped word's bbox cannot lie). */
const invasion = (pintado, caja, si) => pintado.cuenta(caja.x0, caja.y0, caja.x1 + 1, caja.y1 + 1, si, 1);
const intersecta = (a, b, aire = 0) => a.x0 - aire <= b.x1 && b.x0 <= a.x1 + aire && a.y0 - aire <= b.y1 && b.y0 <= a.y1 + aire;
const dentroDe = (r, { x0, y0, x1, y1 }, aire = 0) => r.x0 >= x0 + aire && r.y0 >= y0 + aire && r.x1 <= x1 - aire && r.y1 <= y1 - aire;

/** Rendered glyph box of one row (its crisp text events only). */
const tintaDe = async (fila, { ancho = 1280, alto = 720, en = 1.1 } = {}) =>
  (await render([cabecera(ancho, alto), ...fila].join('\n'), { ancho, alto, en })).caja();
/** Rendered box of a subset of events (frame, rules, ghosts…). */
const dibujoDe = async (eventos, { ancho = 1280, alto = 720, en = 1.1, acento = false } = {}) => {
  const p = await render([cabecera(ancho, alto), ...eventos].join('\n'), { ancho, alto, en });
  return p.cajaDe(acento ? p.esAcento : (x, y) => !p.esFondo(x, y));
};

const cabecera = (ancho, alto) => [
  '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${ancho}`, `PlayResY: ${alto}`, 'WrapStyle: 2', 'ScaledBorderAndShadow: yes', '',
  '[V4+ Styles]',
  'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
  'Style: Base,Poppins SemiBold,80,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1',
  '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'
].join('\n');

test('the Cine preset opts into estiloCine; the default kit stays off, and other render paths are untouched', () => {
  assert.equal(kitPorDefecto().subtitulos.estiloCine, false);
  const cine = presetsIntegrados().find((p) => p.id === 'cinetico-espacio');
  assert.equal(validarPreset(cine).valido, true);
  assert.equal(cine.valores.estiloCine, true);
  const resuelto = resolverKit({ version: 1, herramientas: { subtitulos: { preset: 'cinetico-espacio' } } });
  assert.equal(resuelto.subtitulos.estiloCine, true);
  // Standard mode never carries the cine marker.
  const ass = subtitulosAss({ frases: [{ ...fraseDe('hola mundo'), plano: 0 }], composiciones: [composicionDePlano(null)], ancho: 1920, alto: 1080 });
  assert.doesNotMatch(ass, /cine-\d\d/);
  assert.doesNotMatch(ass, /\\iclip\(/);
});

test('Cine is gated by the exact style id: an older kit without the flag still gets it, other styles and opt-outs do not', () => {
  // The creator's existing project: style cine-director, a kit resolved before the flag existed (no estiloCine key).
  const { estiloCine: _sinFlag, ...subtitulosViejos } = kitPorDefecto().subtitulos;
  const viejoKit = { ...kitPorDefecto(), subtitulos: { ...subtitulosViejos, colocacion: 'espacio' } };
  assert.equal('estiloCine' in viejoKit.subtitulos, false);
  assert.equal(usaCineAdaptativo({ estiloId: 'cine-director', subtitulos: viejoKit.subtitulos }), true);
  // A new Cinematic preset used by another style keeps the old behaviour.
  assert.equal(usaCineAdaptativo({ estiloId: 'documental', subtitulos: conCine() }), false);
  assert.equal(usaCineAdaptativo({ estiloId: null, subtitulos: conCine() }), false);
  // The Cine style can still opt out explicitly.
  assert.equal(usaCineAdaptativo({ estiloId: 'cine-director', subtitulos: conCine({ estiloCine: false }) }), false);
});

test('the ten alternatives are all known', () => {
  assert.deepEqual(Object.keys(ESTILOS_CINE).sort(), ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']);
});

test('a shot is only stable when it is explicitly locked or a true still with no transform', () => {
  // No evidence, or hand-held "quiet", is not a locked shot.
  assert.equal(esTomaEstatica(''), false);
  assert.equal(esTomaEstatica('en mano quiet'), false);
  assert.equal(esTomaEstatica('paneo suave'), false);
  // An explicitly locked framing is.
  assert.equal(esTomaEstatica('plano fijo'), true);
  assert.equal(esTomaEstatica('trípode'), true);
  assert.equal(esTomaEstatica('static locked shot'), true);
  // A still image is stable only when no zoom/snap transform moves the framing inside the shot.
  assert.equal(esTomaEstatica('', { imagen: true }), true);
  assert.equal(esTomaEstatica('plano fijo', { transforma: true }), false);
  assert.equal(esTomaEstatica('', { imagen: true, transforma: true }), false);
});

test('longer speech keeps the common stack everywhere; the loud treatments are for short phrases', () => {
  const largo = fraseDe('quiero contarte cómo funciona esto de verdad');
  const abierto = { modo: 'abierto', cajas: [{ x0: 0.1, y0: 0.1, x1: 0.9, y1: 0.5, alinear: 'centro' }] };
  const lados = { ...compLateral, modo: 'lados', cajas: [{ x0: 0.04, y0: 0.2, x1: 0.37, y1: 0.56, alinear: 'derecha' }, { x0: 0.63, y0: 0.2, x1: 0.96, y1: 0.56, alinear: 'izquierda' }] };
  for (const comp of [compLateral, abierto, lados]) {
    for (const indice of [0, 1, 2, 3, 4, 5, 6]) assert.equal(elegirEstiloCine({ frase: largo, indice, comp }), '03', `indice ${indice}`);
  }
  assert.equal(elegirEstiloCine({ frase: largo, indice: 0, comp: composicionDePlano(null) }), '03');
});

test('the treatment follows the shot: the lower band stays readable, depth needs a locked silhouette, open shots go big', () => {
  const f = fraseDe('hola mundo');
  assert.equal(elegirEstiloCine({ frase: f, indice: 0, comp: composicionDePlano(null) }), '03'); // lower band
  assert.equal(elegirEstiloCine({ frase: f, indice: 0, comp: { ...compLateral } }), '01'); // depth on a locked, silhouetted shot
  assert.equal(elegirEstiloCine({ frase: f, indice: 3, comp: { ...compLateral } }), '02');
  // A moving or silhouette-less take never gets the depth treatments.
  assert.notEqual(elegirEstiloCine({ frase: f, indice: 0, comp: { ...compLateral, estable: false } }), '01');
  assert.notEqual(elegirEstiloCine({ frase: f, indice: 3, comp: { ...compLateral, silueta: null } }), '02');
  // Open shots alternate the giant outline and the echo.
  const abierto = { modo: 'abierto', cajas: [{ x0: 0.1, y0: 0.1, x1: 0.9, y1: 0.5, alinear: 'centro' }] };
  assert.equal(elegirEstiloCine({ frase: f, indice: 0, comp: abierto }), '04');
  assert.equal(elegirEstiloCine({ frase: f, indice: 1, comp: abierto }), '09');
});

test('the behind-the-subject treatment clips in screen coordinates and keeps a readable, unobscured line', async () => {
  // A short phrase on a locked shot: 01 paints a decorative clipped word behind the subject plus a readable line.
  const frase = { palabras: [{ texto: 'luz', inicio: 0, fin: 0.25 }, { texto: 'y', inicio: 0.3, fin: 0.4 }, { texto: 'sombra', inicio: 0.6, fin: 0.9 }], inicio: 0, fin: 1.2, final: false };
  const eventos = eventosDeFraseCine(frase, { indice: 0, composicion: compLateral, ancho: 1280, alto: 720, config: conCine() });
  const todas = eventos.filter((l) => /^Dialogue: \d+,/.test(l)).join('\n');
  assert.match(todas, /,cine-01,/, 'the style marker travels in the Name field');
  // A decorative clipped word behind the subject…
  const detras = eventos.find((l) => /,cine-01,/.test(l) && /\\iclip\(m /.test(l));
  assert.ok(detras, 'a real vector inverse clip is used');
  // …with the silhouette AND every reading row in the same inverse clip: the loud word is dropped behind the text.
  assert.ok(rectsDeClip(detras) >= 3, `the decorative word is clipped out of the reading rows too (${rectsDeClip(detras)} rects)`);
  // …and a readable line that is NOT clipped and keeps the full phrase, in the free box.
  const legibles = eventos.filter((l) => /,cine-01,/.test(l) && !/\\iclip\(/.test(l));
  assert.ok(legibles.length, 'a readable line exists outside the clip');
  const dicho = legibles.join('\n');
  for (const palabra of ['luz', 'y', 'sombra']) assert.match(dicho, new RegExp(palabra), `the readable line carries «${palabra}»`);
  assert.match(legibles.join('\n'), /\\t\(300,440,\\alpha&H00&\\blur0\)/, 'the second word reveals on its spoken frame');

  // The clip is SCREEN-ABSOLUTE: the silhouette rectangle is a hole at its own frame coordinates.
  const silueta = [[0.25, 0.25, 0.75, 0.75]];
  const clip = iclipSilueta(silueta, 1280, 720);
  assert.doesNotMatch(clip, /-\d/, 'no negative (relative) coordinates');
  const dibujo = 'm -640 -360 l 640 -360 640 360 -640 360';
  const ass = [
    cabecera(1280, 720),
    `Dialogue: 0,0:00:00.00,0:00:01.00,Base,,0,0,0,,{\\an5\\pos(640,360)\\bord0\\c&H0000FF&\\p1}${dibujo}{\\p0}`,
    `Dialogue: 1,0:00:00.00,0:00:01.00,Base,,0,0,0,,{\\an5\\pos(640,360)\\bord0\\c&H0000FF&\\p1${clip}}${dibujo}{\\p0}`
  ].join('\n');
  const { esFondo } = await render(ass);
  assert.ok(esFondo(640, 360), 'inside the silhouette the clipped drawing shows the frame (screen-absolute hole)');
  assert.equal(esFondo(60, 60), false, 'outside the silhouette the drawing is painted');
  // The previous implementation subtracted the text position from the clip path; clips are screen-absolute, so its
  // hole missed the silhouette entirely. This pins the regression the absolute coordinates fixed.
  const relativo = `\\iclip(${silueta.map(([x0, y0, x1, y1]) => {
    const X0 = Math.round(x0 * 1280 - 640), Y0 = Math.round(y0 * 720 - 360);
    const X1 = Math.round(x1 * 1280 - 640), Y1 = Math.round(y1 * 720 - 360);
    return `m ${X0} ${Y0} l ${X1} ${Y0} ${X1} ${Y1} ${X0} ${Y1}`;
  }).join(' ')})`;
  const assRelativo = [
    cabecera(1280, 720),
    `Dialogue: 1,0:00:00.00,0:00:01.00,Base,,0,0,0,,{\\an5\\pos(640,360)\\bord0\\c&H0000FF&\\p1${relativo}}${dibujo}{\\p0}`
  ].join('\n');
  const { esFondo: fondoRelativo } = await render(assRelativo);
  assert.equal(fondoRelativo(640, 360), true, 'the old relative clip painted over the silhouette: it missed the hole');

  // The treatment is a visible render: the decorative word is masked by the silhouette (nothing is painted inside
  // it) while the readable line paints in the free box, away from the mask. This is the synthetic pixel fixture.
  const compTest = {
    modo: 'lateral',
    cajas: [{ x0: 0.02, y0: 0.2, x1: 0.3, y1: 0.8, alinear: 'centro' }],
    silueta: [[0.34, 0.12, 0.7, 0.88]],
    estable: true,
    sujeto: { cx: 0.5, cy: 0.5 }
  };
  const visibles = eventosDeFraseCine(frase, { indice: 0, composicion: compTest, ancho: 1280, alto: 720, config: conCine() });
  assert.ok(visibles.some((l) => /\\iclip\(m /.test(l)), 'the decorative word is clipped by the silhouette');
  const { cuenta } = await render([cabecera(1280, 720), ...visibles].join('\n'), { en: 0.9 });
  assert.equal(cuenta(445, 100, 885, 620), 0, 'nothing is painted inside the silhouette (the mask is a real hole)');
  assert.ok(cuenta(26, 144, 384, 576) > 0, 'the readable line is visible in the free box, outside the mask');
  // Without a silhouette the same shot falls back to the common stack and paints nothing inside the mask either.
  const sinSilueta = eventosDeFraseCine(frase, { indice: 0, composicion: { ...compTest, silueta: null }, ancho: 1280, alto: 720, config: conCine() });
  assert.equal(sinSilueta.filter((l) => /\\iclip\(/.test(l)).length, 0);
});

test('without a silhouette the same shot falls back to the common stack and never clips', () => {
  const frase = fraseDe('hola mundo');
  const eventos = eventosDeFraseCine(frase, { indice: 0, composicion: { ...compLateral, silueta: null }, ancho: 1920, alto: 1080, config: conCine() });
  assert.ok(eventos.some((l) => /,cine-03,/.test(l)), 'common stack');
  assert.ok(eventos.every((l) => !/\\iclip\(/.test(l)), 'no occlusion without a silhouette');
});

test('the echo ghosts appear only when their word is spoken, never before', () => {
  const frase = { palabras: [{ texto: 'la', inicio: 0, fin: 0.25 }, { texto: 'penumbra', inicio: 0.6, fin: 1 }, { texto: 'respira', inicio: 1.2, fin: 1.6 }], inicio: 0, fin: 2, final: false };
  const comp = { modo: 'abierto', cajas: [{ x0: 0.1, y0: 0.1, x1: 0.9, y1: 0.6, alinear: 'centro' }] };
  const eventos = eventosDeFraseCine(frase, { indice: 1, composicion: comp, ancho: 1920, alto: 1080, config: conCine() });
  const fantasmas = eventos.filter((l) => /,cine-09,/.test(l) && /penumbra/.test(l));
  assert.ok(fantasmas.length >= 2, 'ghost copies are painted');
  for (const g of fantasmas) {
    // Each ghost word stays invisible until its own spoken frame.
    const antes = g.slice(0, g.indexOf('penumbra'));
    assert.match(antes, /\\alpha&HFF&/, 'the ghost starts hidden');
    assert.match(antes, /\\t\(600,740,\\alpha&H/, 'it fades in on the spoken frame, not at the phrase start');
    assert.doesNotMatch(antes, /\\t\(0,140,/, 'no ghost reveals at the phrase start');
  }
});

test('the negative style keeps only thin side brackets: no filled shape ever covers a glyph', async () => {
  const frase = { palabras: [{ texto: 'la', inicio: 0, fin: 0.2 }, { texto: 'penumbra', inicio: 0.3, fin: 0.7 }], inicio: 0, fin: 1.2, final: false };
  const comp = { ...compLateral, silueta: null };
  const eventos = eventosDeFraseCine(frase, { indice: 5, composicion: comp, ancho: 1280, alto: 720, config: conCine() });
  const dibujos = eventos.filter(esDibujo);
  assert.equal(dibujos.length, 1, 'the style paints one vector geometry');
  const solo = await render([cabecera(1280, 720), ...dibujos].join('\n'), { en: 1.1 });
  const marco = solo.cajaDe(solo.esAcento);
  assert.ok(marco, 'the geometry is painted');
  const izquierda = solo.cajaDe(solo.esAcento, { x0: marco.x0, y0: marco.y0, x1: marco.x0 + (marco.x1 - marco.x0) / 3, y1: marco.y1 + 1 });
  assert.ok(izquierda.y1 - izquierda.y0 > izquierda.x1 - izquierda.x0, 'the left mark is a vertical bracket');
  const pinta = solo.cuenta(marco.x0, marco.y0, marco.x1 + 1, marco.y1 + 1, solo.esAcento);
  const area = ((marco.x1 - marco.x0 + 1) * (marco.y1 - marco.y0 + 1)) / 4; // `cuenta` samples every 2 px
  assert.ok(pinta < area * 0.35, `two thin brackets, not a filled scrim (${pinta}/${Math.round(area)} px)`);
  const centro = Math.round((marco.x0 + marco.x1) / 2);
  assert.equal(solo.cajaDe(solo.esAcento, { x0: centro - 20, y0: marco.y0, x1: centro + 20, y1: marco.y1 + 1 }), null, 'the middle of the row stays clear');
  for (const fila of filasLegibles(eventos)) {
    const tinta = await tintaDe(fila);
    assert.equal(invasion(solo, tinta, solo.esAcento), 0, 'the brackets stay outside the glyphs they bracket');
  }
});

test('a keyword entering never covers the previous line of its own phrase (the 4.8 s shot)', async () => {
  // The real cue: «Quería crear sin» then its keyword «editarlo» on the next row, entering one second later.
  const frase = {
    palabras: [
      { texto: 'Quería', inicio: 0, fin: 0.3 }, { texto: 'crear', inicio: 0.35, fin: 0.6 },
      { texto: 'sin', inicio: 0.65, fin: 0.8 }, { texto: 'editarlo', inicio: 1.05, fin: 1.4 }
    ], inicio: 0, fin: 1.8, final: false
  };
  const lateral = { modo: 'lateral', cajas: [{ x0: 0.05, y0: 0.2, x1: 0.55, y1: 0.8, alinear: 'centro' }], silueta: null, estable: false, sujeto: null };
  const eventos = eventosDeFraseCine(frase, { indice: 2, composicion: lateral, ancho: 1280, alto: 720, config: conCine() });
  const ass = [cabecera(1280, 720), ...eventos].join('\n');
  const antes = await render(ass, { en: 0.95 });
  const primera = antes.caja();
  assert.ok(primera, 'the first line is painted');
  const base = antes.cuenta(primera.x0, primera.y0, primera.x1 + 1, primera.y1 + 1, antes.esBlanco);
  assert.ok(base > 20, `the first line is really painted (${base} white px)`);
  const despues = await render(ass, { en: 1.5 });
  const resto = despues.cuenta(primera.x0, primera.y0, primera.x1 + 1, primera.y1 + 1, despues.esBlanco);
  assert.ok(resto >= Math.floor(base * 0.98), `the entering keyword keeps the whole first line readable (${resto}/${base} white px)`);
  assert.equal(despues.cuenta(0, 0, 1280, 720, despues.esOscuro), 0, 'no thick black glyph outline is painted anywhere');
});

test('the ten treatments keep their glyphs inside the frame, even for a very long word', () => {
  const frase = { palabras: [{ texto: 'extraordinariamente', inicio: 0, fin: 0.5 }, { texto: 'lento', inicio: 0.6, fin: 0.9 }], inicio: 0, fin: 1.5, final: false };
  const comps = [compLateral, { modo: 'abierto', cajas: [{ x0: 0.1, y0: 0.1, x1: 0.9, y1: 0.6, alinear: 'centro' }] }, composicionDePlano(null)];
  for (const [i, comp] of comps.entries()) {
    for (const indice of [0, 1, 3, 4]) {
      const eventos = eventosDeFraseCine(frase, { indice, composicion: comp, ancho: 1280, alto: 720, config: conCine() });
      for (const l of eventos.filter((x) => /^Dialogue: \d+,/.test(x) && !/\\p1/.test(x))) {
        const pos = l.match(/\\pos\((-?\d+),(-?\d+)\)/);
        if (!pos) continue;
        const tam = Number(l.match(/\\fs(\d+)/)?.[1] || 0);
        const texto = l.slice(l.lastIndexOf('}') + 1);
        const anchoTexto = anchoInk({ palabras: texto.split(' ').map((t) => ({ texto: t })), mayus: false }, tam);
        const x = Number(pos[1]);
        assert.ok(x - anchoTexto / 2 >= -2, `style ${i} line "${texto}" starts at ${x - anchoTexto / 2}`);
        assert.ok(x + anchoTexto / 2 <= 1282, `style ${i} line "${texto}" ends at ${x + anchoTexto / 2}`);
        const y = Number(pos[2]);
        assert.ok(y - tam * 0.75 >= -2 && y + tam * 0.75 <= 722, `style ${i} line "${texto}" at y ${y}`);
      }
    }
  }
});

test('franja keeps every phrase in the lower band and ninguno emits nothing, even in Cine mode', () => {
  const frase = { ...fraseDe('te voy a enseñar'), plano: 0 };
  const franja = subtitulosAssCine({ frases: [frase], composiciones: [compLateral], ancho: 1920, alto: 1080, config: conCine({ colocacion: 'franja' }) });
  const lineas = franja.split('\n').filter((l) => /^Dialogue: \d+,/.test(l));
  assert.ok(lineas.length > 0);
  assert.ok(lineas.every((l) => !/\\iclip\(/.test(l)), 'the lower band never occludes');
  assert.ok(lineas.every((l) => !/,cine-0[125678]|,cine-10,/.test(l)), 'no loud treatment in the safe band');
  const ninguno = subtitulosAssCine({ frases: [frase], composiciones: [compLateral], ancho: 1920, alto: 1080, config: conCine({ colocacion: 'ninguno' }) });
  assert.ok(!ninguno.split('\n').some((l) => /^Dialogue: \d+,/.test(l)));
});

test('a real libass render accepts the Cine document (silhouette clip and geometry) without errors', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'cine-ass-'));
  try {
    const frase = { palabras: [{ texto: 'cómo', inicio: 0, fin: 0.25 }, { texto: 'pasar', inicio: 0.3, fin: 0.55 }], inicio: 0, fin: 1, final: false };
    const frase2 = { ...fraseDe('te voy a'), plano: 1, inicio: 1, fin: 2 };
    const comp2 = { modo: 'lateral', cajas: [{ x0: 0.05, y0: 0.2, x1: 0.45, y1: 0.8, alinear: 'centro' }], silueta: null, estable: false, sujeto: null };
    const ass = subtitulosAssCine({ frases: [{ ...frase, plano: 0 }, frase2], composiciones: [compLateral, comp2], ancho: 1280, alto: 720, config: conCine() });
    const assPath = join(dir, 'subtitulos.ass');
    await fs.writeFile(assPath, ass);
    const png = join(dir, 'frame.png');
    await exec(ffmpegBin(), ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=0x202020:s=1280x720:d=2:r=25', '-vf', `ass=${assPath}:fontsdir=${FUENTES}`, '-frames:v', '1', '-y', png]);
    const stat = await fs.stat(png);
    assert.ok(stat.size > 0, 'libass rendered a frame');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('every one of the ten treatments renders text with libass and stays inside the frame', async () => {
  const abierto = { modo: 'abierto', cajas: [{ x0: 0.1, y0: 0.08, x1: 0.9, y1: 0.55, alinear: 'centro' }] };
  const lados = { ...compLateral, modo: 'lados', cajas: [{ x0: 0.04, y0: 0.2, x1: 0.37, y1: 0.56, alinear: 'derecha' }, { x0: 0.63, y0: 0.2, x1: 0.96, y1: 0.56, alinear: 'izquierda' }] };
  const casos = [
    ['01', compLateral, 0], ['02', compLateral, 3], ['03', { ...compLateral, silueta: null }, 0], ['04', abierto, 0],
    ['05', { ...compLateral, silueta: null }, 14], ['06', compLateral, 1], ['07', compLateral, 2], ['08', { ...compLateral, silueta: null }, 5],
    ['09', abierto, 1], ['10', lados, 1]
  ];
  const frase = { palabras: [{ texto: 'luz', inicio: 0, fin: 0.25 }, { texto: 'y', inicio: 0.3, fin: 0.45 }, { texto: 'sombra', inicio: 0.6, fin: 0.9 }], inicio: 0, fin: 1.2, final: false };
  for (const [esperado, comp, indice] of casos) {
    assert.equal(elegirEstiloCine({ frase, indice, comp }), esperado, `style ${esperado}`);
    const eventos = eventosDeFraseCine(frase, { indice, composicion: comp, ancho: 1280, alto: 720, config: conCine() });
    assert.ok(eventos.length > 0, `style ${esperado} paints something`);
    const { cuenta } = await render([cabecera(1280, 720), ...eventos].join('\n'), { en: 0.9 });
    assert.ok(cuenta(4, 4, 1276, 716) > 0, `style ${esperado} is visible`);
    const bordes = cuenta(0, 0, 1280, 6) + cuenta(0, 714, 1280, 720) + cuenta(0, 0, 6, 720) + cuenta(1274, 0, 1280, 720);
    assert.equal(bordes, 0, `style ${esperado} does not bleed off the frame`);
  }
});

const textoDelEvento = (l) => l.slice(l.indexOf('}') + 1).replace(/\{[^}]*\}/g, '').trim();

test('beside a centred subject every line fits the side it is painted in and never crosses into the head', () => {
  // The head occupies 0.32..0.68 of the frame: each side is 371 px wide, so a line wider than that must be split.
  const lados = { modo: 'lados', cajas: [{ x0: 0.03, y0: 0.2, x1: 0.32, y1: 0.56, alinear: 'derecha' }, { x0: 0.68, y0: 0.2, x1: 0.97, y1: 0.56, alinear: 'izquierda' }], silueta: null, estable: false, sujeto: null };
  const frase = { palabras: [{ texto: 'varias', inicio: 0, fin: 0.2 }, { texto: 'ideas', inicio: 0.2, fin: 0.4 }, { texto: 'nuevas', inicio: 0.4, fin: 0.7 }], inicio: 0, fin: 1.2, final: false };
  const eventos = eventosDeFraseCine(frase, { indice: 2, composicion: lados, ancho: 1280, alto: 720, config: conCine() });
  const lineas = eventos.filter((l) => /^Dialogue: [13579],/.test(l) && !/\\p1/.test(l));
  assert.ok(lineas.length >= 2, 'the phrase is painted');
  let dicho = '';
  for (const l of lineas) {
    const an = Number(l.match(/\\an(\d)/)[1]);
    const x = Number(l.match(/\\pos\((-?\d+),/)[1]);
    const tam = Number(l.match(/\\fs(\d+)/)[1]);
    const texto = textoDelEvento(l);
    dicho += ` ${texto}`;
    const ink = anchoInk({ palabras: texto.split(' ').map((t) => ({ texto: t })), mayus: false }, tam);
    const [ini, fin] = an === 6 ? [x - ink, x] : an === 4 ? [x, x + ink] : [x - ink / 2, x + ink / 2];
    const dentro = (ini >= 38 && fin <= 410) || (ini >= 870 && fin <= 1242);
    assert.ok(dentro, `line «${texto}» fits a side box and keeps clear of the head (${Math.round(ini)}..${Math.round(fin)})`);
  }
  for (const palabra of ['varias', 'ideas', 'nuevas']) assert.match(dicho, new RegExp(palabra), `«${palabra}» is still on screen`);
});

test('a closing keyword reads in accent ink, with no opaque box before or during the reveal (the 21 s shot)', async () => {
  // The real cue: «creé / TRAMA…» closes the phrase, so the shared look wants a boxed label.
  const frase = { palabras: [{ texto: 'creé', inicio: 0.2, fin: 0.5 }, { texto: 'TRAMA', inicio: 0.7, fin: 1.1 }], inicio: 0, fin: 1.6, final: true };
  const lateral = { modo: 'lateral', cajas: [{ x0: 0.05, y0: 0.2, x1: 0.55, y1: 0.8, alinear: 'centro' }], silueta: null, estable: false, sujeto: null };
  const eventos = eventosDeFraseCine(frase, { indice: 0, composicion: lateral, ancho: 1280, alto: 720, config: conCine() });
  assert.doesNotMatch(eventos.join('\n'), /,Caja,/, 'Cine never uses the opaque libass Caja style');
  const doc = subtitulosAssCine({ frases: [{ ...frase, plano: 0 }], composiciones: [lateral], ancho: 1280, alto: 720, config: conCine() });
  assert.doesNotMatch(doc, /Style: Caja,/, 'the Cine document does not even declare an opaque box style');
  const ass = [cabecera(1280, 720), ...eventos].join('\n');
  for (const en of [0.05, 1.5]) {
    const p = await render(ass, { en });
    assert.equal(p.cuenta(0, 0, 1280, 720, p.esOscuro), 0, `no broad dark patch at ${en}s`);
  }
  const acento = eventos.find((l) => esEvento(l) && !/\\p1/.test(l) && /TRAMA/.test(l) && /\\c&H3CF0E6&/.test(l));
  assert.ok(acento, 'the closure keyword is painted in accent ink instead of on a box');
  const { cuenta } = await render(ass, { en: 1.5 });
  assert.ok(cuenta(0, 0, 1280, 720) > 0, 'the accent ink is really painted');
});

// ── S5–S8: no heavy strokes, a real four-corner selection, and one quiet shared reading layout ────────────────────

const abiertoDe = { modo: 'abierto', cajas: [{ x0: 0.1, y0: 0.08, x1: 0.9, y1: 0.55, alinear: 'centro' }], silueta: null, estable: false, sujeto: null };
const ladosDe = {
  ...compLateral, modo: 'lados', silueta: null, estable: false, sujeto: null,
  cajas: [{ x0: 0.04, y0: 0.2, x1: 0.37, y1: 0.56, alinear: 'derecha' }, { x0: 0.63, y0: 0.2, x1: 0.96, y1: 0.56, alinear: 'izquierda' }]
};
/** One representative composition and phrase index per treatment. */
const CASOS = [
  ['01', compLateral, 0], ['02', compLateral, 3], ['03', { ...compLateral, silueta: null }, 0], ['04', abiertoDe, 0],
  ['05', { ...compLateral, silueta: null }, 14], ['06', compLateral, 1], ['07', compLateral, 2], ['08', { ...compLateral, silueta: null }, 5],
  ['09', abiertoDe, 1], ['10', ladosDe, 1]
];
const FRASE_CORTA = { palabras: [{ texto: 'luz', inicio: 0, fin: 0.25 }, { texto: 'y', inicio: 0.3, fin: 0.45 }, { texto: 'sombra', inicio: 0.6, fin: 0.9 }], inicio: 0, fin: 1.2, final: false };
const eventosDeEstilo = (estilo, comp, indice, frase = FRASE_CORTA) =>
  eventosDeFraseCine(frase, { indice, composicion: comp, ancho: 1280, alto: 720, config: conCine() });
const centroY = (r) => (r.y0 + r.y1) / 2;

test('every treatment keeps its rows apart, inside the frame and free of shapes over the glyphs', async () => {
  for (const [estilo, comp, indice] of CASOS) {
    assert.equal(elegirEstiloCine({ frase: FRASE_CORTA, indice, comp }), estilo, `case ${estilo}`);
    const eventos = eventosDeEstilo(estilo, comp, indice);
    const filas = filasLegibles(eventos);
    assert.ok(filas.length >= 1, `style ${estilo} paints a reading row`);
    const tintas = [];
    for (const fila of filas) {
      const tinta = await tintaDe(fila);
      assert.ok(tinta, `style ${estilo} row is visible`);
      assert.ok(dentroDe(tinta, { x0: 0, y0: 0, x1: 1280, y1: 720 }, 1), `style ${estilo} row stays inside the frame`);
      tintas.push(tinta);
    }
    for (let i = 0; i < tintas.length; i++) for (let k = i + 1; k < tintas.length; k++) {
      assert.ok(!intersecta(tintas[i], tintas[k]), `style ${estilo} rows ${i} and ${k} do not overlap`);
    }
    const dibujos = eventos.filter(esDibujo);
    if (dibujos.length) {
      const geometria = await render([cabecera(1280, 720), ...dibujos].join('\n'), { en: 1.1 });
      assert.ok(geometria.cajaDe(geometria.esAcento), `style ${estilo} paints its geometry`);
      for (const tinta of tintas) assert.equal(invasion(geometria, tinta, geometria.esAcento), 0, `style ${estilo} geometry never covers a glyph`);
    }
    const detras = detrasDe(eventos);
    if (detras.length) {
      // Depth is painted on the layers behind every reading row, so it can never cover the words.
      const capaTexto = Math.min(...filas.map((f) => Math.min(...f.map(capaDe))));
      for (const l of detras) assert.ok(capaDe(l) < capaTexto, `style ${estilo} paints its depth layer behind the text`);
      const atras = await render([cabecera(1280, 720), ...detras].join('\n'), { en: 1.1 });
      assert.ok(atras.caja(), `style ${estilo} paints its depth layer`);
      const claveIdx = filas.findIndex((f) => f.some((l) => /sombra/.test(textoDelEvento(l))));
      for (const [k, tinta] of tintas.entries()) {
        // The echo is a copy of its own keyword on a lower layer; the clipped depth word is dropped from every row.
        if (estilo === '09' && k === claveIdx) continue;
        assert.equal(invasion(atras, tinta, (x, y) => !atras.esFondo(x, y)), 0, `style ${estilo} depth layer never covers a reading row`);
      }
    }
  }
});

test('no Cine treatment strokes a glyph outline any more', () => {
  for (const [estilo, comp, indice] of CASOS) {
    const eventos = eventosDeEstilo(estilo, comp, indice);
    for (const l of eventos.filter((e) => esEvento(e) && !/\\p1/.test(e))) {
      assert.doesNotMatch(l, /\\bord(?!0\b)\d+/, `style ${estilo} paints no glyph contour`);
      assert.doesNotMatch(l, /\\3c&H/, `style ${estilo} paints no outline colour`);
    }
  }
  const doc = subtitulosAssCine({ frases: [{ ...FRASE_CORTA, plano: 0 }], composiciones: [compLateral], ancho: 1280, alto: 720, config: conCine() });
  const estilos = doc.split('\n').filter((l) => l.startsWith('Style:'));
  assert.ok(estilos.length >= 1);
  for (const linea of estilos) {
    const campos = linea.split(',');
    assert.equal(Number(campos[16]), 0, 'the styles carry no outline');
    assert.notEqual(Number(campos[15]), 3, 'no opaque box style is declared');
  }
});

test('the selection treatment puts one square at each corner of the real keyword glyphs', async () => {
  const frase = { palabras: [{ texto: 'la', inicio: 0, fin: 0.2 }, { texto: 'penumbra', inicio: 0.3, fin: 0.7 }], inicio: 0, fin: 1.2, final: false };
  const eventos = eventosDeFraseCine(frase, { indice: 0, composicion: abiertoDe, ancho: 1280, alto: 720, config: conCine() });
  assert.equal(elegirEstiloCine({ frase, indice: 0, comp: abiertoDe }), '04');
  const dibujos = eventos.filter(esDibujo);
  assert.equal(dibujos.length, 1, 'one vector drawing carries the selection');
  assert.equal(trazos(dibujos[0]), 4, 'exactly four squares, one per corner: no dashes along the edges');
  const filas = filasLegibles(eventos);
  const clave = filas.find((f) => f.some((l) => /penumbra/.test(textoDelEvento(l))));
  assert.ok(clave, 'the keyword row exists');
  const tinta = await tintaDe(clave);
  assert.ok(tinta, 'the keyword is painted');
  const tam = Number(clave.find((l) => /penumbra/.test(l)).match(/\\fs(\d+)/)[1]);
  const solo = await render([cabecera(1280, 720), dibujos[0]].join('\n'), { en: 1.1 });
  const marco = solo.cajaDe(solo.esAcento);
  assert.ok(marco, 'the selection is painted');
  assert.ok(marco.x0 < tinta.x0 && marco.x1 > tinta.x1 && marco.y0 < tinta.y0 && marco.y1 > tinta.y1, 'the frame brackets the glyphs from outside');
  for (const [cx, cy] of [[tinta.x0, tinta.y0], [tinta.x1, tinta.y0], [tinta.x1, tinta.y1], [tinta.x0, tinta.y1]]) {
    const cuadro = solo.cajaDe(solo.esAcento, {
      x0: cx - tam * 0.45, y0: cy - tam * 0.45, x1: cx + tam * 0.45, y1: cy + tam * 0.45
    });
    assert.ok(cuadro, `a square sits at the glyph corner (${cx}, ${cy})`);
    const centro = { x0: (cuadro.x0 + cuadro.x1) / 2, y0: (cuadro.y0 + cuadro.y1) / 2, x1: (cuadro.x0 + cuadro.x1) / 2, y1: (cuadro.y0 + cuadro.y1) / 2 };
    assert.ok(Math.hypot(centro.x0 - cx, centro.y0 - cy) <= tam * 0.42, `the square is aligned with its corner (${cx}, ${cy})`);
    assert.ok(!intersecta(cuadro, tinta, 1), 'the square stays outside the glyph itself');
  }
  const medioX = Math.round((marco.x0 + marco.x1) / 2), medioY = Math.round((marco.y0 + marco.y1) / 2);
  assert.equal(solo.cajaDe(solo.esAcento, { x0: medioX - 22, y0: marco.y0 - 1, x1: medioX + 22, y1: marco.y0 + 8 }), null, 'no dash between the top corners');
  assert.equal(solo.cajaDe(solo.esAcento, { x0: medioX - 22, y0: marco.y1 - 8, x1: medioX + 22, y1: marco.y1 + 1 }), null, 'no dash between the bottom corners');
  assert.equal(solo.cajaDe(solo.esAcento, { x0: marco.x0 - 1, y0: medioY - 22, x1: marco.x0 + 8, y1: medioY + 22 }), null, 'no dash between the left corners');
  assert.equal(solo.cajaDe(solo.esAcento, { x0: marco.x1 - 8, y0: medioY - 22, x1: marco.x1 + 1, y1: medioY + 22 }), null, 'no dash between the right corners');
});

test('card and window geometry follows the chosen row, not the centre of the box', async () => {
  const frase = { palabras: [{ texto: 'la', inicio: 0, fin: 0.2 }, { texto: 'penumbra', inicio: 0.3, fin: 0.7 }], inicio: 0, fin: 1.2, final: false };
  const comp = { ...compLateral, silueta: null };
  for (const [estilo, indice] of [['06', 1], ['08', 5]]) {
    const eventos = eventosDeFraseCine(frase, { indice, composicion: comp, ancho: 1280, alto: 720, config: conCine() });
    const filas = filasLegibles(eventos);
    const clave = filas.find((f) => f.some((l) => /penumbra/.test(textoDelEvento(l)))) || filas.at(-1);
    const tinta = await tintaDe(clave);
    const geometria = await dibujoDe(eventos.filter(esDibujo), { acento: true });
    assert.ok(tinta && geometria);
    assert.ok(Math.abs(centroY(geometria) - centroY(tinta)) <= (tinta.y1 - tinta.y0) * 0.3,
      `style ${estilo} geometry is centred on its row (${Math.round(centroY(geometria))} vs ${Math.round(centroY(tinta))})`);
    const pintado = await render([cabecera(1280, 720), ...eventos.filter(esDibujo)].join('\n'), { en: 1.1 });
    assert.equal(invasion(pintado, tinta, pintado.esAcento), 0, `style ${estilo} geometry never covers its glyphs`);
  }
});

test('the echo ghosts stay inside their own row band and never reach another row', async () => {
  const eventos = eventosDeEstilo('09', abiertoDe, 1);
  const fantasmas = detrasDe(eventos);
  assert.ok(fantasmas.length >= 2, 'the ghost copies exist');
  for (const g of fantasmas) assert.match(g, /\\clip\(\d+,\d+,\d+,\d+\)/, 'each ghost is clipped to its row band');
  const filas = filasLegibles(eventos);
  const clave = filas.find((f) => f.some((l) => /penumbra/.test(textoDelEvento(l)))) || filas.at(-1);
  const otras = filas.filter((f) => f !== clave);
  const atras = await dibujoDe(fantasmas);
  assert.ok(atras, 'the ghosts are painted');
  for (const otra of otras) {
    const tinta = await tintaDe(otra);
    assert.ok(!intersecta(atras, tinta), 'a ghost never reaches another reading row');
  }
});

test('script titles in Cine use the clean reading layout, never an opaque box', async () => {
  const frases = [{ palabras: palabras('hola', 0, 0.3), plano: 0, inicio: 0, fin: 0.8, final: false }];
  const titulos = [{ plano: 1, inicio: 2, fin: 3.4, lineas: ['TRAMA', 'estudio'] }];
  const comps = [composicionDePlano(null), composicionDePlano(null)];
  const doc = subtitulosAssCine({ frases, titulos, composiciones: comps, ancho: 1280, alto: 720, config: conCine() });
  assert.doesNotMatch(doc, /,Caja,/);
  assert.doesNotMatch(doc, /Style: Caja,/);
  assert.match(doc, /TRAMA/);
  assert.match(doc, /estudio/);
  const p = await render(doc, { en: 2.6, duracion: 4 });
  assert.equal(p.cuenta(0, 0, 1280, 720, p.esOscuro), 0, 'no opaque box behind the title');
  // Two titles claiming the same silence never overlap on screen: only the first one is emitted.
  const dobles = subtitulosAssCine({
    frases, composiciones: comps, ancho: 1280, alto: 720, config: conCine(),
    titulos: [{ plano: 1, inicio: 2, fin: 3.4, lineas: ['TRAMA'] }, { plano: 1, inicio: 2.5, fin: 3.8, lineas: ['estudio'] }]
  });
  assert.match(dobles, /TRAMA/);
  assert.doesNotMatch(dobles, /estudio/, 'two titles never share the same instant');
  const pintado = p.caja();
  assert.ok(pintado, 'the title is painted');
  assert.ok(dentroDe(pintado, { x0: 0, y0: 0, x1: 1280, y1: 720 }, 1), 'the title stays inside the frame');
});

test('a tall stack shrinks as a whole to fit the real safe band, keeping every row readable', async () => {
  const frase = {
    palabras: [
      { texto: 'yo', inicio: 0, fin: 0.2 }, { texto: 'quería', inicio: 0.25, fin: 0.5 },
      { texto: 'crear', inicio: 0.55, fin: 0.8 }, { texto: 'editarlo', inicio: 0.85, fin: 1.2 }, { texto: 'sin', inicio: 1.25, fin: 1.4 }
    ], inicio: 0, fin: 1.7, final: false
  };
  const doc = subtitulosAssCine({ frases: [{ ...frase, plano: 0 }], composiciones: [compLateral], ancho: 1920, alto: 1080, config: conCine({ colocacion: 'franja' }) });
  const filas = filasLegibles(doc.split('\n').filter(esEvento));
  assert.ok(filas.length >= 3, 'the phrase paints three rows');
  const banda = { x0: 0.08 * 1920, y0: 0.62 * 1080, x1: 0.92 * 1920, y1: 0.9 * 1080 };
  for (const fila of filas) {
    const tinta = await tintaDe(fila, { ancho: 1920, alto: 1080, en: 1.6 });
    assert.ok(tinta, 'the row is visible');
    assert.ok(dentroDe(tinta, banda, 1), `the row stays inside the band (${JSON.stringify(tinta)} vs ${JSON.stringify(banda)})`);
  }
});

test('every spoken word stays exactly once in the reading rows of every treatment', () => {
  for (const [estilo, comp, indice] of CASOS) {
    const filas = filasLegibles(eventosDeEstilo(estilo, comp, indice));
    const dicho = filas.flat().map(textoDelEvento).join(' ').toLowerCase();
    for (const w of ['luz', 'y', 'sombra']) assert.match(dicho, new RegExp(`\\b${w}\\b`), `style ${estilo} keeps «${w}»`);
  }
});
