import { useEffect, useState } from 'react';
import { FEATURE_FLAGS } from '../featureFlags';

export type Red = 'tiktok' | 'instagram';
export const NOMBRES_RED: Record<Red, string> = { tiktok: 'TikTok', instagram: 'Instagram' };
/** The networks the app offers now. */
export const REDES = (Object.keys(NOMBRES_RED) as Red[]).filter((r) => r !== 'instagram' || FEATURE_FLAGS.instagram);
export interface Publicacion {
  id: string; proyecto: string; titulo: string; video: string; texto: string; red: Red; cuando: string;
  publicada: string | null; estado: 'pendiente' | 'toca' | 'publicada';
}
export interface ResultadoPreparar { estado: 'lista' | 'parcial' | 'sesion' | 'tarde'; mensaje: string }

const CAMBIO = 'trama-publicaciones';
let ultimas: Publicacion[] = [];

/** Every answer brings the whole calendar: the card and the notice stay in step. */
export async function pedirPublicar<T = object>(ruta = '', metodo = 'GET', cuerpo?: object): Promise<T> {
  const r = await fetch(`http://localhost:4949/api/publicar${ruta}`, {
    method: metodo, headers: { 'Content-Type': 'application/json' }, body: cuerpo && JSON.stringify(cuerpo)
  });
  const datos = await r.json().catch(() => null);
  if (!r.ok || !datos?.success) throw new Error(datos?.error || 'TRAMA no pudo completar la acción. Vuelve a intentarlo.');
  ultimas = datos.publicaciones.filter((p: Publicacion) => REDES.includes(p.red));
  window.dispatchEvent(new Event(CAMBIO));
  return datos;
}

export function usePublicaciones() {
  const [lista, setLista] = useState(ultimas);
  useEffect(() => {
    const alCambiar = () => setLista(ultimas);
    window.addEventListener(CAMBIO, alCambiar);
    pedirPublicar().catch(() => {});
    return () => window.removeEventListener(CAMBIO, alCambiar);
  }, []);
  return lista;
}

export const fechaCorta = (iso: string) => new Date(iso).toLocaleString('es', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
