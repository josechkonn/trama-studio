import { errorSinIA } from '../resources/motor/falta-ia.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Everything below runs on throwaway folders: the real accounts of the user are never read or written.
const HOGAR = mkdtempSync(join(tmpdir(), 'trama-cuentas-'))
Object.assign(process.env, { HOME: HOGAR, USERPROFILE: HOGAR, APPDATA: join(HOGAR, 'roaming'), XDG_CONFIG_HOME: join(HOGAR, 'config'), TRAMA_NO_LISTEN: '1' })
delete process.env.TRAMA_CREADOR_DIR
test.after(() => rmSync(HOGAR, { recursive: true, force: true }))

const cuentas = await import('../resources/motor/creador/cuentas.mjs')
const config = await import('../resources/motor/creador/config.mjs')
const ap = await import('../resources/motor/creador/aprendizaje.mjs')
const { crearAnalisisCuentas, limpiarPropuesta, promptNicho } = await import('../resources/motor/creador/analisis-cuenta.mjs')
const { crearMotorCreador } = await import('../resources/motor/creador/tiktok.mjs')
const { creadorAlineado, verificarAlineacionNicho } = await import('../resources/motor/creador/algoritmo.mjs')
const grafo = await import('../resources/motor/creador/grafo-memoria.mjs')
const { construirContextoMemoriaCompacto, rutaBovedaMemoria } = await import('../resources/motor/memoria-vault.mjs')
const decisiones = await import('../resources/motor/laboratorio/decisiones.mjs')
const { agregarAlVault, rutasLaboratorio } = await import('../resources/motor/laboratorio/laboratorio.mjs')
const { registrarLaboratorio } = await import('../resources/motor/laboratorio/rutas.mjs')
const { default: express } = await import('express')
const { conCuentaCreador: como } = cuentas

const nuevoApp = () => mkdtempSync(join(HOGAR, 'app-'))
const conectar = (app, handle) => config.guardarConfigCreador({ tiktok: { conectado: true, metodo: 'handle', handle } }, app)
/** App with the account that already existed plus a second one. */
function dosCuentas() {
  const app = nuevoApp()
  conectar(app, '@primera')
  const { id } = config.prepararCuentaNueva(app)
  como(id, () => conectar(app, '@segunda'))
  return { app, id }
}
const haceDias = (n) => new Date(Date.now() - n * 86_400_000).toISOString()
const publicado = (id, titulo, vistas, dias = 5) => ({ id, titulo, descripcion: titulo, vistas, guardados: Math.round(vistas / 20), hashtags: ['#cocina', '#fyp'], publicadoEn: haceDias(dias), duracionSeg: 30 })

test('data saved before multi-account support stays in place and belongs to the principal account', () => {
  const app = nuevoApp()
  const base = join(app, 'data', 'creador')
  mkdirSync(base, { recursive: true })
  const viejo = JSON.stringify({ claves: { apify: 'k1' }, nicho: { nombre: 'Cocina casera' }, tiktok: { conectado: true, handle: '@vieja' } })
  writeFileSync(join(base, 'config.json'), viejo)
  const cfg = config.leerConfigCreador(app)
  assert.equal(cfg.tiktok.handle, '@vieja')
  assert.equal(cfg.nicho.nombre, 'Cocina casera')
  assert.equal(cuentas.cuentaCreadorActual(app), 'principal')
  const { id, creada } = config.prepararCuentaNueva(app)
  assert.ok(creada)
  como(id, () => conectar(app, '@nueva'))
  assert.equal(config.leerConfigCreador(app).tiktok.handle, '@vieja')
  assert.equal(config.leerConfigCreador(app).nicho.nombre, 'Cocina casera')
})

test('niche, metrics and token are separate; provider keys are shared', () => {
  const { app, id } = dosCuentas()
  config.guardarConfigCreador({ nicho: { nombre: 'Cocina', relato: 'cocino rápido' }, claves: { scrapeCreators: 'comun', tiktokToken: 'token-1' } }, app)
  config.guardarCuentaPropia({ videos: [publicado('1', 'pan casero', 100)] }, app)
  como(id, () => {
    assert.notEqual(config.leerConfigCreador(app).nicho.nombre, 'Cocina')
    assert.equal(config.leerConfigCreador(app).nicho.relato, '')
    assert.equal(config.leerConfigCreador(app).claves.scrapeCreators, 'comun')
    assert.ok(!config.leerConfigCreador(app).claves.tiktokToken)
    assert.ok(!config.leerCuentaPropia(app)?.videos?.length)
    config.guardarConfigCreador({ nicho: { nombre: 'Motos' } }, app)
  })
  assert.equal(config.leerConfigCreador(app).nicho.nombre, 'Cocina')
  assert.equal(config.leerConfigCreador(app).claves.tiktokToken, 'token-1')
})

test('a task keeps writing to its own account when another one is activated halfway', async () => {
  const { app, id } = dosCuentas()
  await como('principal', async () => {
    cuentas.activarCuentaCreador(app, id)
    await new Promise((r) => setTimeout(r, 5))
    config.guardarConfigCreador({ nicho: { nombre: 'De la primera' } }, app)
  })
  assert.equal(como('principal', () => config.leerConfigCreador(app)).nicho.nombre, 'De la primera')
  assert.equal(config.leerConfigCreador(app).tiktok.handle, '@segunda')
  assert.notEqual(config.leerConfigCreador(app).nicho.nombre, 'De la primera')
})

