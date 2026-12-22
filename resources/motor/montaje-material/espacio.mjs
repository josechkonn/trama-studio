// Runs espacio-texto.py (rembg subject segmentation) on one frame per shot, so the words can sit in the free space.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fueraDelAsar } from '../plataforma.mjs';
import { runProcess } from '../medicion.mjs';

const PROCESOS = fueraDelAsar(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'python', 'procesos'));

/**
 * [frame paths] → one analysis per frame ({cobertura, caja, centro, cabeza, rejilla} or {error}). Uses TRAMA's
 * Python with the `recorte` group (rembg), installing it the first time. Throws when segmentation is unavailable.
 */
export async function analizarEspacio(frames, { signal, asegurar } = {}) {
  if (!frames.length) return [];
  const { asegurarPython } = await import('../python-piezas.mjs');
  const { python } = await (asegurar || asegurarPython)({ grupos: ['recorte'] });
  const salida = await runProcess(python, ['-E', '-s', '-B', 'espacio-texto.py'], JSON.stringify({ frames }), { cwd: PROCESOS, signal, timeout: 15 * 60 * 1000 });
  const datos = JSON.parse(salida);
  if (!Array.isArray(datos.frames) || datos.frames.length !== frames.length) throw new Error('espacio-texto.py no devolvió un análisis por fotograma.');
  return datos.frames;
}
