import test from 'node:test'
import assert from 'node:assert/strict'
import { rutasVoiceStudio, detectarInstalacionVoiceStudio, comandoArrancarVoiceStudio, instalacionDesdeRuta, URL_DESCARGA_VOICESTUDIO } from '../resources/motor/voz-voicestudio.mjs'

const mac = { platform: 'darwin', env: {}, home: '/Users/ana', volumenes: () => ['Externo'] }
const win = { platform: 'win32', env: { APPDATA: 'C:\\Users\\ana\\AppData\\Roaming', LOCALAPPDATA: 'C:\\Users\\ana\\AppData\\Local', ProgramFiles: 'C:\\Program Files' }, home: 'C:\\Users\\ana' }
const linux = { platform: 'linux', env: {}, home: '/home/ana' }

test('rutasVoiceStudio: macOS looks in every Applications folder, including external disks', () => {
  const r = rutasVoiceStudio(mac)
  assert.ok(r.instalaciones.some(i => i.app === '/Volumes/Externo/Applications/VoiceStudio.app'))
  assert.ok(r.instalaciones.some(i => i.cli === '/Applications/VoiceStudio.app/Contents/Resources/cli/voicestudio'))
  assert.equal(r.datos, '/Users/ana/Library/Application Support/VoiceStudio')
})

test('rutasVoiceStudio: Windows per-user NSIS install, its CLI and %APPDATA% data', () => {
  const r = rutasVoiceStudio(win)
  const propia = r.instalaciones.find(i => i.app === 'C:\\Users\\ana\\AppData\\Local\\Programs\\VoiceStudio')
  assert.ok(propia)
  assert.equal(propia.exe, 'C:\\Users\\ana\\AppData\\Local\\Programs\\VoiceStudio\\VoiceStudio.exe')
  assert.equal(propia.cli, 'C:\\Users\\ana\\AppData\\Local\\Programs\\VoiceStudio\\resources\\cli\\voicestudio.exe')
  assert.ok(r.instalaciones.some(i => i.app === 'C:\\Program Files\\VoiceStudio'))
  assert.equal(r.datos, 'C:\\Users\\ana\\AppData\\Roaming\\VoiceStudio')
})

test('rutasVoiceStudio: Linux deb in /opt, CLI on PATH folders and ~/.config data', () => {
  const r = rutasVoiceStudio(linux)
  const deb = r.instalaciones.find(i => i.app === '/opt/VoiceStudio')
  assert.equal(deb.exe, '/opt/VoiceStudio/voicestudio')
  assert.equal(deb.cli, '/opt/VoiceStudio/resources/cli/voicestudio')
  assert.ok(r.clis.includes('/home/ana/.local/bin/voicestudio'))
  assert.equal(r.datos, '/home/ana/.config/VoiceStudio')
  assert.equal(rutasVoiceStudio({ ...linux, env: { XDG_CONFIG_HOME: '/xdg' } }).datos, '/xdg/VoiceStudio')
})

test('detectarInstalacionVoiceStudio finds a Windows install and reads backend.json from %APPDATA%', () => {
  const exe = 'C:\\Users\\ana\\AppData\\Local\\Programs\\VoiceStudio\\VoiceStudio.exe'
  const cli = 'C:\\Users\\ana\\AppData\\Local\\Programs\\VoiceStudio\\resources\\cli\\voicestudio.exe'
  const leidos = []
  const inst = detectarInstalacionVoiceStudio({
    ctx: win,
    existe: p => p === exe || p === cli || p === 'C:\\Users\\ana\\AppData\\Local\\Programs\\VoiceStudio',
    leer: p => { leidos.push(p); return JSON.stringify({ url: 'http://127.0.0.1:3911' }) }
  })
  assert.equal(inst.instalado, true)
  assert.equal(inst.exePath, exe)
  assert.equal(inst.cliPath, cli)
  assert.equal(inst.urlDescubierta, 'http://127.0.0.1:3911')
  assert.equal(inst.incompleta, false)
  assert.deepEqual(leidos, ['C:\\Users\\ana\\AppData\\Roaming\\VoiceStudio\\backend.json'])
})

test('detectarInstalacionVoiceStudio reports not installed and the default URL when nothing exists', () => {
  const inst = detectarInstalacionVoiceStudio({ ctx: linux, existe: () => false, leer: () => { throw new Error('ENOENT') } })
  assert.equal(inst.instalado, false)
  assert.equal(inst.urlDescubierta, 'http://127.0.0.1:3900')
})

