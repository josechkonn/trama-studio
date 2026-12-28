import type { VideoProject } from './types';

const MAX_SALIDA = 20_000;
const BASE64 = /(?:data:[\w.+/-]+;base64,|(?<="data":\s?"))[A-Za-z0-9+/=]{2000,}/g;

/** Tool logs carry whole images and files the chat only shows as text: they are what filled the projects file. */
export function aligerarSalida(salida: string): string {
  if (salida.length <= 2000) return salida;
  const texto = salida.replace(BASE64, '[imagen]');
  return texto.length > MAX_SALIDA ? `${texto.slice(0, MAX_SALIDA)}\n…` : texto;
}

/** Projects as they are written: same content, light tool logs. Untouched objects keep their identity. */
export function aligerarProyectos(proyectos: VideoProject[]): VideoProject[] {
  return proyectos.map(p => ({
    ...p,
    messages: p.messages.map(m => !m.tools?.length ? m : {
      ...m,
      tools: m.tools.map(t => typeof t.output === 'string' ? { ...t, output: aligerarSalida(t.output) } : t)
    })
  }));
}

/**
 * The workspace file rules, except where a save did not reach it: a project whose local copy continues the same
 * conversation further is the newer one. `pendientes`: the last save to the workspace failed.
 */
export function unirCopias(disco: VideoProject[], local: VideoProject[] | null, pendientes = false): VideoProject[] {
  if (!local) return disco;
  const porId = new Map(local.map(p => [p.id, p]));
  return disco.map(p => {
    const l = porId.get(p.id);
    if (!l) return p;
    const continua = p.messages.every((m, i) => l.messages[i]?.id === m.id);
    return continua && (l.messages.length > p.messages.length || (pendientes && l.messages.length === p.messages.length)) ? l : p;
  });
}
