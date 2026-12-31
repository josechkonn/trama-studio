import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearProveedoresIA, leerModeloExterno } from '../resources/motor/proveedores-ia.mjs';
import { buildClaudeQueryOptions, isClaudeCodeModel } from '../resources/motor/claude-engine.mjs';

const respuesta = (json, status = 200) => ({ ok: status < 400, status, json: async () => json });
const conCarpeta = (fn) => async () => { const dir = mkdtempSync(join(tmpdir(), 'trama-ia-')); try { await fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); } };

test('reconoce un modelo de otro proveedor y deja los de Claude como están', () => {
  assert.deepEqual(leerModeloExterno('claude-code:@openrouter/qwen/qwen4'), { proveedor: 'openrouter', modelo: 'qwen/qwen4' });
  for (const m of ['claude-code:opus', 'claude-code:@otro/x', 'claude-code:@kimi/', 'codex:gpt', null]) assert.equal(leerModeloExterno(m), null);
  assert.ok(isClaudeCodeModel('claude-code:@kimi/kimi-k3'));
});

test('conecta con la clave, la guarda privada y no la devuelve', conCarpeta(async (dir) => {
  const pedidos = [];
  const ia = crearProveedoresIA({ dir, fetchImpl: async (url, o) => { pedidos.push([url, o.headers.Authorization]); return respuesta({ data: [{ id: 'deepseek-flash' }] }); } });
  const estado = await ia.conectar('deepseek', ' clave-larga ');
  assert.deepEqual(pedidos, [['https://api.deepseek.com/models', 'Bearer clave-larga']]);
  assert.ok(!JSON.stringify([estado, ia.paraSelector()]).includes('clave-larga'));
  assert.equal(ia.paraSelector()[0].id, 'claude-code:@deepseek/deepseek-flash');
  const ruta = join(dir, 'proveedores-ia.json');
  assert.equal(JSON.parse(readFileSync(ruta)).deepseek.clave, 'clave-larga');
  if (process.platform !== 'win32') assert.equal(statSync(ruta).mode & 0o777, 0o600);
  ia.desconectar('deepseek');
  assert.deepEqual(ia.paraSelector(), []);
}));

test('explica la clave rechazada, también si llega con código 200, y no la guarda', conCarpeta(async (dir) => {
  for (const r of [respuesta({}, 401), respuesta({ success: false })]) {
    const ia = crearProveedoresIA({ dir, fetchImpl: async () => r });
    await assert.rejects(ia.conectar('glm', 'mala'), /clave no es válida/);
    assert.ok(ia.estado().every((p) => !p.conectado));
  }
  const caida = crearProveedoresIA({ dir, fetchImpl: async () => { throw new Error('ECONNREFUSED'); } });
  await assert.rejects(caida.conectar('ollama'), /Ollama no responde/);
}));

test('OpenRouter comprueba la clave, deja solo modelos con herramientas y calcula el costo', conCarpeta(async (dir) => {
  const modelos = Array.from({ length: 14 }, (_, i) => ({ id: `a/m${i}`, name: `M${i}`, supported_parameters: i ? ['tools'] : [], pricing: { prompt: '0.000001', completion: '0.000002', input_cache_read: '0.0000001' } }));
  const pedidos = [];
  const ia = crearProveedoresIA({ dir, fetchImpl: async (url) => { pedidos.push(url); return respuesta({ data: modelos }); } });
  await ia.conectar('openrouter', 'k');
  assert.match(pedidos[0], /\/v1\/key$/);
  assert.deepEqual(ia.paraSelector(), [], 'de una lista larga elige el usuario');
  ia.elegir('openrouter', ['a/m3', 'a/m0', 'inventado']);
  assert.deepEqual(ia.paraSelector().map((m) => m.model), ['a/m3']);
  const costo = ia.costo('claude-code:@openrouter/a/m3', { entrada: 1000, cache: 1000, salida: 500 });
  assert.ok(Math.abs(costo - 0.0021) < 1e-9);
  await ia.conectar('openrouter');
  assert.deepEqual(ia.paraSelector().map((m) => m.model), ['a/m3'], 'actualizar conserva lo elegido');
}));

test('el entorno va al proveedor y aparta la sesión de Claude del usuario', conCarpeta(async (dir) => {
  const ia = crearProveedoresIA({ dir, fetchImpl: async () => respuesta({ data: [{ id: 'kimi-k3' }] }) });
  const modelo = 'claude-code:@kimi/kimi-k3';
  assert.throws(() => ia.entorno(modelo), /Conecta Kimi/);
  await ia.conectar('kimi', 'k');
  const env = ia.entorno(modelo, { PATH: '/bin', ANTHROPIC_API_KEY: 'del-usuario', CLAUDE_CODE_OAUTH_TOKEN: 'sesion' });
  assert.equal(env.ANTHROPIC_BASE_URL, 'https://api.moonshot.ai/anthropic');
  assert.equal(env.ANTHROPIC_AUTH_TOKEN, 'k');
  assert.equal(env.ANTHROPIC_API_KEY, '');
  assert.equal(env.CLAUDE_CODE_OAUTH_TOKEN, undefined);
  assert.equal(env.ANTHROPIC_DEFAULT_HAIKU_MODEL, 'kimi-k3');
  assert.equal(env.PATH, '/bin');
  assert.ok(env.CLAUDE_CONFIG_DIR.startsWith(dir));
  assert.equal(ia.costo(modelo, { entrada: 1, salida: 1 }), null, 'sin precios publicados no se inventa');
  const base = { cwd: dir, modelId: 'x', binary: 'claude', controller: new AbortController() };
  assert.equal(buildClaudeQueryOptions({ ...base, env }).env, env);
  assert.ok(!('env' in buildClaudeQueryOptions(base)), 'con Claude nada cambia');
}));

test('un programa de este equipo no tiene clave: su error no habla de ella', conCarpeta(async (dir) => {
  const ia = crearProveedoresIA({ dir, fetchImpl: async () => respuesta({ error: 'modelo no cargado' }) });
  await assert.rejects(ia.conectar('ollama', ''), (e) => /Ollama/.test(e.message) && !/clave/.test(e.message));
}));
