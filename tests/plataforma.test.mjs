import test from 'node:test'
import assert from 'node:assert/strict'
import {
  appDataDir,
  archivoPreferenciasAlmacenamiento,
  workspaceDir,
  ampliarPath,
  nombreEjecutable,
  pythonDeVenv,
  candidatosPython,
  resolverBinario,
  comandoAbrir,
  exportarBinarios
} from '../resources/motor/plataforma.mjs'

const mac = { platform: 'darwin', env: {}, home: '/Users/ana' }
const win = { platform: 'win32', env: { APPDATA: 'C:\\Users\\ana\\AppData\\Roaming' }, home: 'C:\\Users\\ana' }
const linux = { platform: 'linux', env: {}, home: '/home/ana' }

test('appDataDir keeps the existing macOS location and uses the native one elsewhere', () => {
  assert.equal(appDataDir(mac), '/Users/ana/Library/Application Support/TRAMA Studio')
  assert.equal(appDataDir(win), 'C:\\Users\\ana\\AppData\\Roaming\\TRAMA Studio')
  assert.equal(appDataDir({ ...win, env: {} }), 'C:\\Users\\ana\\AppData\\Roaming\\TRAMA Studio')
  assert.equal(appDataDir(linux), '/home/ana/.config/TRAMA Studio')
  assert.equal(appDataDir({ ...linux, env: { XDG_CONFIG_HOME: '/xdg' } }), '/xdg/TRAMA Studio')
})

test('archivoPreferenciasAlmacenamiento lives outside the app data folder so the data can be moved', () => {
  assert.equal(archivoPreferenciasAlmacenamiento(mac), '/Users/ana/Library/Preferences/com.trama.studio.almacenamiento.json')
  assert.equal(archivoPreferenciasAlmacenamiento(win), 'C:\\Users\\ana\\AppData\\Roaming\\com.trama.studio.almacenamiento.json')
  assert.equal(archivoPreferenciasAlmacenamiento(linux), '/home/ana/.config/com.trama.studio.almacenamiento.json')
})

test('workspaceDir uses Movies on macOS and Videos on Windows and Linux', () => {
  assert.equal(workspaceDir(mac), '/Users/ana/Movies/TRAMA Studio')
  assert.equal(workspaceDir(win), 'C:\\Users\\ana\\Videos\\TRAMA Studio')
  assert.equal(workspaceDir(linux), '/home/ana/Videos/TRAMA Studio')
})

test('ampliarPath prepends tool folders with the right separator and no duplicates', () => {
  const macPath = ampliarPath('/usr/bin:/opt/homebrew/bin', mac)
  const partes = macPath.split(':')
  assert.equal(partes.filter(p => p === '/opt/homebrew/bin').length, 1)
  assert.ok(partes.includes('/usr/local/bin'))
  assert.ok(partes.includes('/usr/bin'))

  const winPath = ampliarPath('C:\\Windows\\System32', { ...win, binDir: 'C:\\TRAMA\\bin' })
  assert.ok(!winPath.includes(':/opt'), 'no POSIX folders on Windows')
  assert.deepEqual(winPath.split(';'), ['C:\\TRAMA\\bin', 'C:\\Windows\\System32'])

  assert.ok(ampliarPath('', linux).split(':').includes('/home/ana/.local/bin'))
  assert.ok(!ampliarPath('', linux).includes('/opt/homebrew'))
})

test('nombreEjecutable adds .exe only on Windows', () => {
  assert.equal(nombreEjecutable('ffmpeg', 'win32'), 'ffmpeg.exe')
  assert.equal(nombreEjecutable('ffmpeg.exe', 'win32'), 'ffmpeg.exe')
  assert.equal(nombreEjecutable('ffmpeg', 'darwin'), 'ffmpeg')
})

test('pythonDeVenv follows the venv layout of each OS', () => {
  assert.equal(pythonDeVenv('/x/venv', 'darwin'), '/x/venv/bin/python3')
  assert.equal(pythonDeVenv('C:\\x\\venv', 'win32'), 'C:\\x\\venv\\Scripts\\python.exe')
})

test('candidatosPython puts the override first and ends with the system command', () => {
  const lista = candidatosPython({ ...mac, env: { TRAMA_PYTHON_BIN: '/custom/python' } })
  assert.equal(lista[0], '/custom/python')
  assert.ok(lista.includes('/Users/ana/Library/Application Support/TRAMA Studio/piezas/python/venv/bin/python3'))
  assert.equal(lista.at(-1), 'python3')
  assert.ok(lista.indexOf('/opt/homebrew/bin/python3') < lista.indexOf('/usr/bin/python3'), 'Homebrew python before the system one')
  assert.equal(candidatosPython(mac, ['/extra/python3'])[0], '/extra/python3', 'extra candidates come right after the override')
  const winLista = candidatosPython(win)
  assert.ok(!winLista.some(x => x.includes('/opt/homebrew')))
  assert.ok(winLista.includes('C:\\Users\\ana\\AppData\\Roaming\\TRAMA Studio\\piezas\\python\\venv\\Scripts\\python.exe'))
  assert.equal(winLista.at(-1), 'python')
})

test('resolverBinario prefers env override, then bundled dir, then known folders, then the bare name', () => {
  const existe = set => p => set.has(p)
  assert.equal(resolverBinario('ffmpeg', { ...mac, env: { TRAMA_FFMPEG_BIN: '/my/ffmpeg' }, existe: existe(new Set(['/my/ffmpeg'])) }), '/my/ffmpeg')
  assert.equal(resolverBinario('ffmpeg', { ...mac, binDir: '/app/bin', existe: existe(new Set(['/app/bin/ffmpeg', '/opt/homebrew/bin/ffmpeg'])) }), '/app/bin/ffmpeg')
  assert.equal(resolverBinario('ffmpeg', { ...mac, existe: existe(new Set(['/opt/homebrew/bin/ffmpeg'])) }), '/opt/homebrew/bin/ffmpeg')
  assert.equal(resolverBinario('ffprobe', { ...win, binDir: 'C:\\app\\bin', existe: existe(new Set(['C:\\app\\bin\\ffprobe.exe'])) }), 'C:\\app\\bin\\ffprobe.exe')
  assert.equal(resolverBinario('ffmpeg', { ...linux, existe: () => false }), 'ffmpeg')
  assert.equal(resolverBinario('deep-filter', { ...win, existe: () => false }), 'deep-filter.exe')
})

test('exportarBinarios publishes resolved ffmpeg/ffprobe for child processes without overriding the user', () => {
  const env = { TRAMA_FFPROBE_BIN: '/user/ffprobe' }
  exportarBinarios({ ...mac, env, existe: p => p === '/opt/homebrew/bin/ffmpeg' || p === '/user/ffprobe' })
  assert.equal(env.TRAMA_FFMPEG_BIN, '/opt/homebrew/bin/ffmpeg')
  assert.equal(env.TRAMA_FFPROBE_BIN, '/user/ffprobe')
})

test('comandoAbrir uses the native opener of each OS', () => {
  assert.deepEqual(comandoAbrir('/a/b.mp4', 'darwin'), ['open', ['/a/b.mp4']])
  assert.deepEqual(comandoAbrir('C:\\a\\b.mp4', 'win32'), ['cmd', ['/c', 'start', '""', 'C:\\a\\b.mp4']])
  assert.deepEqual(comandoAbrir('/a/b.mp4', 'linux'), ['xdg-open', ['/a/b.mp4']])
})
