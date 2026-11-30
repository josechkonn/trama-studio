import { useCallback, useEffect, useState } from 'react';
export interface CodexModel {
  id: string; model: string; name: string; description: string; isDefault: boolean;
  defaultEffort: string; efforts: { id: string; description: string }[];
}
interface LimitWindow { usedPercent: number; windowDurationMins: number; resetsAt: number | null }
export interface CodexLimit { limitId?: string; limitName?: string; primary?: LimitWindow; secondary?: LimitWindow }
export interface CodexStatus {
  account: { type: string; email: string | null; planType: string; workspaceName?: string } | null;
  models: CodexModel[];
  limits: { rateLimits?: CodexLimit; rateLimitsByLimitId?: Record<string, CodexLimit> } | null;
  limitsError?: string; message?: string; loginError?: string;
  login?: { authUrl: string; loginId: string };
}
export const effortLabel = (value: string) => ({ none: 'Sin razonamiento', minimal: 'Mínimo', low: 'Bajo', medium: 'Medio', high: 'Alto', xhigh: 'Muy alto', max: 'Máximo', ultra: 'Ultra' }[value] || value);
// La última respuesta, para que al volver a abrir el panel se vea la cuenta al instante mientras se actualiza.
let ultimo: CodexStatus | null = null;

export function useCodex(enabled = true) {
  const [status, setStatus] = useState<CodexStatus | null>(() => ultimo);
  const [error, setError] = useState('');
  // Si ya llegó alguna respuesta (con éxito o con error): antes de eso, el panel muestra el skeleton.
  const [listo, setListo] = useState(() => ultimo !== null);
  const [loading, setLoading] = useState(false);
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('http://localhost:4949/api/codex/status');
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'No se pudo conectar con Codex.');
      ultimo = data; setStatus(data); setError(''); return data as CodexStatus;
    } catch (error) { setStatus(null); setError(error instanceof Error ? error.message : 'No se pudo conectar con Codex.'); }
    finally { setLoading(false); setListo(true); }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const listener = () => { void refresh(); };
    window.addEventListener('trama-codex-updated', listener);
    return () => window.removeEventListener('trama-codex-updated', listener);
  }, [enabled, refresh]);
  return { status, error, loading, refresh, listo };
}

export interface AntigravityStatus {
  activa: string | null;
  models: CodexModel[];
  tier: { id: string; name: string; upgradeUri?: string } | null;
}
let ultimoAgy: AntigravityStatus | null = null;
let reintentoAgy = 0;
export function useAntigravity(enabled = true) {
  const [status, setStatus] = useState<AntigravityStatus | null>(() => ultimoAgy);
  const refresh = useCallback(async (force = false) => {
    try {
      const response = await fetch(`http://localhost:4949/api/antigravity/cuentas${force ? '?refresh=1' : ''}`);
      const data = await response.json();
      if (response.ok && data.success) {
        ultimoAgy = { activa: data.activa || null, models: data.models || [], tier: data.tier || null };
        setStatus(ultimoAgy);
        // The server is re-reading the plan's models in the background: ask again shortly for the fresh list.
        if (data.actualizando && !force) {
          window.clearTimeout(reintentoAgy);
          reintentoAgy = window.setTimeout(() => { void refresh(); }, 6000);
        }
      }
    } catch {}
  }, []);
  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const listener = () => { void refresh(); };
    window.addEventListener('trama-antigravity-updated', listener);
    return () => window.removeEventListener('trama-antigravity-updated', listener);
  }, [enabled, refresh]);
  return { status, refresh };
}
