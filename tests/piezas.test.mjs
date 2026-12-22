import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, statSync, rmSync, chmodSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import {
  MANIFIESTO_FFMPEG,
  FILTROS_REQUERIDOS,
  ffmpegCompleto,
  descargar,
  instalarFfmpeg,
  asegurarFfmpeg,
  instalarNavegadorRender,
  asegurarNavegadorRender
} from '../resources/motor/piezas.mjs'

const sha = (buf) => createHash('sha256').update(buf).digest('hex')

function fakeFfmpegScript({ sinDrawtext = false } = {}) {
  const filtros = FILTROS_REQUERIDOS.filter(f => !(sinDrawtext && f === 'drawtext')).map(f => ` ... ${f}  V->V  x`).join('\n')
  return `#!/bin/sh
case "$*" in
  *-filters*) printf '%s\\n' "${filtros.replace(/\n/g, '\\n')}" ;;
  *-encoders*) printf ' V..... libx264  x264\\n A..... aac  AAC\\n' ;;
  *) echo "ffmpeg version test" ;;
esac
`
}

function servir(archivos) {
  return new Promise(ok => {
    const srv = createServer((req, res) => {
      const cuerpo = archivos[req.url]
      if (!cuerpo) { res.writeHead(404); return res.end() }
      res.writeHead(200, { 'content-length': cuerpo.length })
      res.end(cuerpo)
    }).listen(0, '127.0.0.1', () => ok({ srv, base: `http://127.0.0.1:${srv.address().port}` }))
  })
}

