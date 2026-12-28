// Claude Code updater: verified download, safe activation and fallback, against a fake npm registry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';
import { crearActualizadorClaude, esMasNueva } from '../resources/motor/claude-actualizador.mjs';
import { binarioTar } from '../resources/motor/plataforma.mjs';

const REG = 'https://registro.prueba', PAQ = '@anthropic-ai/claude-agent-sdk-prueba';
async function montar(t, version, { danado = false, probar, alActivar } = {}) {
  const raiz = await fs.mkdtemp(join(os.tmpdir(), 'claude-act-'));
  t.after(() => fs.rm(raiz, { recursive: true, force: true }));
  const pub = { version, danado, descargas: 0 };
  const pedir = async url => {
    const base = join(raiz, 'origen');
    await fs.mkdir(join(base, 'package'), { recursive: true });
    await fs.writeFile(join(base, 'package', 'claude'), `binario ${pub.version}`);
    execFileSync(binarioTar(), ['-czf', join(base, 'p.tgz'), '-C', base, 'package']);
    if (String(url).endsWith('/latest')) {
      pub.tgz = await fs.readFile(join(base, 'p.tgz'));
      return Response.json({ version: pub.version, dist: { tarball: `${REG}/${PAQ}/-/p.tgz`, integrity: `sha512-${createHash('sha512').update(pub.tgz).digest('base64')}` } });
    }
    pub.descargas++;
    return new Response(pub.danado ? Buffer.concat([pub.tgz, Buffer.from('x')]) : pub.tgz);
  };
  const dir = join(raiz, 'claude');
  const crear = (versionIncluida = '0.3.319') => crearActualizadorClaude({ dir, paquete: PAQ, versionIncluida, ejecutable: 'claude', registro: REG, pedir, probar, alActivar });
  return { dir, pub, crear };
}

test('versions compare by number, not as text', () => {
  assert.equal(esMasNueva('0.3.358', '0.3.99'), true);
  assert.equal(esMasNueva('0.3.9', '0.3.10'), false);
  assert.equal(esMasNueva('0.3.1', '0.3.1'), false);
});

test('a new version is downloaded once, tried, activated and remembered', async t => {
  const probados = [], avisos = [];
  const { dir, pub, crear } = await montar(t, '0.3.358', { probar: async b => { probados.push(await fs.readFile(b, 'utf8')); }, alActivar: v => avisos.push(v) });
  const a = crear();
  assert.equal(a.activa(), null);
  assert.equal((await a.buscar()).hayNueva, true);
  await Promise.all([a.actualizar(), a.actualizar()]);
  assert.equal(pub.descargas, 1);
  assert.deepEqual([probados, avisos], [['binario 0.3.358'], ['0.3.358']]);
  assert.deepEqual(crear().activa(), { version: '0.3.358', binario: join(dir, '0.3.358', 'claude') });
  assert.equal((await a.actualizar()).hayNueva, false);
  assert.equal(pub.descargas, 1);
  // A newer TRAMA brings its own newer binary: that one wins.
  assert.equal(crear('0.3.400').activa(), null);
  // The previous version survives one update (it may be running) and leaves on the next.
  pub.version = '0.3.360'; await a.actualizar();
  assert.equal(existsSync(join(dir, '0.3.358')), true);
  pub.version = '0.3.361'; await a.actualizar();
  assert.equal(existsSync(join(dir, '0.3.358')), false);
  assert.equal(a.activa().version, '0.3.361');
});

test('a damaged download or a version that does not work leaves the current one active', async t => {
  let funciona = false;
  const { dir, pub, crear } = await montar(t, '0.3.358', { danado: true, probar: async () => { if (!funciona) throw new Error('no arranca'); } });
  const a = crear();
  await assert.rejects(a.actualizar(), /firma/);
  assert.deepEqual((await fs.readdir(dir)), []);
  pub.danado = false;
  await assert.rejects(a.actualizar(), /no arranca/);
  assert.equal(a.activa(), null);
  assert.match(a.estado().error, /no arranca/);
  funciona = true;
  await a.actualizar();
  assert.equal(a.activa().version, '0.3.358');
  assert.equal(a.estado().error, null);
});

test('another SDK line is never installed: it asks for a new TRAMA', async t => {
  const { pub, crear } = await montar(t, '0.4.0');
  const e = await crear().actualizar();
  assert.deepEqual([e.hayNueva, e.requiereTrama, pub.descargas], [false, true, 0]);
});
