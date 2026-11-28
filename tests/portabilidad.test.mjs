import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const archivos = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n)
  return statSync(p).isDirectory() ? archivos(p) : /\.(mjs|js|cjs)$/.test(n) ? [p] : []
})

test('no module derives ffprobe by renaming the ffmpeg path (ffmpeg.exe on Windows does not end in "ffmpeg")', () => {
  const culpables = archivos('resources/motor').filter((f) => /\.replace\(\/ffmpeg\$\/\s*,\s*['"]ffprobe['"]\)/.test(readFileSync(f, 'utf8')))
  assert.deepEqual(culpables, [], `use ffprobeBin()/resolverBinario('ffprobe') in: ${culpables.join(', ')}`)
})
