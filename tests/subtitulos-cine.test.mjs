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
  ESTILOS_CINE, elegirEstiloCine, eventosDeFraseCine, subtitulosAssCine, iclipSilueta, scrim, usaCineAdaptativo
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
async function render(ass, { ancho = 1280, alto = 720, fondo = '0x00FF00', en = 0 } = {}) {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'cine-px-'));
  const assPath = join(dir, 'subtitulos.ass');
  await fs.writeFile(assPath, ass);
  try {
    const { stdout } = await exec(ffmpegBin(), [
      '-v', 'error', '-f', 'lavfi', '-i', `color=c=${fondo}:s=${ancho}x${alto}:d=2`,
      '-ss', String(en), '-vf', `ass=${assPath}:fontsdir=${FUENTES}`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'
    ], { encoding: 'buffer', maxBuffer: 32 * 1024 * 1024 });
    const px = (x, y) => [...stdout.subarray((y * ancho + x) * 3, (y * ancho + x) * 3 + 3)];
    const esFondo = (x, y) => { const [r, g, b] = px(x, y); return g > 150 && r < 100 && b < 100; };
    const cuenta = (x0, y0, x1, y1) => {
      let n = 0;
      for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) if (!esFondo(x, y)) n++;
      return n;
    };
    return { px, esFondo, cuenta };
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
}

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

test('the negative style carves a real window: the frame shows through, the scrim stays around it', async () => {
  const linea0 = scrim({ x: 640, y: 360, w: 600, h: 200, color: '&H0000FF&', desde: 0, hasta: 1, capa: 0, nombre: 'cine-08', ventana: 0.18 });
  const ass = [cabecera(1280, 720), linea0].join('\n');
  const { esFondo } = await render(ass);
  assert.ok(esFondo(640, 360), 'the window is a real hole: the video shows through');
  assert.equal(esFondo(640, 360 - 90), false, 'the scrim frame is painted above the window');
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

test('a real libass render accepts the Cine document (vector clip and scrim drawings) without errors', async () => {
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

test('an accent label keeps its fill: the common stack outline never overrides a boxed read', async () => {
  const frase = { palabras: [{ texto: 'cerca', inicio: 0, fin: 0.2 }, { texto: 'de', inicio: 0.2, fin: 0.3 }, { texto: 'ventana', inicio: 0.3, fin: 0.6 }], inicio: 0, fin: 1.2, final: true };
  const eventos = eventosDeFraseCine(frase, { indice: 1, composicion: composicionDePlano(null), ancho: 1280, alto: 720, config: conCine() });
  const etiqueta = eventos.filter((l) => /,Caja,cine-03,/.test(l));
  assert.equal(etiqueta.length, 1, 'the closing keyword is painted as a label');
  assert.match(etiqueta[0], /\\3c&H3CF0E6&/, 'the accent box keeps its accent fill');
  assert.doesNotMatch(etiqueta[0], /\\3c&H141414&/, 'the dark text outline does not repaint the box');
  const { px } = await render([cabecera(1280, 720), ...eventos].join('\n'), { en: 1 });
  let acento = 0;
  for (let y = 440; y < 720; y += 2) for (let x = 0; x < 1280; x += 2) { const [r, g, b] = px(x, y); if (r > 200 && g > 200 && b < 120) acento++; }
  assert.ok(acento > 50, `the accent label is visibly filled (${acento} accent pixels)`);
});
