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
import {authorVisuals} from '../resources/motor/autor-visual.mjs';

const exec = promisify(execFile);
const runtime = resolve('resources/video-runtime');
let temporary, workspace, audioPath, imagePath, api;

function connect(root = workspace, extra = {}) {
  const routes = new Map();
  const app = Object.fromEntries(['get','post','put'].map(method => [method, (path, fn) => routes.set(`${method} ${path}`, fn)]));
  registrarProduccion(app, {workspaceRoot: () => root, runtimeRoot: () => runtime, transcribe: async()=>{throw new Error('Fixture sinusoidal sin habla');}, ...extra});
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
  projectId: id, title: 'Proyecto de prueba', format: 'horizontal', style: 'libre', audioPath,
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
  assert.equal(first.statusCode, 200, first.value?.error);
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

test('regeneration keeps scene IDs and reuses IDs from an existing visual plan', async () => {
  const first = await prepare('stable-scene-ids');
  assert.equal(first.statusCode, 200);
  const scene = first.value.manifest.scenes[0];
  const plan = {[scene.id]: {sceneTitle: scene.title}};
  await fs.writeFile(join(first.value.projectDir, 'plan-visual.json'), JSON.stringify(plan));
  const second = await prepare('stable-scene-ids', {regenerate: true});
  assert.equal(second.statusCode, 200, second.value?.error);
  assert.equal(second.value.manifest.scenes[0].id, scene.id);
});

test('prepare stream forwards authoring tools before preparation finishes', async () => {
  const routes = new Map();
  let started;
  const authoringStarted = new Promise(resolve => { started = resolve; });
  let release;
  const waitForRelease = new Promise(resolve => { release = resolve; });
  const app = Object.fromEntries(['get','post','put'].map(method => [method,(path,handler)=>routes.set(`${method} ${path}`,handler)]));
  registrarProduccion(app, {
    workspaceRoot:()=>workspace,
    runtimeRoot:()=>runtime,
    transcribe:async()=>[],
    generateVisuals:async({onEvent})=>{
      onEvent({type:'tool_start',tool:{id:'file-read',name:'Read',target:'src/Escenarios.tsx'}});
      started();
      await waitForRelease;
      onEvent({type:'tool_complete',toolId:'file-read',output:'Archivo leído'});
    }
  });
  const res = new EventEmitter();
  Object.assign(res,{
    headersSent:false,writableEnded:false,lines:[],
    setHeader(){},flushHeaders(){this.headersSent=true;},
    write(line){this.lines.push(line);return true;},
    end(){this.writableEnded=true;},
    status(value){this.statusCode=value;return this;},
    json(value){this.value=value;this.writableEnded=true;return this;}
  });
  const pending = routes.get('post /api/video/projects/prepare-stream')({body:{
    projectId:'streamed-project',title:'Prueba de eventos',style:'libre',audioPath,
    guionEscenas:[{nombre:'Escena',locucion:'Esta es la voz.'}]
  }},res);
  await authoringStarted;
  assert.ok(res.lines.some(line=>line.includes('"file-read"')));
  assert.ok(!res.lines.some(line=>line.includes('"type":"done"')));
  release();
  await pending;
  assert.ok(res.lines.some(line=>line.includes('"type":"done"')));
});

test('a free-style project is stored as libre, not under a removed style', async () => {
  const prepared = await prepare('libre-project');
  assert.equal(prepared.value.manifest.style, 'libre');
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

test('a better-sounding voice of the same length replaces the audio and keeps the approved scenes', async () => {
  const prepared = await prepare('voice-only-project');
  const before = prepared.value.manifest;
  const mejor = join(temporary, 'voz-mejor.wav');
  const bytes = await fs.readFile(audioPath);
  bytes[bytes.length - 1] ^= 1; // same duration, other content
  await fs.writeFile(mejor, bytes);
  const escenarios = join(prepared.value.projectDir, 'src', 'Escenarios.tsx');
  await fs.appendFile(escenarios, '\n// authored\n');
  const r = await prepare('voice-only-project', {audioPath: mejor, regenerate: true, soloVoz: true});
  assert.equal(r.statusCode, 200, r.value?.error);
  assert.equal(r.value.manifest.revision, before.revision + 1);
  assert.deepEqual(r.value.manifest.scenes, before.scenes);
  assert.notEqual(r.value.manifest.audio.sha256, before.audio.sha256);
  assert.deepEqual(await fs.readFile(join(r.value.projectDir, 'public', r.value.manifest.audio.path)), bytes);
  assert.match(await fs.readFile(escenarios, 'utf8'), /authored/);
  assert.equal((await prepare('voice-only-project', {audioPath: mejor})).statusCode, 200);
});

test('same project ID remains independent across workspaces and reloads after server restart', async () => {
  const otherWorkspace = join(temporary, 'second-workspace');
  const first = await prepare('workspace-project');
  const second = await prepare('workspace-project', {workspace: otherWorkspace, title: 'Otro espacio'});
  assert.equal(first.statusCode, 200, first.value?.error);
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
  const statPlan = heuristicPlan(statScene, 1, 3, 'libre');
  assert.equal(statPlan.layout, 'cifra');
  assert.equal(statPlan.stat.value, '85%');

  const quoteScene = {title: 'Declaración', text: 'Como dijo el director: «El futuro del video es programático».', visual: ''};
  const quotePlan = heuristicPlan(quoteScene, 2, 3, 'libre');
  assert.equal(quotePlan.layout, 'cita');
  assert.equal(quotePlan.quote, 'El futuro del video es programático');

  const listScene = {title: 'Pilares', text: 'Contamos con tres áreas clave: Guion, Locución y Montaje.', visual: ''};
  const listPlan = heuristicPlan(listScene, 1, 3, 'libre');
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
  assert.equal(enriched[0].model3d?.type, 'generated', 'La escena requiere un modelo 3D específico');
  assert.equal(enriched[0].model3d?.elemento, 'Avance de Apple');
  assert.ok(enriched[1].model3d, 'Debe configurar model3d en escenas explicativas');
});


test('prepare preserves collected media, visual instructions, pose and explicit geometry without a character', async () => {
 const scene={nombre:'Recurso aprobado',locucion:'Esta es la imagen aprobada.',direccionVisual:'Mostrar la imagen del laboratorio.',media:{path:imagePath,type:'image'},pose:'lupa',elemento3D:'laboratorio',model3d:{type:'mesh',path:'laboratorio.glb'}};
 const prepared=await prepare('preserve-collected',{guionEscenas:[scene]});
 assert.equal(prepared.statusCode,200,prepared.value?.error);
 const saved=prepared.value.manifest.scenes[0];
 assert.equal(saved.pose,'lupa');assert.equal(saved.elemento3D,'laboratorio');
 assert.deepEqual(saved.model3d,scene.model3d);
 assert.deepEqual(await fs.readFile(join(prepared.value.projectDir,'public',saved.media.path)),await fs.readFile(imagePath));
 assert.match(prepared.value.manifest.production.alignmentWarning,/sin habla/);
});

test('research snapshots are project-specific and reject another script', async () => {
 const research=join(temporary,'research');
 await fs.mkdir(join(research,'guiones'),{recursive:true});
 await fs.mkdir(join(research,'fuentes'),{recursive:true});
 const scenes=[{nombre:'Investigación',locucion:'La investigación corresponde a este episodio.'}];
 await fs.writeFile(join(research,'guiones/segments.json'),JSON.stringify(scenes));
 await fs.writeFile(join(research,'fuentes/dossier.md'),'Fuente conservada');
 const prepared=await prepare('research-snapshot',{researchPath:research,guionEscenas:scenes});
 assert.equal(prepared.statusCode,200,prepared.value?.error);
 const artifact=prepared.value.manifest.inputs.find(x=>x.source.endsWith('dossier.md'));
 assert.ok(artifact.sha256);assert.equal(await fs.readFile(join(prepared.value.projectDir,artifact.path),'utf8'),'Fuente conservada');
 const wrong=await prepare('wrong-research',{researchPath:research});
 assert.equal(wrong.value.success,false);assert.match(wrong.value.error,/otro guion/);
});

test('research validation uses the root technical script instead of empty or stale segments', async () => {
 const research=join(temporary,'technical-research');
 await fs.mkdir(join(research,'guiones'),{recursive:true});
 await fs.mkdir(join(research,'fuentes'),{recursive:true});
 await fs.writeFile(join(research,'guion.md'),'# Technical script\n\n| Plano | Narración | Duración |\n| --- | --- | --- |\n| 1 | «La investigación corresponde a este episodio.» | 1 s |\n');
 await fs.writeFile(join(research,'fuentes/dossier.md'),'Preserved source');
 const scenes=[{locucion:'La investigación corresponde a este episodio.'}];
 const oldScenes=[{locucion:'Este es el guion anterior.'}];
 for (const [label,segments] of [['empty',[]],['stale',oldScenes]]) {
  await fs.writeFile(join(research,'guiones/segments.json'),JSON.stringify(segments));
  const prepared=await prepare(`technical-${label}`,{researchPath:research,guionEscenas:scenes});
  assert.equal(prepared.statusCode,200,prepared.value?.error);
  const artifact=prepared.value.manifest.inputs.find(x=>x.source.endsWith('dossier.md'));
  assert.ok(artifact.sha256);
  assert.equal(await fs.readFile(join(prepared.value.projectDir,artifact.path),'utf8'),'Preserved source');
  // The app may hold an older draft than the director's root script: the root script wins.
  const stale=await prepare(`technical-stale-app-${label}`,{researchPath:research,guionEscenas:oldScenes});
  assert.equal(stale.statusCode,200,stale.value?.error);
  assert.deepEqual(stale.value.manifest.scenes.map(s=>s.text),['La investigación corresponde a este episodio.']);
 }
});

test('a transcript from another script stops production instead of hiding the mismatch', async () => {
 const api=registrarProduccion({get(){},post(){},put(){}},{workspaceRoot:()=>workspace,runtimeRoot:()=>runtime,transcribe:async()=>[{text:'incompatible',start:0,end:.8}]});
 await assert.rejects(()=>api.prepare({projectId:'mismatch',audioPath,guionEscenas:[{locucion:'Texto aprobado completamente distinto.'}]}),/coincide/);
});

test('failed authoring is not reused as a completed composition', async () => {
 const api=registrarProduccion({get(){},post(){},put(){}},{workspaceRoot:()=>workspace,runtimeRoot:()=>runtime,transcribe:async()=>[],generateVisuals:async()=>{throw new Error('Autoría incompleta');}});
 const body={projectId:'failed-author',audioPath,guionEscenas:[{locucion:'El escenario que se debe construir.'}]};
 await assert.rejects(()=>api.prepare(body),/Autoría incompleta/);
 await assert.rejects(()=>api.prepare(body),/incompleta/);
});

test('a retry reuses the transcription of the same approved voice', async () => {
 let calls=0;
 const words=[{text:'Una',start:0,end:.2},{text:'voz',start:.2,end:.5},{text:'medida.',start:.5,end:.9}];
 const api=registrarProduccion({get(){},post(){},put(){}},{workspaceRoot:()=>workspace,runtimeRoot:()=>runtime,transcribe:async()=>{calls++;return words;},generateVisuals:async()=>{throw new Error('Autoría cortada');}});
 const body={projectId:'retry-transcript',audioPath,guionEscenas:[{locucion:'Una voz medida.'}]};
 await assert.rejects(()=>api.prepare(body),/cortada/);
 await assert.rejects(()=>api.prepare(body),/cortada/);
 assert.equal(calls,1);
});

test('el manifest persiste el estilo del creador y lo conserva al regenerar', async () => {
  const first = await prepare('estilo-usuario-project', {estiloUsuarioId: 'cine-noir', camposEstilo: {'intensidad-cortes': 'frenetica'}});
  assert.equal(first.statusCode, 200, first.value?.error);
  assert.deepEqual(first.value.manifest.estiloUsuario, {id: 'cine-noir', campos: {'intensidad-cortes': 'frenetica'}});
  const sinEstilo = await prepare('estilo-usuario-project', {regenerate: true});
  assert.equal(sinEstilo.statusCode, 200, sinEstilo.value?.error);
  assert.deepEqual(sinEstilo.value.manifest.estiloUsuario, {id: 'cine-noir', campos: {'intensidad-cortes': 'frenetica'}});
  const otro = await prepare('estilo-usuario-project', {regenerate: true, estiloUsuarioId: 'otro', camposEstilo: {}});
  assert.deepEqual(otro.value.manifest.estiloUsuario, {id: 'otro', campos: {}});
});

test('un proyecto sin estilo del creador no escribe estiloUsuario y los manifests viejos siguen legibles', async () => {
  const res = await prepare('estilo-nativo-project');
  assert.equal(res.statusCode, 200);
  assert.equal('estiloUsuario' in res.value.manifest, false);
  const loaded = await api('get', '/api/video/projects/:id', {}, {id: 'estilo-nativo-project'});
  assert.equal(loaded.statusCode, 200);
});

test('prepare toma el estilo del estado del proyecto cuando la petición no lo trae', async () => {
  const estado = {'estado-project': {id: 'del-estado', campos: {tono: 'serio'}}};
  const conEstado = connect(workspace, {estiloDeProyecto: id => estado[id] || null});
  const body = {projectId: 'estado-project', title: 'Estado', format: 'horizontal', style: 'libre', audioPath, guionEscenas: [{nombre: 'Escena', locucion: 'Esta voz corresponde a la escena.'}]};
  const res = await conEstado('post', '/api/video/projects/prepare', body);
  assert.deepEqual(res.value.manifest.estiloUsuario, {id: 'del-estado', campos: {tono: 'serio'}});
  const propio = await conEstado('post', '/api/video/projects/prepare', {...body, regenerate: true, estiloUsuarioId: 'pedido', camposEstilo: {a: 1}});
  assert.deepEqual(propio.value.manifest.estiloUsuario, {id: 'pedido', campos: {a: 1}});
});

async function promptDeAutoria(estiloSeccion) {
  const dir = await fs.mkdtemp(join(temporary, 'autoria-'));
  for (const file of ['manifest.json','src/index.tsx','src/world.tsx','src/cinematografia.mjs','src/encuadre-escena.mjs','src/coreografia.tsx','src/fondos-kit.tsx','src/fondos-catalogo.mjs']) {
    await fs.mkdir(join(dir, file, '..'), {recursive: true});
    await fs.writeFile(join(dir, file), '{}');
  }
  const prompts = [];
  const manifest = {fps: 30, scenes: [{id: 's1', title: 'Uno', duration: 1, model3d: true}], words: []};
  await authorVisuals({dir, manifest, body: {}, estiloSeccion, run: async ({prompt}) => { prompts.push(prompt); throw new Error('detenido-por-la-prueba'); }}).catch(error => assert.match(error.message, /detenido-por-la-prueba/));
  return prompts[0];
}

test('authorVisuals empieza con la sección del estilo cuando se la dan y no cambia sin ella', async () => {
  const seccion = '\n\nESTILO DEL CREADOR (PRIORIDAD): «Cine Noir»\nControles: intensidad frenetica\n';
  const con = await promptDeAutoria(seccion);
  assert.ok(con.startsWith('ESTILO DEL CREADOR (PRIORIDAD): «Cine Noir»'), con.slice(0, 80));
  assert.ok(con.indexOf('Cine Noir') < con.indexOf('Construye los escenarios REALES'));
  assert.match(con, /REGLAS DURAS DEL MOTOR/);
  const sin = await promptDeAutoria('');
  const sinArg = await promptDeAutoria(undefined);
  assert.ok(sin.startsWith('Construye los escenarios REALES'));
  assert.equal(sin.replace(/autoria-[^/\s]+/g, 'D'), sinArg.replace(/autoria-[^/\s]+/g, 'D'));
  assert.equal(con.replace(/autoria-[^/\s]+/g, 'D').endsWith(sin.replace(/autoria-[^/\s]+/g, 'D')), true);
});

test('authorVisuals carries the ponytail and autoria-eficiente efficiency rules', async () => {
  const prompt = await promptDeAutoria('');
  assert.match(prompt, /TRABAJO EFICIENTE \(skill autoria-eficiente/);
  assert.match(prompt, /PONYTAIL/);
  assert.match(prompt, /Never cut/);
});

// ── Planificación de escenas (T13): el planificador corre antes de la autoría visual y solo con estilo del creador ──
const cuerpoConModelo3d = (id, extra = {}) => ({
  projectId: id, title: 'Plan', format: 'horizontal', style: 'libre', audioPath,
  guionEscenas: [{nombre: 'Escena', locucion: 'Esta voz corresponde a la escena.', model3d: {type: 'mesh', path: 'x.glb'}}],
  ...extra
});

test('Remotion: con estilo del creador el planificador corre antes de generateVisuals y la autoría recibe los planes', async () => {
  const orden = [];
  let planesVistos;
  let manifestPlanificado;
  const conPlanes = connect(workspace, {
    planificar: async ({manifest, dirProyecto}) => { orden.push('planificar'); manifestPlanificado = manifest; return {dirPlanes: join(dirProyecto, 'planes'), total: 1, ok: 1, reutilizadas: 0, fallidas: []}; },
    generateVisuals: async ({planes}) => { orden.push('generateVisuals'); planesVistos = planes; }
  });
  const res = await conPlanes('post', '/api/video/projects/prepare', cuerpoConModelo3d('plan-remotion', {estiloUsuarioId: 'cine-noir', camposEstilo: {}}));
  assert.equal(res.statusCode, 200, res.value?.error);
  assert.deepEqual(orden, ['planificar', 'generateVisuals']);
  assert.equal(manifestPlanificado.scenes.length, 1);
  assert.equal(manifestPlanificado.estiloUsuario.id, 'cine-noir');
  assert.equal(planesVistos.dirPlanes, join(res.value.projectDir, 'planes'));
});

test('Remotion: un estilo nativo o sin escenas 3D nunca llama al planificador', async () => {
  let llamadas = 0;
  const conPlanes = connect(workspace, {planificar: async () => { llamadas++; return null; }, generateVisuals: async () => {}});
  assert.equal((await conPlanes('post', '/api/video/projects/prepare', cuerpoConModelo3d('plan-nativo'))).statusCode, 200);
  const sinModelo = {projectId: 'plan-sin-3d', title: 'Plan', format: 'horizontal', style: 'libre', audioPath, estiloUsuarioId: 'cine-noir', guionEscenas: [{nombre: 'Escena', locucion: 'Esta voz corresponde a la escena.'}]};
  assert.equal((await conPlanes('post', '/api/video/projects/prepare', sinModelo)).statusCode, 200);
  assert.equal(llamadas, 0);
});

test('Remotion: si el planificador falla la produccion sigue y la autoría no recibe planes', async () => {
  let planesVistos = 'sin-llamar';
  const conPlanes = connect(workspace, {
    planificar: async () => { throw new Error('IA caida'); },
    generateVisuals: async ({planes}) => { planesVistos = planes; }
  });
  const res = await conPlanes('post', '/api/video/projects/prepare', cuerpoConModelo3d('plan-falla', {estiloUsuarioId: 'cine-noir'}));
  assert.equal(res.statusCode, 200, res.value?.error);
  assert.equal(planesVistos ?? null, null);
  assert.equal(res.value.manifest.production.status, 'ready');
});

test('authorVisuals incluye la ruta de los planes cuando el estilo trae la sección de planes', async () => {
  const {seccionPlanEscenas} = await import('../resources/motor/plan-escenas/integracion.mjs');
  const prompt = await promptDeAutoria(`\n\nESTILO DEL CREADOR: «Cine Noir»\n${seccionPlanEscenas('/proyecto/planes')}`);
  assert.match(prompt, /[\\/]proyecto[\\/]planes[\\/]indice\.json/);
  assert.match(prompt, /escena-NN\.json/);
});
