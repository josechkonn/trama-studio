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

test('cambiarRaiz also rewrites Windows paths stored inside JSON (backslashes are doubled there)', async () => {
  const { cambiarRaiz } = await import('../resources/motor/almacenamiento.mjs')
  const viejo = 'C:\\Users\\ana\\Videos\\TRAMA Studio'
  const nuevo = 'D:\\Proyectos\\TRAMA'
  const manifiesto = JSON.stringify({ video: `${viejo}\\proyecto\\video.mp4`, otra: 'C:\\Users\\ana\\Videos\\TRAMA Studio Old\\x' })
  const r = JSON.parse(cambiarRaiz(manifiesto, viejo, nuevo))
  assert.equal(r.video, 'D:\\Proyectos\\TRAMA\\proyecto\\video.mp4')
  assert.equal(r.otra, 'C:\\Users\\ana\\Videos\\TRAMA Studio Old\\x', 'a sibling folder with a longer name is not touched')
  assert.equal(cambiarRaiz('ruta: /Users/ana/TRAMA/x', '/Users/ana/TRAMA', '/Volumes/X/TRAMA'), 'ruta: /Volumes/X/TRAMA/x', 'POSIX paths unchanged')
})
