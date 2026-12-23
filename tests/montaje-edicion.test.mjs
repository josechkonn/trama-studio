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
import {aplicarEdicion, recortarAlFin} from '../resources/motor/montaje-material/edicion.mjs';

// A change asked in the chat on a delivered material montage is applied to that montage only:
// the chosen in-points, the music bed and where the video ends. Nothing else is rebuilt.
const exec = promisify(execFile);
const ffmpeg = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
let temporary, workspace, research, audioPath;

const planos = [
  {numero: 1, archivo: 'T01_a.mov', inicio: 0, duracion: 1.2, desde: 0.2},
  {numero: 2, archivo: 'F02.png', inicio: 1.2, duracion: 1.2, desde: 0}
];

test('an explicit null ending stays uncut when only a shot changes', () => {
  const r = aplicarEdicion({montaje: {fin: null}, edicion: {planos: [{numero: 1, desde: 0.5}]}, planos, duracionVoz: 2.4});
  assert.equal(r.montaje.fin, null);
  assert.deepEqual(recortarAlFin(planos, r.montaje.fin), planos);
});

test('an edit moves only the in-points it names and records where the video ends', () => {
  const r = aplicarEdicion({montaje: {firma: 'f', planos: [{numero: 1, desde: 0.2}, {numero: 2, desde: 0}]}, edicion: {planos: [{numero: 1, desde: 1.6}, {numero: 9, desde: 3}], musica: 'quitar', fin: 1.8}, planos, duracionVoz: 2.4, musicaActiva: true});
  assert.deepEqual(r.montaje.planos, [{numero: 1, desde: 1.6}, {numero: 2, desde: 0}]);
  assert.equal(r.montaje.firma, 'f');
  assert.equal(r.montaje.fin, 1.8);
  assert.equal(r.quitarMusica, true);
  assert.equal(r.cambios.length, 3);
  assert.ok(r.avisos.some((a) => /plano 9/.test(a)));
});

test('an edit that changes nothing reports no changes', () => {
  const r = aplicarEdicion({montaje: {planos: [{numero: 1, desde: 0.2}]}, edicion: {planos: [{numero: 1, desde: 0.2}], musica: 'mantener', fin: null}, planos, duracionVoz: 2.4});
  assert.deepEqual(r.cambios, []);
});

test('an end past the voice or before the first shot is refused', () => {
  assert.equal(aplicarEdicion({montaje: {}, edicion: {fin: 9}, planos, duracionVoz: 2.4}).cambios.length, 0);
  assert.equal(aplicarEdicion({montaje: {}, edicion: {fin: 0}, planos, duracionVoz: 2.4}).cambios.length, 0);
});

test('cutting at the end drops the shots after it and shortens the last one', () => {
  const r = recortarAlFin([...planos, {numero: 3, archivo: 'x', inicio: 2.4, duracion: 1}], 1.8);
  assert.deepEqual(r.map((p) => [p.numero, p.duracion]), [[1, 1.2], [2, 0.6]]);
  assert.equal(recortarAlFin(planos, null), planos);
});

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
const fin = (res) => res.lines.map((l) => JSON.parse(l.replace(/^data: /, ''))).find((e) => e.type === 'done' || e.type === 'error');

