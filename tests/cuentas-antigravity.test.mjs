import { RpcLineas } from '../resources/motor/acp-engine.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GestorCuentasAntigravity } from '../resources/motor/cuentas-antigravity.mjs';
import {
  ANTIGRAVITY_ACP_RELEASES,
  asegurarAgyAcp,
  buscarCliAntigravity,
  esperaArranqueAcp,
  lanzarAgyAcp,
  nombreBinarioAcp,
  nombreHarnessAcp
} from '../resources/motor/acp-engine.mjs';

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
      asegurarAcp: async () => { throw new Error('Sin conexión simulada'); },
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

test('listarCuentas responde de inmediato sin lanzar ACP cuando no hay cuenta conectada', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trama-agy-empty-'));
  try {
    let acpInvocado = false;
    const gestor = new GestorCuentasAntigravity(path.join(tmp, 'app'), {
      lanzarAcp: () => {
        acpInvocado = true;
        throw new Error('No debería invocar ACP sin cuenta activa');
      },
      listarModelos: async () => {
        acpInvocado = true;
        return { models: [{ id: 'x', name: 'X' }], tier: null };
      },
      resolverCredenciales: () => ({ clientId: null, clientSecret: null })
    });

    const t0 = Date.now();
    const res = await gestor.listarCuentas();
    assert.equal(acpInvocado, false);
    assert.equal(res.activa, null);
    assert.deepEqual(res.cuentas, []);
    assert.deepEqual(res.models, []);
    assert.ok(Date.now() - t0 < 1000, 'listarCuentas sin cuentas no debe bloquearse');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('buscarCliAntigravity ignora el IDE (antigravity/antigravity.exe) y solo acepta el CLI agy', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trama-agy-cli-'));
  try {
    // Directorio que solo contiene el ejecutable del IDE Antigravity (NO agy)
    const soloIde = path.join(tmp, 'solo-ide');
    fs.mkdirSync(soloIde, { recursive: true });
    fs.writeFileSync(path.join(soloIde, 'antigravity'), '#!/bin/sh\n');
    fs.writeFileSync(path.join(soloIde, 'antigravity.exe'), '');
    fs.writeFileSync(path.join(soloIde, 'antigravity.cmd'), '');

    assert.equal(
      buscarCliAntigravity({ dirs: [soloIde], platform: 'darwin' }),
      null
    );
    assert.equal(
      buscarCliAntigravity({ dirs: [soloIde], platform: 'win32' }),
      null
    );

    // Directorio que contiene agy CLI
    const conAgy = path.join(tmp, 'con-agy');
    fs.mkdirSync(conAgy, { recursive: true });
    fs.writeFileSync(path.join(conAgy, 'agy'), '#!/bin/sh\n');
    fs.writeFileSync(path.join(conAgy, 'agy.cmd'), '');

    assert.equal(
      buscarCliAntigravity({ dirs: [soloIde, conAgy], platform: 'darwin' }),
      path.join(conAgy, 'agy')
    );
    assert.equal(
      buscarCliAntigravity({ dirs: [soloIde, conAgy], platform: 'win32' }),
      path.join(conAgy, 'agy.cmd')
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('iniciarLoginAcpNativo rechaza con error si el proceso ACP falla al iniciar en vez de fingir éxito', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trama-agy-fail-'));
  try {
    const brokenScript = path.join(tmp, 'broken-acp.mjs');
    fs.writeFileSync(brokenScript, 'console.error("Fallo simulado de ACP"); process.exit(1);\n', 'utf8');

    const gestor = new GestorCuentasAntigravity(path.join(tmp, 'app'), {
      lanzarAcp: (baseDir) => ({
        command: process.execPath,
        args: [brokenScript],
        env: { ...process.env, GEMINI_HOME: path.join(baseDir, 'data', 'antigravity') }
      }),
      resolverCredenciales: () => ({ clientId: null, clientSecret: null })
    });

    await assert.rejects(
      () => gestor.iniciarLoginOAuth(),
      /ACP-Login|Fallo simulado|se cerró/i
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('a pipe that breaks before the process ends still reports why it ended', async () => {
  const rpc = new RpcLineas('ACP-Prueba', process.execPath, ['-e', 'console.error("motivo real"); setTimeout(() => process.exit(3), 150)']);
  const pedido = rpc.request('initialize', {}, 5000);
  rpc.proc.stdin.emit('error', Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }));
  await assert.rejects(pedido, /se cerró \(código 3\): motivo real/);
});

test('a broken pipe with the process still alive is not left waiting', async () => {
  const rpc = new RpcLineas('ACP-Prueba', process.execPath, ['-e', 'setTimeout(() => {}, 20000)']);
  const pedido = rpc.request('initialize', {}, 15000);
  rpc.proc.stdin.emit('error', new Error('write EPIPE'));
  await assert.rejects(pedido, /EPIPE/);
});

test('lanzarAgyAcp encuentra el binario ACP en fallbackAppSupport aunque baseAppSupport sea un directorio temporal', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trama-agy-fallback-'));
  try {
    const tempBase = path.join(tmp, 'temp-login');
    const appBase = path.join(tmp, 'app-support');
    const parDir = path.join(appBase, 'piezas', 'agentes', 'antigravity', '1.4.1');
    fs.mkdirSync(parDir, { recursive: true });
    const binPath = path.join(parDir, nombreBinarioAcp());
    fs.writeFileSync(binPath, '#!/bin/sh\n');

    const res = lanzarAgyAcp(tempBase, undefined, appBase);
    assert.equal(res.command, binPath);
    assert.deepEqual(res.args, process.platform === 'linux' ? ['--uid='] : []);
    assert.equal(res.env.GEMINI_HOME, path.join(tempBase, 'data', 'antigravity'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('nombreBinarioAcp y nombreHarnessAcp usan .exe en Windows y .par en Unix', () => {
  assert.equal(nombreBinarioAcp('win32'), 'agy_acp_server.exe');
  assert.equal(nombreHarnessAcp('win32'), 'localharness_external.exe');
  assert.equal(nombreBinarioAcp('darwin'), 'agy_acp_server.par');
  assert.equal(nombreHarnessAcp('darwin'), 'localharness_external');
  assert.equal(nombreBinarioAcp('linux'), 'agy_acp_server.par');
  assert.ok(ANTIGRAVITY_ACP_RELEASES['win32-arm64']?.url);
  assert.ok(ANTIGRAVITY_ACP_RELEASES['win32-x64']?.url);
  assert.ok(ANTIGRAVITY_ACP_RELEASES['darwin-arm64']?.url);
});

test('asegurarAgyAcp valida SHA-256 y rechaza descargas corruptas', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trama-agy-dl-'));
  try {
    await assert.rejects(
      () => asegurarAgyAcp({
        baseAppSupport: tmp,
        platform: 'win32',
        arch: 'arm64',
        fetchImpl: async () => new Response(Buffer.from('corrupt-zip'), { status: 200 })
      }),
      /SHA-256|publica Google/i
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('iniciarLoginOAuth descarga ACP automáticamente con asegurarAcp si aún no estaba instalado', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trama-agy-autodl-'));
  try {
    const fakeScript = crearFakeAcpScript(tmp);
    let instalado = false;
    let descargas = 0;

    const gestor = new GestorCuentasAntigravity(path.join(tmp, 'app'), {
      asegurarAcp: async () => {
        descargas += 1;
        instalado = true;
        return fakeScript;
      },
      lanzarAcp: (baseDir) => {
        if (!instalado) throw new Error('No se encontró el CLI de Antigravity');
        return {
          command: process.execPath,
          args: [fakeScript],
          env: {
            ...process.env,
            GEMINI_HOME: path.join(baseDir, 'data', 'antigravity'),
            AGY_ACP_FORCE_FILE_STORAGE: '1'
          }
        };
      },
      resolverCredenciales: () => ({ clientId: null, clientSecret: null }),
      obtenerUserInfo: async () => ({
        email: 'win@ejemplo.com',
        name: 'Usuario Windows',
        picture: null
      })
    });

    const res = await gestor.iniciarLoginOAuth();
    assert.equal(descargas, 1);
    assert.equal(res.modo, 'acp-nativo');
    assert.match(res.authUrl || '', /^https:\/\/accounts\.google\.com\//);
    if (res.completado) await res.completado;

    const data = gestor.cargarCuentasData();
    assert.equal(data.activa, 'win@ejemplo.com');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('listarCuentas refreshes a stale model catalog in the background so new plan models appear', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trama-agy-stale-'));
  try {
    const app = path.join(tmp, 'app');
    let llamadas = 0;
    const gestor = new GestorCuentasAntigravity(app, {
      listarModelos: async () => {
        llamadas++;
        return { models: [{ id: 'gemini-4-carbon', name: 'Gemini 4 Carbon' }, { id: 'gemini-4-neon', name: 'Gemini 4 Neon' }], tier: { name: 'Google AI Pro' } };
      },
      resolverCredenciales: () => ({ clientId: null, clientSecret: null })
    });
    const email = 'ana@example.com';
    fs.writeFileSync(gestor.tokenFile, '{}');
    gestor.guardarCuentasData({
      activa: email,
      cuentas: [{ id: 'ana', email, nombre: 'Ana', token: {}, origen: 'oauth' }],
      catalogo: { email, models: [{ id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash' }], tier: null }
    });

    const primero = await gestor.listarCuentas();
    assert.deepEqual(primero.models.map((m) => m.id), ['gemini-3.8-flash'], 'answers at once with the cached catalog');
    assert.equal(primero.actualizando, true);

    await gestor.promesaCatalogo;
    assert.equal(llamadas, 1);
    const despues = await gestor.listarCuentas();
    assert.deepEqual(despues.models.map((m) => m.id), ['gemini-4-carbon', 'gemini-4-neon']);
    assert.equal(despues.actualizando, false);
    assert.deepEqual(gestor.cargarCuentasData().catalogo.models.map((m) => m.id), ['gemini-4-carbon', 'gemini-4-neon']);

    await gestor.listarCuentas();
    assert.equal(llamadas, 1, 'a fresh catalog is not read again');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('offline with no saved catalog: one background attempt per minute, so the UI stops asking', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trama-agy-offline-'));
  try {
    let llamadas = 0;
    const gestor = new GestorCuentasAntigravity(path.join(tmp, 'app'), {
      listarModelos: async () => { llamadas++; throw new Error('sin conexión'); },
      resolverCredenciales: () => ({ clientId: null, clientSecret: null })
    });
    const email = 'ana@example.com';
    fs.writeFileSync(gestor.tokenFile, '{}');
    gestor.guardarCuentasData({ activa: email, cuentas: [{ id: 'ana', email, nombre: 'Ana', token: {}, origen: 'oauth' }] });
    assert.equal((await gestor.listarCuentas()).actualizando, true);
    await gestor.promesaCatalogo;
    const segunda = await gestor.listarCuentas();
    const tercera = await gestor.listarCuentas();
    assert.equal(llamadas, 1);
    assert.equal(segunda.actualizando, false);
    assert.equal(tercera.actualizando, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the connector gets time to start on Windows, where its first answer took 42 s', () => {
  assert.ok(esperaArranqueAcp('win32') >= 90_000);
  assert.equal(esperaArranqueAcp('darwin'), 30_000);
  // Checking an account, signing in and reading the models wait the same for it to start.
  for (const f of ['acp-engine', 'cuentas-antigravity']) {
    const codigo = fs.readFileSync(new URL(`../resources/motor/${f}.mjs`, import.meta.url), 'utf8');
    for (const [, espera] of codigo.matchAll(/request\('initialize', \{[\s\S]*?\n\s*\}, ([^)]*\)?)\);/g)) assert.match(espera, /esperaArranqueAcp|180000/);
  }
});

test('on Windows the connector gets the standard root certificates, which a fresh Windows does not have yet', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'acp-ca-'));
  const previo = process.env.SSL_CERT_FILE;
  delete process.env.SSL_CERT_FILE;
  try {
    const exe = path.join(dir, 'agy'); fs.writeFileSync(exe, '');
    const { env } = lanzarAgyAcp(dir, exe, dir, 'win32');
    const pem = fs.readFileSync(env.SSL_CERT_FILE, 'utf8');
    assert.ok(pem.match(/-----BEGIN CERTIFICATE-----/g).length > 80);
    assert.equal(lanzarAgyAcp(dir, exe, dir, 'darwin').env.SSL_CERT_FILE, undefined, 'elsewhere nothing changes');
    process.env.SSL_CERT_FILE = '/mine.pem';
    assert.equal(lanzarAgyAcp(dir, exe, dir, 'win32').env.SSL_CERT_FILE, '/mine.pem', 'the one the user set wins');
  } finally {
    if (previo === undefined) delete process.env.SSL_CERT_FILE; else process.env.SSL_CERT_FILE = previo;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
