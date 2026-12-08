import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, statSync, symlinkSync, rmSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import os from 'node:os'
import { createHash } from 'node:crypto'
import { empaquetarRuntime, extraerRuntime, crearRuntimeVideo } from '../resources/motor/runtime-video.mjs'

function tmp(nombre) { return mkdtempSync(join(os.tmpdir(), `trama-rt-${nombre}-`)) }

function runtimeDePrueba(dir) {
  const nm = join(dir, 'node_modules')
  mkdirSync(join(nm, 'remotion', 'dist'), { recursive: true })
  mkdirSync(join(nm, '@remotion', 'renderer'), { recursive: true })
  mkdirSync(join(nm, '.bin'), { recursive: true })
  mkdirSync(join(nm, '.cache', 'webpack'), { recursive: true })
  writeFileSync(join(dir, 'package.json'), '{"name":"rt"}')
  writeFileSync(join(nm, 'remotion', 'package.json'), '{"name":"remotion"}')
  writeFileSync(join(nm, 'remotion', 'dist', 'index.js'), 'module.exports = 1\n')
  writeFileSync(join(nm, 'remotion', 'dist', 'index.js.map'), '{}')
  writeFileSync(join(nm, 'remotion', 'README.md'), '# readme')
  writeFileSync(join(nm, 'remotion', 'LICENSE'), 'MIT')
  writeFileSync(join(nm, '@remotion', 'renderer', 'ffmpeg'), Buffer.alloc(300000, 7), { mode: 0o755 })
  writeFileSync(join(nm, '.cache', 'webpack', '0.pack'), 'cache')
  try { symlinkSync('../remotion/dist/index.js', join(nm, '.bin', 'remotion')) } catch {}
}

test('empaquetarRuntime writes one compressed file with a content hash, skipping caches, maps, docs and links', async () => {
  const base = tmp('pack')
  try {
    runtimeDePrueba(join(base, 'rt'))
    const m = await empaquetarRuntime({ origen: join(base, 'rt'), destinoDir: join(base, 'out'), plataforma: 'win32', arch: 'x64' })
    assert.match(m.hash, /^[0-9a-f]{64}$/)
    assert.equal(m.archivo, `video-runtime-win32-x64-${m.hash.slice(0, 16)}.trpk.gz`)
    assert.equal(m.archivos, 5, 'package.json, remotion/package.json, index.js, LICENSE, ffmpeg')
    const gz = readFileSync(join(base, 'out', m.archivo))
    assert.equal(m.bytes, gz.length)
    assert.equal(m.sha256, createHash('sha256').update(gz).digest('hex'))
    assert.deepEqual(JSON.parse(readFileSync(join(base, 'out', 'video-runtime.json'), 'utf8')), m)

    const otra = await empaquetarRuntime({ origen: join(base, 'rt'), destinoDir: join(base, 'out2'), plataforma: 'win32', arch: 'x64' })
    assert.equal(otra.hash, m.hash, 'same content, same hash (so an unchanged runtime is not extracted again)')
  } finally { rmSync(base, { recursive: true, force: true }) }
})

test('extraerRuntime restores every file with its bytes and executable bit, reporting progress', async () => {
  const base = tmp('extract')
  try {
    runtimeDePrueba(join(base, 'rt'))
    const m = await empaquetarRuntime({ origen: join(base, 'rt'), destinoDir: join(base, 'out') })
    const progreso = []
    await extraerRuntime({ archivo: join(base, 'out', m.archivo), destino: join(base, 'x'), onProgreso: (p) => progreso.push(p.porcentaje) })
    const x = join(base, 'x')
    assert.equal(readFileSync(join(x, 'node_modules', 'remotion', 'dist', 'index.js'), 'utf8'), 'module.exports = 1\n')
    assert.deepEqual(readFileSync(join(x, 'node_modules', '@remotion', 'renderer', 'ffmpeg')), Buffer.alloc(300000, 7))
    if (process.platform !== 'win32') assert.ok(statSync(join(x, 'node_modules', '@remotion', 'renderer', 'ffmpeg')).mode & 0o100)
    assert.equal(existsSync(join(x, 'node_modules', '.cache')), false)
    assert.equal(existsSync(join(x, 'node_modules', 'remotion', 'dist', 'index.js.map')), false)
    assert.equal(progreso.at(-1), 100)
    assert.ok(progreso.every((p, i) => i === 0 || p >= progreso[i - 1]), 'progress only goes up')
  } finally { rmSync(base, { recursive: true, force: true }) }
})

