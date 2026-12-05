import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, chmodSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import os from 'node:os'
import express from 'express'
import { registerClaudeCodeRoutes, buildClaudeQueryOptions } from '../resources/motor/claude-engine.mjs'

test('the Claude account status is read once and then served from cache (refresh=1 reads again)', { skip: process.platform === 'win32' }, async () => {
  const dir = mkdtempSync(join(os.tmpdir(), 'trama-claude-cache-'))
  const contador = join(dir, 'llamadas')
  const bin = join(dir, 'claude')
  writeFileSync(bin, `#!/bin/sh\necho x >> "${contador}"\necho '{"loggedIn": false}'\nexit 1\n`)
  chmodSync(bin, 0o755)
  const antes = process.env.TRAMA_CLAUDE_BIN
  process.env.TRAMA_CLAUDE_BIN = bin
  const app = express()
  const rutas = registerClaudeCodeRoutes(app)
  const srv = app.listen(0)
  const url = `http://127.0.0.1:${srv.address().port}/api/claude-code/status`
  const llamadas = () => (existsSync(contador) ? readFileSync(contador, 'utf8').trim().split('\n').length : 0)
  try {
    const a = await (await fetch(url)).json()
    assert.equal(a.success, true)
    assert.equal(a.account, null)
    assert.deepEqual(a.models, [])
    await (await fetch(url)).json()
    assert.equal(llamadas(), 1, 'second read answered from cache')
    await (await fetch(`${url}?refresh=1`)).json()
    assert.equal(llamadas(), 2)
  } finally {
    srv.close()
    rutas.close()
    if (antes === undefined) delete process.env.TRAMA_CLAUDE_BIN; else process.env.TRAMA_CLAUDE_BIN = antes
    rmSync(dir, { recursive: true, force: true })
  }
})

test('buildClaudeQueryOptions isolates SDK settings/MCPs and forwards maxTurns only when positive integer', () => {
  const controller = new AbortController()
  const base = buildClaudeQueryOptions({
    cwd: '/tmp/ws',
    modelId: 'claude-sonnet-4-6',
    binary: '/usr/local/bin/claude',
    effort: 'medium',
    controller,
    instructions: 'be brief',
    mcpExtra: [],
    maxTurns: 50
  })
  assert.deepEqual(base.settingSources, [])
  assert.equal(base.strictMcpConfig, true)
  assert.equal(base.maxTurns, 50)
  assert.equal(base.effort, 'medium')
  assert.equal(base.mcpServers, undefined)

  const sinTope = buildClaudeQueryOptions({
    cwd: '/tmp/ws',
    modelId: 'claude-sonnet-4-6',
    binary: '/usr/local/bin/claude',
    controller,
    maxTurns: 0
  })
  assert.equal('maxTurns' in sinTope, false)
})
