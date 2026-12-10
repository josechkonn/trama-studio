import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {EventEmitter} from 'node:events';
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import os from 'node:os';
import {join, resolve} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {registrarProduccion} from '../resources/motor/produccion.mjs';
import {kitPorDefecto} from '../resources/motor/kit/catalogo.mjs';
import {planosDeGuionTecnico, origenAudio, materialDeIndice, asignarMaterial, cronometrar, aplicarTramos} from '../resources/motor/montaje-material/plan.mjs';

const GUION = `# Guion técnico

| # | escena | t (s) | dur | fuente | narración |
|---|---|---|---|---|---|
| 1 | E1 | 0 | 1,00 | recorte+fondo | «Horas de instrucciones.» |
| 2 | E1 | 1,00 | 0,50 | rodaje-objeto | — |
| 3 | E2 | 1,50 | 1,50 | pantalla | «Quería crear sin editar.» |
| 4 | E3 | 3,00 | 1,00 | 3d | — |
`;

const INDICE = `# Índice de material

| archivo | tipo | toma o fondo | planos | nota |
|---|---|---|---|---|
| T01_a.mov | rodaje | T01 | 1 | principal |
| F01.png | fondo generado | F01 | 1 | sala |
| RC01.mov | recorte procesado | RC01 | 1 | recorte |
| T02_a.mov | rodaje | T02 | 2 | manos |
| GR01.mp4 | captura pantalla | GR01 | 3, 4 | captura |
`;

test('every row of the technical script is a shot, narrated or silent', () => {
  const planos = planosDeGuionTecnico(GUION);
  assert.deepEqual(planos.map((p) => [p.numero, p.t, p.dur, p.locucion]), [
    [1, 0, 1, 'Horas de instrucciones.'], [2, 1, 0.5, ''], [3, 1.5, 1.5, 'Quería crear sin editar.'], [4, 3, 1, '']
  ]);
  assert.equal(planos[0].fuente, 'recorte+fondo');
});

test('the material index maps each file to the shots it covers', () => {
  const material = materialDeIndice(INDICE);
  assert.equal(material.length, 5);
  assert.deepEqual(material.find((m) => m.archivo === 'GR01.mp4').planos, [3, 4]);
  assert.equal(material[1].tipo, 'fondo generado');
});

test('each shot takes its best existing take and a green-screen cutout wins over the raw take', () => {
  const {asignados, faltan} = asignarMaterial(planosDeGuionTecnico(GUION), materialDeIndice(INDICE), () => true, {conCroma: () => true});
  assert.deepEqual(faltan, []);
  assert.deepEqual(asignados.map((p) => p.archivo), ['RC01.mov', 'T02_a.mov', 'GR01.mp4', 'GR01.mp4']);
});

test('missing material stops the montage and names each missing shot', () => {
  const existe = (archivo) => archivo !== 'GR01.mp4';
  const sinPlano4 = INDICE.replace('| 3, 4 |', '| 3 |');
  const {faltan} = asignarMaterial(planosDeGuionTecnico(GUION), materialDeIndice(sinPlano4), existe);
  assert.deepEqual(faltan, ['plano 3: falta GR01.mp4', 'plano 4: sin material en material/indice.md']);
});

test('narrated shots start on their first spoken word and silent shots share the gaps', () => {
  const words = [
    {text: 'Horas', start: 0.2, end: 0.6}, {text: 'de', start: 0.6, end: 0.7}, {text: 'instrucciones.', start: 0.7, end: 1.4},
    {text: 'Quería', start: 3.0, end: 3.4}, {text: 'crear', start: 3.4, end: 3.8}, {text: 'sin', start: 3.8, end: 4}, {text: 'editar.', start: 4, end: 4.6}
  ];
  const {planos, anclados} = cronometrar(planosDeGuionTecnico(GUION), words, 8);
  assert.equal(anclados, 2);
  assert.equal(planos[0].inicio, 0);
  assert.equal(planos[2].inicio, 3);
  assert.ok(planos[1].inicio > planos[0].inicio && planos[1].inicio < planos[2].inicio);
  const fin = planos.at(-1).inicio + planos.at(-1).duracion;
  assert.ok(Math.abs(fin - 8) < 1e-6, `ends at ${fin}`);
  for (const p of planos) assert.ok(p.duracion >= 0.04, `shot ${p.numero} lasts ${p.duracion}`);
});

