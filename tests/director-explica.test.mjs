// The director answers questions about the script and the shots instead of pushing the pipeline forward.
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.TRAMA_NO_LISTEN = '1';
const { clasificarIntencionDirector, buildFollowUpChatPrompt } = await import('../server.mjs');
const { REGLAS_VERACIDAD_Y_AVANCE } = await import('../resources/motor/estilo-usuario-runtime.mjs');

const preproduccion = { checkpointFlow: true, hasIdea: true, hasGuion: false, style: 'cine-director' };
const conGuion = { checkpointFlow: true, hasIdea: true, hasGuion: true, style: 'cine-director' };

test('a question about the script or a shot is answered, not turned into writing the next document', () => {
  for (const [texto, estado] of [
    ['¿por qué la escena 4 es digital?', preproduccion],
    ['no entiendo qué es un plano detalle', preproduccion],
    ['explícame la toma T07, no sé cómo grabarla', preproduccion],
    ['¿por qué cambiaste la escena 3?', conGuion],
    ['qué significa «solo aquí» en el guion técnico', conGuion]
  ]) {
    const r = clasificarIntencionDirector(texto, estado);
    assert.equal(r.intent, 'chat', texto);
    assert.equal(r.explicar, true, texto);
    assert.equal(r.strictReadOnly, true, texto);
  }
});

test('requests to change are still changes, even when asked politely', () => {
  assert.equal(clasificarIntencionDirector('cambia la escena 3 para que sea más corta', conGuion).intent, 'editar_guion');
  assert.equal(clasificarIntencionDirector('¿puedes cambiar la escena 3 para que sea más corta?', conGuion).intent, 'editar_guion');
  assert.notEqual(clasificarIntencionDirector('Quiero otro video sobre por qué los gatos ronronean', preproduccion).intent, 'chat');
  assert.equal(clasificarIntencionDirector('Explica qué es WebGPU', { checkpointFlow: true, style: 'cine-director' }).intent, 'proponer_idea');
});

test('the explanation prompt opens the real documents and has room to explain', () => {
  const p = buildFollowUpChatPrompt({ topic: '¿por qué la escena 4 es digital?', style: 'cine-director', cwd: '/x/proj', state: { ...preproduccion, explicar: true }, strictReadOnly: true });
  assert.match(p, /guion\.md/);
  assert.match(p, /tomas\.md/);
  assert.match(p, /no entiende/i);
  assert.doesNotMatch(p, /claro y breve/);
  assert.match(REGLAS_VERACIDAD_Y_AVANCE, /pregunta o dice que no entiende/);
});
