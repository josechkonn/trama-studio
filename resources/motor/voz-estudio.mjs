/**
 * TRAMA Studio — studio voice for the creator's own recordings, in every video style.
 *
 * The recording is never touched: the improved take is written next to it (`voz_propia_x.wav` →
 * `voz_propia_x.estudio.wav`, or `.estudio-suave.wav` / `.estudio-agresivo.wav`) with a small JSON that says which
 * recording and which engine version it came from, so it is only computed once. It lasts exactly what the recording
 * does, so scenes anchored to words stay in place.
 */
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import { basename } from 'node:path';
import { mejorarVozEstudio } from './video-propio/limpiar-voz.mjs';

/** Raise it when the vocal chain changes: earlier takes are computed again from the recording. */
export const VERSION_VOZ_ESTUDIO = 1;
export const MODOS_VOZ = ['estudio', 'suave', 'agresivo'];
const SUFIJO = /\.estudio(?:-(?:suave|agresivo))?\.wav$/i;

export const esVozEstudio = (ruta) => SUFIJO.test(String(ruta || ''));
export const esVozPropia = (ruta) => /^voz_propia_/i.test(basename(String(ruta || '').replace(/\\/g, '/')));
/** The recording an improved take came from (or the same path when it is already the recording). */
export const rutaOriginal = (ruta) => {
  const base = String(ruta);
  if (!SUFIJO.test(base)) return base;
  const wav = base.replace(SUFIJO, '.wav');
  // An upload that could not be converted keeps its own extension.
  return [wav, ...['.m4a', '.mp3', '.webm', '.ogg', '.aac', '.flac', '.mp4'].map((e) => base.replace(SUFIJO, e))].find((r) => existsSync(r)) || wav;
};
export const rutaEstudio = (ruta, modo = 'estudio') => rutaOriginal(ruta).replace(/\.[^.\\/]+$/, '') + (modo === 'estudio' ? '.estudio.wav' : `.estudio-${modo}.wav`);
export const modoValido = (modo) => (MODOS_VOZ.includes(modo) ? modo : 'estudio');

async function huellaDe(ruta) {
  const h = createHash('sha256');
  for await (const trozo of createReadStream(ruta)) h.update(trozo);
  return h.digest('hex');
}

/** Improves a recording (or returns the take already made). → { ruta, original, modo, reporte, reutilizada } */
export async function vozDeEstudio(ruta, { modo = 'estudio', mejorar = mejorarVozEstudio } = {}) {
  const m = modoValido(modo);
  let original = rutaOriginal(ruta);
  if (!existsSync(original)) original = String(ruta);
  if (!existsSync(original)) throw new Error('No encuentro la grabación de tu voz para mejorarla.');
  const salida = rutaEstudio(original, m);
  // The recording is gone and this take is all there is: never process it onto itself.
  if (salida === original) return { ruta: original, original, modo: m, reporte: null, reutilizada: true };
  const ficha = `${salida}.json`;
  const huella = await huellaDe(original);
  try {
    const f = JSON.parse(await fs.readFile(ficha, 'utf8'));
    if (existsSync(salida) && f.huella === huella && f.version === VERSION_VOZ_ESTUDIO) return { ruta: salida, original, modo: m, reporte: f.reporte, reutilizada: true };
  } catch {}
  const tmp = `${salida}.${process.pid}-${Date.now()}.tmp.wav`;
  try {
    const r = await mejorar(original, tmp, { modo: m });
    const reporte = { motor: r.motor, antes: r.antes, despues: r.despues, mejoraSnrDb: r.mejoraSnrDb, tono: r.tono ?? null };
    await fs.rename(tmp, salida);
    await fs.writeFile(ficha, JSON.stringify({ version: VERSION_VOZ_ESTUDIO, huella, modo: m, original, reporte }, null, 2));
    return { ruta: salida, original, modo: m, reporte, reutilizada: false };
  } finally {
    await fs.rm(tmp, { force: true }).catch(() => {});
  }
}

const db = (n) => `${n > 0 ? '+' : ''}${Number(n).toFixed(1).replace('.', ',')} dB`;
/** What was done, in the creator's words. */
export function resumenVoz(reporte) {
  if (!reporte) return 'Voz de estudio lista.';
  const partes = [];
  if (Number.isFinite(reporte.antes?.lufs) && Number.isFinite(reporte.despues?.lufs)) partes.push(`volumen ${reporte.antes.lufs.toFixed(1)} → ${reporte.despues.lufs.toFixed(1)} LUFS`);
  if (reporte.mejoraSnrDb > 1) partes.push('ruido de fondo fuera');
  if (reporte.tono) partes.push(`graves ${db(reporte.tono.graves)}`, `medios ${db(reporte.tono.caja)}`, `claridad ${db(reporte.tono.claridad)}`, `agudos ${db(reporte.tono.aire)}`);
  return `Voz de estudio lista: ${partes.join(' · ')}.`;
}

/**
 * Voice used by a montage of any style. The creator's own recording is improved on its own; any voice is when the chat
 * asks for it (`body.mejorarVoz`). `vozEstudio: false` keeps the recording as it is. `hayPrevio`: a composition already
 * exists and is not being rebuilt, so its approved voice (`vozPrevia`) stays.
 */
export async function aplicarVozEstudio(body, { onEvent = () => {}, hayPrevio = false, vozPrevia = '', mejorar } = {}) {
  const ruta = body?.audioPath;
  if (typeof ruta !== 'string' || !ruta || !existsSync(ruta)) return { body, voz: null };
  const pedida = Boolean(body.mejorarVoz);
  const sola = body.vozEstudio !== false && esVozPropia(ruta) && !esVozEstudio(ruta) && !(hayPrevio && !body.regenerate);
  if (!pedida && hayPrevio && !body.regenerate && body.vozEstudio !== false && !esVozEstudio(ruta) && esVozEstudio(vozPrevia)
    && rutaOriginal(vozPrevia) === ruta && existsSync(vozPrevia)) return { body: { ...body, audioPath: vozPrevia }, voz: { ruta: vozPrevia, original: ruta, reporte: null } };
  if (!pedida && !sola) return { body, voz: null };
  onEvent({ type: 'tool_start', tool: { id: 't_voz_estudio', name: 'Voz de estudio', target: 'ruido fuera · graves, medios y agudos · volumen parejo', status: 'running', input: { grabacion: basename(ruta) } } });
  try {
    const voz = await vozDeEstudio(ruta, { modo: typeof body.mejorarVoz === 'string' ? body.mejorarVoz : 'estudio', ...(mejorar ? { mejorar } : {}) });
    onEvent({ type: 'tool_complete', toolId: 't_voz_estudio', output: resumenVoz(voz.reporte) });
    return { body: { ...body, audioPath: voz.ruta }, voz };
  } catch (error) {
    // Only when the voice was the whole request there is nothing left to build.
    if (pedida && body.soloVoz) throw new Error(`No pude mejorar tu voz: ${error.message}`);
    onEvent({ type: 'tool_complete', toolId: 't_voz_estudio', output: `⚠ No pude mejorar la voz (${error.message}); sigo con tu grabación tal cual.` });
    return { body, voz: null };
  }
}
