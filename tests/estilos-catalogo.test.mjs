import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import { join } from 'node:path'
import { completarContrato, validarMcps } from '../resources/motor/estilos/contrato.mjs'
import { fijarPaquete, listarCatalogo, resolverEstilos } from '../resources/motor/estilos/catalogo.mjs'
import { alternarEstilo, buscarEstilos, derivarLegado, hacerPrincipal, mencionesDe, migrarProyecto, sugerirEstilos } from '../resources/motor/estilos/proyecto.mjs'
import { exportarEstiloZip, guardarEstiloUsuario, importarEstiloZip, leerEstiloUsuario, validarManifiestoEstilo } from '../resources/motor/estilos-paquete.mjs'

const SKILL = '---\nname: x\ndescription: y\n---\n## Formato\nvertical y horizontal\n'
const v1 = { schemaVersion: 1, id: 'mi-estilo', nombre: 'Mi estilo', descripcion: 'Uno', motorBase: 'flujo', etapas: [{ nombre: 'Video', listo: 'video.mp4', fase: 'video' }] }
const conWs = async (fn) => { const ws = await fs.mkdtemp(join(os.tmpdir(), 'cat-')); try { await fn(ws) } finally { await fs.rm(ws, { recursive: true, force: true }) } }

test('a version 1 package opens and exports as version 1', () => conWs(async (ws) => {
  await guardarEstiloUsuario(ws, { manifest: v1, skillMd: SKILL })
  const antes = await fs.readFile(join(ws, 'estilos-usuario', 'mi-estilo', 'manifest.json'), 'utf8')
  const [e] = (await listarCatalogo(ws)).filter((x) => x.clase === 'paquete')
  assert.equal(e.ref, 'paquete:mi-estilo')
  assert.equal(e.motor, 'motion-flujo')
  assert.equal(e.categoria, 'motion')
  assert.equal(await fs.readFile(join(ws, 'estilos-usuario', 'mi-estilo', 'manifest.json'), 'utf8'), antes)
  const zip = await exportarEstiloZip(ws, 'mi-estilo')
  await importarEstiloZip(ws, zip)
  const leido = await leerEstiloUsuario(ws, 'mi-estilo')
  assert.equal(leido.manifest.schemaVersion, 1)
  assert.equal(leido.manifest.categoria, undefined)
}))

test('version 2 fields survive saving and wrong ones are explained', () => {
  const ok = validarManifiestoEstilo({ ...v1, schemaVersion: 2, categoria: 'motion', palabrasClave: ['a', 'a', 'b'], estado: 'borrador', identidad: { fondo: '#ABCDEF' }, produccion: { script: 'scripts/toma.mjs' } })
  assert.ok(ok.valido, ok.problemas.join())
  assert.deepEqual(ok.manifest.palabrasClave, ['a', 'b'])
  assert.equal(ok.manifest.identidad.fondo, '#abcdef')
  const mal = validarManifiestoEstilo({ ...v1, schemaVersion: 2, categoria: 'nada', identidad: { fondo: 'rojo' }, produccion: { script: '../fuera.mjs' } })
  assert.equal(mal.problemas.length, 3)
  assert.equal(validarManifiestoEstilo({ ...v1, schemaVersion: 3 }).valido, false)
})

test('mcps.json never carries a key and pins the version', () => {
  const externo = { id: 'mapas', tipo: 'externo', comando: 'npx', args: ['-y', 'servidor-mapas@1.4.2'], secretos: ['MAPAS_API_KEY'], herramientas: ['buscar'] }
  assert.ok(validarMcps({ version: 1, mcps: [{ id: 'sonido-trama', tipo: 'trama' }, externo] }).valido)
  assert.match(validarMcps({ mcps: [{ ...externo, args: ['servidor-mapas'] }] }).problemas[0], /versión exacta/)
  assert.match(validarMcps({ mcps: [{ ...externo, env: { MAPAS_API_KEY: 'abc' } }] }).problemas[0], /secretos/)
  assert.match(validarMcps({ mcps: [{ ...externo, herramientas: [] }] }).problemas[0], /herramientas/)
  assert.match(validarMcps({ mcps: [{ id: 'nada', tipo: 'trama' }] }).problemas[0], /no incluye/)
})

