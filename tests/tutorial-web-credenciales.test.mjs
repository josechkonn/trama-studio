import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as cred from '../resources/motor/tutorial-web/credenciales.mjs'
import * as montaje from '../resources/motor/tutorial-web/montaje.mjs'
import { Navegador } from '../resources/motor/tutorial-web/navegador.mjs'
import { buscarNavegador } from '../resources/motor/plataforma.mjs'

const COMUN = { usuario: 'admin', clave: 'admin' }

test('a username that is a common word does not break URLs, selectors or prose', () => {
  const guion = {
    titulo: 'Panel administrador',
    escenas: [{
      nombre: 'Billetera en admin', url: 'http://localhost/admin/resumen.php', locucion: 'El administrador entra',
      pasos: [
        { accion: 'escribir', selector: 'input[name="admin"]', valor: 'admin' },
        { accion: 'clic', selector: 'a[href="./wallet_admin.php"]' },
        { accion: 'escribir', selector: '#q', valor: 'administradores' }
      ]
    }]
  }
  const esperado = structuredClone(guion)
  esperado.escenas[0].pasos[0].valor = '{{clave}}'
  assert.equal(cred.sanearCredenciales(guion, COMUN), 1)
  assert.deepEqual(guion, esperado)
})

test('a common-word secret is still hidden where the text labels it as a credential', () => {
  const caja = { texto: 'Usuario: admin, contraseña: "admin". Ruta /admin/ del administrador.' }
  cred.sanearCredenciales(caja, COMUN)
  assert.equal(caja.texto, 'Usuario: [oculto], contraseña: "[oculto]". Ruta /admin/ del administrador.')
})

test('a distinctive password is hidden everywhere, even in a URL', () => {
  const guion = { url: 'http://x.test/?p=Secreta2026!', notas: 'es Secreta2026!' }
  cred.sanearCredenciales(guion, { usuario: 'admin', clave: 'Secreta2026!' })
  assert.ok(!JSON.stringify(guion).includes('Secreta2026!'))
})

test('a distinctive username stays in URLs and selectors but is hidden in prose', () => {
  const guion = { url: 'http://x.test/perfil/ana.sjc', notas: 'entra ana.sjc' }
  cred.sanearCredenciales(guion, { usuario: 'ana.sjc', clave: 'Secreta2026!' })
  assert.deepEqual(guion, { url: 'http://x.test/perfil/ana.sjc', notas: 'entra [oculto]' })
})

test('a JSON file is sanitized by field, so its URLs survive', () => {
  const json = JSON.stringify({ url: 'http://x.test/perfil/ana.sjc', pasos: [{ valor: 'ana.sjc' }] })
  const salida = JSON.parse(cred.sanearTexto(json, { usuario: 'ana.sjc', clave: 'Secreta2026!' }))
  assert.equal(salida.url, 'http://x.test/perfil/ana.sjc')
  assert.equal(salida.pasos[0].valor, '{{usuario}}')
  assert.equal(cred.sanearTexto('entra ana.sjc', { usuario: 'ana.sjc', clave: 'Secreta2026!' }), 'entra [oculto]')
})

test('scripts damaged by the old filter are restored', () => {
  const guion = { titulo: 'Panel [oculto]istrador', escenas: [{ url: 'http://localhost/[oculto]/a.php', pasos: [{ selector: 'a[href="./w_[oculto].php"]' }] }] }
  cred.restaurarOcultos(guion, COMUN)
  assert.deepEqual(guion, { titulo: 'Panel administrador', escenas: [{ url: 'http://localhost/admin/a.php', pasos: [{ selector: 'a[href="./w_admin.php"]' }] }] })
})

test('restoring never reveals a distinctive password', () => {
  const guion = { notas: 'clave: [oculto]', url: 'http://localhost/[oculto]/a.php' }
  cred.restaurarOcultos(guion, { usuario: 'admin', clave: 'Secreta2026!' })
  assert.deepEqual(guion, { notas: 'clave: [oculto]', url: 'http://localhost/admin/a.php' })
})

test('saying "administrador" aloud is not saying the password', () => {
  assert.equal(cred.mencionaClave('El administrador entra al panel', COMUN), false)
  assert.equal(cred.mencionaClave('La contraseña es admin', COMUN), true)
  assert.equal(cred.mencionaClave('Escribe Secreta2026! y entra', { usuario: 'a', clave: 'Secreta2026!' }), true)
})

