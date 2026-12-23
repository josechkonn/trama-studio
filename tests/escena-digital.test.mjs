import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import fs from 'node:fs/promises';
import {existsSync, readFileSync} from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {BANDA_SUBTITULOS, coloresDe, contraste, cuandoSeDice, LIENZOS, MARGEN_FINAL, sobreFondo, TIPOS, validarEscena} from '../resources/motor/escena-digital/esquema.mjs';
import {componer, repartirComparacion, temporizar, zonaUtil} from '../resources/motor/escena-digital/composicion.mjs';
import {paginaEscena} from '../resources/motor/escena-digital/pagina.mjs';
import {crearEscenaDigital, reajustarEscena, registrarEnIndice} from '../resources/motor/escena-digital/render.mjs';
import {ajustarDigitales, describirDigital} from '../resources/motor/escena-digital/montaje.mjs';
import {crearManejadorEscenaDigital, mcpEscenaDigital} from '../resources/motor/escena-digital/mcp.mjs';
import {contenidoMcp} from '../resources/motor/mcp-stdio.mjs';
import {planosDeGuionTecnico, materialDeIndice, asignarMaterial, aplicarTramos, esDigital} from '../resources/motor/montaje-material/plan.mjs';
import {candidatosNavegador} from '../resources/motor/plataforma.mjs';

const exec = promisify(execFile);
const ffmpeg = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
const hayChrome = candidatosNavegador().some((p) => existsSync(p));
const dentro = (c, z) => c.x >= z.x - 1 && c.y >= z.y - 1 && c.x + c.w <= z.x + z.w + 1 && c.y + c.h <= z.y + z.h + 1;
const fuentes = [{archivo: 'a.mp4', etiqueta: 'Antes'}, {archivo: 'b.mp4', etiqueta: 'Hoy'}];
const comparacion = {numero: 2, dur: 1, fuentes, momentos: [{tipo: 'comparar', clips: [1, 2]}]};
const medios = (n, aspecto = 9 / 16) => Array(n).fill({aspecto});

