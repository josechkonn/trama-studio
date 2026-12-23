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
import {fusionarPalabras, palabrasDeEscena} from '../resources/motor/montaje-material/escena-audio.mjs';
import {kitPorDefecto} from '../resources/motor/kit/catalogo.mjs';
import {candidatosNavegador} from '../resources/motor/plataforma.mjs';
import {planosDeGuionTecnico, origenAudio, materialDeIndice, asignarMaterial, cronometrar, aplicarTramos, ritmoLegible, duracionEscena, desplazarVoz} from '../resources/motor/montaje-material/plan.mjs';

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

// ─── Sound of the scene (S3): timing, speech bus, subtitles ───
const PLANOS_ESCENA = () => [
  {numero: 1, t: 0, dur: 1, locucion: 'Primera toma.', audio: 'off'},
  {numero: 2, t: 1, dur: 1, locucion: '', audio: 'escena', dialogoEscena: 'Hola mundo', duracionEscena: 1},
  {numero: 3, t: 2, dur: 1, locucion: 'Segunda toma.', audio: 'off'}
];
const PALABRAS_ESCENA = [{text: 'Primera', start: 0.1, end: 0.5}, {text: 'toma.', start: 0.5, end: 0.9}, {text: 'Segunda', start: 1.2, end: 1.6}, {text: 'toma.', start: 1.6, end: 1.9}];

test('timing: a scene shot keeps its own length, is inserted between voice-over shots and nothing overlaps', () => {
  const r = cronometrar(PLANOS_ESCENA(), PALABRAS_ESCENA, 2.4);
  assert.deepEqual(r.planos.map((p) => p.numero), [1, 2, 3]);
  assert.equal(r.planos[1].duracion, 1);
  assert.ok(Math.abs(r.planos[1].inicio - 1.2) < 0.04, `scene starts ${r.planos[1].inicio}`);
  assert.ok(Math.abs(r.planos[2].inicio - 2.2) < 0.04, `voice shot 3 starts ${r.planos[2].inicio}`);
  for (let i = 1; i < r.planos.length; i++) assert.ok(Math.abs(r.planos[i - 1].inicio + r.planos[i - 1].duracion - r.planos[i].inicio) < 1e-6, `gap or overlap before ${i + 1}`);
  assert.ok(Math.abs(r.total - 3.4) < 0.04, `total ${r.total}`);
  assert.ok(Math.abs(r.planos.at(-1).inicio + r.planos.at(-1).duracion - r.total) < 1e-6);
  assert.deepEqual(r.cortes.map((c) => [c.numero, c.dur]), [[2, 1]]);
  assert.equal(r.anclados, 2);
  // The voice-over words after the insertion move by the scene length; the ones before do not.
  assert.equal(desplazarVoz(0.5, r.cortes), 0.5);
  assert.ok(Math.abs(desplazarVoz(1.2, r.cortes) - 2.2) < 1e-9);
});

test('timing: only scene shots (no voice-over) are laid end to end', () => {
  const planos = [{numero: 1, t: 0, dur: 1, locucion: '', audio: 'escena', duracionEscena: 1.6}, {numero: 2, t: 1, dur: 1, locucion: '', audio: 'escena', duracionEscena: 0.8}];
  const r = cronometrar(planos, [], 0);
  assert.deepEqual(r.planos.map((p) => [p.inicio, p.duracion]), [[0, 1.6], [1.6, 0.8]]);
  assert.ok(Math.abs(r.total - 2.4) < 1e-9);
});

test('readable pace never trims or drops a scene shot, even a very short one', () => {
  const r = cronometrar(PLANOS_ESCENA().map((p) => (p.numero === 2 ? {...p, duracionEscena: 0.2} : p)), PALABRAS_ESCENA, 2.4);
  const {planos} = ritmoLegible(r.planos, {minimo: 0.45, narrado: 0.8});
  assert.equal(planos.length, 3);
  assert.equal(planos[1].duracion, 0.2);
  assert.equal(planos[1].inicio, r.planos[1].inicio);
});

