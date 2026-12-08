// Recording mode (?grabacion=1): the director films TRAMA Studio in a controlled Chrome, like Video explicativo.
// That page reads the creator's real projects but must never save them or run anything: writes are refused here.

export const esModoGrabacion = (search: string = typeof location !== 'undefined' ? location.search : ''): boolean =>
  new URLSearchParams(search).get('grabacion') === '1';

const MUTAN = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Wraps fetch so only reads go through; every write answers 403 without reaching the server. */
export function soloLectura(fetchOriginal: typeof fetch): typeof fetch {
  return (input: RequestInfo | URL, init?: RequestInit) => {
    const metodo = String(init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    if (MUTAN.has(metodo)) {
      return Promise.resolve(new Response(JSON.stringify({ success: false, error: 'Modo grabación: TRAMA Studio solo se muestra, no guarda ni ejecuta nada.' }), { status: 403, headers: { 'Content-Type': 'application/json' } }));
    }
    return fetchOriginal(input, init);
  };
}
