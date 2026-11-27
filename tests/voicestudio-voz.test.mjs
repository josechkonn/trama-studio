import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import os from 'node:os';

import {
  adaptarTextoParaVoiceStudio,
  crearMotorVoiceStudio,
  debeUsarRespaldoVoiceStudio,
  extraerDireccionEmocionalVoiceStudio,
  formatearErrorRedVoiceStudio,
  normalizarPerfilesVoiceStudio,
  resolverVozEquivalenteVoiceStudio
} from '../resources/motor/voz-voicestudio.mjs';

const execFileAsync = promisify(execFile);

test('adaptarTextoParaVoiceStudio conserva risas/suspiros OmniVoice y limpia tags incompatibles', () => {
  const res = adaptarTextoParaVoiceStudio('[urgent] ¡Atención! [laughs warmly] Esto es brutal. [curious] ¿Lo sabías? [sighs] [softly] Pruébalo hoy.');
  assert.ok(res.includes('[laughter]'));
  assert.ok(res.includes('[sigh]'));
  assert.ok(!res.includes('[urgent]'));
  assert.ok(!res.includes('[curious]'));
  assert.ok(!res.includes('[softly]'));
  assert.ok(res.includes('¡Atención!'));
});

test('normalizarPerfilesVoiceStudio y resolverVozEquivalenteVoiceStudio priorizan voces clonadas y emparejan Bity', () => {
  const voces = normalizarPerfilesVoiceStudio([
    { id: 'demo0001', name: 'Demo Voice', language: 'English', kind: 'clone', is_demo: 1 },
    { id: 'b0dcf34f', name: 'Bity', language: 'Spanish', kind: 'clone', is_demo: 0 }
  ], 'http://127.0.0.1:3900');

  assert.equal(voces[0].nombre, 'Bity');
  assert.equal(voces[0].esClonada, true);
  assert.equal(voces[1].esDemo, true);

  assert.equal(resolverVozEquivalenteVoiceStudio('Bity', voces)?.id, 'b0dcf34f');
  assert.equal(resolverVozEquivalenteVoiceStudio('bity', voces)?.id, 'b0dcf34f');
  assert.equal(resolverVozEquivalenteVoiceStudio('OtraVozInexistente', voces)?.id, 'b0dcf34f');
});

test('debeUsarRespaldoVoiceStudio detecta cuota agotada, 401/402/429 y errores de red', () => {
  assert.equal(debeUsarRespaldoVoiceStudio({ code: 'QUOTA_INSUFFICIENT', message: 'Sin tokens' }), true);
  assert.equal(debeUsarRespaldoVoiceStudio({ status: 402, message: 'Payment required' }), true);
  assert.equal(debeUsarRespaldoVoiceStudio({ status: 429, message: 'Rate limit' }), true);
  assert.equal(debeUsarRespaldoVoiceStudio(new Error('fetch failed ECONNREFUSED')), true);
  assert.equal(debeUsarRespaldoVoiceStudio(new Error('Texto demasiado corto de prueba interna')), false);
});

