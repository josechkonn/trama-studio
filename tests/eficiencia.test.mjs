import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { reglasEficiencia, ROLES_EFICIENCIA } from '../resources/motor/eficiencia.mjs';

const ponytail = readFileSync(new URL('../resources/skills/ponytail/rules.md', import.meta.url), 'utf8');

test('codigo and visual3d carry the vendored ponytail rules verbatim (minus the upstream title line)', async () => {
  const cuerpo = ponytail.replace(/^# .*\n+/, '').replace(/\n\(Yes, this file also applies[\s\S]*$/, '').trim();
  for (const rol of ['codigo', 'visual3d']) {
    const texto = await reglasEficiencia({ model: 'claude-code:sonnet', rol });
    assert.ok(texto.includes(cuerpo), `${rol} lleva ponytail`);
    assert.ok(texto.includes('Never cut'), `${rol} conserva "Never cut"`);
  }
});

test('visual3d keeps the autoria-eficiente sections for the model in use', async () => {
  const claude = await reglasEficiencia({ model: 'claude-code:sonnet', rol: 'visual3d' });
  assert.ok(claude.startsWith('TRABAJO EFICIENTE (skill autoria-eficiente'));
  assert.ok(claude.includes('## Todas las IAs'));
  assert.ok(claude.includes('## Claude (Antigravity)'));
  const codex = await reglasEficiencia({ model: 'codex:gpt-5', rol: 'visual3d' });
  assert.ok(codex.includes('## GPT / Codex'));
  const otro = await reglasEficiencia({ model: '', rol: 'visual3d' });
  assert.ok(otro.includes('## Gemini (Antigravity)'));
  const codigo = await reglasEficiencia({ model: 'claude-code:sonnet', rol: 'codigo' });
  assert.equal(codigo.includes('autoria-eficiente'), false);
});

test('planificador, director and chat get short blocks that never lower quality', async () => {
  for (const rol of ['planificador', 'director', 'chat']) {
    const texto = await reglasEficiencia({ model: 'claude-code:sonnet', rol });
    assert.ok(texto.length > 0 && texto.length < 1500, `${rol} corto (${texto.length})`);
    assert.match(texto, /ponytail/i);
    assert.match(texto, /calidad/);
  }
  assert.match(await reglasEficiencia({ rol: 'planificador' }), /solo el JSON/i);
});

test('unknown role falls back to codigo and the roles list is exported', async () => {
  assert.deepEqual(ROLES_EFICIENCIA, ['codigo', 'visual3d', 'planificador', 'director', 'chat']);
  assert.equal(await reglasEficiencia({ rol: 'raro' }), await reglasEficiencia({ rol: 'codigo' }));
});
