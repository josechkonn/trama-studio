// Digital scenes inside a montage: each one is drawn again for the format of the video, the real length of its shot
// and the second in which the voice says every word. An unchanged scene is reused.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { archivoEscena, archivoSpec, crearEscenaDigital, planoDelGuion, reajustarEscena } from './render.mjs';
import { validarEscena } from './esquema.mjs';

/** The scene of a shot when it takes visual edits; null for a free page or a shot that does not show its own scene. */
function escenaEditable(proyecto, plano) {
  try {
    const spec = JSON.parse(readFileSync(join(proyecto, archivoSpec(plano.numero)), 'utf8'));
    const propia = Number(spec.numero) === plano.numero && plano.archivo === archivoEscena(plano.numero);
    return propia && spec.momentos?.length && !spec.momentos.some((m) => m.tipo === 'libre') ? spec : null;
  } catch { return null; }
}

/** The scene at the length of its shot, with its moments on the words heard in it or, without them, at the planned pace. */
function alPlano(proyecto, spec, plano, palabras, conVoz) {
  const { dur: planeada, voz } = planoDelGuion(proyecto, plano.numero);
  const suyas = palabras.filter((w) => w.t >= plano.inicio - 0.05 && w.t < plano.inicio + plano.duracion)
    .map((w) => ({ texto: w.texto, t: Math.max(0, Math.round((w.t - plano.inicio) * 1000) / 1000) }));
  return reajustarEscena(spec, { dur: Math.round(plano.duracion * 1000) / 1000, planeada, voz, palabras: conVoz ? suyas : null });
}

/**
 * Give the editor the actual title copy and moment numbers, not just the script. Times are the ones of the delivered
 * shot, so a title named by its second is the right one. `palabras`: [{texto, t}] in montage seconds.
 */
export function describirDigital(proyecto, plano, ajustes, palabras = []) {
  const spec = escenaEditable(proyecto, plano);
  if (!spec) return { editable: false };
  try {
    const entregada = [true, false].map((conVoz) => alPlano(proyecto, spec, plano, palabras, conVoz)).find((s) => validarEscena(s).valido);
    const tiempos = validarEscena(entregada).escena.momentos.map((m) => m.t);
    const momentos = entregada.momentos.map(({ tipo, antes, texto, golpe, despues, marcas }, i) => ({
      numero: i + 1, tipo, t: tiempos[i], antes, texto, golpe, despues, marcas, conTexto: Boolean(texto || golpe)
    }));
    return { editable: true, ajustes, momentos };
  } catch { return { editable: false }; }
}

/** Visual edits saved for scenes that still take them. One remade since then as a free page, or gone, leaves its edit behind. */
export function edicionesVigentes(proyecto, planos, digitales) {
  const avisos = [];
  const vigentes = (Array.isArray(digitales) ? digitales : []).filter((d) => {
    const plano = planos.find((p) => p.numero === d?.numero);
    if (plano && escenaEditable(proyecto, plano)) return true;
    avisos.push(`plano ${d?.numero}: su escena digital cambió y ya no admite la edición visual que pediste; la quité`);
    return false;
  });
  return { vigentes, avisos };
}

/**
 * `planos`: [{numero, archivo, inicio, duracion}] of the timeline; `palabras`: [{texto, t}] in montage seconds.
 * Returns { hechas, avisos, subtitulos: Map(numero → the scene leaves the band for subtitles) }. A scene that cannot
 * be fitted keeps the video it already has, and says so.
 */
export async function ajustarDigitales({ proyecto, planos, palabras = [], formato, signal, digitales = [], crear = crearEscenaDigital }) {
  const avisos = [];
  const subtitulos = new Map();
  let hechas = 0;
  const uno = async (p) => {
    const edicion = digitales.find((d) => d.numero === p.numero);
    if (edicion && !escenaEditable(proyecto, p)) throw new Error(`Plano ${p.numero}: no hay escena digital editable.`);
    const ruta = join(proyecto, archivoSpec(p.numero));
    subtitulos.set(p.numero, false);
    if (!existsSync(ruta)) { avisos.push(`plano ${p.numero}: ${p.archivo} no tiene su escena en ${archivoSpec(p.numero)}; la uso como está`); return; }
    try {
      const spec = JSON.parse(readFileSync(ruta, 'utf8'));
      subtitulos.set(p.numero, spec.subtitulos === true);
      const hacer = async (conVoz) => crear({ proyecto, edicion, spec: alPlano(proyecto, spec, p, palabras, conVoz), formato, registrar: false, signal });
      // If the heard words leave a moment without room, the planned rhythm in proportion is the next best thing.
      const r = await hacer(true).catch((e) => { if (signal?.aborted) throw e; return hacer(false); });
      if (!r.reutilizada) hechas++;
      avisos.push(...r.avisos.map((a) => `plano ${p.numero}: ${a}`));
    } catch (e) {
      if (signal?.aborted || edicion) throw e;
      avisos.push(`plano ${p.numero}: no pude ajustar la escena digital (${e.message}); uso la que había`);
    }
  };
  // Two at a time: each one runs its own Chrome.
  const cola = [...planos];
  await Promise.all([0, 1].map(async () => { while (cola.length) await uno(cola.shift()); }));
  return { hechas, avisos, subtitulos };
}