test('extraerRuntime rejects a truncated package', async () => {
  const base = tmp('trunc')
  try {
    runtimeDePrueba(join(base, 'rt'))
    const m = await empaquetarRuntime({ origen: join(base, 'rt'), destinoDir: join(base, 'out') })
    const gz = readFileSync(join(base, 'out', m.archivo))
    writeFileSync(join(base, 'roto.gz'), gz.subarray(0, Math.floor(gz.length / 2)))
    await assert.rejects(extraerRuntime({ archivo: join(base, 'roto.gz'), destino: join(base, 'x') }))
  } finally { rmSync(base, { recursive: true, force: true }) }
})

test('crearRuntimeVideo extracts once and preserves previous runtimes for project links and active renders', async () => {
  const base = tmp('prep')
  const antes = process.env.TRAMA_VIDEO_RUNTIME
  try {
    runtimeDePrueba(join(base, 'rt'))
    const recursos = join(base, 'resources')
    const m = await empaquetarRuntime({ origen: join(base, 'rt'), destinoDir: recursos })
    const datos = join(base, 'datos')
    const previo = join(datos, '0123456789abcdef')
    runtimeDePrueba(previo)
    writeFileSync(join(previo, '.trama-runtime.json'), '{}')
    const proyecto = join(base, 'project')
    mkdirSync(proyecto)
    symlinkSync(join(previo, 'node_modules'), join(proyecto, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
    const dependenciaActiva = join(previo, 'node_modules', 'remotion', 'dist', 'index.js')
    mkdirSync(join(datos, 'fedcba9876543210.parcial'))

    const rt = crearRuntimeVideo({ resourcesPath: recursos, baseDir: datos, descargar: async () => { throw new Error('no debe descargar') } })
    assert.equal(process.env.TRAMA_VIDEO_RUNTIME, previo)
    assert.deepEqual(await rt.estado(), { necesario: true, listo: false, dir: null, bytes: m.bytes })
    const [a, b] = await Promise.all([rt.asegurar(), rt.asegurar()])
    assert.equal(a, b, 'one extraction shared by concurrent callers')
    assert.equal(a, join(datos, m.hash.slice(0, 16)))
    assert.equal(process.env.TRAMA_VIDEO_RUNTIME, a)
    assert.ok(existsSync(join(a, 'node_modules', 'remotion', 'package.json')))
    assert.equal(readFileSync(join(proyecto, 'node_modules', 'remotion', 'dist', 'index.js'), 'utf8'), 'module.exports = 1\n')
    assert.equal(readFileSync(dependenciaActiva, 'utf8'), 'module.exports = 1\n', 'an active render can still read its original runtime')
    assert.deepEqual(readdirSync(datos).sort(), ['0123456789abcdef', m.hash.slice(0, 16)].sort())

    const otra = crearRuntimeVideo({ resourcesPath: recursos, baseDir: datos, descargar: async () => { throw new Error('no') } })
    assert.equal((await otra.estado()).listo, true, 'a later start finds it ready without extracting again')
    await otra.asegurar()
    assert.ok(existsSync(dependenciaActiva), 'later starts also preserve previous runtimes')
  } finally {
    if (antes === undefined) delete process.env.TRAMA_VIDEO_RUNTIME; else process.env.TRAMA_VIDEO_RUNTIME = antes
    rmSync(base, { recursive: true, force: true })
  }
})

test('crearRuntimeVideo downloads the package of this release when it is not bundled, verifying sha256', async () => {
  const base = tmp('dl')
  const antes = process.env.TRAMA_VIDEO_RUNTIME
  try {
    runtimeDePrueba(join(base, 'rt'))
    const publicado = join(base, 'publicado')
    const m = await empaquetarRuntime({ origen: join(base, 'rt'), destinoDir: publicado })
    const recursos = join(base, 'resources')
    mkdirSync(recursos)
    writeFileSync(join(recursos, 'video-runtime.json'), JSON.stringify(m))
    const pedidas = []
    const descargar = async (url, destino, { sha256, onProgreso }) => {
      pedidas.push({ url, sha256 })
      onProgreso({ bajados: m.bytes, total: m.bytes })
      writeFileSync(destino, readFileSync(join(publicado, m.archivo)))
      return destino
    }
    const fases = []
    const rt = crearRuntimeVideo({ resourcesPath: recursos, baseDir: join(base, 'datos'), version: '1.3.0', descargar })
    const dir = await rt.asegurar((p) => fases.push(p.fase))
    assert.deepEqual(pedidas, [{ url: `https://github.com/josechkonn/trama-studio/releases/download/v1.3.0/${m.archivo}`, sha256: m.sha256 }])
    assert.ok(fases.includes('descargando') && fases.includes('extrayendo'))
    assert.ok(existsSync(join(dir, 'node_modules', 'remotion', 'package.json')))
    assert.equal(existsSync(join(base, 'datos', m.archivo)), false, 'downloaded package deleted after extraction')
  } finally {
    if (antes === undefined) delete process.env.TRAMA_VIDEO_RUNTIME; else process.env.TRAMA_VIDEO_RUNTIME = antes
    rmSync(base, { recursive: true, force: true })
  }
})

test('crearRuntimeVideo does nothing in development (no manifest next to the app)', async () => {
  const base = tmp('dev')
  try {
    const rt = crearRuntimeVideo({ resourcesPath: join(base, 'nada'), baseDir: join(base, 'datos') })
    assert.deepEqual(await rt.estado(), { necesario: false, listo: true, dir: null, bytes: 0 })
    assert.equal(await rt.asegurar(), null)
  } finally { rmSync(base, { recursive: true, force: true }) }
})

test('extraerRuntime rejects entries that climb out of the target and packages missing files', async () => {
  const { gzipSync } = await import('node:zlib')
  const base = tmp('evil')
  try {
    const entrada = (ruta, datos) => {
      const n = Buffer.from(ruta)
      const cab = Buffer.alloc(4 + n.length + 12)
      cab.writeUInt32BE(n.length, 0); n.copy(cab, 4); cab.writeUInt32BE(0o644, 4 + n.length); cab.writeBigUInt64BE(BigInt(datos.length), 8 + n.length)
      return Buffer.concat([cab, datos])
    }
    const paquete = (...e) => gzipSync(Buffer.concat([Buffer.from('TRPK1\n'), ...e, Buffer.alloc(4)]))
    writeFileSync(join(base, 'malo.gz'), paquete(entrada('../fuera.txt', Buffer.from('x'))))
    await assert.rejects(extraerRuntime({ archivo: join(base, 'malo.gz'), destino: join(base, 'x') }), /no válida/)
    assert.equal(existsSync(join(base, 'fuera.txt')), false)

    writeFileSync(join(base, 'corto.gz'), paquete(entrada('a.txt', Buffer.from('a'))))
    await assert.rejects(extraerRuntime({ archivo: join(base, 'corto.gz'), destino: join(base, 'y'), esperados: 2 }), /incompleto/)
  } finally { rmSync(base, { recursive: true, force: true }) }
})

test('while a new runtime is not ready yet (offline after an update) the previous one keeps working', async () => {
  const base = tmp('previo')
  const antes = process.env.TRAMA_VIDEO_RUNTIME
  try {
    const datos = join(base, 'datos')
    const viejo = join(datos, 'aaaaaaaaaaaaaaaa')
    mkdirSync(join(viejo, 'node_modules', 'remotion'), { recursive: true })
    writeFileSync(join(viejo, '.trama-runtime.json'), '{}')
    mkdirSync(join(datos, 'bbbbbbbbbbbbbbbb.parcial'), { recursive: true })
    const recursos = join(base, 'resources')
    mkdirSync(recursos)
    writeFileSync(join(recursos, 'video-runtime.json'), JSON.stringify({ hash: 'c'.repeat(64), archivo: 'x.trpk.gz', archivos: 1, bytes: 1, sha256: 'z' }))
    delete process.env.TRAMA_VIDEO_RUNTIME
    const rt = crearRuntimeVideo({ resourcesPath: recursos, baseDir: datos, version: '9.9.9', descargar: async () => { throw new Error('sin conexión') } })
    assert.equal(process.env.TRAMA_VIDEO_RUNTIME, viejo)
    assert.equal((await rt.estado()).listo, false)
    await assert.rejects(rt.asegurar(), /sin conexión/)
    assert.ok(existsSync(viejo), 'the previous runtime remains available')
    assert.equal(process.env.TRAMA_VIDEO_RUNTIME, viejo)
  } finally {
    if (antes === undefined) delete process.env.TRAMA_VIDEO_RUNTIME; else process.env.TRAMA_VIDEO_RUNTIME = antes
    rmSync(base, { recursive: true, force: true })
  }
})

function conNativos(dir, instalados) {
  const nm = join(dir, 'node_modules')
  const padre = (nombre, opcionales) => {
    mkdirSync(join(nm, ...nombre.split('/')), { recursive: true })
    writeFileSync(join(nm, ...nombre.split('/'), 'package.json'), JSON.stringify({ name: nombre, optionalDependencies: opcionales }))
  }
  padre('esbuild', { '@esbuild/darwin-arm64': '0.28.2', '@esbuild/win32-x64': '0.28.2', '@esbuild/win32-arm64': '0.28.2' })
  padre('@remotion/renderer', { '@remotion/compositor-darwin-arm64': '4.0.540', '@remotion/compositor-win32-x64-msvc': '4.0.540', '@remotion/compositor-linux-x64-gnu': '4.0.540', '@remotion/compositor-linux-x64-musl': '4.0.540' })
  padre('@rspack/binding', { '@rspack/binding-darwin-arm64': '1.5.0', '@rspack/binding-win32-x64-msvc': '1.5.0' })
  for (const p of instalados) {
    mkdirSync(join(nm, ...p.split('/')), { recursive: true })
    writeFileSync(join(nm, ...p.split('/'), 'bin'), 'nativo')
  }
}

test('nativosDelRuntime names the native packages a platform needs, with their versions', async () => {
  const { nativosDelRuntime } = await import('../resources/motor/runtime-video.mjs')
  const dir = tmp('nativos')
  try {
    conNativos(dir, [])
    assert.deepEqual(nativosDelRuntime(dir, 'win32', 'x64'), [
      { nombre: '@remotion/compositor-win32-x64-msvc', version: '4.0.540', ruta: 'node_modules/@remotion/compositor-win32-x64-msvc' },
      { nombre: '@rspack/binding-win32-x64-msvc', version: '1.5.0', ruta: 'node_modules/@rspack/binding-win32-x64-msvc' },
      { nombre: '@esbuild/win32-x64', version: '0.28.2', ruta: 'node_modules/@esbuild/win32-x64' }
    ])
    assert.deepEqual(nativosDelRuntime(dir, 'linux', 'x64').map(n => n.nombre), ['@remotion/compositor-linux-x64-gnu'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('empaquetarRuntime for another platform leaves out the host natives and keeps the target ones', async () => {
  const base = tmp('cruzado')
  try {
    const origen = join(base, 'rt')
    runtimeDePrueba(origen)
    conNativos(origen, ['@esbuild/darwin-arm64', '@esbuild/win32-x64', '@remotion/compositor-darwin-arm64', '@remotion/compositor-win32-x64-msvc', '@rspack/binding-darwin-arm64', '@rspack/binding-win32-x64-msvc'])
    const m = await empaquetarRuntime({ origen, destinoDir: join(base, 'out'), plataforma: 'win32', arch: 'x64' })
    const destino = join(base, 'x')
    await extraerRuntime({ archivo: join(base, 'out', m.archivo), destino })
    const nm = join(destino, 'node_modules')
    assert.ok(existsSync(join(nm, '@esbuild', 'win32-x64', 'bin')))
    assert.ok(existsSync(join(nm, '@remotion', 'compositor-win32-x64-msvc', 'bin')))
    assert.ok(existsSync(join(nm, '@rspack', 'binding-win32-x64-msvc', 'bin')))
    assert.ok(!existsSync(join(nm, '@esbuild', 'darwin-arm64')))
    assert.ok(!existsSync(join(nm, '@remotion', 'compositor-darwin-arm64')))
    assert.ok(!existsSync(join(nm, '@rspack', 'binding-darwin-arm64')))
    assert.ok(existsSync(join(nm, 'remotion', 'dist', 'index.js')))
  } finally { rmSync(base, { recursive: true, force: true }) }
})

test('empaquetarRuntime refuses to pack a runtime that lacks the target platform natives', async () => {
  const base = tmp('sin-nativo')
  try {
    const origen = join(base, 'rt')
    runtimeDePrueba(origen)
    conNativos(origen, ['@esbuild/darwin-arm64', '@remotion/compositor-darwin-arm64', '@rspack/binding-darwin-arm64'])
    await assert.rejects(
      empaquetarRuntime({ origen, destinoDir: join(base, 'out'), plataforma: 'win32', arch: 'x64' }),
      /node_modules\/@remotion\/compositor-win32-x64-msvc, node_modules\/@rspack\/binding-win32-x64-msvc, node_modules\/@esbuild\/win32-x64/
    )
    assert.ok(!existsSync(join(base, 'out', 'video-runtime.json')))
  } finally { rmSync(base, { recursive: true, force: true }) }
})

test('a nested esbuild (one per dependency) gets its own native package next to it, at its own version', async () => {
  const { nativosDelRuntime } = await import('../resources/motor/runtime-video.mjs')
  const base = tmp('anidado')
  try {
    const origen = join(base, 'rt')
    runtimeDePrueba(origen)
    conNativos(origen, ['@esbuild/darwin-arm64', '@esbuild/win32-x64', '@remotion/compositor-win32-x64-msvc', '@rspack/binding-win32-x64-msvc'])
    const anidado = join(origen, 'node_modules', '@remotion', 'bundler', 'node_modules')
    mkdirSync(join(anidado, 'esbuild'), { recursive: true })
    writeFileSync(join(anidado, 'esbuild', 'package.json'), JSON.stringify({ name: 'esbuild', optionalDependencies: { '@esbuild/darwin-arm64': '0.28.1', '@esbuild/win32-x64': '0.28.1' } }))
    mkdirSync(join(anidado, '@esbuild', 'darwin-arm64'), { recursive: true })
    writeFileSync(join(anidado, '@esbuild', 'darwin-arm64', 'bin'), 'nativo')
    assert.deepEqual(nativosDelRuntime(origen, 'win32', 'x64').find(n => n.version === '0.28.1'),
      { nombre: '@esbuild/win32-x64', version: '0.28.1', ruta: 'node_modules/@remotion/bundler/node_modules/@esbuild/win32-x64' })
    await assert.rejects(empaquetarRuntime({ origen, destinoDir: join(base, 'out'), plataforma: 'win32', arch: 'x64' }),
      /node_modules\/@remotion\/bundler\/node_modules\/@esbuild\/win32-x64/)
    mkdirSync(join(anidado, '@esbuild', 'win32-x64'), { recursive: true })
    writeFileSync(join(anidado, '@esbuild', 'win32-x64', 'bin'), 'nativo')
    const m = await empaquetarRuntime({ origen, destinoDir: join(base, 'out'), plataforma: 'win32', arch: 'x64' })
    const destino = join(base, 'x')
    await extraerRuntime({ archivo: join(base, 'out', m.archivo), destino })
    assert.ok(existsSync(join(destino, 'node_modules', '@remotion', 'bundler', 'node_modules', '@esbuild', 'win32-x64', 'bin')))
    assert.ok(!existsSync(join(destino, 'node_modules', '@remotion', 'bundler', 'node_modules', '@esbuild', 'darwin-arm64')))
  } finally { rmSync(base, { recursive: true, force: true }) }
})
