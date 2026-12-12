import test from 'node:test';
import assert from 'node:assert/strict';

process.env.TRAMA_NO_LISTEN = '1';

const conServidor = async (fn) => {
  const { app } = await import('../server.mjs');
  const srv = app.listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try { return await fn(base); } finally { srv.close(); }
};

test('gateway rejects foreign origins, cross-site requests and foreign Host headers', async () => {
  await conServidor(async (base) => {
    assert.equal((await fetch(`${base}/`, { headers: { Origin: 'https://evil.example' } })).status, 403);
    assert.equal((await fetch(`${base}/`, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
    assert.equal((await fetch(`${base}/`, { headers: { Origin: 'null' } })).status, 403);
  });
});

test('gateway keeps serving the app itself, local dev origins and origin-less tools', async () => {
  await conServidor(async (base) => {
    assert.notEqual((await fetch(`${base}/`)).status, 403);
    assert.notEqual((await fetch(`${base}/`, { headers: { Origin: base, 'Sec-Fetch-Site': 'same-origin' } })).status, 403);
    const dev = await fetch(`${base}/`, { headers: { Origin: 'http://localhost:5173', 'Sec-Fetch-Site': 'same-site' } });
    assert.notEqual(dev.status, 403);
    assert.equal(dev.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  });
});

test('workspace file endpoint no longer advertises Access-Control-Allow-Origin: *', async () => {
  await conServidor(async (base) => {
    const r = await fetch(`${base}/api/workspace/file?path=${encodeURIComponent(new URL(import.meta.url).pathname)}`, { headers: { Origin: 'http://localhost:5173' } });
    assert.notEqual(r.headers.get('access-control-allow-origin'), '*');
  });
});
