// Voice and final video that a style's director left in the project folder, so the studio can move to the next stage
// even when the director produced them itself instead of going through the app's own voice/render buttons.
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const VOZ = ['audio/voz.wav', 'audio/voz.mp3', 'audio/voz.m4a'];
const VIDEO = ['out/video.mp4', 'out/final.mp4', 'entrega/video.mp4'];

const primero = (dir, rutas) => rutas.map((r) => join(dir, r)).find((r) => existsSync(r) && statSync(r).size > 1024) || null;

/** `sondear(path)` returns the media info (ffprobe-like: {duration, data:{streams}}); a failure leaves that piece out. */
export async function leerAvanceEnDisco(dir, { sondear } = {}) {
  const salida = { voz: null, video: null };
  const voz = primero(dir, VOZ);
  if (voz) {
    try { salida.voz = { ruta: voz, duracion: Math.round((await sondear(voz)).duration * 10) / 10 }; } catch { /* unreadable audio is not a finished voice */ }
  }
  const video = primero(dir, VIDEO);
  if (video) {
    try {
      const { duration, data } = await sondear(video);
      const v = (data?.streams || []).find((s) => s.codec_type === 'video');
      if (v) {
        const [n, d] = String(v.avg_frame_rate || v.r_frame_rate || '30/1').split('/').map(Number);
        salida.video = { ruta: video, width: v.width, height: v.height, fps: d ? Math.round(n / d) : 30, duration, sizeBytes: statSync(video).size };
      }
    } catch { /* unreadable video is not a finished video */ }
  }
  return salida;
}
