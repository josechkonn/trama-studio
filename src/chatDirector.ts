// Helpers puros del chat del Director: rutas legibles y líneas de avance ("» ...").

const INICIO_RUTA = String.raw`(?:[A-Za-z]:[\\/]|\/(?:Users|home|Volumes|private|tmp|var)\/|file:\/\/\/?)`;

const RE_ENLACE = new RegExp(String.raw`\[([^\]\n]*)\]\(\s*<?${INICIO_RUTA}[^)\n]*\)`, 'g');
const RE_CODIGO = new RegExp('`' + INICIO_RUTA + '[^`\\n]*`', 'g');
const RE_SUELTA = new RegExp(String.raw`(?<![\w.:/\\])${INICIO_RUTA}[^\s` + '`' + String.raw`"'<>)\]]*`, 'g');

function nombreBase(ruta: string): string {
  const partes = ruta.split(/[\\/]/).filter(Boolean);
  const ultimo = partes[partes.length - 1] || ruta;
  try {
    return decodeURIComponent(ultimo);
  } catch {
    return ultimo;
  }
}

/** Reemplaza rutas absolutas del sistema por el nombre del archivo o carpeta. */
export function humanizarRutas(texto: string): string {
  if (!texto) return texto;
  return texto
    .replace(RE_ENLACE, (_m, etiqueta: string) => etiqueta)
    .replace(RE_CODIGO, (m) => nombreBase(m.slice(1, -1).trim()))
    .replace(RE_SUELTA, (m) => {
      const cola = (m.match(/[.,;:!?]+$/) || [''])[0];
      const ruta = cola ? m.slice(0, -cola.length) : m;
      return nombreBase(ruta) + cola;
    });
}

const RE_AVANCE = /^\s*»\s?/;

/** Convierte una línea de avance en texto plano limpio de una sola línea sin enlaces ni markdown. */
export function limpiarTextoAvance(texto: string): string {
  if (!texto) return '';
  return humanizarRutas(texto)
    .replace(/\[([^\]\n]+)\]\([^)\n]+\)/g, '$1')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/__([^_\n]+)__/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/_([^_\n]+)_/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/^(?:[#]+\s+|[-•]\s+)+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Extrae líneas de avance completas del buffer; devuelve también la cola incompleta. */
export function extraerAvances(buffer: string): { avances: string[]; resto: string } {
  const i = buffer.lastIndexOf('\n');
  if (i < 0) return { avances: [], resto: buffer };
  const avances = buffer
    .slice(0, i)
    .split('\n')
    .filter((l) => RE_AVANCE.test(l))
    .map((l) => limpiarTextoAvance(l.replace(RE_AVANCE, '').trim()))
    .filter(Boolean);
  return { avances, resto: buffer.slice(i + 1) };
}

/** Quita las líneas de avance de una respuesta final y colapsa líneas en blanco sobrantes. */
export function quitarAvances(texto: string): string {
  if (!texto || !texto.includes('»')) return texto;
  return texto
    .split('\n')
    .filter((l) => !RE_AVANCE.test(l))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface ToolBatchItem {
  id: string;
  name: string;
  status: string;
  target?: string;
  operation?: string;
}

/** Separa las herramientas ya terminadas de las que siguen ejecutándose para anclarlas a un avance. */
export function partirHerramientasParaAvance<T extends ToolBatchItem>(tools: T[]): { cerradas: T[]; activas: T[] } {
  const cerradas: T[] = [];
  const activas: T[] = [];
  for (const tool of tools || []) {
    if (tool.status === 'running') activas.push(tool);
    else cerradas.push(tool);
  }
  return { cerradas, activas };
}