let proyecto;
before(async () => {
  proyecto = await fs.mkdtemp(join(os.tmpdir(), 'escena-digital-test-'));
  await exec(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=180x320:d=0.8:r=25', '-pix_fmt', 'yuv420p', join(proyecto, 'a.mp4')]);
  await exec(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=180x320:d=4:r=25', '-pix_fmt', 'yuv420p', join(proyecto, 'b.mp4')]);
  await fs.writeFile(join(proyecto, 'guion.md'), '| # | escena | t (s) | dur | fuente | narración |\n|---|---|---|---|---|---|\n| 1 | E1 | 0 | 1,00 | rodaje-persona | — |\n| 2 | E1 | 1,00 | 1,20 | digital | «Un mes entre esto y esto.» |\n');
});
after(async () => { if (proyecto) await fs.rm(proyecto, {recursive: true, force: true}); });

test('a scene is told in moments: the comparison needs labelled files and the length comes from the script', () => {
  assert.equal(validarEscena(comparacion).valido, true);
  assert.equal(validarEscena({...comparacion, dur: undefined}, {dur: 2.4}).escena.dur, 2.4);
  assert.match(validarEscena({...comparacion, momentos: [{tipo: 'comparar', clips: [1]}]}).problemas.join(' '), /de 2 a 3 clips/);
  assert.match(validarEscena({...comparacion, fuentes: ['a.mp4', 'b.mp4']}).problemas.join(' '), /etiqueta/);
  assert.match(validarEscena({...comparacion, momentos: [{tipo: 'pantalla'}]}).problemas.join(' '), /tipo/);
  assert.match(validarEscena({...comparacion, momentos: [{tipo: 'frase', texto: 'Mira [3]'}]}).problemas.join(' '), /no existe/);
});

test('a moment starts when its words are said and says so when nobody says them', () => {
  const spec = {...comparacion, dur: 4, voz: 'Un mes entre esto y esto. Hoy se revisa solo.', momentos: [{tipo: 'frase', texto: 'Un mes entre [1] y [2]'}, {tipo: 'comparar', clips: [1, 2], al_decir: 'hoy se'}]};
  const {escena} = validarEscena(spec);
  assert.equal(escena.momentos[1].t, 4 * 6 / 10);
  const real = validarEscena({...spec, palabras: [{texto: 'Un', t: 0}, {texto: 'Hoy', t: 2.9}, {texto: 'se', t: 3.1}]});
  assert.equal(real.escena.momentos[1].t, 2.9);
  assert.match(validarEscena({...spec, momentos: [spec.momentos[0], {...spec.momentos[1], al_decir: 'mañana'}]}).problemas.join(' '), /mañana/);
  assert.equal(cuandoSeDice('ESTÓ, y', [{texto: 'esto', t: 1}, {texto: 'y', t: 1.2}]), 1);
});

test('every kind of moment is composed inside the frame in 9:16 and in 16:9, and each format has its own composition', () => {
  const f = Array.from({length: 6}, (_, i) => ({archivo: `${i}.mp4`, etiqueta: `V${i}`}));
  const casos = [
    {tipo: 'frase', texto: 'Un mes entre [1] y [2]'}, {tipo: 'frase', texto: 'Mira [1] otra vez'}, {tipo: 'pleno', fuente: 1, texto: 'Así salía', golpe: 'mal'},
    {tipo: 'golpe', golpe: 'a ciegas', antes: 'creaba', despues: 'siempre', recorte: 2}, {tipo: 'comparar', clips: [1, 2, 3], gana: 2, texto: 'Tres intentos'},
    {tipo: 'cifra', fuente: 1, datos: [{valor: 9, etiqueta: 'errores'}, {valor: 0, etiqueta: 'errores hoy'}]}, {tipo: 'lista', puntos: [{titulo: 'Uno', fuente: 1}, {titulo: 'Dos', fuente: 2}]}
  ];
  assert.deepEqual([...new Set(casos.map((c) => c.tipo))].sort(), Object.keys(TIPOS).filter((t) => !['mosaico', 'libre'].includes(t)).sort());
  for (const aspecto of [9 / 16, 16 / 9]) for (const caso of casos) {
    const {escena, problemas} = validarEscena({numero: 1, dur: 3, fuentes: f, momentos: [caso]});
    assert.deepEqual(problemas, []);
    const [v, h] = ['vertical', 'horizontal'].map((formato) => {
      const L = LIENZOS[formato], [m] = componer(escena, medios(6, aspecto), L), marco = {x: 0, y: 0, w: L.ancho, h: L.alto};
      for (const c of [...Object.values(m.piezas), ...m.textos, ...m.bloques, ...(m.lista ? [m.lista] : [])]) {
        assert.ok(c.w > 40 && c.h > 40 && dentro(c, marco), `${formato} ${caso.tipo} ${aspecto.toFixed(2)}: ${JSON.stringify({x: c.x, y: c.y, w: c.w, h: c.h, texto: c.texto})}`);
      }
      const textos = m.textos.filter((t) => !t.golpe && !t.sobre), piezas = Object.values(m.piezas).filter((p) => !p.pleno && !p.delante);
      for (const t of textos) for (const p of piezas) assert.ok(t.x + t.w <= p.x + 1 || p.x + p.w <= t.x + 1 || t.y + t.h <= p.y + 1 || p.y + p.h <= t.y + 1, `${formato} ${caso.tipo}: «${t.texto}» over a clip`);
      return m;
    });
    assert.notDeepEqual(v.piezas, h.piezas);
  }
});

test('two vertical videos go side by side and two horizontal ones go one over the other', () => {
  const zona = zonaUtil(LIENZOS.vertical);
  const verticales = repartirComparacion([9 / 16, 9 / 16], zona), apaisados = repartirComparacion([16 / 9, 16 / 9], zona);
  assert.equal(verticales.eje, 'lado-a-lado');
  assert.equal(apaisados.eje, 'arriba-abajo');
  for (const caja of [...verticales.cajas, ...apaisados.cajas]) assert.ok(dentro(caja, zona), JSON.stringify(caja));
  assert.ok(Math.abs(verticales.cajas[0].w / verticales.cajas[0].h - 9 / 16) < 0.01, 'keeps the shape of the file');
});

test('a scene with subtitles leaves their band free', () => {
  for (const formato of ['vertical', 'horizontal']) {
    const zona = zonaUtil(LIENZOS[formato], {subtitulos: true});
    assert.ok(zona.y + zona.h <= BANDA_SUBTITULOS[formato].y0 * LIENZOS[formato].alto, formato);
  }
});

test('words that the voice says appear with it and the others are spread between them', () => {
  const t = temporizar(['Hoy', 'por', 'fin', 'revisa'].map((p) => ({p})), {desde: 2, hasta: 5, voz: [{texto: 'Hoy', t: 2.2}, {texto: 'se', t: 2.5}, {texto: 'revisa', t: 2.9}]});
  assert.ok(Math.abs(t[0] - 2.16) < 1e-6 && Math.abs(t[3] - 2.86) < 1e-6, String(t));
  assert.ok(t[0] < t[1] && t[1] < t[2] && t[2] < t[3], String(t));
});

test('text always contrasts with its background, whatever the palette', () => {
  for (const colores of [{}, {papel: '#777777', tinta: '#808080', acento: '#8a8a8a', golpe: '#767676'}, {papel: '#101010', tinta: '#F0F0F0', acento: '#0B2FA8'}]) {
    const c = coloresDe(colores);
    for (const fondo of ['papel', 'tinta', 'acento', 'golpe']) {
      const s = sobreFondo(fondo, c);
      assert.ok(contraste(s.base, s.tinta) >= 3, `${JSON.stringify(colores)} ${fondo} ${JSON.stringify(s)}`);
    }
  }
});

test('texts of a scene are data, never HTML', () => {
  const {escena} = validarEscena({...comparacion, fuentes: [{archivo: 'a.mp4', etiqueta: '</script><b>x'}, fuentes[1]]});
  const html = paginaEscena(escena, medios(2).map((m) => ({...m, imagen: 'a.png'})), {lienzo: LIENZOS.vertical, fps: 25});
  assert.ok(!html.includes('</script><b>x'));
});

test('the index keeps its rows and the row of a rebuilt scene is replaced, not repeated', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'indice-digital-'));
  await fs.mkdir(join(dir, 'material'));
  await fs.writeFile(join(dir, 'material', 'indice.md'), '# Índice\n\n| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| T01_a.mov | rodaje | T01 | 1 | buena |\n\nNotas del director.\n');
  registrarEnIndice(dir, {archivo: 'GR02.mp4', tipo: 'escena digital', id: 'GR02', planos: 2, nota: 'uno'});
  registrarEnIndice(dir, {archivo: 'GR02.mp4', tipo: 'escena digital', id: 'GR02', planos: 2, nota: 'dos | tres'});
  const md = readFileSync(join(dir, 'material', 'indice.md'), 'utf8');
  assert.equal(materialDeIndice(md).length, 2);
  assert.equal(md.match(/GR02\.mp4/g).length, 1);
  assert.match(md, /Notas del director\./);
  await fs.rm(dir, {recursive: true, force: true});
});

