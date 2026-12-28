import { useCallback, useEffect, useState } from 'react';
import type { EstiloCatalogo } from './types';

export const API_ESTUDIO = 'http://localhost:4949';
let guardado: EstiloCatalogo[] = [];
const oyentes = new Set<(l: EstiloCatalogo[]) => void>();

/** Reads the catalogue again; every screen that shows styles is updated. */
export async function recargarCatalogo(): Promise<EstiloCatalogo[]> {
  const d = await fetch(`${API_ESTUDIO}/api/estilos/catalogo`).then((r) => r.json());
  if (d?.success) {
    guardado = d.estilos || [];
    oyentes.forEach((f) => f(guardado));
  }
  return guardado;
}

export function useCatalogoEstilos() {
  const [catalogo, setCatalogo] = useState(guardado);
  useEffect(() => {
    oyentes.add(setCatalogo);
    recargarCatalogo().catch(() => {});
    return () => { oyentes.delete(setCatalogo); };
  }, []);
  return { catalogo, recargar: useCallback(() => recargarCatalogo().catch(() => guardado), []) };
}
