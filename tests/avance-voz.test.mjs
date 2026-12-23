import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { crearAvanceVoz } from '../resources/motor/avance-voz.mjs';
import { crearMotorVoiceStudio } from '../resources/motor/voz-voicestudio.mjs';

test('voice progress reports part, percentage and remaining time from real fragments', () => {
  let t = 0;
  const avance = crearAvanceVoz({ ahora: () => t });
  assert.equal(avance.actual(), null);
  avance.registrar({ tipo: 'inicio', lote: 1, totalLotes: 4, avance: 0 });
  assert.deepEqual(avance.actual(), { porcentaje: 0, parte: 1, partes: 4, restanteSegundos: null, texto: 'Parte 1 de 4 · 0 % · calculando tiempo restante…' });
  t = 600_000;
  avance.registrar({ tipo: 'fragmento', lote: 2, totalLotes: 4, avance: 0.25 });
  assert.equal(avance.actual().texto, 'Parte 2 de 4 · 25 % · faltan unos 30 min');
  t = 900_000; // no new fragment: the countdown keeps moving, the percentage does not invent progress
  assert.equal(avance.actual().texto, 'Parte 2 de 4 · 25 % · faltan unos 25 min');
});

test('voice progress never goes backwards, never shows 100 % before mastering ends, and handles long or short waits', () => {
  let t = 0;
  const avance = crearAvanceVoz({ ahora: () => t });
  t = 100_000;
  avance.registrar({ tipo: 'fragmento', lote: 1, totalLotes: 1, avance: 0.5 });
  avance.registrar({ tipo: 'fragmento', lote: 1, totalLotes: 1, avance: 0.2 });
  assert.equal(avance.actual().porcentaje, 50);
  assert.equal(avance.actual().texto, '50 % · faltan unos 2 min');
  t = 170_000;
  assert.equal(avance.actual().texto, '50 % · falta menos de un minuto');
  avance.registrar({ tipo: 'listo', lote: 1, totalLotes: 1, avance: 1 });
  assert.equal(avance.actual().texto, '99 % · uniendo y ajustando el audio');
  const largo = crearAvanceVoz({ ahora: () => t });
  t += 3_600_000;
  largo.registrar({ tipo: 'fragmento', lote: 3, totalLotes: 11, avance: 0.25 });
  assert.equal(largo.actual().texto, 'Parte 3 de 11 · 25 % · faltan unos 3 h 0 min');
});

test('recovered parts count as done but do not distort the remaining time', () => {
  let t = 0;
  const avance = crearAvanceVoz({ ahora: () => t });
  avance.registrar({ tipo: 'recuperado', lote: 5, totalLotes: 10, avance: 0.5 });
  assert.equal(avance.actual().texto, 'Parte 6 de 10 · 50 % · calculando tiempo restante…');
  t = 600_000;
  avance.registrar({ tipo: 'fragmento', lote: 6, totalLotes: 10, avance: 0.6 });
  assert.equal(avance.actual().texto, 'Parte 6 de 10 · 60 % · faltan unos 40 min');
});

test('VoiceStudio emits the overall fraction across the batches of a long script', async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-avance-'));
  try {
    const wav = join(tmp, 's.wav');
    await promisify(execFile)('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=500:duration=1', '-ar', '24000', '-ac', '1', wav]);
    const bytes = await fs.readFile(wav);
    const json = (o) => new Response(JSON.stringify(o), { status: 200 });
    const fetchImpl = async (url, opts = {}) => {
      const u = String(url);
      if (u.endsWith('/health')) return json({ status: 'ok', engine: 'omnivoice' });
      if (u.endsWith('/profiles')) return json([{ id: 'q1', name: 'Quinsa', language: 'Spanish', kind: 'clone' }]);
      if (u.endsWith('/engines')) return json({ tts: { active: 'omnivoice', backends: [{ id: 'omnivoice', available: true, supports_cloning: true }] } });
      if (u.endsWith('/setup/status')) return json({ models_ready: true, missing: [] });
      if (u.endsWith('/generate') && opts.method === 'POST') {
        const lineas = [{ type: 'start', total_chunks: 2 }, { type: 'chunk', seq: 0 }, { type: 'chunk', seq: 1 }, { type: 'done', audio_path: 'a.wav', duration: 1 }];
        return new Response(lineas.map((l) => JSON.stringify(l)).join('\n') + '\n', { status: 200, headers: { 'content-type': 'application/x-ndjson' } });
      }
      return new Response(bytes, { status: 200, headers: { 'content-type': 'audio/wav' } });
    };
    const eventos = [];
    const texto = Array.from({ length: 90 }, (_, i) => `Frase número ${i} para medir el avance.`).join(' ');
    const pedido = { texto, voiceName: 'Quinsa', salida: join(tmp, 'o.wav') };
    // First run is cut off at the third batch; the second run only voices what is missing.
    let generadas = 0;
    const cortado = crearMotorVoiceStudio(tmp, {
      userDataDir: tmp,
      fetchImpl: (u, o) => (String(u).endsWith('/generate') && ++generadas === 3 ? Promise.reject(new Error('cut off')) : fetchImpl(u, o))
    });
    await assert.rejects(cortado.sintetizar(pedido));
    const partes = join(tmp, 'data', 'voz', 'partes-voicestudio');
    assert.equal((await fs.readdir(partes)).length, 2);
    generadas = 0;
    const motor = crearMotorVoiceStudio(tmp, { userDataDir: tmp, fetchImpl: (u, o) => { if (String(u).endsWith('/generate')) generadas++; return fetchImpl(u, o); } });
    await motor.sintetizar({ ...pedido, forzar: true, onProgress: (e) => eventos.push(e) });
    assert.equal(eventos.filter((e) => e.tipo === 'recuperado').length, 2);
    assert.equal(generadas, eventos.at(-1).totalLotes - 2);
    assert.equal((await fs.readdir(partes)).length, 0);
    const conAvance = eventos.filter((e) => typeof e.avance === 'number');
    const total = conAvance[0].totalLotes;
    assert.ok(total >= 3);
    assert.deepEqual([...new Set(conAvance.map((e) => e.lote))], Array.from({ length: total }, (_, i) => i + 1));
    assert.equal(conAvance.at(-1).avance, 1);
    conAvance.reduce((previo, e) => { assert.ok(e.avance >= previo); return e.avance; }, 0);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});
