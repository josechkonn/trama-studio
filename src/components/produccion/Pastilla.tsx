import React from 'react';
import { ChevronDown } from 'lucide-react';

/** One anatomy for every control of the message box: same height, type size, icon and hover. State is a fill, never another shape. */
export const PASTILLA = 'relative inline-flex items-center gap-1.5 h-8 px-2 rounded-control text-[12px] font-medium whitespace-nowrap transition-colors text-slate-300 hover:bg-slate-800 hover:text-slate-100 max-w-full flex-shrink-0';
export const PASTILLA_ACTIVA = 'bg-slate-800 text-slate-100';
export const PASTILLA_ICONO = 'w-3.5 h-3.5 flex-shrink-0 text-slate-400';

export const Flecha: React.FC<{ abierta?: boolean }> = ({ abierta }) => (
  <ChevronDown aria-hidden className={`w-3 h-3 flex-shrink-0 text-slate-500 transition-transform ${abierta ? 'rotate-180' : ''}`} />
);

interface PastillaSelectProps {
  etiqueta: string;
  valor: string;
  texto: React.ReactNode;
  icono?: React.ReactNode;
  opciones: { valor: string; texto: string; inactiva?: boolean }[];
  ayuda?: string;
  onChange: (valor: string) => void;
}

/** A native select under a pill, so it opens the system menu but looks like its neighbours. */
export const PastillaSelect: React.FC<PastillaSelectProps> = ({ etiqueta, valor, texto, icono, opciones, ayuda, onChange }) => (
  <label className={`${PASTILLA} cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-slate-500`} title={ayuda || etiqueta}>
    {icono}
    <span className="truncate max-w-[11rem] tabular-nums">{texto}</span>
    <Flecha />
    <select value={valor} onChange={(e) => onChange(e.target.value)} aria-label={etiqueta} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer">
      {opciones.map((o) => <option key={o.valor} value={o.valor} disabled={o.inactiva}>{o.texto}</option>)}
    </select>
  </label>
);
