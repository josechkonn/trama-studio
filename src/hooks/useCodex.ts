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
export function useCodex(enabled = true) {
  const [status, setStatus] = useState<CodexStatus | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('http://localhost:4949/api/codex/status');
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'No se pudo conectar con Codex.');
      setStatus(data); setError(''); return data as CodexStatus;
    } catch (error) { setStatus(null); setError(error instanceof Error ? error.message : 'No se pudo conectar con Codex.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const listener = () => { void refresh(); };
    window.addEventListener('focal-codex-updated', listener);
    return () => window.removeEventListener('focal-codex-updated', listener);
  }, [enabled, refresh]);
  return { status, error, loading, refresh };
}
