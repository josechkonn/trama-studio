import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  MANIFIESTO_PYTHON,
  GRUPOS_PYTHON,
  grupoDisponible,
  argsPip,
  tieneModulos,
  pythonStandalone,
  instalarPython,
  instalarGrupoPython,
  asegurarPython,
  gruposParaModulos,
  estadoPython,
  asegurarTranscripcion,
  bajarModelos,
  asegurarWhisper,
  estadoTranscripcion
} from '../resources/motor/python-piezas.mjs'

const CLAVES = ['darwin-arm64', 'darwin-x64', 'win32-x64', 'win32-arm64', 'linux-x64', 'linux-arm64']

test('the Python manifest pins a build with sha256 for every supported OS/arch', () => {
  for (const clave of CLAVES) {
    const p = MANIFIESTO_PYTHON[clave]
    assert.ok(p, clave)
    assert.match(p.url, /^https:\/\/github\.com\/astral-sh\/python-build-standalone\/releases\/download\/20261124\/cpython-3\.12\.16\+20261124-.*-install_only_stripped\.tar\.gz$/)
    assert.match(p.sha256, /^[0-9a-f]{64}$/)
  }
})

test('groups pin exact versions and the core is only numpy, scipy and Pillow', () => {
  assert.deepEqual(GRUPOS_PYTHON.nucleo.modulos, ['numpy', 'scipy', 'PIL'])
  for (const [nombre, g] of Object.entries(GRUPOS_PYTHON)) {
    assert.ok(g.modulos.length, nombre)
    for (const p of argsPip(nombre, 'darwin-arm64').filter(a => !a.startsWith('-'))) assert.match(p, /==/, `${nombre}: ${p} must be pinned`)
  }
})

test('grupoDisponible reflects which wheels exist per platform', () => {
  assert.equal(grupoDisponible('nucleo', 'win32-arm64'), true)
  assert.equal(grupoDisponible('voz', 'win32-arm64'), false)
  assert.equal(grupoDisponible('estilo', 'darwin-x64'), false)
  assert.equal(grupoDisponible('alineador', 'linux-arm64'), false)
  assert.equal(grupoDisponible('alineador', 'linux-x64'), true)
  assert.equal(grupoDisponible('no-existe', 'linux-x64'), false)
  // onnx-asr does not depend on onnxruntime (it is an extra): the group pins it, and it has no macOS Intel wheel.
  assert.ok(GRUPOS_PYTHON.transcripcion.modulos.includes('onnxruntime'))
  assert.ok(argsPip('transcripcion', 'linux-x64').includes('onnxruntime==1.31.1'))
  assert.equal(grupoDisponible('transcripcion', 'darwin-x64'), false)
})

test('argsPip installs binary wheels only, and CPU-only torch on Linux', () => {
  const mac = argsPip('alineador', 'darwin-arm64')
  assert.ok(mac.includes('torch==2.8.0'))
  assert.ok(!mac.some(a => a.includes('download.pytorch.org')))
  const linux = argsPip('alineador', 'linux-x64')
  assert.ok(linux.includes('torch==2.8.0+cpu') && linux.includes('torchaudio==2.8.0+cpu'))
  assert.deepEqual(linux.slice(linux.indexOf('--extra-index-url'), linux.indexOf('--extra-index-url') + 2), ['--extra-index-url', 'https://download.pytorch.org/whl/cpu'])
  assert.ok(argsPip('nucleo', 'win32-x64').includes('--only-binary=:all:'))
})

test('gruposParaModulos maps Python import names to the group that installs them', () => {
  assert.deepEqual(gruposParaModulos(['cv2']), ['estilo'])
  assert.deepEqual(gruposParaModulos(['numpy', 'PIL', 'pedalboard']), ['nucleo', 'voz'])
  assert.throws(() => gruposParaModulos(['tensorflow']), /tensorflow/)
})

test('estadoPython reports each group as available/installed for the Python in use', async () => {
  const e = await estadoPython({ python: '/py', clave: 'darwin-x64', tiene: async (py, modulos) => modulos.includes('numpy') })
  assert.equal(e.python, '/py')
  assert.deepEqual(e.grupos.nucleo, { disponible: true, instalado: true })
  assert.deepEqual(e.grupos.voz, { disponible: true, instalado: false })
  assert.deepEqual(e.grupos.alineador, { disponible: false, instalado: false }, 'unavailable groups are never probed as installed')
})

