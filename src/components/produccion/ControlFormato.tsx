import React from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import type { FormatoCap } from '../../../resources/motor/interfaz/capacidades.mjs';

interface ControlFormatoProps {
  formato: 'horizontal' | 'vertical';
  /** Formats the style allows; one format shows a fixed label instead of a select. */
  formatos: FormatoCap[];
  onChange: (formato: 'horizontal' | 'vertical') => void;
}

const ETIQUETAS: Record<FormatoCap, string> = { horizontal: '16:9 YouTube', vertical: '9:16 Shorts' };

export const ControlFormato: React.FC<ControlFormatoProps> = ({ formato, formatos, onChange }) => (
  <div className="flex items-center gap-1.5 border border-slate-700 hover:border-slate-500 rounded-control px-2.5 py-1.5 text-slate-200 transition-colors">
    {formato === 'horizontal' ? (
      <Monitor className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
    ) : (
      <Smartphone className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
    )}
    {formatos.length === 1 ? (
      <span className="text-[12px] font-medium text-slate-200">{ETIQUETAS[formatos[0]]}</span>
    ) : (
      <select
        value={formato}
        onChange={(e) => onChange(e.target.value as 'horizontal' | 'vertical')}
        className="bg-transparent text-[12px] font-medium text-slate-200 outline-none cursor-pointer"
      >
        {formatos.includes('horizontal') && <option value="horizontal" className="bg-dark-card text-slate-200">{ETIQUETAS.horizontal}</option>}
        {formatos.includes('vertical') && <option value="vertical" className="bg-dark-card text-slate-200">{ETIQUETAS.vertical}</option>}
      </select>
    )}
  </div>
);