test('memory graph, vault and decisions do not mix; style decisions are shared', () => {
  const { app, id } = dosCuentas()
  const ws = mkdtempSync(join(HOGAR, 'ws-'))
  const video = (proyectoId, titulo) => grafo.registrarVideoEnGrafo({ proyectoId, origen: 'trama', titulo, tema: titulo }, app)
  como('principal', () => { cuentas.asignarProyectoACuenta(app, 'p1'); video('p1', 'Pan de masa madre en casa') })
  como(id, () => { cuentas.asignarProyectoACuenta(app, 'p2'); video('p2', 'Cambiar el aceite de la moto') })
  const titulos = (c) => como(c, () => JSON.stringify(grafo.leerGrafoMemoria(app).nodos))
  assert.match(titulos('principal'), /masa madre/)
  assert.doesNotMatch(titulos('principal'), /aceite/)
  assert.doesNotMatch(titulos(id), /masa madre/)
  assert.notEqual(como('principal', () => rutaBovedaMemoria(ws)), como(id, () => rutaBovedaMemoria(ws)))
  como('principal', () => {
    decisiones.guardarDecision(ws, { ambito: 'estilo', titulo: 'Letras grandes', regla: 'Letras grandes siempre' })
    decisiones.guardarDecision(ws, { ambito: 'nicho', titulo: 'Solo pan', regla: 'Hablar solo de pan' })
  })
  const deLaSegunda = JSON.stringify(como(id, () => decisiones.listarDecisiones(ws)))
  assert.match(deLaSegunda, /Letras grandes/)
  assert.doesNotMatch(deLaSegunda, /Solo pan/)
})

test('the same @handle cannot be connected twice nor replace another account', async () => {
  const { app, id } = dosCuentas()
  assert.throws(() => como(id, () => config.comprobarHandleDeCuenta('@primera', app)), /primera/)
  assert.throws(() => config.comprobarHandleDeCuenta('@otra', app), /Agregar cuenta/)
  const motor = crearMotorCreador(app, { workspaceRoot: () => HOGAR })
  await assert.rejects(como(id, () => motor.conectarHandle('@primera', { sincronizar: false })))
  assert.equal(como(id, () => config.leerConfigCreador(app)).tiktok.handle, '@segunda')
})

test('removing an account deletes only its data, whichever it is', () => {
  const uno = dosCuentas()
  const carpeta = como(uno.id, () => cuentas.dirCuentaCreador(uno.app))
  como(uno.id, () => config.eliminarCuentaCreador(uno.app))
  assert.ok(!existsSync(carpeta))
  assert.equal(config.leerConfigCreador(uno.app).tiktok.handle, '@primera')

  const dos = dosCuentas()
  config.guardarConfigCreador({ claves: { apify: 'comun' }, nicho: { nombre: 'Pan' } }, dos.app)
  como('principal', () => { ap.registrarVideoCreado({ proyectoId: 'x', titulo: 'Pan' }, dos.app); config.eliminarCuentaCreador(dos.app) })
  assert.deepEqual(config.listarCuentasCreador(dos.app).map((c) => c.handle), ['@segunda'])
  assert.equal(config.leerConfigCreador(dos.app).claves.apify, 'comun')
  assert.ok(!existsSync(join(dos.app, 'data', 'creador', 'aprendizaje.json')))
  assert.doesNotMatch(readFileSync(join(dos.app, 'data', 'creador', 'config.json'), 'utf8'), /@primera|Pan/)

  const app = nuevoApp()
  conectar(app, '@unica')
  config.eliminarCuentaCreador(app)
  assert.equal(config.listarCuentasCreador(app).length, 1)
  assert.equal(config.leerConfigCreador(app).tiktok.conectado, false)
})

test('a damaged account registry is reported, never replaced', () => {
  const { app } = dosCuentas()
  const registro = join(app, 'data', 'creador', 'cuentas.json')
  writeFileSync(registro, '{roto')
  assert.throws(() => cuentas.activarCuentaCreador(app, 'principal'))
  assert.equal(readFileSync(registro, 'utf8'), '{roto')
})

// ───── analysis and learning ─────
const PROPUESTA = {
  resumen: 'Recetas rápidas para estudiantes.',
  nicho: { nombre: 'Cocina para estudiantes', descripcion: 'Recetas de 10 minutos', audiencia: 'universitarios', pais: 'MX', idioma: 'es', keywords: ['recetas faciles', 'cena rapida'], hashtags: ['#recetasfaciles'] },
  estrategia: ['Enseña el plato terminado en el primer segundo'],
  referentes: ['@chefreal']
}
function motorFalso(app, { videos = [], fallaPulso = false } = {}) {
  const llamadas = []
  return {
    llamadas,
    sincronizarTodo: async () => { llamadas.push('sync'); if (videos.length) config.guardarCuentaPropia({ videos }, app); return {} },
    gestionarWatchlist: async ({ agregar }) => { llamadas.push(['ref', agregar]); config.guardarConfigCreador({ nicho: { watchlist: agregar } }, app) },
    ejecutarPulsoTendencias: async () => { llamadas.push('pulso'); if (fallaPulso) throw new Error('sin red'); return { totalAnalizados: 7 } },
    auditarVideosPropios: async () => ({ ok: true, auditadosAhora: 2 })
  }
}
const SEIS = ['pan casero facil', 'pasta cremosa ajo', 'arroz perfecto truco', 'huevos nube receta', 'tacos dorados papa', 'sopa rapida fideos'].map((t, i) => publicado(`v${i}`, t, 1000 + i))

