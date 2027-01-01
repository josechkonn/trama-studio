// What the AI has spent on each video. Only what the engines report: a figure that is not known stays null.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { appDataDir } from './plataforma.mjs';
import { escribirPrivado, leerJson } from './json-privado.mjs';

/** The jobs of a video (plan, cuts, each style) run under ids that contain the one of the video. Others have no video. */
export const proyectoDe = (id) => /proj_\d+/.exec(String(id || ''))?.[0] || null;

export function crearConsumo({ dir = join(appDataDir(), 'data') } = {}) {
  const ruta = join(dir, 'consumo.json');

  function anotar({ proyecto, modelo, tokens, costoUsd, ms }) {
    const id = proyectoDe(proyecto);
    if (!id) return;
    const todo = leerJson(ruta, {});
    const modelos = Object.hasOwn(todo, id) ? todo[id] : {};
    const m = Object.hasOwn(modelos, modelo) ? modelos[modelo] : { turnos: 0, sinTokens: 0, sinCosto: 0, entrada: 0, salida: 0, costoUsd: 0, ms: 0 };
    const conTokens = Number.isFinite(tokens?.in) && Number.isFinite(tokens?.out), conCosto = Number.isFinite(costoUsd);
    m.turnos++;
    m.ms += ms || 0;
    if (conTokens) { m.entrada += tokens.in; m.salida += tokens.out; } else m.sinTokens++;
    if (conCosto) m.costoUsd += costoUsd; else m.sinCosto++;
    mkdirSync(dir, { recursive: true });
    escribirPrivado(ruta, { ...todo, [id]: { ...modelos, [modelo]: m } });
  }

  function resumen(proyecto) {
    const modelos = Object.entries(leerJson(ruta, {})[proyectoDe(proyecto)] || {}).map(([modelo, m]) => ({ modelo, ...m }));
    const suma = (campo) => modelos.reduce((t, m) => t + m[campo], 0);
    const turnos = suma('turnos');
    return {
      turnos, ms: suma('ms'), modelos,
      entrada: turnos > suma('sinTokens') ? suma('entrada') : null,
      salida: turnos > suma('sinTokens') ? suma('salida') : null,
      costoUsd: turnos > suma('sinCosto') ? suma('costoUsd') : null,
      // Some turn did not say what it used: the totals are at least that.
      parcial: { tokens: suma('sinTokens') > 0, costo: suma('sinCosto') > 0 }
    };
  }

  return { anotar, resumen };
}
