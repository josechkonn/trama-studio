import test from 'node:test';
import assert from 'node:assert/strict';
import { pideSintetizarVoz, pideGrabarVozPropia, proveedorPedido, opcionesFalloVoz, nombraOtroPaso } from '../resources/motor/director-voz.mjs';

test('aprobar el guion solo sintetiza la voz si lo pide o si no dice otra cosa', () => {
  assert.equal(pideSintetizarVoz('Aprobar guion y hacer plan de rodaje'), false);
  assert.equal(pideSintetizarVoz('Aprobar guion y pasar a las tomas'), false);
  assert.equal(pideSintetizarVoz('Aprobar guion y producir video'), false);
  assert.equal(pideSintetizarVoz('Aprobar guion y generar locución con Achird'), true);
  assert.equal(pideSintetizarVoz('Aprobar guion'), true);
  assert.equal(pideSintetizarVoz('aprobar guión.'), true);
  assert.equal(pideSintetizarVoz('Sintetizar voz'), true);
  assert.equal(pideSintetizarVoz('Regenerar locución'), true);
  assert.equal(pideSintetizarVoz('La voz en off la grabo yo'), false);
});

test('elegir grabar la voz uno mismo va a subir audio, no a sintetizar', () => {
  for (const t of ['La voz en off la grabo yo', 'Subir mi propio archivo de audio en Voz', 'grabar mi voz', 'Yo grabo la voz en off']) assert.equal(pideGrabarVozPropia(t), true, t);
  assert.equal(pideGrabarVozPropia('Aprobar guion y generar locución con Achird'), false);
});

test('el proveedor pedido se reconoce, VoiceStudio incluido', () => {
  assert.equal(proveedorPedido('Generar locución con VoiceStudio'), 'voicestudio');
  assert.equal(proveedorPedido('Generar locución con Voice Studio'), 'voicestudio');
  assert.equal(proveedorPedido('Generar locución con ElevenLabs'), 'elevenlabs');
  assert.equal(proveedorPedido('Generar locución con Achird (Google AI Studio)'), 'ai-studio');
  assert.equal(proveedorPedido('Aprobar guion'), null);
});

test('si la voz falla se ofrecen los otros proveedores y grabarla uno mismo', () => {
  const ai = opcionesFalloVoz({ proveedor: 'ai-studio', voz: 'Achird' });
  assert.deepEqual(ai, ['🔄 Reintentar locución con Achird', 'Generar locución con VoiceStudio', 'Generar locución con ElevenLabs', 'La voz en off la grabo yo', 'Conectar mi cuenta de Google con AI Studio']);
  for (const o of ai.slice(1, 4)) assert.equal(proveedorPedido(o) !== 'ai-studio' || pideGrabarVozPropia(o), true, o);
  assert.equal(pideGrabarVozPropia(ai[3]), true);
  const vs = opcionesFalloVoz({ proveedor: 'voicestudio', voz: 'Ana' });
  assert.ok(vs.includes('Generar locución con Achird (Google AI Studio)'));
  assert.ok(vs.includes('La voz en off la grabo yo'));
  assert.ok(!vs.includes('Generar locución con VoiceStudio'));
});

test('aprobar el guion nombrando otro paso no es ni voz ni producir el video', () => {
  assert.equal(nombraOtroPaso('Aprobar guion y hacer plan de rodaje'), true);
  assert.equal(nombraOtroPaso('Aprobar guion y producir video'), false);
  assert.equal(nombraOtroPaso('Aprobar guion y generar locución con Achird'), false);
  assert.equal(nombraOtroPaso('Aprobar guion'), false);
});
