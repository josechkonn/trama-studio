// Music bed for the material montage when the project has none: searches the free library (Openverse) with the
// query of the video's mode, downloads the first track long enough for the video and writes sonido/plan.json.
import fs from 'node:fs/promises';
import { join, extname, parse } from 'node:path';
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

/** Tracks the project already has in sonido/musica, newest first. */
export async function pistasDelProyecto(researchPath) {
  const carpeta = join(researchPath, 'sonido', 'musica');
  let entradas = [];
  try { entradas = await fs.readdir(carpeta, { withFileTypes: true }); } catch { return []; }
  const nombres = entradas.filter((e) => e.isFile() && !e.name.startsWith('.') && /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(e.name)).map((e) => e.name);
  const fechas = new Map(await Promise.all(nombres.map(async (n) => [n, (await fs.stat(join(carpeta, n))).mtimeMs])));
  return nombres.sort((a, b) => fechas.get(b) - fechas.get(a) || a.localeCompare(b));
}

/** Second of a track where the bed starts. Throws when the file cannot be read as audio. */
async function inicioDePista(archivo, duracion) {
  let pcm = [];
  try { pcm = await decodificar(archivo, { dur: 180 }); } catch {}
  if (pcm.length < 800) throw new Error('no se puede leer como audio');
  return encontrarMejorTramoMusica(pcm, { duracionVideo: duracion }).inicioSugerido;
}

/** `musica` of the sound plan for a track of sonido/musica. */
export async function musicaDePista({ researchPath, pista, duracion, motivo }) {
  const archivo = join('sonido', 'musica', pista);
  const inicio = await inicioDePista(join(researchPath, archivo), duracion);
  return { usar: true, motivo, archivo, titulo: parse(pista).name, fuenteId: null, licencia: null, autor: null, inicio };
}

/** Writes the sound plan with the newest readable track of the project, or returns null when it has none. */
export async function usarPistaDelProyecto({ researchPath, duracion, plan = null }) {
  for (const pista of await pistasDelProyecto(researchPath)) {
    try {
      const musica = await musicaDePista({ researchPath, pista, duracion, motivo: 'Pista que ya estaba en el proyecto.' });
      const nuevo = { estilo: 'cine-director', efectos: {}, ...plan, musica };
      await fs.writeFile(rutaPlan(researchPath), JSON.stringify(nuevo, null, 2));
      return nuevo;
    } catch {}
  }
  return null;
}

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
          inicioMusica = await inicioDePista(destino, duracion);
        } catch (e) {
          await fs.rm(destino, { force: true });
          throw e;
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
