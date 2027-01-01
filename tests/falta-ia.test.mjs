import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { crearRegistroSinIA, errorSinIA, esSinIA, primeraIAQueResponda } from '../resources/motor/falta-ia.mjs';
import { lanzarAgyAcp, sesionCliAntigravity } from '../resources/motor/acp-engine.mjs';
import { GestorCuentasAntigravity } from '../resources/motor/cuentas-antigravity.mjs';
import { crearProveedoresIA } from '../resources/motor/proveedores-ia.mjs';

const carpeta = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trama-falta-ia-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('with no AI connected the error is the common one; a connected AI that fails shows its own', async () => {
  const sin = (m) => { throw errorSinIA(m, 'Conecta ' + m); };
  await assert.rejects(primeraIAQueResponda(['a', 'b'], sin), (e) => esSinIA(e) && e.motor === '' && /ninguna IA/.test(e.message));
  await assert.rejects(primeraIAQueResponda(['a', 'b'], (m) => { if (m === 'a') return sin(m); throw new Error('límite de uso'); }), (e) => !esSinIA(e) && /límite/.test(e.message));
  assert.equal(await primeraIAQueResponda(['a', 'a', null, async () => 'b'], (m) => m === 'a' ? sin(m) : m), 'b');
});

test('only a missing connection asks the interface to open Settings, and each time counts', () => {
  const r = crearRegistroSinIA();
  r.anotar(new Error('sin red'));
  assert.deepEqual(r.leer(), { numero: 0, motor: '' });
  r.anotar(errorSinIA('codex', 'x')); r.anotar(errorSinIA('claude', 'x'));
  assert.deepEqual(r.leer(), { numero: 2, motor: 'claude' });
});

test('a provider without a key is a missing connection of «Más IA»', (t) => {
  const p = crearProveedoresIA({ dir: carpeta(t) });
  assert.throws(() => p.entorno('claude-code:@openrouter/x/y'), (e) => esSinIA(e) && e.motor === 'otras-ia');
});

/** An ACP program that answers session/new, with or without an open session. */
function agyFalso(dir, conSesion) {
  const guion = path.join(dir, `agy-${conSesion}.mjs`);
  fs.writeFileSync(guion, `
import readline from 'node:readline';
readline.createInterface({ input: process.stdin }).on('line', (l) => {
  const m = JSON.parse(l), decir = (x) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, ...x }) + '\\n');
  if (m.method === 'session/new') decir(${conSesion} ? { result: { sessionId: 's1' } } : { error: { code: -32000, message: 'Authentication required' } });
  else decir({ result: {} });
});`);
  return { command: process.execPath, args: [guion], env: process.env };
}

test('the session of the agy program is recognised without opening a browser', async (t) => {
  const dir = carpeta(t);
  assert.equal(await sesionCliAntigravity({ lanzar: () => agyFalso(dir, true) }), true);
  assert.equal(await sesionCliAntigravity({ lanzar: () => agyFalso(dir, false) }), false);
  assert.equal(await sesionCliAntigravity({ lanzar: () => null }), false, 'no agy on this computer');
});

test('Detect session accepts a session open in agy, and without accounts nor agy Antigravity is not connected (issue 40)', async (t) => {
  const dir = carpeta(t), opciones = { resolverCredenciales: () => ({ clientId: null, clientSecret: null }) };
  const con = new GestorCuentasAntigravity(path.join(dir, 'con'), { ...opciones, sesionCli: async () => true });
  assert.equal(await con.conectada(), true);
  assert.equal((await con.listarCuentas()).sesionCli, true);
  const sin = new GestorCuentasAntigravity(path.join(dir, 'sin'), { ...opciones, sesionCli: async () => false });
  assert.equal(await sin.conectada(), false);
  assert.equal((await sin.listarCuentas()).sesionCli, false);
});

test('when agy does not answer, the next messages do not wait for it again; detecting the session does ask', async (t) => {
  let veces = 0;
  const gestor = new GestorCuentasAntigravity(path.join(carpeta(t), 'app'), {
    resolverCredenciales: () => ({ clientId: null, clientSecret: null }),
    sesionCli: async () => { veces++; return veces < 2 ? null : true; }
  });
  assert.equal(await gestor.conectada(), true, 'only the turn itself can tell');
  assert.equal(await gestor.conectada(), true);
  assert.equal(veces, 1);
  assert.equal(await gestor.conectada({ denuevo: true }), true);
  assert.equal(veces, 2);
  assert.equal((await gestor.listarCuentas()).sesionCli, true);
});

test('signing in uses the official connector, never the agy program: that one keeps its session in the Keychain (issue 40)', async (t) => {
  const dir = carpeta(t), pedidos = [];
  let instalado = false;
  const gestor = new GestorCuentasAntigravity(path.join(dir, 'app'), {
    resolverCredenciales: () => ({ clientId: null, clientSecret: null }),
    asegurarAcp: async () => { instalado = true; },
    lanzarAcp: () => {
      pedidos.push(instalado);
      if (!instalado) return { command: 'no-debe-lanzarse', args: ['acp'], env: {}, cli: true };
      throw new Error('conector oficial');
    }
  });
  await assert.rejects(gestor.iniciarLoginOAuth(), /conector|Antigravity/);
  assert.deepEqual(pedidos, [false, true]);
});

test('without a TRAMA account the chat keeps using a session open in agy after the connector is downloaded', { skip: process.platform === 'win32' }, (t) => {
  const dir = carpeta(t), app = path.join(dir, 'app'), bin = path.join(dir, 'bin');
  fs.mkdirSync(bin); fs.writeFileSync(path.join(bin, 'agy'), '');
  const oficial = lanzarOficial(app);
  const buscarCli = () => path.join(bin, 'agy');
  assert.equal(lanzarAgyAcp(app, undefined, app, process.platform, { buscarCli }).cli, true);
  fs.writeFileSync(path.join(app, 'data', 'antigravity', 'antigravity-acp', 'acp_token.json'), '{}');
  const r = lanzarAgyAcp(app, undefined, app, process.platform, { buscarCli });
  assert.equal(r.command, oficial);
  assert.equal(r.cli, false);
  assert.equal(lanzarAgyAcp(path.join(dir, 'login'), undefined, app, process.platform, { buscarCli }).command, oficial, 'a login folder always uses the connector');
});

function lanzarOficial(app) {
  const dir = path.join(app, 'piezas', 'agentes', 'antigravity', '1.4.1');
  fs.mkdirSync(dir, { recursive: true });
  const exe = path.join(dir, 'agy_acp_server.par');
  fs.writeFileSync(exe, '');
  return exe;
}