test('a scene refitted to the real voice keeps its moments in proportion and moves them to the words it hears', () => {
  const spec = {numero: 2, fuentes, momentos: [{tipo: 'pleno', fuente: 1, marcas: [{tipo: 'circulo', zona: [0, 0, 1, 1], t: 1}]}, {tipo: 'comparar', clips: [1, 2], al_decir: 'hoy'}]};
  const base = {dur: 6, planeada: 4, voz: 'antes así hoy no'};
  const plano = reajustarEscena(spec, base);
  assert.equal(plano.momentos[0].marcas[0].t, 1.5);
  assert.equal(plano.momentos[1].t, 3);
  const conVoz = reajustarEscena(spec, {...base, palabras: [{texto: 'Hoy', t: 4.4}]});
  assert.equal(validarEscena(conVoz).escena.momentos[1].t, 4.4);
  const oidoMal = reajustarEscena(spec, {...base, palabras: [{texto: 'Voy', t: 4.4}]});
  assert.equal(validarEscena(oidoMal).escena.momentos[1].t, 3);
});

test('montage: every digital scene is fitted to its shot, and one that cannot be fitted keeps the video it had', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'ajuste-digital-'));
  await fs.mkdir(join(dir, 'material', 'digital'), {recursive: true});
  await fs.copyFile(join(proyecto, 'guion.md'), join(dir, 'guion.md'));
  await fs.writeFile(join(dir, 'material', 'digital', 'P02.json'), JSON.stringify({...comparacion, dur: undefined, subtitulos: true}));
  const pedidos = [];
  const crear = async (o) => { pedidos.push(o); return {reutilizada: false, avisos: []}; };
  const r = await ajustarDigitales({proyecto: dir, planos: [{numero: 2, archivo: 'GR02.mp4', inicio: 10, duracion: 1.6}, {numero: 7, archivo: 'GR07.mp4', inicio: 12, duracion: 1}], palabras: [{texto: 'fuera', t: 9}, {texto: 'Un', t: 10.1}], formato: 'horizontal', crear});
  assert.equal(pedidos.length, 1);
  assert.equal(pedidos[0].formato, 'horizontal');
  assert.equal(pedidos[0].spec.dur, 1.6);
  assert.deepEqual(pedidos[0].spec.palabras, [{texto: 'Un', t: 0.1}]);
  assert.equal(r.subtitulos.get(2), true);
  assert.match(r.avisos.join(' '), /plano 7/);
  await fs.rm(dir, {recursive: true, force: true});
});

