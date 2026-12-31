// Puts the cover as the first frame of a video, which is the one TikTok, Reels and Shorts show in the profile.
import { closeSync, copyFileSync, mkdtempSync, openSync, readSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { cadencia, ffmpeg, herramienta, pista, probar } from './ffmpeg.mjs';

const AYUDA = `
Pone una imagen como primer cuadro de un video, en el mismo archivo.

  node portada.mjs <video.mp4> <portada.png> [--sin-recodificar]

La imagen cubre todo el cuadro. Si el video ya llevaba portada, se cambia por la nueva.
--sin-recodificar falla en vez de volver a comprimir el video entero.
`;

const FIRMA = 'trama-portada';
const conocido = (valor) => !!valor && !['unknown', 'unspecified', 'reserved'].includes(valor);
/** Name that the scale filter gives to the matrix that ffprobe reports. */
const MATRICES = { bt709: 'bt709', smpte170m: 'smpte170m', bt470bg: 'bt470', bt2020nc: 'bt2020' };

/** Settings that x264 writes inside every video it makes, or null if this one was made with something else. */
function ajustesX264(archivo) {
  const inicio = Buffer.alloc(4 << 20), f = openSync(archivo, 'r');
  let leidos;
  try { leidos = readSync(f, inicio, 0, inicio.length, 0); } finally { closeSync(f); }
  const texto = inicio.subarray(0, leidos).toString('latin1');
  const desde = texto.indexOf('options: ', texto.indexOf('x264 - core'));
  if (!texto.includes('x264 - core') || desde < 0) return null;
  const lista = texto.slice(desde + 9).match(/^[\x20-\x7e]+/)?.[0] ?? '';
  return new Map(lista.trim().split(' ').map((par) => par.split(/=(.*)/s).slice(0, 2)));
}

/** The settings that end up in the stream headers. With the same ones, both pieces share a single header. */
const EN_CABECERA = { ref: 'ref', cabac: 'cabac', '8x8dct': '8x8dct', bframes: 'bframes', b_pyramid: 'b-pyramid', weightb: 'weightb', weightp: 'weightp', chroma_qp_offset: 'chroma-qp-offset', interlaced: 'interlaced', keyint: 'keyint' };

const cabecera = (archivo) => pista(probar(archivo, ['-show_data', '-select_streams', 'v:0']), 'video').extradata;
const banderas = (archivo) => probar(archivo, ['-select_streams', 'v:0', '-show_entries', 'packet=flags', '-read_intervals', '%+#2']).packets.map((p) => p.flags);

function encajar(video) {
  const { width, height } = video;
  const color = [MATRICES[video.color_space] && `out_color_matrix=${MATRICES[video.color_space]}`, conocido(video.color_range) && `out_range=${video.color_range}`].filter(Boolean);
  return `${[`scale=${width}:${height}:force_original_aspect_ratio=increase`, ...color].join(':')},crop=${width}:${height}`;
}

/** Compresses only the cover, like the video, and joins both without touching the rest. Returns why it could not. */
function pegar({ archivo, imagen, salida, carpeta, video, audio, teniaPortada }) {
  const ajustes = video.codec_name === 'h264' ? ajustesX264(archivo) : null;
  if (ajustes?.get('rc') !== 'crf') return 'no es un H.264 de calidad constante';
  // An earlier cover can be taken off only if the video goes on with a frame that needs nothing from it.
  if (teniaPortada && !banderas(archivo)[1]?.startsWith('K')) return 'su portada anterior va comprimida junto con el video';

  const { num, den } = cadencia(video);
  const etiquetas = { color_primaries: video.color_primaries, color_trc: video.color_transfer, colorspace: video.color_space, range: video.color_range };
  const conEtiquetas = Object.entries(etiquetas).filter(([, v]) => conocido(v));
  // The offset is stored after the encoder adds its own share, which depends on psy-rd: it is asked for without it.
  const params = Object.entries(EN_CABECERA).filter(([en]) => ajustes.has(en) && en !== 'chroma_qp_offset').map(([en, opcion]) => `${opcion}=${ajustes.get(en)}`);
  const propio = Number(ajustes.get('chroma_qp_offset') ?? 0);
  const cuadro = join(carpeta, 'cuadro.mp4'), buscada = cabecera(archivo);
  const comprimir = (desfase) => {
    ffmpeg(['-v', 'error', '-framerate', `${num}/${den}`, '-i', imagen, '-frames:v', '1',
      '-vf', [encajar(video), `setsar=${(video.sample_aspect_ratio ?? '1:1').replace(':', '/')}`, `format=${video.pix_fmt}`, ...(conEtiquetas.length ? [`setparams=${conEtiquetas.map((e) => e.join('=')).join(':')}`] : [])].join(','),
      '-c:v', 'libx264', '-crf', ajustes.get('crf'), '-x264-params', [...params, `chroma-qp-offset=${desfase}`].join(':'),
      ...(conocido(video.chroma_location) ? ['-chroma_sample_location', video.chroma_location] : []),
      '-video_track_timescale', video.time_base.split('/')[1], cuadro]);
    return cabecera(cuadro) === buscada;
  };
  if (![propio + 2, propio, propio + 1, propio + 3, propio + 4].some(comprimir)) return 'su cabecera no se puede igualar';

  const resto = join(carpeta, 'resto.mp4'), lista = join(carpeta, 'lista.txt');
  ffmpeg(['-v', 'error', '-i', archivo, '-map', '0:v:0', '-c', 'copy', ...(teniaPortada ? ['-bsf:v', 'noise=drop=eq(n\\,0)'] : []), resto]);
  writeFileSync(lista, [cuadro, resto].map((p) => `file '${p.replaceAll('\\', '/').replaceAll("'", "'\\''")}'`).join('\n'));
  // The sound waits one frame; if there was already a cover, it was waiting.
  ffmpeg(['-v', 'error', '-f', 'concat', '-safe', '0', '-i', lista, ...(audio ? [...(teniaPortada ? [] : ['-itsoffset', String(den / num)]), '-i', archivo, '-map', '1:a:0'] : []),
    '-map', '0:v:0', '-c', 'copy', '-metadata', `comment=${FIRMA}`, '-movflags', '+faststart', salida]);
  const faltan = Number(video.nb_frames) + (teniaPortada ? 0 : 1) - Number(pista(probar(salida), 'video').nb_frames);
  return faltan ? `al unirlos cambió el número de cuadros (${faltan})` : null;
}

/** Compresses the whole video again with the cover in front. */
function rehacer({ archivo, imagen, salida, video, audio, teniaPortada }) {
  const { num, den, fps } = cadencia(video), un = 1 / fps;
  const grafo = [
    `[1:v]${encajar({ ...video, color_space: 'bt709', color_range: 'tv' })},setsar=1,format=yuv420p[tapa]`,
    `[0:v]${teniaPortada ? 'trim=start_frame=1,setpts=PTS-STARTPTS,' : ''}setsar=1,format=yuv420p[cuerpo]`,
    '[tapa][cuerpo]concat=n=2:v=1:a=0[v]',
    ...(audio ? [`[0:a]${teniaPortada ? `atrim=start=${un},asetpts=PTS-STARTPTS,` : ''}adelay=${un * 1000}:all=1[a]`] : [])
  ];
  const bt709 = ['-colorspace', '-color_primaries', '-color_trc'].flatMap((c) => [c, 'bt709']);
  ffmpeg(['-v', 'error', '-i', archivo, '-framerate', `${num}/${den}`, '-loop', '1', '-t', String(un), '-i', imagen, '-filter_complex', grafo.join(';'), '-map', '[v]',
    ...(audio ? ['-map', '[a]', '-c:a', 'aac', '-b:a', '320k', '-ar', audio.sample_rate, '-ac', String(audio.channels)] : []),
    '-c:v', 'libx264', '-crf', '16', '-r', `${num}/${den}`, ...bt709, '-color_range', 'tv', '-metadata', `comment=${FIRMA}`, '-movflags', '+faststart', salida]);
}

await herramienta({ ayuda: AYUDA, minimo: 2, marcas: ['sin-recodificar'] }, async ([v, i], o) => {
  const archivo = resolve(v), imagen = resolve(i), info = probar(archivo), video = pista(info, 'video');
  if (!video) throw new Error(`${archivo} no tiene video.`);
  const carpeta = mkdtempSync(join(tmpdir(), 'trama-portada-')), salida = `${archivo}.nuevo.mp4`;
  const trabajo = { archivo, imagen, salida, carpeta, video, audio: pista(info, 'audio'), teniaPortada: info.format.tags?.comment === FIRMA };
  try {
    let motivo;
    try { motivo = pegar(trabajo); } catch (error) { motivo = error.message.split('\n')[0]; }
    if (motivo && o['sin-recodificar']) throw new Error(`No se puede poner la portada sin recodificar: ${motivo}.`);
    if (motivo) rehacer(trabajo);
    try { renameSync(salida, archivo); } catch { copyFileSync(salida, archivo); }
    console.log(`Portada ${trabajo.teniaPortada ? 'cambiada' : 'puesta'} en ${archivo} (${motivo ? `video recodificado: ${motivo}` : 'video intacto'})`);
  } finally {
    rmSync(salida, { force: true });
    rmSync(carpeta, { recursive: true, force: true });
  }
});
