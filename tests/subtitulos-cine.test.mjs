import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { kitPorDefecto, resolverKit, presetsIntegrados, validarPreset } from '../resources/motor/kit/catalogo.mjs';
import { pythonConNumpy } from '../resources/motor/cartoon/proyecto.mjs';
import { subtitulosAss, composicionDePlano, esTomaEstatica, anchoInk, frasesDe } from '../resources/motor/montaje-material/acabado.mjs';
import {
  ESTILOS_CINE, elegirEstiloCine, eventosDeFraseCine, subtitulosAssCine, iclipSilueta, usaCineAdaptativo,
  escenaDeFraseCine, documentosCine, grafoSubtitulosCine, haloRecorte
} from '../resources/motor/montaje-material/subtitulos-cine.mjs';
import { ffmpegBin } from '../resources/motor/medicion.mjs';

const exec = promisify(execFile);
const FUENTES = join(fileURLToPath(new URL('../resources/motor/montaje-material/fuentes', import.meta.url)));
// Quoted for the filter graph, ':' escaped for the option parser: Windows paths (C:\...) need both.
const filtroRuta = (ruta) => `'${ruta.replace(/\\/g, '/').replace(/:/g, '\\:')}'`;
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
      '-ss', String(en), '-vf', `ass=filename=${filtroRuta(assPath)}:fontsdir=${filtroRuta(FUENTES)}`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'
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
  // A phrase with more than three words on a locked shot: 01 paints a decorative clipped word behind the subject plus a
  // readable line, and the word is clipped away from every reading row (the rare knockout only takes short keywords).
  const frase = {
    palabras: [{ texto: 'luz', inicio: 0, fin: 0.25 }, { texto: 'y', inicio: 0.3, fin: 0.4 }, { texto: 'sombra', inicio: 0.6, fin: 0.9 }, { texto: 'quieta', inicio: 0.95, fin: 1.2 }],
    inicio: 0, fin: 1.5, final: false
  };
  const eventos = eventosDeFraseCine(frase, { indice: 0, composicion: compLateral, ancho: 1280, alto: 720, config: conCine(), estilo: '01' });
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
  for (const palabra of ['luz', 'y', 'sombra', 'quieta']) assert.match(dicho, new RegExp(palabra), `the readable line carries «${palabra}»`);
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
  const visibles = eventosDeFraseCine(frase, { indice: 0, composicion: compTest, ancho: 1280, alto: 720, config: conCine(), estilo: '01' });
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
    await exec(ffmpegBin(), ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=0x202020:s=1280x720:d=2:r=25', '-vf', `ass=filename=${filtroRuta(assPath)}:fontsdir=${filtroRuta(FUENTES)}`, '-frames:v', '1', '-y', png]);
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

test('the selection treatment puts one square at each corner and a thin dashed rectangle outside the keyword glyphs', async () => {
  const frase = { palabras: [{ texto: 'la', inicio: 0, fin: 0.2 }, { texto: 'penumbra', inicio: 0.3, fin: 0.7 }], inicio: 0, fin: 1.2, final: false };
  const eventos = eventosDeFraseCine(frase, { indice: 0, composicion: abiertoDe, ancho: 1280, alto: 720, config: conCine() });
  assert.equal(elegirEstiloCine({ frase, indice: 0, comp: abiertoDe }), '04');
  const dibujos = eventos.filter(esDibujo);
  assert.ok(dibujos.length >= 1, 'vector drawing carries the selection');
  assert.ok(dibujos.reduce((s, d) => s + trazos(d), 0) > 4, 'four corner squares plus dashed edge segments');
  const filas = filasLegibles(eventos);
  const clave = filas.find((f) => f.some((l) => /penumbra/.test(textoDelEvento(l))));
  assert.ok(clave, 'the keyword row exists');
  const tinta = await tintaDe(clave);
  assert.ok(tinta, 'the keyword is painted');
  const tam = Number(clave.find((l) => /penumbra/.test(l)).match(/\\fs(\d+)/)[1]);
  const solo = await render([cabecera(1280, 720), ...dibujos].join('\n'), { en: 1.1 });
  const marco = solo.cajaDe(solo.esAcento);
  assert.ok(marco, 'the selection is painted');
  assert.ok(marco.x0 < tinta.x0 && marco.x1 > tinta.x1 && marco.y0 < tinta.y0 && marco.y1 > tinta.y1, 'the frame brackets the glyphs from outside');
  assert.equal(invasion(solo, tinta, solo.esAcento), 0, 'clear interior: no accent paint over the glyphs');
  // Four luminous corner squares at the outer corners.
  for (const [cx, cy] of [[marco.x0 + 4, marco.y0 + 4], [marco.x1 - 4, marco.y0 + 4], [marco.x1 - 4, marco.y1 - 4], [marco.x0 + 4, marco.y1 - 4]]) {
    const cuadro = solo.cajaDe(solo.esAcento, {
      x0: cx - tam * 0.14, y0: cy - tam * 0.14, x1: cx + tam * 0.14, y1: cy + tam * 0.14
    });
    assert.ok(cuadro, `a corner square sits at (${cx}, ${cy})`);
    assert.ok(cuadro.x1 - cuadro.x0 >= 3 && cuadro.y1 - cuadro.y0 >= 3, 'each corner has a visible square');
  }
  // Dashed edges along top, bottom, left, right (present AND visibly segmented with real gaps, not solid).
  const medioX = Math.round((marco.x0 + marco.x1) / 2), medioY = Math.round((marco.y0 + marco.y1) / 2);
  assert.ok(solo.cajaDe(solo.esAcento, { x0: medioX - 30, y0: marco.y0 - 1, x1: medioX + 30, y1: marco.y0 + 10 }), 'top dashed edge is painted');
  assert.ok(solo.cajaDe(solo.esAcento, { x0: medioX - 30, y0: marco.y1 - 10, x1: medioX + 30, y1: marco.y1 + 1 }), 'bottom dashed edge is painted');
  assert.ok(solo.cajaDe(solo.esAcento, { x0: marco.x0 - 1, y0: medioY - 30, x1: marco.x0 + 10, y1: medioY + 30 }), 'left dashed edge is painted');
  assert.ok(solo.cajaDe(solo.esAcento, { x0: marco.x1 - 10, y0: medioY - 30, x1: marco.x1 + 1, y1: medioY + 30 }), 'right dashed edge is painted');
  const yBorde = marco.y0 + 6;
  let transiciones = 0, previo = false;
  for (let x = marco.x0 + 20; x <= marco.x1 - 20; x++) {
    const hay = solo.esAcento(x, yBorde) || solo.esAcento(x, yBorde + 1);
    if (hay !== previo) { transiciones++; previo = hay; }
  }
  assert.ok(transiciones >= 6, `top edge is lightly dashed with multiple segments and gaps (transitions=${transiciones})`);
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

// ── S9: the rare glyph knockout ───────────────────────────────────────────────────────────────────────────────────
// A rear decorative word may pass behind the spoken ink, but never over it: a thin halo — 1–3 px at 1080 — cuts the
// rear ink in exactly the shape of the front glyphs and lets the video itself show through. Nothing is painted there
// and nothing of the video is cleared: the rear feed is a separate document, the halo is a mask, and the two are
// composited before the main track paints the words.

const ANCHO_RECORTE = 1920, ALTO_RECORTE = 1080, HALO_1080 = 2;
/** A shot where the giant keyword really crosses a reading row: the subject column hides its middle, so the visible
 *  ink on the right runs into the words. */
const compRecorte = {
  modo: 'lateral', cajas: [{ x0: 0.62, y0: 0.25, x1: 0.98, y1: 0.85, alinear: 'centro' }],
  silueta: [[0.3, 0.05, 0.7, 0.95]], estable: true, sujeto: { cx: 0.5, cy: 0.5 }
};
/** «penumbra» is the keyword and the first word: its giant copy is already on screen while the rest reveals. */
const fraseRecorte = {
  palabras: [
    { texto: 'penumbra', inicio: 0, fin: 0.3 }, { texto: 'de', inicio: 0.4, fin: 0.55 }, { texto: 'luz', inicio: 0.7, fin: 1.0 }
  ], inicio: 0, fin: 1.6, final: false
};
const escenaRecorte = ({ frase = fraseRecorte, ...extra } = {}) => escenaDeFraseCine(frase, {
  indice: 0, composicion: compRecorte, ancho: ANCHO_RECORTE, alto: ALTO_RECORTE, config: conCine(), estilo: '01', ...extra
});
const docsRecorte = (extra = {}) => documentosCine({
  frases: [{ ...fraseRecorte, plano: 0 }], composiciones: [compRecorte], ancho: ANCHO_RECORTE, alto: ALTO_RECORTE, config: conCine(), ...extra
});

/** Pixel reader of one raw RGB frame: the four inks of this harness plus the controlled video colour. */
function marcoRecorte(buffer, ancho, alto) {
  const px = (x, y) => [...buffer.subarray((y * ancho + x) * 3, (y * ancho + x) * 3 + 3)];
  const clase = (p) => {
    const [r, g, b] = p;
    if (b > 140 && r < 110 && g < 110) return 'video';
    if (r > 200 && g > 200 && b > 200) return 'blanco';
    if (r > 140 && g > 140 && b < 140) return 'tinta';
    if (r < 60 && g < 60 && b < 60) return 'negro';
    return 'otro';
  };
  const conjunto = (acepta) => {
    const s = new Set();
    for (let y = 0; y < alto; y++) for (let x = 0; x < ancho; x++) if (acepta(clase(px(x, y)))) s.add(y * ancho + x);
    return s;
  };
  /** Chebyshev distance from a pixel to the nearest pixel of a set (`max + 1` when it is farther than `max`). */
  const distancia = (x, y, set, max = 8) => {
    for (let d = 0; d <= max; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
      if (set.has((y + dy) * ancho + (x + dx))) return d;
    }
    return max + 1;
  };
  return { px, clase, conjunto, distancia, ancho, alto };
}

/** Writes the four documents of a Cine render in a scratch folder and renders frames through the real graph. */
async function tallerRecorte(docs, { ancho = ANCHO_RECORTE, alto = ALTO_RECORTE, duracion = 3 } = {}) {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'cine-knock-'));
  const documentos = {
    'subtitulos.ass': docs.principal, 'subtitulos-trasero.ass': docs.trasero,
    'subtitulos-mascara.ass': docs.mascara, 'lectura.ass': docs.lectura
  };
  for (const [nombre, contenido] of Object.entries(documentos)) await fs.writeFile(join(dir, nombre), contenido);
  const frame = async (grafo, en) => {
    const { stdout } = await exec(ffmpegBin(), [
      '-v', 'error', '-f', 'lavfi', '-i', `color=c=0x0000FF:s=${ancho}x${alto}:d=${duracion}:r=25`,
      '-ss', String(en), '-filter_complex', grafo, '-map', '[v]', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'
    ], { cwd: dir, encoding: 'buffer', maxBuffer: 96 * 1024 * 1024 });
    return marcoRecorte(stdout, ancho, alto);
  };
  return { dir, frame, cerrar: () => fs.rm(dir, { recursive: true, force: true }) };
}

const TRASERO_SOLO = '[0:v]null,ass=subtitulos-trasero.ass:fontsdir=fuentes[v]';
const PRINCIPAL_SOLO = '[0:v]null,ass=subtitulos.ass:fontsdir=fuentes[v]';
const MASCARA_SOLA = `color=black:s=${ANCHO_RECORTE}x${ALTO_RECORTE}:r=25,ass=subtitulos-mascara.ass:fontsdir=fuentes,format=gray,lut=y='if(gt(val,127),255,0)'[v]`;

test('the knockout halo is thin and scalable: 1–3 px, from the 1080 baseline', () => {
  assert.equal(haloRecorte(1080), HALO_1080);
  assert.equal(haloRecorte(720), 1);
  assert.equal(haloRecorte(1080), 2);
  assert.equal(haloRecorte(1920), 3, 'a vertical frame never gets a thicker halo than 3 px');
});

test('the knockout is rare: only the depth word of a short keyword that really crosses a reading row', () => {
  const escena = escenaRecorte();
  assert.equal(escena.estilo, '01');
  assert.ok(escena.recorte, 'the eligible phrase is knocked out');
  assert.equal(escena.recorte.halo, HALO_1080);
  // The rear ink lives on its own feed: out of the main track, with the silhouette clip only (no row rectangles).
  assert.ok(escena.retro.length >= 1, 'the rear word is emitted on its own feed');
  assert.equal(escena.eventos.filter((l) => /\\iclip\(/.test(l)).length, 0, 'the main track carries no rear word');
  const clipRetro = escena.retro.find((l) => /\\iclip\(/.test(l));
  assert.equal(rectsDeClip(clipRetro), compRecorte.silueta.length, 'no rectangle exclusion: the halo does the cutting');
  assert.equal(escena.mascara.length, filasLegibles(escena.eventos).length, 'one mask event per reading row');
  for (const m of escena.mascara) {
    assert.match(m, new RegExp(`\\\\bord${HALO_1080}\\\\3c&HFFFFFF&`), 'the mask is the glyph plus its thin halo');
    assert.match(m, /\\c&HFFFFFF&/, 'the mask paints white, never a colour');
    assert.doesNotMatch(m, /\\c&H3CF0E6&/, 'no ink colour leaks into the mask');
  }
  // A mask that ignored the reveal would cut the rear word before the words appear.
  for (const m of escena.mascara) assert.match(m, /\\alpha&HFF&\\blur14\\t\(\d+,\d+,\\alpha&H00&/, 'the mask reveals with its word');

  // Everything else keeps the clean T3 baseline: short keyword, single word, locked shot, real crossing.
  const sinCruce = { ...compRecorte, silueta: [[0, 0, 1, 1]] };
  assert.equal(escenaRecorte({ composicion: sinCruce }).recorte, null, 'a whole-frame silhouette hides the word: nothing to knock out');
  assert.equal(escenaRecorte({ composicion: { ...compRecorte, silueta: null } }).recorte, null, 'no silhouette, no occlusion');
  assert.equal(escenaRecorte({ estilo: '03' }).recorte, null, 'the common stack never knocks anything out');
  const fraseLarga = { ...fraseRecorte, palabras: [...fraseRecorte.palabras, { texto: 'quieta', inicio: 1.1, fin: 1.4 }] };
  assert.equal(escenaRecorte({ frase: fraseLarga }).recorte, null, 'longer speech keeps the quiet stack');
  const claveLarga = { ...fraseRecorte, palabras: [{ texto: 'extraordinariamente', inicio: 0, fin: 0.5 }, { texto: 'de', inicio: 0.6, fin: 0.7 }, { texto: 'luz', inicio: 0.8, fin: 1 }] };
  assert.equal(escenaRecorte({ frase: claveLarga }).recorte, null, 'only a short keyword may be knocked out');
  // Without the knockout the depth word keeps the rectangle exclusion of T3.
  const base = escenaRecorte({ composicion: { ...compRecorte, silueta: null } });
  const conExclusion = escenaRecorte({ frase: fraseLarga });
  const detras = conExclusion.eventos.find((l) => /\\iclip\(/.test(l));
  assert.ok(detras, 'a non-eligible depth word stays on the main track');
  assert.equal(rectsDeClip(detras), compRecorte.silueta.length + filasLegibles(conExclusion.eventos).length, 'the rear word is still clipped away from every reading row');
  assert.ok(base.eventos.length > 0);
});

test('the Cine render splits into main, rear and mask documents plus a reading-only track', () => {
  const docs = docsRecorte();
  assert.equal(docs.recortes, 1);
  const eventos = (doc) => doc.split('\n').filter(esEvento);
  assert.equal(eventos(docs.principal).filter((l) => /\\iclip\(/.test(l)).length, 0, 'the main document carries no rear ink');
  const retro = eventos(docs.trasero);
  assert.ok(retro.length >= 1, 'the rear ink is its own document');
  assert.ok(retro.every((l) => rectsDeClip(l) === compRecorte.silueta.length), 'the rear feed is only clipped by the silhouette');
  assert.equal(eventos(docs.mascara).length, filasLegibles(eventos(docs.principal)).length, 'the mask follows the reading rows');
  // The reading track: only foreground glyphs, no geometry, no ghosts, no rear ink.
  const lectura = eventos(docs.lectura);
  assert.ok(lectura.length >= 1);
  assert.ok(lectura.every((l) => !/\\p1/.test(l) && capaDe(l) >= 2 && !/\\iclip\(/.test(l)), 'the reading track is only the words');
  const dicho = lectura.map(textoDelEvento).join(' ');
  for (const palabra of ['penumbra', 'de', 'luz']) assert.match(dicho, new RegExp(`\\b${palabra}\\b`));
  assert.equal(lectura.some((l) => /cine-0[0-9]/.test(l) && capaDe(l) < 2), false);

  // The graph: one clean feed when nothing is knocked out, the three feeds and the mask when something is.
  const simple = grafoSubtitulosCine({ texturas: 'null', ancho: 1280, alto: 720, fps: 25, recortes: 0 });
  assert.equal(simple, '[0:v]null,ass=subtitulos.ass:fontsdir=fuentes[v]', 'no eligible event, no extra graph');
  const compuesto = grafoSubtitulosCine({ texturas: 'null', ancho: 1280, alto: 720, fps: 25, recortes: 1 });
  assert.match(compuesto, /split=2/, 'the clean video feeds both the base and the rear ink');
  assert.match(compuesto, /subtitulos-trasero\.ass/);
  assert.match(compuesto, /color=black:s=1280x720/, 'the mask is rendered on black, so only its own ink counts');
  assert.match(compuesto, /subtitulos-mascara\.ass/);
  assert.match(compuesto, /lut=y='if\(gt\(val,127\),255,0\)'/, 'the mask is hard black or white: no blended pixels');
  assert.match(compuesto, /\[rec_tinta\]\[rec_halo\]alphamerge|\[rec_capa\]/);
  assert.ok(compuesto.indexOf('subtitulos-mascara.ass') < compuesto.indexOf('alphamerge'), 'the halo becomes the alpha of the rear feed');
  assert.ok(compuesto.indexOf('subtitulos-trasero.ass') < compuesto.lastIndexOf('ass=subtitulos.ass'), 'the rear ink is composited before the words are painted');
  assert.match(compuesto, /\[rec_plano\]ass=subtitulos\.ass:fontsdir=fuentes\[v\]$/, 'the main track paints last');

  // A render where nothing collides keeps every document empty but the main one, which keeps the depth word.
  // Here the depth treatment is chosen (locked shot, short phrase) but the subject column covers the words, so the
  // word has nothing to cross: the T3 rectangle exclusion stays and no extra feed is built.
  const compSinCruce = { ...compRecorte, silueta: [[0.6, 0.2, 1, 0.9]] };
  const sinRecorte = documentosCine({ frases: [{ ...FRASE_CORTA, plano: 0 }], composiciones: [compSinCruce], ancho: ANCHO_RECORTE, alto: ALTO_RECORTE, config: conCine() });
  assert.equal(sinRecorte.recortes, 0);
  assert.equal(sinRecorte.trasero.split('\n').filter(esEvento).length, 0);
  assert.equal(sinRecorte.mascara.split('\n').filter(esEvento).length, 0);
  assert.match(sinRecorte.principal, /\\iclip\(m /, 'the depth word stays in the main track, clipped by rectangle');
  assert.equal(sinRecorte.principal, subtitulosAssCine({ frases: [{ ...FRASE_CORTA, plano: 0 }], composiciones: [compSinCruce], ancho: ANCHO_RECORTE, alto: ALTO_RECORTE, config: conCine() }));
});

test('the knockout cuts the rear ink in the shape of the front glyphs and reveals the video through it', async () => {
  const docs = docsRecorte();
  assert.equal(docs.recortes, 1, 'the phrase really takes the knockout');
  const taller = await tallerRecorte(docs);
  try {
    const grafo = grafoSubtitulosCine({ texturas: 'null', ancho: ANCHO_RECORTE, alto: ALTO_RECORTE, fps: 25, recortes: docs.recortes });
    const compuesto = await taller.frame(grafo, 1.4);
    const trasero = await taller.frame(TRASERO_SOLO, 1.4);
    const frente = await taller.frame(PRINCIPAL_SOLO, 1.4);
    const tinta = trasero.conjunto((c) => c === 'tinta');
    const pintura = frente.conjunto((c) => c !== 'video');
    assert.ok(tinta.size > 0, 'the rear word is really painted');
    assert.ok(pintura.size > 0, 'the front ink is really painted');

    // The words arrive untouched and the rear ink keeps its colour everywhere except the halo.
    let frenteIgual = 0;
    for (const k of pintura) { const x = k % ANCHO_RECORTE, y = (k - x) / ANCHO_RECORTE; if (compuesto.clase(compuesto.px(x, y)) === frente.clase(frente.px(x, y))) frenteIgual++; }
    assert.ok(frenteIgual >= pintura.size * 0.98, `the front ink survives the composite (${frenteIgual}/${pintura.size})`);
    let conservada = 0;
    for (const k of tinta) { const x = k % ANCHO_RECORTE, y = (k - x) / ANCHO_RECORTE; if (compuesto.clase(compuesto.px(x, y)) === 'tinta') conservada++; }
    assert.ok(conservada >= tinta.size * 0.9, `the rear ink is not erased (${conservada}/${tinta.size})`);

    // The halo: rear ink replaced by the controlled video colour, inside it and nowhere else.
    const cortes = [];
    let negroFuera = 0;
    for (const k of tinta) {
      const x = k % ANCHO_RECORTE, y = (k - x) / ANCHO_RECORTE;
      const c = compuesto.clase(compuesto.px(x, y));
      const d = compuesto.distancia(x, y, pintura);
      // Past the halo the rear ink keeps its colour: the knockout paints no stroke and no plate over it.
      if (c === 'negro' && d > HALO_1080 + 1) negroFuera++;
      if (c !== 'video') continue;
      cortes.push([x, y, d]);
    }
    assert.equal(negroFuera, 0, 'the knockout paints no black over or beside the rear ink');
    assert.ok(cortes.length > 0, 'the rear ink is really cut around the front ink');
    const lejos = cortes.filter(([, , d]) => d > HALO_1080 + 1);
    assert.equal(lejos.length, 0, `every cut pixel is inside the front glyph halo (${lejos.length} are far from the glyphs)`);
    assert.ok(Math.max(...cortes.map(([, , d]) => d)) <= HALO_1080, 'the halo is a thin outline of the glyph');

    // Glyph shape, not a rectangle: the rear ink shows again inside the front text's own box, away from the letters.
    const xs = [...pintura].map((k) => k % ANCHO_RECORTE), ys = [...pintura].map((k) => (k - (k % ANCHO_RECORTE)) / ANCHO_RECORTE);
    const caja = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    let dentro = 0;
    for (const k of tinta) {
      const x = k % ANCHO_RECORTE, y = (k - x) / ANCHO_RECORTE;
      if (x < caja.x0 || x > caja.x1 || y < caja.y0 || y > caja.y1) continue;
      if (compuesto.clase(compuesto.px(x, y)) !== 'tinta') continue;
      if (compuesto.distancia(x, y, pintura, 4) <= HALO_1080 + 1) continue;
      dentro++;
    }
    assert.ok(dentro > 0, 'the rear ink survives inside the front text box: the cut follows the glyphs, not the box');
  } finally { await taller.cerrar(); }
});

test('nothing is cut before the front word is revealed', async () => {
  const docs = docsRecorte();
  const taller = await tallerRecorte(docs);
  try {
    const grafo = grafoSubtitulosCine({ texturas: 'null', ancho: ANCHO_RECORTE, alto: ALTO_RECORTE, fps: 25, recortes: docs.recortes });
    // Before the reveal («de» starts at 0.4 s, «luz» at 0.7 s) only the keyword is on screen.
    const compuesto = await taller.frame(grafo, 0.2);
    const trasero = await taller.frame(TRASERO_SOLO, 0.2);
    const frente = await taller.frame(PRINCIPAL_SOLO, 0.2);
    const mascaraFutura = await taller.frame(MASCARA_SOLA, 1.4);
    const tinta = trasero.conjunto((c) => c === 'tinta');
    const pintura = frente.conjunto((c) => c !== 'video');
    assert.ok(tinta.size > 0 && pintura.size > 0);
    const cortes = [];
    for (const k of tinta) {
      const x = k % ANCHO_RECORTE, y = (k - x) / ANCHO_RECORTE;
      if (compuesto.clase(compuesto.px(x, y)) !== 'video') continue;
      cortes.push([x, y, compuesto.distancia(x, y, pintura)]);
    }
    assert.ok(cortes.length > 0, 'the halo already cuts around the word that is on screen');
    assert.equal(cortes.filter(([, , d]) => d > HALO_1080 + 1).length, 0, 'and only around it');
    // Where the mask will later be, the rear ink is still whole: the knockout waits for its word.
    const haloFuturo = mascaraFutura.conjunto((c) => c === 'blanco');
    let intacto = 0;
    for (const k of haloFuturo) {
      const x = k % ANCHO_RECORTE, y = (k - x) / ANCHO_RECORTE;
      if (pintura.has(k)) continue; // the revealed keyword is already cut, as it should be
      if (trasero.clase(trasero.px(x, y)) !== 'tinta') continue;
      if (compuesto.clase(compuesto.px(x, y)) === 'tinta') intacto++;
    }
    assert.ok(intacto > 0, 'the rear ink is untouched under the words that have not been said yet');
  } finally { await taller.cerrar(); }
});

// ── S9 in the renderer: the render really splits the feeds and publishes the reading track ────────────────────────

/** A fake express response that collects the SSE events of the render. */
function respuestaFalsa() {
  const datos = [];
  const res = {
    headersSent: false, writableEnded: false, destroyed: false, datos,
    setHeader() {}, flushHeaders() { this.headersSent = true; },
    write(linea) { const m = /^data: (.*)\n\n$/.exec(linea); if (m) datos.push(JSON.parse(m[1])); return true; },
    end() { this.writableEnded = true; }, on() { return this; }, off() { return this; }
  };
  return res;
}

test('the renderer burns the rear ink on its own feed and leaves the reading track beside the video', async () => {
  const { crearMontajeMaterial } = await import('../resources/motor/montaje-material/montaje.mjs');
  const base = kitPorDefecto();
  const kit = {
    ...base,
    color: { ...base.color, activo: false },
    transiciones: { ...base.transiciones, activo: false, empuje: { narrado: 0, imagen: 0, largo: 0 } },
    subtitulos: { ...base.subtitulos, estiloCine: true }
  };
  const taller = await fs.mkdtemp(join(os.tmpdir(), 'cine-render-'));
  const proyecto = join(taller, 'proyecto');
  const research = join(taller, 'research');
  try {
    await fs.mkdir(join(proyecto), { recursive: true });
    await fs.mkdir(join(research, 'material'), { recursive: true });
    const audioPath = join(taller, 'voz.wav');
    await exec(ffmpegBin(), ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=2.2', '-c:a', 'pcm_s16le', audioPath]);
    await exec(ffmpegBin(), ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=320x240:d=3:r=25', '-pix_fmt', 'yuv420p', join(research, 'material', 'T01_a.mov')]);
    await fs.writeFile(join(research, 'guion.md'), [
      '| # | escena | t (s) | dur | fuente | movimiento | narración |',
      '|---|---|---|---|---|---|---|',
      '| 1 | E1 | 0 | 2,20 | rodaje-persona | plano fijo, trípode | «luz y sombra» |'
    ].join('\n'));
    await fs.writeFile(join(research, 'material', 'indice.md'), '| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| T01_a.mov | rodaje | T01 | 1 | azul |\n');
    // A locked shot with a real silhouette beside the words, so the giant keyword really crosses a reading row.
    const analisis = {
      cobertura: 0.3, caja: [0.36, 0.05, 0.64, 0.95], cabeza: [0.44, 0.05, 0.56, 0.28], centro: [0.5, 0.3],
      silueta: [[0.3, 0.05, 0.7, 0.95]]
    };
    const motor = crearMontajeMaterial({
      dirFor: () => proyecto,
      transcribe: async () => [
        { text: 'luz', start: 0.1, end: 0.3 }, { text: 'y', start: 0.35, end: 0.5 }, { text: 'sombra', start: 0.6, end: 1.1 }
      ],
      espacio: async () => [analisis],
      kitDelEstilo: async () => kit
    });
    const cuerpo = { projectId: 'cine-recorte', title: 'Recorte', format: 'horizontal', estiloUsuarioId: 'cine-director', audioPath, researchPath: research };
    const { manifest } = await motor.prepare(cuerpo, { onEvent: () => {} });
    const res = respuestaFalsa();
    await motor.render({}, res, { manifest, dir: proyecto, onCancel: () => {} });
    const final = res.datos.find((d) => d.type === 'done' || d.type === 'error');
    assert.equal(final?.type, 'done', final?.message);

    // The readable track travels beside the video: only the words, nothing to interpret.
    const lecturaPath = join(final.videoPath, '..', 'subtitulos-lectura.ass');
    const lectura = await fs.readFile(lecturaPath, 'utf8');
    const eventos = lectura.split('\n').filter(esEvento);
    assert.ok(eventos.length >= 1, 'the reading track carries the words');
    assert.match(lectura, /sombra/);
    assert.ok(eventos.every((l) => !/\\p1/.test(l) && !/\\iclip\(/.test(l) && capaDe(l) >= 2), 'no geometry, no ghosts, no rear ink');

    // And in the video itself the rear ink passes *behind* the words: it is still there inside the reading box, with
    // the clean take (blue) showing through the thin halo that separates it from the glyphs.
    const { stdout } = await exec(ffmpegBin(), ['-v', 'error', '-ss', '1.2', '-i', final.videoPath, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
      { encoding: 'buffer', maxBuffer: 32 * 1024 * 1024 });
    const ancho = final.width, alto = final.height;
    const px = (x, y) => [...stdout.subarray((y * ancho + x) * 3, (y * ancho + x) * 3 + 3)];
    const clase = (p) => {
      const [r, g, b] = p;
      if (r > 170 && g > 170 && b < 150) return 'tinta';
      if (r > 190 && g > 190 && b > 190) return 'blanco';
      if (b > 120 && b > r + 60 && b > g + 60) return 'video';
      if (r < 50 && g < 50 && b < 50) return 'negro';
      return 'otro';
    };
    const blancos = [], tintas = [], videos = [];
    for (let y = 0; y < alto; y += 2) for (let x = 0; x < ancho; x += 2) {
      const c = clase(px(x, y));
      if (c === 'blanco') blancos.push([x, y]);
      else if (c === 'tinta') tintas.push([x, y]);
      else if (c === 'video') videos.push([x, y]);
    }
    assert.ok(blancos.length > 0, 'the spoken words are painted');
    assert.ok(tintas.length > 0, 'the accent ink (giant keyword and its reading row) is painted');
    assert.ok(videos.length > 0, 'the take is behind everything');
    const caja = {
      x0: Math.min(...blancos.map(([x]) => x)), x1: Math.max(...blancos.map(([x]) => x)),
      y0: Math.min(...blancos.map(([, y]) => y)), y1: Math.max(...blancos.map(([, y]) => y))
    };
    const tintaEnCaja = tintas.filter(([x, y]) => x >= caja.x0 - 2 && x <= caja.x1 + 2 && y >= caja.y0 - 2 && y <= caja.y1 + 2);
    assert.ok(tintaEnCaja.length > 0, 'the rear ink survives inside the reading box: the cut follows the glyph shape');
    const haloDeVideo = videos.filter(([x, y]) => blancos.some(([bx, by]) => Math.max(Math.abs(bx - x), Math.abs(by - y)) <= 8));
    assert.ok(haloDeVideo.length > 0, 'the video shows through the halo around the glyphs');
  } finally {
    await fs.rm(taller, { recursive: true, force: true });
  }
});

// ── T5/T3 adjustments: visual contrast preference & negligible 640×360 knockout contact ─────────────────────────

test('Cine avoids a bright/busy region when a clean lower band exists, while sparse ordinary shots stay put', async () => {
  const frase = {
    palabras: [
      { texto: 'desde', inicio: 0.1, fin: 0.35 },
      { texto: 'un', inicio: 0.4, fin: 0.55 },
      { texto: 'solo', inicio: 0.6, fin: 0.8 },
      { texto: 'escritorio', inicio: 0.85, fin: 1.4 }
    ],
    inicio: 0.1, fin: 1.9, final: false
  };
  const rejillaDensaArriba = [
    [[0.12, 0.25, 0.04], [0.42, 0.84, 0.24], [0.51, 0.89, 0.31], [0.50, 0.87, 0.29], [0.39, 0.78, 0.22], [0.10, 0.22, 0.03]],
    [[0.18, 0.35, 0.06], [0.48, 0.86, 0.28], [0.56, 0.91, 0.33], [0.55, 0.88, 0.30], [0.44, 0.82, 0.25], [0.14, 0.28, 0.05]],
    [[0.15, 0.30, 0.05], [0.46, 0.84, 0.26], [0.58, 0.90, 0.32], [0.57, 0.89, 0.30], [0.43, 0.80, 0.24], [0.12, 0.25, 0.04]],
    [[0.10, 0.22, 0.03], [0.35, 0.72, 0.18], [0.52, 0.85, 0.27], [0.53, 0.84, 0.26], [0.36, 0.74, 0.19], [0.09, 0.20, 0.02]],
    [[0.04, 0.08, 0.00], [0.09, 0.16, 0.01], [0.28, 0.52, 0.09], [0.29, 0.54, 0.09], [0.08, 0.15, 0.01], [0.04, 0.07, 0.00]],
    [[0.03, 0.06, 0.00], [0.06, 0.12, 0.00], [0.18, 0.38, 0.04], [0.19, 0.40, 0.04], [0.06, 0.11, 0.00], [0.03, 0.06, 0.00]]
  ];
  const rejillaOrdinaria = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => [0.24, 0.44, 0.04]));

  const compAbiertoDenso = {
    modo: 'abierto', cajas: [{ x0: 0.1, y0: 0.1, x1: 0.9, y1: 0.5, alinear: 'centro' }],
    silueta: null, estable: false, sujeto: { cx: 0.5, cy: 0.72, caja: [0.42, 0.65, 0.58, 0.96] },
    fondo: rejillaDensaArriba
  };
  const movida = escenaDeFraseCine(frase, { indice: 0, composicion: compAbiertoDenso, ancho: 1920, alto: 1080, config: conCine() });
  assert.equal(movida.estilo, '03', 'falls back to the quiet readable stack');
  assert.doesNotMatch(movida.eventos.join('\n'), /,Caja,|Style: Caja,|\\bord(?!0\b)\d+/, 'no opaque box or thick stroke');
  const posicionesY = movida.lectura.map((l) => Number(l.match(/\\pos\(-?\d+,(-?\d+)\)/)?.[1] || 0));
  assert.ok(posicionesY.every((y) => y >= 1080 * 0.65), `moved stack to clean lower region (ys=${posicionesY.join(',')})`);

  // Sparse ordinary shot keeps its original composition box and treatment unchanged.
  const compOrdinario = { ...compAbiertoDenso, fondo: rejillaOrdinaria };
  const ordinaria = escenaDeFraseCine(frase, { indice: 0, composicion: compOrdinario, ancho: 1920, alto: 1080, config: conCine() });
  assert.equal(ordinaria.estilo, '03', 'ordinary 4-word phrase keeps stack in upper box');
  const posOrdinariaY = ordinaria.lectura.map((l) => Number(l.match(/\\pos\(-?\d+,(-?\d+)\)/)?.[1] || 0));
  assert.ok(posOrdinariaY.every((y) => y <= 1080 * 0.55), `ordinary shot stays in its upper box (ys=${posOrdinariaY.join(',')})`);

  // Short phrase in ordinary open shot keeps '04'; in dense upper shot moves to '03' lower band.
  const fraseCorta = { palabras: frase.palabras.slice(0, 3), inicio: 0.1, fin: 1.2, final: false };
  assert.equal(escenaDeFraseCine(fraseCorta, { indice: 0, composicion: compOrdinario, ancho: 1920, alto: 1080, config: conCine() }).estilo, '04');
  const cortaMovida = escenaDeFraseCine(fraseCorta, { indice: 0, composicion: compAbiertoDenso, ancho: 1920, alto: 1080, config: conCine() });
  assert.equal(cortaMovida.estilo, '03');
  const ysCorta = cortaMovida.lectura.map((l) => Number(l.match(/\\pos\(-?\d+,(-?\d+)\)/)?.[1] || 0));
  assert.ok(ysCorta.every((y) => y >= 1080 * 0.65), `short dense upper phrase moves down too (ys=${ysCorta.join(',')})`);

  // Non-Cine path (acabado.mjs) ignores fondo and stays untouched.
  const estandar = subtitulosAss({ frases: [{ ...frase, plano: 0 }], composiciones: [compAbiertoDenso], ancho: 1920, alto: 1080 });
  assert.doesNotMatch(estandar, /cine-\d\d/);
  const yEstandar = [...estandar.matchAll(/\\pos\(-?\d+,(-?\d+)\)/g)].map((m) => Number(m[1]));
  assert.ok(yEstandar.every((y) => y <= 1080 * 0.55), 'standard non-Cine placement does not move');

  // Render proof: bright high-frequency upper half + dark lower half rendered through Cine + espacio-texto.py grid.
  const taller = await fs.mkdtemp(join(os.tmpdir(), 'cine-contraste-'));
  try {
    const { crearMontajeMaterial } = await import('../resources/motor/montaje-material/montaje.mjs');
    const base = kitPorDefecto();
    const kit = {
      ...base,
      color: { ...base.color, activo: false },
      transiciones: { ...base.transiciones, activo: false, empuje: { narrado: 0, imagen: 0, largo: 0 } },
      subtitulos: { ...base.subtitulos, estiloCine: true }
    };
    const proyecto = join(taller, 'proyecto');
    const research = join(taller, 'research');
    await fs.mkdir(proyecto, { recursive: true });
    await fs.mkdir(join(research, 'material'), { recursive: true });
    const audioPath = join(taller, 'voz.wav');
    await exec(ffmpegBin(), ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=2.0', '-c:a', 'pcm_s16le', audioPath]);
    // Bright busy checkerboard upper 62% + clean dark lower 38%.
    await exec(ffmpegBin(), [
      '-v', 'error', '-f', 'lavfi',
      '-i', 'nullsrc=s=640x360:d=2.2:r=25,geq=lum=\'if(lt(Y,225),if(eq(mod(floor(X/10)+floor(Y/10),2),0),240,95),20)\':cb=128:cr=128',
      '-pix_fmt', 'yuv420p', join(research, 'material', 'T01_a.mp4')
    ]);
    await fs.writeFile(join(research, 'guion.md'), [
      '| # | escena | t (s) | dur | fuente | movimiento | narración |',
      '|---|---|---|---|---|---|---|',
      '| 1 | E1 | 0 | 2,00 | rodaje-persona | plano fijo | «desde un solo escritorio» |'
    ].join('\n'));
    await fs.writeFile(join(research, 'material', 'indice.md'), '| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| T01_a.mp4 | rodaje | T01 | 1 | collage |\n');
    // Extract mid-frame and compute real rejilla_fondo via espacio-texto.py (without needing rembg network/model).
    const midFrame = join(taller, 'mid.jpg');
    await exec(ffmpegBin(), ['-v', 'error', '-ss', '1.0', '-i', join(research, 'material', 'T01_a.mp4'), '-frames:v', '1', midFrame]);
    const pyScript = [
      'import importlib.util, json, sys',
      'from PIL import Image',
      'spec = importlib.util.spec_from_file_location("espacio_texto", "resources/python/procesos/espacio-texto.py")',
      'mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)',
      `im = Image.open(${JSON.stringify(midFrame)}).convert("RGB"); im.thumbnail((mod.ANCHO, mod.ANCHO * 2))`,
      'print(json.dumps(mod.rejilla_fondo(im)))'
    ].join('; ');
    // The system python3 may lack Pillow (GitHub runners): use one with numpy, scipy and PIL, as the app does.
    const { stdout: fondoJson } = await exec(await pythonConNumpy(), ['-c', pyScript]);
    const fondoReal = JSON.parse(fondoJson.trim());
    assert.equal(fondoReal.length, 6);
    assert.equal(fondoReal[0].length, 6);

    const motor = crearMontajeMaterial({
      dirFor: () => proyecto,
      transcribe: async () => [
        { text: 'desde', start: 0.1, end: 0.3 }, { text: 'un', start: 0.35, end: 0.5 },
        { text: 'solo', start: 0.55, end: 0.75 }, { text: 'escritorio', start: 0.8, end: 1.3 }
      ],
      espacio: async () => [{ cobertura: 0.0, caja: null, centro: null, cabeza: null, rejilla: [], fondo: fondoReal }],
      kitDelEstilo: async () => kit
    });
    const { manifest } = await motor.prepare({ projectId: 'cine-contraste', title: 'Contraste', format: 'horizontal', estiloUsuarioId: 'cine-director', audioPath, researchPath: research }, { onEvent: () => {} });
    const res = respuestaFalsa();
    await motor.render({}, res, { manifest, dir: proyecto, onCancel: () => {} });
    const done = res.datos.find((d) => d.type === 'done' || d.type === 'error');
    assert.equal(done?.type, 'done', done?.message);
    const lecturaAss = await fs.readFile(join(done.videoPath, '..', 'subtitulos-lectura.ass'), 'utf8');
    const ysRender = [...lecturaAss.matchAll(/\\pos\(-?\d+,(-?\d+)\)/g)].map((m) => Number(m[1]));
    assert.ok(ysRender.length >= 2 && ysRender.every((y) => y >= 1080 * 0.65), `real frame grid moved text to dark lower area (ys=${ysRender.join(',')})`);
    const { stdout: qaOut } = await exec('node', [
      'resources/skills/cine-director/scripts/comprobar-subtitulos.mjs',
      done.videoPath, '--muestras', '4'
    ]);
    const qa = JSON.parse(qaOut);
    assert.equal(qa.veredicto, 'ok', `QA visibility audit passes after relocation: ${qa.mensaje}`);
  } finally {
    await fs.rm(taller, { recursive: true, force: true });
  }
});

test('recorteElegible ignores negligible 640x360 bounding-box overlap when glyphs do not intersect', () => {
  const analisis = {
    cobertura: 0.216, caja: [0.28, 0.16, 0.61, 0.92], cabeza: [0.40, 0.16, 0.58, 0.39],
    centro: [0.445, 0.55], silueta: [[0.28, 0.39, 0.61, 0.92], [0.40, 0.16, 0.58, 0.39]]
  };
  const comp = composicionDePlano(analisis, 'horizontal', { estable: true });
  const frase = frasesDe(
    [{ text: 'horizonte', start: 0, end: 0.3 }, { text: 'y', start: 0.36, end: 0.63 }, { text: 'mar', start: 0.72, end: 1.18 }],
    [{ inicio: 0, duracion: 2 }]
  )[0];
  const cfg640 = conCine({ tamanos: { pequeno: 0.06, medio: 0.085, grande: 0.13, gigante: 0.2 } });
  const esc = escenaDeFraseCine(frase, { indice: 0, composicion: comp, ancho: 640, alto: 360, config: cfg640 });
  assert.equal(esc.estilo, '01');
  assert.equal(esc.recorte, null, 'negligible conservative overlap does not trigger multi-feed knockout');
  const detras = esc.eventos.find((l) => /\\iclip\(/.test(l));
  assert.ok(detras, 'keeps standard rectangle exclusion on main track');

  // Even with smaller reading size yielding ~55px conservative overlap, knockout stays off.
  const cfgMenor = conCine({ tamanos: { pequeno: 0.06, medio: 0.08, grande: 0.12, gigante: 0.18 } });
  const escMenor = escenaDeFraseCine(frase, { indice: 0, composicion: comp, ancho: 640, alto: 360, config: cfgMenor });
  assert.equal(escMenor.recorte, null, 'small ~32-55px estimated overlap stays ineligible');

  // Genuine positive knockout still triggers cleanly at both 1080p and 360p.
  assert.ok(escenaRecorte().recorte, 'positive 1080p knockout still triggers');
  assert.ok(escenaDeFraseCine(fraseRecorte, { indice: 0, composicion: compRecorte, ancho: 640, alto: 360, config: conCine(), estilo: '01' }).recorte, 'positive 360p knockout still triggers');
});

// ── S11–S14: compact stack, dashed selection with corner handles, selective rise & behind-object ─────────────────

test('S11: related rows stack as a compact block with visibly less air yet no glyph overlap and accent size kept', async () => {
  const frase = {
    palabras: [
      { texto: 'primero', inicio: 0, fin: 0.25 },
      { texto: 'con', inicio: 0.25, fin: 0.45 },
      { texto: 'estilos', inicio: 0.45, fin: 0.7 },
      { texto: 'cerrados', inicio: 0.75, fin: 1.2 }
    ],
    inicio: 0, fin: 1.8, final: false
  };
  const cajaAncha = { modo: 'lateral', cajas: [{ x0: 0.05, y0: 0.18, x1: 0.75, y1: 0.85, alinear: 'centro' }], silueta: null, estable: false, sujeto: null };
  const ass = subtitulosAssCine({ frases: [{ ...frase, plano: 0 }], composiciones: [cajaAncha], ancho: 1920, alto: 1080, config: conCine() });
  const filas = filasLegibles(ass.split('\n').filter(esEvento));
  assert.equal(filas.length, 2, 'white phrase row + yellow keyword row');
  const tamBlanco = Number(filas[0][0].match(/\\fs(\d+)/)[1]);
  const tamAcento = Number(filas[1][0].match(/\\fs(\d+)/)[1]);
  assert.ok(tamAcento > tamBlanco * 1.4, `accent keyword keeps its large tier (${tamAcento} vs ${tamBlanco})`);
  const r0 = await tintaDe(filas[0], { ancho: 1920, alto: 1080, en: 1.4 });
  const r1 = await tintaDe(filas[1], { ancho: 1920, alto: 1080, en: 1.4 });
  assert.ok(r0 && r1, 'both rows paint');
  const huecoReal = r1.y0 - r0.y1;
  assert.ok(huecoReal >= 4, `rows remain strictly separated (${huecoReal} px)`);
  assert.ok(huecoReal <= 28, `related block is compact without excessive air (${huecoReal} px)`);
});

test('S12: yellow ESTILO selection renders four corner squares, thin dashed frame and clear interior', async () => {
  const frase = { palabras: [{ texto: 'ESTILO', inicio: 0.1, fin: 0.8 }], inicio: 0, fin: 1.4, final: false };
  const doc = subtitulosAssCine({ frases: [{ ...frase, plano: 0 }], composiciones: [abiertoDe], ancho: 1280, alto: 720, config: conCine() });
  const eventos = doc.split('\n').filter(esEvento);
  const dibujos = eventos.filter(esDibujo);
  assert.ok(dibujos.length >= 1);
  const tinta = await tintaDe(filasLegibles(eventos)[0], { ancho: 1280, alto: 720, en: 1.0 });
  const solo = await render([cabecera(1280, 720), ...dibujos].join('\n'), { en: 1.0 });
  const marco = solo.cajaDe(solo.esAcento);
  assert.ok(tinta && marco);
  assert.ok(marco.x0 < tinta.x0 && marco.x1 > tinta.x1 && marco.y0 < tinta.y0 && marco.y1 > tinta.y1);
  assert.equal(invasion(solo, tinta, solo.esAcento), 0, 'interior over ESTILO stays clear');
  assert.equal(solo.cuenta(0, 0, 1280, 720, solo.esOscuro), 0, 'no opaque box or thick dark outline');
  const medioX = Math.round((marco.x0 + marco.x1) / 2);
  let cambios = 0, previo = false;
  for (let x = marco.x0 + 18; x <= marco.x1 - 18; x++) {
    const hay = solo.esAcento(x, marco.y0 + 5) || solo.esAcento(x, marco.y0 + 6);
    if (hay !== previo) { cambios++; previo = hay; }
  }
  assert.ok(cambios >= 6, `dashed rectangle edge present around ESTILO (transitions=${cambios})`);
  assert.ok(solo.cajaDe(solo.esAcento, { x0: medioX - 24, y0: marco.y1 - 10, x1: medioX + 24, y1: marco.y1 + 1 }), 'bottom dashed edge present');
});

test('S13: soft rise fades in from below on selected fitting compositions, aligns lectura/mask and leaves plain cases intact', async () => {
  const frase = { palabras: [{ texto: 'sube', inicio: 0, fin: 0.4 }, { texto: 'suave', inicio: 0.5, fin: 1.0 }], inicio: 0, fin: 1.6, final: false };
  const lateral = { modo: 'lateral', cajas: [{ x0: 0.08, y0: 0.2, x1: 0.58, y1: 0.8, alinear: 'centro' }], silueta: null, estable: false, sujeto: null };
  // Selected fitting composition (indice 2, lateral, estilo 07) animates with Cine-local \move as first tag.
  const animado = escenaDeFraseCine(frase, { indice: 2, composicion: lateral, ancho: 1280, alto: 720, config: conCine() });
  const fila0 = filasLegibles(animado.eventos)[0];
  assert.match(fila0[0], /\\move\(/, 'selected composition rises with ASS \\move');
  assert.ok(!/\\pos\([^)]*\).*\\move\(/.test(fila0[0]), 'ASS \\move is first (no preceding \\pos)');
  assert.equal(animado.lectura[0], fila0.at(-1), 'audit lectura matches the exact animated foreground event');
  const temprano = await render([cabecera(1280, 720), ...fila0].join('\n'), { en: 0.08 });
  const asentado = await render([cabecera(1280, 720), ...fila0].join('\n'), { en: 0.45 });
  const hayTinta = (f) => (x, y) => f.px(x, y)[0] > 42;
  const cTemprano = temprano.cajaDe(hayTinta(temprano));
  const cAsentado = asentado.cajaDe(hayTinta(asentado));
  assert.ok(cTemprano && cAsentado, 'row renders both early during rise and after settling');
  assert.ok(cTemprano.y0 > cAsentado.y0, `early position sits below settled position (${cTemprano.y0} vs ${cAsentado.y0})`);
  assert.equal(temprano.cuenta(0, 0, 1280, 720, temprano.esBlanco), 0, 'the early row is still fading in');
  // Multi-row stack: rising row never grazes the next row.
  const todasTemprano = await render([cabecera(1280, 720), ...animado.eventos].join('\n'), { en: 0.08 });
  const fila1Asentada = await tintaDe(filasLegibles(animado.eventos)[1], { ancho: 1280, alto: 720, en: 1.1 });
  assert.equal(invasion(todasTemprano, fila1Asentada, (x, y) => !todasTemprano.esFondo(x, y)), 0, 'rising first row never grazes adjacent row');

  // Knockout mask (01) receives the exact same \move as reading and principal.
  const knock = escenaRecorte();
  const moveFrente = knock.lectura[0].match(/\\move\([^)]+\)/)?.[0];
  assert.ok(moveFrente, 'knockout foreground row uses \\move');
  assert.equal(knock.mascara[0].match(/\\move\([^)]+\)/)?.[0], moveFrente, 'knockout mask shares exact \\move tag');

  // Plain cases remain static (\pos, no \move): franja, hard cuts (entrada: corte), and non-selected indices.
  const franja = subtitulosAssCine({ frases: [{ ...frase, plano: 0 }], composiciones: [lateral], ancho: 1280, alto: 720, config: conCine({ colocacion: 'franja' }) });
  assert.doesNotMatch(franja, /\\move\(/, 'franja keeps static placement');
  const corte = subtitulosAssCine({ frases: [{ ...frase, plano: 0 }], composiciones: [lateral], ancho: 1280, alto: 720, config: conCine({ entrada: 'corte' }) });
  assert.doesNotMatch(corte, /\\move\(/, 'hard-cut entrada keeps static placement');
  const llano = escenaDeFraseCine(frase, { indice: 0, composicion: { ...lateral, silueta: null }, ancho: 1280, alto: 720, config: conCine() });
  assert.doesNotMatch(llano.eventos.join('\n'), /\\move\(/, 'plain non-selected phrase keeps static \\pos');
});

test('S14: editorial compact stack behind narrow stable object clips only the narrow stencil while keeping words legible and falls back safely', async () => {
  const frase = {
    palabras: [
      { texto: 'Enciende', inicio: 0, fin: 0.3 },
      { texto: 'cualquier', inicio: 0.35, fin: 0.7 },
      { texto: 'lámpara', inicio: 0.75, fin: 1.2 }
    ],
    inicio: 0, fin: 1.6, final: false
  };
  // Narrow lamp-post stencil in center (6% wide) with rodaje-objeto metadata -> composicionDePlano sees 'lados'.
  const compLampara = {
    ...composicionDePlano({
      cobertura: 0.06,
      caja: [0.47, 0.05, 0.53, 0.95],
      cabeza: [0.47, 0.05, 0.53, 0.35],
      centro: [0.5, 0.5],
      silueta: [[0.47, 0.05, 0.53, 0.95]]
    }, 'horizontal', { estable: true }),
    cobertura: 0.06,
    fuente: 'rodaje-objeto'
  };
  const doc = subtitulosAssCine({ frases: [{ ...frase, plano: 0 }], composiciones: [compLampara], ancho: 1920, alto: 1080, config: conCine() });
  const eventos = doc.split('\n').filter(esEvento);
  const filas = filasLegibles(eventos);
  assert.equal(filas.length, 3, 'Enciende / cualquier / lámpara stacked in three editorial rows');
  assert.ok(filas.every((f) => /\\iclip\(m /.test(f[0])), 'narrow stable object applies \\iclip stencil');
  assert.ok(filas.every((f) => Number(f[0].match(/\\fs(\d+)/)[1]) >= 170), 'editorial stack uses huge frame-filling sizes');
  const p = await render(doc, { ancho: 1920, alto: 1080, en: 1.35 });
  // Inside the narrow central stencil (x = 918..1002): 0 ink pixels (occluded by lamp post).
  assert.equal(p.cuenta(918, 80, 1002, 1000), 0, 'narrow central foreground stencil occludes behind-object ink');
  // Both left and right sides of the text remain crisp and legible.
  assert.ok(p.cuenta(300, 100, 880, 980, p.esBlanco) > 500, 'white editorial text remains legible left of stencil');
  assert.ok(p.cuenta(1040, 100, 1620, 980, p.esAcento) > 200 || p.cuenta(300, 100, 880, 980, p.esAcento) > 200, 'yellow keyword remains legible across stencil');
  assert.ok(p.cuenta(1040, 100, 1620, 980) > 500, 'right side of editorial stack remains visible');

  // Fallbacks: motion (!estable), uncertain (!silueta), wide object, and franja/ninguno must NOT behind-object clip.
  const enMovimiento = subtitulosAssCine({ frases: [{ ...frase, plano: 0 }], composiciones: [{ ...compLampara, estable: false }], ancho: 1920, alto: 1080, config: conCine() });
  assert.doesNotMatch(enMovimiento, /\\iclip\(/, 'motion shot falls back to clear text without occlusion');

  const incierto = subtitulosAssCine({ frases: [{ ...frase, plano: 0 }], composiciones: [{ ...compLampara, silueta: null }], ancho: 1920, alto: 1080, config: conCine() });
  assert.doesNotMatch(incierto, /\\iclip\(/, 'uncertain shot without silhouette falls back to clear text');

  const compAncho = {
    ...composicionDePlano({
      cobertura: 0.48,
      caja: [0.25, 0.05, 0.75, 0.95],
      cabeza: [0.28, 0.05, 0.72, 0.35],
      centro: [0.5, 0.5],
      silueta: [[0.25, 0.05, 0.75, 0.95]]
    }, 'horizontal', { estable: true }),
    cobertura: 0.48,
    fuente: 'rodaje-objeto'
  };
  const anchoRes = subtitulosAssCine({ frases: [{ ...frase, plano: 0 }], composiciones: [compAncho], ancho: 1920, alto: 1080, config: conCine() });
  assert.doesNotMatch(anchoRes, /\\iclip\(/, 'wide object falls back to clear text without occlusion');

  const enFranja = subtitulosAssCine({ frases: [{ ...frase, plano: 0 }], composiciones: [compLampara], ancho: 1920, alto: 1080, config: conCine({ colocacion: 'franja' }) });
  assert.doesNotMatch(enFranja, /\\iclip\(/, 'franja disables behind-object editorial');
  const apagado = subtitulosAssCine({ frases: [{ ...frase, plano: 0 }], composiciones: [compLampara], ancho: 1920, alto: 1080, config: conCine({ colocacion: 'ninguno' }) });
  assert.equal(apagado.split('\n').filter(esEvento).length, 0, 'ninguno emits nothing');

  // Bold editorial variant remains occasional across multiple open/object shots (never forced on every shot).
  const compAbiertoObjeto = { ...compLampara, modo: 'abierto', cajas: [{ x0: 0.1, y0: 0.1, x1: 0.9, y1: 0.5, alinear: 'centro' }] };
  const estilos = Array.from({ length: 8 }, (_, indice) => elegirEstiloCine({ frase, indice, comp: compAbiertoObjeto }));
  assert.ok(estilos.some((e) => e !== '01') && estilos.some((e) => e === '01'), `editorial behind-object is occasional (${estilos.join(',')})`);
});

test('S14 end-to-end: montaje.mjs forwards rodaje-objeto metadata for narrow object occlusion and passes Cine visibility audit', async () => {
  const { crearMontajeMaterial } = await import('../resources/motor/montaje-material/montaje.mjs');
  const base = kitPorDefecto();
  const kit = {
    ...base,
    color: { ...base.color, activo: false },
    transiciones: { ...base.transiciones, activo: false, empuje: { narrado: 0, imagen: 0, largo: 0 } },
    subtitulos: { ...base.subtitulos, estiloCine: true }
  };
  const taller = await fs.mkdtemp(join(os.tmpdir(), 'cine-obj-'));
  const proyecto = join(taller, 'proyecto');
  const research = join(taller, 'research');
  try {
    await fs.mkdir(proyecto, { recursive: true });
    await fs.mkdir(join(research, 'material'), { recursive: true });
    const audioPath = join(taller, 'voz.wav');
    await exec(ffmpegBin(), ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=2.0', '-c:a', 'pcm_s16le', audioPath]);
    // Dark background with a narrow central red lamp post (x = 0.47..0.53 -> 301..339 at 640px).
    await exec(ffmpegBin(), [
      '-v', 'error', '-f', 'lavfi',
      '-i', 'color=c=0x141414:s=640x360:d=2.2:r=25,drawbox=x=301:y=18:w=38:h=324:color=0xB02020:t=fill',
      '-pix_fmt', 'yuv420p', join(research, 'material', 'L01.mp4')
    ]);
    await fs.writeFile(join(research, 'guion.md'), [
      '| # | escena | t (s) | dur | fuente | movimiento | narración |',
      '|---|---|---|---|---|---|---|',
      '| 1 | E1 | 0 | 2,00 | rodaje-objeto | plano fijo, trípode | «Enciende cualquier lámpara» |'
    ].join('\n'));
    await fs.writeFile(join(research, 'material', 'indice.md'), '| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| L01.mp4 | rodaje | L01 | 1 | lámpara |\n');
    const analisis = {
      cobertura: 0.06,
      caja: [0.47, 0.05, 0.53, 0.95],
      cabeza: [0.47, 0.05, 0.53, 0.35],
      centro: [0.5, 0.5],
      silueta: [[0.47, 0.05, 0.53, 0.95]],
      fondo: Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => [0.09, 0.14, 0.02]))
    };
    const motor = crearMontajeMaterial({
      dirFor: () => proyecto,
      transcribe: async () => [
        { text: 'Enciende', start: 0.1, end: 0.35 },
        { text: 'cualquier', start: 0.4, end: 0.7 },
        { text: 'lámpara', start: 0.75, end: 1.25 }
      ],
      espacio: async () => [analisis],
      kitDelEstilo: async () => kit
    });
    const { manifest } = await motor.prepare({ projectId: 'cine-objeto', title: 'Objeto', format: 'horizontal', estiloUsuarioId: 'cine-director', audioPath, researchPath: research }, { onEvent: () => {} });
    const res = respuestaFalsa();
    await motor.render({}, res, { manifest, dir: proyecto, onCancel: () => {} });
    const done = res.datos.find((d) => d.type === 'done' || d.type === 'error');
    assert.equal(done?.type, 'done', done?.message);
    const lectura = await fs.readFile(join(done.videoPath, '..', 'subtitulos-lectura.ass'), 'utf8');
    assert.match(lectura, /\\iclip\(m /, 'reading track carries narrow foreground stencil');
    // Verify the red post at center (x = 918..1002) stays red (no white/yellow text painted over the post).
    const { stdout } = await exec(ffmpegBin(), ['-v', 'error', '-ss', '1.4', '-i', done.videoPath, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
      { encoding: 'buffer', maxBuffer: 32 * 1024 * 1024 });
    let blancoEnPoste = 0;
    for (let y = 100; y < 980; y += 2) for (let x = 918; x <= 1002; x += 2) {
      const i = (y * 1920 + x) * 3;
      if (stdout[i] > 200 && stdout[i + 1] > 200 && stdout[i + 2] > 200) blancoEnPoste++;
    }
    assert.equal(blancoEnPoste, 0, 'narrow red lamp post occludes the text behind it');
    const { stdout: qaOut } = await exec('node', ['resources/skills/cine-director/scripts/comprobar-subtitulos.mjs', done.videoPath, '--muestras', '4']);
    const qa = JSON.parse(qaOut);
    assert.equal(qa.veredicto, 'ok', `QA visibility audit passes: ${qa.mensaje}`);
  } finally {
    await fs.rm(taller, { recursive: true, force: true });
  }
});


test('the selection around zigzag stays off adjacent rendered text', async () => {
  const frase = { ...fraseDe('ese zigzag'), fin: 1.9, plano: 0 };
  const comp = { modo: 'abierto', estable: false, cajas: [{ x0: 0.08, x1: 0.78, y0: 0.16, y1: 0.84, alinear: 'centro' }] };
  const docs = documentosCine({ frases: [frase], composiciones: [comp], ancho: 1280, alto: 720, config: conCine() });
  const dibujos = docs.principal.split('\n').filter(esDibujo);
  assert.ok(dibujos.some((d) => trazos(d) > 4), 'dashed frame remains present');
  const opts = { fondo: '0x007F00', en: 1.4 };
  const marco = await render([cabecera(1280, 720), ...dibujos].join('\n'), opts);
  const lectura = await render(docs.lectura, opts);
  const clara = (frame, x, y) => { const [r, g] = frame.px(x, y); return r > 170 && g > 170; };
  const contacto = marco.cajaDe((x, y) => clara(marco, x, y) && clara(lectura, x, y));
  assert.equal(contacto, null, 'the selection ornament must never paint over spoken glyphs');
});