test('crearMotorVoiceStudio consulta estado, sintetiza WAV masterizado con caché .huella y clona voz', async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-vs-test-'));
  const sampleWav = join(tmp, 'sample.wav');
  const outWav = join(tmp, 'out-bity.wav');

  try {
    await execFileAsync('ffmpeg', [
      '-nostdin', '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1.2',
      '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le',
      sampleWav
    ]);
    const wavBytes = await fs.readFile(sampleWav);

    let genCalls = 0;
    let cloneCalls = 0;
    const mockFetch = async (url, opts = {}) => {
      const u = String(url);
      if (u.endsWith('/health')) {
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }
      if (u.endsWith('/profiles') && (!opts.method || opts.method === 'GET')) {
        return new Response(JSON.stringify([
          { id: 'b0dcf34f', name: 'Bity', language: 'Spanish', kind: 'clone', is_demo: 0, audio_url: '/profiles/b0dcf34f/audio' }
        ]), { status: 200 });
      }
      if (u.endsWith('/profiles') && opts.method === 'POST') {
        cloneCalls++;
        return new Response(JSON.stringify({
          id: 'newclone1',
          name: 'Bity Pro',
          language: 'Spanish',
          kind: 'clone',
          is_demo: 0,
          audio_url: '/profiles/newclone1/audio'
        }), { status: 200 });
      }
      if (u.endsWith('/engines')) {
        return new Response(JSON.stringify({
          tts: {
            active: 'omnivoice',
            active_model: 'k2-fsa/OmniVoice',
            backends: [{ id: 'omnivoice', display_name: 'OmniVoice', available: true, supports_cloning: true, supports_emotion: false, max_ref_seconds: 20 }]
          }
        }), { status: 200 });
      }
      if (u.endsWith('/setup/status')) {
        return new Response(JSON.stringify({ models_ready: true, missing: [] }), { status: 200 });
      }
      if (u.endsWith('/generate') && opts.method === 'POST') {
        genCalls++;
        return new Response(wavBytes, {
          status: 200,
          headers: { 'content-type': 'audio/wav', 'x-audio-duration': '1.2' }
        });
      }
      return new Response('not found', { status: 404 });
    };

    const motor = crearMotorVoiceStudio(tmp, { fetchImpl: mockFetch, userDataDir: tmp });
    const est = await motor.estadoPublico({ refrescar: true });
    assert.equal(est.ejecutando, true);
    assert.equal(est.modeloListo, true);
    assert.equal(est.voces.length, 1);
    assert.equal(est.voces[0].nombre, 'Bity');

    const r1 = await motor.sintetizar({
      texto: '[urgent] Hola desde Bity en VoiceStudio local.',
      voiceName: 'Bity',
      salida: outWav
    });
    assert.equal(r1.cacheado, false);
    assert.equal(r1.vozNombre, 'Bity');
    assert.ok(existsSync(outWav));
    assert.equal(genCalls, 1);

    // Segunda llamada idéntica reutiliza caché .huella sin volver a sintetizar
    const r2 = await motor.sintetizar({
      texto: '[urgent] Hola desde Bity en VoiceStudio local.',
      voiceName: 'Bity',
      salida: outWav
    });
    assert.equal(r2.cacheado, true);
    assert.equal(genCalls, 1);

    // Clonar nueva voz
    const clon = await motor.clonarVoz({
      nombre: 'Bity Pro',
      audioPath: sampleWav,
      refText: 'Prueba de clonación'
    });
    assert.equal(cloneCalls, 1);
    assert.equal(clon.id, 'newclone1');
    assert.equal(clon.nombre, 'Bity Pro');
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});

