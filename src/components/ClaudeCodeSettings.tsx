import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { effortLabel } from '../hooks/useCodex';
import { useClaudeCode, CLAUDE_CODE_EVENT, type ClaudeLimitRow, type ClaudeVersion } from '../hooks/useClaudeCode';
import { SkeletonCuenta } from './SkeletonCuenta';

const API = 'http://localhost:4949';
const PLAN_NAMES: Record<string, string> = { pro: 'Pro', max: 'Max', team: 'Team', enterprise: 'Enterprise' };

const post = async (path: string, body?: unknown) => {
  const response = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json();
  if (!response.ok || !data.success) throw new Error(data.error || 'Claude Code no respondió.');
  return data;
};
const notify = () => window.dispatchEvent(new Event(CLAUDE_CODE_EVENT));

const textoVersion = (v: ClaudeVersion) => {
  if (v.fase === 'buscando') return 'Buscando una versión nueva…';
  if (v.fase === 'descargando') return `Descargando la versión ${v.ultima}${v.progreso === null ? '…' : ` · ${v.progreso} %`}`;
  if (v.fase === 'instalando') return `Comprobando la versión ${v.ultima}…`;
  if (v.error) return v.error;
  if (v.fijado) return 'Usas tu propio Claude Code; TRAMA no lo actualiza.';
  if (v.requiereTrama) return 'Hay un Claude Code más nuevo que necesita una versión nueva de TRAMA Studio.';
  if (v.hayNueva) return `Versión ${v.ultima} disponible.`;
  return 'Se actualiza solo una vez al día para traer los modelos nuevos.';
};

