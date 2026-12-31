import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const HERRAMIENTA = resolve('resources/skills/modelos-3d/scripts/modelos.mjs');

test('biblioteca 3D: encuentra los modelos del usuario y los trae con lo que necesitan', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'trama-modelos-'));
  try {
    const biblioteca = join(raiz, 'modelos-3d'), proyecto = join(raiz, 'video-projects', 'p1');
    mkdirSync(biblioteca); mkdirSync(proyecto, { recursive: true });
    writeFileSync(join(biblioteca, 'pieza.tsx'), 'export const Pieza = () => null;\n');
    writeFileSync(join(biblioteca, 'faro.tsx'), '// Faro de costa con luz que gira.\nimport { azar } from "./comun";\nimport { Pieza } from "./pieza";\nexport const Faro = () => null;\nexport const Muestra = () => null;\n');
    writeFileSync(join(biblioteca, 'faro.json'), JSON.stringify({ nombre: 'Faro', categoria: 'Lugares' }));
    writeFileSync(join(proyecto, 'package.json'), '{}');
    const correr = (...args) => spawnSync(process.execPath, [HERRAMIENTA, ...args], { cwd: proyecto, encoding: 'utf8' });

    // Without --biblioteca it is found going up from the project.
    const hallado = correr('buscar', 'fáros');
    assert.match(hallado.stdout, /faro \(Lugares\): Faro de costa/);
    assert.match(correr('buscar', 'dragón').stdout, /créalo/);

    const usado = correr('usar', 'faro', '--biblioteca', biblioteca);
    assert.equal(usado.status, 0, usado.stderr);
    assert.match(usado.stdout, /import \{ Faro \} from '\.\/modelos\/faro'/);
    for (const n of ['faro', 'pieza', 'comun']) assert.ok(existsSync(join(proyecto, 'src/modelos', `${n}.tsx`)), n);

    writeFileSync(join(proyecto, 'src/modelos/faro.tsx'), 'export const Faro = 1;');
    correr('usar', 'faro');
    assert.equal(readFileSync(join(proyecto, 'src/modelos/faro.tsx'), 'utf8'), 'export const Faro = 1;', 'no pisa lo que ya se adaptó');
    assert.equal(correr('usar', 'nada').status, 1);
  } finally { rmSync(raiz, { recursive: true, force: true }); }
});