test('the factory styles are described with the same contract', () => conWs(async (ws) => {
  const c = await listarCatalogo(ws)
  assert.deepEqual(c.map((e) => e.ref), ['cartoon-3d', 'cine-secuencia', 'explicativo-3d', 'motion-flujo', 'tutorial-web', 'video-propio'])
  for (const e of c) {
    const v = validarManifiestoEstilo(JSON.parse(await fs.readFile(join(e.carpeta, 'manifest.json'), 'utf8')))
    assert.ok(v.valido, `${e.id}: ${v.problemas.join()}`)
    assert.ok(e.ficha.paraQue && e.identidad.fondo && e.palabrasClave.length)
  }
}))

test('a style pinned in a project does not change when it is edited', () => conWs(async (ws) => {
  await guardarEstiloUsuario(ws, { manifest: v1, skillMd: SKILL })
  const { estilos, faltan } = await resolverEstilos(ws, [{ id: 'paquete:mi-estilo' }, { id: 'paquete:borrado' }])
  assert.deepEqual(faltan, ['paquete:borrado'])
  const dir = await fijarPaquete(join(ws, 'video'), estilos[0])
  await guardarEstiloUsuario(ws, { manifest: v1, skillMd: SKILL + 'cambio' })
  assert.equal(await fs.readFile(join(dir, 'SKILL.md'), 'utf8'), SKILL)
  assert.equal(await fijarPaquete(join(ws, 'video'), estilos[0]), dir)
}))

test('old projects open with their style and derive back to the same fields', () => {
  const casos = [
    [{ estilo: 'cartoon-3d' }, ['cartoon-3d']], [{ estilo: 'libre' }, []], [{ estilo: 'compositor', estiloUsuarioId: 'cine-director' }, ['paquete:cine-director']],
    [{ estilo: 'motion-flujo', estiloPropioId: 'gala' }, ['visual:gala']], [{ estilo: 'libre', estiloPropioId: 'cine-director' }, []], [{ estilo: 'el-diff' }, ['el-diff']]
  ]
  for (const [p, refs] of casos) {
    const m = migrarProyecto({ titulo: 't', ...p })
    assert.deepEqual(m.estilos.map((e) => e.id), refs)
    assert.equal(m.titulo, 't')
    const d = derivarLegado(m.estilos, () => 'compositor')
    assert.equal(d.estilo, p.estilo)
    assert.equal(d.estiloUsuarioId, p.estiloUsuarioId)
    assert.equal(migrarProyecto(m), m)
  }
})

test('choosing, removing and changing the main style', () => {
  const dos = alternarEstilo(alternarEstilo([], 'a', '1.0.0'), 'b')
  assert.deepEqual(dos, [{ id: 'a', version: '1.0.0' }, { id: 'b' }])
  assert.deepEqual(hacerPrincipal(dos, 'b').map((e) => e.id), ['b', 'a'])
  assert.deepEqual(alternarEstilo(dos, 'a').map((e) => e.id), ['b'])
  assert.equal(derivarLegado([]).estilo, 'libre')
})

test('search, suggestions and @ mentions', () => conWs(async (ws) => {
  const c = await listarCatalogo(ws)
  assert.deepEqual(buscarEstilos(c, 'cart').map((e) => e.ref), ['cartoon-3d'])
  assert.ok(buscarEstilos(c, 'cifras').some((e) => e.ref === 'motion-flujo'))
  assert.equal(sugerirEstilos(c, 'quiero contar una historia con personajes')[0].ref, 'cartoon-3d')
  assert.deepEqual(sugerirEstilos(c, 'hola'), [])
  assert.deepEqual(mencionesDe(c, 'la escena 3 en @Cartoon 3D, el resto @flujo'), ['cartoon-3d', 'motion-flujo'])
  assert.deepEqual(mencionesDe(c, 'escribe a correo@ejemplo.com'), [])
}))

test('a completed contract never invents a preview or an identity', () => {
  assert.deepEqual(completarContrato(v1).identidad, {})
})
