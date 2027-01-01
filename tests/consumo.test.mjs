import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearConsumo, proyectoDe } from '../resources/motor/consumo.mjs';

test('suma por video, junta sus trabajos internos y no inventa lo que falta', () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-consumo-'));
  try {
    const c = crearConsumo({ dir });
    assert.equal(c.resumen('proj_1').turnos, 0);
    assert.equal(c.resumen('proj_1').costoUsd, null);
    c.anotar({ proyecto: 'proj_1', modelo: 'claude-code:opus', tokens: { in: 100, out: 10 }, costoUsd: 0.5, ms: 1000 });
    c.anotar({ proyecto: 'plan-proj_1-escenas-1798739930533-2', modelo: 'claude-code:opus', tokens: { in: 50, out: 5 }, costoUsd: 0.25, ms: 500 });
    assert.deepEqual(c.resumen('proj_1').parcial, { tokens: false, costo: false });
    c.anotar({ proyecto: 'proj_1', modelo: 'codex:gpt', tokens: { in: 1, out: 1 }, ms: 10 });
    const r = c.resumen('proj_1');
    assert.deepEqual([r.turnos, r.entrada, r.salida, r.costoUsd, r.ms], [3, 151, 16, 0.75, 1510]);
    assert.deepEqual(r.parcial, { tokens: false, costo: true });
    c.anotar({ proyecto: 'proj_2', modelo: 'x', ms: 10 });
    assert.equal(c.resumen('proj_2').entrada, null);
    c.anotar({ proyecto: 'lab-chat-1798739930533-ab', modelo: 'x', ms: 10 });
    assert.equal(proyectoDe('lab-chat-1798739930533-ab'), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