test('a creator voice that words a line differently still anchors its shot', () => {
  const planos = [
    {numero: 1, t: 0, dur: 2, locucion: 'Horas de trabajo.'},
    {numero: 2, t: 2, dur: 2, locucion: 'Quería crear sin editarlo todo a mano.'},
    {numero: 3, t: 4, dur: 2, locucion: 'Entonces creé TRAMA Studio, un agente.'}
  ];
  const texto = 'Horas de trabajo. Creía creador sin editarlo todo a mano. Entonces, ahí fue donde creé Trama Studio. Un agente.';
  const words = texto.split(' ').map((text, i) => ({text, start: i * 0.5, end: i * 0.5 + 0.4}));
  const {anclados, planos: medidos} = cronometrar(planos, words, words.length * 0.5);
  assert.equal(anclados, 3);
  assert.ok(Math.abs(medidos[1].inicio - 1.5) <= 0.04, `starts at ${medidos[1].inicio}`);
  assert.ok(Math.abs(medidos[2].inicio - 5) <= 0.04, `starts at ${medidos[2].inicio}`);
});

// End to end: a project with a technical script and material/ is cut from its takes, not composed from text.
const exec = promisify(execFile);
const ffmpeg = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
let temporary, workspace, research, audioPath;

function connect(extra = {}) {
  const routes = new Map();
  const app = Object.fromEntries(['get', 'post', 'put'].map((method) => [method, (path, fn) => routes.set(`${method} ${path}`, fn)]));
  const words = [{text: 'Primera', start: 0.1, end: 0.5}, {text: 'toma', start: 0.5, end: 0.9}, {text: 'Segunda', start: 1.2, end: 1.6}, {text: 'toma', start: 1.6, end: 1.9}];
  registrarProduccion(app, {workspaceRoot: () => workspace, runtimeRoot: () => resolve('resources/video-runtime'), transcribe: async () => words, ...extra});
  return async (path, body = {}, params = {}) => {
    const res = new EventEmitter();
    Object.assign(res, {
      statusCode: 200, headersSent: false, writableEnded: false, destroyed: false, lines: [],
      status(value) { this.statusCode = value; return this; },
      json(value) { this.value = value; this.writableEnded = true; return this; },
      setHeader() {}, flushHeaders() { this.headersSent = true; },
      write(line) { this.lines.push(line); return true; },
      end() { this.writableEnded = true; },
      off() { return this; }
    });
    await routes.get(`post ${path}`)({body, params, query: {}}, res);
    return res;
  };
}

