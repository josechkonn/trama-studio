import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  paletasDeColor, filtroColor, filtroTexturas, transicionesDe, filtroPlano, frasesDe, claseDePalabra, claveDeFrase,
  composicionDePlano, estiloDeFrase, tituloDeGuion, titulosEnSilencio, subtitulosAss, eventosSonido
} from '../resources/motor/montaje-material/acabado.mjs';
import { planosDeGuionTecnico, ritmoLegible } from '../resources/motor/montaje-material/plan.mjs';
import { validarInterfaz } from '../resources/motor/interfaz/capacidades.mjs';
import { ordenarCandidatos, elegirMusicaLibre } from '../resources/motor/montaje-material/musica-auto.mjs';
import { perfilDe } from '../resources/motor/sonido/perfiles.mjs';
import { colocar, validarPlan } from '../resources/motor/sonido/motor.mjs';
import { ffmpegBin } from '../resources/motor/medicion.mjs';

const exec = promisify(execFile);
const palabras = (texto, desde = 0, paso = 0.3) => texto.split(' ').map((t, i) => ({ text: t, start: desde + i * paso, end: desde + i * paso + 0.25 }));

test('color: each scene of color.md gives its K and contrast; the grade lifts blacks and moves to the scene K', () => {
  const md = '| escena | intención | paleta | colores | K | contraste | paso a la siguiente |\n|---|---|---|---|---|---|---|\n| E1 | tensión | fría | #0E1A24 #3A5568 #C9D6DF | 6500 | alto | corte |\n| E2 | revelación | cálida | #1A0F08 #B4682C #FFE1B0 | 3200 | medio | barrido |';
  const p = paletasDeColor(md);
  assert.deepEqual(p.get('E2'), { k: 3200, colores: ['#1A0F08', '#B4682C', '#FFE1B0'], contraste: 'medio' });
  const e1 = filtroColor(p.get('E1')).join(',');
  assert.match(e1, /curves=all='0\/0\.04/);
  assert.match(e1, /contrast=1\.08/);
  assert.doesNotMatch(e1, /colortemperature/);
  assert.match(filtroColor(p.get('E2')).join(','), /colortemperature=temperature=3200/);
});

test('textures: the halation screen blend runs in RGB so the grade keeps neutral blacks', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'texturas-'));
  try {
    const gris = join(dir, 'gris.png');
    await exec(ffmpegBin(), ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=0x202020:s=320x180', '-frames:v', '1', gris]);
    const { stdout } = await exec(ffmpegBin(), ['-v', 'error', '-i', gris, '-filter_complex', `[0:v]${filtroTexturas().replace(',noise=alls=6:allf=t', '')},signalstats,metadata=print:file=-`, '-f', 'null', '-']);
    const u = Number(stdout.match(/UAVG=([\d.]+)/)[1]), v = Number(stdout.match(/VAVG=([\d.]+)/)[1]);
    assert.ok(Math.abs(u - 128) < 3 && Math.abs(v - 128) < 3, `chroma stays neutral: U ${u} V ${v}`);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test('the technical script carries movement, on-screen text and transition of every shot', () => {
  const md = '| # | escena | t (s) | dur | fuente | movimiento | narración | texto · zona | transición |\n|---|---|---|---|---|---|---|---|---|\n| 1 | E1 | 0 | 1 | rodaje-persona | push-in | «Hola» | «UN SOLO VIDEO» · aire inferior | whip pan |';
  const [p] = planosDeGuionTecnico(md);
  assert.equal(p.movimiento, 'push-in');
  assert.equal(p.texto, '«UN SOLO VIDEO» · aire inferior');
  assert.equal(p.transicion, 'whip pan');
});

test('transitions: the script decides; plain cuts between held shots alternate with defocus and scene changes defocus', () => {
  const planos = [
    { escena: 'E1', duracion: 1, transicion: 'corte' },
    { escena: 'E1', duracion: 0.2, transicion: 'smash cut' },
    { escena: 'E1', duracion: 1, transicion: 'whip pan' },
    { escena: 'E1', duracion: 1, transicion: 'corte' },
    { escena: 'E2', duracion: 1, transicion: 'corte en beat' },
    { escena: 'E2', duracion: 1, transicion: '' }
  ];
  assert.deepEqual(transicionesDe(planos), [null, 'corte', 'flash', 'barrido', 'desenfoque', 'corte']);
});

test('a shot blurs its first and last frames around a defocus cut and pushes in when the script says so', () => {
  const f = filtroPlano({ duracion: 1, entrada: 'desenfoque', salida: 'flash', movimiento: 'push-in', ancho: 1920, alto: 1080 });
  assert.ok(f.includes("gblur=sigma=18:enable='eq(n,0)'"));
  assert.ok(f.includes("gblur=sigma=3:enable='eq(n,2)'"));
  assert.ok(f.some((x) => x.startsWith('eq=brightness=0.45') && x.includes('eq(n,24)')));
  assert.ok(f[0].startsWith("scale=w='trunc(iw*(1+0.06*t/1.000)"));
  assert.equal(f[1], 'crop=1920:1080');
  // a 0.2 s shot (5 frames) gets one frame of transition and no push-in
  const corto = filtroPlano({ duracion: 0.2, entrada: 'desenfoque', ancho: 1920, alto: 1080 });
  assert.deepEqual(corto, ["gblur=sigma=18:enable='eq(n,0)'"]);
});

test('phrases follow the sentence: even chunks of up to 4 words, never ending on a connector, never split by a cut', () => {
  const dichas = (texto, desde = 0) => texto.split(' ').map((t, i) => ({ text: t, start: desde + i * 0.3, end: desde + i * 0.3 + 0.25 }));
  const words = [...dichas('Horas de instrucciones para sacar un solo video.'), ...dichas('Y sí, el video, pues, salía.', 3), ...dichas('Junté varias herramientas en un solo chat.', 6)];
  // a hook burst: one 0.44 s shot after another must not split the words
  const planos = [0, 0.9, 1.34, 1.78, 2.22].map((inicio) => ({ inicio, duracion: 0.44 }));
  const f = frasesDe(words, planos);
  assert.deepEqual(f.map((x) => x.palabras.map((w) => w.texto).join(' ')), [
    'Horas de instrucciones', 'para sacar', 'un solo video',
    'Y sí', 'el video', 'pues salía',
    'Junté varias herramientas', 'en un solo chat'
  ]);
  assert.ok(f.every((x, i) => x.fin - x.inicio >= 0.8 - 1e-9 || x.fin === f[i + 1]?.inicio), 'each phrase holds 0.8 s or until the next one');
});

test('the opening burst keeps every take, each held long enough to see, taking time from the long first shot', () => {
  const planos = [[1, 0, 1.48, 'Horas de instrucciones'], [2, 1.48, 0.36], [3, 1.84, 0.36], [4, 2.2, 0.36], [5, 2.56, 0.36], [6, 2.92, 0.36], [7, 3.28, 0.36], [8, 3.64, 1.68, 'Quería crear']]
    .map(([numero, inicio, duracion, locucion = '']) => ({ numero, inicio, duracion, locucion, texto: '' }));
  const { planos: r, avisos } = ritmoLegible(planos);
  assert.deepEqual(avisos, []);
  assert.deepEqual(r.map((p) => p.numero), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.ok(r.slice(1, 7).every((p) => p.duracion >= 0.44 - 1e-9), r.map((p) => p.duracion).join(' '));
  assert.ok(r[0].duracion >= 0.8 && r[0].duracion < 1.48);
  assert.equal(r[7].inicio, 3.64, 'the next narrated shot still lands on its words');
  // too many silent takes for the stretch: the last silent ones without a title are left out, and said so
  const apretado = [{ numero: 1, inicio: 0, duracion: 0.8, locucion: 'a', texto: '' }, ...[2, 3, 4].map((numero, i) => ({ numero, inicio: 0.8 + i * 0.2, duracion: 0.2, locucion: '', texto: numero === 2 ? '«TÍTULO»' : '' }))];
  const fuera = ritmoLegible(apretado);
  assert.deepEqual(fuera.planos.map((p) => p.numero), [1, 2]);
  assert.match(fuera.avisos[0], /plano 4 fuera del montaje/);
});

test('the text goes where the shot leaves room: beside a centred head, in the empty side, or big over a small subject', () => {
  // centred talking head: words split left and right of the head
  const centrada = composicionDePlano({ cobertura: 0.3, caja: [0.3, 0.15, 0.7, 1], centro: [0.5, 0.6], cabeza: [0.4, 0.15, 0.6, 0.45] });
  assert.equal(centrada.modo, 'lados');
  assert.ok(centrada.cajas[0].x1 < 0.4 && centrada.cajas[1].x0 > 0.6, 'the two boxes leave the head free');
  // subject on the right: the words stack on the empty left
  const derecha = composicionDePlano({ cobertura: 0.4, caja: [0.5, 0, 1, 1], centro: [0.75, 0.5], cabeza: [0.55, 0, 0.95, 0.33] });
  assert.equal(derecha.modo, 'lateral');
  assert.ok(derecha.cajas[0].x1 <= 0.5);
  // small subject low in a wide shot: big words over the empty top
  const abierto = composicionDePlano({ cobertura: 0.04, caja: [0.4, 0.55, 0.58, 0.95], centro: [0.5, 0.75], cabeza: [0.42, 0.55, 0.56, 0.69] });
  assert.equal(abierto.modo, 'abierto');
  assert.ok(abierto.cajas[0].y1 <= 0.55);
  // no subject (a screen) → centre; no analysis at all → the lower band, which never covers a face
  assert.equal(composicionDePlano({ cobertura: 0, caja: null }).modo, 'libre');
  assert.equal(composicionDePlano(null).modo, 'abajo');
});

test('colours and sizes follow the words: accent keyword, giant numbers, red negations, labels that close a sentence', () => {
  const frase = (t, final = false) => ({ palabras: t.split(' ').map((texto, i) => ({ texto, inicio: i * 0.3 })), inicio: 0, fin: 2, final });
  const apilada = estiloDeFrase(frase('te voy a enseñar'), 0, 'lados');
  assert.deepEqual(apilada.map((l) => [l.palabras.map((w) => w.texto).join(' '), l.tier, l.color]), [['te voy a', 'medio', '&HFFFFFF&'], ['enseñar', 'grande', '&H3CF0E6&']]);
  assert.equal(estiloDeFrase(frase('de la'), 0, 'lados')[0].tier, 'pequeno', 'connectors alone are small');
  assert.equal(estiloDeFrase(frase('a 45 grados'), 0, 'abierto')[1].tier, 'gigante');
  const contraste = estiloDeFrase(frase('sin foco'), 0, 'lados');
  assert.equal(contraste.length, 1);
  assert.deepEqual(contraste[0].colores, ['&H2D32E5&', '&HFFFFFF&']);
  assert.equal(contraste[0].mayus, true);
  assert.deepEqual(estiloDeFrase(frase('cerca de una ventana', true), 1, 'lateral').map((l) => l.caja || null), [null, 'acento']);
  assert.deepEqual(estiloDeFrase(frase('cerca de una ventana', true), 0, 'lateral').map((l) => l.caja || null), [null, 'oscura']);
});

test('the .ass places each phrase in its shot and reveals each word on its spoken time', () => {
  const lados = { modo: 'lados', cajas: [{ x0: 0.04, y0: 0.2, x1: 0.37, y1: 0.56, alinear: 'derecha' }, { x0: 0.63, y0: 0.2, x1: 0.96, y1: 0.56, alinear: 'izquierda' }] };
  const abajo = composicionDePlano(null);
  const frases = [
    { plano: 0, palabras: [{ texto: 'cómo', inicio: 0 }, { texto: 'puedes', inicio: 0.3 }, { texto: 'pasar', inicio: 0.6 }], inicio: 0, fin: 1.2 },
    { plano: 1, palabras: [{ texto: 'te', inicio: 2 }, { texto: 'voy', inicio: 2.3 }], inicio: 2, fin: 3 }
  ];
  const ass = subtitulosAss({ frases, composiciones: [lados, abajo], ancho: 1920, alto: 1080 });
  const texto = ass.split('\n').filter((l) => /^Dialogue: [13579],/.test(l));
  // shot 0: «cómo» · PUEDES · «pasar» alternate sides of the head: right-aligned on the left, left-aligned on the right
  assert.match(texto[0], /\\an6.*\\pos\(710,.*cómo/);
  assert.match(texto[1], /\\an4.*\\pos\(1210,.*puedes/);
  assert.match(texto[2], /\\an6.*\\pos\(710,.*pasar/);
  // shot 1: centred in the lower band
  assert.match(texto[3], /\\an5.*\\pos\(960,/);
  assert.match(ass, /\{\\alpha&HFF&\\blur14\\t\(300,440,\\alpha&H00&\\blur0\)\}puedes/);
});

test('script titles never cover the voice: they appear only in silences, held long enough to read', () => {
  assert.deepEqual(tituloDeGuion('«HORAS DE PRUEBAS / UN SOLO VIDEO» · aire superior'), { lineas: ['HORAS DE PRUEBAS', 'UN SOLO VIDEO'] });
  assert.equal(tituloDeGuion('—'), null);
  const frases = [{ inicio: 0, fin: 3 }, { inicio: 6, fin: 8 }];
  const titulos = [{ lineas: ['A'], inicio: 1, fin: 1.36 }, { lineas: ['B'], inicio: 3.2, fin: 3.5 }, { lineas: ['C'], inicio: 5.2, fin: 5.5 }];
  assert.deepEqual(titulosEnSilencio(titulos, frases).map((t) => [t.lineas[0], t.fin]), [['B', 4.4]]);
});

test('a style can ask for Whisper in voz.transcripcion; anything else is refused', () => {
  assert.equal(validarInterfaz({ voz: { transcripcion: 'whisper' } }, { motorBase: 'compositor' }).valido, true);
  assert.deepEqual(validarInterfaz({ voz: { transcripcion: 'otra' } }, { motorBase: 'compositor' }).problemas, ['"voz.transcripcion" debe ser uno de: automatica, whisper.']);
});

test('sound: only deliberate visual changes get an accent and words never ding, on the cine-director profile', () => {
  const planos = [{ inicio: 0, escena: 'escritorio' }, { inicio: 2, escena: 'calle' }, { inicio: 4, escena: 'calle' }];
  const frases = [{ palabras: [{ texto: 'minutos', inicio: 2.2 }], inicio: 2.2, fin: 2.8 }, { palabras: [{ texto: 'escritorio', inicio: 4 }], inicio: 4, fin: 5 }];
  const eventos = eventosSonido({ planos, transiciones: [null, 'desenfoque', 'flash'], frases });
  // Aire en el cambio de escena, golpe en el flash y ningún ding porque una palabra no suena sola.
  assert.deepEqual(eventos, [{ ancla: 2, tipo: 'transicion' }, { ancla: 4, tipo: 'golpe' }]);
  const perfil = perfilDe('cine-director');
  assert.equal(perfil.musica.politica, 'recomendada');
  const sonidos = Object.fromEntries(Object.keys(perfil.efectos).map((c) => [c, { archivo: `${c}.wav`, offset: 0, vol: perfil.efectos[c].vol }]));
  assert.deepEqual(colocar(eventos, sonidos, 'cine-director').map((e) => e.categoria), ['whoosh', 'golpe']);
  // El whip pan sigue pidiendo su latigazo.
  const whip = eventosSonido({ planos: [{ inicio: 0 }, { inicio: 1 }], transiciones: [null, 'barrido'] });
  assert.deepEqual(colocar(whip, sonidos, 'cine-director').map((e) => e.categoria), ['swish']);
});

test('automatic music: prefers a track that covers the video, downloads it and writes a valid sound plan', async () => {
  assert.deepEqual(ordenarCandidatos([{ url: 'a', duracionSeg: 20 }, { url: 'b', duracionSeg: 90 }, { url: 'c', duracionSeg: 40 }], 30).map((r) => r.url), ['b', 'c', 'a']);
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'musica-auto-'));
  try {
    const wav = join(dir, 'tono.wav');
    await exec(ffmpegBin(), ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=3', wav]);
    const bytes = await fs.readFile(wav);
    const pedidas = [];
    const plan = await elegirMusicaLibre({
      researchPath: dir, modo: 'tension', duracion: 30,
      buscarMusica: async (q) => { pedidas.push(q); return { resultados: [{ titulo: 'Dark Bed', autor: 'A', licencia: 'cc0', url: 'https://x.test/dark.wav', duracionSeg: 60 }] }; },
      fetchImpl: async () => new Response(bytes, { headers: { 'content-type': 'audio/wav' } })
    });
    assert.deepEqual(pedidas, ['dark cinematic tension']);
    assert.equal(plan.musica.archivo, join('sonido', 'musica', 'Dark-Bed.wav'));
    const guardado = JSON.parse(await fs.readFile(join(dir, 'sonido', 'plan.json'), 'utf8'));
    const { errores } = validarPlan(guardado, 'cine-director', dir);
    assert.deepEqual(errores, []);
    await assert.rejects(elegirMusicaLibre({ researchPath: dir, modo: 'pulso', duracion: 30, buscarMusica: async () => ({ resultados: [] }) }), /No encontré música/);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test('words are never drawn tiny: too little room beside the head moves them to a wider place', () => {
  // a close-up: only 12 % of the width free on each side of the head
  const estrecha = composicionDePlano({ cobertura: 0.6, caja: [0.2, 0, 0.8, 1], centro: [0.5, 0.5], cabeza: [0.17, 0, 0.83, 0.33] });
  const frase = { palabras: [{ texto: 'Horas', inicio: 0 }, { texto: 'de', inicio: 0.2 }, { texto: 'instrucciones', inicio: 0.3 }], inicio: 0, fin: 1, final: false };
  const ass = subtitulosAss({ frases: [{ ...frase, plano: 0 }], composiciones: [estrecha], ancho: 1920, alto: 1080 });
  const tamanos = ass.split('\n').filter((l) => l.startsWith('Dialogue: 1')).map((l) => Number(l.match(/\\fs(\d+)/)[1]));
  // tiers at 1080: medio 92, grande 140 → never below 85 % of the line tier
  assert.ok(tamanos.length && tamanos.every((t) => t >= Math.round(92 * 0.85)), `sizes ${tamanos}`);
});
