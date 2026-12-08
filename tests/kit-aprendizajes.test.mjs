import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { guardarAprendizaje, listarAprendizajes, resumenAprendizajesParaIA, bloqueKitParaArquitecto, APRENDIZAJES_SEMILLA } from '../resources/motor/kit/aprendizajes.mjs';
import { AMBITOS, listarDecisiones } from '../resources/motor/laboratorio/decisiones.mjs';

const conWs = (fn) => { const ws = mkdtempSync(join(tmpdir(), 'trama-aprend-')); try { return fn(ws); } finally { rmSync(ws, { recursive: true, force: true }); } };

test('ámbito estilo existe en decisiones', () => { assert.ok(AMBITOS.estilo); });

test('seeding is idempotent and gives the cine-director lessons', () => conWs((ws) => {
  const a = listarAprendizajes(ws);
  assert.equal(a.length, APRENDIZAJES_SEMILLA.length);
  assert.equal(listarAprendizajes(ws).length, APRENDIZAJES_SEMILLA.length);
  assert.equal(listarDecisiones(ws).filter((d) => d.ambito === 'estilo').length, APRENDIZAJES_SEMILLA.length);
  assert.match(resumenAprendizajesParaIA(ws), /Whisper/);
  assert.match(resumenAprendizajesParaIA(ws), /espacio libre de cada plano/);
}));

test('guardar and list by herramienta', () => conWs((ws) => {
  guardarAprendizaje(ws, { texto: 'Las transiciones whip no van con voz en off lenta.', herramienta: 'transiciones', estilo: 'cine-director' });
  const t = listarAprendizajes(ws, { herramienta: 'transiciones' });
  assert.equal(t.length, 1);
  assert.match(t[0].regla, /whip/);
  assert.equal(listarAprendizajes(ws, { herramienta: 'subtitulos' }).length, 4);
  assert.throws(() => guardarAprendizaje(ws, { texto: '  ' }), /texto/);
}));

test('architect block carries kit summary, learnings, parametrosTexto and decisions', () => {
  const b = bloqueKitParaArquitecto({ resumenKit: 'HERRAMIENTA subtitulos', aprendizajes: '- [color] algo', referencias: [{ titulo: 'Ref A', parametrosTexto: 'cortes 2,1 s' }, { titulo: 'Sin' }], decisiones: '- [Voz] regla' });
  for (const t of ['kit-trama', 'HERRAMIENTA subtitulos', '- [color] algo', 'Ref A', 'cortes 2,1 s', '- [Voz] regla', 'guardar_aprendizaje']) assert.ok(b.includes(t), t);
  assert.ok(!b.includes('### Sin'));
});
