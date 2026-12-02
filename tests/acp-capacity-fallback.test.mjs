import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import {
  runAcpSession,
  esErrorCapacidadModelo,
  candidatosRespaldoCapacidad
} from '../resources/motor/acp-engine.mjs';

const FAKE_ACP_CAPACITY = `#!/usr/bin/env node
import fs from 'node:fs';
const mode = process.env.FAKE_CAPACITY_MODE || 'effort-fallback';
const logFile = process.env.FAKE_CAPACITY_LOG || '';
let currentModel = 'gemini-4-hydrogen';
let currentEffort = 'high';
let attempts = 0;
let buf = '';
const send = (m) => process.stdout.write(JSON.stringify(m) + '\\n');
const log = (entry) => { if (logFile) fs.appendFileSync(logFile, JSON.stringify(entry) + '\\n'); };

process.stdin.on('data', (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf('\\n')) >= 0) {
    const l = buf.slice(0, i);
    buf = buf.slice(i + 1);
    if (!l.trim()) continue;
    const m = JSON.parse(l);
    if (m.id === undefined) continue;
    if (m.method === 'session/new') {
      const modelOptions = mode === 'model-fallback'
        ? [
            { value: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen' },
            { value: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash' }
          ]
        : [{ value: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen' }];
      send({
        jsonrpc: '2.0',
        id: m.id,
        result: {
          sessionId: 's-cap',
          configOptions: [
            { id: 'model', category: 'model', currentValue: currentModel, options: modelOptions },
            {
              id: 'thinking_level',
              category: 'thought_level',
              currentValue: currentEffort,
              options: [
                { value: 'low', name: 'Low' },
                { value: 'medium', name: 'Medium' },
                { value: 'high', name: 'High' },
                { value: 'xhigh', name: 'Extra' }
              ]
            }
          ]
        }
      });
    } else if (m.method === 'session/set_config_option') {
      if (m.params.configId === 'model') currentModel = m.params.value;
      if (m.params.configId === 'thinking_level') currentEffort = m.params.value;
      log({ op: 'set_config', configId: m.params.configId, value: m.params.value });
      send({ jsonrpc: '2.0', id: m.id, result: {} });
    } else if (m.method === 'session/prompt') {
      attempts++;
      const combo = currentModel + '-' + currentEffort;
      log({ op: 'prompt', attempt: attempts, model: currentModel, effort: currentEffort });
      if (mode === 'transient-once' && attempts === 1) {
        send({ jsonrpc: '2.0', id: m.id, error: { code: -32000, message: 'No capacity available for model ' + combo + ' on the server' } });
        continue;
      }
      if (mode === 'effort-fallback' && currentEffort === 'medium') {
        send({ jsonrpc: '2.0', id: m.id, error: { code: -32000, message: 'No capacity available for model ' + combo + ' on the server' } });
        continue;
      }
      if (mode === 'model-fallback' && currentModel === 'gemini-4-hydrogen') {
        send({ jsonrpc: '2.0', id: m.id, error: { code: -32000, message: 'No capacity available for model ' + combo + ' on the server' } });
        continue;
      }
      if (mode === 'always-exhausted') {
        send({ jsonrpc: '2.0', id: m.id, error: { code: -32000, message: 'No capacity available for model ' + combo + ' on the server' } });
        continue;
      }
      send({
        jsonrpc: '2.0',
        method: 'session/update',
        params: {
          sessionId: m.params.sessionId,
          update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'OK:' + combo } }
        }
      });
      send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } });
    } else {
      send({ jsonrpc: '2.0', id: m.id, result: {} });
    }
  }
});
`;

async function makeFakeAcp() {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'trama-cap-acp-'));
  const bin = join(dir, 'fake-acp.mjs');
  await fs.writeFile(bin, FAKE_ACP_CAPACITY, { mode: 0o755 });
  return { dir, bin };
}

test('esErrorCapacidadModelo detects server capacity exhaustion messages', () => {
  assert.equal(esErrorCapacidadModelo('No capacity available for model gemini-4-hydrogen-medium on the server'), true);
  assert.equal(esErrorCapacidadModelo(new Error('MODEL_CAPACITY_EXHAUSTED')), true);
  assert.equal(esErrorCapacidadModelo(Object.assign(new Error('anything'), { code: 'MODEL_CAPACITY_EXHAUSTED' })), true);
  assert.equal(esErrorCapacidadModelo('Cuota agotada 429 RESOURCE_EXHAUSTED'), false);
  assert.equal(esErrorCapacidadModelo('Turno cancelado por el usuario'), false);
});