test('the editor is told when each moment shows in the delivered shot, not when it was planned', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'tiempos-digital-'));
  try {
    await fs.mkdir(join(dir, 'material', 'digital'), {recursive: true});
    await fs.writeFile(join(dir, 'guion.md'), '| # | escena | t (s) | dur | fuente | narración |\n|---|---|---|---|---|---|\n| 2 | E1 | 0 | 6,00 | digital | «antes todo era así y hoy no» |\n');
    const plano = {numero: 2, archivo: 'GR02.mp4', inicio: 10, duracion: 3};
    const entregados = async (momentos, palabras) => {
      await fs.writeFile(join(dir, 'material', 'digital', 'P02.json'), JSON.stringify({numero: 2, momentos}));
      let entregado;
      const crear = async ({spec}) => { const {valido, escena} = validarEscena(spec); if (!valido) throw new Error('sin sitio'); entregado = escena.momentos.map((m) => m.t); return {reutilizada: false, avisos: []}; };
      await ajustarDigitales({proyecto: dir, planos: [plano], palabras, formato: 'vertical', crear});
      const dicho = describirDigital(dir, plano, undefined, palabras);
      assert.deepEqual(dicho.momentos.map((m) => m.t), entregado);
      return dicho.momentos;
    };
    const dos = [{tipo: 'golpe', golpe: 'ANTES', marcas: [{tipo: 'circulo', palabra: 'ANTES', t: 1}]}, {tipo: 'golpe', golpe: 'HOY', al_decir: 'hoy', t: 4}];
    const conVoz = await entregados(dos, [{texto: 'antes', t: 10.1}, {texto: 'hoy', t: 11.2}]);
    assert.equal(conVoz[1].t, 1.2);
    assert.equal(conVoz[0].marcas[0].t, 0.5);
    assert.equal(conVoz[1].golpe, 'HOY');
    const planeado = [{tipo: 'golpe', golpe: 'UNO'}, {tipo: 'golpe', golpe: 'DOS', t: 4}];
    assert.equal((await entregados(planeado, []))[1].t, 2);
    // Said too soon to leave room for the first one: the scene goes back to its planned rhythm, and so does what is told.
    assert.ok((await entregados(dos, [{texto: 'hoy', t: 10.05}]))[1].t > 1);
  } finally { await fs.rm(dir, {recursive: true, force: true}); }
});

test('montage: a shot whose source is digital takes its scene, starts it at 0 and ignores the filmed screen', () => {
  const planos = planosDeGuionTecnico(readFileSync(join(proyecto, 'guion.md'), 'utf8'));
  const material = materialDeIndice('| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| T01_a.mov | rodaje | T01 | 1, 2 | mesa |\n| GR02.mp4 | escena digital | GR02 | 2 | comparación |\n| GR01.mp4 | escena digital | GR01 | 1 | vieja |\n');
  const {asignados} = asignarMaterial(planos, material, () => true);
  assert.deepEqual(asignados.map((p) => p.archivo), ['T01_a.mov', 'GR02.mp4']);
  assert.deepEqual(asignados.map(esDigital), [false, true]);
  const {planos: conTramo, avisos} = aplicarTramos(asignados.map((p) => ({...p, duracion: 1})), {planos: [{numero: 2, desde: 0.8}]}, {'T01_a.mov': 5, 'GR02.mp4': 2.7});
  assert.equal(conTramo[1].desde, 0);
  assert.equal(conTramo[0].desde, 0.12);
  assert.deepEqual(avisos, []);
});