/** Versión de Claude Code: se actualiza sola; el botón la busca e instala en el momento. */
function VersionClaude({ inicial, cardCls, mutedCls, ghostCls, alCambiar }: { inicial: ClaudeVersion; cardCls: string; mutedCls: string; ghostCls: string; alCambiar: () => void }) {
  const [v, setV] = useState(inicial);
  const [aviso, setAviso] = useState('');
  useEffect(() => { setV(inicial); }, [inicial]);
  useEffect(() => {
    if (!v.fase) return;
    const timer = window.setInterval(async () => {
      try {
        const data = await (await fetch(`${API}/api/claude-code/version`)).json();
        if (!data.success) return;
        setV(data.version);
        if (!data.version.fase) {
          if (data.version.version !== v.version) { setAviso('Actualizado. Los modelos ya son los de esta versión.'); alCambiar(); }
          else if (!data.version.error && !data.version.requiereTrama) setAviso('Ya tienes la última versión.');
        }
      } catch { /* the next poll retries */ }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [v.fase, v.version, alCambiar]);
  const actualizar = async () => {
    setAviso('');
    try { setV((await post('/api/claude-code/update')).version); }
    catch (err) { setAviso(err instanceof Error ? err.message : 'No se pudo actualizar Claude Code.'); }
  };
  return (
    <div className={`${cardCls} p-4 flex items-center justify-between gap-3`}>
      <div className="min-w-0">
        <p className="text-[13px] font-semibold tabular-nums">Motor de Claude{v.version ? ` ${v.version}` : ''}</p>
        <p role="status" className={`text-xs mt-0.5 ${v.error && !v.fase ? 'text-rose-400' : mutedCls}`}>{!v.fase && !v.error && aviso ? aviso : textoVersion(v)}</p>
      </div>
      {!v.fijado && (
        <button type="button" disabled={!!v.fase} onClick={() => void actualizar()} className={`${ghostCls} flex-shrink-0`}>
          {v.fase ? 'Actualizando…' : v.hayNueva ? 'Actualizar ahora' : 'Buscar actualización'}
        </button>
      )}
    </div>
  );
}

function LimitBar({ row, darkMode }: { row: ClaudeLimitRow; darkMode: boolean }) {
  if (row.usedPercent === null || !Number.isFinite(row.usedPercent)) return null;
  const used = Math.min(100, Math.max(0, Math.round(row.usedPercent * 10) / 10));
  const mutedCls = darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]';
  const faintCls = darkMode ? 'text-[#63636E]' : 'text-[#8A8A94]';
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs gap-3 tabular-nums">
        <span className={mutedCls}>{row.label}</span>
        <span>{used}% usado</span>
      </div>
      <div className={`h-1.5 rounded-full overflow-hidden ${darkMode ? 'bg-white/10' : 'bg-black/10'}`}>
        <div className="h-full bg-trama-500 rounded-full" style={{ width: `${used}%` }} />
      </div>
      {row.resetsAt && (
        <p className={`text-[11px] tabular-nums ${faintCls}`}>
          Reinicia: {new Date(row.resetsAt).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
        </p>
      )}
    </div>
  );
}

export function ClaudeCodeSettings({
  selectedModel,
  setSelectedModel,
  darkMode = true
}: {
  selectedModel: string;
  setSelectedModel: (model: string) => void;
  darkMode?: boolean;
}) {
  const { status, error, loading, refresh, listo } = useClaudeCode();
  const [code, setCode] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const pendingLogin = status?.login?.authUrl;

  useEffect(() => {
    if (!pendingLogin) return;
    const timer = window.setInterval(async () => {
      const current = await refresh();
      if (current?.account) notify();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [pendingLogin, refresh]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setActionError('');
    try {
      await fn();
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Error de Claude Code');
    } finally {
      setBusy(false);
    }
  };

  const cardCls = darkMode
    ? 'rounded-xl border border-dark-border-subtle bg-dark-card'
    : 'rounded-xl border border-light-border bg-light-card';
  const mutedCls = darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]';
  const faintCls = darkMode ? 'text-[#63636E]' : 'text-[#8A8A94]';
  const inputCls = darkMode
    ? 'flex-1 h-8 rounded-control border border-dark-border bg-dark-base text-[#F4F1EC] px-2.5 text-[13px] font-mono outline-none focus:border-trama-400'
    : 'flex-1 h-8 rounded-control border border-light-border bg-light-card text-[#141417] px-2.5 text-[13px] font-mono outline-none focus:border-trama-600';
  const ghostCls = darkMode
    ? 'px-3 h-8 rounded-control text-[13px] font-medium bg-dark-elevated hover:border-dark-border-strong border border-dark-border text-[#F4F1EC] disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors'
    : 'px-3 h-8 rounded-control text-[13px] font-medium bg-light-elevated hover:border-light-border-strong border border-light-border text-[#141417] disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors';
  const primaryCls = darkMode
    ? 'px-3 h-8 rounded-control text-[13px] font-medium bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] border border-white/10 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors'
    : 'px-3 h-8 rounded-control text-[13px] font-medium bg-trama-600 hover:bg-trama-700 text-white border border-black/10 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors';

  const plan = status?.account?.subscriptionType;
  const usage = status?.usage;

  if (!listo) {
    return (
      <section className="space-y-4">
        <p className={`text-[13px] ${mutedCls}`}>Opcional si ya tienes otra IA conectada.</p>
        <SkeletonCuenta etiqueta="Consultando cuenta de Claude…" />
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <p className={`text-[13px] ${mutedCls}`}>
        Usa tu suscripción de Claude. Opcional si ya tienes otra IA conectada.
      </p>

      <div className={`${cardCls} p-4 space-y-3`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[13px] font-semibold truncate">
                {status?.account?.email || (status?.account ? 'Cuenta de Claude' : 'Sin conectar')}
              </span>
              <span className={`inline-flex items-center gap-1.5 text-xs ${status?.account ? 'text-emerald-500' : mutedCls}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${status?.account ? 'bg-emerald-500' : 'bg-zinc-500'}`} />
                {status?.account ? 'Conectada' : 'Opcional'}
              </span>
            </div>
            {status?.account && (
              <p className={`text-xs mt-0.5 ${mutedCls}`}>
                {plan ? `Plan ${PLAN_NAMES[plan] || plan}` : 'Plan activo'}
                {status.account.organization ? ` · ${status.account.organization}` : ''}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              disabled={loading || busy}
              onClick={() => { void refresh(); notify(); }}
              title="Actualizar"
              aria-label="Actualizar cuenta"
              className={ghostCls}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button type="button" disabled={busy || !!pendingLogin} onClick={() => act(() => post('/api/claude-code/login'))} className={primaryCls}>
              {busy && !pendingLogin ? 'Conectando…' : status?.account ? 'Cambiar cuenta' : 'Conectar Claude'}
            </button>
          </div>
        </div>

        {pendingLogin && (
          <div className={`pt-2 border-t ${darkMode ? 'border-white/[0.06]' : 'border-black/[0.07]'} space-y-2`}>
            <div className="flex items-center gap-3 text-xs">
              <a href={pendingLogin} target="_blank" rel="noreferrer" className="text-trama-400 underline font-medium">
                Abrir inicio de sesión
              </a>
              <button type="button" className={`ml-auto underline ${mutedCls}`} onClick={() => act(() => post('/api/claude-code/login/cancel'))}>
                Cancelar
              </button>
            </div>
            <form
              className="flex gap-2"
              onSubmit={event => {
                event.preventDefault();
                void act(() => post('/api/claude-code/login/code', { code })).then(() => setCode(''));
              }}
            >
              <input value={code} onChange={event => setCode(event.target.value)} placeholder="Pega el código si aparece" className={inputCls} />
              <button type="submit" disabled={busy || !code.trim()} className={ghostCls}>Enviar</button>
            </form>
          </div>
        )}

        {(error || actionError || status?.loginError) && (
          <p role="alert" className="text-xs text-rose-400">
            {error || actionError || status?.loginError}
          </p>
        )}
      </div>

      {status?.version && <VersionClaude inicial={status.version} cardCls={cardCls} mutedCls={mutedCls} ghostCls={ghostCls} alCambiar={notify} />}

      {status?.account && (
        <>
          {usage?.rows && usage.rows.length > 0 && (
            <div className="space-y-2">
              <h3 className={`text-xs font-medium px-1 ${mutedCls}`}>Consumo</h3>
              <div className={`${cardCls} p-4 space-y-3`}>
                {usage.rows.map(row => <LimitBar key={row.id} row={row} darkMode={darkMode} />)}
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
                    onClick={() => { setSelectedModel(model.id); notify(); }}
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
