import test from 'node:test';
import assert from 'node:assert/strict';

const libreEntregado = { hasIdea: true, hasGuion: true, hasVoz: true, hasVideo: true, etapaActual: 'entrega', style: 'libre' };
const correccion = 'quita eso de escoltada por rescate la policia y eso no es necesario';

test('a correction on a delivered libre video stays in the libre iteration branch even when the client sent chatOnly', async () => {
  const { clasificarIntencionDirector, entraRamaLibre } = await import('../server.mjs');
  const intent = clasificarIntencionDirector(correccion, libreEntregado).intent;
  assert.equal(intent, 'editar_video');
  assert.equal(entraRamaLibre({ esLibre: true, hasVideo: true, chatOnly: true, intent }), true);
});

test('a plain question on a delivered libre video still stays chat-only', async () => {
  const { clasificarIntencionDirector, entraRamaLibre } = await import('../server.mjs');
  const intent = clasificarIntencionDirector('Dame la descripción para TikTok', libreEntregado).intent;
  assert.equal(entraRamaLibre({ esLibre: true, hasVideo: true, chatOnly: true, intent }), false);
  assert.equal(entraRamaLibre({ esLibre: true, hasVideo: false, chatOnly: true, intent: 'chat' }), true);
  assert.equal(entraRamaLibre({ esLibre: false, hasVideo: true, chatOnly: false, intent: 'editar_video' }), false);
});
