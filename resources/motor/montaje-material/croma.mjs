// Green screen detection: a take counts as shot on chroma when the background around the subject (the frame's
// outer band) is mostly saturated green in several frames. Without chroma a take keeps its real background.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolverBinario } from '../plataforma.mjs';
import { ffmpegBin } from '../medicion.mjs';

const exec = promisify(execFile);
const ANCHO = 64;
const ALTO = 36;
const UMBRAL = 0.6;

const esVerde = (r, g, b) => g > 70 && g > r * 1.25 && g > b * 1.25;

/** Share of green pixels in the outer band of one RGB frame (left/right 15 %, top 12 %). */
export function verdeEnBorde(rgb, ancho = ANCHO, alto = ALTO) {
  let borde = 0;
  let verdes = 0;
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      if (x >= ancho * 0.15 && x < ancho * 0.85 && y >= alto * 0.12) continue;
      const i = (y * ancho + x) * 3;
      borde++;
      if (esVerde(rgb[i], rgb[i + 1], rgb[i + 2])) verdes++;
    }
  }
  return borde ? verdes / borde : 0;
}

/** True when the take's background is a green screen in at least two of three sampled frames. */
export async function tieneCroma(video) {
  const { stdout } = await exec(resolverBinario('ffprobe'), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', video]);
  const largo = Number(stdout.trim()) || 0;
  let conCroma = 0;
  for (const parte of [0.2, 0.5, 0.8]) {
    const { stdout: rgb } = await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-ss', (largo * parte).toFixed(2), '-i', video, '-frames:v', '1', '-vf', `scale=${ANCHO}:${ALTO}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { encoding: 'buffer', maxBuffer: 1024 * 1024 });
    if (rgb.length >= ANCHO * ALTO * 3 && verdeEnBorde(rgb) >= UMBRAL) conCroma++;
  }
  return conCroma >= 2;
}