before(async () => {
  temporary = await fs.mkdtemp(join(os.tmpdir(), 'montaje-material-test-'));
  workspace = join(temporary, 'workspace');
  research = join(temporary, 'research');
  await fs.mkdir(join(research, 'material'), {recursive: true});
  audioPath = join(temporary, 'voz.wav');
  await exec(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=2.4', '-c:a', 'pcm_s16le', audioPath]);
  await exec(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=320x240:d=3:r=25', '-pix_fmt', 'yuv420p', join(research, 'material', 'T01_a.mov')]);
  await exec(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=320x240', '-frames:v', '1', join(research, 'material', 'F02.png')]);
  await fs.writeFile(join(research, 'guion.md'), '| # | escena | t (s) | dur | fuente | narración |\n|---|---|---|---|---|---|\n| 1 | E1 | 0 | 1,00 | rodaje-persona | «Primera toma.» |\n| 2 | E1 | 1,00 | 1,00 | generado-ia | «Segunda toma.» |\n');
  await fs.writeFile(join(research, 'material', 'indice.md'), '| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| T01_a.mov | rodaje | T01 | 1 | rojo |\n| F02.png | plano IA | F02 | 2 | azul |\n');
});
after(async () => { if (temporary) await fs.rm(temporary, {recursive: true, force: true}); });

const cuerpo = {projectId: 'montaje-material', title: 'Material', format: 'horizontal', style: 'compositor', estiloUsuarioId: 'cine-director',
  guionEscenas: [{locucion: 'Primera toma.'}, {locucion: 'Segunda toma.'}]};

test('a style with material is cut from its takes and published to out/video.mp4', async () => {
  const api = connect();
  const prepared = await api('/api/video/projects/prepare', {...cuerpo, audioPath, researchPath: research});
  assert.equal(prepared.statusCode, 200, prepared.value?.error);
  const manifest = prepared.value.manifest;
  assert.equal(manifest.style, 'montaje-material');
  assert.deepEqual(manifest.planos.map((p) => p.archivo), ['T01_a.mov', 'F02.png']);
  const rendered = await api('/api/video/projects/:id/render', {}, {id: 'montaje-material'});
  const done = rendered.lines.map((l) => JSON.parse(l.replace(/^data: /, ''))).find((e) => e.type === 'done' || e.type === 'error');
  assert.equal(done?.type, 'done', done?.message);
  assert.equal(done.engine, 'montaje-material');
  assert.ok(Math.abs(done.duration - 2.4) < 0.15, `lasts ${done.duration}`);
  assert.ok(existsSync(join(research, 'out', 'video.mp4')));
  // First half is the red take, second half the blue still: the material is what the video shows.
  const color = async (t) => {
    const {stdout} = await exec(ffmpeg, ['-v', 'error', '-ss', String(t), '-i', join(research, 'out', 'video.mp4'), '-frames:v', '1', '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], {encoding: 'buffer'});
    return [...stdout];
  };
  const [r1, , b1] = await color(0.4);
  const [r2, , b2] = await color(1.9);
  assert.ok(r1 > b1, `shot 1 is red (${r1},${b1})`);
  assert.ok(b2 > r2, `shot 2 is blue (${r2},${b2})`);
});

test('missing material stops preparation and lists the shot', async () => {
  const api = connect();
  await fs.rename(join(research, 'material', 'F02.png'), join(research, 'material', 'F02.bak'));
  try {
    const prepared = await api('/api/video/projects/prepare', {...cuerpo, projectId: 'montaje-falta', audioPath, researchPath: research});
    assert.equal(prepared.value.success, false);
    assert.match(prepared.value.error, /plano 2: falta F02\.png/);
  } finally { await fs.rename(join(research, 'material', 'F02.bak'), join(research, 'material', 'F02.png')); }
});

test('a style project without material keeps the compositor route', async () => {
  const {usaMontajeMaterial} = await import('../resources/motor/montaje-material/montaje.mjs');
  assert.equal(usaMontajeMaterial({estiloUsuarioId: 'cine-director', researchPath: temporary}), false);
  assert.equal(usaMontajeMaterial({researchPath: research}), false);
  assert.equal(usaMontajeMaterial({estiloUsuarioId: 'cine-director', researchPath: research}), true);
});

test('the director picks where each take starts but can never swap or drop a take', () => {
  const planos = [{numero: 1, archivo: 'T24_a.mov', duracion: 2}, {numero: 2, archivo: 'T23_a.mov', duracion: 1}, {numero: 3, archivo: 'F01.png', duracion: 1}];
  const largos = {'T24_a.mov': 13.8, 'T23_a.mov': 5.7, 'F01.png': 0};
  const montaje = {planos: [{numero: 1, desde: 6.5}, {numero: 2, desde: 5.5, archivo: 'otra.mov'}, {numero: 9, desde: 1}]};
  const {planos: medidos, avisos} = aplicarTramos(planos, montaje, largos);
  assert.deepEqual(medidos.map((p) => [p.archivo, p.desde]), [['T24_a.mov', 6.5], ['T23_a.mov', 4.7], ['F01.png', 0]]);
  assert.ok(avisos.some((a) => /plano 2/.test(a) && /4,7|4\.7/.test(a)), avisos.join(' | '));
  assert.ok(avisos.some((a) => /plano 9/.test(a)), avisos.join(' | '));
});

test('without the director\'s choice a take starts just after its first frames', () => {
  const {planos} = aplicarTramos([{numero: 1, archivo: 'T01_a.mov', duracion: 1}, {numero: 2, archivo: 'T02_a.mov', duracion: 3}], null, {'T01_a.mov': 4, 'T02_a.mov': 3});
  assert.deepEqual(planos.map((p) => p.desde), [0.12, 0]);
});

test('the director\'s in-point decides which part of the take is seen, and is reused while the plan holds', async () => {
  const take = join(research, 'material', 'T01_a.mov');
  const original = join(temporary, 'T01_a.original.mov');
  await fs.rename(take, original);
  await exec(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=320x240:d=1.5:r=25', '-f', 'lavfi', '-i', 'color=c=green:s=320x240:d=1.5:r=25', '-filter_complex', '[0:v][1:v]concat=n=2:v=1', '-pix_fmt', 'yuv420p', take]);
  let llamadas = 0;
  const elegirTramos = async ({researchPath, pedido}) => {
    llamadas++;
    assert.ok(pedido.planos[0].tira && existsSync(join(researchPath, pedido.planos[0].tira)), 'the director gets a frame strip of the take');
    await fs.writeFile(join(researchPath, pedido.destino), JSON.stringify({planos: [{numero: 1, desde: 1.6}]}));
  };
  try {
    const api = connect({elegirTramos});
    const prepared = await api('/api/video/projects/prepare', {...cuerpo, projectId: 'montaje-tramo', audioPath, researchPath: research});
    assert.equal(prepared.statusCode, 200, prepared.value?.error);
    assert.equal(prepared.value.manifest.planos[0].desde, 1.6);
    const rendered = await api('/api/video/projects/:id/render', {}, {id: 'montaje-tramo'});
    const done = rendered.lines.map((l) => JSON.parse(l.replace(/^data: /, ''))).find((e) => e.type === 'done' || e.type === 'error');
    assert.equal(done?.type, 'done', done?.message);
    const {stdout} = await exec(ffmpeg, ['-v', 'error', '-ss', '0.4', '-i', done.videoPath, '-frames:v', '1', '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], {encoding: 'buffer'});
    const [r, g] = [...stdout];
    assert.ok(g > r, `shot 1 shows the green part chosen by the director (${r},${g})`);
    await api('/api/video/projects/prepare', {...cuerpo, projectId: 'montaje-tramo', audioPath, researchPath: research});
    assert.equal(llamadas, 1);
  } finally {
    await fs.rm(take, {force: true});
    await fs.rename(original, take);
    await fs.rm(join(research, 'material', 'montaje.json'), {force: true});
  }
});

test('a processed cutout is used only when its take was shot on a green screen', () => {
  const planos = planosDeGuionTecnico(GUION);
  const material = materialDeIndice(INDICE);
  const sinCroma = asignarMaterial(planos, material, () => true, {conCroma: () => false});
  assert.equal(sinCroma.asignados[0].archivo, 'T01_a.mov');
  const conCroma = asignarMaterial(planos, material, () => true, {conCroma: (archivo) => archivo === 'T01_a.mov'});
  assert.equal(conCroma.asignados[0].archivo, 'RC01.mov');
});

test('green screen detection reads the background around the subject', async () => {
  const {tieneCroma} = await import('../resources/motor/montaje-material/croma.mjs');
  const verde = join(temporary, 'verde.mov');
  const gris = join(temporary, 'gris.mov');
  const caja = 'drawbox=x=110:y=60:w=100:h=150:color=0x8a3b4a:t=fill';
  await exec(ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=0x22b24c:s=320x240:d=1:r=25', '-vf', caja, '-pix_fmt', 'yuv420p', verde]);
  await exec(ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=0x6b6258:s=320x240:d=1:r=25', '-vf', caja, '-pix_fmt', 'yuv420p', gris]);
  assert.equal(await tieneCroma(verde), true);
  assert.equal(await tieneCroma(gris), false);
});

test('an old montaje.json is never re-signed when the director writes nothing', async () => {
  await fs.writeFile(join(research, 'material', 'montaje.json'), JSON.stringify({firma: 'otra', planos: [{numero: 1, desde: 0.9}]}));
  try {
    const api = connect({elegirTramos: async () => {}});
    const prepared = await api('/api/video/projects/prepare', {...cuerpo, projectId: 'montaje-viejo', audioPath, researchPath: research});
    assert.equal(prepared.statusCode, 200, prepared.value?.error);
    assert.notEqual(prepared.value.manifest.planos[0].desde, 0.9);
    assert.equal(existsSync(join(research, 'material', 'montaje.json')), false);
  } finally { await fs.rm(join(research, 'material', 'montaje.json'), {force: true}); }
});

test('an index file name that leaves material/ is refused and an empty time cell is not a zero', () => {
  const indice = '| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| ../fuera.mov | rodaje | T01 | 1 | x |\n| sub/T02.mov | rodaje | T02 | 2 | x |\n';
  const {faltan} = asignarMaterial([{numero: 1}, {numero: 2}], materialDeIndice(indice), () => true);
  assert.deepEqual(faltan, ['plano 1: falta ../fuera.mov', 'plano 2: falta sub/T02.mov']);
  const guion = '| # | escena | t (s) | dur | narración |\n|---|---|---|---|---|\n| 1 | E1 | 0 | — | «Hola mundo.» |\n| 2 | E1 | — | 1 | «Sin tiempo.» |\n';
  const planos = planosDeGuionTecnico(guion);
  assert.deepEqual(planos.map((p) => [p.numero, p.dur]), [[1, null]]);
});

test('a style with voz.transcripcion = whisper transcribes the voice with Whisper, and the cache keeps both apart', async () => {
  const dir = join(workspace, 'estilos-usuario', 'cine-whisper');
  await fs.mkdir(dir, {recursive: true});
  await fs.writeFile(join(dir, 'manifest.json'), JSON.stringify({schemaVersion: 1, id: 'cine-whisper', nombre: 'Cine Whisper', motorBase: 'compositor', version: '1.0.0'}));
  await fs.writeFile(join(dir, 'interfaz.json'), JSON.stringify({version: 1, voz: {transcripcion: 'whisper'}}));
  const pedidos = [];
  const words = [{text: 'Primera', start: 0.1, end: 0.5}, {text: 'toma', start: 0.5, end: 0.9}, {text: 'Segunda', start: 1.2, end: 1.6}, {text: 'toma', start: 1.6, end: 1.9}];
  const api = connect({transcribe: async (_path, opciones = {}) => { pedidos.push(opciones.motor || 'automatica'); return words; }});
  const conWhisper = await api('/api/video/projects/prepare', {...cuerpo, projectId: 'montaje-whisper', estiloUsuarioId: 'cine-whisper', audioPath, researchPath: research});
  assert.equal(conWhisper.statusCode, 200, conWhisper.value?.error);
  const sinWhisper = await api('/api/video/projects/prepare', {...cuerpo, projectId: 'montaje-whisper', audioPath, researchPath: research});
  assert.equal(sinWhisper.statusCode, 200, sinWhisper.value?.error);
  assert.deepEqual(pedidos, ['whisper', 'automatica']);
});

test('prepare stores the kit resolved from the style kit.json in the manifest; a style without kit.json keeps the defaults', async () => {
  const dir = join(workspace, 'estilos-usuario', 'cine-kit');
  await fs.mkdir(dir, {recursive: true});
  await fs.writeFile(join(dir, 'manifest.json'), JSON.stringify({schemaVersion: 1, id: 'cine-kit', nombre: 'Cine Kit', motorBase: 'compositor', version: '1.0.0'}));
  await fs.writeFile(join(dir, 'kit.json'), JSON.stringify({version: 1, herramientas: {
    subtitulos: {preset: 'minimo'}, color: {activo: false}, ritmo: {planoMinimo: 0.5},
    sfx: {efectos: {ding: {vol: 0.3}}}
  }}));
  const api = connect();
  const conKit = await api('/api/video/projects/prepare', {...cuerpo, projectId: 'montaje-kit', estiloUsuarioId: 'cine-kit', audioPath, researchPath: research});
  assert.equal(conKit.statusCode, 200, conKit.value?.error);
  const kit = conKit.value.manifest.kit;
  assert.equal(kit.subtitulos.colocacion, 'franja');
  assert.equal(kit.color.activo, false);
  assert.equal(kit.ritmo.planoMinimo, 0.5);
  assert.equal(kit.sfx.efectos.ding.vol, 0.3);
  const sinKit = await api('/api/video/projects/prepare', {...cuerpo, projectId: 'montaje-kit-defecto', audioPath, researchPath: research});
  assert.equal(sinKit.statusCode, 200, sinKit.value?.error);
  assert.deepEqual(sinKit.value.manifest.kit, kitPorDefecto());
});

test('the Cine subtitles are gated by the real manifest style id, and an older kit without the flag still gets them', async () => {
  const {usaCineAdaptativo} = await import('../resources/motor/montaje-material/subtitulos-cine.mjs');
  // The creator's Cine style: a kit resolved before the styleCine flag existed (no such key in the stored kit).
  const cine = join(workspace, 'estilos-usuario', 'cine-director');
  await fs.mkdir(cine, {recursive: true});
  await fs.writeFile(join(cine, 'manifest.json'), JSON.stringify({schemaVersion: 1, id: 'cine-director', nombre: 'Cine audiovisual', motorBase: 'compositor', version: '1.0.0'}));
  await fs.writeFile(join(cine, 'kit.json'), JSON.stringify({version: 1, herramientas: {subtitulos: {preset: 'cinetico-espacio'}}}));
  // Another style using the same general cinematic preset must keep the old behaviour.
  const otro = join(workspace, 'estilos-usuario', 'documental-preset');
  await fs.mkdir(otro, {recursive: true});
  await fs.writeFile(join(otro, 'manifest.json'), JSON.stringify({schemaVersion: 1, id: 'documental-preset', nombre: 'Documental', motorBase: 'compositor', version: '1.0.0'}));
  await fs.writeFile(join(otro, 'kit.json'), JSON.stringify({version: 1, herramientas: {subtitulos: {preset: 'cinetico-espacio', estiloCine: true}}}));
  const api = connect();
  const pro = await api('/api/video/projects/prepare', {...cuerpo, projectId: 'montaje-cine', estiloUsuarioId: 'cine-director', audioPath, researchPath: research});
  assert.equal(pro.statusCode, 200, pro.value?.error);
  const manifiesto = pro.value.manifest;
  assert.equal(manifiesto.estiloUsuario.id, 'cine-director');
  assert.equal(usaCineAdaptativo({estiloId: manifiesto.estiloUsuario.id, subtitulos: manifiesto.kit.subtitulos}), true);
  const doc = await api('/api/video/projects/prepare', {...cuerpo, projectId: 'montaje-doc', estiloUsuarioId: 'documental-preset', audioPath, researchPath: research});
  assert.equal(doc.statusCode, 200, doc.value?.error);
  assert.equal(doc.value.manifest.kit.subtitulos.estiloCine, true, 'the preset opts in…');
  assert.equal(usaCineAdaptativo({estiloId: doc.value.manifest.estiloUsuario.id, subtitulos: doc.value.manifest.kit.subtitulos}), false, '…but only the Cine style uses it');
});

test('origenAudio: voice-over by default, scene sound only for its names', () => {
  for (const t of ['', '—', '-', 'off', 'Voz en off', 'VOZ EN OFF', 'otra cosa', undefined]) assert.equal(origenAudio(t), 'off', String(t));
  for (const t of ['escena', 'Escena', 'sonido de escena', 'Sonido de Escena', 'directo', 'Directo']) assert.equal(origenAudio(t), 'escena', t);
});

test('the audio column (or its sonido alias) sets plano.audio; without it every shot is off and nothing else changes', () => {
  const con = (cab) => `| # | escena | t (s) | dur | fuente | narración | ${cab} |\n|---|---|---|---|---|---|---|\n| 1 | E1 | 0 | 1 | rodaje-persona | «Hola a todos.» | escena |\n| 2 | E1 | 1 | 1 | 3d | «Sigo yo.» | off |\n| 3 | E2 | 2 | 1 | 3d | — | — |\n`;
  for (const cab of ['audio', 'sonido', 'Audio (fuente)']) assert.deepEqual(planosDeGuionTecnico(con(cab)).map((p) => p.audio), ['escena', 'off', 'off'], cab);
  const [escena, off] = planosDeGuionTecnico(con('audio'));
  assert.equal(escena.locucion, '');
  assert.equal(escena.dialogoEscena, 'Hola a todos.');
  assert.equal(off.locucion, 'Sigo yo.');
  const sin = planosDeGuionTecnico(GUION);
  assert.ok(sin.every((p) => p.audio === 'off' && !('dialogoEscena' in p)));
  assert.deepEqual(sin.map((p) => [p.numero, p.t, p.dur, p.locucion]), [[1, 0, 1, 'Horas de instrucciones.'], [2, 1, 0.5, ''], [3, 1.5, 1.5, 'Quería crear sin editar.'], [4, 3, 1, '']]);
});

test('prepare: every shot «escena» needs no voice-over; an «off» shot without audioPath keeps the exact error', async () => {
  const dir = await fs.mkdtemp(join(temporary, 'esc-'));
  await fs.mkdir(join(dir, 'material'), {recursive: true});
  await fs.copyFile(join(research, 'material', 'T01_a.mov'), join(dir, 'material', 'T01_a.mov'));
  await fs.writeFile(join(dir, 'material', 'indice.md'), '| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| T01_a.mov | rodaje | T01 | 1, 2 | rojo |\n');
  const tabla = (a1, a2) => `| # | escena | t (s) | dur | fuente | narración | audio |\n|---|---|---|---|---|---|---|\n| 1 | E1 | 0 | 1,00 | rodaje-persona | «Primera toma.» | ${a1} |\n| 2 | E1 | 1,00 | 1,00 | rodaje-persona | — | ${a2} |\n`;
  const api = connect();
  await fs.writeFile(join(dir, 'guion.md'), tabla('escena', 'escena'));
  const ok = await api('/api/video/projects/prepare', {...cuerpo, projectId: 'montaje-escena', researchPath: dir});
  assert.equal(ok.statusCode, 200, ok.value?.error);
  assert.deepEqual(ok.value.manifest.planos.map((p) => p.audio), ['escena', 'escena']);
  await fs.writeFile(join(dir, 'guion.md'), tabla('escena', 'off'));
  const mixto = await api('/api/video/projects/prepare', {...cuerpo, projectId: 'montaje-mixto', researchPath: dir});
  assert.equal(mixto.value.success, false);
  assert.equal(mixto.value.error, 'Se requiere la ruta absoluta de la locución aprobada.');
  const con = await api('/api/video/projects/prepare', {...cuerpo, projectId: 'montaje-mixto', audioPath, researchPath: dir});
  assert.equal(con.statusCode, 200, con.value?.error);
  assert.deepEqual(con.value.manifest.planos.map((p) => p.audio), ['escena', 'off']);
});
