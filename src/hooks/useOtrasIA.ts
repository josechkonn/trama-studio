import { useEffect, useState } from 'react';
import type { CodexModel } from './useCodex';

export interface ProveedorIA {
  id: string; nombre: string; descripcion: string; web: string; local: boolean; conectado: boolean;
  modelos: { id: string; nombre: string; elegido: boolean }[];
}
interface Respuesta { proveedores: ProveedorIA[]; modelos: CodexModel[] }

const VACIO: Respuesta = { proveedores: [], modelos: [] };
const CAMBIO = 'trama-otras-ia';
let ultima: Respuesta = VACIO;

/** Every answer of the server brings the whole state: all the selectors on screen update with it. */
export async function pedirOtrasIA(ruta = '', init?: RequestInit) {
  const r = await fetch(`http://localhost:4949/api/proveedores-ia${ruta}`, { headers: { 'Content-Type': 'application/json' }, ...init });
  const datos = await r.json().catch(() => null);
  if (!r.ok || !datos?.success) throw new Error(datos?.error || 'No se pudo conectar con el proveedor.');
  ultima = datos;
  window.dispatchEvent(new Event(CAMBIO));
}

export function useOtrasIA() {
  const [estado, setEstado] = useState(ultima);
  useEffect(() => {
    const alCambiar = () => setEstado(ultima);
    window.addEventListener(CAMBIO, alCambiar);
    if (ultima === VACIO) pedirOtrasIA().catch(() => {});
    return () => window.removeEventListener(CAMBIO, alCambiar);
  }, []);
  return estado;
}

/** `claude-code:@openrouter/qwen/qwen4` → `qwen4`. */
export const nombreCortoModelo = (id: string) => (id.startsWith('claude-code:@') ? id.split('/').pop()! : id.replace(/^(claude-code|codex):/, ''));