test('macOS Intel has a second ffmpeg source (evermeet rate-limits shared IPs with HTTP 429)', () => {
  for (const p of MANIFIESTO_FFMPEG['darwin-x64']) {
    assert.ok(p.alternativas?.length, p.url)
    for (const a of p.alternativas) { assert.match(a.url, /^https:\/\//); assert.match(a.sha256, /^[0-9a-f]{64}$/) }
  }
})

test('every macOS ffmpeg piece can fall back to another host when its source is down (osxexperts.net stopped resolving)', () => {
  for (const clave of ['darwin-arm64', 'darwin-x64']) {
    for (const p of MANIFIESTO_FFMPEG[clave]) {
      const hosts = [p.url, ...(p.alternativas || []).map(a => a.url)].map(u => new URL(u).host)
      assert.ok(new Set(hosts).size >= 2, `${clave}: ${p.url} has no mirror on another host`)
      for (const a of p.alternativas) assert.match(a.sha256, /^[0-9a-f]{64}$/)
    }
  }
})

test('the pinned manifest covers every supported OS/arch with https URLs and sha256', () => {
  for (const clave of ['darwin-arm64', 'darwin-x64', 'win32-x64', 'win32-arm64', 'linux-x64', 'linux-arm64']) {
    const piezas = MANIFIESTO_FFMPEG[clave]
    assert.ok(piezas?.length, `missing ${clave}`)
    for (const p of piezas) {
      assert.match(p.url, /^https:\/\//)
      assert.match(p.sha256, /^[0-9a-f]{64}$/)
    }
    const nombres = piezas.flatMap(p => p.contiene)
    assert.ok(nombres.includes('ffmpeg') && nombres.includes('ffprobe'), `${clave} needs ffmpeg and ffprobe`)
  }
})

test('ffmpegCompleto reports the missing filters (e.g. Homebrew without drawtext) and a missing binary', async () => {
  const ejecutar = async (bin, args) => ({ stdout: args.includes('-filters')
    ? FILTROS_REQUERIDOS.filter(f => f !== 'drawtext').map(f => ` T.. ${f}  V->V`).join('\n')
    : ' V..... libx264 x264\n A..... aac AAC\n' })
  assert.deepEqual(await ffmpegCompleto('ffmpeg', { ejecutar }), { ok: false, faltan: ['drawtext'] })
  const nada = await ffmpegCompleto('ffmpeg', { ejecutar: async () => { throw new Error('ENOENT') } })
  assert.equal(nada.ok, false)
  assert.deepEqual(nada.faltan, ['ffmpeg'])
})

test('descargar verifies sha256, reports progress, and leaves nothing behind on a bad hash', async () => {
  const cuerpo = Buffer.from('x'.repeat(200_000))
  const { srv, base } = await servir({ '/a.bin': cuerpo })
  const dir = mkdtempSync(join(tmpdir(), 'trama-dl-'))
  try {
    const progreso = []
    const destino = join(dir, 'a.bin')
    await descargar(`${base}/a.bin`, destino, { sha256: sha(cuerpo), onProgreso: p => progreso.push(p) })
    assert.equal(readFileSync(destino).length, cuerpo.length)
    assert.ok(progreso.length > 0 && progreso.at(-1).bajados === cuerpo.length && progreso.at(-1).total === cuerpo.length)

    const malo = join(dir, 'b.bin')
    await assert.rejects(descargar(`${base}/a.bin`, malo, { sha256: '0'.repeat(64) }), /sha256/)
    assert.ok(!existsSync(malo) && !existsSync(`${malo}.part`))
    await assert.rejects(descargar(`${base}/no-existe`, join(dir, 'c.bin'), { sha256: sha(cuerpo) }), /404/)
  } finally {
    srv.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('descargar retries rate limits (429/503) with backoff, honoring Retry-After, then gives up clearly', async () => {
  const cuerpo = Buffer.from('ok'.repeat(1000))
  let intentos = 0
  const srv = await new Promise(ok => { const s = createServer((q, r) => {
    intentos++
    if (q.url === '/siempre-429' || intentos < 3) { r.writeHead(q.url === '/siempre-429' ? 429 : (intentos === 1 ? 429 : 503), { 'retry-after': '1' }); return r.end() }
    r.writeHead(200, { 'content-length': cuerpo.length }); r.end(cuerpo)
  }).listen(0, '127.0.0.1', () => ok(s)) })
  const base = `http://127.0.0.1:${srv.address().port}`
  const dir = mkdtempSync(join(tmpdir(), 'trama-dl-'))
  const esperas = []
  try {
    await descargar(`${base}/a`, join(dir, 'a'), { sha256: sha(cuerpo), esperar: async ms => { esperas.push(ms) } })
    assert.equal(intentos, 3)
    assert.deepEqual(esperas, [1000, 1000], 'Retry-After seconds are honored')
    await assert.rejects(descargar(`${base}/siempre-429`, join(dir, 'b'), { sha256: sha(cuerpo), esperar: async () => {} }), /429/)
  } finally {
    srv.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('descargar retries a dropped connection a couple of times and names the reason when it gives up', async () => {
  const cuerpo = Buffer.from('ok')
  const dir = mkdtempSync(join(tmpdir(), 'trama-red-'))
  const sinRed = () => Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('Connect Timeout Error'), { code: 'UND_ERR_CONNECT_TIMEOUT' }) })
  let intentos = 0
  try {
    const cae1 = async () => { if (++intentos < 2) throw sinRed(); return new Response(cuerpo) }
    await descargar('https://ejemplo.test/a', join(dir, 'a'), { sha256: sha(cuerpo), fetchImpl: cae1, esperar: async () => {} })
    assert.equal(intentos, 2)
    intentos = 0
    await assert.rejects(descargar('https://ejemplo.test/b', join(dir, 'b'), { fetchImpl: async () => { intentos++; throw sinRed() }, esperar: async () => {} }), /ejemplo\.test\/b.*Connect Timeout Error/)
    assert.equal(intentos, 3)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('instalarFfmpeg falls back to the next mirror when a source fails', { skip: process.platform === 'win32' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-ff-'))
  const tar = empaquetar(dir)
  const { srv, base } = await servir({ '/espejo.tar.gz': tar })
  try {
    const manifiesto = { 'test-x': [{ url: `${base}/caido.tar.gz`, sha256: sha(tar), contiene: ['ffmpeg', 'ffprobe'], alternativas: [{ url: `${base}/espejo.tar.gz`, sha256: sha(tar) }] }] }
    const r = await instalarFfmpeg({ dir: join(dir, 'bin'), clave: 'test-x', manifiesto, env: {}, plataforma: 'linux', esperar: async () => {} })
    assert.ok(existsSync(r.ffmpeg))
  } finally {
    srv.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

function empaquetar(dir, opciones) {
  const raiz = join(dir, 'src', 'ffmpeg-build', 'bin')
  mkdirSync(raiz, { recursive: true })
  for (const n of ['ffmpeg', 'ffprobe']) { writeFileSync(join(raiz, n), fakeFfmpegScript(opciones)); chmodSync(join(raiz, n), 0o755) }
  const archivo = join(dir, 'build.tar.gz')
  execFileSync('tar', ['-czf', archivo, '-C', join(dir, 'src'), 'ffmpeg-build'])
  return readFileSync(archivo)
}

test('instalarFfmpeg downloads, verifies, extracts nested binaries into the bin dir and publishes them', { skip: process.platform === 'win32' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-ff-'))
  const tar = empaquetar(dir)
  const { srv, base } = await servir({ '/build.tar.gz': tar })
  const env = {}
  try {
    const manifiesto = { 'test-x': [{ url: `${base}/build.tar.gz`, sha256: sha(tar), contiene: ['ffmpeg', 'ffprobe'] }] }
    const bin = join(dir, 'bin')
    const r = await instalarFfmpeg({ dir: bin, clave: 'test-x', manifiesto, env, plataforma: 'linux' })
    assert.equal(r.ffmpeg, join(bin, 'ffmpeg'))
    assert.equal(r.ffprobe, join(bin, 'ffprobe'))
    assert.ok(statSync(r.ffmpeg).mode & 0o111, 'executable')
    assert.equal(env.TRAMA_FFMPEG_BIN, r.ffmpeg)
    assert.equal(env.TRAMA_FFPROBE_BIN, r.ffprobe)
    assert.ok(existsSync(join(bin, 'ffmpeg.json')))
    assert.ok(!existsSync(join(bin, '.descarga')), 'temporary files removed')
  } finally {
    srv.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('instalarFfmpeg refuses a build that lacks required filters', { skip: process.platform === 'win32' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-ff-'))
  const tar = empaquetar(dir, { sinDrawtext: true })
  const { srv, base } = await servir({ '/build.tar.gz': tar })
  try {
    const manifiesto = { 'test-x': [{ url: `${base}/build.tar.gz`, sha256: sha(tar), contiene: ['ffmpeg', 'ffprobe'] }] }
    await assert.rejects(instalarFfmpeg({ dir: join(dir, 'bin'), clave: 'test-x', manifiesto, env: {}, plataforma: 'linux' }), /drawtext/)
    assert.ok(!existsSync(join(dir, 'bin', 'ffmpeg')), 'an incomplete build is not left installed')
  } finally {
    srv.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('instalarFfmpeg fails clearly when there is no build for this OS', async () => {
  await assert.rejects(instalarFfmpeg({ dir: tmpdir(), clave: 'sunos-sparc', manifiesto: {}, env: {} }), /sunos-sparc/)
})

function runtimeFalso(dir, cuerpo) {
  const renderer = join(dir, 'runtime', 'node_modules', '@remotion', 'renderer')
  mkdirSync(renderer, { recursive: true })
  writeFileSync(join(renderer, 'package.json'), JSON.stringify({ name: '@remotion/renderer', main: 'index.js' }))
  writeFileSync(join(renderer, 'index.js'), cuerpo)
  return join(dir, 'runtime')
}

test('instalarNavegadorRender runs Remotion ensureBrowser from the app-data folder so Chrome lands there, with progress', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-chrome-'))
  try {
    const runtimeDir = runtimeFalso(dir, `
      const fs = require('node:fs'), path = require('node:path')
      exports.ensureBrowser = async ({ onBrowserDownload }) => {
        const { onProgress } = onBrowserDownload({ chromeMode: 'headless-shell' })
        onProgress({ percent: 0.5, downloadedBytes: 50, totalSizeInBytes: 100 })
        onProgress({ percent: 1, downloadedBytes: 100, totalSizeInBytes: 100 })
        const exe = path.join(process.cwd(), 'node_modules', '.remotion', 'chrome-headless-shell', 'x', 'chrome-headless-shell')
        fs.mkdirSync(path.dirname(exe), { recursive: true }); fs.writeFileSync(exe, '')
        return { type: 'local-puppeteer-browser', path: exe }
      }`)
    const base = join(dir, 'piezas', 'remotion')
    const progreso = []
    const r = await instalarNavegadorRender({ runtimeDir, base, onProgreso: p => progreso.push(p) })
    assert.equal(realpathSync(r.ruta), realpathSync(join(base, 'node_modules', '.remotion', 'chrome-headless-shell', 'x', 'chrome-headless-shell')))
    assert.ok(existsSync(r.ruta))
    assert.ok(existsSync(join(base, 'package.json')), 'package.json anchors the download folder')
    assert.deepEqual(progreso.map(p => p.bajados), [50, 100])
    assert.equal(progreso[0].total, 100)

    const relativo = relative(process.cwd(), runtimeDir)
    const r2 = await instalarNavegadorRender({ runtimeDir: relativo, base: join(dir, 'otra') })
    assert.ok(existsSync(r2.ruta), 'a runtime path relative to the server cwd still works from the child cwd')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('instalarNavegadorRender reports Remotion errors and a missing runtime clearly', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-chrome-'))
  try {
    const runtimeDir = runtimeFalso(dir, `exports.ensureBrowser = async () => { throw new Error('sin red') }`)
    await assert.rejects(instalarNavegadorRender({ runtimeDir, base: join(dir, 'b') }), /sin red/)
    await assert.rejects(instalarNavegadorRender({ runtimeDir: join(dir, 'no-existe'), base: join(dir, 'c') }), /runtime de video/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('asegurarNavegadorRender downloads nothing when an installed browser or a previous download exists', async () => {
  let instalaciones = 0
  const instalar = async () => { instalaciones++; return { ruta: '/app/chrome-headless-shell' } }
  assert.deepEqual(await asegurarNavegadorRender({ buscar: () => '/Applications/Google Chrome.app/x', descargado: () => null, instalar }),
    { origen: 'sistema', ruta: '/Applications/Google Chrome.app/x', descargado: false })
  assert.deepEqual(await asegurarNavegadorRender({ buscar: () => null, descargado: () => '/app/shell', instalar }),
    { origen: 'descarga', ruta: '/app/shell', descargado: false })
  assert.equal(instalaciones, 0)
  assert.deepEqual(await asegurarNavegadorRender({ buscar: () => null, descargado: () => null, instalar }),
    { origen: 'descarga', ruta: '/app/chrome-headless-shell', descargado: true })
  assert.equal(instalaciones, 1)
})

test('asegurarFfmpeg keeps a complete system ffmpeg and downloads nothing', async () => {
  let descargas = 0
  const r = await asegurarFfmpeg({
    actual: '/usr/bin/ffmpeg',
    comprobar: async () => ({ ok: true, faltan: [] }),
    instalar: async () => { descargas++; return {} }
  })
  assert.equal(descargas, 0)
  assert.deepEqual(r, { origen: 'sistema', ffmpeg: '/usr/bin/ffmpeg', descargado: false })
})

test('asegurarFfmpeg downloads when the system ffmpeg is incomplete', async () => {
  const r = await asegurarFfmpeg({
    actual: '/opt/homebrew/bin/ffmpeg',
    comprobar: async () => ({ ok: false, faltan: ['drawtext'] }),
    instalar: async () => ({ ffmpeg: '/app/bin/ffmpeg', ffprobe: '/app/bin/ffprobe' })
  })
  assert.deepEqual(r, { origen: 'descarga', ffmpeg: '/app/bin/ffmpeg', ffprobe: '/app/bin/ffprobe', descargado: true, faltabanEnSistema: ['drawtext'] })
})