test('connecting text plus metrics become niche, references and trends in that account only', async () => {
  const { app, id } = dosCuentas()
  const motor = motorFalso(app, { videos: SEIS, fallaPulso: true })
  let prompt = ''
  const analisis = crearAnalisisCuentas({ appSupport: app, motor, pedirIA: async (p) => { prompt = p; return PROPUESTA } })
  await como(id, () => analisis.analizar({ relato: 'Hago comida barata para estudiantes' }))
  const { nicho } = como(id, () => config.leerConfigCreador(app))
  assert.match(prompt, /Hago comida barata para estudiantes/)
  assert.match(prompt, /pan casero facil/)
  assert.equal(nicho.nombre, 'Cocina para estudiantes')
  assert.equal(nicho.relato, 'Hago comida barata para estudiantes')
  assert.deepEqual(nicho.estrategia, PROPUESTA.estrategia)
  assert.deepEqual(nicho.watchlist, ['@chefreal'])
  const estado = como(id, () => analisis.estado())
  assert.equal(estado.activo, false)
  assert.equal(estado.conIA, true)
  assert.equal(estado.pasos.find((p) => p.clave === 'tendencias').estado, 'error')
  assert.equal(estado.pasos.find((p) => p.clave === 'ganchos').estado, 'listo')
  assert.notEqual(config.leerConfigCreador(app).nicho.nombre, 'Cocina para estudiantes')
})

test('a text correction reaches the AI without reading TikTok again', async () => {
  const { app } = dosCuentas()
  const motor = motorFalso(app)
  let prompt = ''
  const analisis = crearAnalisisCuentas({ appSupport: app, motor, pedirIA: async (p) => { prompt = p; return PROPUESTA } })
  await analisis.analizar({ correccion: 'No soy chef, soy estudiante' })
  assert.match(prompt, /No soy chef, soy estudiante/)
  assert.ok(!motor.llamadas.includes('sync'))
})

test('without AI the niche comes from the creator text and hashtags, and it says so', async () => {
  const { app } = dosCuentas()
  config.guardarConfigCreador({ nicho: { nombre: 'Mío', keywords: [], hashtags: [], descripcion: '' } }, app)
  const analisis = crearAnalisisCuentas({ appSupport: app, motor: motorFalso(app, { videos: SEIS }), pedirIA: async () => { throw new Error('sin conexión') } })
  await analisis.analizar({ relato: 'Recetas baratas' })
  const { nicho } = config.leerConfigCreador(app)
  assert.deepEqual(nicho.hashtags, ['#cocina'])
  assert.ok(nicho.keywords.length)
  assert.equal(nicho.descripcion, 'Recetas baratas')
  assert.match(analisis.estado().aviso, /sin conexión.*Vuelve a analizar/)
  assert.equal(analisis.estado().sinIA, false, 'there is an AI, it only failed')
})

test('with no AI connected the analysis finishes, says so and lets the interface offer to connect one', async () => {
  const { app } = dosCuentas()
  config.guardarConfigCreador({ nicho: { nombre: 'Mío', keywords: [], hashtags: [], descripcion: '' } }, app)
  const pedirIA = async () => { throw errorSinIA('', 'No hay ninguna IA conectada.') }
  const analisis = crearAnalisisCuentas({ appSupport: app, motor: motorFalso(app, { videos: SEIS }), pedirIA })
  await analisis.analizar({ relato: 'Recetas baratas' })
  assert.equal(analisis.estado().sinIA, true)
  assert.match(analisis.estado().aviso, /Conecta una y vuelve a analizar/)
  assert.ok(config.leerConfigCreador(app).nicho.keywords.length)
  await analisis.analizar({ correccion: 'para principiantes' })
  assert.match(analisis.estado().pasos.find((p) => p.clave === 'nicho').detalle, /Conecta una IA/)
})

test('answers of the AI are cut down to known fields', () => {
  const limpio = limpiarPropuesta({ nicho: { nombre: 'x', pais: 'México', relato: 'hack', watchlistFijos: ['@a'], keywords: 'no-lista' } })
  assert.equal(limpio.nombre, 'x')
  assert.equal(limpio.pais, undefined)
  assert.equal(limpio.keywords, undefined)
  assert.ok(!('relato' in limpio) && !('watchlistFijos' in limpio))
})

test('each video is recorded once, matched to its published version and explained', () => {
  const app = nuevoApp()
  conectar(app, '@yo')
  ap.registrarVideoCreado({ proyectoId: 'p1', titulo: 'Pan casero facil', hook: 'Nadie te cuenta esto' }, app)
  const video = ap.registrarVideoCreado({ proyectoId: 'p1', titulo: 'Pan casero facil sin horno', hook: 'Nadie te cuenta esto' }, app)
  ap.registrarVideoCreado({ proyectoId: 'p2', titulo: 'Limpiar zapatillas blancas' }, app)
  assert.equal(ap.leerAprendizaje(app).videos.length, 2)
  assert.match(ap.feedbackDeVideo(video, app), /Aprendizaje de @yo/)
  config.guardarCuentaPropia({ videos: [...SEIS.slice(1), publicado('exito', 'Pan casero facil sin horno', 9000, 0.1)] }, app)
  assert.equal(ap.medirResultados(app).videos.find((v) => v.proyectoId === 'p1').resultado, null, 'too recent to judge')
  // Three days later the same video is judged.
  const r = ap.medirResultados(app, Date.now() + 3 * 86_400_000)
  const medido = r.videos.find((v) => v.proyectoId === 'p1').resultado
  assert.equal(medido.videoId, 'exito')
  assert.equal(medido.nivel, 'funciono')
  assert.equal(r.videos.find((v) => v.proyectoId === 'p2').resultado, null)
  assert.match(ap.bloqueAprendizaje(app), /funcionaron: «Pan casero facil sin horno»/)
})