test('the length of a scene shot is the director segment, else its plan, bounded by the clip', () => {
  assert.equal(duracionEscena({dur: 2}, {largo: 10}), 2);
  assert.equal(duracionEscena({dur: 2}, {largo: 10, desde: 1, hasta: 4.6}), 3.6);
  assert.equal(duracionEscena({dur: 5}, {largo: 3, desde: 1}), 2);
  assert.equal(duracionEscena({dur: 2}, {largo: 10, desde: 3, hasta: 1}), 2);
});

test('a guion without scene shots times exactly as before', () => {
  const base = planosDeGuionTecnico(GUION);
  const marcados = base.map((p) => ({...p, audio: 'off'}));
  const words = [{text: 'Horas', start: 0.2, end: 0.6}, {text: 'de', start: 0.6, end: 0.7}, {text: 'instrucciones.', start: 0.7, end: 1.4}, {text: 'Quería', start: 3.0, end: 3.4}, {text: 'crear', start: 3.4, end: 3.8}, {text: 'sin', start: 3.8, end: 4}, {text: 'editar.', start: 4, end: 4.6}];
  const a = cronometrar(base.map(({audio, ...p}) => p), words, 8);
  const b = cronometrar(marcados, words, 8);
  assert.deepEqual(b.planos.map(({audio, ...p}) => p), a.planos);
  assert.equal(b.cortes, undefined);
  assert.equal(b.total, undefined);
});

test('subtitle words: voice-over words shift past the inserted scene and scene words land in their shot', async () => {
  const cortes = [{numero: 2, en: 1.2, dur: 1}];
  const escena = [{inicio: 1.2, duracion: 1, palabras: [{text: 'Hola', start: 0.1, end: 0.4}, {text: 'mundo', start: 0.4, end: 0.9}]}];
  const w = fusionarPalabras({voz: PALABRAS_ESCENA, cortes, escena});
  assert.deepEqual(w.map((x) => x.text), ['Primera', 'toma.', 'Hola', 'mundo', 'Segunda', 'toma.']);
  assert.ok(Math.abs(w[2].start - 1.3) < 1e-9 && Math.abs(w[4].start - 2.2) < 1e-9);
  assert.ok(Math.abs(w[4].end - 2.6) < 1e-9);
});

test('scene words come from the transcription of the segment; if it fails, the script text is spread evenly', async () => {
  const oidas = await palabrasDeEscena({archivo: 'x.wav', dialogo: 'no', duracion: 2, transcribe: async () => [{text: 'Hola', start: 0.1, end: 0.5}]});
  assert.deepEqual(oidas.map((w) => w.text), ['Hola']);
  const falla = await palabrasDeEscena({archivo: 'x.wav', dialogo: 'uno dos tres cuatro', duracion: 2, transcribe: async () => { throw new Error('sin motor'); }});
  assert.deepEqual(falla.map((w) => [w.text, w.start, w.end]), [['uno', 0, 0.5], ['dos', 0.5, 1], ['tres', 1, 1.5], ['cuatro', 1.5, 2]]);
});

test('a failed scene transcription falls back to the script text and leaves an aviso; an abort stops instead of falling back', async () => {
  const avisos = [];
  const w = await palabrasDeEscena({archivo: 'x.wav', dialogo: 'uno dos', duracion: 2, numero: 4, avisos, transcribe: async () => { throw new Error('sin motor'); }});
  assert.deepEqual(w.map((x) => x.text), ['uno', 'dos']);
  assert.deepEqual(avisos, ['plano 4: no se pudo transcribir el sonido de escena; los subtítulos usan el texto del guion']);
  const ok = [];
  await palabrasDeEscena({archivo: 'x.wav', dialogo: 'a', duracion: 2, numero: 4, avisos: ok, transcribe: async () => [{text: 'Hola', start: 0, end: 1}]});
  assert.deepEqual(ok, []);
  const control = new AbortController();
  await assert.rejects(palabrasDeEscena({archivo: 'x.wav', dialogo: 'uno dos', duracion: 2, numero: 4, avisos, signal: control.signal, transcribe: async () => { control.abort(); throw new Error('abortado'); }}), /abortado/);
});

