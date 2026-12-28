import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { aplicarVozEstudio, esVozEstudio, esVozPropia, resumenVoz, rutaEstudio, rutaOriginal, vozDeEstudio } from '../resources/motor/voz-estudio.mjs';
import { modoMejoraVoz, pideMejorarVoz, pideOtroCambioVideo } from '../resources/motor/director-voz.mjs';
import { buildEdicionFlujoPrompt } from '../resources/motor/flujo/prompt.mjs';
import { buildEdicionCartoonPrompt } from '../resources/motor/cartoon/prompt.mjs';
import { registrarProduccion } from '../resources/motor/produccion.mjs';
import { mejorarVozEstudio } from '../resources/motor/video-propio/limpiar-voz.mjs';
import { ffmpegBin, ffprobeBin } from '../resources/motor/medicion.mjs';

process.env.TRAMA_NO_LISTEN = '1';
// The real message that got an «upload this file yourself» answer.
const PEDIDO = '  ok, pero puedes quitar el principio la musica que dice hamilton wrote the other fifty one y ajustar los auditoria de movimiento y ajustar tambien la voz para que suene nose como mejor un mejor volumen y no se como mejorar el audio de mi voz';
const entregado = {
  hasIdea: true, hasGuion: true, hasVoz: true, hasVideo: true, videoPreparado: true, vozPropia: true,
  etapaActual: 'entrega', style: 'motion-flujo', checkpointFlow: true, selectedVoice: 'Achird'
};
const carpeta = () => mkdtempSync(join(tmpdir(), 'trama-voz-estudio-'));
const falsa = (llamadas) => async (entrada, salida, { modo }) => {
  llamadas.push(modo);
  writeFileSync(salida, `mejor:${readFileSync(entrada)}`);
  return { motor: 'x', antes: { lufs: -19.1 }, despues: { lufs: -16 }, mejoraSnrDb: 20, tono: { graves: 2, caja: -1.8, claridad: 1.3, aire: 4.8 } };
};

test('the whole request (music, movement and voice) is applied and rebuilt, never just explained or synthesized', async () => {
  const { clasificarIntencionDirector: c } = await import('../server.mjs');
  const r = c(PEDIDO, entregado);
  assert.equal(r.intent, 'editar_video');
  assert.deepEqual(r.directorAction, { type: 'prepare_video', regenerate: true, mejorarVoz: 'estudio', soloVoz: false, visualNote: PEDIDO.trim() });
});

test('improving only the voice rebuilds without touching the scenes, in every style', async () => {
  const { clasificarIntencionDirector: c } = await import('../server.mjs');
  for (const style of ['motion-flujo', 'cartoon-3d', 'explicativo-3d', 'tutorial-web', 'el-diff']) {
    for (const t of ['mejora mi voz', 'quita el ruido de fondo y sube el volumen de mi voz', '¿puedes hacer que mi voz suene de estudio?', 'ajusta la voz', 'mejora el audio']) {
      const r = c(t, { ...entregado, style });
      assert.equal(r.directorAction?.mejorarVoz, 'estudio', `${style}: ${t}`);
      assert.equal(r.directorAction?.soloVoz, true, `${style}: ${t}`);
      assert.equal(r.directorAction?.visualNote, undefined, `${style}: ${t}`);
    }
  }
  const sinVideo = c('mejora mi voz', { ...entregado, hasVideo: false, videoPreparado: false, etapaActual: 'voz' });
  assert.deepEqual(sinVideo.directorAction, { type: 'enhance_voice', mejorarVoz: 'estudio' });
  const tutorial = c('mejora mi voz y quita la última escena', { ...entregado, style: 'tutorial-web' });
  assert.equal(tutorial.intent, 'chat');
  assert.equal(tutorial.mejorarVoz, 'estudio');
});

test('other voice requests and real doubts keep their route', async () => {
  const { clasificarIntencionDirector: c } = await import('../server.mjs');
  assert.equal(c('cambia la voz a Puck', entregado).intent, 'generar_voz');
  assert.equal(c('usa otra voz', entregado).intent, 'generar_voz');
  assert.equal(c('ajusta la voz', { ...entregado, vozPropia: false }).intent, 'generar_voz');
  for (const t of ['no sé cómo se hace la escena 2', '¿por qué la escena 4 es digital?', 'no entiendo el guion', '¿cómo mejoro mi voz al grabar?']) {
    const r = c(t, entregado);
    assert.equal(r.intent, 'chat', t);
    assert.equal(r.strictReadOnly, true, t);
  }
  assert.equal(pideMejorarVoz('baja la música para que se oiga mejor'), false);
  assert.equal(pideMejorarVoz('sube el volumen de la música bajo la voz'), false);
  assert.equal(pideOtroCambioVideo('mejora mi voz'), false);
  assert.equal(modoMejoraVoz('sigue el ruido en mi voz'), 'agresivo');
  assert.equal(modoMejoraVoz('mi voz suena robótica, hazla más natural'), 'suave');
});