test('a tool may answer with pictures, and a plain text answer stays as it was', () => {
  assert.deepEqual(contenidoMcp('hola'), [{type: 'text', text: 'hola'}]);
  const partes = [{type: 'text', text: 'x'}, {type: 'image', data: 'AA', mimeType: 'image/jpeg'}];
  assert.deepEqual(contenidoMcp(partes), partes);
});

test('the tool refuses files outside the project and its own example is valid', async () => {
  const m = crearManejadorEscenaDigital({proyectoDir: proyecto, formato: 'vertical'});
  const guia = await m.call('formato_escena_digital', {});
  const ejemplo = JSON.parse(guia.match(/^\{"numero".*$/m)[0]);
  assert.deepEqual(validarEscena(ejemplo, {dur: 6, voz: guia.match(/narración «(.+?)»\)/)[1]}).problemas, []);
  await assert.rejects(m.call('crear_escena_digital', {escena: {...comparacion, fuentes: [{archivo: '../../etc/hosts', etiqueta: 'A'}, fuentes[1]]}}), /proyecto/);
  const [d] = mcpEscenaDigital({proyecto, formato: 'horizontal'});
  assert.equal(d.name, 'escena-digital');
  assert.equal(d.env.TRAMA_FORMATO, 'horizontal');
});

test('the rendered comparison shows both files at once in the chosen format, lasts the shot plus its margin and is reused while nothing changes', {skip: !hayChrome && 'needs Chrome'}, async () => {
  const m = crearManejadorEscenaDigital({proyectoDir: proyecto, formato: 'vertical'});
  const spec = {...comparacion, dur: undefined};
  const partes = await m.call('crear_escena_digital', {escena: spec});
  assert.equal(partes[1].type, 'image');
  assert.match(partes[0].text, /GR02\.mp4/);
  assert.match(partes[0].text, /congelado/, 'warns that the first file ends too early');
  const salida = join(proyecto, 'material', 'GR02.mp4');
  const medir = async () => JSON.parse((await exec(ffmpeg.replace(/ffmpeg$/, 'ffprobe'), ['-v', 'error', '-show_entries', 'format=duration:stream=width,height', '-of', 'json', salida])).stdout);
  const info = await medir();
  assert.ok(Math.abs(Number(info.format.duration) - (1.2 + MARGEN_FINAL)) < 0.1, info.format.duration);
  assert.equal(info.streams[0].width, 1080);
  const color = async (x, y) => [...(await exec(ffmpeg, ['-v', 'error', '-ss', '1', '-i', salida, '-frames:v', '1', '-vf', `crop=40:40:${x}:${y},scale=1:1`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], {encoding: 'buffer'})).stdout];
  const izquierda = await color(280, 900), derecha = await color(780, 900), papel = await color(520, 1850);
  assert.ok(izquierda[0] > 150 && izquierda[2] < 80, `left is red: ${izquierda}`);
  assert.ok(derecha[2] > 150 && derecha[0] < 80, `right is blue: ${derecha}`);
  assert.ok([0xF3, 0xF3, 0xEE].every((v, i) => Math.abs(v - papel[i]) <= 3), `the paper keeps its colour: ${papel}`);
  assert.equal(materialDeIndice(readFileSync(join(proyecto, 'material', 'indice.md'), 'utf8'))[0].tipo, 'escena digital');
  assert.equal(JSON.parse(readFileSync(join(proyecto, 'material', 'digital', 'P02.json'), 'utf8')).momentos[0].tipo, 'comparar');
  assert.equal((await crearEscenaDigital({proyecto, spec})).reutilizada, true);
  assert.equal((await crearEscenaDigital({proyecto, spec, formato: 'horizontal'})).reutilizada, false);
  assert.equal((await medir()).streams[0].width, 1920);
});

