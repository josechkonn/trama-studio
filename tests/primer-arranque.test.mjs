import test from 'node:test'
import assert from 'node:assert/strict'
import { resumirPiezas, necesitaPreparar, siguientePorInstalar, siguienteElegido, formatoBytes, CLAVE_CONFIG_INICIAL, CLAVE_DEPENDENCIAS_OMITIDAS } from '../src/primerArranque.ts'

const libre = { activa: false, progreso: null, error: null, resultado: null }

const listo = {
  ffmpeg: { estado: { completo: true, faltan: [] }, instalacion: libre },
  navegador: { estado: { necesitaDescarga: false, ruta: '/Applications/Google Chrome.app/x' }, instalacion: libre },
  python: { estado: { grupos: { nucleo: { disponible: true, instalado: true } } }, instalacion: libre },
  transcripcion: { estado: { disponible: true, listo: true }, instalacion: libre },
  reaVideo: { estado: { disponible: true, listo: false, pesoEstimadoMb: 420 }, instalacion: libre },
  voiceStudio: { estado: { disponible: true, instalado: false, pesoEstimadoMb: 650 }, instalacion: libre }
}

test('a machine with all essential pieces ready needs no setup screen even when optionals are not installed', () => {
  const items = resumirPiezas(listo)
  assert.deepEqual(
    items.filter(i => !i.opcional).map(i => [i.id, i.estado]),
    [['ffmpeg', 'listo'], ['navegador', 'listo'], ['python', 'listo'], ['transcripcion', 'listo']]
  )
  assert.equal(necesitaPreparar(items), false)
  assert.equal(siguientePorInstalar(items), null)
})

test('selected optional pieces are included in necesitaPreparar and siguientePorInstalar', () => {
  const items = resumirPiezas(listo)
  const seleccion = { reaVideo: true, voiceStudio: false }
  assert.equal(necesitaPreparar(items, seleccion), true)
  assert.equal(siguientePorInstalar(items, seleccion), 'reaVideo')
})

test('missing pieces are listed in install order and the first missing one is next', () => {
  const items = resumirPiezas({
    ...listo,
    ffmpeg: { estado: { completo: false, faltan: ['drawtext'] }, instalacion: libre },
    python: { estado: { grupos: { nucleo: { disponible: true, instalado: false } } }, instalacion: libre }
  })
  assert.deepEqual(items.filter(i => !i.opcional).map(i => i.estado), ['falta', 'listo', 'falta', 'listo'])
  assert.equal(necesitaPreparar(items), true)
  assert.equal(siguientePorInstalar(items), 'ffmpeg')
})

test('an install in progress shows its percentage and blocks starting another one', () => {
  const items = resumirPiezas({
    ...listo,
    navegador: { estado: { necesitaDescarga: true }, instalacion: { ...libre, activa: true, progreso: { bajados: 70, total: 140 } } },
    python: { estado: { grupos: { nucleo: { instalado: false } } }, instalacion: libre }
  })
  const nav = items.find(i => i.id === 'navegador')
  assert.equal(nav.estado, 'instalando')
  assert.equal(nav.porcentaje, 50)
  assert.equal(siguientePorInstalar(items), null, 'one install at a time')
})

test('a download in several parts says which part it is on, so 100% then 0% does not look like a glitch', () => {
  const [ff] = resumirPiezas({
    ...listo,
    ffmpeg: { estado: { completo: false }, instalacion: { ...libre, activa: true, progreso: { bajados: 10485760, total: 20971520, pieza: 2, piezas: 2 } } }
  })
  assert.equal(ff.porcentaje, 50)
  assert.equal(ff.detalle, '10,0 MB de 20,0 MB · parte 2 de 2')
})

test('a pip phase without byte counts reports no percentage instead of a fake one', () => {
  const [, , py] = resumirPiezas({
    ...listo,
    python: { estado: { grupos: { nucleo: { instalado: false } } }, instalacion: { ...libre, activa: true, progreso: { fase: 'pip', grupo: 'nucleo' } } }
  })
  assert.equal(py.estado, 'instalando')
  assert.equal(py.porcentaje, null)
  assert.match(py.detalle, /paquetes/i)
})

test('a failed install shows the server error and is not retried automatically', () => {
  const items = resumirPiezas({
    ...listo,
    ffmpeg: { estado: { completo: false }, instalacion: { ...libre, error: 'HTTP 503' } }
  })
  assert.equal(items[0].estado, 'error')
  assert.match(items[0].detalle, /HTTP 503/)
  assert.equal(siguientePorInstalar(items), null, 'errors wait for the user to retry')
  assert.equal(necesitaPreparar(items), true)
})

