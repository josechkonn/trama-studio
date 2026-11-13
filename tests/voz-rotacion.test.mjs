import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crearMotorVozAIStudio } from '../voz-aistudio.mjs'

/** WAV PCM de 16 bits, 24 kHz, mono: medio segundo de un tono suave. */
function wav(segundos = 0.5) {
  const n = Math.round(24000 * segundos)
  const b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12)
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(24000, 24)
  b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 8) * 3000), 44 + i * 2)
  return b
}

test('una API key agotada (429) pasa sola a la siguiente y lo avisa', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-voz-'))
  mkdirSync(join(dir, 'data', 'voz'), { recursive: true })
  writeFileSync(join(dir, 'data', 'voz', 'cuentas.json'), JSON.stringify({ activa: 'k1', cuentas: [{ id: 'k1', tipo: 'apikey', apiKey: 'clave-uno-AAAA' }, { id: 'k2', tipo: 'apikey', apiKey: 'clave-dos-BBBB' }] }))
  const original = globalThis.fetch
  const usadas = []
  globalThis.fetch = async (url, opciones) => {
    const key = opciones?.headers?.['x-goog-api-key']
    usadas.push(key)
    if (key === 'clave-uno-AAAA') return new Response(JSON.stringify({ error: { message: 'Resource exhausted: quota exceeded per day' } }), { status: 429 })
    return new Response(JSON.stringify({ steps: [{ type: 'model_output', content: [{ type: 'audio', data: wav().toString('base64') }] }] }), { status: 200 })
  }
  try {
    const motor = crearMotorVozAIStudio(dir)
    let t = motor.pedirVoz({ texto: 'Hola, esto es una prueba.', voz: 'Achird', salida: join(dir, 'salida.wav') })
    for (let i = 0; i < 20 && (t.estado === 'en-fila' || t.estado === 'generando'); i++) t = await motor.esperarTrabajo(t.id, 3)
    assert.equal(t.estado, 'lista', t.error)
    assert.deepEqual(usadas, ['clave-uno-AAAA', 'clave-dos-BBBB'])
    assert.match(t.avisos.join(' '), /AAAA llegó a su límite/)
    const estado = motor.estadoPublico()
    const [uno, dos] = estado.cuentas
    assert.equal(uno.estado, 'agotada')
    assert.ok(uno.agotadaHasta > Date.now())
    assert.equal(dos.estado, 'disponible')
    assert.equal(dos.activa, true)
    assert.equal(dos.hoy.audios, 1)
    assert.ok(!JSON.stringify(estado).includes('clave-dos-BBBB'), 'la API key no se muestra entera')
    const guardado = JSON.parse(readFileSync(join(dir, 'data', 'voz', 'cuentas.json'), 'utf8'))
    assert.equal(guardado.activa, 'k2')
  } finally {
    globalThis.fetch = original
    rmSync(dir, { recursive: true, force: true })
  }
})

test('con todas las cuentas agotadas dice cuándo se libera la primera', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-voz-'))
  mkdirSync(join(dir, 'data', 'voz'), { recursive: true })
  const hasta = Date.now() + 3600_000
  writeFileSync(join(dir, 'data', 'voz', 'cuentas.json'), JSON.stringify({ activa: 'k1', cuentas: [{ id: 'k1', tipo: 'apikey', apiKey: 'x-1111', agotadaHasta: hasta }] }))
  try {
    const motor = crearMotorVozAIStudio(dir)
    let t = motor.pedirVoz({ texto: 'Hola.', voz: 'Achird', salida: join(dir, 's.wav') })
    for (let i = 0; i < 10 && (t.estado === 'en-fila' || t.estado === 'generando'); i++) t = await motor.esperarTrabajo(t.id, 2)
    assert.equal(t.estado, 'error')
    assert.match(t.error, /Todas tus cuentas .* límite; la primera se libera hacia las/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('una cuenta rechazada por Google (403) no deja el video sin voz: sigue con la siguiente', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-voz-'))
  mkdirSync(join(dir, 'data', 'voz'), { recursive: true })
  writeFileSync(join(dir, 'data', 'voz', 'cuentas.json'), JSON.stringify({ activa: 'k1', cuentas: [{ id: 'k1', tipo: 'apikey', apiKey: 'clave-uno-AAAA' }, { id: 'k2', tipo: 'apikey', apiKey: 'clave-dos-BBBB' }] }))
  const original = globalThis.fetch
  globalThis.fetch = async (url, opciones) => {
    if (opciones?.headers?.['x-goog-api-key'] === 'clave-uno-AAAA') return new Response(JSON.stringify({ error: { message: 'Http response at 400 or 500 level, http status code: 403' } }), { status: 403 })
    return new Response(JSON.stringify({ steps: [{ type: 'model_output', content: [{ type: 'audio', data: wav().toString('base64') }] }] }), { status: 200 })
  }
  try {
    const motor = crearMotorVozAIStudio(dir)
    let t = motor.pedirVoz({ texto: 'Hola, esto es una prueba.', voz: 'Achird', salida: join(dir, 'salida.wav') })
    for (let i = 0; i < 20 && (t.estado === 'en-fila' || t.estado === 'generando'); i++) t = await motor.esperarTrabajo(t.id, 3)
    assert.equal(t.estado, 'lista', t.error)
    assert.match(t.avisos.join(' '), /AAAA fue rechazada por Google \(403\)/)
    const [uno] = motor.estadoPublico().cuentas
    assert.ok(uno.agotadaHasta <= Date.now() + 11 * 60_000, 'solo se aparta un rato, no hasta medianoche')
  } finally {
    globalThis.fetch = original
    rmSync(dir, { recursive: true, force: true })
  }
})
