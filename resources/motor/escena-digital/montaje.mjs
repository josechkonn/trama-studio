// Digital scenes inside a montage: each one is drawn again for the format of the video, the real length of its shot
// and the second in which the voice says every word. An unchanged scene is reused.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { archivoSpec, crearEscenaDigital, planoDelGuion, reajustarEscena } from './render.mjs';

/**
 * `planos`: [{numero, archivo, inicio, duracion}] of the timeline; `palabras`: [{texto, t}] in montage seconds.
 * Returns { hechas, avisos, subtitulos: Map(numero → the scene leaves the band for subtitles) }. A scene that cannot
 * be fitted keeps the video it already has, and says so.
 */
export async function ajustarDigitales({ proyecto, planos, palabras = [], formato, signal, crear = crearEscenaDigital }) {
  const avisos = [];
  const subtitulos = new Map();
  let hechas = 0;
  const uno = async (p) => {
    const ruta = join(proyecto, archivoSpec(p.numero));
    subtitulos.set(p.numero, false);
    if (!existsSync(ruta)) { avisos.push(`plano ${p.numero}: ${p.archivo} no tiene su escena en ${archivoSpec(p.numero)}; la uso como está`); return; }
    try {
      const spec = JSON.parse(readFileSync(ruta, 'utf8'));
      subtitulos.set(p.numero, spec.subtitulos === true);
      const { dur: planeada, voz } = planoDelGuion(proyecto, p.numero);
      const suyas = palabras.filter((w) => w.t >= p.inicio - 0.05 && w.t < p.inicio + p.duracion).map((w) => ({ texto: w.texto, t: Math.max(0, Math.round((w.t - p.inicio) * 1000) / 1000) }));
      const base = { dur: Math.round(p.duracion * 1000) / 1000, planeada, voz };
      const hacer = (conVoz) => crear({ proyecto, spec: reajustarEscena(spec, { ...base, palabras: conVoz ? suyas : null }), formato, registrar: false, signal });
      // If the heard words leave a moment without room, the planned rhythm in proportion is the next best thing.
      const r = await hacer(true).catch((e) => { if (signal?.aborted) throw e; return hacer(false); });
      if (!r.reutilizada) hechas++;
      avisos.push(...r.avisos.map((a) => `plano ${p.numero}: ${a}`));
    } catch (e) {
      if (signal?.aborted) throw e;
      avisos.push(`plano ${p.numero}: no pude ajustar la escena digital (${e.message}); uso la que había`);
    }
  };
  // Two at a time: each one runs its own Chrome.
  const cola = [...planos];
  await Promise.all([0, 1].map(async () => { while (cola.length) await uno(cola.shift()); }));
  return { hechas, avisos, subtitulos };
}