before(async () => {
  temporary = await fs.mkdtemp(join(os.tmpdir(), 'montaje-edicion-test-'));
  workspace = join(temporary, 'workspace');
  research = join(temporary, 'research');
  await fs.mkdir(join(research, 'material'), {recursive: true});
  await fs.mkdir(join(research, 'sonido'), {recursive: true});
  audioPath = join(temporary, 'voz.wav');
  await exec(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=2.4', '-c:a', 'pcm_s16le', audioPath]);
  await exec(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=320x240:d=1.5:r=25', '-f', 'lavfi', '-i', 'color=c=green:s=320x240:d=1.5:r=25', '-filter_complex', '[0:v][1:v]concat=n=2:v=1', '-pix_fmt', 'yuv420p', join(research, 'material', 'T01_a.mov')]);
  await exec(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=320x240', '-frames:v', '1', join(research, 'material', 'F02.png')]);
  await fs.writeFile(join(research, 'guion.md'), '| # | escena | t (s) | dur | fuente | narración |\n|---|---|---|---|---|---|\n| 1 | E1 | 0 | 1,00 | rodaje-persona | «Primera toma.» |\n| 2 | E2 | 1,00 | 1,00 | generado-ia | «Segunda toma.» |\n');
  await fs.writeFile(join(research, 'material', 'indice.md'), '| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| T01_a.mov | rodaje | T01 | 1 | rojo y verde |\n| F02.png | plano IA | F02 | 2 | azul |\n');
  await fs.writeFile(join(research, 'sonido', 'plan.json'), JSON.stringify({musica: {usar: false, motivo: 'sin pista en la prueba'}}));
});
after(async () => { if (temporary) await fs.rm(temporary, {recursive: true, force: true}); });

const cuerpo = {projectId: 'montaje-edicion', title: 'Material', format: 'horizontal', style: 'compositor', estiloUsuarioId: 'cine-director'};

test('a chat change on a delivered montage edits it, keeps the other in-points and re-renders only the changed shots', async () => {
  let tramos = 0, ediciones = 0;
  const elegirTramos = async ({researchPath, pedido}) => {
    tramos++;
    await fs.writeFile(join(researchPath, pedido.destino), JSON.stringify({planos: [{numero: 1, desde: 0.2}]}));
  };
  const editarMontaje = async ({researchPath, pedido}) => {
    ediciones++;
    assert.deepEqual(pedido.notas, ['quita la música, corta el final y el plano 1 cuando me paro']);
    assert.ok(pedido.palabras.length > 0, 'the editor gets the words of the voice with their times');
    assert.equal(pedido.planos[0].desde, 0.2);
    await fs.writeFile(join(researchPath, pedido.destino), JSON.stringify({planos: [{numero: 1, desde: 1.6}], musica: 'quitar', fin: 1.8, resumen: 'ok'}));
  };
  const api = connect({elegirTramos, editarMontaje});
  const prepared = await api('/api/video/projects/prepare', {...cuerpo, audioPath, researchPath: research});
  assert.equal(prepared.statusCode, 200, prepared.value?.error);
  const primero = fin(await api('/api/video/projects/:id/render', {}, {id: 'montaje-edicion'}));
  assert.equal(primero?.type, 'done', primero?.message);
  assert.equal(primero.planosReutilizados, 0);
  assert.ok(primero.sonido.efectos > 0, 'the real scene change of the cut still earns its air pass');

  const editado = await api('/api/video/projects/prepare', {...cuerpo, audioPath, researchPath: research, regenerate: true, steeredNotes: ['quita la música, corta el final y el plano 1 cuando me paro']});
  assert.equal(editado.statusCode, 200, editado.value?.error);
  assert.equal(ediciones, 1);
  assert.equal(tramos, 1, 'the director does not pick every in-point again');
  assert.equal(editado.value.manifest.planos[0].desde, 1.6);
  assert.equal(editado.value.manifest.fin, 1.8);
  const plan = JSON.parse(await fs.readFile(join(research, 'sonido', 'plan.json'), 'utf8'));
  assert.equal(plan.musica.usar, false);

  const segundo = fin(await api('/api/video/projects/:id/render', {}, {id: 'montaje-edicion'}));
  assert.equal(segundo?.type, 'done', segundo?.message);
  assert.ok(Math.abs(segundo.duration - 1.8) < 0.15, `ends where asked (${segundo.duration})`);
  assert.equal(segundo.planosReutilizados, 0, 'both shots changed: shot 1 moved, shot 2 was cut');
  const {stdout} = await exec(ffmpeg, ['-v', 'error', '-ss', '0.4', '-i', segundo.videoPath, '-frames:v', '1', '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], {encoding: 'buffer'});
  const [r, g] = [...stdout];
  assert.ok(g > r, `shot 1 now shows the green part (${r},${g})`);

  await fs.writeFile(join(research, 'sonido', 'eventos.json'), '[]');
  const tercero = fin(await api('/api/video/projects/:id/render', {}, {id: 'montaje-edicion'}));
  assert.equal(tercero.planosReutilizados, 2, 'an unchanged render reuses every shot');
  assert.equal(tercero.sonido.efectos, 0, 'an explicit empty cue sheet means silence');
  await fs.rm(join(research, 'sonido', 'eventos.json'));
});

test('an edit that changes nothing is reported instead of re-rendering the same video', async () => {
  const editarMontaje = async ({researchPath, pedido}) => {
    await fs.writeFile(join(researchPath, pedido.destino), JSON.stringify({planos: [], musica: 'mantener', fin: null, noPuedo: ['no hay otra toma de la silla']}));
  };
  const api = connect({editarMontaje});
  const r = await api('/api/video/projects/prepare', {...cuerpo, audioPath, researchPath: research, regenerate: true, steeredNotes: ['algo imposible']});
  assert.equal(r.statusCode, 422);
  assert.match(r.value.error, /No apliqué ningún cambio/);
  assert.match(r.value.error, /no hay otra toma de la silla/);
});

test('cutting and trimming requests on a delivered video are routed to the video editor', async () => {
  process.env.TRAMA_NO_LISTEN = '1';
  const {clasificarIntencionDirector} = await import('../server.mjs');
  const entregado = {hasIdea: true, hasGuion: true, hasVoz: true, hasVideo: true, videoPreparado: true, etapaActual: 'entrega', style: 'compositor', checkpointFlow: true};
  const pedido = 'Ok me gusto, pero no me gusto la musica de fondo, es horrible no va con el video y en la ultima escena dejalo hasta donde dice trama studio, lo demas cortalo, y la escena anterior deberia aparecer es cuando me paro de la silla, no la cara';
  const r = clasificarIntencionDirector(pedido, entregado);
  assert.equal(r.intent, 'editar_video');
  assert.equal(r.directorAction?.visualNote, pedido);
  assert.equal(clasificarIntencionDirector('recorta el final del video', entregado).intent, 'editar_video');
});

test('a null ending keeps all shots; an invalid cue sheet cannot replace the delivered video', async () => {
  await fs.writeFile(join(research, 'material', 'montaje.json'), JSON.stringify({planos: [{numero: 1, desde: 0.2}], fin: null}));
  const api = connect({elegirTramos: async ({researchPath, pedido}) => {
    await fs.writeFile(join(researchPath, pedido.destino), JSON.stringify({planos: [{numero: 1, desde: 0.2}], fin: null}));
  }});
  const r = await api('/api/video/projects/prepare', {...cuerpo, projectId: 'null-ending', audioPath, researchPath: research});
  assert.equal(r.statusCode, 200);
  assert.equal(r.value.manifest.planos.length, 2);
  assert.ok(!('fin' in r.value.manifest));
  const delivered = join(research, 'out', 'video.mp4');
  const before = await fs.readFile(delivered);
  await fs.writeFile(join(research, 'sonido', 'eventos.json'), 'null');
  const rendered = fin(await api('/api/video/projects/:id/render', {}, {id: 'null-ending'}));
  assert.equal(rendered?.type, 'error');
  assert.match(rendered.message, /dirección sonora/i);
  assert.deepEqual(await fs.readFile(delivered), before);
});

test('quick edit on a mixed project works on the montage timeline: voice shifted past the scene shot and scene words', async () => {
  const dir = await fs.mkdtemp(join(temporary, 'mixto-'));
  await fs.mkdir(join(dir, 'material'), {recursive: true});
  await fs.mkdir(join(dir, 'sonido'), {recursive: true});
  await fs.writeFile(join(dir, 'sonido', 'plan.json'), JSON.stringify({musica: {usar: false, motivo: 'sin pista'}}));
  await fs.copyFile(join(research, 'material', 'T01_a.mov'), join(dir, 'material', 'T01_a.mov'));
  await exec(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=green:s=320x240:d=3:r=25', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-shortest', '-pix_fmt', 'yuv420p', '-c:a', 'aac', join(dir, 'material', 'ESC.mov')]);
  await fs.writeFile(join(dir, 'material', 'indice.md'), '| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|\n| T01_a.mov | rodaje | T01 | 1, 3 | rojo |\n| ESC.mov | rodaje | E | 2 | escena |\n');
  await fs.writeFile(join(dir, 'guion.md'), '| # | escena | t (s) | dur | fuente | narración | audio |\n|---|---|---|---|---|---|---|\n| 1 | E1 | 0 | 1,00 | rodaje-persona | «Primera toma.» | off |\n| 2 | E1 | 1,00 | 1,00 | rodaje-persona | «Hola mundo» | escena |\n| 3 | E2 | 2,00 | 1,00 | rodaje-persona | «Segunda toma.» | off |\n');
  const voz = join(temporary, 'voz-mixta.wav');
  await exec(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=2.4', '-c:a', 'pcm_s16le', voz]);
  const words = [{text: 'Primera', start: 0.1, end: 0.5}, {text: 'toma.', start: 0.5, end: 0.9}, {text: 'Segunda', start: 1.2, end: 1.6}, {text: 'toma.', start: 1.6, end: 1.9}];
  let pedido = null;
  const editarMontaje = async ({researchPath, pedido: p}) => {
    pedido = p;
    await fs.writeFile(join(researchPath, p.destino), JSON.stringify({planos: [{numero: 1, desde: 0.3}]}));
  };
  const api = connect({transcribe: async (ruta) => (/escena-2/.test(ruta) ? [{text: 'Hola', start: 0.1, end: 0.4}, {text: 'mundo', start: 0.4, end: 0.9}] : words), editarMontaje});
  const body = {...cuerpo, projectId: 'montaje-edicion-mixto', audioPath: voz, researchPath: dir};
  const prepared = await api('/api/video/projects/prepare', body);
  assert.equal(prepared.statusCode, 200, prepared.value?.error);
  const rendered = fin(await api('/api/video/projects/:id/render', {}, {id: 'montaje-edicion-mixto'}));
  assert.equal(rendered?.type, 'done', rendered?.message);
  const editado = await api('/api/video/projects/prepare', {...body, regenerate: true, steeredNotes: ['mueve el plano 1']});
  assert.equal(editado.statusCode, 200, editado.value?.error);
  assert.ok(pedido, 'the editor was asked');
  assert.ok(Math.abs(pedido.duracionVoz - 3.4) < 0.05, `editor sees the montage length (${pedido.duracionVoz})`);
  const t = (texto) => pedido.palabras.find((w) => w.texto === texto);
  assert.ok(t('Hola') && Math.abs(t('Hola').inicio - (pedido.planos[1].inicio + 0.1)) < 0.05, 'scene words sit in their shot');
  assert.ok(t('Segunda').inicio >= pedido.planos[1].inicio + pedido.planos[1].duracion - 0.01, 'voice words after the scene are shifted past it');
  assert.ok(Math.abs(pedido.planos[2].inicio - 2.2) < 0.1);
});

test('an edit can only switch to a track of the project, and says so when it is already playing or missing', () => {
  const base = {montaje: {}, planos, duracionVoz: 2.4, pistas: ['mia.wav', 'otra.mp3']};
  const cambio = aplicarEdicion({...base, edicion: {musica: 'cambiar', pista: 'mia.wav'}, musicaActiva: true, pistaActual: 'sonido/musica/auto.mp3'});
  assert.equal(cambio.ponerMusica, 'mia.wav');
  assert.equal(cambio.quitarMusica, false);
  assert.equal(cambio.cambios.length, 1);
  const silencio = aplicarEdicion({...base, edicion: {musica: 'cambiar', pista: 'mia.wav'}, musicaActiva: false, pistaActual: 'sonido/musica/mia.wav'});
  assert.equal(silencio.ponerMusica, 'mia.wav', 'a removed track can come back');
  const igual = aplicarEdicion({...base, edicion: {musica: 'cambiar', pista: 'mia.wav'}, musicaActiva: true, pistaActual: 'sonido/musica/mia.wav'});
  assert.equal(igual.ponerMusica, null);
  assert.deepEqual(igual.cambios, []);
  assert.match(igual.avisos.join(), /ya suena/);
  const ajena = aplicarEdicion({...base, edicion: {musica: 'cambiar', pista: '../../fuera.wav'}, musicaActiva: true});
  assert.equal(ajena.ponerMusica, null);
  assert.deepEqual(ajena.cambios, []);
  assert.match(ajena.avisos.join(), /no está en sonido\/musica/);
});

test('the chat can switch the music of a delivered montage to a track of the project; an unreadable one changes nothing', async () => {
  const carpeta = join(research, 'sonido', 'musica');
  const archivoPlan = join(research, 'sonido', 'plan.json');
  await fs.mkdir(carpeta, {recursive: true});
  await exec(ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=6', join(carpeta, 'mia.wav')]);
  await fs.writeFile(join(carpeta, 'rota.wav'), 'not audio');
  const efectos = {aire: {archivo: 'sonido/aire.wav'}};
  await fs.writeFile(archivoPlan, JSON.stringify({estilo: 'cine-director', musica: {usar: true, motivo: 'auto', archivo: 'sonido/musica/auto.mp3', titulo: 'Auto', autor: 'Someone', licencia: 'CC'}, efectos}));
  let pista = 'rota.wav';
  const editarMontaje = async ({researchPath, pedido}) => {
    assert.deepEqual([...pedido.musica.pistas].sort(), ['mia.wav', 'rota.wav']);
    await fs.writeFile(join(researchPath, pedido.destino), JSON.stringify({planos: [], musica: 'cambiar', pista}));
  };
  const api = connect({editarMontaje});
  const cambiar = () => api('/api/video/projects/prepare', {...cuerpo, audioPath, researchPath: research, regenerate: true, steeredNotes: ['pon mi canción']});
  const antes = await fs.readFile(archivoPlan, 'utf8');
  const mala = await cambiar();
  assert.equal(mala.statusCode, 422);
  assert.match(mala.value.error, /No apliqué ningún cambio.*rota\.wav/);
  assert.equal(await fs.readFile(archivoPlan, 'utf8'), antes);
  pista = 'mia.wav';
  const buena = await cambiar();
  assert.equal(buena.statusCode, 200, buena.value?.error);
  const plan = JSON.parse(await fs.readFile(archivoPlan, 'utf8'));
  assert.equal(plan.musica.usar, true);
  assert.equal(plan.musica.archivo, join('sonido', 'musica', 'mia.wav'));
  assert.equal(plan.musica.titulo, 'mia');
  assert.equal(plan.musica.autor, null, 'the credits of the previous track do not stay');
  assert.deepEqual(plan.efectos, efectos);
});

test('a project with its own track and no sound plan uses it and never searches another', async () => {
  const carpeta = join(research, 'sonido', 'musica');
  await fs.rm(carpeta, {recursive: true, force: true});
  await fs.mkdir(carpeta, {recursive: true});
  await exec(ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=6', join(carpeta, 'mia.wav')]);
  await fs.rm(join(research, 'sonido', 'plan.json'), {force: true});
  let busquedas = 0;
  const api = connect({elegirMusica: async () => { busquedas++; throw new Error('must not search'); }});
  const r = await api('/api/video/projects/prepare', {...cuerpo, projectId: 'con-pista', audioPath, researchPath: research});
  assert.equal(r.statusCode, 200, r.value?.error);
  assert.equal(busquedas, 0);
  const plan = JSON.parse(await fs.readFile(join(research, 'sonido', 'plan.json'), 'utf8'));
  assert.equal(plan.musica.archivo, join('sonido', 'musica', 'mia.wav'));

  await fs.rm(carpeta, {recursive: true});
  await fs.rm(join(research, 'sonido', 'plan.json'));
  await api('/api/video/projects/prepare', {...cuerpo, projectId: 'sin-pista', audioPath, researchPath: research});
  assert.equal(busquedas, 1, 'without a track the library is still searched');
});
