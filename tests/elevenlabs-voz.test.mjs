import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  crearMotorElevenLabs,
  estimarCostoCaracteres,
  inyectarEmocionesLocal,
  limpiarEtiquetasEmocion,
  MODELO_POR_DEFECTO_ELEVENLABS,
  normalizarVozElevenLabs,
  ordenarVocesElevenLabs,
  partirTextoPorCaracteres,
  soportaEmocionesModelo
} from '../resources/motor/voz-elevenlabs.mjs';

function wavFalso(segundos = 0.6) {
  const n = Math.round(24000 * segundos);
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVE', 8);
  b.write('fmt ', 12);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(24000, 24);
  b.writeUInt32LE(48000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 10) * 6000), 44 + i * 2);
  return b;
}

const MOCK_VOICES = [
  { voice_id: 'pre1', name: 'Adam', category: 'premade', labels: { language: 'en', gender: 'male' }, preview_url: 'https://example.com/adam.mp3' },
  { voice_id: 'prof_en', name: 'Chad', category: 'professional', labels: { language: 'en', accent: 'american' }, preview_url: 'https://example.com/chad.mp3' },
  { voice_id: 'prof_es', name: 'Miguel', category: 'professional', labels: { language: 'es', accent: 'venezuelan' }, preview_url: 'https://example.com/miguel.mp3' },
  { voice_id: 'gen_bity', name: 'Bity', category: 'generated', labels: { language: 'es' }, preview_url: 'https://example.com/bity.mp3' },
  { voice_id: 'clon_jose', name: 'Voz Propia Jose', category: 'cloned', labels: { language: 'es' }, preview_url: 'https://example.com/jose.mp3' }
];

test('normalización y ordenamiento prioriza voces clonadas/creadas y español', () => {
  const ordenadas = ordenarVocesElevenLabs(MOCK_VOICES.map(normalizarVozElevenLabs));
  assert.deepEqual(
    ordenadas.map((v) => v.nombre),
    ['Voz Propia Jose', 'Bity', 'Miguel', 'Chad', 'Adam']
  );
  assert.equal(ordenadas[0].esPersonalizada, true);
  assert.equal(ordenadas[1].esPersonalizada, true);
  assert.equal(ordenadas[2].esPersonalizada, false);
  assert.equal(ordenadas[2].esGuardada, true);
  assert.equal(ordenadas[4].esGuardada, false);
});

test('estimarCostoCaracteres aplica 0.5x para Flash/Turbo v2.5 y 1x para Multilingual v2', () => {
  const texto = 'a'.repeat(1001);
  assert.equal(estimarCostoCaracteres(texto, 'eleven_multilingual_v2'), 1001);
  assert.equal(estimarCostoCaracteres(texto, 'eleven_flash_v2_5'), 501);
  assert.equal(estimarCostoCaracteres(texto, 'eleven_turbo_v2_5'), 501);
  assert.equal(estimarCostoCaracteres(texto, 'eleven_v3'), 1001);
});

test('partirTextoPorCaracteres divide guiones largos en párrafos sin cortar texto', () => {
  const texto = `${'Hola mundo. '.repeat(250)}\n\n${'Segunda parte. '.repeat(250)}`;
  const partes = partirTextoPorCaracteres(texto, 1500);
  assert.ok(partes.length >= 4);
  for (const p of partes) assert.ok(p.length <= 1500);
});

test('Eleven v4 es el modelo por defecto e inyecta/limpia Audio Tags de emociones correctamente', () => {
  assert.equal(MODELO_POR_DEFECTO_ELEVENLABS, 'eleven_v4');
  assert.equal(soportaEmocionesModelo('eleven_v4'), true);
  assert.equal(soportaEmocionesModelo('eleven_v4_turbo'), true);
  assert.equal(soportaEmocionesModelo('eleven_v3'), true);
  assert.equal(soportaEmocionesModelo('eleven_multilingual_v2'), false);
  assert.equal(soportaEmocionesModelo('eleven_flash_v2_5'), false);

  const guion = 'Deja de escribir prompts largos para programar. ¿Sabías que Google sacó una skill gratis? Es brutal y funciona en Cursor. Guarda este video para tu academia Bitalier.';
  const conEmociones = inyectarEmocionesLocal(guion);
  assert.match(conEmociones, /\[urgent\]/);
  assert.match(conEmociones, /\[curious\]/);
  assert.match(conEmociones, /\[excited\]/);
  assert.match(conEmociones, /\[warmly\]/);
  assert.equal(limpiarEtiquetasEmocion(conEmociones), guion);
});

