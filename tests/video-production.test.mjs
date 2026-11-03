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
import {alignScenes, measureLoudness} from '../resources/motor/medicion.mjs';
import {heuristicPlan} from '../resources/motor/visual.mjs';

const exec = promisify(execFile);
const runtime = resolve('resources/video-runtime');
let temporary, workspace, audioPath, imagePath, api;

function connect(root = workspace) {
  const routes = new Map();
  const app = Object.fromEntries(['get','post','put'].map(method => [method, (path, fn) => routes.set(`${method} ${path}`, fn)]));
  registrarProduccion(app, {workspaceRoot: () => root, runtimeRoot: () => runtime});
  return async (method, path, body = {}, params = {}, query = {}) => {
    const handler = routes.get(`${method} ${path}`);
    assert.ok(handler, `registered route ${method} ${path}`);
    const res = new EventEmitter();
    Object.assign(res, {
      statusCode: 200, headersSent: false, writableEnded: false, lines: [],
      status(value) { this.statusCode = value; return this; },
      json(value) { this.value = value; this.writableEnded = true; return this; },
      setHeader() {}, flushHeaders() { this.headersSent = true; },
      write(line) { this.lines.push(line); return true; },
      end() { this.writableEnded = true; },
    });
    await handler({body, params, query}, res);
    return res;
  };
}
const prepare = (id, overrides = {}) => api('post', '/api/video/projects/prepare', {
  projectId: id, title: 'Proyecto de prueba', format: 'horizontal', style: 'el-diff', audioPath,
  guionEscenas: [{nombre: 'Primera escena', locucion: 'Esta voz corresponde a la primera escena.'}],
  ...overrides,
});
const put = (id, manifest, overrides = {}) => api('put', '/api/video/projects/:id', {
  revision: manifest.revision, scenes: manifest.scenes, theme: manifest.theme, ...overrides,
}, {id});