test('a scene transcription that hangs is cut by its timeout and falls back with the aviso', async () => {
  const avisos = [];
  const w = await palabrasDeEscena({archivo: 'x.wav', dialogo: 'uno dos', duracion: 2, numero: 2, avisos, limiteMs: 30, transcribe: () => new Promise(() => {})});
  assert.deepEqual(w.map((x) => x.text), ['uno', 'dos']);
  assert.match(avisos[0], /plano 2: no se pudo transcribir el sonido de escena/);
});

async function banda(archivo, t0, dur, hz) {
  const {stderr} = await exec(ffmpeg, ['-hide_banner', '-nostats', '-v', 'info', '-ss', String(t0), '-t', String(dur), '-i', archivo, '-af', `bandpass=f=${hz}:width_type=h:w=60,volumedetect`, '-f', 'null', '-']);
  const m = String(stderr).match(/mean_volume:\s*(-?[\d.]+|-inf)/);
  return m && m[1] !== '-inf' ? Number(m[1]) : -120;
}

async function proyectoEscena(nombre, {clipEscena, guion, transcribe, extra = {}}) {
  const dir = await fs.mkdtemp(join(temporary, `${nombre}-`));
  await fs.mkdir(join(dir, 'material'), {recursive: true});
  await fs.copyFile(join(research, 'material', 'T01_a.mov'), join(dir, 'material', 'T01_a.mov'));
  await clipEscena(join(dir, 'material', 'ESC.mov'));
  await fs.writeFile(join(dir, 'material', 'indice.md'), '| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| T01_a.mov | rodaje | T01 | 1, 3 | rojo |\n| ESC.mov | rodaje | E | 2 | escena |\n');
  await fs.writeFile(join(dir, 'guion.md'), guion);
  const voz220 = join(dir, 'voz220.wav');
  await exec(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=2.4', '-c:a', 'pcm_s16le', voz220]);
  const llamadas = [];
  const api = connect({...extra, transcribe: async (ruta, ...resto) => { llamadas.push(ruta); return transcribe ? transcribe(ruta, ...resto) : PALABRAS_ESCENA; }});
  const prepared = await api('/api/video/projects/prepare', {...cuerpo, projectId: `montaje-${nombre}`, audioPath: voz220, researchPath: dir});
  assert.equal(prepared.statusCode, 200, prepared.value?.error);
  const rendered = await api('/api/video/projects/:id/render', {}, {id: `montaje-${nombre}`});
  const done = rendered.lines.map((l) => JSON.parse(l.replace(/^data: /, ''))).find((e) => e.type === 'done' || e.type === 'error');
  return {dir, prepared, done, llamadas, api, lineas: rendered.lines.map((l) => JSON.parse(l.replace(/^data: /, ''))), proyecto: prepared.value.projectDir};
}
const GUION_ESCENA = '| # | escena | t (s) | dur | fuente | narración | audio |\n|---|---|---|---|---|---|---|\n| 1 | E1 | 0 | 1,00 | rodaje-persona | «Primera toma.» | off |\n| 2 | E1 | 1,00 | 1,00 | rodaje-persona | «Hola mundo» | escena |\n| 3 | E2 | 2,00 | 1,00 | rodaje-persona | «Segunda toma.» | off |\n';
const clipConTono = (hz) => (salida) => exec(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=green:s=320x240:d=3:r=25', '-f', 'lavfi', '-i', `sine=frequency=${hz}:duration=3`, '-shortest', '-pix_fmt', 'yuv420p', '-c:a', 'aac', salida]);

test('render: the speech bus carries the voice-over and the scene audio at their timeline positions, and the scene is transcribed', async () => {
  const r = await proyectoEscena('bus', {clipEscena: clipConTono(440), guion: GUION_ESCENA, transcribe: async (ruta) => (/escena-2/.test(ruta) ? [{text: 'Hola', start: 0.1, end: 0.4}, {text: 'mundo', start: 0.4, end: 0.9}] : PALABRAS_ESCENA)});
  assert.equal(r.done?.type, 'done', r.done?.message);
  const manifest = r.prepared.value.manifest;
  assert.deepEqual(manifest.planos.map((p) => p.audio), ['off', 'escena', 'off']);
  assert.ok(Math.abs(manifest.audio.duration - 3.4) < 0.05, `montage lasts ${manifest.audio.duration}`);
  assert.ok(Math.abs(manifest.planos[1].duracion - 1) < 1e-6);
  const bus = join(r.proyecto, 'voz', 'voz-compuesta.wav');
  assert.ok(existsSync(bus), 'composite speech bus is kept');
  assert.ok(await banda(bus, 0.2, 0.7, 220) > -40, 'voice-over before the scene');
  assert.ok(await banda(bus, 1.35, 0.7, 440) > -40, 'scene audio in its window');
  assert.ok(await banda(bus, 1.35, 0.7, 220) < await banda(bus, 1.35, 0.7, 440) - 10, 'no voice-over under the scene');
  assert.ok(await banda(bus, 2.35, 0.9, 220) > -40, 'voice-over resumes after the scene');
  assert.ok(await banda(bus, 2.35, 0.9, 440) < await banda(bus, 2.35, 0.9, 220) - 10, 'no scene audio after its segment');
  assert.ok(Math.abs(r.done.duration - 3.4) < 0.2, `video lasts ${r.done.duration}`);
  assert.ok(r.llamadas.some((ruta) => /escena-2/.test(ruta)), `the scene segment was transcribed: ${r.llamadas}`);
  const lectura = await fs.readFile(join(r.done.videoPath, '..', 'subtitulos-lectura.ass'), 'utf8');
  assert.match(lectura, /hola/i);
  const porPlano = r.lineas.filter((e) => e.type === 'progress' && /Sonido de escena 1\/1/.test(e.message));
  assert.ok(porPlano.length, 'per-shot progress for the scene shot');
  assert.ok(porPlano.every((e) => e.progress >= 0.66 && e.progress < 0.68), JSON.stringify(porPlano));
});

test('render: a scene shot whose transcription fails keeps the script text and the manifest says so', async () => {
  const r = await proyectoEscena('sin-transcripcion', {clipEscena: clipConTono(440), guion: GUION_ESCENA, transcribe: async (ruta) => { if (/escena-2/.test(ruta)) throw new Error('sin motor'); return PALABRAS_ESCENA; }});
  assert.equal(r.done?.type, 'done', r.done?.message);
  const guardado = JSON.parse(await fs.readFile(join(r.proyecto, 'manifest.json'), 'utf8'));
  assert.ok(guardado.avisos.includes('plano 2: no se pudo transcribir el sonido de escena; los subtítulos usan el texto del guion'), JSON.stringify(guardado.avisos));
  assert.ok(r.done.avisos.some((a) => /plano 2: no se pudo transcribir/.test(a)));
});

test('render: a scene clip without audio or in silence falls back to a silent shot and warns in the manifest', async () => {
  for (const [nombre, clip] of [['silencio', (salida) => exec(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=green:s=320x240:d=3:r=25', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-t', '3', '-pix_fmt', 'yuv420p', '-c:a', 'aac', salida])], ['sinpista', (salida) => fs.copyFile(join(research, 'material', 'T01_a.mov'), salida)]]) {
    const r = await proyectoEscena(nombre, {clipEscena: clip, guion: GUION_ESCENA});
    assert.equal(r.done?.type, 'done', r.done?.message);
    const guardado = JSON.parse(await fs.readFile(join(r.proyecto, 'manifest.json'), 'utf8'));
    assert.equal(guardado.planos[1].audio, 'off');
    assert.ok(guardado.avisos.some((a) => /plano 2/.test(a) && /sin sonido de escena/.test(a)), JSON.stringify(guardado.avisos));
    assert.ok(Math.abs(guardado.planos[1].duracion - 1) < 1e-6, 'the shot keeps its length');
    assert.equal(guardado.audio.cortes.find((c) => c.numero === 2).sinAudio, true, 'the cut is marked as fallback to silence');
    assert.ok(guardado.audio.cortes.every((c) => c.numero === 2 || !c.sinAudio));
    const bus = join(r.proyecto, 'voz', 'voz-compuesta.wav');
    assert.ok(await banda(bus, 1.35, 0.7, 440) < -50, `${nombre}: silence in the scene window`);
    assert.ok(await banda(bus, 1.35, 0.7, 220) < -50, `${nombre}: and no voice-over there`);
    assert.ok(await banda(bus, 2.35, 0.9, 220) > -40, `${nombre}: voice-over still lands after it`);
  }
});

test('render: a guion without scene shots builds no composite bus and stores no scene timing', async () => {
  const api = connect();
  const prepared = await api('/api/video/projects/prepare', {...cuerpo, projectId: 'montaje-sin-escena', audioPath, researchPath: research});
  const {manifest} = prepared.value;
  assert.deepEqual(manifest.planos.map((p) => p.audio), ['off', 'off']);
  assert.equal(manifest.audio.cortes, undefined);
  assert.equal(manifest.audio.duracionVoz, undefined);
  const rendered = await api('/api/video/projects/:id/render', {}, {id: 'montaje-sin-escena'});
  const done = rendered.lines.map((l) => JSON.parse(l.replace(/^data: /, ''))).find((e) => e.type === 'done' || e.type === 'error');
  assert.equal(done?.type, 'done', done?.message);
  assert.equal(existsSync(join(prepared.value.projectDir, 'voz', 'voz-compuesta.wav')), false);
  assert.equal(done.audioPath, audioPath);
});

test('what the creator asked for in the chat survives a new pick of in-points, and leaves with the scene it was made for', {skip: !candidatosNavegador().some((p) => existsSync(p)) && 'needs Chrome'}, async () => {
  const digital = join(temporary, 'digital');
  const enDigital = (...p) => join(digital, 'material', ...p);
  const guion = (frase) => fs.writeFile(join(digital, 'guion.md'), `| # | escena | t (s) | dur | fuente | narración |\n|---|---|---|---|---|---|\n| 1 | E1 | 0 | 4,00 | digital | «${frase}» |\n| 2 | E1 | 4,00 | 1,00 | rodaje-persona | «Segunda toma.» |\n`);
  await fs.mkdir(enDigital('digital'), {recursive: true});
  await fs.copyFile(join(research, 'material', 'T01_a.mov'), enDigital('T01_a.mov'));
  await fs.copyFile(join(research, 'material', 'T01_a.mov'), enDigital('GR01.mp4'));
  await fs.writeFile(enDigital('indice.md'), '| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| GR01.mp4 | escena digital | GR01 | 1 | título |\n| T01_a.mov | rodaje | T01 | 2 | rojo |\n');
  await fs.writeFile(enDigital('digital', 'P01.json'), JSON.stringify({numero: 1, momentos: [{tipo: 'golpe', golpe: 'UNO'}, {tipo: 'golpe', golpe: 'DOS', t: 2}]}));
  await guion('Primera toma.');

  let director = 'elige', pedido;
  const api = connect({
    elegirTramos: async ({researchPath, pedido: p}) => { if (director !== 'falla') await fs.writeFile(join(researchPath, p.destino), director === 'elige' ? JSON.stringify({planos: [{numero: 2, desde: 0.5}]}) : '{"planos": ['); },
    editarMontaje: async ({researchPath, pedido: p}) => { pedido = p; await fs.writeFile(join(researchPath, p.destino), JSON.stringify({digitales: [{numero: 1, contraste: true, sinMarcas: true}], fin: 2.2})); }
  });
  const preparar = async (extra = {}) => {
    const r = await api('/api/video/projects/prepare', {...cuerpo, projectId: 'montaje-digital', audioPath, researchPath: digital, ...extra});
    assert.equal(r.statusCode, 200, r.value?.error);
    // The mark of the drawn scene: it changes with anything that changes its picture.
    return {manifest: r.value.manifest, escena: await fs.readFile(enDigital('digital', 'P01.huella'), 'utf8')};
  };
  const guardado = async () => JSON.parse(await fs.readFile(enDigital('montaje.json'), 'utf8'));
  const otraDuracion = async () => fs.writeFile(enDigital('montaje.json'), JSON.stringify({...await guardado(), firma: 'otra'}));

  const base = await preparar();
  const editado = await preparar({regenerate: true, steeredNotes: ['El título no se lee']});
  assert.notEqual(editado.escena, base.escena);
  const {duracion} = base.manifest.planos[0];
  assert.ok(Math.abs(pedido.planos[0].digital.momentos[1].t - duracion / 2) < 0.01, `the editor is told when the title really shows: ${pedido.planos[0].digital.momentos[1].t} of ${duracion}`);

  await otraDuracion();
  const elegido = await preparar();
  assert.equal(elegido.manifest.planos[1].desde, 0.5);
  assert.equal(elegido.escena, editado.escena, 'the title keeps its contrast');
  assert.equal(elegido.manifest.fin, 2.2);
  assert.deepEqual((await guardado()).digitales, [{numero: 1, contraste: true, sinMarcas: true}]);

  await otraDuracion();
  director = 'falla';
  const sinDirector = await preparar();
  assert.equal(sinDirector.escena, editado.escena, 'nor is it lost when the director fails');
  assert.equal(sinDirector.manifest.fin, 2.2);
  assert.deepEqual(await guardado(), {fin: 2.2, digitales: [{numero: 1, contraste: true, sinMarcas: true}]}, 'without a signature: the director is asked again next time');

  director = 'a medias';
  await preparar();
  assert.equal((await guardado()).fin, 2.2, 'an answer cut in half does not take it away either');

  director = 'elige';
  await fs.writeFile(enDigital('digital', 'libre.html'), '<body style="background:#123456"></body>');
  await fs.writeFile(enDigital('digital', 'P01.json'), JSON.stringify({numero: 1, momentos: [{tipo: 'libre', pagina: 'material/digital/libre.html'}]}));
  const cambiado = await preparar();
  assert.equal((await guardado()).digitales, undefined, 'a free page takes no visual edits');
  assert.equal(cambiado.manifest.fin, 2.2);
  assert.match(cambiado.manifest.avisos.join(' '), /plano 1: .*edición visual/);
});

test('takes filmed at 24 fps do not shorten the montage: every shot has the frames of the 25 fps grid', async () => {
  const {argumentosDePlano, comprobarCuadros, cuadrosDePlano} = await import('../resources/motor/montaje-material/montaje.mjs');
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'cuadros-'));
  try {
    const fuente = join(dir, 'flow.mp4');
    await exec('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=s=90x160:r=24:d=4', '-pix_fmt', 'yuv420p', fuente]);
    const imagen = join(dir, 'fija.png');
    await exec('ffmpeg', ['-v', 'error', '-y', '-i', fuente, '-frames:v', '1', imagen]);
    // The lengths that came out short in a real video, plus a half frame, a take shorter than its shot, and a still.
    let inicio = 0;
    const planos = [[2.08, 0.3], [2.32, 0.05], [1.44, 0.3], [2.94, 0.2], [3.56, 2], [1.5, 0, true]].map(([duracion, desde, fija], i) => { const p = {numero: i + 1, inicio, duracion, desde, fija}; inicio += duracion; return p; });
    const cuadros = [];
    for (const p of planos) {
      const salida = join(dir, `p${p.numero}.mp4`);
      await exec('ffmpeg', ['-v', 'error', '-y', ...argumentosDePlano(p, {fuente: p.fija ? imagen : fuente, imagen: Boolean(p.fija), encuadre: 'scale=90:160,fps=25'}), salida]);
      const {stdout} = await exec('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=nb_frames', '-of', 'default=nw=1:nk=1', salida]);
      cuadros.push(Number(stdout));
    }
    assert.deepEqual(cuadros, planos.map(cuadrosDePlano));
    const suma = cuadros.reduce((a, b) => a + b, 0);
    assert.equal(suma, Math.round(inicio * 25));
    assert.deepEqual(comprobarCuadros(planos, cuadros, suma, inicio, []), []);
  } finally { await fs.rm(dir, {recursive: true, force: true}); }
});
