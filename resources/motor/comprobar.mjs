// Technical check of a finished video before it is delivered. Ends with code 1 if something is wrong.
import { closeSync, openSync, readSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { cadencia, ffmpeg, herramienta, pista, probar, sonoridad } from './ffmpeg.mjs';

const AYUDA = `
Comprueba un video terminado.

  node comprobar.mjs <video> [--duracion s] [--fps 30] [--tamano 1080x1920] [--lufs -14] [--pico -1] [--negro-ok]

Lo que no se pide solo se informa. --negro-ok acepta tramos en negro hechos a propósito.
`;

/** Top level boxes of an MP4, in order. With "moov" before "mdat" it starts playing before it is fully downloaded. */
function cajas(archivo) {
  const total = statSync(archivo).size, f = openSync(archivo, 'r'), cabecera = Buffer.alloc(16), nombres = [];
  try {
    for (let pos = 0; pos + 8 <= total;) {
      readSync(f, cabecera, 0, 16, pos);
      const corto = cabecera.readUInt32BE(0);
      nombres.push(cabecera.toString('latin1', 4, 8));
      const largo = corto === 1 ? Number(cabecera.readBigUInt64BE(8)) : corto;
      if (largo < 8) break;
      pos += largo;
    }
  } finally { closeSync(f); }
  return nombres;
}

const tramosNegros = (video) => [...ffmpeg(['-i', video, '-an', '-vf', 'blackdetect=d=0.05:pix_th=0.08:pic_th=0.99', '-f', 'null', '-'])
  .matchAll(/black_start:\s*(\S+)\s+black_end:\s*(\S+)/g)].map(([, a, b]) => `${Number(a).toFixed(2)}–${Number(b).toFixed(2)} s`);

/** Difference between the lightest and the darkest point of some frames: close to zero in a flat colour. */
function contrastes(video, cuadros) {
  const cuales = cuadros.map((n) => `eq(n\\,${n})`).join('+');
  const registro = ffmpeg(['-i', video, '-an', '-vf', `select='${cuales}',signalstats,metadata=mode=print`, '-frames:v', String(cuadros.length), '-f', 'null', '-']);
  const valores = (clave) => [...registro.matchAll(new RegExp(`signalstats\\.${clave}=(\\d+)`, 'g'))].map((m) => Number(m[1]));
  const claros = valores('YMAX');
  return valores('YMIN').map((oscuro, i) => claros[i] - oscuro);
}

await herramienta({ ayuda: AYUDA, minimo: 1, valores: ['duracion', 'fps', 'tamano', 'lufs', 'pico'], marcas: ['negro-ok'] }, async ([ruta], o) => {
  const archivo = resolve(ruta), info = probar(archivo, ['-count_packets']);
  const video = pista(info, 'video'), audio = pista(info, 'audio');
  if (!video) throw new Error('El archivo no tiene video.');
  const { fps } = cadencia(video), cuadros = Number(video.nb_read_packets);
  const informe = [];
  // `bien` is left out when there is nothing to compare with.
  const anotar = (que, valor, { bien, nota } = {}) => informe.push({ que, valor, bien, nota });
  const pedido = (valor, prueba) => (valor === undefined ? undefined : prueba());

  anotar('códec', `${video.codec_name} ${video.profile ?? ''} ${video.pix_fmt}`, { bien: video.codec_name === 'h264' && video.pix_fmt === 'yuv420p' });
  anotar('tamaño', `${video.width}×${video.height}`, { bien: pedido(o.tamano, () => o.tamano === `${video.width}x${video.height}`) });
  anotar('fps', String(Number(fps.toFixed(3))), { bien: pedido(o.fps, () => Math.abs(fps - o.fps) < 0.001) });
  const esperados = Math.round(Number(o.duracion ?? 0) * Number(o.fps ?? fps));
  anotar('fotogramas', String(cuadros), { bien: pedido(o.duracion, () => cuadros === esperados), nota: o.duracion === undefined ? `${(cuadros / fps).toFixed(3)} s` : `esperados ${esperados}` });
  anotar('duración', `${Number(info.format.duration).toFixed(3)} s`);

  if (audio) {
    const meta = Number(o.lufs ?? -14), techo = Number(o.pico ?? -1), { lufs, pico } = sonoridad(archivo);
    anotar('audio', `${audio.codec_name} ${audio.sample_rate} Hz ${audio.channels} canales`, { bien: audio.codec_name === 'aac' && Number(audio.sample_rate) === 48000 && audio.channels === 2 });
    anotar('sonoridad', `${lufs.toFixed(1)} LUFS`, { bien: Math.abs(lufs - meta) <= 1, nota: `objetivo ${meta}` });
    anotar('true peak', `${pico.toFixed(1)} dBTP`, { bien: pico <= techo + 0.1, nota: `≤ ${techo}` });
  } else anotar('audio', 'no tiene', { bien: false });

  const orden = cajas(archivo), indice = orden.indexOf('moov'), datos = orden.indexOf('mdat');
  const alFrente = indice >= 0 && (datos < 0 || indice < datos);
  anotar('faststart', alFrente ? 'sí' : 'no', { bien: alFrente });

  const negros = tramosNegros(archivo);
  anotar('cuadros negros', negros.join(', ') || 'ninguno', { bien: !negros.length || !!o['negro-ok'] });
  const plano = contrastes(archivo, [0, Math.round(0.3 * fps)].filter((n) => n < cuadros)).every((c) => c < 12);
  anotar('arranque', plano ? 'un color liso' : 'con imagen', { bien: !plano, nota: 'primer cuadro y 0,3 s' });

  const columna = Math.max(...informe.map((f) => f.que.length)), fallos = informe.filter((f) => f.bien === false).length;
  for (const f of informe) console.log(`${f.bien === undefined ? '·' : f.bien ? '✔' : '✘'} ${f.que.padEnd(columna)}  ${f.valor}${f.nota ? `  (${f.nota})` : ''}`);
  console.log(fallos ? `\nHay ${fallos} ${fallos === 1 ? 'problema' : 'problemas'} en ${archivo}` : `\nTodo bien: ${archivo}`);
  if (fallos) process.exitCode = 1;
});