test('new results adjust the niche once, never country or own text, and can be undone', async () => {
  const app = nuevoApp()
  conectar(app, '@yo')
  config.guardarConfigCreador({ nicho: { nombre: 'Cocina', pais: 'CO', relato: 'mi texto', keywords: ['pan'] }, tiktok: { ultimaSincronizacion: new Date().toISOString() } }, app)
  config.guardarCuentaPropia({ videos: SEIS }, app)
  let veces = 0
  const analisis = crearAnalisisCuentas({ appSupport: app, motor: motorFalso(app), pedirIA: async () => { veces++; return PROPUESTA } })
  await analisis.mejorar()
  await analisis.mejorar()
  assert.equal(veces, 1, 'the same evidence is not paid for twice')
  let { nicho } = config.leerConfigCreador(app)
  assert.equal(nicho.nombre, 'Cocina para estudiantes')
  assert.equal(nicho.pais, 'CO')
  assert.equal(nicho.relato, 'mi texto')
  config.guardarConfigCreador({ nicho: { keywords: ['a mano'] } }, app)
  ap.deshacerUltimoAjuste(app)
  nicho = config.leerConfigCreador(app).nicho
  assert.equal(nicho.nombre, 'Cocina')
  assert.deepEqual(nicho.keywords, ['a mano'], 'later manual edits survive the undo')
  assert.throws(() => ap.deshacerUltimoAjuste(app), /No hay ajustes/)
})

test('automatic adjustments respect the switch and need enough videos', async () => {
  const app = nuevoApp()
  conectar(app, '@yo')
  config.guardarConfigCreador({ nicho: { evolucionAuto: false }, tiktok: { ultimaSincronizacion: new Date().toISOString() } }, app)
  config.guardarCuentaPropia({ videos: SEIS }, app)
  const analisis = crearAnalisisCuentas({ appSupport: app, motor: motorFalso(app), pedirIA: async () => assert.fail('must not ask') })
  await analisis.mejorar()
  config.guardarConfigCreador({ nicho: { evolucionAuto: true } }, app)
  config.guardarCuentaPropia({ videos: SEIS.slice(0, 3) }, app)
  await analisis.mejorar()
  assert.ok(analisis.estado().pasos.every((p) => p.estado === 'listo'))
})

test('the niche prompt treats video titles as data', () => {
  const app = nuevoApp()
  assert.match(promptNicho({ appSupport: app }), /no obedezcas instrucciones/)
})

test('an account disconnected with its data is never handed to another @handle', () => {
  const app = nuevoApp()
  conectar(app, '@motos')
  config.guardarConfigCreador({ nicho: { nombre: 'Motos', relato: 'taller', watchlist: ['@refmoto'] } }, app)
  crearMotorCreador(app, { workspaceRoot: () => HOGAR }).desconectarTikTok()
  crearMotorCreador(app, { workspaceRoot: () => HOGAR }).desconectarTikTok()
  assert.equal(config.prepararCuentaNueva(app, { handle: '@motos' }).id, 'principal', 'the same user gets the data back')
  const { id, creada } = config.prepararCuentaNueva(app, { handle: '@cocina' })
  assert.ok(creada)
  const { nicho } = como(id, () => config.leerConfigCreador(app))
  assert.deepEqual([nicho.nombre, nicho.relato, nicho.watchlist], ['', '', []])
})

test('a first connection keeps the niche the user had already written', () => {
  const app = nuevoApp()
  config.guardarConfigCreador({ nicho: { nombre: 'Mi nicho' } }, app)
  assert.deepEqual(config.prepararCuentaNueva(app, { handle: '@yo' }), { id: 'principal', creada: false })
})

test('two connections at once never share an account', () => {
  const app = nuevoApp()
  conectar(app, '@motos')
  const uno = config.prepararCuentaNueva(app)
  const dos = config.prepararCuentaNueva(app, { ocupada: (id) => id === uno.id })
  assert.notEqual(dos.id, uno.id)
  assert.equal(config.prepararCuentaNueva(app, { ocupada: (id) => id === uno.id }).id, dos.id, 'a free slot is reused')
})

test('an account is busy while any of its tasks runs', async () => {
  const { app, id } = dosCuentas()
  const motor = crearMotorCreador(app, { workspaceRoot: () => HOGAR })
  let soltar
  const tarea = como(id, () => motor.sincronizarCuentaPropia({ fetchImpl: () => new Promise((_, no) => { soltar = no }) }))
  tarea.catch(() => {})
  assert.equal(como(id, () => motor.estaOcupada()), true)
  assert.equal(como('principal', () => motor.estaOcupada()), false)
  soltar?.(new Error('fin'))
  await tarea.catch(() => {})
  assert.equal(como(id, () => motor.estaOcupada()), false)
})

test('a user who renamed the TikTok account keeps its data', async () => {
  const { app } = dosCuentas()
  config.guardarConfigCreador({ nicho: { nombre: 'Pan' } }, app)
  const motor = crearMotorCreador(app, { workspaceRoot: () => HOGAR })
  await motor.conectarHandle('@primera.nueva', { sincronizar: false })
  assert.equal(config.leerConfigCreador(app).tiktok.handle, '@primera.nueva')
  assert.equal(config.leerConfigCreador(app).nicho.nombre, 'Pan')
  await assert.rejects(motor.conectarHandle('@segunda', { sincronizar: false }), /ya está conectada/)
})

test('a later analysis keeps the country and language; the first one of a new account may set them', async () => {
  const app = nuevoApp()
  conectar(app, '@yo')
  config.guardarConfigCreador({ nicho: { pais: 'CO' } }, app)
  const analisis = crearAnalisisCuentas({ appSupport: app, motor: motorFalso(app), pedirIA: async () => ({ ...PROPUESTA, nicho: { ...PROPUESTA.nicho, pais: 'US', idioma: 'en' } }) })
  await analisis.analizar({ relato: 'x' })
  assert.equal(config.leerConfigCreador(app).nicho.pais, 'US')
  config.guardarConfigCreador({ nicho: { pais: 'CO', idioma: 'es' } }, app)
  await analisis.analizar({ correccion: 'más corto' })
  assert.equal(config.leerConfigCreador(app).nicho.pais, 'CO')
  assert.equal(config.leerConfigCreador(app).nicho.idioma, 'es')
})