test('extraerDireccionEmocionalVoiceStudio y seleccionarMotor voxcpm2 envían instruct emocional y limpian tags', async () => {
  const dir = extraerDireccionEmocionalVoiceStudio('[urgent] ¡Cuidado! [excited] Esto acaba de salir.');
  assert.ok(dir.includes('urgente'));
  assert.ok(dir.includes('entusiasmado'));

  const limpioVox = adaptarTextoParaVoiceStudio('[urgent] [laughs warmly] Hola mundo.', 'voxcpm2');
  assert.equal(limpioVox, 'Hola mundo.');

  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-vs-voxcpm2-'));
  try {
    let selectedPayload = null;
    const mockFetch = async (url, opts = {}) => {
      const u = String(url);
      if (u.endsWith('/health')) return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      if (u.endsWith('/engines/select') && opts.method === 'POST') {
        selectedPayload = JSON.parse(opts.body);
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (u.endsWith('/engines')) {
        return new Response(JSON.stringify({
          tts: {
            active: selectedPayload?.backend_id || 'omnivoice',
            active_model: 'VoxCPM2',
            backends: [
              { id: 'omnivoice', display_name: 'OmniVoice', available: true, supports_cloning: true, expression_caps: { emotion: 'none' }, routing_status: 'accelerated' },
              { id: 'voxcpm2', display_name: 'VoxCPM2', available: true, supports_cloning: true, expression_caps: { emotion: 'direction' }, routing_status: 'accelerated' }
            ]
          }
        }), { status: 200 });
      }
      if (u.endsWith('/profiles')) return new Response(JSON.stringify([]), { status: 200 });
      if (u.endsWith('/setup/status')) return new Response(JSON.stringify({ models_ready: true, missing: [] }), { status: 200 });
      return new Response('not found', { status: 404 });
    };
    const motor = crearMotorVoiceStudio(tmp, { fetchImpl: mockFetch, userDataDir: tmp });
    const est = await motor.seleccionarMotor('voxcpm2');
    assert.deepEqual(selectedPayload, { family: 'tts', backend_id: 'voxcpm2' });
    assert.equal(est.motorActivo, 'voxcpm2');
    const voxMeta = est.motores.find((m) => m.id === 'voxcpm2');
    assert.equal(voxMeta?.emociones, true);
    assert.equal(voxMeta?.acelerado, true);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});

test('sintetizar soporta stream application/x-ndjson con keepalives, progreso por fragmentos y errores legibles', async () => {
  const errTimeout = Object.assign(new TypeError('fetch failed'), {
    cause: Object.assign(new Error('Headers Timeout Error'), { code: 'UND_ERR_HEADERS_TIMEOUT' })
  });
  const msgClaro = formatearErrorRedVoiceStudio(errTimeout, 'http://127.0.0.1:3900');
  assert.ok(msgClaro.includes('UND_ERR_HEADERS_TIMEOUT'));
  assert.ok(!/^fetch failed$/i.test(msgClaro));

  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-vs-ndjson-'));
  const sampleWav = join(tmp, 'sample.wav');
  const outWav = join(tmp, 'out-stream.wav');

  try {
    await execFileAsync('ffmpeg', [
      '-nostdin', '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'sine=frequency=520:duration=1.1',
      '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le',
      sampleWav
    ]);
    const wavBytes = await fs.readFile(sampleWav);

    let capturedForm = null;
    const progressEvents = [];
    const mockFetch = async (url, opts = {}) => {
      const u = String(url);
      if (u.endsWith('/health')) return new Response(JSON.stringify({ status: 'ok', engine: 'voxcpm2' }), { status: 200 });
      if (u.endsWith('/profiles')) {
        return new Response(JSON.stringify([
          { id: 'b0dcf34f', name: 'Bity', language: 'Spanish', kind: 'clone', is_demo: 0 }
        ]), { status: 200 });
      }
      if (u.endsWith('/engines')) {
        return new Response(JSON.stringify({
          tts: {
            active: 'voxcpm2',
            active_model: 'openbmb/VoxCPM2',
            backends: [{ id: 'voxcpm2', display_name: 'VoxCPM2', available: true, supports_cloning: true, expression_caps: { emotion: 'direction' }, routing_status: 'accelerated' }]
          }
        }), { status: 200 });
      }
      if (u.endsWith('/setup/status')) return new Response(JSON.stringify({ models_ready: true, missing: [] }), { status: 200 });
      if (u.endsWith('/generate') && opts.method === 'POST') {
        capturedForm = opts.body;
        const encoder = new TextEncoder();
        const ndjsonLines = [
          '\n',
          JSON.stringify({ type: 'start', total_chunks: 2, sample_rate: 48000 }) + '\n',
          '\n',
          JSON.stringify({ type: 'chunk', seq: 0, pcm: 'AAAA' }) + '\n',
          JSON.stringify({ type: 'chunk', seq: 1, pcm: 'BBBB' }) + '\n',
          JSON.stringify({ type: 'done', id: 'aca5fdd1', audio_path: 'aca5fdd1.wav', duration: 1.1 }) + '\n'
        ];
        const stream = new ReadableStream({
          start(controller) {
            for (const l of ndjsonLines) controller.enqueue(encoder.encode(l));
            controller.close();
          }
        });
        return new Response(stream, {
          status: 200,
          headers: { 'content-type': 'application/x-ndjson' }
        });
      }
      if (u.endsWith('/audio/aca5fdd1.wav')) {
        return new Response(wavBytes, { status: 200, headers: { 'content-type': 'audio/wav' } });
      }
      return new Response('not found', { status: 404 });
    };

    const motor = crearMotorVoiceStudio(tmp, { fetchImpl: mockFetch, userDataDir: tmp });
    const res = await motor.sintetizar({
      texto: '[excited] Hola desde VoxCPM2 en streaming real.',
      voiceName: 'Bity',
      salida: outWav,
      onProgress: (ev) => progressEvents.push(ev)
    });

    assert.equal(capturedForm.get('stream'), 'true');
    assert.equal(capturedForm.get('effect_preset'), 'raw');
    assert.equal(capturedForm.get('denoise'), 'false');
    assert.equal(capturedForm.get('max_chunk_chars'), '320');
    assert.ok(String(capturedForm.get('instruct') || '').includes('entusiasmado'));
    assert.equal(res.motor, 'voxcpm2');
    assert.equal(res.cacheado, false);
    assert.ok(existsSync(outWav));
    assert.ok(progressEvents.some((e) => e.tipo === 'inicio' && e.total === 2));
    assert.ok(progressEvents.some((e) => e.tipo === 'fragmento' && e.actual === 2));
    assert.ok(progressEvents.some((e) => e.tipo === 'listo'));
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});

test('OmniVoice envía parámetros calibrados de alta fidelidad (raw, denoise=false, num_step=40, cfg=2.2, t_shift=0.15) y filtra prompt genérico en VoxCPM2', async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-vs-hifi-'));
  const sampleWav = join(tmp, 'sample.wav');
  const outOmni = join(tmp, 'out-omni.wav');
  const outVox = join(tmp, 'out-vox.wav');

  try {
    await execFileAsync('ffmpeg', [
      '-nostdin', '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1.1',
      '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le',
      sampleWav
    ]);
    const wavBytes = await fs.readFile(sampleWav);
    const forms = [];
    const mockFetch = async (url, opts = {}) => {
      const u = String(url);
      if (u.endsWith('/health')) return new Response(JSON.stringify({ status: 'ok', engine: 'omnivoice' }), { status: 200 });
      if (u.endsWith('/profiles')) {
        return new Response(JSON.stringify([
          { id: 'b0dcf34f', name: 'Bity', language: 'Spanish', kind: 'clone', is_demo: 0, ref_text: 'Hola Bity', audio_url: '/profiles/b0dcf34f/audio?v=2' }
        ]), { status: 200 });
      }
      if (u.endsWith('/engines')) {
        return new Response(JSON.stringify({
          tts: {
            active: 'omnivoice',
            active_model: 'k2-fsa/OmniVoice',
            backends: [
              { id: 'omnivoice', display_name: 'OmniVoice', available: true, supports_cloning: true, expression_caps: { emotion: 'none' }, routing_status: 'accelerated' },
              { id: 'voxcpm2', display_name: 'VoxCPM2', available: true, supports_cloning: true, expression_caps: { emotion: 'direction' }, routing_status: 'accelerated' }
            ]
          }
        }), { status: 200 });
      }
      if (u.endsWith('/setup/status')) return new Response(JSON.stringify({ models_ready: true, missing: [] }), { status: 200 });
      if (u.endsWith('/generate') && opts.method === 'POST') {
        forms.push(opts.body);
        return new Response(wavBytes, { status: 200, headers: { 'content-type': 'audio/wav', 'x-audio-duration': '1.1' } });
      }
      return new Response('not found', { status: 404 });
    };

    const motor = crearMotorVoiceStudio(tmp, { fetchImpl: mockFetch, userDataDir: tmp });
    await motor.sintetizar({
      texto: 'Hola desde Bity calibrada.',
      voiceName: 'Bity',
      engine: 'omnivoice',
      salida: outOmni
    });
    assert.equal(forms[0].get('effect_preset'), 'raw');
    assert.equal(forms[0].get('denoise'), 'false');
    assert.equal(forms[0].get('max_chunk_chars'), '260');
    assert.equal(forms[0].get('num_step'), '40');
    assert.equal(forms[0].get('guidance_scale'), '2.2');
    assert.equal(forms[0].get('t_shift'), '0.15');
    assert.equal(forms[0].get('postprocess_output'), 'true');

    await motor.sintetizar({
      texto: 'Prueba de continuación pura sin prompt genérico.',
      voiceName: 'Bity',
      engine: 'voxcpm2',
      estiloInstruccion: 'Lee en español neutro con dicción clara y natural',
      salida: outVox
    });
    assert.equal(forms[1].get('instruct'), null);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});

test('sintetizar divide textos largos (>1500 chars) en lotes para no exceder el compute-time budget de VoiceStudio', async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-vs-lotes-'));
  const sampleWav = join(tmp, 'sample.wav');
  const outLong = join(tmp, 'out-long.wav');

  try {
    await execFileAsync('ffmpeg', [
      '-nostdin', '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1.0',
      '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le',
      sampleWav
    ]);
    const wavBytes = await fs.readFile(sampleWav);
    const generateCalls = [];
    const mockFetch = async (url, opts = {}) => {
      const u = String(url);
      if (u.endsWith('/health')) return new Response(JSON.stringify({ status: 'ok', engine: 'omnivoice' }), { status: 200 });
      if (u.endsWith('/profiles')) {
        return new Response(JSON.stringify([
          { id: 'b0dcf34f', name: 'Bity', language: 'Spanish', kind: 'clone', is_demo: 0, ref_text: 'Hola Bity', audio_url: '/profiles/b0dcf34f/audio?v=2' }
        ]), { status: 200 });
      }
      if (u.endsWith('/engines')) {
        return new Response(JSON.stringify({
          tts: {
            active: 'omnivoice',
            backends: [
              { id: 'omnivoice', display_name: 'OmniVoice', available: true, supports_cloning: true, expression_caps: { emotion: 'none' } }
            ]
          }
        }), { status: 200 });
      }
      if (u.endsWith('/setup/status')) return new Response(JSON.stringify({ models_ready: true, missing: [] }), { status: 200 });
      if (u.endsWith('/generate') && opts.method === 'POST') {
        generateCalls.push(String(opts.body.get('text') || ''));
        return new Response(wavBytes, { status: 200, headers: { 'content-type': 'audio/wav', 'x-audio-duration': '1.0' } });
      }
      return new Response('not found', { status: 404 });
    };

    const oracion = 'Esta es una oración de prueba para verificar que los guiones largos se dividen en lotes seguros. ';
    const textoLargo = oracion.repeat(24).trim();
    assert.ok(textoLargo.length > 2000);

    const motor = crearMotorVoiceStudio(tmp, { fetchImpl: mockFetch, userDataDir: tmp });
    const res = await motor.sintetizar({
      texto: textoLargo,
      voiceName: 'Bity',
      engine: 'omnivoice',
      salida: outLong
    });

    assert.ok(generateCalls.length >= 2, `Se esperaban >=2 lotes, llegaron ${generateCalls.length}`);
    for (const lote of generateCalls) {
      assert.ok(lote.length <= 1500, `Lote excedió 1500 chars: ${lote.length}`);
    }
    assert.ok(existsSync(outLong));
    assert.ok(res.segundos >= 1.8, `Duración esperada >=1.8s al concatenar lotes, fue ${res.segundos}`);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});
