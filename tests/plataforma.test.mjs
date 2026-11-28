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
  binarioTar,
  exportarBinarios,
  navegadoresSistema,
  buscarNavegador,
  candidatosNavegador,
  rutaHeadlessShell,
  carpetasAplicacionesMac,
  volumenesMontados,
  comandoLiberarPuerto,
  comandoBuscarProcesos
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

test('resolverBinario looks in the app bin folder (where ffmpeg is downloaded) by default, before Homebrew', () => {
  const descargado = '/Users/ana/Library/Application Support/TRAMA Studio/bin/ffmpeg'
  const existe = p => p === descargado || p === '/opt/homebrew/bin/ffmpeg'
  assert.equal(resolverBinario('ffmpeg', { ...mac, existe }), descargado)
  assert.equal(resolverBinario('ffmpeg', { ...win, existe: p => p === 'C:\\Users\\ana\\AppData\\Roaming\\TRAMA Studio\\bin\\ffmpeg.exe' }), 'C:\\Users\\ana\\AppData\\Roaming\\TRAMA Studio\\bin\\ffmpeg.exe')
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
  const propio = '/Users/ana/Library/Application Support/TRAMA Studio/piezas/python/3.12.16/python/bin/python3'
  assert.ok(lista.includes(propio), 'TRAMA own downloaded Python is a candidate')
  assert.ok(lista.indexOf(propio) < lista.indexOf('/Users/ana/.venv/bin/python3'), 'own Python before the user ~/.venv')
  assert.equal(candidatosPython(mac, ['/extra/python3'])[0], '/extra/python3', 'extra candidates come right after the override')
  const winLista = candidatosPython(win)
  assert.ok(!winLista.some(x => x.includes('/opt/homebrew')))
  assert.ok(winLista.includes('C:\\Users\\ana\\AppData\\Roaming\\TRAMA Studio\\piezas\\python\\3.12.16\\python\\python.exe'))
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

test('exportarBinarios makes child Pythons write UTF-8 (Windows consoles default to cp1252 and choke on ✘)', () => {
  const env = {}
  exportarBinarios({ ...win, env, existe: () => false })
  assert.equal(env.PYTHONUTF8, '1')
  const propio = { PYTHONUTF8: '0' }
  exportarBinarios({ ...win, env: propio, existe: () => false })
  assert.equal(propio.PYTHONUTF8, '0', 'a value the user set is kept')
})

test('navegadoresSistema lists installed Chromium browsers per OS, including Applications folders on any mounted Mac disk', () => {
  const macLista = navegadoresSistema({ ...mac, volumenes: () => ['Externo'] })
  assert.ok(macLista.includes('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
  assert.ok(macLista.includes('/Users/ana/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
  assert.ok(macLista.includes('/Volumes/Externo/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
  assert.ok(macLista.includes('/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'))
  const winLista = navegadoresSistema({ ...win, env: { ...win.env, LOCALAPPDATA: 'C:\\Users\\ana\\AppData\\Local', ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)' } })
  assert.ok(winLista.includes('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'))
  assert.ok(winLista.includes('C:\\Users\\ana\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe'))
  assert.ok(winLista.includes('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'))
  const linuxLista = navegadoresSistema(linux)
  assert.ok(linuxLista.includes('/usr/bin/google-chrome'))
  assert.ok(linuxLista.includes('/snap/bin/chromium'))
  assert.ok(!linuxLista.some(x => x.includes('.app/')))
})

test('carpetasAplicacionesMac and volumenesMontados cover every mounted disk, only on macOS', () => {
  const c = { ...mac, volumenes: () => ['Externo', 'Backup'] }
  assert.deepEqual(volumenesMontados(c), ['/Volumes/Externo', '/Volumes/Backup'])
  assert.deepEqual(carpetasAplicacionesMac(c), ['/Applications', '/Users/ana/Applications', '/Volumes/Externo/Applications', '/Volumes/Backup/Applications'])
  assert.deepEqual(volumenesMontados({ ...linux, volumenes: () => ['x'] }), [])
  assert.deepEqual(carpetasAplicacionesMac(win), [])
})

test('candidatosNavegador puts TRAMA_CHROME first, for code that keeps a candidate list', () => {
  const lista = candidatosNavegador({ ...linux, env: { TRAMA_CHROME: '/x/chrome' } })
  assert.equal(lista[0], '/x/chrome')
  assert.ok(lista.includes('/usr/bin/google-chrome'))
})

test('rutaHeadlessShell follows the folder layout Remotion uses for its downloaded Chrome', () => {
  assert.equal(rutaHeadlessShell({ ...mac, arch: 'arm64', existe: () => false }),
    '/Users/ana/Library/Application Support/TRAMA Studio/piezas/remotion/node_modules/.remotion/chrome-headless-shell/mac-arm64/chrome-headless-shell-mac-arm64/chrome-headless-shell')
  assert.equal(rutaHeadlessShell({ ...win, arch: 'x64', existe: () => false }),
    'C:\\Users\\ana\\AppData\\Roaming\\TRAMA Studio\\piezas\\remotion\\node_modules\\.remotion\\chrome-headless-shell\\win64\\chrome-headless-shell-win64\\chrome-headless-shell.exe')
  assert.match(rutaHeadlessShell({ ...linux, arch: 'arm64', existe: () => false }), /linux-arm64\/chrome-headless-shell-linux-arm64\/chrome-headless-shell$/)
  const parcheada = '/Users/ana/Library/Application Support/TRAMA Studio/piezas/remotion/node_modules/.remotion/chrome-headless-shell/mac-x64/chrome-headless-shell-mac-x64/headless_shell'
  assert.equal(rutaHeadlessShell({ ...mac, arch: 'x64', existe: p => p === parcheada }), parcheada, 'Remotion-patched build name wins when present')
})

test('candidatosNavegador keeps system browsers first and the downloaded headless Chrome as last resort', () => {
  const lista = candidatosNavegador({ ...linux, arch: 'x64' })
  assert.match(lista.at(-1), /chrome-headless-shell-linux64\/chrome-headless-shell$/)
  assert.ok(lista.indexOf('/usr/bin/google-chrome') < lista.length - 1)
})

test('buscarNavegador honors TRAMA_CHROME, then returns the first installed browser or null', () => {
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  assert.equal(buscarNavegador({ ...mac, env: { TRAMA_CHROME: '/x/chrome' }, existe: p => p === '/x/chrome' || p === chrome, volumenes: () => [] }), '/x/chrome')
  assert.equal(buscarNavegador({ ...mac, existe: p => p === chrome, volumenes: () => [] }), chrome)
  assert.equal(buscarNavegador({ ...linux, existe: () => false }), null)
})

test('comandoLiberarPuerto kills whatever listens on a port with native tools and rejects non-numeric ports', () => {
  assert.deepEqual(comandoLiberarPuerto(9339, 'darwin'), ['sh', ['-c', 'lsof -ti:9339 | xargs kill -9']])
  const [cmd, args] = comandoLiberarPuerto(9339, 'win32')
  assert.equal(cmd, 'powershell')
  assert.ok(args.at(-1).includes('Get-NetTCPConnection -LocalPort 9339'))
  assert.throws(() => comandoLiberarPuerto('9339; rm -rf /', 'linux'))
})

test('comandoBuscarProcesos finds processes by command line on every OS and escapes the pattern', () => {
  assert.deepEqual(comandoBuscarProcesos('user-data-dir=/a/perfil', 'darwin'), ['pgrep', ['-f', 'user-data-dir=/a/perfil']])
  const [cmd, args] = comandoBuscarProcesos("user-data-dir=C:\\Users\\o'neil\\perfil", 'win32')
  assert.equal(cmd, 'powershell')
  assert.ok(args.at(-1).includes("o''neil"), 'single quotes doubled for PowerShell')
  assert.ok(args.at(-1).includes('ProcessId'))
})

test('binarioTar uses Windows own bsdtar (reads .zip, understands C:\\ paths), not Git GNU tar from PATH', () => {
  assert.equal(binarioTar({ ...win, env: { SystemRoot: 'C:\\Windows' } }), 'C:\\Windows\\System32\\tar.exe')
  assert.equal(binarioTar({ ...win, env: {} }), 'C:\\Windows\\System32\\tar.exe')
  assert.equal(binarioTar(mac), 'tar')
  assert.equal(binarioTar(linux), 'tar')
})

test('comandoAbrir uses the native opener of each OS', () => {
  assert.deepEqual(comandoAbrir('/a/b.mp4', 'darwin'), ['open', ['/a/b.mp4']])
  assert.deepEqual(comandoAbrir('C:\\a\\b.mp4', 'win32'), ['explorer', ['C:\\a\\b.mp4']])
  assert.deepEqual(comandoAbrir('https://x.com/?a=1&b=2', 'win32'), ['explorer', ['https://x.com/?a=1&b=2']], 'no cmd parsing of &')
  assert.deepEqual(comandoAbrir('/a/b.mp4', 'linux'), ['xdg-open', ['/a/b.mp4']])
})