test('requests about something else, another voice or an untouched voice never become a voice clean-up', async () => {
  const { clasificarIntencionDirector: c } = await import('../server.mjs');
  for (const t of [
    'cambia la voz por una más profesional', 'usa la voz de Kore que suena mejor', 'quiero que la voz suene mejor, usa ElevenLabs',
    'mejora el guion para que la voz suene más profesional', 'cambia la frase de la locución por "el mejor café"',
    'añade a la narración que hay un estudio de Harvard', 'quita el ruido visual del fondo', 'no mejores mi voz, déjala como está',
    'limpia el eco de las letras', 'sincroniza mejor los textos con mi voz', 'en la voz en off di que somos los mejores'
  ]) assert.equal(c(t, entregado).mejorarVoz, undefined, t);
  for (const t of ['mejora la voz', 'quita el ruido de fondo de la voz']) assert.equal(c(t, { ...entregado, vozPropia: false }).mejorarVoz, undefined, `synthetic: ${t}`);
});

test('a second request travelling with the voice is never dropped', async () => {
  const { clasificarIntencionDirector: c } = await import('../server.mjs');
  for (const t of ['mejora mi voz y que los textos sean más grandes', 'mejora mi voz y quiero las letras amarillas', 'quita el ruido de fondo y el texto del final', 'mejora mi voz y baja la música', 'mejora mi voz, la escena 3 va muy lenta']) {
    const r = c(t, entregado);
    assert.equal(r.directorAction?.mejorarVoz, 'estudio', t);
    assert.equal(r.directorAction?.soloVoz, false, t);
    assert.equal(r.directorAction?.visualNote, t);
  }
  for (const t of ['por favor mejora mi voz, gracias', 'mejora mi voz, se oye mal', 'sube el volumen de mi voz y los graves', 'quiero que mi voz suene como de estudio']) assert.equal(c(t, entregado).directorAction?.soloVoz, true, t);
});

