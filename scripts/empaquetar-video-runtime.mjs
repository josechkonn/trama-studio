#!/usr/bin/env node
// Packs resources/video-runtime into ONE compressed package for the installer build (see resources/motor/runtime-video.mjs).
//   node scripts/empaquetar-video-runtime.mjs [--platform win32|darwin|linux] [--arch x64|arm64] [--embebido]
// Packing for another OS (a Windows installer built on macOS) first downloads that OS's native packages
// (esbuild, Remotion's compositor, rspack) next to the host ones; only the target's go into the package.
// Always writes build/runtime/video-runtime.json (bundled with the app). The package itself goes to release/, published
// with the GitHub release and downloaded by the app on first run (light installer). With --embebido it is also put in
// build/runtime/ so the installer carries it and works offline (local builds for testing in a VM).
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { empaquetarRuntime, nativosDelRuntime } from '../resources/motor/runtime-video.mjs'

const args = process.argv.slice(2)
const valor = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d }
const plataforma = valor('--platform', process.platform)
const arch = valor('--arch', process.arch)
const embebido = args.includes('--embebido')
const origen = 'resources/video-runtime'
const build = join('build', 'runtime')

if (!existsSync(join(origen, 'node_modules', 'remotion', 'package.json'))) {
  console.error('✘ resources/video-runtime has no node_modules: run npm run video:setup first.')
  process.exit(1)
}
for (const { nombre, version } of nativosDelRuntime(origen, plataforma, arch)) {
  const destino = join(origen, 'node_modules', ...nombre.split('/'))
  if (existsSync(join(destino, 'package.json'))) continue
  const tmp = mkdtempSync(join(tmpdir(), 'trama-nativo-'))
  try {
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
    const archivo = execFileSync(npm, ['pack', `${nombre}@${version}`, '--silent', '--pack-destination', tmp], { encoding: 'utf8', shell: process.platform === 'win32' }).trim().split('\n').pop()
    mkdirSync(destino, { recursive: true })
    execFileSync('tar', ['-xzf', join(tmp, archivo), '-C', destino, '--strip-components=1'])
    console.log(`✔ ${nombre}@${version} downloaded for ${plataforma}-${arch}`)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}
rmSync(build, { recursive: true, force: true })
mkdirSync(build, { recursive: true })
mkdirSync('release', { recursive: true })
for (const f of readdirSync('release')) if (/^video-runtime-.*\.trpk\.gz$/.test(f) && f.includes(`-${plataforma}-${arch}-`)) rmSync(join('release', f))

const t0 = Date.now()
const m = await empaquetarRuntime({ origen, destinoDir: 'release', plataforma, arch })
copyFileSync(join('release', 'video-runtime.json'), join(build, 'video-runtime.json'))
rmSync(join('release', 'video-runtime.json'))
if (embebido) copyFileSync(join('release', m.archivo), join(build, m.archivo))
console.log(`✔ ${m.archivo}: ${m.archivos} files, ${(m.bytes / 1048576).toFixed(1)} MB in ${((Date.now() - t0) / 1000).toFixed(1)} s${embebido ? ' (bundled in the installer)' : ''}`)
