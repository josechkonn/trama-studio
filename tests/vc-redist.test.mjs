import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { urlVcRedist, validarCabeceraPE } from '../scripts/preparar-vc-redist.mjs';

test('urlVcRedist devuelve URLs oficiales de Microsoft para x64 y arm64', () => {
  assert.equal(urlVcRedist('x64'), 'https://aka.ms/vs/17/release/vc_redist.x64.exe');
  assert.equal(urlVcRedist('arm64'), 'https://aka.ms/vs/17/release/vc_redist.arm64.exe');
});

test('validarCabeceraPE exige firma MZ y tamaño mínimo', () => {
  assert.equal(validarCabeceraPE(Buffer.from('MZ' + 'x'.repeat(20))), false);
  const grande = Buffer.alloc(11 * 1024 * 1024);
  grande[0] = 0x4d;
  grande[1] = 0x5a;
  assert.equal(validarCabeceraPE(grande), true);

  const noMz = Buffer.alloc(11 * 1024 * 1024);
  assert.equal(validarCabeceraPE(noMz), false);
});

test('build/installer.nsh contiene macro customInstall con vc_redist.x64.exe y chequeo de msvcp140.dll', () => {
  const nsh = readFileSync(join(process.cwd(), 'build', 'installer.nsh'), 'utf8');
  assert.match(nsh, /!macro customInstall/);
  assert.match(nsh, /msvcp140\.dll/);
  assert.match(nsh, /vc_redist\.x64\.exe/);
  assert.match(nsh, /\/install \/passive \/norestart/);
});
