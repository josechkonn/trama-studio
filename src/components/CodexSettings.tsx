import React, { useEffect, useState } from 'react';
import { useCodex, effortLabel } from '../hooks/useCodex';
import { SkeletonCuenta } from './SkeletonCuenta';

export function CodexSettings({ selectedModel, setSelectedModel }: { selectedModel: string; setSelectedModel: (model: string) => void }) {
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
    setConnecting(true); setActionError('');
    try {
      const response = await fetch('http://localhost:4949/api/codex/login', { method: 'POST' });
      const data = await response.json();
      if (!response.ok || !data.login?.authUrl) throw new Error(data.error || 'No se pudo iniciar sesión.');
      setLoginUrl(data.login.authUrl);
      await refresh();
    } catch (error) { setActionError(error instanceof Error ? error.message : 'Error al conectar'); }
    finally { setConnecting(false); }
  };
  const buckets = status?.limits?.rateLimitsByLimitId;
  const limits = buckets && Object.keys(buckets).length ? Object.values(buckets) : status?.limits?.rateLimits ? [status.limits.rateLimits] : [];
  if (!listo) return <section className="space-y-5">
    <p className="text-[13px] text-slate-400">Usa tu plan de ChatGPT con los modelos que Codex ofrece a tu cuenta.</p>
    <SkeletonCuenta etiqueta="Consultando tu cuenta de ChatGPT…" />
  </section>;
  return <section className="space-y-5">
    <p className="text-[13px] text-slate-400">Usa tu plan de ChatGPT con los modelos que Codex ofrece a tu cuenta.</p>
    <div className="rounded-xl border border-slate-600/40 p-4 space-y-3">
      <p className="font-semibold">{status?.account?.email || (status?.account ? 'Cuenta de ChatGPT conectada' : 'Conecta tu cuenta')}</p>
      {status?.account && <p className="text-sm">Plan: <strong>{status.account.planType}</strong>{status.account.workspaceName && ` · ${status.account.workspaceName}`}</p>}
      <p className="text-xs text-slate-400">Se comparte la sesión local de Codex. Cambiar de cuenta aquí también cambia esa sesión. El plan y los modelos los informa OpenAI.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={loading || connecting} onClick={() => { void refresh(); window.dispatchEvent(new Event('trama-codex-updated')); }} className="px-3 py-2 rounded-lg border border-slate-600 disabled:opacity-50">{loading ? 'Consultando…' : 'Actualizar cuenta y límites'}</button>
        <button type="button" disabled={connecting || !!loginUrl} onClick={login} className="px-3 py-2 rounded-lg bg-trama-500 text-[#F4F1EC] font-semibold disabled:opacity-50">{connecting ? 'Conectando…' : status?.account ? 'Cambiar cuenta' : 'Iniciar sesión con ChatGPT'}</button>
      </div>
      {loginUrl && <div className="space-y-2">
        <a href={loginUrl} target="_blank" rel="noreferrer" className="text-amber-500 underline">Abrir inicio de sesión de ChatGPT</a>
        <p className="text-xs text-slate-400">Completa el acceso en el navegador. Esta pantalla se actualizará al terminar.</p>
        <button type="button" className="text-sm underline" onClick={async () => {
          try { const response = await fetch('http://localhost:4949/api/codex/login/cancel', { method: 'POST' }); if (!response.ok) throw new Error('No se pudo cancelar el acceso.'); setLoginUrl(''); await refresh(); }
          catch (error) { setActionError(String(error)); }
        }}>Cancelar acceso</button>
      </div>}
      {(error || actionError || status?.loginError || status?.message) && <p role="alert" className="text-sm text-amber-500">{error || actionError || status?.loginError || status?.message}</p>}
    </div>
    {status?.account && <>
      <div className="space-y-3">
        <h4 className="font-semibold">Consumo del plan</h4>
        {limits.map((limit, index) => <div key={limit.limitId || index} className="rounded-xl border border-slate-600/40 p-4 space-y-3">
          <p className="text-sm font-semibold">{limit.limitName || limit.limitId || 'Codex'}</p>
          {(['primary', 'secondary'] as const).map(key => {
            const value = limit[key];
            if (!value || !Number.isFinite(value.usedPercent)) return null;
            const used = Math.min(100, Math.max(0, value.usedPercent));
            return <div key={key} className="space-y-1">
              <div className="flex justify-between text-xs gap-3"><span>{value.windowDurationMins ? `${value.windowDurationMins / 60} h` : 'Ventana de uso'}</span><span>{used}% usado · {Math.round((100 - used) * 10) / 10}% disponible</span></div>
              <progress className="w-full h-2 accent-amber-500" max={100} value={used} aria-label={`Consumo ${limit.limitName || 'Codex'} ${key}`} />
              <p className="text-xs text-slate-400">{value.resetsAt ? `Se restablece: ${new Date(value.resetsAt * 1000).toLocaleString()}` : 'Fecha de reinicio no informada'}</p>
            </div>;
          })}
          {!limit.primary && !limit.secondary && <p className="text-xs text-slate-400">Sin porcentajes informados para este límite.</p>}
        </div>)}
        {!limits.length && <p className="text-sm text-slate-400">{status.limitsError || 'OpenAI no ha informado límites para esta cuenta.'}</p>}
        <p className="text-xs text-slate-400">La cuota corresponde al uso de Codex de tu cuenta, también fuera de TRAMA. Los tokens de cada generación se muestran en el chat.</p>
      </div>
      <div className="space-y-2">
        <h4 className="font-semibold">Modelo para generar</h4>
        <p className="text-xs text-slate-400">Catálogo devuelto por Codex. El acceso puede variar con tu cuenta y la disponibilidad del servicio.</p>
        {status.models.map(model => <button key={model.id} type="button" aria-pressed={selectedModel === model.id} onClick={() => { setSelectedModel(model.id); window.dispatchEvent(new Event('trama-codex-updated')); }} className={`w-full text-left rounded-xl border p-3 ${selectedModel === model.id ? 'border-amber-500 bg-amber-500/10' : 'border-slate-600/40 hover:border-amber-500/60'}`}>
          <div className="font-semibold">{model.name}{selectedModel === model.id ? ' · Seleccionado' : ''}</div>
          <p className="text-xs text-slate-400 mt-1">{model.description}</p>
          <p className="text-xs mt-2">Razonamiento: {model.efforts.map(option => effortLabel(option.id)).join(' · ') || 'Predeterminado del modelo'}</p>
        </button>)}
        {!status.models.length && <p className="text-sm text-slate-400">No se han recibido modelos. Actualiza la cuenta para intentarlo de nuevo.</p>}
      </div>
    </>}
  </section>;
}
