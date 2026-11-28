import test from 'node:test'
import assert from 'node:assert/strict'
import { rutasVoiceStudio, detectarInstalacionVoiceStudio, comandoArrancarVoiceStudio } from '../resources/motor/voz-voicestudio.mjs'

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
  assert.deepEqual(leidos, ['C:\\Users\\ana\\AppData\\Roaming\\VoiceStudio\\backend.json'])
})

test('detectarInstalacionVoiceStudio reports not installed and the default URL when nothing exists', () => {
  const inst = detectarInstalacionVoiceStudio({ ctx: linux, existe: () => false, leer: () => { throw new Error('ENOENT') } })
  assert.equal(inst.instalado, false)
  assert.equal(inst.urlDescubierta, 'http://127.0.0.1:3900')
})

test('comandoArrancarVoiceStudio: CLI first, then open -g on macOS or the executable in background elsewhere', () => {
  assert.deepEqual(comandoArrancarVoiceStudio({ cliPath: '/c/voicestudio', appPath: '/A.app' }, 'darwin'), ['/c/voicestudio', ['voices', 'list', '--json']])
  assert.deepEqual(comandoArrancarVoiceStudio({ cliPath: null, appPath: '/Applications/VoiceStudio.app' }, 'darwin'), ['open', ['-g', '-a', '/Applications/VoiceStudio.app', '--args', '--background']])
  assert.deepEqual(comandoArrancarVoiceStudio({ cliPath: null, appPath: 'C:\\VS', exePath: 'C:\\VS\\VoiceStudio.exe' }, 'win32'), ['C:\\VS\\VoiceStudio.exe', ['--background']])
  assert.equal(comandoArrancarVoiceStudio({ cliPath: null, appPath: null, exePath: null }, 'linux'), null)
})
