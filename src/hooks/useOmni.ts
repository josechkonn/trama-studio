import { useCallback, useEffect, useState } from 'react';

const API = 'http://localhost:4949';
const CAMBIO = 'trama_omni';

export interface CuentaOmni {
  id: string;
  tipo: 'flow' | 'api';
  nombre: string;
  activa: boolean;
  descansa: { motivo: 'saldo' | 'limite'; hasta: number | null } | null;
  // Flow
  /** Read in Flow once the user is in; null until then. */
  correo?: string | null;
  /** Video models Flow showed in this account; null until they are read. */
  modelos?: string[] | null;
  planNombre?: string;
  creditos?: number | null;
  saldo?: { creditos: number; renueva: number | null; leido: number } | null;
  sesion?: 'lista' | 'cerrada' | 'falta-leer';
  // API
  muestra?: string;
  quedaUsd?: number;
  presupuestoUsd?: number;
}

export interface TrabajoOmni {
  id: string;
  estado: 'en-fila' | 'generando' | 'lista' | 'error';
  paso: string | null;
  tarea: 'generar' | 'retocar';
  modelo?: string;
  archivo: string;
  segundos: number;
  coste: { creditos: number; usd: number };
  cuenta: string | null;
  error?: string;
  creado: number;
}

export interface ModeloFlow { nombre: string; detalle: string; retoca: boolean; clips: number }

export interface EstadoOmni {
  cuentas: CuentaOmni[];
  modelos: ModeloFlow[];
  ajustes: { modelo: string; preferir: 'flow' | 'api'; resolucion: string; topeCreditosVideo: number; topeUsdVideo: number };
  pausaFlow: { aviso: string; hasta: number } | null;
  total: { creditos: number; sinLeer: number; usd: number; segundos: number };
  hoy: { clips: number; creditos: number; usd: number };
  trabajos: TrabajoOmni[];
}

export type RespuestaOmni = EstadoOmni & { success: boolean; error?: string; abierta?: string; aviso?: string; conexion?: 'cerrada' | 'esperando' | 'lista' };

/** Accounts, models and balance of Google Flow. Every place that shows them is refreshed when any of them changes something. */
export function useOmni() {
  const [estado, setEstado] = useState<EstadoOmni | null>(null);

  useEffect(() => {
    const recibir = (e: Event) => setEstado((e as CustomEvent<EstadoOmni>).detail);
    window.addEventListener(CAMBIO, recibir);
    return () => window.removeEventListener(CAMBIO, recibir);
  }, []);

  const pedir = useCallback(async (ruta = '', init?: { method?: string; body?: unknown }): Promise<RespuestaOmni> => {
    try {
      const r = await fetch(`${API}/api/omni${ruta}`, {
        method: init?.method || (init?.body ? 'POST' : 'GET'),
        ...(init?.body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(init.body) } : {})
      });
      const d = await r.json();
      if (d.cuentas) window.dispatchEvent(new CustomEvent(CAMBIO, { detail: d }));
      return d;
    } catch {
      return { success: false, error: 'El servidor de TRAMA no respondió.' } as RespuestaOmni;
    }
  }, []);

  const trabajando = Boolean(estado?.trabajos.some(t => t.estado === 'generando' || t.estado === 'en-fila'));
  useEffect(() => {
    void pedir();
    const id = window.setInterval(() => { if (!document.hidden) void pedir(); }, trabajando ? 8000 : 60000);
    return () => window.clearInterval(id);
  }, [pedir, trabajando]);

  return { estado, pedir, trabajando };
}