test('asegurarTranscripcion reuses a Python with onnx_asr and only checks the Parakeet model', async () => {
  const llamadas = []
  let pythonInstalado = false
  const r = await asegurarTranscripcion({
    procesosDir: '/app/procesos', modelos: '/data/modelos',
    buscarPythons: () => ['/viejo/python3', '/trama/python3'],
    tiene: async (py) => py === '/trama/python3',
    asegurarPy: async () => { pythonInstalado = true; return { python: '/nuevo' } },
    ejecutar: async (bin, args, opciones) => { llamadas.push({ bin, args, opciones }); return { stdout: 'listo\n' } }
  })
  assert.equal(pythonInstalado, false)
  assert.deepEqual(r, { python: '/trama/python3', modelos: '/data/modelos' })
  assert.equal(llamadas.length, 1)
  assert.equal(llamadas[0].bin, '/trama/python3')
  assert.equal(llamadas[0].opciones.env.TRAMA_MODELOS_BAJAR, 'parakeet', 'only the Parakeet model is checked')
  assert.match(llamadas[0].args.at(-1), /modelo\.listo\(carpeta\)/)
  assert.match(llamadas[0].args.at(-1), /modelo\.bajar\(carpeta\)/)
  assert.equal(llamadas[0].opciones.cwd, '/app/procesos', 'imports modelos_voz from the processes folder')
  assert.equal(llamadas[0].opciones.env.TRAMA_MODELOS, '/data/modelos')
})

test('asegurarTranscripcion reports the Parakeet download in bytes from the script progress lines', async () => {
  const progreso = []
  await asegurarTranscripcion({
    procesosDir: '/p', modelos: '/m',
    buscarPythons: () => ['/py'], tiene: async () => true,
    onProgreso: (p) => progreso.push(p),
    ejecutar: async (bin, args, opciones) => {
      opciones.onLinea('PROGRESO 0 671088640')
      opciones.onLinea('basura que no es progreso')
      opciones.onLinea('PROGRESO 335544320 671088640')
      opciones.onLinea('listo')
      return { stdout: 'listo' }
    }
  })
  assert.deepEqual(progreso.filter(p => p.bajados !== undefined), [
    { fase: 'modelos', bajados: 0, total: 671088640 },
    { fase: 'modelos', bajados: 335544320, total: 671088640 }
  ])
})

test('estadoTranscripcion is ready with a Python that has onnx_asr and the Parakeet folder, and says when the PC cannot run it', async () => {
  const listo = await estadoTranscripcion({ clave: 'darwin-arm64', buscarPythons: () => ['/py'], tiene: async () => true, carpetaModelos: () => '/m' })
  assert.deepEqual(listo, { disponible: true, python: '/py', modelos: '/m', listo: true })
  const sinModelo = await estadoTranscripcion({ clave: 'linux-x64', buscarPythons: () => ['/py'], tiene: async () => true, carpetaModelos: () => null })
  assert.equal(sinModelo.listo, false)
  const intel = await estadoTranscripcion({ clave: 'darwin-x64', buscarPythons: () => [], tiene: async () => false, carpetaModelos: () => null })
  assert.deepEqual(intel, { disponible: false, python: null, modelos: null, listo: false })
})

test('asegurarTranscripcion installs the transcripcion group when no Python has onnx_asr', async () => {
  const grupos = []
  const r = await asegurarTranscripcion({
    procesosDir: '/p', modelos: '/m',
    buscarPythons: () => [],
    tiene: async () => false,
    asegurarPy: async ({ grupos: g }) => { grupos.push(...g); return { python: '/propio/python3' } },
    ejecutar: async () => ({ stdout: 'listo' })
  })
  assert.deepEqual(grupos, ['transcripcion'])
  assert.equal(r.python, '/propio/python3')
})