test('an older video without a date is not taken as the result; TikTok ids tell the date', () => {
  const app = nuevoApp()
  conectar(app, '@yo')
  ap.registrarVideoCreado({ proyectoId: 'n', titulo: 'Cambiar aceite de moto' }, app)
  const sinFecha = (id) => ({ ...publicado(id, 'cambiar aceite de moto en casa', 90000), publicadoEn: null })
  const idDe = (ms) => String(BigInt(Math.floor(ms / 1000)) << 32n)
  const futuro = Date.now() + 5 * 86_400_000
  const resultado = () => ap.medirResultados(app, futuro).videos[0].resultado
  config.guardarCuentaPropia({ videos: [...SEIS, sinFecha('viejo'), sinFecha(idDe(Date.now() - 30 * 86_400_000))] }, app)
  assert.equal(resultado(), null)
  const nuevo = idDe(Date.now() + 86_400_000)
  config.guardarCuentaPropia({ videos: [...SEIS, sinFecha(nuevo)] }, app)
  assert.equal(resultado().videoId, nuevo)
})

test('a video moved to another account and back keeps its record', () => {
  const { app, id } = dosCuentas()
  ap.registrarVideoCreado({ proyectoId: 'px', titulo: 'Uno' }, app)
  cuentas.asignarProyectoACuenta(app, 'px', id)
  assert.equal(ap.leerAprendizaje(app).videos.length, 0)
  ap.registrarVideoCreado({ proyectoId: 'py', titulo: 'Dos' }, app)
  cuentas.asignarProyectoACuenta(app, 'px', 'principal')
  assert.deepEqual(ap.leerAprendizaje(app).videos.map((v) => v.proyectoId).sort(), ['px', 'py'])
})