test('auto-detecta clave desde apis-recursos, enmascara clave y controla cuota + caché WAV', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-el-'));
  let recursosMem = { elevenlabs: 'sk_test_secret_1234567890' };
  let usados = 9200;
  const limite = 10000;
  let ttsCalls = 0;

    let ultimoBodyTts = null;
    const mockFetch = async (url, opts = {}) => {
      assert.equal(opts.headers['xi-api-key'], 'sk_test_secret_1234567890');
      if (String(url).endsWith('/user/subscription')) {
        return new Response(
          JSON.stringify({
            tier: 'free',
            status: 'free',
            character_count: usados,
            character_limit: limite,
            next_character_count_reset_unix: 1800000000,
            voice_limit: 3,
            voice_slots_used: 2
          }),
          { status: 200 }
        );
      }
      if (String(url).endsWith('/voices')) {
        return new Response(JSON.stringify({ voices: MOCK_VOICES }), { status: 200 });
      }
      if (String(url).includes('/text-to-speech/')) {
        ttsCalls++;
        const body = JSON.parse(opts.body);
        ultimoBodyTts = body;
        usados += Math.ceil(body.text.length * (body.model_id === 'eleven_flash_v2_5' ? 0.5 : 1.0));
        return new Response(wavFalso(0.7), {
          status: 200,
          headers: {
            'content-type': 'audio/wav',
            'character-cost': String(Math.ceil(body.text.length * (body.model_id === 'eleven_flash_v2_5' ? 0.5 : 1.0)))
          }
        });
      }
      throw new Error(`URL inesperada: ${url}`);
    };

  try {
    const motor = crearMotorElevenLabs(dir, {
      fetchImpl: mockFetch,
      leerApisFn: () => recursosMem,
      guardarApisFn: (p) => { recursosMem = { ...recursosMem, ...p }; },
      resolverGeminiKeyFn: () => ''
    });

    assert.equal(motor.estaConectado(), true);
    const estado = await motor.obtenerEstado({ refrescar: true });
    assert.equal(estado.conectado, true);
    assert.equal(estado.modeloPorDefecto, 'eleven_v4');
    assert.equal(estado.autoEmociones, true);
    assert.equal(estado.origenClave, 'apis-recursos');
    assert.equal(estado.suscripcion.disponibles, 800);
    assert.equal(estado.vocesPersonalizadas, 2);
    assert.ok(!JSON.stringify(estado).includes('sk_test_secret_1234567890'), 'nunca expone la clave completa');

    // 1. Bloquear si el guion supera los tokens disponibles (sugiriendo Flash v2.5)
    const salida = join(dir, 'locucion_bity.wav');
    await assert.rejects(
      () => motor.sintetizar({
        texto: 'Prueba de cuota. '.repeat(60), // ~1020 chars > 800 disponibles
        voiceName: 'Bity',
        modelId: 'eleven_v4',
        salida
      }),
      (err) => {
        assert.equal(err.code, 'QUOTA_INSUFFICIENT');
        assert.match(err.message, /Flash v2\.5/);
        return true;
      }
    );
    assert.equal(ttsCalls, 0, 'no debe llamar al endpoint TTS cuando no alcanzan los tokens');

    // 2. Síntesis real con voz personalizada «Bity» en Eleven v4 + emociones automáticas
    const res1 = await motor.sintetizar({
      texto: 'Hola desde Bitalier con mi voz personalizada Bity.',
      voiceName: 'Bity',
      modelId: 'eleven_v4',
      salida
    });
    assert.equal(ttsCalls, 1);
    assert.equal(res1.voiceId, 'gen_bity');
    assert.equal(res1.vozNombre, 'Bity');
    assert.equal(res1.modelId, 'eleven_v4');
    assert.equal(res1.emocionesAplicadas, true);
    assert.equal(ultimoBodyTts.model_id, 'eleven_v4');
    assert.equal(ultimoBodyTts.voice_settings.style, undefined, 'v4 no envía style incompatible');
    assert.match(ultimoBodyTts.text, /\[[a-z]+\]/);
    assert.equal(res1.cacheado, false);
    assert.ok(existsSync(salida));
    assert.ok(statSync(salida).size > 1000);
    assert.equal(res1.cuotaRestante, 800 - ultimoBodyTts.text.length);

    // 3. Repetir con mismo texto/voz golpea caché SHA-1 sin gastar tokens
    const res2 = await motor.sintetizar({
      texto: 'Hola desde Bitalier con mi voz personalizada Bity.',
      voiceName: 'Bity',
      modelId: 'eleven_v4',
      salida
    });
    assert.equal(ttsCalls, 1);
    assert.equal(res2.cacheado, true);
    assert.equal(res2.caracteresUsados, 0);

    // 4. Desconectar respeta estado desconectado sin borrar apis-recursos.json
    const desc = motor.desconectar();
    assert.equal(desc.conectado, false);
    assert.equal(desc.hayClaveEnRecursos, true);
    assert.equal(motor.estaConectado(), false);
    assert.equal(recursosMem.elevenlabs, 'sk_test_secret_1234567890');

    // 5. Reconectar usando clave de recursos vuelve a activar
    const recon = await motor.usarClaveRecursos();
    assert.equal(recon.conectado, true);
    assert.equal(motor.estaConectado(), true);

    // Permisos 0600 en elevenlabs.json
    const mode = statSync(join(dir, 'data', 'voz', 'elevenlabs.json')).mode & 0o777;
    // Windows has no POSIX file modes (always 0o666); the app still calls chmod 600 where it exists.
    if (process.platform !== 'win32') assert.equal(mode, 0o600);
    assert.ok(readFileSync(salida).subarray(0, 4).toString('ascii') === 'RIFF');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
