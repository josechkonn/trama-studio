// Music bed for the material montage when the project has none: searches the free library (Openverse) with the
// query of the video's mode, downloads the first track long enough for the video and writes sonido/plan.json.
import fs from 'node:fs/promises';
import { join, extname } from 'node:path';
import { decodificar, rutaPlan } from '../sonido/motor.mjs';
import { descargarAudioYoutube, esUrlYoutube, encontrarMejorTramoMusica } from '../sonido/youtube-musica.mjs';

export const BUSQUEDAS = {
  pulso: ['upbeat cinematic electronic', 'energetic indie electronic', 'upbeat electronic'],
  tension: ['dark cinematic tension', 'suspense drone', 'dark ambient'],
  contemplativo: ['ambient piano calm', 'soft ambient piano', 'calm ambient']
};
const EXT = { 'audio/mpeg': '.mp3', 'audio/mp3': '.mp3', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/ogg': '.ogg', 'audio/flac': '.flac', 'audio/mp4': '.m4a' };
const MAX_BYTES = 60 * 1024 * 1024;
const nombreSeguro = (n) => String(n || 'musica').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'musica';

/** Candidates in order: tracks that cover the video (plus 2 s) first, longest first among the rest. */
export function ordenarCandidatos(resultados, duracion) {
  const largas = resultados.filter((r) => r.url && (r.duracionSeg ?? 0) >= duracion + 2);
  const cortas = resultados.filter((r) => r.url && !largas.includes(r)).sort((a, b) => (b.duracionSeg ?? 0) - (a.duracionSeg ?? 0));
  return [...largas, ...cortas];
}

/**
 * `buscarMusica(query)` → { resultados: [{ titulo, autor, licencia, url, duracionSeg, id }] } (ClienteAudioLibre).
 * `busquedas` ({ pulso: [...], ... }) overrides the queries of BUSQUEDAS per mode (kit musica.busquedas).
 * Leaves the plan with `musica.usar: true` and returns it, or throws when nothing usable was found.
 */
export async function elegirMusicaLibre({ researchPath, modo = 'pulso', duracion, buscarMusica, busquedas = null, fetchImpl = globalThis.fetch, descargarYoutube = descargarAudioYoutube, signal } = {}) {
  const intentos = [];
  for (const query of busquedas?.[modo]?.length ? busquedas[modo] : BUSQUEDAS[modo] || BUSQUEDAS.pulso) {
    let res;
    try { res = await buscarMusica(query); } catch (e) { intentos.push(`${query}: ${e.message}`); continue; }
    for (const pista of ordenarCandidatos(res?.resultados || [], duracion).slice(0, 3)) {
      if (signal?.aborted) throw new Error('Cancelado.');
      if (!/^https:\/\//i.test(pista.url)) continue;
      try {
        const carpeta = join(researchPath, 'sonido', 'musica');
        await fs.mkdir(carpeta, { recursive: true });
        let nombre, destino;
        if (esUrlYoutube(pista.url)) {
          nombre = `${nombreSeguro(pista.titulo)}.mp3`;
          destino = join(carpeta, nombre);
          await descargarYoutube(pista.url, destino, { signal });
        } else {
          const r = await fetchImpl(pista.url, { headers: { 'User-Agent': 'TRAMA-Studio/1.0 (Open Audio Library)' }, signal: signal || AbortSignal.timeout(180000) });
          if (!r.ok) throw new Error(`respondió ${r.status}`);
          const tipo = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
          if (tipo && !tipo.startsWith('audio/') && !tipo.endsWith('octet-stream')) throw new Error(`no es audio (${tipo})`);
          const buf = Buffer.from(await r.arrayBuffer());
          if (buf.length > MAX_BYTES) throw new Error('demasiado grande');
          const deUrl = extname(new URL(pista.url).pathname).toLowerCase();
          nombre = `${nombreSeguro(pista.titulo)}${EXT[tipo] || (/^\.(mp3|wav|m4a|ogg|flac)$/.test(deUrl) ? deUrl : '.mp3')}`;
          destino = join(carpeta, nombre);
          await fs.writeFile(destino, buf);
        }
        let inicioMusica = 0;
        try {
          const pcm = await decodificar(destino, { dur: 180 });
          if (pcm.length < 800) throw new Error('vacío');
          inicioMusica = encontrarMejorTramoMusica(pcm, { duracionVideo: duracion }).inicioSugerido;
        } catch {
          await fs.rm(destino, { force: true });
          throw new Error('no se puede leer como audio');
        }
        const plan = {
          estilo: 'cine-director',
          musica: { usar: true, motivo: `Cama automática del modo ${modo} (búsqueda «${query}»).`, archivo: join('sonido', 'musica', nombre), titulo: pista.titulo || null, fuenteId: pista.id || null, licencia: pista.licencia || null, autor: pista.autor || null, inicio: inicioMusica },
          efectos: {}
        };
        await fs.writeFile(rutaPlan(researchPath), JSON.stringify(plan, null, 2));
        return plan;
      } catch (e) {
        if (signal?.aborted) throw e;
        intentos.push(`${pista.titulo || pista.url}: ${e.message}`);
      }
    }
  }
  throw new Error(`No encontré música descargable para el modo ${modo}${intentos.length ? ` (${intentos.slice(0, 3).join('; ')})` : ''}.`);
}
