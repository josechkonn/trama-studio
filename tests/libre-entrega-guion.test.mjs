import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { leerGuionLibre } from '../resources/motor/libre/entrega.mjs'

test('leerGuionLibre devuelve guion.txt recortado', () => {
  const dir = mkdtempSync(join(tmpdir(), 'libre-guion-'))
  try {
    writeFileSync(join(dir, 'guion.txt'), '\n  Hola mundo.\n\nSegundo párrafo.  \n')
    assert.equal(leerGuionLibre(dir), 'Hola mundo.\n\nSegundo párrafo.')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('leerGuionLibre devuelve cadena vacía si no existe', () => {
  const dir = mkdtempSync(join(tmpdir(), 'libre-guion-'))
  try { assert.equal(leerGuionLibre(dir), '') } finally { rmSync(dir, { recursive: true, force: true }) }
})