test('a free page that fails is reported instead of rendered', {skip: !hayChrome && 'needs Chrome'}, async () => {
  await fs.mkdir(join(proyecto, 'material', 'digital'), {recursive: true});
  await fs.writeFile(join(proyecto, 'material', 'digital', 'rota.html'), '<script>window.animar=()=>{noExiste()}</script>');
  await assert.rejects(crearEscenaDigital({proyecto, spec: {numero: 9, dur: 0.5, momentos: [{tipo: 'libre', pagina: 'material/digital/rota.html'}]}}), /noExiste/);
  assert.equal(existsSync(join(proyecto, 'material', 'GR09.mp4')), false);
});

test('an edited digital shot actually holds the white title on dark from first to last frame', {skip: !hayChrome}, async () => {
  const spec = {numero: 2, dur: 1.2, momentos: [{tipo: 'golpe', golpe: 'UN MES', marcas: [{tipo: 'circulo', palabra: 'MES'}]}]};
  await fs.mkdir(join(proyecto, 'material', 'digital'), {recursive: true});
  await fs.writeFile(join(proyecto, 'material', 'digital', 'P02.json'), JSON.stringify(spec));
  const opciones = {proyecto, planos: [{numero: 2, archivo: 'GR02.mp4', inicio: 18, duracion: 1.2}],
    digitales: [{numero: 2, contraste: true, sinMarcas: true, sostener: [1]}], formato: 'vertical'};
  assert.equal((await ajustarDigitales(opciones)).hechas, 1);
  assert.equal((await ajustarDigitales(opciones)).hechas, 0);
  for (const t of ['0', '1.16']) {
    const {stdout} = await exec(ffmpeg, ['-v','error','-ss',t,'-i',join(proyecto,'material','GR02.mp4'),
      '-frames:v','1','-vf','scale=108:192','-pix_fmt','gray','-f','rawvideo','-'], {encoding:'buffer'});
    assert.equal(stdout.length, 108*192);
    assert.ok(stdout[0] < 35 && stdout.filter(x => x > 220).length > 100);
  }
});

test('CORTADO keeps the colour and detail of the underlying shot while the title stays readable', {skip: !hayChrome}, async () => {
  const spec = {numero: 2, dur: 1.2, fuentes: [fuentes[0]], momentos: [{tipo:'golpe', fuente:1, golpe:'CORTADO'}]};
  await crearEscenaDigital({proyecto, spec, edicion:{contraste:true}, registrar:false});
  const {stdout} = await exec(ffmpeg, ['-v','error','-ss','0.6','-i',join(proyecto,'material','GR02.mp4'),
    '-frames:v','1','-vf','scale=108:192','-pix_fmt','rgb24','-f','rawvideo','-'], {encoding:'buffer'});
  assert.ok(stdout[0] > 150 && stdout[1] < 30, 'red background remains visible');
  assert.ok(stdout.filter((v,i) => i%3 === 1 && v > 220).length > 100, 'white lettering');
});

test('readable text over a clip does not undo the grey or the tint its author gave it', {skip: !hayChrome}, async () => {
  const fondo = async (trato, edicion) => {
    const {hoja} = await crearEscenaDigital({proyecto, edicion, soloVista: true, instantes: [0.6], registrar: false,
      spec: {numero: 2, dur: 1.2, colores: {acento: '#00ff00'}, fuentes: [fuentes[0]], momentos: [{tipo: 'golpe', fuente: 1, golpe: 'AYER', ...(trato ? {trato} : {})}]}});
    const {stdout} = await exec(ffmpeg, ['-v', 'error', '-i', hoja, '-vf', 'crop=8:8:4:4,scale=1:1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], {encoding: 'buffer'});
    return [...stdout];
  };
  for (const edicion of [undefined, {contraste: true}]) {
    const [r, g, b] = await fondo('gris', edicion);
    assert.ok(Math.abs(r - g) < 12 && Math.abs(g - b) < 12, `grey stays grey (${r},${g},${b})`);
  }
  const [r, g, b] = await fondo('duotono');
  assert.ok(g > r + 80 && Math.abs(r - b) < 20, `the tint stays (${r},${g},${b})`);
  const [r2, g2] = await fondo();
  assert.ok(r2 > 150 && g2 < 30, `without a treatment the clip keeps its colour (${r2},${g2})`);
});