test('candidatosRespaldoCapacidad prioritizes alternate models then alternate efforts', () => {
  const configs = [
    {
      id: 'model',
      category: 'model',
      currentValue: 'gemini-4-hydrogen',
      options: [
        { value: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen' },
        { value: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash' }
      ]
    },
    {
      id: 'thinking_level',
      category: 'thought_level',
      currentValue: 'high',
      options: [
        { value: 'low' },
        { value: 'medium' },
        { value: 'high' },
        { value: 'xhigh' }
      ]
    }
  ];
  const cands = candidatosRespaldoCapacidad(configs, 'gemini-4-hydrogen', 'medium');
  assert.deepEqual(cands[0], { model: 'gemini-3.8-flash', effort: 'medium' });
  assert.deepEqual(cands[1], { model: 'gemini-4-hydrogen', effort: 'high' });
  assert.ok(!cands.some((c) => c.model === 'gemini-4-hydrogen' && c.effort === 'medium'));
});

test('runAcpSession retries once on transient capacity error and succeeds', { skip: process.platform === 'win32' }, async () => {
  const { dir, bin } = await makeFakeAcp();
  const prevMode = process.env.FAKE_CAPACITY_MODE;
  process.env.FAKE_CAPACITY_MODE = 'transient-once';
  try {
    const events = [];
    const res = await runAcpSession({
      cwd: dir,
      binary: bin,
      model: 'gemini-4-hydrogen',
      effort: 'medium',
      userPrompt: 'hola',
      capacityRetryDelayMs: 5,
      onEvent: (e) => events.push(e)
    });
    assert.equal(res.chatText, 'OK:gemini-4-hydrogen-medium');
    assert.ok(events.some((e) => e.type === 'thinking_delta' && /capacidad/i.test(e.delta)));
  } finally {
    if (prevMode === undefined) delete process.env.FAKE_CAPACITY_MODE;
    else process.env.FAKE_CAPACITY_MODE = prevMode;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('runAcpSession falls back to alternate thinking_level when medium has no capacity', { skip: process.platform === 'win32' }, async () => {
  const { dir, bin } = await makeFakeAcp();
  const prevMode = process.env.FAKE_CAPACITY_MODE;
  process.env.FAKE_CAPACITY_MODE = 'effort-fallback';
  try {
    const res = await runAcpSession({
      cwd: dir,
      binary: bin,
      model: 'gemini-4-hydrogen',
      effort: 'medium',
      userPrompt: 'hola',
      capacityRetryDelayMs: 5
    });
    assert.equal(res.chatText, 'OK:gemini-4-hydrogen-high');
  } finally {
    if (prevMode === undefined) delete process.env.FAKE_CAPACITY_MODE;
    else process.env.FAKE_CAPACITY_MODE = prevMode;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('runAcpSession falls back to another catalog model when current model has no capacity', { skip: process.platform === 'win32' }, async () => {
  const { dir, bin } = await makeFakeAcp();
  const prevMode = process.env.FAKE_CAPACITY_MODE;
  process.env.FAKE_CAPACITY_MODE = 'model-fallback';
  try {
    const res = await runAcpSession({
      cwd: dir,
      binary: bin,
      model: 'gemini-4-hydrogen',
      effort: 'medium',
      userPrompt: 'hola',
      capacityRetryDelayMs: 5
    });
    assert.equal(res.chatText, 'OK:gemini-3.8-flash-medium');
  } finally {
    if (prevMode === undefined) delete process.env.FAKE_CAPACITY_MODE;
    else process.env.FAKE_CAPACITY_MODE = prevMode;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('runAcpSession tags error with MODEL_CAPACITY_EXHAUSTED when all fallbacks fail', { skip: process.platform === 'win32' }, async () => {
  const { dir, bin } = await makeFakeAcp();
  const prevMode = process.env.FAKE_CAPACITY_MODE;
  process.env.FAKE_CAPACITY_MODE = 'always-exhausted';
  try {
    await assert.rejects(
      () => runAcpSession({
        cwd: dir,
        binary: bin,
        model: 'gemini-4-hydrogen',
        effort: 'medium',
        userPrompt: 'hola',
        capacityRetryDelayMs: 5
      }),
      (err) => err.code === 'MODEL_CAPACITY_EXHAUSTED' && /No capacity available/i.test(err.message)
    );
  } finally {
    if (prevMode === undefined) delete process.env.FAKE_CAPACITY_MODE;
    else process.env.FAKE_CAPACITY_MODE = prevMode;
    await fs.rm(dir, { recursive: true, force: true });
  }
});
