import { useCallback, useEffect, useRef, useState } from 'react';
import { API_ESTUDIO, recargarCatalogo } from './useCatalogoEstilos';

export interface PropuestaEstilo {
  nombre: string; descripcion: string; categoria: string; palabrasClave: string[];
  identidad: { fondo?: string; texto?: string; acento?: string; tipografia?: string };
  scripts: string[]; skills: string[]; mcps: { id: string; externo: boolean }[]; reglas: string[]; recursos: string[];
}
export interface TrabajoEstilo {
  id: string; tipo: 'guardar' | 'probar'; clave: string;
  fase: 'trabajando' | 'propuesta' | 'guardando' | 'listo' | 'error' | 'cancelado';
  actividad?: string; propuesta?: PropuestaEstilo; avisos?: string[]; error?: string;
  resultado?: { ref: string; nombre: string; version?: string; pasa?: boolean; motivo?: string };
}

export async function pedirEstilos(ruta: string, method = 'GET', body?: unknown) {
  const d = await fetch(`${API_ESTUDIO}/api/estilos${ruta}`, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }).then((r) => r.json());
  if (!d.success) throw new Error(d.error || 'No se pudo completar.');
  return d;
}

/** The AI's long jobs about styles. They live in the server, so closing a dialog or changing project does not stop them. */
export function useTrabajosEstilo() {
  const [trabajos, setTrabajos] = useState<TrabajoEstilo[]>([]);
  const previos = useRef('');
  const mirar = useCallback(async () => {
    const lista: TrabajoEstilo[] = (await pedirEstilos('/trabajos')).trabajos;
    const terminados = lista.filter((t) => t.fase === 'listo').map((t) => t.id).join();
    if (terminados !== previos.current) { previos.current = terminados; recargarCatalogo().catch(() => {}); }
    setTrabajos(lista);
  }, []);
  const vivo = trabajos.some((t) => t.fase === 'trabajando' || t.fase === 'guardando');
  useEffect(() => {
    mirar().catch(() => {});
    if (!vivo) return;
    const reloj = setInterval(() => mirar().catch(() => {}), 2000);
    return () => clearInterval(reloj);
  }, [vivo, mirar]);
  const de = (clave: string) => trabajos.filter((t) => t.clave === clave && t.fase !== 'cancelado').at(-1);
  return { trabajos, de, mirar };
}