test('an unknown or partial server answer degrades to "missing", never crashes', () => {
  const items = resumirPiezas({})
  assert.deepEqual(items.filter(i => !i.opcional).map(i => i.estado), ['falta', 'falta', 'falta', 'falta'])
})

test('transcription is the fourth step, and a PC that cannot run it is not blocked', () => {
  const items = resumirPiezas({ ...listo, transcripcion: { estado: { disponible: false, listo: false }, instalacion: libre } })
  const t = items.find(i => i.id === 'transcripcion')
  assert.equal(t.estado, 'listo')
  assert.match(t.detalle, /no disponible/i)
  assert.equal(necesitaPreparar(items), false)
  const falta = resumirPiezas({ ...listo, transcripcion: { estado: { disponible: true, listo: false }, instalacion: libre } })
  assert.equal(siguientePorInstalar(falta), 'transcripcion')
})

test('formatoBytes uses MB with one decimal', () => {
  assert.equal(formatoBytes(146_800_640), '140,0 MB')
  assert.equal(formatoBytes(0), '0,0 MB')
})

test('siguienteElegido installs only explicitly chosen pieces, essentials included', () => {
  const faltaFfmpeg = resumirPiezas({ ...listo, ffmpeg: { estado: { completo: false, faltan: [] }, instalacion: libre } })
  assert.equal(siguienteElegido(faltaFfmpeg, { ffmpeg: true }), 'ffmpeg')
  assert.equal(siguienteElegido(faltaFfmpeg, {}), null)
  assert.equal(siguienteElegido(faltaFfmpeg, { ffmpeg: false, reaVideo: true }), 'reaVideo')
})

test('siguienteElegido waits while a piece is installing or failed', () => {
  const instalando = resumirPiezas({ ...listo, ffmpeg: { estado: { completo: false }, instalacion: { activa: true, progreso: null, error: null } } })
  assert.equal(siguienteElegido(instalando, { ffmpeg: true, reaVideo: true }), null)
  const conError = resumirPiezas({ ...listo, ffmpeg: { estado: { completo: false }, instalacion: { activa: false, progreso: null, error: 'x' } } })
  assert.equal(siguienteElegido(conError, { ffmpeg: true, reaVideo: true }), null)
})

test('wizard storage keys are stable', () => {
  assert.equal(CLAVE_CONFIG_INICIAL, 'trama_config_inicial_v1')
  assert.equal(CLAVE_DEPENDENCIAS_OMITIDAS, 'trama_dependencias_omitidas')
})

test('a piece still being checked shows as comprobando and is never auto-installed', () => {
  const items = resumirPiezas({ ffmpeg: { estado: null, comprobando: true, instalacion: { activa: false, progreso: null, error: null, resultado: null } } })
  const ffmpeg = items.find((i) => i.id === 'ffmpeg')
  assert.equal(ffmpeg.estado, 'comprobando')
  assert.equal(ffmpeg.detalle, 'Comprobando…')
  assert.equal(siguienteElegido(items.filter((i) => i.id === 'ffmpeg'), { ffmpeg: true }), null)
  assert.equal(necesitaPreparar(items.filter((i) => i.id === 'ffmpeg')), true)
})

test('the video runtime piece shows download then unpack progress', () => {
  const inst = (progreso) => ({ motorVideo: { estado: { necesario: true, listo: false }, instalacion: { activa: true, progreso, error: null, resultado: null } } })
  const bajando = resumirPiezas(inst({ fase: 'descargando', bajados: 52428800, total: 104857600 })).find((i) => i.id === 'motorVideo')
  assert.equal(bajando.porcentaje, 50)
  const extrayendo = resumirPiezas(inst({ fase: 'extrayendo', porcentaje: 37 })).find((i) => i.id === 'motorVideo')
  assert.equal(extrayendo.porcentaje, 37)
  assert.equal(extrayendo.detalle, 'Descomprimiendo… 37%')
  const listo = resumirPiezas({ motorVideo: { estado: { necesario: true, listo: true } } }).find((i) => i.id === 'motorVideo')
  assert.equal(listo.estado, 'listo')
  assert.equal(resumirPiezas({ motorVideo: { estado: { necesario: false, listo: true } } }).some((i) => i.id === 'motorVideo'), false, 'not listed in development')
  assert.equal(resumirPiezas({}).some((i) => i.id === 'motorVideo'), false, 'not listed by an older server')
})
