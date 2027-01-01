import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { correrTranscripcion } from '../resources/motor/medicion.mjs';

const PROCESOS = fileURLToPath(new URL('../resources/python/procesos', import.meta.url));

/** What transcribir.py chooses with these packages and models, without installing any of them. */
function elegir({ paquetes = [], modelos = [], nvidia = false, pedido = '' }) {
  const codigo = `
import sys, types
sys.modules.setdefault("numpy", types.ModuleType("numpy"))
sys.modules["palabras"] = types.ModuleType("palabras")
import transcribir as t
t.util = types.SimpleNamespace(find_spec=lambda n: n in ${JSON.stringify(paquetes)})
t.MODELOS = {n: types.SimpleNamespace(listo=lambda _, n=n: n in ${JSON.stringify(modelos)}) for n in ("parakeet", "whisper")}
t.tiene_nvidia = lambda: ${nvidia ? 'True' : 'False'}
try:
    print(t.elegir_motor("/m"))
except Exception as e:
    print(type(e).__name__, e)
`;
  const env = { ...process.env };
  delete env.TRAMA_MOTOR;
  if (pedido) env.TRAMA_MOTOR = pedido;
  return execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-B', '-X', 'utf8', '-c', codigo], { cwd: PROCESOS, env, encoding: 'utf8' }).trim();
}

test('Whisper is never chosen when its package or its model is missing (issues 41 and 42)', () => {
  assert.match(elegir({}), /^FaltaTranscripcionError /);
  assert.match(elegir({ paquetes: ['onnx_asr'] }), /^FaltaTranscripcionError /, 'half downloaded Parakeet');
  assert.match(elegir({ paquetes: ['whisperx'] }), /^FaltaTranscripcionError /, 'whisperx without its model');
  assert.match(elegir({ paquetes: ['onnx_asr'], modelos: ['parakeet'], pedido: 'whisper' }), /^FaltaTranscripcionError /);
});

test('the transcriber that is complete is the one used', () => {
  assert.equal(elegir({ paquetes: ['onnx_asr'], modelos: ['parakeet'] }), 'parakeet');
  assert.equal(elegir({ paquetes: ['onnx_asr'], modelos: ['parakeet'], nvidia: true }), 'parakeet', 'an NVIDIA card without Whisper');
  assert.equal(elegir({ paquetes: ['onnx_asr', 'whisperx'], modelos: ['parakeet', 'whisper'], nvidia: true }), 'whisper');
  assert.equal(elegir({ paquetes: ['whisperx'], modelos: ['whisper'] }), 'whisper');
  assert.equal(elegir({ paquetes: ['onnx_asr', 'whisperx'], modelos: ['parakeet', 'whisper'], pedido: 'whisper' }), 'whisper');
});

const FALTA = 'FaltaTranscripcionError: Falta Parakeet.';
const base = (dir) => ({ procesosDir: dir, buscarPythons: () => ['/viejo'], buscarModelos: () => '/modelos' });

test('an incomplete installation is repaired once and the transcription continues', async () => {
  const usados = [];
  let reparaciones = 0;
  const r = await correrTranscripcion((modelos) => ({ modelos }), {
    ...base('/p'),
    asegurar: async () => { reparaciones += 1; return { python: '/nuevo', modelos: '/completos' }; },
    correr: async (bin, args, entrada) => {
      usados.push([bin, JSON.parse(entrada).modelos]);
      if (bin === '/viejo') throw new Error(FALTA);
      return '{"words":[1]}';
    }
  });
  assert.deepEqual(r, { words: [1] });
  assert.equal(reparaciones, 1);
  assert.deepEqual(usados, [['/viejo', '/modelos'], ['/nuevo', '/completos']]);
});

test('a real failure of the voice does not reinstall anything, and a failed repair says what to do', async () => {
  let reparaciones = 0;
  await assert.rejects(correrTranscripcion(() => ({}), {
    ...base('/p'), asegurar: async () => { reparaciones += 1; }, correr: async () => { throw new Error('ValueError: voz dañada'); }
  }), /voz dañada/);
  assert.equal(reparaciones, 0);
  await assert.rejects(correrTranscripcion(() => ({}), {
    ...base('/p'), asegurar: async () => { throw new Error('sin internet'); }, correr: async () => { throw new Error(FALTA); }
  }), /Opciones → Almacenamiento.*sin internet/s);
});

test('a missing piece in one Python does not hide that another one works', async () => {
  const r = await correrTranscripcion(() => ({}), {
    ...base('/p'), buscarPythons: () => ['/a', '/b'],
    asegurar: async () => assert.fail('nothing to repair'),
    correr: async (bin) => { if (bin === '/a') throw new Error(FALTA); return '{"ok":true}'; }
  });
  assert.deepEqual(r, { ok: true });
});

test('a model whose version was removed by its author is downloaded from the next one', () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-modelo-'));
  try {
    const codigo = `
import sys, types, pathlib
hub, err = types.ModuleType("huggingface_hub"), types.ModuleType("huggingface_hub.errors")
class RevisionNotFoundError(Exception): pass
err.RevisionNotFoundError = RevisionNotFoundError
pedidas = []
def snapshot_download(repo, revision, allow_patterns, local_dir):
    pedidas.append(revision)
    if revision == "borrada": raise RevisionNotFoundError(revision)
    for f in allow_patterns: (pathlib.Path(local_dir) / f).write_text("ok" if revision == "buena" else "corto y mal")
hub.snapshot_download = snapshot_download
sys.modules.update({"huggingface_hub": hub, "huggingface_hub.errors": err})
from modelos_voz import Modelo, MODELOS
def probar(*revisiones):
    try:
        Modelo("m-" + revisiones[-1], {"a": 2}, repositorio="x/y", revisiones=revisiones).bajar(sys.argv[1]); return "ok"
    except Exception as e: return type(e).__name__
print(probar("borrada", "buena"), pedidas, probar("borrada"), probar("mala"), len(MODELOS["parakeet"].revisiones) > 1)
`;
    const salida = execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-B', '-X', 'utf8', '-c', codigo, dir], { cwd: PROCESOS, encoding: 'utf8' }).trim();
    assert.equal(salida, "ok ['borrada', 'buena', 'borrada', 'mala'] RevisionNotFoundError ValueError True");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
