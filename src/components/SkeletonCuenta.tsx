import React from 'react';

const Barra = ({ className }: { className: string }) => <div className={`rounded-md bg-slate-500/20 ${className}`} />;

/** Lo que se ve mientras Claude Code o Codex responden por primera vez: la forma del panel, sin botones engañosos. */
export function SkeletonCuenta({ etiqueta }: { etiqueta: string }) {
  return <div className="space-y-5 animate-pulse" role="status" aria-live="polite" aria-label={etiqueta}>
    <div className="rounded-xl border border-slate-600/40 p-4 space-y-3">
      <Barra className="h-4 w-56" />
      <Barra className="h-3.5 w-32" />
      <Barra className="h-3 w-full" />
      <Barra className="h-3 w-4/5" />
      <div className="flex gap-2 pt-1">
        <Barra className="h-9 w-48 rounded-lg" />
        <Barra className="h-9 w-32 rounded-lg" />
      </div>
    </div>
    <div className="space-y-3">
      <Barra className="h-4 w-36" />
      <div className="rounded-xl border border-slate-600/40 p-4 space-y-3">
        {[0, 1].map(i => <div key={i} className="space-y-1.5">
          <div className="flex justify-between"><Barra className="h-3 w-20" /><Barra className="h-3 w-40" /></div>
          <Barra className="h-2 w-full rounded-full" />
        </div>)}
      </div>
    </div>
    <div className="space-y-2">
      <Barra className="h-4 w-40" />
      {[0, 1, 2].map(i => <div key={i} className="rounded-xl border border-slate-600/40 p-3 space-y-2">
        <Barra className="h-3.5 w-44" />
        <Barra className="h-3 w-3/4" />
      </div>)}
    </div>
    <span className="sr-only">{etiqueta}</span>
  </div>;
}
