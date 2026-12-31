import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { registrarProduccion } from '../resources/motor/produccion.mjs';
import { buildEdicionFlujoPrompt } from '../resources/motor/flujo/prompt.mjs';
import { leerGuionDeDisco } from '../resources/motor/guion-en-disco.mjs';

// A delivered motion-flujo project: script, voice and final video already exist.
const entregado = {
  hasIdea: true, hasGuion: true, hasVoz: true, hasVideo: true, videoPreparado: true,
  etapaActual: 'entrega', style: 'motion-flujo', checkpointFlow: true, selectedVoice: 'Bity'
};

test('a change request on a delivered video edits the video instead of chatting', async () => {
  const { clasificarIntencionDirector } = await import('../server.mjs');
  for (const pedido of [
    'Ok pero te falto añadir a bity, por ende añadelo en cada escena porfavor',
    'ok, pero hazlo rehaz el video con bity',
    'Sumar a Bity como apoyo visual',
    'Reajustar y exportar el video con las guías',
    'añádele subtítulos',
    'agrégale subtítulos amarillos',
    'quítale los subtítulos'
  ]) {
    const r = clasificarIntencionDirector(pedido, entregado);
    assert.equal(r.intent, 'editar_video', pedido);
    assert.equal(r.directorAction?.type, 'prepare_video', pedido);
    assert.equal(r.directorAction?.regenerate, true, pedido);
    assert.equal(r.directorAction?.visualNote, pedido, pedido);
  }
});

test('existing routes on a delivered video keep their behavior', async () => {
  const { clasificarIntencionDirector } = await import('../server.mjs');
  assert.equal(clasificarIntencionDirector('Dame la descripción para TikTok', entregado).intent, 'chat');
  assert.equal(clasificarIntencionDirector('¿qué opinas del gancho?', entregado).intent, 'chat');
  assert.equal(clasificarIntencionDirector('exportar el video', entregado).intent, 'exportar_video');
  assert.equal(clasificarIntencionDirector('cambia la voz a Puck', entregado).intent, 'generar_voz');
  assert.equal(clasificarIntencionDirector('Cambia el hook de la escena 1 del guion', entregado).intent, 'editar_guion');
  assert.equal(clasificarIntencionDirector('volver a la voz', entregado).intent, 'ir_a_etapa');
});

test('a plain follow-up on a delivered video lets the AI act, a question stays read-only', async () => {
  const { clasificarIntencionDirector } = await import('../server.mjs');
  assert.equal(clasificarIntencionDirector('Solo en momentos clave', entregado).strictReadOnly, false);
  assert.equal(clasificarIntencionDirector('Dame hashtags para TikTok', entregado).strictReadOnly, true);
});

test('the follow-up chat prompt on a delivered video can re-edit it and carries the recent conversation', async () => {
  const { buildFollowUpChatPrompt } = await import('../server.mjs');
  const prompt = buildFollowUpChatPrompt({
    topic: 'En las esquinas como guía en cada atajo',
    style: 'motion-flujo',
    format: 'vertical',
    projectContext: { titulo: '3 atajos' },
    state: entregado,
    cwd: '/tmp/x',
    historial: [
      { sender: 'user', text: 'añade a Bity en cada escena' },
      { sender: 'agent', text: '¿Cómo prefieres que aparezca?' }
    ]
  });
  assert.match(prompt, /"type":"prepare_video","regenerate":true,"visualNote"/);
  assert.match(prompt, /NO le pidas que elija/);
  assert.match(prompt, /añade a Bity en cada escena/);
  assert.match(prompt, /¿Cómo prefieres que aparezca\?/);
});

test('re-preparing a motion-flujo video with a visual note edits the score first', async () => {
  const llamadas = [];
  const api = registrarProduccion({ get() {}, post() {}, put() {} }, {
    workspaceRoot: () => '/tmp/trama-edicion-inexistente',
    runtimeRoot: () => '/tmp',
    transcribe: async () => [],
    editarPartitura: async (args) => { llamadas.push(args.body.steeredNotes); }
  });
  const base = { projectId: 'p1', style: 'motion-flujo', audioPath: '/no/existe.wav' };
  await assert.rejects(() => api.prepare({ ...base, regenerate: true, steeredNotes: ['añade a Bity'] }), /locución/);
  assert.deepEqual(llamadas, [['añade a Bity']]);
  // Without a note (plain re-render) the score is not touched.
  await assert.rejects(() => api.prepare({ ...base, regenerate: true }), /locución/);
  assert.equal(llamadas.length, 1);
});

test('the flujo edit prompt keeps the voice and applies only the requested change', () => {
  const prompt = buildEdicionFlujoPrompt({
    instrucciones: 'X', skillPath: '/s/video-flujo/SKILL.md', format: 'vertical',
    notas: ['añade a Bity en cada escena'], historial: ['Solo en momentos clave']
  });
  assert.match(prompt, /añade a Bity en cada escena/);
  assert.match(prompt, /Solo en momentos clave/);
  assert.match(prompt, /"locucion"/);
  assert.match(prompt, /comprobar-partitura\.mjs guiones\/flujo\.json --formato vertical/);
  assert.match(prompt, /PERSONAJES\.md/);
});

