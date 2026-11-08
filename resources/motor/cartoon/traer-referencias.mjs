#!/usr/bin/env node
// Trae los cuadros de referencia de la skill (references/frames y references/sheets del repositorio
// claude-animated-shorts) a una carpeta local, para las hojas comparadas del paso 9. No viajan con la app: son material
// de estudio de un canal ajeno (nunca se suben, publican ni mandan a nadie; se usan para el look, nunca el contenido).
//
//   node traer-referencias.mjs            → imprime la carpeta (la baja si no está)
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import { join } from 'node:path'

const REPO = 'https://github.com/mromidev/claude-animated-shorts.git'
const destino = join(os.homedir(), 'Library', 'Application Support', 'TRAMA Studio', 'cartoon-referencias')
const cuadros = join(destino, 'references', 'frames')
if (!existsSync(cuadros)) {
  await fs.mkdir(join(destino, '..'), { recursive: true })
  await fs.rm(destino, { recursive: true, force: true })
  console.log('Bajando las referencias de la skill (≈18 MB)…')
  execFileSync('git', ['clone', '--depth', '1', '--filter=blob:none', '--sparse', REPO, destino], { stdio: 'inherit' })
  execFileSync('git', ['-C', destino, 'sparse-checkout', 'set', 'references'], { stdio: 'inherit' })
}
const n = (await fs.readdir(cuadros)).length
console.log(`${cuadros} (${n} cuadros de 540×960; nombre = corto_cuadro.jpg)`)
console.log(`${join(destino, 'references', 'sheets')} (una hoja de 60 cuadros por corto)`)
