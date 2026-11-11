import React, { useEffect, useState } from 'react';
import { effortLabel } from '../hooks/useCodex';
import { useClaudeCode, CLAUDE_CODE_EVENT, type ClaudeLimitRow } from '../hooks/useClaudeCode';
import { SkeletonCuenta } from './SkeletonCuenta';

const API = 'http://localhost:4949';
const PLAN_NAMES: Record<string, string> = { pro: 'Pro', max: 'Max', team: 'Team', enterprise: 'Enterprise' };
const post = async (path: string, body?: unknown) => {
  const response = await fetch(`${API}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json();
  if (!response.ok || !data.success) throw new Error(data.error || 'Claude Code no respondió.');
  return data;
};
const notify = () => window.dispatchEvent(new Event(CLAUDE_CODE_EVENT));

function LimitBar({ row }: { row: ClaudeLimitRow }) {
  if (row.usedPercent === null || !Number.isFinite(row.usedPercent)) return null;
  const used = Math.min(100, Math.max(0, Math.round(row.usedPercent * 10) / 10));
  return <div className="space-y-1">
    <div className="flex justify-between text-xs gap-3"><span>{row.label}</span><span>{used}% usado · {Math.round((100 - used) * 10) / 10}% disponible</span></div>
    <progress className="w-full h-2 accent-amber-500" max={100} value={used} aria-label={`Consumo ${row.label}`} />
    <p className="text-xs text-slate-400">{row.resetsAt ? `Se restablece: ${new Date(row.resetsAt).toLocaleString()}` : 'Fecha de reinicio no informada'}</p>
  </div>;
}

export function ClaudeCodeSettings({ selectedModel, setSelectedModel }: { selectedModel: string; setSelectedModel: (model: string) => void }) {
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
    setBusy(true); setActionError('');
    try { await fn(); await refresh(); }
    catch (error) { setActionError(error instanceof Error ? error.message : 'Error de Claude Code'); }
    finally { setBusy(false); }
  };
  const plan = status?.account?.subscriptionType;
  const usage = status?.usage;
  const live = status?.live || [];
  if (!listo) return <section className="space-y-5">
    <p className="text-[13px] text-slate-400">Usa tu suscripción de Claude con los modelos que Claude Code ofrece a tu cuenta.</p>
    <SkeletonCuenta etiqueta="Consultando tu cuenta de Claude…" />
  </section>;
  return <section className="space-y-5">
    <p className="text-[13px] text-slate-400">Usa tu suscripción de Claude con los modelos que Claude Code ofrece a tu cuenta.</p>
    <div className="rounded-xl border border-slate-600/40 p-4 space-y-3">
      <p className="font-semibold">{status?.account?.email || (status?.account ? 'Cuenta de Claude conectada' : 'Conecta tu cuenta')}</p>
      {status?.account && <p className="text-sm">
        {plan ? <>Plan: <strong>{PLAN_NAMES[plan] || plan}</strong></> : 'Plan no informado'}
        {status.account.organization && ` · ${status.account.organization}`}
      </p>}
      <p className="text-xs text-slate-400">Se comparte la sesión local de Claude Code. Cambiar de cuenta aquí también la cambia en la terminal. El plan, los modelos y los límites los informa Anthropic.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={loading || busy} onClick={() => { void refresh(); notify(); }} className="px-3 py-2 rounded-lg border border-slate-600 disabled:opacity-50">{loading ? 'Consultando…' : 'Actualizar cuenta y límites'}</button>
        <button type="button" disabled={busy || !!pendingLogin} onClick={() => act(() => post('/api/claude-code/login'))} className="px-3 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold disabled:opacity-50">{busy && !pendingLogin ? 'Conectando…' : status?.account ? 'Cambiar cuenta' : 'Iniciar sesión con Claude'}</button>
      </div>
      {pendingLogin && <div className="space-y-2">
        <a href={pendingLogin} target="_blank" rel="noreferrer" className="text-amber-500 underline">Abrir inicio de sesión de Claude</a>
        <p className="text-xs text-slate-400">Completa el acceso en el navegador. Si la página te muestra un código, pégalo aquí.</p>
        <form className="flex gap-2" onSubmit={event => { event.preventDefault(); void act(() => post('/api/claude-code/login/code', { code })).then(() => setCode('')); }}>
          <input value={code} onChange={event => setCode(event.target.value)} placeholder="Código de autorización" className="flex-1 h-8 rounded-lg border border-slate-600 bg-transparent px-2.5 text-[13px] font-mono" />
          <button type="submit" disabled={busy || !code.trim()} className="px-3 h-8 rounded-lg border border-slate-600 disabled:opacity-50">Enviar código</button>
        </form>
        <button type="button" className="text-sm underline" onClick={() => act(() => post('/api/claude-code/login/cancel'))}>Cancelar acceso</button>
      </div>}
      {(error || actionError || status?.loginError) && <p role="alert" className="text-sm text-amber-500">{error || actionError || status?.loginError}</p>}
    </div>
    {status?.account && <>
      <div className="space-y-3">
        <h4 className="font-semibold">Consumo del plan</h4>
        {usage?.rows.length ? <div className="rounded-xl border border-slate-600/40 p-4 space-y-3">{usage.rows.map(row => <LimitBar key={row.id} row={row} />)}</div> : null}
        {usage?.extra?.enabled && usage.extra.usedCredits !== null && <p className="text-sm">
          Uso extra: {(usage.extra.usedCredits / 100).toFixed(2)}{usage.extra.monthlyLimit !== null ? ` de ${(usage.extra.monthlyLimit / 100).toFixed(2)}` : ''} {usage.extra.currency || ''} este mes
        </p>}
        {!usage?.rows.length && <p className="text-sm text-slate-400">{
          status.usageError ? `Anthropic no devolvió los límites: ${status.usageError}`
            : usage && !usage.available ? 'Los límites del plan no aplican a este tipo de acceso (API key o proveedor externo).'
            : 'Anthropic no ha informado límites para esta cuenta.'
        }</p>}
        {live.length > 0 && <div className="rounded-xl border border-slate-600/40 p-4 space-y-3">
          <p className="text-sm font-semibold">Últimos avisos recibidos al generar</p>
          {live.map(row => <div key={row.id} className="space-y-1">
            {row.usedPercent !== null ? <LimitBar row={row} /> : <p className="text-xs">{row.label}{row.resetsAt ? ` · se restablece ${new Date(row.resetsAt).toLocaleString()}` : ''}</p>}
            <p className="text-xs text-slate-400">Estado: {row.status === 'rejected' ? 'límite alcanzado' : row.status === 'allowed_warning' ? 'cerca del límite' : 'disponible'}{row.observedAt ? ` · visto ${new Date(row.observedAt).toLocaleTimeString()}` : ''}</p>
          </div>)}
        </div>}
        <p className="text-xs text-slate-400">La cuota es la de tu cuenta de Claude, también fuera de TRAMA. Los tokens de cada generación se muestran en el chat.</p>
      </div>
      <div className="space-y-2">
        <h4 className="font-semibold">Modelo para generar</h4>
        <p className="text-xs text-slate-400">Catálogo devuelto por Claude Code para tu cuenta.</p>
        {status.models.map(model => <button key={model.id} type="button" aria-pressed={selectedModel === model.id} onClick={() => { setSelectedModel(model.id); notify(); }} className={`w-full text-left rounded-xl border p-3 ${selectedModel === model.id ? 'border-amber-500 bg-amber-500/10' : 'border-slate-600/40 hover:border-amber-500/60'}`}>
          <div className="font-semibold">{model.name}{selectedModel === model.id ? ' · Seleccionado' : ''}</div>
          {model.description && <p className="text-xs text-slate-400 mt-1">{model.description}</p>}
          {model.resolvedModel && <p className="text-xs font-mono text-slate-400 mt-1">{model.resolvedModel}</p>}
          <p className="text-xs mt-2">Esfuerzo: {model.efforts.map(option => effortLabel(option.id)).join(' · ') || 'Predeterminado del modelo'}</p>
        </button>)}
        {!status.models.length && <p className="text-sm text-slate-400">No se han recibido modelos. Actualiza la cuenta para intentarlo de nuevo.</p>}
      </div>
    </>}
  </section>;
}