test('a distinctive password equal to the username is hidden in prose and blocks narration', () => {
  const iguales = { usuario: 'zorroazul', clave: 'zorroazul' }
  const guion = { url: 'http://x.test/zorroazul/r', notas: 'escribe zorroazul' }
  cred.sanearCredenciales(guion, iguales)
  assert.deepEqual(guion, { url: 'http://x.test/zorroazul/r', notas: 'escribe [oculto]' })
  assert.equal(cred.mencionaClave('escribe zorroazul', iguales), true)
})

// Site with a session cookie: the login page redirects home when the session is already open, /falta is a 404.
async function conSitio(fn) {
  const servidor = http.createServer((req, res) => {
    const dentro = /sid=1/.test(req.headers.cookie || '')
    const html = (s, codigo = 200, extra = {}) => { res.writeHead(codigo, { 'content-type': 'text/html', ...extra }); res.end(`<!doctype html><body>${s}</body>`) }
    if (req.url === '/entrar') return html('', 302, { 'set-cookie': 'sid=1; Path=/', location: '/inicio' })
    if (req.url === '/login') return dentro ? html('', 302, { location: '/inicio' }) : html('<form action="/entrar"><input name="u"><input type="password" name="p"><button>Entrar</button></form>')
    if (req.url === '/inicio') return html('<div id="tarjeta" style="position:absolute;left:100px;top:200px;width:300px;height:120px"><span>Total</span></div>')
    html('no existe', 404)
  })
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r))
  const perfil = mkdtempSync(join(tmpdir(), 'trama-nav-'))
  const nav = new Navegador()
  try {
    await nav.abrir({ perfil, visible: false })
    await fn(nav, `http://127.0.0.1:${servidor.address().port}`)
  } finally {
    await nav.cerrar()
    servidor.closeAllConnections?.()
    servidor.close()
    rmSync(perfil, { recursive: true, force: true })
  }
}
const sinChrome = buscarNavegador() ? false : 'needs Chrome'

test('the scene that shows the login starts logged out even after the automatic login', { skip: sinChrome, timeout: 90000 }, () => conSitio(async (nav, base) => {
  nav.usarCredenciales(COMUN)
  await nav.ir(`${base}/login`)
  assert.equal(await nav.iniciarSesion(), true)
  const pasos = [{ accion: 'escribir', selector: '[name=u]', valor: '{{usuario}}' }, { accion: 'escribir', selector: '[name=p]', valor: '{{clave}}' }]
  await montaje.abrirEscena(nav, { url: `${base}/login`, pasos })
  assert.equal(await nav.pideLogin(), true)
}))

test('an open session survives when the page has no login to show', { skip: sinChrome, timeout: 90000 }, () => conSitio(async (nav, base) => {
  nav.usarCredenciales(COMUN)
  await nav.ir(`${base}/entrar`)
  await montaje.abrirEscena(nav, { url: `${base}/inicio`, pasos: [{ accion: 'escribir', selector: '#x', valor: '{{usuario}}' }, { accion: 'escribir', selector: '#y', valor: '{{clave}}' }] })
  assert.ok((await nav.context.cookies()).some((c) => c.name === 'sid'))
}))

test('highlighting by coordinates frames the element under the point', { skip: sinChrome, timeout: 90000 }, () => conSitio(async (nav, base) => {
  await nav.ir(`${base}/inicio`)
  const destino = await nav.ubicar({ accion: 'resaltar', x: 250, y: 260 })
  assert.deepEqual(destino.caja, { x: 100, y: 200, width: 300, height: 120 })
  await nav.paso({ accion: 'resaltar', x: 250, y: 260, segundos: 0.1 })
}))

test('opening a page reports its HTTP status', { skip: sinChrome, timeout: 90000 }, () => conSitio(async (nav, base) => {
  assert.equal(await nav.ir(`${base}/falta`), 404)
  assert.equal(await nav.ir(`${base}/inicio`), 200)
}))

test('a missing page stops the recording at once, a page that answers does not', () => {
  const escena = { numero: 2, url: 'http://localhost/falta', pasos: [{}, {}, {}, {}] }
  assert.match(montaje.paginaInexistente(escena, 404, 3), /escena 2.*404.*http:\/\/localhost\/falta/)
  assert.equal(montaje.paginaInexistente(escena, 404, 0), null)
  assert.equal(montaje.paginaInexistente(escena, 200, 4), null)
})
