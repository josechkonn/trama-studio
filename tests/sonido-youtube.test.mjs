import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  esUrlYoutube,
  normalizarConsultaYoutube,
  parsearResultadosYoutube,
  buscarMusicaYoutube,
  descargarAudioYoutube,
  encontrarMejorTramoMusica
} from '../resources/motor/sonido/youtube-musica.mjs';

test('esUrlYoutube reconoce URLs válidas de YouTube y rechaza otras', () => {
  assert.equal(esUrlYoutube('https://www.youtube.com/watch?v=CFpOuWy-qtQ'), true);
  assert.equal(esUrlYoutube('https://youtu.be/CFpOuWy-qtQ'), true);
  assert.equal(esUrlYoutube('https://youtube.com/shorts/abc12345678'), true);
  assert.equal(esUrlYoutube('https://api.openverse.org/v1/audio/123'), false);
  assert.equal(esUrlYoutube('http://youtube.com/watch?v=CFpOuWy-qtQ'), false);
});

test('normalizarConsultaYoutube añade "no copyright music" solo cuando falta', () => {
  assert.equal(normalizarConsultaYoutube('modern tech beat'), 'modern tech beat no copyright music');
  assert.equal(normalizarConsultaYoutube('lofi chill no copyright'), 'lofi chill no copyright');
  assert.equal(normalizarConsultaYoutube('cinematic royalty free'), 'cinematic royalty free');
  assert.equal(normalizarConsultaYoutube('ncs electronic'), 'ncs electronic');
});

test('parsearResultadosYoutube filtra mezclas largas (>15 min) y normaliza pistas válidas', () => {
  const ndjson = [
    JSON.stringify({ id: 'mix1', title: '1 Hour Tech Mix', channel: 'Mixes', duration: 3600 }),
    JSON.stringify({ id: 'short1', title: 'Bumper', channel: 'FX', duration: 4 }),
    JSON.stringify({ id: 'ok1', title: 'Lapse by jiglr', channel: 'Audio Library', duration: 211 }),
    JSON.stringify({ id: 'ok2', title: 'New Start', uploader: 'Sakura Girl', duration: 199 })
  ].join('\n');

  const res = parsearResultadosYoutube(ndjson);
  assert.equal(res.length, 2);
  assert.deepEqual(res[0], {
    id: 'ok1',
    titulo: 'Lapse by jiglr',
    autor: 'Audio Library',
    fuente: 'youtube',
    licencia: 'NO-COPYRIGHT (YouTube)',
    url: 'https://www.youtube.com/watch?v=ok1',
    formato: 'mp3',
    duracionSeg: 211,
    etiquetas: ['youtube', 'no-copyright']
  });
  assert.equal(res[1].autor, 'Sakura Girl');
});

test('buscarMusicaYoutube consulta ytsearchN con yt-dlp y devuelve resultados normalizados', async () => {
  let calledArgs = null;
  const fakeExec = async (_bin, args) => {
    calledArgs = args;
    return {
      stdout: JSON.stringify({ id: 'vid123', title: 'Tech Story', channel: 'Audio Library', duration: 150 }) + '\n',
      stderr: ''
    };
  };

  const out = await buscarMusicaYoutube('tech storytelling', { limite: 5, ytDlpBin: '/opt/homebrew/bin/yt-dlp', execFileImpl: fakeExec });
  assert.ok(calledArgs.includes('ytsearch5:tech storytelling no copyright music'));
  assert.equal(out.total, 1);
  assert.equal(out.resultados[0].url, 'https://www.youtube.com/watch?v=vid123');
});

test('descargarAudioYoutube valida URL y ejecuta yt-dlp con extracción mp3', async () => {
  await assert.rejects(
    () => descargarAudioYoutube('https://example.com/track.mp3', '/tmp/test.mp3'),
    /YouTube/i
  );

  let calledBin = null;
  let calledArgs = null;
  const fakeExec = async (bin, args) => {
    calledBin = bin;
    calledArgs = args;
    return { stdout: '', stderr: '' };
  };

  const dest = await descargarAudioYoutube('https://www.youtube.com/watch?v=vid12345678', '/tmp/sonido/musica/tech.mp3', {
    ytDlpBin: '/opt/homebrew/bin/yt-dlp',
    ffmpegBin: '/usr/local/bin/ffmpeg',
    execFileImpl: fakeExec
  });
  assert.equal(dest, '/tmp/sonido/musica/tech.mp3');
  assert.equal(calledBin, '/opt/homebrew/bin/yt-dlp');
  assert.ok(calledArgs.includes('--no-playlist'));
  assert.ok(calledArgs.includes('--audio-format'));
  assert.ok(calledArgs.includes('mp3'));
  assert.ok(calledArgs.includes('--ffmpeg-location'));
  assert.ok(calledArgs.includes('/usr/local/bin'));
});

test('encontrarMejorTramoMusica elige el tramo más energético y evita intros lentas', () => {
  const sr = 8000;
  const totalSeg = 60;
  const pcm = new Float32Array(totalSeg * sr);
  for (let s = 0; s < totalSeg; s++) {
    const amp = s < 20 ? 0.02 : s < 50 ? 0.45 : 0.08;
    for (let i = 0; i < sr; i++) {
      pcm[s * sr + i] = amp * Math.sin((2 * Math.PI * 440 * i) / sr);
    }
  }

  const res = encontrarMejorTramoMusica(pcm, { sr, duracionVideo: 25 });
  assert.ok(res.inicioSugerido >= 19 && res.inicioSugerido <= 25, `esperaba inicio ~20s, llegó ${res.inicioSugerido}`);
  assert.ok(res.energiaPicoTramoDb > -20);

  const corta = encontrarMejorTramoMusica(new Float32Array(10 * sr), { sr, duracionVideo: 30 });
  assert.equal(corta.inicioSugerido, 0);
});
