import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GestorCuentasAntigravity } from '../resources/motor/cuentas-antigravity.mjs';

function crearFakeAcpScript(dir) {
  const script = path.join(dir, 'fake-acp.mjs');
  fs.writeFileSync(
    script,
    `
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (line) => {
  if (!line.trim()) return;
  const msg = JSON.parse(line);
  if (msg.method === 'initialize') {
    process.stdout.write(JSON.stringify({
      jsonrpc: '2.0',
      id: msg.id,
      result: { protocolVersion: 1, authMethods: [{ id: 'oauth-personal', name: 'Log in with Google' }] }
    }) + '\\n');
    return;
  }
  if (msg.method === 'authenticate') {
    process.stderr.write('Open this URL to sign in: https://accounts.google.com/o/oauth2/v2/auth?mock=1\\n');
    const geminiHome = process.env.GEMINI_HOME;
    const tokenDir = path.join(geminiHome, 'antigravity-acp');
    fs.mkdirSync(tokenDir, { recursive: true });
    fs.writeFileSync(path.join(tokenDir, 'acp_token.json'), JSON.stringify({
      client_id: 'acp-native-client-id',
      client_secret: 'acp-native-client-secret',
      refresh_token: 'acp-native-refresh-token',
      token_uri: 'https://oauth2.googleapis.com/token'
    }, null, 2));
    setTimeout(() => {
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { ok: true } }) + '\\n');
    }, 30);
  }
});
`,
    'utf8'
  );
  return script;
}

test('iniciarLoginOAuth usa flujo ACP nativo sin requerir Client ID ni Client Secret', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trama-agy-test-'));
  try {
    const fakeScript = crearFakeAcpScript(tmp);
    const gestor = new GestorCuentasAntigravity(path.join(tmp, 'app'), {
      lanzarAcp: (baseDir) => ({
        command: process.execPath,
        args: [fakeScript],
        env: {
          ...process.env,
          GEMINI_HOME: path.join(baseDir, 'data', 'antigravity'),
          AGY_ACP_FORCE_FILE_STORAGE: '1'
        }
      }),
      resolverCredenciales: () => ({ clientId: null, clientSecret: null }),
      obtenerUserInfo: async () => ({
        email: 'creador@ejemplo.com',
        name: 'Creador Demo',
        picture: null
      })
    });

    const res = await gestor.iniciarLoginOAuth();
    assert.equal(res.modo, 'acp-nativo');
    assert.match(res.authUrl || '', /^https:\/\/accounts\.google\.com\//);
    if (res.completado) await res.completado;

    const data = gestor.cargarCuentasData();
    assert.equal(data.activa, 'creador@ejemplo.com');
    assert.equal(data.cuentas.length, 1);
    assert.equal(data.cuentas[0].email, 'creador@ejemplo.com');
    assert.equal(data.cuentas[0].origen, 'acp-oauth');
    assert.ok(fs.existsSync(gestor.tokenFile));
    const savedToken = JSON.parse(fs.readFileSync(gestor.tokenFile, 'utf8'));
    assert.equal(savedToken.refresh_token, 'acp-native-refresh-token');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('iniciarLoginOAuth da mensaje claro sin mencionar falta de Client ID si no hay ACP ni credenciales', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trama-agy-nocred-'));
  try {
    const gestor = new GestorCuentasAntigravity(path.join(tmp, 'app'), {
      lanzarAcp: () => { throw new Error('Servidor Antigravity ACP no encontrado'); },
      resolverCredenciales: () => ({ clientId: null, clientSecret: null })
    });

    await assert.rejects(
      () => gestor.iniciarLoginOAuth(),
      (err) => {
        assert.doesNotMatch(err.message, /No hay Client ID ni Client Secret/i);
        assert.match(err.message, /Antigravity/i);
        return true;
      }
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('iniciarLoginOAuth mantiene el flujo OAuth directo cuando hay Client ID y Client Secret', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trama-agy-direct-'));
  try {
    const gestor = new GestorCuentasAntigravity(path.join(tmp, 'app'), {
      resolverCredenciales: () => ({ clientId: 'test-client-id', clientSecret: 'test-client-secret' })
    });

    const res = await gestor.iniciarLoginOAuth();
    try {
      assert.match(res.authUrl, /^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth\?/);
      assert.ok(res.port > 0);
    } finally {
      try { gestor.servidorOAuth?.close(); } catch {}
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
