import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ARCHIVOS_PARAKEET, findModelsDir } from '../resources/motor/medicion.mjs';

test('una descarga del modelo de voz a medias no cuenta como descargada', () => {
  const base = mkdtempSync(join(tmpdir(), 'trama-modelos-'));
  try {
    const modelos = join(base, 'TRAMA Studio', 'modelos'), modelo = join(modelos, 'parakeet-x');
    mkdirSync(join(modelo, '.cache'), { recursive: true });
    assert.equal(findModelsDir(base), null);
    for (const f of ARCHIVOS_PARAKEET.slice(1)) writeFileSync(join(modelo, f), 'x');
    assert.equal(findModelsDir(base), null, 'falta un archivo');
    writeFileSync(join(modelo, ARCHIVOS_PARAKEET[0]), 'x');
    assert.equal(findModelsDir(base), modelos);
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test('la lista de archivos es la que descarga Python', () => {
  const py = readFileSync(new URL('../resources/python/procesos/modelos_voz.py', import.meta.url), 'utf8');
  const parakeet = /"parakeet": Modelo\([\s\S]*?archivos=\{([^}]*)\}/.exec(py)[1];
  assert.deepEqual([...parakeet.matchAll(/"([^"]+)":/g)].map((m) => m[1]).sort(), [...ARCHIVOS_PARAKEET].sort());
});