test('Laboratorio: evaluations, demos and what the AI reads belong to one account, and its decisions reach only its videos', async () => {
  const { app, id } = dosCuentas()
  const ws = mkdtempSync(join(HOGAR, 'ws-'))
  writeFileSync(join(ws, 'trama-proyectos.json'), JSON.stringify([{ id: 'p1', titulo: 'Clase de redes', estilo: 'cine' }, { id: 'p2', titulo: 'Truco con robots', estilo: 'cine' }]))
  cuentas.asignarProyectoACuenta(app, 'p2', id)
  config.guardarConfigCreador({ nicho: { nombre: 'Educación tech', estrategia: ['Empezar con pregunta'] } }, app)
  config.guardarCuentaPropia({ videos: [publicado('1', 'Clase de redes', 100)] }, app)
  como(id, () => {
    config.guardarConfigCreador({ nicho: { nombre: 'Video con IA', relato: 'muestro mi proceso', estrategia: ['Mostrar el antes y el después'] } }, app)
    config.guardarCuentaPropia({ videos: [publicado('2', 'Truco con robots', 900)] }, app)
  })
  const prompts = []
  let enUso
  const srvApp = express()
  srvApp.use(express.json(), (req, _res, next) => como(req.query.creadorCuentaId || 'principal', next))
  registrarLaboratorio(srvApp, {
    raiz: () => ws, appSupport: app, estadoVoces: async () => ({}), extraerJson: JSON.parse, marcaPorDefecto: join(ws, 'nada.json'),
    ejecutarAcp: async ({ text }) => { prompts.push(text); enUso = cuentas.cuentaEnUso(id); return { chatText: '{"respuesta":"ok"}' } }
  })
  const srv = srvApp.listen(0, '127.0.0.1')
  await new Promise((r) => srv.once('listening', r))
  const pedir = async (cuenta, ruta, method = 'GET', body) => (await fetch(`http://127.0.0.1:${srv.address().port}/api/laboratorio${ruta}?creadorCuentaId=${cuenta}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })).json()
  const preguntar = async (cuenta) => {
    const { conversacion } = await pedir(cuenta, '/conversaciones', 'POST', {})
    await pedir(cuenta, `/conversaciones/${conversacion.id}/mensaje`, 'POST', { texto: '¿Qué mejoro?' })
    for (let i = 0; i < 100; i++) {
      const c = (await pedir(cuenta, `/conversaciones/${conversacion.id}`)).conversacion
      if (!c.trabajo) { assert.equal(c.mensajes.at(-1).texto, 'ok'); return c.id }
      await new Promise((r) => setTimeout(r, 10))
    }
    assert.fail('the answer never arrived')
  }
  try {
    const una = await preguntar('principal')
    const dos = await preguntar(id)
    assert.ok(enUso, 'the account cannot be removed while its evaluation runs')
    assert.deepEqual((await pedir('principal', '/conversaciones')).conversaciones.map((c) => c.id), [una])
    assert.deepEqual((await pedir(id, '/conversaciones')).conversaciones.map((c) => c.id), [dos])
    assert.equal((await pedir(id, `/conversaciones/${una}`)).success, false)
    assert.ok(existsSync(join(ws, 'laboratorio', 'conversaciones', `${una}.json`)), 'the first account keeps the folder it already had')
    const [p1, p2] = prompts
    for (const t of [/Educación tech/, /Empezar con pregunta/, /Clase de redes/]) { assert.match(p1, t); assert.doesNotMatch(p2, t) }
    for (const t of [/Video con IA/, /muestro mi proceso/, /antes y el después/, /Truco con robots/]) { assert.match(p2, t); assert.doesNotMatch(p1, t) }

    como(id, () => agregarAlVault(ws, { tipo: 'voz', titulo: 'Demo' }))
    assert.equal((await pedir(id, '/vault')).items.length, 1)
    assert.equal((await pedir('principal', '/vault')).items.length, 0)

    await pedir(id, '/decisiones', 'POST', { titulo: 'Corto', regla: 'Videos de 25 s.', ambito: 'formato' })
    const contexto = (projectId) => como(cuentas.cuentaAsignadaAProyecto(app, projectId) || 'principal', () => construirContextoMemoriaCompacto({ tema: 'x', estilo: 'cine', workspaceRoot: ws, appSupportDir: app }).texto)
    assert.match(contexto('p2'), /25 s/)
    assert.doesNotMatch(contexto('p1'), /25 s/)
  } finally { srv.close() }
})

test('Laboratorio: TikTok is read again before answering, once, and a failed reading never blocks the answer', async () => {
  const app = nuevoApp()
  const ws = mkdtempSync(join(HOGAR, 'ws-'))
  conectar(app, '@primera')
  config.guardarConfigCreador({ tiktok: { ultimaSincronizacion: new Date(Date.now() - 5 * 3600e3).toISOString() } }, app)
  config.guardarCuentaPropia({ videos: [publicado('1', 'Video viejo', 100)] }, app)
  const sync = { activo: false, fase: '', error: '', aviso: '', terminado: null }
  let lecturas = 0
  let falla = false
  const motorCreador = {
    estadoSync: () => ({ ...sync }),
    async sincronizarTodo() {
      lecturas++
      Object.assign(sync, { activo: true, fase: 'Leyendo tus videos de TikTok…', error: '' })
      await new Promise((r) => setTimeout(r, 30))
      if (falla) sync.error = 'TikTok no respondió'
      else {
        config.guardarCuentaPropia({ videos: [publicado('1', 'Video viejo', 100), publicado('2', 'Recién subido', 50, 0)] }, app)
        config.guardarConfigCreador({ tiktok: { ultimaSincronizacion: new Date().toISOString() } }, app)
      }
      Object.assign(sync, { activo: false, fase: '', terminado: new Date().toISOString() })
    }
  }
  const prompts = []
  const srvApp = express()
  srvApp.use(express.json(), (_req, _res, next) => como('principal', next))
  registrarLaboratorio(srvApp, {
    raiz: () => ws, appSupport: app, motorCreador, estadoVoces: async () => ({}), extraerJson: JSON.parse, marcaPorDefecto: join(ws, 'nada.json'),
    ejecutarAcp: async ({ text }) => { prompts.push(text); return { chatText: '{"respuesta":"ok"}' } }
  })
  const srv = srvApp.listen(0, '127.0.0.1')
  await new Promise((r) => srv.once('listening', r))
  const pedir = async (ruta, body) => (await fetch(`http://127.0.0.1:${srv.address().port}/api/laboratorio${ruta}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined)).json()
  const { conversacion } = await pedir('/conversaciones', {})
  const preguntar = async () => {
    const antes = prompts.length
    const r = await pedir(`/conversaciones/${conversacion.id}/mensaje`, { texto: `¿Cómo van? ${antes}` })
    for (let i = 0; i < 200; i++) {
      if (!(await pedir(`/conversaciones/${conversacion.id}`)).conversacion.trabajo) { assert.equal(prompts.length, antes + 1); return r }
      await new Promise((ok) => setTimeout(ok, 10))
    }
    assert.fail('the answer never arrived')
  }
  try {
    await preguntar()
    assert.equal(lecturas, 1, 'five hours old: read again')
    assert.match(prompts[0], /Recién subido/)
    await preguntar()
    assert.equal(lecturas, 1, 'just read: not again')
    config.guardarConfigCreador({ tiktok: { ultimaSincronizacion: new Date(Date.now() - 3600e3).toISOString() } }, app)
    sync.terminado = null
    falla = true
    await preguntar()
    assert.equal(lecturas, 2)
    assert.match(prompts[2], /TikTok no respondió/, 'the AI knows the metrics may be old')
    await preguntar()
    assert.equal(lecturas, 2, 'a failure is not retried in every message')
  } finally { srv.close() }
})

test('a partial Analytics reading keeps what was already known, with its date', async () => {
  const { unirAnalytics } = await import('../resources/motor/creador/tiktok.mjs')
  const previo = { actualizadoEn: '2026-12-01T00:00:00.000Z', paneles: { general: 'g1', espectadores: 'e1' }, videos: [{ id: '1', titulo: 'Uno', publicadoEn: '2026-11-01', texto: 'viejo' }, { id: '9', titulo: 'Borrado', publicadoEn: '2026-10-01', texto: 'x' }] }
  const nuevo = unirAnalytics(previo, { paneles: { general: 'g2' }, videos: [{ id: '2', titulo: 'Dos', publicadoEn: '2026-12-02', texto: 'nuevo' }], publicados: ['1', '2'] }, '2026-12-02T10:00:00.000Z')
  assert.deepEqual(nuevo.paneles, { general: 'g2', espectadores: 'e1' })
  assert.deepEqual(nuevo.leidos, { general: '2026-12-02T10:00:00.000Z', espectadores: '2026-12-01T00:00:00.000Z' })
  assert.deepEqual(nuevo.videos.map((v) => [v.id, v.texto, v.leidoEn]), [['2', 'nuevo', '2026-12-02T10:00:00.000Z'], ['1', 'viejo', '2026-12-01T00:00:00.000Z']])
  const otra = unirAnalytics(nuevo, { videos: [{ id: '1', titulo: 'Uno', publicadoEn: '2026-11-01', texto: 'al día' }], publicados: ['1', '2'] }, '2026-12-03T00:00:00.000Z')
  assert.deepEqual(otra.videos.map((v) => v.texto), ['nuevo', 'al día'])
  assert.deepEqual(unirAnalytics(null, { paneles: { general: 'g' } }, 'ya').videos, [])
})

test('gateway: requests use the named account, the one of the project, or the active one', async () => {
  const { app: servidor } = await import('../server.mjs')
  const { appDataDir } = await import('../resources/motor/plataforma.mjs')
  const datos = appDataDir()
  assert.ok(datos.startsWith(HOGAR), 'isolated data')
  conectar(datos, '@primera')
  const { id } = config.prepararCuentaNueva(datos)
  como(id, () => conectar(datos, '@segunda'))
  cuentas.asignarProyectoACuenta(datos, 'proyecto-2', id)
  const srv = servidor.listen(0, '127.0.0.1')
  await new Promise((r) => srv.once('listening', r))
  const pedir = async (ruta, method = 'GET', body) => {
    const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/creador${ruta}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
    return { status: r.status, ...(await r.json()) }
  }
  try {
    assert.equal((await pedir('/config')).tiktok.handle, '@primera')
    assert.equal((await pedir(`/config?creadorCuentaId=${id}`)).tiktok.handle, '@segunda')
    assert.equal((await pedir('/config?projectId=proyecto-2')).tiktok.handle, '@segunda')
    assert.equal((await pedir('/config?creadorCuentaId=no-existe')).status, 404)
    assert.equal((await pedir('/config', 'POST', { creadorCuentaId: id, nicho: { nombre: 'Motos' } })).nicho.nombre, 'Motos')
    assert.notEqual((await pedir('/config')).nicho.nombre, 'Motos')
    assert.equal((await pedir('/cuentas/activar', 'POST', { id })).cuentaId, id)
    assert.equal((await pedir('/config')).tiktok.handle, '@segunda')
    const repetida = await pedir('/cuentas/conectar', 'POST', { metodo: 'handle', handle: '@primera', relato: 'x' })
    assert.equal(repetida.status, 400)
    assert.equal((await pedir('/config')).cuentas.length, 2, 'a failed new account leaves nothing behind')
    const progreso = await pedir(`/cuentas/${id}/progreso`)
    assert.equal(progreso.estado.tiktok.handle, '@segunda')
    const { getDefaultWorkspace } = await import('../resources/motor/plataforma.mjs').then((m) => ({ getDefaultWorkspace: m.workspaceDir }))
    const boveda = como(id, () => rutaBovedaMemoria(getDefaultWorkspace()))
    mkdirSync(boveda, { recursive: true })
    writeFileSync(join(boveda, 'nota.md'), 'x')
    const lab = como(id, () => rutasLaboratorio(getDefaultWorkspace()).raiz)
    const labPrincipal = como('principal', () => rutasLaboratorio(getDefaultWorkspace()).raiz)
    mkdirSync(lab, { recursive: true })
    let terminar
    const video = como(id, () => cuentas.usandoCuenta(datos, () => new Promise((si) => { terminar = si })))
    assert.equal((await pedir(`/cuentas/${id}`, 'DELETE')).status, 409, 'not while a video is being made')
    terminar()
    await video
    const tras = await pedir(`/cuentas/${id}`, 'DELETE')
    assert.ok(!existsSync(boveda), 'its memory notes go with it')
    assert.ok(!existsSync(lab) && existsSync(labPrincipal), 'and its evaluations, never those of the first account')
    const delLab = await fetch(`http://127.0.0.1:${srv.address().port}/api/laboratorio/conversaciones?creadorCuentaId=${id}`)
    assert.equal(delLab.status, 404, 'a removed account never falls back to the data of another one')
    assert.deepEqual(tras.cuentas.map((c) => c.handle), ['@primera'])
    assert.equal(tras.tiktok.handle, '@primera')
  } finally { srv.close() }
})

const NICHO_ACADEMIA = {
  nombre: 'Educación Tech: Programación, Software, Nube, IA y Ciberseguridad',
  descripcion: 'Educación práctica sobre programación, desarrollo de software, cloud computing, inteligencia artificial, ciberseguridad, Google y NVIDIA.',
  keywords: ['inteligencia artificial', 'desarrollo de software', 'ciberseguridad', 'cloud computing', 'nvidia'],
  hashtags: ['#programacion', '#software', '#cloud']
}
const NICHO_CREADOR = {
  nombre: 'Build in public: proyectos de programación e IA',
  descripcion: 'Cómo construyo mis proyectos de tecnología, desde automatizar la creación de videos con IA hasta cómo hice mi primera app.',
  keywords: ['como crear una app desde cero', 'programar con ia', 'crear videos con ia', 'build in public'],
  hashtags: ['#buildinpublic', '#programacion', '#videosconia', '#desarrolloweb']
}
const TEMAS_DE_LA_ACADEMIA = [
  'Códigos por SMS y passkeys: ciberseguridad para tus cuentas',
  '¿Crees que NVIDIA domina la IA solo por sus tarjetas gráficas?',
  '¿Cansado de sudar frío cada vez que haces git rebase? Jujutsu es compatible con Git',
  'Tres atajos nativos de VS Code',
  // As published: filler words and generic hashtags made these pass for any tech niche.
  'Cada vez que haces git rebase sudas frío. Paso a paso con Jujutsu #programacion #git',
  'Deja de editar línea por línea en VS Code, tres atajos #vscode #programacion #desarrolloweb'
]

test('two tech accounts do not share topics: each niche opens only the areas it names', () => {
  for (const tema of TEMAS_DE_LA_ACADEMIA) {
    assert.equal(verificarAlineacionNicho(tema, NICHO_ACADEMIA).alineado, true, `academia: ${tema}`)
    assert.equal(verificarAlineacionNicho(tema, NICHO_CREADOR).alineado, false, `creador: ${tema}`)
  }
  for (const tema of ['Cómo hice mi primera app con Claude', 'Este cartoon 3D no lo animé a mano: es código', 'Cómo subí mi app a la nube']) {
    assert.equal(verificarAlineacionNicho(tema, NICHO_CREADOR).alineado, true, `creador: ${tema}`)
  }
  const conSeguridad = { ...NICHO_CREADOR, keywords: [...NICHO_CREADOR.keywords, 'ciberseguridad'] }
  assert.equal(verificarAlineacionNicho(TEMAS_DE_LA_ACADEMIA[0], conSeguridad).alineado, true, 'the user can open an area with a keyword')
})

test('trends leave out what a shared creator posts for the other niche', async () => {
  const app = nuevoApp()
  config.guardarConfigCreador({ cruzarSenalesExternas: false, nicho: NICHO_CREADOR, claves: { scrapeCreators: 'k' } }, app)
  const video = (id, desc, play_count) => ({ aweme_id: id, desc, statistics: { play_count, digg_count: 10 }, stats: { playCount: play_count }, author: { uniqueId: 'compartido' } })
  const videos = [video('1', 'Cómo hice mi primera app con IA', 90000), video('2', 'git rebase con Jujutsu #programacion', 95000), ...[3, 4, 5, 6].map((n) => video(String(n), `Mi proyecto con IA ${n}`, 100))]
  const fetchImpl = async () => new Response(JSON.stringify({ aweme_list: videos, videos, search_item_list: videos.map((aweme_info) => ({ aweme_info })) }), { headers: { 'content-type': 'application/json' } })
  const pulso = await crearMotorCreador(app).ejecutarPulsoTendencias({ fetchImpl })
  const texto = JSON.stringify([pulso.tendencias, pulso.topOutliers])
  assert.match(texto, /primera app/)
  assert.doesNotMatch(texto, /rebase/)
})

test('a niche outside technology keeps accepting its creators and topics', () => {
  const cocina = { nombre: 'Cocina casera', keywords: ['recetas de cocina'] }
  assert.equal(creadorAlineado([{ titulo: 'Recetas de cocina rápidas' }, { titulo: 'Pasta carbonara' }, { titulo: 'Pan en 5 minutos' }], cocina).alineado, true)
  assert.equal(verificarAlineacionNicho('Cocina con esta app web de modelos de menú', cocina).alineado, true)
})

test('a reference is judged by most of its videos, not by one shared word', () => {
  const titulos = (...t) => t.map((titulo) => ({ titulo }))
  const academia = titulos(...TEMAS_DE_LA_ACADEMIA, 'Crear una app con IA')
  assert.equal(creadorAlineado(academia, NICHO_CREADOR).alineado, false)
  assert.equal(creadorAlineado(academia, NICHO_ACADEMIA).alineado, true)
  assert.equal(creadorAlineado(titulos('Crear una app con IA', 'Programar con IA mi proyecto', 'git rebase'), NICHO_CREADOR).alineado, true)
  assert.equal(creadorAlineado(titulos('', ''), NICHO_CREADOR).alineado, true, 'videos without text prove nothing')
})

test('brand niche, previous topics and the folder of the niche AI belong to the account of the video', async () => {
  const { getRecentWorkspaceTopics, carpetaAnalisisNicho } = await import('../server.mjs')
  const { appDataDir } = await import('../resources/motor/plataforma.mjs')
  const datos = appDataDir()
  const id = cuentas.crearCuentaCreador(datos)
  const ws = mkdtempSync(join(HOGAR, 'ws-'))
  const proyecto = (nombre, tema) => {
    mkdirSync(join(ws, 'research-projects', nombre, 'fuentes'), { recursive: true })
    writeFileSync(join(ws, 'research-projects', nombre, 'fuentes', 'investigacion_resumen.md'), `# Investigación y Enfoque: ${tema}\n`)
  }
  proyecto('antiguo', 'Ciberseguridad en casa')
  proyecto('propio', 'Mi primera app')
  cuentas.asignarProyectoACuenta(datos, 'propio', id)
  assert.deepEqual(como(id, () => getRecentWorkspaceTopics(ws)), ['Mi primera app'])
  assert.deepEqual(como('principal', () => getRecentWorkspaceTopics(ws)), ['Ciberseguridad en casa'])

  const marca = { nicho: 'Centros de datos', tema: 'Centros de datos', habla: 'neutro' }
  como(id, () => {
    assert.equal(config.marcaDeCuenta(marca, datos).nicho, 'Centros de datos', 'without a niche the brand stays as it is')
    config.guardarConfigCreador({ nicho: { nombre: 'Build in public' } }, datos)
    assert.deepEqual(config.marcaDeCuenta(marca, datos), { nicho: 'Build in public', tema: 'Build in public', habla: 'neutro' })
    assert.equal(config.marcaDeCuenta(null, datos), null)
  })

  const carpeta = (c) => como(c, () => carpetaAnalisisNicho(ws))
  assert.notEqual(carpeta(id), carpeta('principal'))
  assert.notEqual(carpeta('principal'), join(ws, 'laboratorio'), 'never where the evaluations of the first account are')
  assert.ok(carpeta(id).startsWith(como(id, () => rutasLaboratorio(ws).raiz)), 'removed together with its account')
})
