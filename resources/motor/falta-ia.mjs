/**
 * An AI that is not connected. Every engine fails with the same code, and the last time it happened to something the
 * user asked for is kept here: the interface reads it and opens the place where that AI is connected.
 */
export const CODIGO_SIN_IA = 'SIN_IA';

/** `motor` is the Settings section that connects it: antigravity, claude, codex, otras-ia; empty = any of them. */
export function errorSinIA(motor, mensaje) {
  return Object.assign(new Error(mensaje), { code: CODIGO_SIN_IA, motor, status: 409 });
}

export const esSinIA = (error) => error?.code === CODIGO_SIN_IA;

export function crearRegistroSinIA() {
  let ultimo = { numero: 0, motor: '' };
  return {
    anotar(error) { if (esSinIA(error)) ultimo = { numero: ultimo.numero + 1, motor: error.motor || '' }; },
    leer: () => ultimo
  };
}

/**
 * Tries the options in order. An AI without connection is skipped; if none is connected the error says so, and if one
 * is connected but failed, its error is the one that counts.
 */
export async function primeraIAQueResponda(opciones, intentar) {
  let fallo = null;
  const probadas = new Set();
  for (const opcion of opciones) {
    try {
      const modelo = typeof opcion === 'function' ? await opcion() : opcion;
      if (!modelo || probadas.has(modelo)) continue;
      probadas.add(modelo);
      return await intentar(modelo);
    } catch (error) { if (!esSinIA(error)) fallo ||= error; }
  }
  throw fallo || errorSinIA('', 'No hay ninguna IA conectada.');
}