test('an original with another extension is found, and a lone take is never overwritten', async () => {
  const dir = carpeta();
  try {
    writeFileSync(join(dir, 'upload_raw_1.m4a'), 'a');
    const a = await vozDeEstudio(join(dir, 'upload_raw_1.m4a'), { mejorar: falsa([]) });
    assert.equal(rutaOriginal(a.ruta), join(dir, 'upload_raw_1.m4a'));
    const sola = join(dir, 'voz_propia_z.estudio.wav');
    writeFileSync(sola, 'toma');
    const llamadas = [];
    assert.equal((await vozDeEstudio(sola, { mejorar: falsa(llamadas) })).ruta, sola);
    assert.equal(readFileSync(sola, 'utf8'), 'toma');
    assert.deepEqual(llamadas, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the studio take is written beside the recording, once, and the recording is never touched', async () => {
  const dir = carpeta();
  try {
    const original = join(dir, 'voz_propia_x_1.wav');
    writeFileSync(original, 'crudo');
    const llamadas = [];
    const a = await vozDeEstudio(original, { mejorar: falsa(llamadas) });
    assert.equal(a.ruta, join(dir, 'voz_propia_x_1.estudio.wav'));
    assert.equal(readFileSync(original, 'utf8'), 'crudo');
    const b = await vozDeEstudio(a.ruta, { mejorar: falsa(llamadas) });
    assert.equal(b.reutilizada, true);
    const c = await vozDeEstudio(a.ruta, { modo: 'agresivo', mejorar: falsa(llamadas) });
    assert.equal(readFileSync(c.ruta, 'utf8'), 'mejor:crudo', 'another strength starts from the recording, not from the improved take');
    writeFileSync(original, 'otra toma');
    assert.equal((await vozDeEstudio(original, { mejorar: falsa(llamadas) })).reutilizada, false);
    assert.deepEqual(llamadas, ['estudio', 'agresivo', 'estudio']);
    assert.equal(rutaOriginal(c.ruta), original);
    assert.equal(rutaEstudio(c.ruta), a.ruta);
    assert.ok(esVozEstudio(c.ruta) && !esVozEstudio(original) && esVozPropia(a.ruta));
    assert.match(resumenVoz(a.reporte), /-19\.1 → -16\.0 LUFS.*ruido de fondo fuera.*graves \+2,0 dB/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a montage improves the recorded voice by itself; synthetic, declined or approved voices stay', async () => {
  const dir = carpeta();
  try {
    const propia = join(dir, 'voz_propia_x_1.wav');
    const sintetica = join(dir, 'locucion_x_achird.wav');
    writeFileSync(propia, 'a'); writeFileSync(sintetica, 'b');
    const mejorar = falsa([]);
    const usa = async (body, extra = {}) => (await aplicarVozEstudio(body, { mejorar, ...extra })).body.audioPath;
    assert.equal(await usa({ audioPath: propia }), rutaEstudio(propia));
    assert.equal(await usa({ audioPath: propia, vozEstudio: false }), propia);
    assert.equal(await usa({ audioPath: propia }, { hayPrevio: true }), propia);
    assert.equal(await usa({ audioPath: propia, regenerate: true }, { hayPrevio: true }), rutaEstudio(propia));
    assert.equal(await usa({ audioPath: sintetica }), sintetica);
    assert.equal(await usa({ audioPath: sintetica, mejorarVoz: true }), rutaEstudio(sintetica));
    const roto = async () => { throw new Error('sin motor'); };
    const otra = join(dir, 'voz_propia_x_2.wav'); writeFileSync(otra, 'c');
    assert.equal(await usa({ audioPath: otra }, { mejorar: roto }), otra, 'on its own it never blocks the video');
    assert.equal(await usa({ audioPath: otra, mejorarVoz: true }, { mejorar: roto }), otra, 'the other requested changes are still built');
    await assert.rejects(usa({ audioPath: otra, mejorarVoz: true, soloVoz: true }, { mejorar: roto }), /No pude mejorar tu voz/);
    const hecha = rutaEstudio(propia);
    assert.equal(await usa({ audioPath: propia }, { hayPrevio: true, vozPrevia: hecha }), hecha, 'the approved take is kept when the client still names the recording');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('every style prepares with the studio voice and hands its path back to the project', async () => {
  const dir = carpeta();
  try {
    const propia = join(dir, 'voz_propia_x_1.wav');
    writeFileSync(propia, 'a');
    const editados = [];
    const api = registrarProduccion({ get() {}, post() {}, put() {} }, {
      workspaceRoot: () => dir, runtimeRoot: () => dir, mejorarVoz: falsa([]),
      editarPartitura: async ({ body }) => { editados.push(body); throw new Error('hasta aquí'); }
    });
    // The previous render's warnings reach the editor.
    const proyecto = join(dir, 'video-projects', createHash('sha256').update('p1').digest('hex').slice(0, 20));
    mkdirSync(proyecto, { recursive: true });
    writeFileSync(join(proyecto, 'manifest.json'), JSON.stringify({ revision: 1, production: { status: 'ready' }, render: { avisos: ['Escena 2: se sale'] } }));
    await assert.rejects(api.prepare({ projectId: 'p1', style: 'motion-flujo', audioPath: propia, regenerate: true, mejorarVoz: true, steeredNotes: [PEDIDO] }), /hasta aquí/);
    assert.equal(editados[0].audioPath, rutaEstudio(propia));
    assert.deepEqual(editados[0].avisosPrevios, ['Escena 2: se sale']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the edit prompts can change the music, fix the audit warnings and leave the voice to the engine', () => {
  const base = { instrucciones: '', skillPath: '/s/SKILL.md', format: 'vertical', notas: [PEDIDO], avisos: ['Escena 2: se sale'] };
  const flujo = buildEdicionFlujoPrompt(base);
  assert.match(flujo, /sonido\/plan\.json/);
  assert.match(flujo, /oido\.mjs/);
  for (const p of [flujo, buildEdicionCartoonPrompt(base)]) {
    assert.match(p, /Escena 2: se sale/);
    assert.match(p, /no proceses audio de voz/);
  }
  assert.doesNotMatch(buildEdicionFlujoPrompt({ ...base, avisos: [] }), /AVISOS DE LA AUDITORÍA/);
});

test('the real chain keeps the length and the level, and deep-filter does not crash', { timeout: 120000 }, async () => {
  const dir = carpeta();
  try {
    const cruda = join(dir, 'cruda.wav');
    execFileSync(ffmpegBin(), ['-v', 'error', '-y', '-f', 'lavfi', '-i', "sine=f=180:d=5:sample_rate=48000,volume='if(between(t,1,2)+between(t,3,4),0.3,0)':eval=frame",
      '-f', 'lavfi', '-i', 'anoisesrc=d=5:c=pink:a=0.02:r=48000', '-filter_complex', 'amix=inputs=2:duration=shortest:normalize=0', '-c:a', 'pcm_s16le', cruda]);
    const salida = join(dir, 'salida.wav');
    const r = await mejorarVozEstudio(cruda, salida);
    const dur = (f) => Number(execFileSync(ffprobeBin(), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]));
    assert.ok(Math.abs(dur(cruda) - dur(salida)) < 0.002, `${dur(cruda)} → ${dur(salida)}`);
    assert.ok(Math.abs(r.despues.lufs + 16) < 1.5);
    assert.notEqual(r.deepFilter, 'fallo', 'a 24-bit WAV makes deep-filter panic');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