test('estadoPython also checks the Pythons a group really runs with (transcription uses its own)', async () => {
  const e = await estadoPython({
    python: '/venv/python3', clave: 'darwin-arm64',
    pythonsDeGrupo: { transcripcion: () => ['/piezas/3.12.15/python3'] },
    tiene: async (py, modulos) => py === '/piezas/3.12.15/python3' ? modulos.includes('onnx_asr') : modulos.includes('numpy')
  })
  assert.deepEqual(e.grupos.transcripcion, { disponible: true, instalado: true })
  assert.deepEqual(e.grupos.nucleo, { disponible: true, instalado: true })
  assert.deepEqual(e.grupos.recorte, { disponible: true, instalado: false })
})

test('tieneModulos imports the modules with that Python and reports failure as false', async () => {
  const llamadas = []
  assert.equal(await tieneModulos('/py', ['numpy', 'PIL'], { ejecutar: async (b, a) => { llamadas.push([b, a]); return { stdout: '' } } }), true)
  assert.deepEqual(llamadas[0], ['/py', ['-c', 'import numpy, PIL']])
  assert.equal(await tieneModulos('/py', ['numpy'], { ejecutar: async () => { throw new Error('ModuleNotFoundError') } }), false)
})

test('pythonStandalone points at the interpreter inside the extracted build', () => {
  assert.equal(pythonStandalone('/d', 'darwin'), '/d/python/bin/python3')
  assert.equal(pythonStandalone('C:\\d', 'win32'), 'C:\\d\\python\\python.exe')
})

test('asegurarPython keeps a Python that already has the requested groups and downloads nothing', async () => {
  let instalaciones = 0
  const r = await asegurarPython({
    grupos: ['nucleo'], actual: '/venv/bin/python3', clave: 'darwin-arm64',
    tiene: async () => true,
    instalarPy: async () => { instalaciones++ }, instalarGrupo: async () => { instalaciones++ }
  })
  assert.equal(instalaciones, 0)
  assert.deepEqual(r, { origen: 'sistema', python: '/venv/bin/python3', instalados: [] })
})

test('asegurarPython installs its own Python and the missing groups there, never into the user Python', async () => {
  const pip = []
  const env = {}
  let instalado = false
  const r = await asegurarPython({
    grupos: ['nucleo', 'voz'], actual: '/usr/bin/python3', clave: 'linux-x64', dir: '/app/py', plataforma: 'linux', env,
    tiene: async (py, modulos) => py !== '/usr/bin/python3' && instalado && modulos.includes('numpy'),
    existe: () => instalado,
    instalarPy: async () => { instalado = true; return '/app/py/python/bin/python3' },
    instalarGrupo: async (grupo, { python }) => { pip.push([grupo, python]) }
  })
  assert.deepEqual(pip, [['voz', '/app/py/python/bin/python3']], 'nucleo already importable after install check; voz installed into our Python')
  assert.equal(env.TRAMA_PYTHON_BIN, '/app/py/python/bin/python3')
  assert.deepEqual(r, { origen: 'descarga', python: '/app/py/python/bin/python3', instalados: ['voz'] })
})

test('asegurarPython explains clearly when a group cannot run on this PC', async () => {
  await assert.rejects(asegurarPython({ grupos: ['alineador'], actual: '/x', clave: 'darwin-x64', tiene: async () => false }), /no está disponible.*darwin-x64/)
})

test('instalarGrupoPython runs pinned pip in our Python and verifies the imports', async () => {
  const llamadas = []
  const ejecutar = async (b, a) => { llamadas.push([b, a]); return { stdout: '' } }
  await instalarGrupoPython('estilo', { python: '/app/py', clave: 'linux-x64', ejecutar })
  assert.equal(llamadas[0][0], '/app/py')
  assert.deepEqual(llamadas[0][1].slice(0, 3), ['-m', 'pip', 'install'])
  assert.ok(llamadas[0][1].includes('opencv-python-headless==5.0.0.93'))
  assert.deepEqual(llamadas.at(-1), ['/app/py', ['-c', 'import cv2']])
})

