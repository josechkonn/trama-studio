import React from 'react';

// Shared pieces of the options panel: colours, groups, rows, switch and status.
// Paleta del panel: superficies neutras y un solo acento.
export const palette = (darkMode: boolean) => darkMode
  ? {
      shell: 'bg-dark-surface border-dark-border text-[#F4F1EC] shadow-trama-modal',
      side: 'bg-dark-base border-dark-border-subtle',
      card: 'bg-dark-card border-dark-border-subtle',
      divide: 'divide-white/[0.06]',
      line: 'border-dark-border-subtle',
      muted: 'text-[#A1A1AA]',
      faint: 'text-[#63636E]',
      input: 'bg-dark-base border-dark-border text-[#F4F1EC] placeholder:text-[#63636E] focus:border-trama-400',
      ghost: 'bg-dark-elevated hover:border-dark-border-strong border border-dark-border text-[#F4F1EC]',
      navOn: 'bg-dark-elevated text-[#F4F1EC] ',
      navOff: 'text-[#A1A1AA] hover:text-[#F4F1EC] hover:bg-dark-elevated/70 border border-transparent',
      track: 'bg-white/10'
    }
  : {
      shell: 'bg-light-card border-light-border text-[#141417] shadow-trama-light-float',
      side: 'bg-light-surface border-light-border-subtle',
      card: 'bg-light-card border-light-border',
      divide: 'divide-black/[0.07]',
      line: 'border-light-border-subtle',
      muted: 'text-[#575760]',
      faint: 'text-[#8A8A94]',
      input: 'bg-light-card border-light-border text-[#141417] placeholder:text-[#8A8A94] focus:border-trama-600',
      ghost: 'bg-light-elevated hover:border-light-border-strong border border-light-border text-[#141417]',
      navOn: 'bg-light-elevated text-[#141417] ',
      navOff: 'text-[#575760] hover:text-[#141417] hover:bg-light-elevated border border-transparent',
      track: 'bg-black/10'
    };

export type Theme = ReturnType<typeof palette>;

export const Switch = ({ t, on, onChange, label }: { t: Theme; on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    onClick={() => onChange(!on)}
    className={`relative w-9 h-5 rounded-full transition-colors flex-shrink-0 ${on ? 'bg-trama-500' : t.track}`}
  >
    <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-4' : ''}`} />
  </button>
);

export const Row = ({ t, title, hint, children }: { t: Theme; title: React.ReactNode; hint?: React.ReactNode; children?: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-4 px-4 py-3">
    <div className="min-w-0">
      <div className="text-[13px] font-medium">{title}</div>
      {hint && <div className={`text-xs mt-0.5 ${t.muted}`}>{hint}</div>}
    </div>
    {children && <div className="flex items-center gap-2 flex-shrink-0">{children}</div>}
  </div>
);

export const Group = ({ t, title, children, footer }: { t: Theme; title?: string; children: React.ReactNode; footer?: React.ReactNode }) => (
  <section className="space-y-2">
    {title && <h3 className={`text-xs font-medium px-1 ${t.muted}`}>{title}</h3>}
    <div className={`rounded-xl border divide-y ${t.card} ${t.divide}`}>{children}</div>
    {footer && <p className={`text-xs px-1 ${t.faint}`}>{footer}</p>}
  </section>
);

export const Status = ({ t, ok, children }: { t: Theme; ok: boolean; children: React.ReactNode }) => (
  <span className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap flex-shrink-0 ${ok ? 'text-emerald-500' : t.muted}`}>
    <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${ok ? 'bg-emerald-500' : 'bg-zinc-500'}`} />
    {children}
  </span>
);
