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

/** Extrae líneas de avance completas del buffer; devuelve también la cola incompleta. */
export function extraerAvances(buffer: string): { avances: string[]; resto: string } {
  const i = buffer.lastIndexOf('\n');
  if (i < 0) return { avances: [], resto: buffer };
  const avances = buffer
    .slice(0, i)
    .split('\n')
    .filter((l) => RE_AVANCE.test(l))
    .map((l) => humanizarRutas(l.replace(RE_AVANCE, '').trim()))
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
