import test from 'node:test'
import assert from 'node:assert/strict'
import { actualizarVersionReadme } from '../scripts/actualizar-readme-version.mjs'

const base = [
  '<a href="https://github.com/josechkonn/trama-studio/releases/download/v1.1.0/TRAMA-Studio-1.1.0-mac-arm64.dmg">',
  '| Plataforma | Instalador (`v1.1.0`) | Notas |',
  '| **Linux** | [TRAMA-Studio-1.1.0-linux-amd64.deb](https://github.com/josechkonn/trama-studio/releases/download/v1.1.0/TRAMA-Studio-1.1.0-linux-amd64.deb) | `sudo dpkg -i TRAMA-Studio-1.1.0-linux-amd64.deb` |',
  'Electron 45 · React 19 · Node 22+'
].join('\n')

test('rewrites download links, file names and the table version to the new version', () => {
  const out = actualizarVersionReadme(base, '1.2.0')
  assert.ok(out.includes('releases/download/v1.2.0/TRAMA-Studio-1.2.0-mac-arm64.dmg'))
  assert.ok(out.includes('Instalador (`v1.2.0`)'))
  assert.ok(out.includes('sudo dpkg -i TRAMA-Studio-1.2.0-linux-amd64.deb'))
  assert.ok(!out.includes('1.1.0'))
})

test('leaves unrelated version numbers untouched', () => {
  const out = actualizarVersionReadme(base, '1.2.0')
  assert.ok(out.includes('Electron 45 · React 19 · Node 22+'))
})

test('is idempotent when the README already has the version', () => {
  const una = actualizarVersionReadme(base, '1.2.0')
  assert.equal(actualizarVersionReadme(una, '1.2.0'), una)
})

test('rejects an invalid version', () => {
  assert.throws(() => actualizarVersionReadme(base, 'latest'), /versión/i)
})
