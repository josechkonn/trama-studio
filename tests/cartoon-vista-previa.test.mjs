// Live preview of a Cartoon 3D short whose story.ts does not define the bridge short's constants.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { buscarRuntime } from '../resources/motor/cartoon/proyecto.mjs'
import { compilarVistaPrevia } from '../resources/motor/vista-previa.mjs'

const runtime = buscarRuntime()
const conProyecto = async (archivos, fn) => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'vista-'))
  try {
    await fs.mkdir(join(dir, 'src'))
    for (const [n, t] of Object.entries(archivos)) await fs.writeFile(join(dir, 'src', n), t)
    const esbuild = createRequire(join(runtime, 'package.json'))('esbuild')
    return await fn(dir, (entrada = 'index.ts') => compilarVistaPrevia(esbuild, { entryPoints: [join(dir, 'src', entrada)], bundle: true, write: false, format: 'iife', logLevel: 'silent' }, dir))
  } finally { await fs.rm(dir, { recursive: true, force: true }) }
}

test('a story without the bridge constants compiles, and its file is left untouched', { skip: !runtime && 'no video runtime' }, async () => {
  const story = 'export const FPS = 30;\n'
  const nombres = Array.from({ length: 15 }, (_, i) => `CONST_${i}`)
  await conProyecto({ 'index.ts': 'import "./cast";', 'story.ts': story, 'cast.ts': `import { FPS, ${nombres.join(', ')} } from "./story";\nconsole.log(FPS, ${nombres.join(', ')});` }, async (dir, compilar) => {
    const r = await compilar()
    assert.match(r.outputFiles[0].text, /CONST_14/)
    assert.equal(await fs.readFile(join(dir, 'src', 'story.ts'), 'utf8'), story)
  })
})

test('a missing export of any other file, or in code the AI wrote, is still an error', { skip: !runtime && 'no video runtime' }, async () => {
  await conProyecto({ 'index.ts': 'import { nada } from "./paint"; console.log(nada);', 'paint.ts': 'export const x = 1;' }, (_, compilar) => assert.rejects(compilar(), /No matching export/))
  await conProyecto({ 'index.ts': 'import "./escena";', 'escena.ts': 'import { TESLA } from "./story"; console.log(TESLA);', 'story.ts': 'export const FPS = 30;' }, (_, compilar) => assert.rejects(compilar(), /No matching export/))
})
