import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { leerAvanceEnDisco } from '../resources/motor/avance-en-disco.mjs';

const grande = Buffer.alloc(4096, 1);
const sondear = async (p) => (p.endsWith('.mp4')
  ? { duration: 30, data: { streams: [{ codec_type: 'video', width: 1080, height: 1920, avg_frame_rate: '30/1' }] } }
  : { duration: 41.26, data: { streams: [{ codec_type: 'audio' }] } });

test('voice and video left by the director are found with their measures', async () => {
  const d = mkdtempSync(join(tmpdir(), 'avance-'));
  try {
    mkdirSync(join(d, 'audio')); mkdirSync(join(d, 'out'));
    writeFileSync(join(d, 'audio/voz.wav'), grande); writeFileSync(join(d, 'out/video.mp4'), grande);
    const r = await leerAvanceEnDisco(d, { sondear });
    assert.equal(r.voz.duracion, 41.3);
    assert.deepEqual([r.video.width, r.video.height, r.video.fps, r.video.duration], [1080, 1920, 30, 30]);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('an empty folder, a tiny file or an unreadable one count as not done', async () => {
  const d = mkdtempSync(join(tmpdir(), 'avance-'));
  try {
    assert.deepEqual(await leerAvanceEnDisco(d, { sondear }), { voz: null, video: null });
    mkdirSync(join(d, 'audio')); writeFileSync(join(d, 'audio/voz.wav'), 'x');
    assert.equal((await leerAvanceEnDisco(d, { sondear })).voz, null);
    writeFileSync(join(d, 'audio/voz.wav'), grande);
    assert.equal((await leerAvanceEnDisco(d, { sondear: async () => { throw new Error('bad'); } })).voz, null);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

import { leerGuionDeDisco } from '../resources/motor/guion-en-disco.mjs';

test('the technical script of a style (guion.md table with «narration») becomes the project script', () => {
  const d = mkdtempSync(join(tmpdir(), 'guion-'));
  try {
    writeFileSync(join(d, 'guion.md'), '# Guion técnico — Mi video\n\n| # | escena | t (s) | dur | narración |\n|---|---|---|---|---|\n| 1 | E1 | 0 | 6,0 | «No tenía tiempo.» |\n| 2 | E2 | 6,0 | 8,0 | — |\n| 3 | E3 | 14,0 | 8,0 | «Así nació TRAMA.» |\n');
    const r = leerGuionDeDisco(d);
    assert.equal(r.guion.escenas.length, 2);
    assert.equal(r.guion.escenas[0].locucion, 'No tenía tiempo.');
    assert.equal(r.guion.escenas[0].duracionSegundos, 6);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('a placeholder guion.md without a table is not a script', () => {
  const d = mkdtempSync(join(tmpdir(), 'guion-'));
  try {
    writeFileSync(join(d, 'guion.md'), '# Mi video\n\nEstado: pendiente de redacción.\n');
    assert.equal(leerGuionDeDisco(d), null);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