test('comandoArrancarVoiceStudio: macOS uses the CLI first, then open -g; elsewhere the executable in background', () => {
  assert.deepEqual(comandoArrancarVoiceStudio({ cliPath: '/c/voicestudio', appPath: '/A.app' }, 'darwin'), ['/c/voicestudio', ['voices', 'list', '--json']])
  // The bundled CLI only wakes the desktop app, so on Windows and Linux the executable goes first.
  assert.deepEqual(comandoArrancarVoiceStudio({ cliPath: 'C:\\VS\\resources\\cli\\voicestudio.exe', appPath: 'C:\\VS', exePath: 'C:\\VS\\VoiceStudio.exe' }, 'win32'), ['C:\\VS\\VoiceStudio.exe', ['--background']])
  assert.deepEqual(comandoArrancarVoiceStudio({ cliPath: '/usr/bin/voicestudio', appPath: null, exePath: null }, 'linux'), ['/usr/bin/voicestudio', ['voices', 'list', '--json']])
  assert.deepEqual(comandoArrancarVoiceStudio({ cliPath: null, appPath: '/Applications/VoiceStudio.app' }, 'darwin'), ['open', ['-g', '-a', '/Applications/VoiceStudio.app', '--args', '--background']])
  assert.deepEqual(comandoArrancarVoiceStudio({ cliPath: null, appPath: 'C:\\VS', exePath: 'C:\\VS\\VoiceStudio.exe' }, 'win32'), ['C:\\VS\\VoiceStudio.exe', ['--background']])
  assert.equal(comandoArrancarVoiceStudio({ cliPath: null, appPath: null, exePath: null }, 'linux'), null)
})

test('instalacionDesdeRuta accepts whatever the user picks: the .app, the .exe, its folder, the AppImage or the CLI', () => {
  assert.deepEqual(instalacionDesdeRuta('/Volumes/X/VoiceStudio.app', 'darwin'),
    { app: '/Volumes/X/VoiceStudio.app', exe: null, cli: '/Volumes/X/VoiceStudio.app/Contents/Resources/cli/voicestudio' })
  assert.deepEqual(instalacionDesdeRuta('D:\\Apps\\VS\\VoiceStudio.exe', 'win32'),
    { app: 'D:\\Apps\\VS', exe: 'D:\\Apps\\VS\\VoiceStudio.exe', cli: 'D:\\Apps\\VS\\resources\\cli\\voicestudio.exe' })
  assert.deepEqual(instalacionDesdeRuta('D:\\Apps\\VS', 'win32'),
    { app: 'D:\\Apps\\VS', exe: 'D:\\Apps\\VS\\VoiceStudio.exe', cli: 'D:\\Apps\\VS\\resources\\cli\\voicestudio.exe' })
  assert.deepEqual(instalacionDesdeRuta('/home/ana/Apps/VoiceStudio-1.2.AppImage', 'linux'),
    { app: '/home/ana/Apps/VoiceStudio-1.2.AppImage', exe: '/home/ana/Apps/VoiceStudio-1.2.AppImage', cli: null })
  assert.deepEqual(instalacionDesdeRuta('/opt/VoiceStudio/resources/cli/voicestudio', 'linux'),
    { app: null, exe: null, cli: '/opt/VoiceStudio/resources/cli/voicestudio' })
})

test('a saved manual location is tried before the default places', () => {
  const exe = 'D:\\Apps\\VS\\VoiceStudio.exe'
  const inst = detectarInstalacionVoiceStudio({ ctx: win, rutaManual: exe, existe: p => p === exe || p === 'D:\\Apps\\VS', leer: () => { throw new Error('ENOENT') } })
  assert.equal(inst.instalado, true)
  assert.equal(inst.appPath, 'D:\\Apps\\VS')
  assert.equal(inst.exePath, exe)
  assert.equal(inst.manual, true)
})

test('the download link points at the VoiceStudio releases page', () => {
  assert.equal(URL_DESCARGA_VOICESTUDIO, 'https://github.com/debpalash/VoiceStudio/releases/latest')
})

test('detectarInstalacionVoiceStudio flags a Windows install whose VoiceStudio.exe is missing as incomplete', () => {
  const dir = 'C:\\Users\\ana\\AppData\\Local\\Programs\\VoiceStudio'
  const cli = dir + '\\resources\\cli\\voicestudio.exe'
  const inst = detectarInstalacionVoiceStudio({ ctx: win, existe: p => p === dir || p === cli, leer: () => { throw new Error('ENOENT') } })
  assert.equal(inst.instalado, true)
  assert.equal(inst.exePath, null)
  assert.equal(inst.incompleta, true)
  assert.equal(inst.exeEsperado, dir + '\\VoiceStudio.exe')
})

test('detectarInstalacionVoiceStudio does not flag a CLI-only or macOS install as incomplete', () => {
  const app = '/Applications/VoiceStudio.app'
  const mac1 = detectarInstalacionVoiceStudio({ ctx: mac, existe: p => p === app || p === app + '/Contents/Resources/cli/voicestudio', leer: () => '{}' })
  assert.equal(mac1.incompleta, false)
  const soloCli = detectarInstalacionVoiceStudio({ ctx: linux, existe: p => p === '/usr/local/bin/voicestudio', leer: () => '{}' })
  assert.equal(soloCli.instalado, true)
  assert.equal(soloCli.incompleta, false)
})
