import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { formatearErrorClaude } from '../resources/motor/claude-engine.mjs';

const SERVER_PATH = fileURLToPath(new URL('../server.mjs', import.meta.url));

test('server.mjs importa renameSync desde node:fs para asegurarInstaladorVoiceStudio', () => {
  const src = readFileSync(SERVER_PATH, 'utf8');
  assert.match(src, /import\s*\{[^}]*\brenameSync\b[^}]*\}\s*from\s*['"]node:fs['"]/);
});

test('formatearErrorClaude muestra aviso claro en Windows cuando el sandbox no está disponible', () => {
  const raw = 'Claude Code returned an error result: Sandbox required but unavailable: sandbox is enabled but the Windows sandbox is not active on this session (feature gate off). Set sandbox.failIfUnavailable=false to allow unsandboxed execution.';
  const winMsg = formatearErrorClaude(raw, 'win32');
  assert.match(winMsg, /Windows/);
  assert.match(winMsg, /WSL2/);
  assert.match(winMsg, /Antigravity|Codex|Cursor/);

  // En macOS/Linux u otros errores mantiene el mensaje original.
  assert.equal(formatearErrorClaude(raw, 'darwin'), raw);
  assert.equal(formatearErrorClaude('Error de red', 'win32'), 'Error de red');
});

test('en Windows el motor Claude Code no ofrece modelos y explica por qué; en otras plataformas no cambia', async () => {
  const { estadoClaudePorPlataforma } = await import('../resources/motor/claude-engine.mjs');
  const cuenta = { account: { email: 'a@b.c' }, models: [{ id: 'x' }], usage: null };
  const win = estadoClaudePorPlataforma(cuenta, 'win32');
  assert.deepEqual(win.models, []);
  assert.match(win.noDisponible, /Windows/);
  assert.match(win.noDisponible, /Antigravity|Codex|Cursor/);
  assert.equal(estadoClaudePorPlataforma(cuenta, 'darwin'), cuenta);
});
