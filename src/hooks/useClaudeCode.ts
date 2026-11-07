import { useCallback, useEffect, useState } from 'react';
import type { CodexModel } from './useCodex';

export type ClaudeCodeModel = CodexModel & { resolvedModel: string | null };
export interface ClaudeLimitRow { id: string; label: string; usedPercent: number | null; resetsAt: string | null; status?: string; observedAt?: string }
export interface ClaudeCodeStatus {
  account: { email: string | null; organization: string | null; subscriptionType: string | null; authMethod: string | null; apiProvider: string | null; loginExpiresAt: string | null } | null;
  models: ClaudeCodeModel[];
  usage: { available: boolean; rows: ClaudeLimitRow[]; extra: { enabled: boolean; monthlyLimit: number | null; usedCredits: number | null; usedPercent: number | null; currency: string | null } | null } | null;
  usageError?: string | null;
  live: ClaudeLimitRow[];
  login: { authUrl: string } | null;
  loginError?: string | null;
}
export const CLAUDE_CODE_EVENT = 'trama-claude-code-updated';

export function useClaudeCode(enabled = true) {
  const [status, setStatus] = useState<ClaudeCodeStatus | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('http://localhost:4949/api/claude-code/status');
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'No se pudo conectar con Claude Code.');
      setStatus(data); setError(''); return data as ClaudeCodeStatus;
    } catch (error) { setStatus(null); setError(error instanceof Error ? error.message : 'No se pudo conectar con Claude Code.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const listener = () => { void refresh(); };
    window.addEventListener(CLAUDE_CODE_EVENT, listener);
    return () => window.removeEventListener(CLAUDE_CODE_EVENT, listener);
  }, [enabled, refresh]);
  return { status, error, loading, refresh };
}
