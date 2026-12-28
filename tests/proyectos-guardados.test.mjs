import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { aligerarProyectos, unirCopias } from '../src/proyectosGuardados.ts';

const proyecto = (id, n, extra = {}) => ({ id, etapas: [], messages: Array.from({ length: n }, (_, i) => ({ id: `m${i}`, text: `t${i}`, ...extra })) });

test('saved projects lose the images inside tool logs and keep messages and attachments', () => {
  const foto = 'A'.repeat(500_000);
  const adjunto = `data:audio/x-m4a;base64,${foto}`;
  const p = proyecto('a', 1, {
    attachments: [adjunto],
    tools: [{ id: 't', output: JSON.stringify([{ type: 'image', source: { type: 'base64', data: foto } }]) }, { id: 'u', output: 'ok' }, { id: 'v', output: 'línea\n'.repeat(9000) }]
  });
  const [m] = aligerarProyectos([p])[0].messages;
  assert.match(m.tools[0].output, /\[imagen\]/);
  assert.ok(m.tools[0].output.length < 200);
  assert.equal(m.tools[1].output, 'ok');
  assert.ok(m.tools[2].output.length <= 20_002);
  assert.deepEqual(m.attachments, [adjunto]);
  assert.equal(p.messages[0].tools[0].output.length > 500_000, true, 'what is on screen is not changed');
});

test('a project whose last save failed comes back from the local copy; the others come from the folder', () => {
  const disco = [proyecto('a', 2), proyecto('b', 3), proyecto('c', 1)];
  const local = [proyecto('a', 4), proyecto('b', 1), { ...proyecto('c', 3), messages: [{ id: 'otra' }, { id: 'x' }] }];
  assert.deepEqual(unirCopias(disco, local).map(p => p.messages.length), [4, 3, 1]);
  assert.equal(unirCopias(disco, null), disco);
  const igual = [{ ...proyecto('a', 2), marca: 1 }];
  assert.equal(unirCopias([proyecto('a', 2)], igual)[0].marca, undefined);
  assert.equal(unirCopias([proyecto('a', 2)], igual, true)[0].marca, 1);
});

test('more than 100 MB of projects are still saved in the workspace', { timeout: 60000 }, async () => {
  process.env.TRAMA_NO_LISTEN = '1';
  const dir = mkdtempSync(join(tmpdir(), 'trama-guardado-'));
  const { app, workspaceConfig } = await import('../server.mjs');
  const raiz = workspaceConfig?.rootPath;
  assert.ok(app && workspaceConfig, 'server exports');
  workspaceConfig.rootPath = dir;
  const s = app.listen(0, '127.0.0.1');
  try {
    await new Promise(r => s.once('listening', r));
    const cuerpo = JSON.stringify({ proyectos: [{ ...proyecto('a', 1), relleno: 'x'.repeat(105 * 1024 * 1024) }] });
    const r = await fetch(`http://127.0.0.1:${s.address().port}/api/workspace/proyectos`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: cuerpo });
    assert.equal(r.status, 200);
    assert.ok(readFileSync(join(dir, 'trama-proyectos.json')).length > 105 * 1024 * 1024);
  } finally { workspaceConfig.rootPath = raiz; s.close(); rmSync(dir, { recursive: true, force: true }); }
});
