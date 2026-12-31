import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildClaudeQueryOptions } from '../resources/motor/claude-engine.mjs'
import { buscarEnTikTok } from '../resources/motor/creador/tiktok.mjs'
import { conTikTok, mcpCreador } from '../resources/motor/creador/creador-mcp.mjs'

const VIDEO = { id: '77', url: 'https://www.tiktok.com/@trua.mp4/video/77', titulo: 'Coraje', vistas: 9, audioNombre: '7 Weeks 3 Days' }

test('Claude can search and read the web without asking, with or without MCPs', () => {
  const base = { cwd: '/tmp/p', modelId: 'm', binary: 'b', controller: new AbortController(), plataforma: 'darwin' }
  assert.deepEqual(buildClaudeQueryOptions(base).allowedTools, ['WebSearch', 'WebFetch'])
  const con = buildClaudeQueryOptions({ ...base, mcpExtra: [{ name: 'creador-trama', command: 'node' }] })
  assert.deepEqual(con.allowedTools, ['WebSearch', 'WebFetch', 'mcp__creador-trama'])
})

test('buscarEnTikTok lists any channel for free, without keys', async () => {
  const pedidos = []
  const r = await buscarEnTikTok({ cuentas: ['trua.mp4', 'https://www.tiktok.com/@trua.mp4?lang=es'], maximo: 5 }, {
    leerPerfil: async (h, o) => { pedidos.push([h, o.maxVideos]); return [VIDEO] }
  })
  assert.deepEqual(pedidos, [['@trua.mp4', 5]])
  assert.equal(r.videos[0].url, VIDEO.url)
  assert.equal(r.videos[0].audioNombre, '7 Weeks 3 Days')
  assert.deepEqual(r.avisos, [])
})

test('buscarEnTikTok says what failed, and how to search by words without a key', async () => {
  const r = await buscarEnTikTok({ cuentas: ['@nadie'], palabras: 'pov personajes de la infancia' }, {
    leerPerfil: async () => { throw new Error('Unable to extract') }
  })
  assert.deepEqual(r.videos, [])
  assert.match(r.avisos.join('\n'), /@nadie.*Unable to extract/)
  assert.match(r.avisos.join('\n'), /site:tiktok\.com pov personajes de la infancia/)
  await assert.rejects(buscarEnTikTok({}), /cuentas o palabras/)
})

test('buscarEnTikTok searches by words when there is a key', async () => {
  const r = await buscarEnTikTok({ palabras: 'club penguin' }, {
    claves: { scrapeCreators: 'k' },
    fetchImpl: async (url) => {
      assert.match(url, /search\/keyword\?query=club%20penguin/)
      return { ok: true, json: async () => ({ data: [{ id: '5', handle: 'a', desc: 'x' }] }) }
    }
  })
  assert.equal(r.videos.length, 1)
  assert.deepEqual(r.avisos, [])
})

test('project chats get the TikTok tools; internal jobs and Creator Mode are left as they were', () => {
  const datos = { proyecto: '/tmp/p', appSupport: '/tmp/a', workspace: '/tmp/w' }
  const chat = conTikTok({ projectId: 'proj_1', text: 'hola' }, datos)
  assert.equal(chat.mcpExtra[0].name, 'creador-trama')
  assert.equal(chat.mcpExtra[0].env.TRAMA_SOLO_TIKTOK, '1')
  assert.match(chat.text, /^hola\n[\s\S]*buscar_en_tiktok/)

  for (const projectId of ['tramos-proj_1-9', 'creador-nicho-1', undefined]) {
    const interno = { projectId, text: 'hola' }
    assert.equal(conTikTok(interno, datos), interno)
  }
  const creador = { projectId: 'proj_1', text: 'hola', mcpExtra: mcpCreador(datos) }
  assert.equal(conTikTok(creador, datos), creador)
  assert.equal(creador.mcpExtra[0].env.TRAMA_SOLO_TIKTOK, undefined)
})

test('server.mjs gives every chat turn the TikTok tools', () => {
  const src = readFileSync(new URL('../server.mjs', import.meta.url), 'utf8')
  const cuerpo = src.slice(src.indexOf('async function ejecutarAcp('), src.indexOf('const registro=crearRegistro('))
  assert.match(cuerpo, /body=conTikTok\(body,/)
})

const listar = (extra) => new Promise((ok, mal) => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-tt-'))
  const hijo = spawn(process.execPath, ['resources/motor/creador/creador-mcp.mjs'], {
    env: { ...process.env, TRAMA_APP_SUPPORT: dir, TRAMA_PROYECTO: dir, ...extra }
  })
  const fuera = {}
  hijo.on('error', mal)
  createInterface({ input: hijo.stdout }).on('line', (l) => {
    const m = JSON.parse(l)
    fuera[m.id] = m.result
    if (fuera[1] && fuera[2]) { hijo.kill(); rmSync(dir, { recursive: true, force: true }); ok(fuera) }
  })
  hijo.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })}\n`)
  hijo.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'gestionar_watchlist', arguments: {} } })}\n`)
})

test('the TikTok-only server offers just search and dissection, and refuses the account tools', async () => {
  const solo = await listar({ TRAMA_SOLO_TIKTOK: '1' })
  assert.deepEqual(solo[1].tools.map((t) => t.name).sort(), ['buscar_en_tiktok', 'descargar_y_diseccionar_video'])
  assert.equal(solo[2].isError, true)
  const todo = await listar({ TRAMA_SOLO_TIKTOK: '' })
  assert.ok(todo[1].tools.some((t) => t.name === 'perfil_creador') && todo[1].tools.some((t) => t.name === 'buscar_en_tiktok'))
  assert.notEqual(todo[2].isError, true)
})
