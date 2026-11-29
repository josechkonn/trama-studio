import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useCodex, effortLabel } from '../hooks/useCodex';
import { SkeletonCuenta } from './SkeletonCuenta';

export function CodexSettings({
  selectedModel,
  setSelectedModel,
  darkMode = true
}: {
  selectedModel: string;
  setSelectedModel: (model: string) => void;
  darkMode?: boolean;
}) {
  const { status, error, loading, refresh, listo } = useCodex();
  const [loginUrl, setLoginUrl] = useState('');
  const [actionError, setActionError] = useState('');
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    if (!loginUrl) return;
    const timer = window.setInterval(async () => {
      const current = await refresh();
      if (current && !current.login) {
        setLoginUrl('');
        if (current.account) window.dispatchEvent(new Event('trama-codex-updated'));
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [loginUrl, refresh]);

  const login = async () => {
    setConnecting(true);
    setActionError('');
    try {
      const response = await fetch('http://localhost:4949/api/codex/login', { method: 'POST' });
      const data = await response.json();
      if (!response.ok || !data.login?.authUrl) throw new Error(data.error || 'No se pudo iniciar sesión.');
      setLoginUrl(data.login.authUrl);
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Error al conectar');
    } finally {
      setConnecting(false);
    }
  };

  const cardCls = darkMode
    ? 'rounded-xl border border-dark-border-subtle bg-dark-card'
    : 'rounded-xl border border-light-border bg-light-card';
  const mutedCls = darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]';
  const faintCls = darkMode ? 'text-[#63636E]' : 'text-[#8A8A94]';
  const ghostCls = darkMode
    ? 'px-3 h-8 rounded-control text-[13px] font-medium bg-dark-elevated hover:border-dark-border-strong border border-dark-border text-[#F4F1EC] disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors'
    : 'px-3 h-8 rounded-control text-[13px] font-medium bg-light-elevated hover:border-light-border-strong border border-light-border text-[#141417] disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors';
  const primaryCls = darkMode
    ? 'px-3 h-8 rounded-control text-[13px] font-medium bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] border border-white/10 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors'
    : 'px-3 h-8 rounded-control text-[13px] font-medium bg-trama-600 hover:bg-trama-700 text-white border border-black/10 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors';

  const buckets = status?.limits?.rateLimitsByLimitId;
  const limits = buckets && Object.keys(buckets).length
    ? Object.values(buckets)
    : status?.limits?.rateLimits
      ? [status.limits.rateLimits]
      : [];

  if (!listo) {
    return (
      <section className="space-y-4">
        <p className={`text-[13px] ${mutedCls}`}>Opcional si ya tienes otra IA conectada.</p>
        <SkeletonCuenta etiqueta="Consultando cuenta de ChatGPT…" />
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <p className={`text-[13px] ${mutedCls}`}>
        Usa tu suscripción de ChatGPT. Opcional si ya tienes otra IA conectada.
      </p>

      <div className={`${cardCls} p-4 space-y-3`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[13px] font-semibold truncate">
                {status?.account?.email || (status?.account ? 'Cuenta de ChatGPT' : 'Sin conectar')}
              </span>
              <span className={`inline-flex items-center gap-1.5 text-xs ${status?.account ? 'text-emerald-500' : mutedCls}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${status?.account ? 'bg-emerald-500' : 'bg-zinc-500'}`} />
                {status?.account ? 'Conectada' : 'Opcional'}
              </span>
            </div>
            {status?.account && (
              <p className={`text-xs mt-0.5 ${mutedCls}`}>
                Plan {status.account.planType}{status.account.workspaceName ? ` · ${status.account.workspaceName}` : ''}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              disabled={loading || connecting}
              onClick={() => { void refresh(); window.dispatchEvent(new Event('trama-codex-updated')); }}
              title="Actualizar"
              aria-label="Actualizar cuenta"
              className={ghostCls}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button type="button" disabled={connecting || !!loginUrl} onClick={login} className={primaryCls}>
              {connecting ? 'Conectando…' : status?.account ? 'Cambiar cuenta' : 'Conectar ChatGPT'}
            </button>
          </div>
        </div>

        {loginUrl && (
          <div className={`pt-2 border-t ${darkMode ? 'border-white/[0.06]' : 'border-black/[0.07]'} flex flex-wrap items-center gap-3 text-xs`}>
            <a href={loginUrl} target="_blank" rel="noreferrer" className="text-trama-400 underline font-medium">
              Abrir inicio de sesión
            </a>
            <span className={mutedCls}>Completa el acceso en el navegador.</span>
            <button
              type="button"
              className={`ml-auto underline ${mutedCls}`}
              onClick={async () => {
                try {
                  const response = await fetch('http://localhost:4949/api/codex/login/cancel', { method: 'POST' });
                  if (!response.ok) throw new Error('No se pudo cancelar.');
                  setLoginUrl('');
                  await refresh();
                } catch (err) {
                  setActionError(String(err));
                }
              }}
            >
              Cancelar
            </button>
          </div>
        )}

        {(actionError || status?.loginError || (status?.account && (error || status?.message))) && (
          <p role="alert" className="text-xs text-rose-400">
            {actionError || status?.loginError || error || status?.message}
          </p>
        )}
      </div>

      {status?.account && (
        <>
          {limits.length > 0 && (
            <div className="space-y-2">
              <h3 className={`text-xs font-medium px-1 ${mutedCls}`}>Consumo</h3>
              <div className={`${cardCls} divide-y ${darkMode ? 'divide-white/[0.06]' : 'divide-black/[0.07]'}`}>
                {limits.map((limit, index) => (
                  <div key={limit.limitId || index} className="p-4 space-y-2.5">
                    <p className="text-[13px] font-medium">{limit.limitName || limit.limitId || 'Codex'}</p>
                    {(['primary', 'secondary'] as const).map(key => {
                      const value = limit[key];
                      if (!value || !Number.isFinite(value.usedPercent)) return null;
                      const used = Math.min(100, Math.max(0, value.usedPercent));
                      return (
                        <div key={key} className="space-y-1">
                          <div className="flex justify-between text-xs gap-3 tabular-nums">
                            <span className={mutedCls}>{value.windowDurationMins ? `${value.windowDurationMins / 60} h` : 'Ventana'}</span>
                            <span>{used}% usado</span>
                          </div>
                          <div className={`h-1.5 rounded-full overflow-hidden ${darkMode ? 'bg-white/10' : 'bg-black/10'}`}>
                            <div className="h-full bg-trama-500 rounded-full" style={{ width: `${used}%` }} />
                          </div>
                          {value.resetsAt && (
                            <p className={`text-[11px] tabular-nums ${faintCls}`}>
                              Reinicia: {new Date(value.resetsAt * 1000).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <h3 className={`text-xs font-medium px-1 ${mutedCls}`}>Modelo</h3>
            <div className={`${cardCls} divide-y ${darkMode ? 'divide-white/[0.06]' : 'divide-black/[0.07]'}`}>
              {status.models.map(model => {
                const active = selectedModel === model.id;
                return (
                  <button
                    key={model.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => { setSelectedModel(model.id); window.dispatchEvent(new Event('trama-codex-updated')); }}
                    className={`w-full text-left px-4 py-2.5 flex items-center gap-3 transition-colors ${
                      active
                        ? (darkMode ? 'bg-trama-500/10' : 'bg-trama-600/10')
                        : (darkMode ? 'hover:bg-white/[0.03]' : 'hover:bg-black/[0.02]')
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full flex-shrink-0 ${active ? 'bg-trama-500' : (darkMode ? 'bg-white/15' : 'bg-black/15')}`} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium truncate">{model.name}</div>
                      {model.description && <p className={`text-xs truncate ${mutedCls}`}>{model.description}</p>}
                    </div>
                    {model.efforts.length > 0 && (
                      <span className={`text-[11px] flex-shrink-0 ${faintCls}`}>
                        {model.efforts.map(o => effortLabel(o.id)).join(' · ')}
                      </span>
                    )}
                  </button>
                );
              })}
              {!status.models.length && (
                <p className={`px-4 py-3 text-xs ${mutedCls}`}>Sin modelos cargados. Pulsa actualizar.</p>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
