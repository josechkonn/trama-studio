import { useCallback, useEffect, useState } from 'react';
import type { CodexModel } from './useCodex';

export type ClaudeCodeModel = CodexModel & { resolvedModel: string | null };
export interface ClaudeLimitRow { id: string; label: string; usedPercent: number | null; resetsAt: string | null; status?: string; observedAt?: string }
export interface ClaudeVersion {
  version: string | null; ultima: string | null; revisadoEn: string | null; error: string | null;
  fase: 'buscando' | 'descargando' | 'instalando' | null; progreso: number | null; hayNueva: boolean; requiereTrama: boolean; fijado: boolean;
}
export interface ClaudeCodeStatus {
  version?: ClaudeVersion;
  account: { email: string | null; organization: string | null; subscriptionType: string | null; authMethod: string | null; apiProvider: string | null; loginExpiresAt: string | null } | null;
  models: ClaudeCodeModel[];
  usage: { available: boolean; rows: ClaudeLimitRow[]; extra: { enabled: boolean; monthlyLimit: number | null; usedCredits: number | null; usedPercent: number | null; currency: string | null } | null } | null;
  usageError?: string | null;
  live: ClaudeLimitRow[];
  login: { authUrl: string } | null;
  loginError?: string | null;
}
export const CLAUDE_CODE_EVENT = 'trama-claude-code-updated';

// La última respuesta, para que al volver a abrir el panel se vea la cuenta al instante mientras se actualiza.
let ultimo: ClaudeCodeStatus | null = null;

export function useClaudeCode(enabled = true) {
  const [status, setStatus] = useState<ClaudeCodeStatus | null>(() => ultimo);
  const [error, setError] = useState('');
  // Si ya llegó alguna respuesta (con éxito o con error): antes de eso, el panel muestra el skeleton.
  const [listo, setListo] = useState(() => ultimo !== null);
  const [loading, setLoading] = useState(false);
  // The server answers from its cache; an explicit refresh (button, login finished) asks it to read the account again.
  const refresh = useCallback(async (forzar: unknown = false) => {
    setLoading(true);
    try {
      const response = await fetch(`http://localhost:4949/api/claude-code/status${forzar === true ? '?refresh=1' : ''}`);
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'No se pudo conectar con Claude Code.');
      ultimo = data; setStatus(data); setError(''); return data as ClaudeCodeStatus;
    } catch (error) { setStatus(null); setError(error instanceof Error ? error.message : 'No se pudo conectar con Claude Code.'); }
    finally { setLoading(false); setListo(true); }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const listener = () => { void refresh(true); };
    window.addEventListener(CLAUDE_CODE_EVENT, listener);
    return () => window.removeEventListener(CLAUDE_CODE_EVENT, listener);
  }, [enabled, refresh]);
  return { status, error, loading, refresh, listo };
}