test('instalarPython downloads, verifies and extracts the build into dir/python', { skip: process.platform === 'win32' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-py-'))
  const src = join(dir, 'src', 'python', 'bin')
  mkdirSync(src, { recursive: true })
  writeFileSync(join(src, 'python3'), '#!/bin/sh\necho "Python 3.12.16"\n'); chmodSync(join(src, 'python3'), 0o755)
  const tgz = join(dir, 'py.tar.gz')
  execFileSync('tar', ['-czf', tgz, '-C', join(dir, 'src'), 'python'])
  const cuerpo = readFileSync(tgz)
  const srv = await new Promise(ok => { const s = createServer((q, r) => { r.writeHead(200, { 'content-length': cuerpo.length }); r.end(cuerpo) }).listen(0, '127.0.0.1', () => ok(s)) })
  try {
    const manifiesto = { 'test-x': { url: `http://127.0.0.1:${srv.address().port}/py.tar.gz`, sha256: createHash('sha256').update(cuerpo).digest('hex') } }
    const destino = join(dir, 'instalado')
    const py = await instalarPython({ dir: destino, clave: 'test-x', manifiesto, plataforma: 'linux' })
    assert.equal(py, join(destino, 'python', 'bin', 'python3'))
    assert.ok(existsSync(py))
    assert.ok(!existsSync(join(destino, '.descarga')), 'temporary files removed')
  } finally {
    srv.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('asegurarWhisper installs torch + whisperx in TRAMA Python and fetches Whisper and the Spanish aligner', async () => {
  const pedidos = []
  const llamadas = []
  const r = await asegurarWhisper({
    procesosDir: '/app/procesos', modelos: '/data/modelos',
    asegurarPy: async (o) => { pedidos.push(o.grupos); return { python: '/trama/python3' } },
    ejecutar: async (bin, args, opciones) => { llamadas.push({ bin, args, opciones }); return { stdout: 'listo\n' } }
  })
  assert.deepEqual(pedidos, [['transcripcion', 'alineador']])
  assert.deepEqual(r, { python: '/trama/python3', modelos: '/data/modelos' })
  assert.equal(llamadas[0].bin, '/trama/python3')
  assert.equal(llamadas[0].opciones.env.TRAMA_MODELOS_BAJAR, 'whisper,voxpopuli-es')
  assert.match(llamadas[0].args.at(-1), /modelo\.bajar\(carpeta\)/)
})

test('bajarModelos stops a download with no new bytes and goes on over plain HTTP, which may be slow', async () => {
  const vistos = [];
  const colgado = (bin, args, { env, signal, onLinea }) => new Promise((ok, mal) => {
    vistos.push([env.HF_HUB_DISABLE_XET, env.TRAMA_BORRAR_PARCIALES]);
    onLinea('PROGRESO 5 10 5');
    if (vistos.length === 2) return setTimeout(() => ok({ stdout: 'http' }), 120);
    const repite = setInterval(() => onLinea('PROGRESO 5 10 5'), 5);
    signal.addEventListener('abort', () => { clearInterval(repite); mal(new Error('aborted')); });
  });
  const o = { python: 'py', procesosDir: '.', carpeta: 'm', nombres: ['parakeet'], sinAvance: 40 };
  assert.equal((await bajarModelos({ ...o, ejecutar: colgado })).stdout, 'http');
  assert.deepEqual(vistos, [[undefined, undefined], ['1', '1']]);

  let veces = 0;
  await assert.rejects(bajarModelos({ ...o, ejecutar: async () => { veces++; throw new Error('sin espacio'); } }), /sin espacio/);
  assert.equal(veces, 1, 'any other failure is reported, not retried');
});

test('bajarModelos keeps waiting while bytes arrive, even with a damaged file already counted', async () => {
  let n = 10;
  const lento = (bin, args, { signal, onLinea }) => new Promise((ok, mal) => {
    signal.addEventListener('abort', () => mal(new Error('aborted')));
    const r = setInterval(() => { onLinea(`PROGRESO 10 10 ${++n}`); if (n === 20) { clearInterval(r); ok({ stdout: 'ok' }); } }, 20);
  });
  assert.equal((await bajarModelos({ python: 'py', procesosDir: '.', carpeta: 'm', nombres: ['parakeet'], sinAvance: 100, ejecutar: lento })).stdout, 'ok');
});
