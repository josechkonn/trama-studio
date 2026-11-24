// Demos del Laboratorio: imágenes (Nano Banana, con el personaje como referencia si se pide) y videos de muestra
// (unas imágenes con movimiento de cámara + la voz de demostración, montados con FFmpeg). No son producciones:
// sirven para oír y ver una propuesta antes de decidirla.
import fs from 'node:fs/promises';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { extname, join } from 'node:path';
import { MODELOS_NANO_BANANA } from '../poses-ia.mjs';
import { ffmpegBin } from '../medicion.mjs';

const exec = promisify(execFile);
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const ffprobeBin = () => ffmpegBin().replace(/ffmpeg$/, 'ffprobe');

/** Personajes del espacio de trabajo: `personajes/<nombre>/*.png`. Devuelve {nombre, imagenes[]}. */
export function listarPersonajes(workspaceRoot) {
  const dir = join(workspaceRoot || '', 'personajes');
  if (!workspaceRoot || !existsSync(dir)) return [];
  const salida = [];
  for (const nombre of readdirSync(dir)) {
    const sub = join(dir, nombre);
    try {
      if (!statSync(sub).isDirectory()) continue;
      const imagenes = readdirSync(sub).filter((f) => MIME[extname(f).toLowerCase()]).map((f) => join(sub, f));
      if (imagenes.length) salida.push({ nombre, imagenes });
    } catch {}
  }
  return salida;
}

/** Hasta 3 imágenes del personaje, la pose «normal» primero. */
export function referenciasDePersonaje(workspaceRoot, nombre) {
  if (!nombre) return [];
  const n = String(nombre).toLowerCase();
  const p = listarPersonajes(workspaceRoot).find((x) => x.nombre.toLowerCase() === n)
    || listarPersonajes(workspaceRoot).find((x) => x.nombre.toLowerCase().includes(n) || n.includes(x.nombre.toLowerCase()));
  if (!p) return [];
  const orden = [...p.imagenes.filter((f) => /normal/i.test(f)), ...p.imagenes.filter((f) => !/normal/i.test(f))];
  return orden.slice(0, 3);
}

/**
 * Genera una imagen con los modelos de imagen de Gemini (Nano Banana). Con referencias, las usa para mantener
 * la identidad (cambios de diseño de un personaje). Lanza si ningún modelo responde: una demo gris no sirve.
 */
export async function generarImagenDemo({ apiKey, prompt, referencias = [], aspecto = '9:16', salida, signal, fetchImpl = globalThis.fetch }) {
  if (!apiKey) throw new Error('No hay API key de Gemini para generar imágenes (Opciones → Voz → Google AI Studio).');
  if (!String(prompt || '').trim()) throw new Error('La demo de imagen no trae descripción.');
  const texto = referencias.length
    ? `Usa el personaje de las imágenes de referencia como base y aplica SOLO este cambio, manteniendo todo lo demás reconocible: ${prompt}`
    : prompt;
  const parts = [{ text: texto }];
  for (const ref of referencias.slice(0, 3)) {
    const data = await fs.readFile(ref);
    parts.push({ inlineData: { mimeType: MIME[extname(ref).toLowerCase()] || 'image/png', data: data.toString('base64') } });
  }
  let ultimo;
  for (const modelo of MODELOS_NANO_BANANA) {
    try {
      const resp = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
        method: 'POST', signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: aspecto } } })
      });
      if (!resp.ok) {
        const txt = await resp.text();
        ultimo = new Error(`${modelo}: HTTP ${resp.status} ${txt.slice(0, 160)}`);
        if (/API key not valid/i.test(txt)) throw ultimo;
        continue;
      }
      const json = await resp.json();
      const img = [...(json.candidates?.[0]?.content?.parts || [])].reverse().find((p) => (p.inlineData || p.inline_data) && !p.thought);
      const b64 = img?.inlineData?.data || img?.inline_data?.data;
      if (!b64) { ultimo = new Error(`${modelo}: no devolvió imagen`); continue; }
      await fs.writeFile(salida, Buffer.from(b64, 'base64'));
      return { ruta: salida, modelo };
    } catch (e) {
      if (e.name === 'AbortError' || /API key not valid/i.test(e.message)) throw e;
      ultimo = e;
    }
  }
  throw ultimo || new Error('Ningún modelo de imagen respondió.');
}

export async function duracionMedia(ruta) {
  const { stdout } = await exec(ffprobeBin(), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', ruta]);
  return Number(stdout.trim()) || 0;
}

/**
 * Video vertical de muestra: cada imagen con un empuje lento de cámara (alternando acercar/alejar), repartidas
 * en la duración de la voz, con la voz encima. Sin texto quemado (el FFmpeg de esta Mac no trae drawtext).
 */
export async function montarVideoDemo({ imagenes, audio, salida, fps = 30 }) {
  if (!imagenes?.length) throw new Error('El video de muestra necesita al menos una imagen.');
  const total = audio ? Math.max(2, await duracionMedia(audio)) : imagenes.length * 2.5;
  const tramo = total / imagenes.length;
  const frames = Math.max(1, Math.round(tramo * fps));
  const args = ['-v', 'error', '-y'];
  for (const img of imagenes) args.push('-loop', '1', '-t', tramo.toFixed(3), '-i', img);
  if (audio) args.push('-i', audio);
  const filtros = imagenes.map((_, i) => {
    const z = i % 2 === 0 ? `1+0.12*on/${frames}` : `1.12-0.12*on/${frames}`;
    return `[${i}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,scale=2160:3840,`
      + `zoompan=z='${z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=${fps},setsar=1,format=yuv420p[v${i}]`;
  });
  filtros.push(`${imagenes.map((_, i) => `[v${i}]`).join('')}concat=n=${imagenes.length}:v=1:a=0[v]`);
  args.push('-filter_complex', filtros.join(';'), '-map', '[v]');
  if (audio) args.push('-map', `${imagenes.length}:a`, '-c:a', 'aac', '-b:a', '160k', '-shortest');
  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-movflags', '+faststart', salida);
  await exec(ffmpegBin(), args, { maxBuffer: 32 * 1024 * 1024 });
  return { ruta: salida, duracion: total };
}
