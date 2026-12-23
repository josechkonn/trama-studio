// Quick edits on a delivered material montage. A change asked in the chat touches only what it names:
// the in-point of some shots (material/montaje.json), the music bed (sonido/plan.json) and where the video ends
// (montaje.json `fin`, seconds on the voice). Everything else (takes, timing, other in-points) stays as it was.

import { basename } from 'node:path';
import { esDigital } from './plan.mjs';

const redondear = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

/**
 * Merges the editor's answer (material/edicion.json) into the saved montage.
 * edicion = {planos:[{numero, desde}], musica:'quitar'|'mantener'|'cambiar', pista:string, fin:number|null, noPuedo:[string]}
 * `pistas` are the file names in sonido/musica; `ponerMusica` in the answer is the one to switch to (or null).
 * Returns the new montage, whether the music must go, the human-readable changes and the warnings.
 * An empty `cambios` means the edit changed nothing.
 */
export function aplicarEdicion({ montaje = {}, edicion = {}, planos = [], duracionVoz = 0, musicaActiva = false, pistas = [], pistaActual = null }) {
  const cambios = [];
  const avisos = [];
  const porNumero = new Map(planos.map((p) => [p.numero, p]));
  const guardados = new Map((Array.isArray(montaje?.planos) ? montaje.planos : []).map((e) => [e.numero, { ...e }]));
  for (const e of Array.isArray(edicion?.planos) ? edicion.planos : []) {
    const plano = porNumero.get(e?.numero);
    const desde = Number(e?.desde);
    if (!plano) { avisos.push(`plano ${e?.numero}: no está en el montaje; ignoro su cambio`); continue; }
    if (!Number.isFinite(desde) || desde < 0) { avisos.push(`plano ${e.numero}: «desde» no es un segundo válido`); continue; }
    const actual = guardados.get(e.numero)?.desde ?? plano.desde ?? 0;
    if (Math.abs(redondear(desde) - redondear(Number(actual))) < 0.01) continue;
    guardados.set(e.numero, { ...(guardados.get(e.numero) || { numero: e.numero }), desde: redondear(desde) });
    cambios.push(`plano ${e.numero} (${plano.archivo}) empieza ahora en el segundo ${redondear(desde)} de la toma`);
  }
  const digitales = new Map((montaje?.digitales || []).map((d) => [d.numero, d]));
  for (const e of Array.isArray(edicion?.digitales) ? edicion.digitales : []) {
    const p = porNumero.get(e?.numero);
    if (!esDigital(p) || p.digital?.editable === false) {
      avisos.push(`plano ${e?.numero}: no hay escena digital editable`);
      continue;
    }
    const anterior = digitales.get(p.numero) || { numero: p.numero };
    if (e.original === true) {
      if (!anterior.original || Object.keys(anterior).length !== 2) {
        digitales.set(p.numero, { numero: p.numero, original: true });
        cambios.push(`plano ${p.numero}: diseño original de la escena`);
      }
      continue;
    }
    const d = { ...anterior };
    for (const campo of ['sinMarcas', 'contraste']) {
      if (e[campo] === true) d[campo] = true;
      if (campo === 'contraste' && e[campo] === true) delete d.original;
      if (e[campo] === false) {
        delete d[campo];
        if (campo === 'contraste') d.original = true;
      }
    }
    if (Array.isArray(e.sostener)) {
      if (e.sostener.some((n) => !Number.isInteger(n) || n < 1 || (p.digital?.momentos && !p.digital.momentos[n-1]?.conTexto))) {
        avisos.push(`plano ${p.numero}: momento de texto no válido`);
      } else if (e.sostener.length) d.sostener = [...new Set(e.sostener)].sort((a,b) => a-b);
      else delete d.sostener;
    }
    if (JSON.stringify(d) === JSON.stringify(anterior)) continue;
    if (Object.keys(d).length === 1) digitales.delete(p.numero);
    else digitales.set(p.numero, d);
    cambios.push(`plano ${p.numero}: composición digital actualizada`);
  }
  const quitarMusica = edicion?.musica === 'quitar' && Boolean(musicaActiva);
  if (quitarMusica) cambios.push('sin música de fondo');
  let ponerMusica = null;
  if (edicion?.musica === 'cambiar') {
    if (!pistas.includes(edicion.pista)) avisos.push(`la canción «${edicion.pista || '?'}» no está en sonido/musica del proyecto`);
    else if (musicaActiva && basename(pistaActual || '') === edicion.pista) avisos.push(`la canción «${edicion.pista}» ya suena en el video`);
    else { ponerMusica = edicion.pista; cambios.push(`música de fondo: ahora suena «${ponerMusica}»`); }
  }

  let fin = montaje?.fin != null && Number.isFinite(Number(montaje.fin)) ? Number(montaje.fin) : null;
  if (edicion?.fin !== undefined && edicion?.fin !== null) {
    const pedido = Number(edicion.fin);
    const primero = planos[0];
    const minimo = primero ? primero.inicio + Math.min(primero.duracion, 0.5) : 0.5;
    if (!Number.isFinite(pedido) || pedido > duracionVoz + 0.01 || pedido < minimo) {
      avisos.push(`final pedido (${edicion.fin} s) fuera de la voz (0–${redondear(duracionVoz)} s); no lo aplico`);
    } else if (fin === null || Math.abs(pedido - fin) >= 0.01) {
      fin = redondear(pedido);
      cambios.push(`el video termina ahora en el segundo ${fin}`);
    }
  }

  const nuevo = { ...montaje, planos: [...guardados.values()].sort((a, b) => a.numero - b.numero) };
  if (digitales.size) nuevo.digitales = [...digitales.values()];
  else delete nuevo.digitales;
  if (fin !== null) nuevo.fin = fin;
  for (const n of Array.isArray(edicion?.noPuedo) ? edicion.noPuedo : []) if (String(n || '').trim()) avisos.push(String(n).trim());
  return { montaje: nuevo, quitarMusica, ponerMusica, cambios, avisos };
}

/** Shots of a montage cut at `fin` seconds: the ones after it go, the last one is shortened. */
export function recortarAlFin(planos, fin) {
  if (!Number.isFinite(Number(fin)) || fin === null) return planos;
  return planos
    .filter((p) => p.inicio < fin - 0.04)
    .map((p) => (p.inicio + p.duracion > fin ? { ...p, duracion: redondear(fin - p.inicio, 3) } : p));
}
