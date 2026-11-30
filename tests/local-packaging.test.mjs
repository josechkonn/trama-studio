import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const { scripts } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

for (const name of ['package:mac', 'package:mac:dmg', 'package:win', 'package:linux']) {
  test(`${name} embeds the runtime before building a local installer`, () => {
    const steps = scripts[name].split('&&').map((step) => step.trim())
    const pack = steps.findIndex((step) => step.startsWith('node scripts/empaquetar-video-runtime.mjs'))
    const installer = steps.findIndex((step) => step.includes('electron-builder'))
    assert.ok(pack >= 0 && pack < installer)
    assert.ok(steps[pack].split(/\s+/).includes('--embebido'))
    if (name !== 'package:mac') assert.match(steps[installer], /--publish never/)
    if (name === 'package:win') assert.match(steps[pack], /--arch x64/)
  })
}
