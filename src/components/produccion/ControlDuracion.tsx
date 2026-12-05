import React from 'react';
import { Clock } from 'lucide-react';

interface ControlDuracionProps {
  /** Duration the user picked, in seconds. */
  valor: number;
  opciones: number[];
  palabrasPorSegundo: number;
  onChange: (segundos: number) => void;
}

const etiquetaDuracion = (secs: number) => secs < 120 ? `${secs}s` : `${secs / 60} min`;

export const ControlDuracion: React.FC<ControlDuracionProps> = ({ valor, opciones, palabrasPorSegundo, onChange }) => (
  <div className="flex items-center gap-1.5 border border-slate-700 hover:border-slate-500 rounded-control px-2.5 py-1.5 text-slate-200 transition-colors">
    <Clock className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
    <select
      value={valor}
      onChange={(e) => onChange(Number(e.target.value))}
      className="bg-transparent text-[12px] font-medium tabular-nums text-slate-200 outline-none cursor-pointer"
    >
      {(opciones.includes(valor) ? opciones : [...opciones, valor].sort((a, b) => a - b)).map((secs) => (
        <option key={secs} value={secs} className="bg-dark-card text-slate-200">
          {etiquetaDuracion(secs)} (~{Math.round(secs * palabrasPorSegundo).toLocaleString('es')} pal)
        </option>
      ))}
    </select>
  </div>
);