test('complaints about unchanged video and tutorial-web edits route to AI chat (not blind re-render)', async () => {
  const { clasificarIntencionDirector } = await import('../server.mjs');
  const tutorialEntregado = { ...entregado, style: 'tutorial-web' };

  for (const queja of [
    'no veo los cambios, me aparece el mismo video',
    'no aplicó los cambios, sigue siendo el mismo video',
    'me aparece el mismo video sin los cambios'
  ]) {
    const rFlujo = clasificarIntencionDirector(queja, entregado);
    assert.equal(rFlujo.intent, 'chat', `flujo: ${queja}`);
    assert.equal(rFlujo.strictReadOnly, false, `flujo writable: ${queja}`);

    const rTut = clasificarIntencionDirector(queja, tutorialEntregado);
    assert.equal(rTut.intent, 'chat', `tutorial: ${queja}`);
    assert.equal(rTut.strictReadOnly, false, `tutorial writable: ${queja}`);
  }

  for (const pedidoTut of [
    'Créala tú en RestauBit y haz los cambios',
    'Quita el inicio de sesión y arranca directo en Insumos',
    'Usa Pan brioche y cambia la moneda a pesos colombianos'
  ]) {
    const r = clasificarIntencionDirector(pedidoTut, tutorialEntregado);
    assert.equal(r.intent, 'chat', `tutorial edit: ${pedidoTut}`);
    assert.equal(r.strictReadOnly, false, `tutorial edit writable: ${pedidoTut}`);
  }
});

test('leerGuionDeDisco preserves tutorial.json metadata (sitio, portada, capitulo, url, pasos)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-tutorial-disco-'));
  try {
    mkdirSync(join(dir, 'guiones'), { recursive: true });
    const tutorial = {
      titulo: 'Cómo crear un insumo en RestauBit',
      sitio: 'http://localhost:3000/insumos',
      portada: { titulo: 'Crear Insumo', acento: '#FF5C64' },
      escenas: [
        {
          numero: 1,
          nombre: 'Nuevo insumo',
          capitulo: 'Crear insumo',
          url: 'http://localhost:3000/insumos',
          locucion: 'Directo en Insumos haz clic en Nuevo insumo para registrar Pan brioche.',
          pasos: [{ accion: 'clic', texto: 'Nuevo insumo', ancla: 'Nuevo insumo' }]
        }
      ]
    };
    writeFileSync(join(dir, 'guiones', 'tutorial.json'), JSON.stringify(tutorial, null, 2));
    writeFileSync(join(dir, 'guiones', 'segments.json'), JSON.stringify([{ numero: 1, locucion: 'Directo en Insumos haz clic en Nuevo insumo para registrar Pan brioche.' }]));

    const res = leerGuionDeDisco(dir, { desde: Date.now() - 5000, selectedVoice: 'Achird' });
    assert.ok(res?.guion);
    assert.equal(res.guion.sitio, 'http://localhost:3000/insumos');
    assert.equal(res.guion.portada?.titulo, 'Crear Insumo');
    assert.equal(res.guion.escenas[0].url, 'http://localhost:3000/insumos');
    assert.equal(res.guion.escenas[0].capitulo, 'Crear insumo');
    assert.equal(res.guion.escenas[0].pasos?.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the follow-up chat prompt for tutorial-web requires editing guiones/tutorial.json before prepare_video', async () => {
  const { buildFollowUpChatPrompt } = await import('../server.mjs');
  const prompt = buildFollowUpChatPrompt({
    topic: 'siguio el mismo error, ingresar en el input de cantidad aunque sea un 1',
    style: 'tutorial-web',
    format: 'horizontal',
    projectContext: { titulo: 'Cómo crear un insumo' },
    state: entregado,
    cwd: '/tmp/tutorial-x',
    historial: [
      { sender: 'user', text: 'al pan brioche no le añadio una cantidad' }
    ]
  });
  assert.match(prompt, /guiones\/tutorial\.json/);
  assert.match(prompt, /NO\s+(?:lee|aplica|usa)\s+`?visualNote`?/i);
  assert.match(prompt, /"type":"prepare_video","regenerate":true\}/);
  assert.doesNotMatch(prompt, /"type":"prepare_video","regenerate":true,"visualNote"/);
});

test('cine-secuencia goes from the script to the video without asking for a voice', async () => {
  const { clasificarIntencionDirector } = await import('../server.mjs');
  const guion = { hasIdea: true, hasGuion: true, hasVoz: false, hasVideo: false, etapaActual: 'guion', checkpointFlow: true };
  assert.equal(clasificarIntencionDirector('Continuar a video', { ...guion, style: 'cine-secuencia' }).directorAction?.type, 'prepare_video');
  assert.equal(clasificarIntencionDirector('Continuar a video', { ...guion, style: 'cartoon-3d' }).reason, 'falta_voz_para_video');
  assert.notEqual(clasificarIntencionDirector('Continuar a video', { ...guion, hasGuion: false, style: 'cine-secuencia' }).directorAction?.type, 'prepare_video');
  assert.equal(clasificarIntencionDirector('ponle más grano y otra música', { ...guion, hasVideo: true, style: 'cine-secuencia' }).directorAction?.regenerate, true);
});
