import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mcpVoz } from '../resources/motor/voz-mcp.mjs';

test('voz-trama: lista voces y genera con cada proveedor', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-voz-')), hecha = join(dir, 'hecha.wav'), pedidos = [];
  writeFileSync(hecha, 'audio');
  const rutas = {
    '/api/voicestudio/estado': { instalado: true, ejecutando: true, voces: [{ id: 'v1', nombre: 'Quinsa' }] },
    '/api/elevenlabs/estado': { conectado: false },
    '/api/voz': { cuenta: 'x', voces: [{ id: 'interno', nombre: 'Achird', descripcion: 'amable' }] },
    '/api/voice/synthesize': { provider: 'voicestudio', audioPath: hecha, duration: 2, voice: 'Quinsa', voiceId: 'v1' },
    '/api/voz/generar': { id: 't1', estado: 'en-fila' },
    '/api/voz/trabajos/t1?esperar=40': { id: 't1', estado: 'generando' }
  };
  const servidor = createServer(async (req, res) => {
    let cuerpo = ''; for await (const t of req) cuerpo += t;
    pedidos.push([req.url, cuerpo && JSON.parse(cuerpo)]);
    res.writeHead(rutas[req.url] ? 200 : 404).end(JSON.stringify(rutas[req.url] || { error: 'no hay' }));
  }).listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  const [mcp] = mcpVoz({ serverUrl: `http://127.0.0.1:${servidor.address().port}` });
  const hijo = spawn(mcp.command, mcp.args, { env: { ...process.env, ...mcp.env }, stdio: ['pipe', 'pipe', 'inherit'] });
  const lineas = createInterface({ input: hijo.stdout })[Symbol.asyncIterator]();
  const pedir = async (method, params) => { hijo.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })}\n`); return JSON.parse((await lineas.next()).value).result; };
  const usar = async (name, args = {}) => { const r = await pedir('tools/call', { name, arguments: args }); return { texto: r.content[0].text, error: Boolean(r.isError) }; };
  try {
    assert.deepEqual((await pedir('tools/list')).tools.map((t) => t.name), ['voces', 'generar_voz', 'estado_voz']);
    const { texto } = await usar('voces');
    assert.match(texto, /Quinsa \[voiceId=v1\]/);
    assert.match(texto, /ElevenLabs: no está conectado/);
    assert.match(texto, /- Achird: amable/);

    const salida = join(dir, 'nueva', 'voz.wav');
    assert.match((await usar('generar_voz', { proveedor: 'voicestudio', voz: 'Quinsa', voiceId: 'v1', texto: 'Hola', salida })).texto, /2 s, voz Quinsa/);
    assert.equal(readFileSync(salida, 'utf8'), 'audio');
    assert.deepEqual(pedidos.at(-1)[1], { provider: 'voicestudio', voice: 'Quinsa', voiceId: 'v1', text: 'Hola', projectId: 'mcp' });

    const lenta = await usar('generar_voz', { voz: 'Achird', texto: 'Hola', salida });
    assert.match(lenta.texto, /estado_voz con id "t1"/);
    assert.equal((await usar('generar_voz', { proveedor: 'elevenlabs', voz: 'A', salida })).error, true, 'sin texto no se gasta nada');
    assert.equal((await usar('estado_voz', { id: 'otro' })).error, true);
    assert.ok(existsSync(salida));
  } finally { hijo.kill(); servidor.close(); rmSync(dir, { recursive: true, force: true }); }
});
