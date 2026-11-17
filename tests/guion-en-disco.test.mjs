import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { leerGuionDeDisco } from '../resources/motor/guion-en-disco.mjs'

const GUION = `# Deja de pedir «piensa paso a paso»

## Escena 1 — Gancho (~2,3 s · 7 palabras)
Deja de pedir piensa paso a paso.

## Escena 2 — Contexto (~2,5 s · 8 palabras)
En Claude Fable cinco punto dos, te sabotea.

## Escena 3 — Llamada a la acción (~2,6 s + 1,5 s cola · 7 palabras)
Comenta auditor y suscríbete para más claves.
`

function proyecto() {
  const cwd = mkdtempSync(join(tmpdir(), 'trama-guion-'))
  mkdirSync(join(cwd, 'guiones'))
  return cwd
}

test('recupera el guion que la IA dejó en guion.md cuando el turno se cortó', () => {
  const cwd = proyecto()
  try {
    writeFileSync(join(cwd, 'guiones', 'guion.md'), GUION)
    const d = leerGuionDeDisco(cwd, { selectedVoice: 'Achird' })
    assert.equal(d.guion.escenas.length, 3)
    assert.equal(d.guion.titulo, 'Deja de pedir «piensa paso a paso»')
    assert.equal(d.guion.escenas[0].nombre, 'Gancho')
    assert.equal(d.guion.escenas[0].locucion, 'Deja de pedir piensa paso a paso.')
    assert.equal(d.guion.escenas[2].duracionSegundos, 2.6)
    assert.equal(d.idea.hook, 'Deja de pedir piensa paso a paso.')
    assert.match(d.voz.textoFonetico, /suscríbete/)
  } finally { rmSync(cwd, { recursive: true, force: true }) }
})

test('prefiere las locuciones de flujo.json y conserva sus datos visuales', () => {
  const cwd = proyecto()
  try {
    writeFileSync(join(cwd, 'guiones', 'guion.md'), GUION)
    writeFileSync(join(cwd, 'guiones', 'flujo.json'), JSON.stringify({ titulo: 'X', escenas: [
      { locucion: 'Primera frase del flujo.', fondo: { tipo: 'papel' } },
      { locucion: 'Segunda frase del flujo.' }
    ] }))
    const d = leerGuionDeDisco(cwd)
    assert.equal(d.guion.escenas.length, 2)
    assert.equal(d.guion.escenas[0].locucion, 'Primera frase del flujo.')
    assert.deepEqual(d.guion.escenas[0].fondo, { tipo: 'papel' })
    assert.equal(d.guion.escenas[0].nombre, 'Gancho')
  } finally { rmSync(cwd, { recursive: true, force: true }) }
})

test('no toma un guion viejo como el del turno ni inventa uno si no hay', () => {
  const cwd = proyecto()
  try {
    assert.equal(leerGuionDeDisco(cwd), null)
    const ruta = join(cwd, 'guiones', 'guion.md')
    writeFileSync(ruta, GUION)
    const antes = new Date(Date.now() - 3600_000)
    utimesSync(ruta, antes, antes)
    assert.equal(leerGuionDeDisco(cwd, { desde: Date.now() - 60_000 }), null)
    assert.ok(leerGuionDeDisco(cwd))
  } finally { rmSync(cwd, { recursive: true, force: true }) }
})
