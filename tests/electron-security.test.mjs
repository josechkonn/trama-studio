import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('electron/main.js keeps webSecurity enabled alongside contextIsolation and nodeIntegration=false', () => {
  const src = readFileSync(new URL('../electron/main.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /webSecurity\s*:\s*false/, 'webSecurity must not be disabled');
  assert.match(src, /nodeIntegration\s*:\s*false/);
  assert.match(src, /contextIsolation\s*:\s*true/);
});