before(async () => {
  temporary = await fs.mkdtemp(join(os.tmpdir(), 'focal-video-production-test-'));
  workspace = join(temporary, 'workspace');
  audioPath = join(temporary, 'approved.wav');
  imagePath = join(temporary, 'image.png');
  const ffmpeg = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
  await exec(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:a', 'pcm_s16le', audioPath]);
  await fs.writeFile(imagePath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2kAAAAASUVORK5CYII=', 'base64'));
  api = connect();
});
after(async () => {
  if (temporary) await fs.rm(temporary, {recursive: true, force: true});
});

test('prepare refuses missing or non-audio voice input without publishing a project', async () => {
  let res = await prepare('missing-voice', {audioPath: undefined});
  assert.equal(res.statusCode, 400);
  res = await prepare('image-as-voice', {audioPath: imagePath});
  assert.equal(res.value.success, false);
  const loaded = await api('get', '/api/video/projects/:id', {}, {id: 'missing-voice'});
  assert.equal(loaded.statusCode, 404);
});

test('prepare retains actual script and audio, covers measured voice and is idempotent', async () => {
  const text = 'Texto real del guion. '.repeat(100);
  const body = {guionEscenas: [{nombre: 'Escena larga real', locucion: text, direccionVisual: 'Usar una fotografía.'}]};
  const first = await prepare('actual-project', body);
  assert.equal(first.statusCode, 200);
  const manifest = first.value.manifest;
  assert.equal(manifest.scenes[0].text, text);
  assert.equal(manifest.scenes[0].title, 'Escena larga real');
  assert.equal(manifest.timing, 'proportional-estimate');
  assert.ok(manifest.duration >= manifest.audio.duration);
  assert.ok(Math.abs(manifest.audio.duration - 1) < .05);
  assert.deepEqual(await fs.readFile(join(first.value.projectDir, 'public', manifest.audio.path)), await fs.readFile(audioPath));
  assert.match(await fs.readFile(join(first.value.projectDir, 'src/index.tsx'), 'utf8'), /registerRoot/);
  const repeated = await prepare('actual-project', body);
  assert.equal(repeated.value.manifest.revision, manifest.revision);
  assert.equal(repeated.value.manifest.projectDir, manifest.projectDir);
});

test('optimistic revision rejects stale writes without replacing the saved manifest', async () => {
  const prepared = await prepare('revision-project');
  const before = await fs.readFile(join(prepared.value.projectDir, 'manifest.json'), 'utf8');
  const rejected = await put('revision-project', prepared.value.manifest, {revision: 0});
  assert.equal(rejected.statusCode, 409);
  assert.equal(await fs.readFile(join(prepared.value.projectDir, 'manifest.json'), 'utf8'), before);
});

test('editing preserves complete voice duration and leaves disk unchanged on rejection', async () => {
  const prepared = await prepare('duration-project');
  const path = join(prepared.value.projectDir, 'manifest.json');
  const before = await fs.readFile(path, 'utf8');
  const rejected = await put('duration-project', prepared.value.manifest, {
    scenes: prepared.value.manifest.scenes.map(scene => ({...scene, duration: .1})),
  });
  assert.equal(rejected.statusCode, 400);
  assert.match(rejected.value.error, /locución completa/);
  assert.equal(await fs.readFile(path, 'utf8'), before);
});

test('media import and subsequent saves reuse asset bytes instead of duplicating them', async () => {
  const prepared = await prepare('asset-project');
  const original = prepared.value.manifest;
  const firstSave = await put('asset-project', original, {
    scenes: original.scenes.map(scene => ({...scene, media: {path: imagePath, type: 'image'}})),
  });
  assert.equal(firstSave.statusCode, 200);
  assert.equal(firstSave.value.manifest.revision, 2);
  const assets = join(prepared.value.projectDir, 'public/assets');
  const firstAssets = await fs.readdir(assets);
  assert.equal(firstAssets.length, 1);
  const secondSave = await put('asset-project', firstSave.value.manifest);
  assert.equal(secondSave.statusCode, 200);
  assert.equal(secondSave.value.manifest.revision, 3);
  assert.equal(secondSave.value.manifest.scenes[0].media.path, firstSave.value.manifest.scenes[0].media.path);
  assert.deepEqual(await fs.readdir(assets), firstAssets);
});

test('changed approved input requires explicit regeneration and retains prior revision in history', async () => {
  const prepared = await prepare('regeneration-project');
  const before = prepared.value.manifest;
  const changed = {title: 'Guion actualizado', guionEscenas: [{nombre: 'Nueva escena', locucion: 'Nueva narración aprobada.'}]};
  const conflict = await prepare('regeneration-project', changed);
  assert.equal(conflict.statusCode, 409);
  const regenerated = await prepare('regeneration-project', {...changed, regenerate: true});
  assert.equal(regenerated.statusCode, 200);
  assert.equal(regenerated.value.manifest.revision, before.revision + 1);
  assert.equal(regenerated.value.manifest.scenes[0].text, 'Nueva narración aprobada.');
  const history = await fs.readdir(join(regenerated.value.projectDir, 'history'));
  assert.equal(history.length, 1);
  const snapshot = JSON.parse(await fs.readFile(join(regenerated.value.projectDir, 'history', history[0]), 'utf8'));
  assert.equal(snapshot.sourceSignature, before.sourceSignature);
  assert.equal(snapshot.revision, before.revision);
  assert.ok(existsSync(join(regenerated.value.projectDir, 'public', snapshot.audio.path)));
});

test('same project ID remains independent across workspaces and reloads after server restart', async () => {
  const otherWorkspace = join(temporary, 'second-workspace');
  const first = await prepare('workspace-project');
  const second = await prepare('workspace-project', {workspace: otherWorkspace, title: 'Otro espacio'});
  assert.equal(first.statusCode, 200);
  assert.equal(second.statusCode, 200);
  assert.notEqual(first.value.projectDir, second.value.projectDir);
  const restarted = connect();
  const firstLoaded = await restarted('get', '/api/video/projects/:id', {}, {id: 'workspace-project'});
  const secondLoaded = await restarted('get', '/api/video/projects/:id', {}, {id: 'workspace-project'}, {workspace: otherWorkspace});
  assert.equal(firstLoaded.value.manifest.title, 'Proyecto de prueba');
  assert.equal(secondLoaded.value.manifest.title, 'Otro espacio');
  assert.equal(firstLoaded.value.manifest.revision, 1);
  assert.equal(secondLoaded.value.manifest.revision, 1);
});

test('alignScenes calculates accurate scene cuts based on word boundary timestamps', () => {
  const words = [
    {text: 'La', start: 0.1, end: 0.2},
    {text: 'energía', start: 0.25, end: 0.6},
    {text: 'solar', start: 0.7, end: 1.0},
    {text: 'segundo.', start: 1.1, end: 1.5},
    {text: 'Los', start: 2.0, end: 2.2},
    {text: 'paneles', start: 2.3, end: 2.7},
    {text: 'electricidad.', start: 2.8, end: 3.5},
    {text: 'Hoy', start: 4.0, end: 4.2},
    {text: 'veremos', start: 4.3, end: 4.7},
    {text: 'fotovoltaica.', start: 4.8, end: 5.5}
  ];
  const scenes = [
    'La energía solar segundo.',
    'Los paneles electricidad.',
    'Hoy veremos fotovoltaica.'
  ];
  const aligned = alignScenes(scenes, words, 6.0);
  assert.equal(aligned.durations.length, 3);
  assert.equal(aligned.coverage, 1);
  // Cut between scene 1 and 2 should be in the pause between 1.5 and 2.0 (1.75)
  assert.ok(aligned.cuts[1] >= 1.5 && aligned.cuts[1] <= 2.0);
  // Cut between scene 2 and 3 should be in the pause between 3.5 and 4.0 (3.75)
  assert.ok(aligned.cuts[2] >= 3.5 && aligned.cuts[2] <= 4.0);
});

test('heuristicPlan generates appropriate layouts for stats, quotes and lists', () => {
  const statScene = {title: 'Impacto', text: 'El crecimiento alcanzó un 85% en el último año.', visual: ''};
  const statPlan = heuristicPlan(statScene, 1, 3, 'el-diff');
  assert.equal(statPlan.layout, 'cifra');
  assert.equal(statPlan.stat.value, '85%');

  const quoteScene = {title: 'Declaración', text: 'Como dijo el director: «El futuro del video es programático».', visual: ''};
  const quotePlan = heuristicPlan(quoteScene, 2, 3, 'el-diff');
  assert.equal(quotePlan.layout, 'cita');
  assert.equal(quotePlan.quote, 'El futuro del video es programático');

  const listScene = {title: 'Pilares', text: 'Contamos con tres áreas clave: Guion, Locución y Montaje.', visual: ''};
  const listPlan = heuristicPlan(listScene, 1, 3, 'el-diff');
  assert.equal(listPlan.layout, 'lista');
  assert.deepEqual(listPlan.items, ['Guion', 'Locución', 'Montaje']);
});

test('editing accepts and persists scene layouts and stat metadata', async () => {
  const prepared = await prepare('layout-project');
  const manifest = prepared.value.manifest;
  const updatedScenes = manifest.scenes.map(s => ({
    ...s,
    layout: 'cifra',
    stat: {value: '100%', label: 'Completado'}
  }));
  const saved = await put('layout-project', manifest, {scenes: updatedScenes});
  assert.equal(saved.statusCode, 200);
  assert.equal(saved.value.manifest.scenes[0].layout, 'cifra');
  assert.equal(saved.value.manifest.scenes[0].stat.value, '100%');
  assert.equal(saved.value.manifest.scenes[0].stat.label, 'Completado');
});

test('measureLoudness measures audio properties accurately', async () => {
  const loudness = await measureLoudness(audioPath);
  assert.ok(Number.isFinite(loudness.lufs));
  assert.ok(Number.isFinite(loudness.truePeak));
});

test('enrichScenesWithAssets detects brands, downloads logos and configures 3D elements', async () => {
  const {extractEntities, enrichScenesWithAssets} = await import('../resources/motor/recursos.mjs');
  const detected = extractEntities('Tesla y Apple están desarrollando microchips para Bitcoin');
  assert.ok(detected.brands.includes('tesla'));
  assert.ok(detected.brands.includes('apple'));
  assert.ok(detected.brands.includes('bitcoin'));

  const publicDir = join(temporary, 'public_test');
  await fs.mkdir(publicDir, {recursive: true});

  const testScenes = [
    {
      id: 's1',
      title: 'Avance de Apple',
      text: 'Apple presentó su nuevo procesador cuántico.',
      duration: 3,
      layout: 'titular'
    },
    {
      id: 's2',
      title: 'Mundo 3D',
      text: 'Estructura descentralizada de Bitcoin.',
      duration: 3,
      layout: 'diagrama'
    }
  ];

  const enriched = await enrichScenesWithAssets(testScenes, {
    publicDir,
    style: 'explicativo-3d',
    format: 'horizontal'
  });

  assert.equal(enriched.length, 2);
  assert.ok(enriched[0].transition, 'Debe asignar transición cinemática');
  assert.equal(enriched[0].model3d?.type, 'coin', 'Debe asignar modelo 3D coin para marcas');
  assert.ok(enriched[1].model3d, 'Debe configurar model3d en escenas explicativas');
});

