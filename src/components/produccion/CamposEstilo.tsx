import React from 'react';
import type { CampoPropio, ValorCampo } from '../../../resources/motor/interfaz/capacidades.mjs';

interface CamposEstiloProps {
  campos: CampoPropio[];
  valores: Record<string, ValorCampo>;
  onChange: (id: string, valor: ValorCampo) => void;
}

// Compact pills that flow in the same row as the studio's own controls: "Label  value ⌄".
const pastilla = 'relative inline-flex items-center gap-1.5 h-8 px-2.5 rounded-control border border-slate-700 hover:border-slate-500 text-[12px] transition-colors max-w-full';
const etiqueta = 'text-slate-500 whitespace-nowrap';
const valorTxt = 'font-medium text-slate-200 truncate';

const Chevron = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden className="shrink-0 text-slate-500">
    <path d="M2 3.5 5 6.5 8 3.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Controls a style declares in its interfaz.json (select, toggle, texto, numero), as compact pills. Renders nothing without campos. */
export const CamposEstilo: React.FC<CamposEstiloProps> = ({ campos, valores, onChange }) => {
  if (campos.length === 0) return null;
  return (
    <>
      {campos.map((c) => {
        const valor = valores[c.id] ?? c.defecto;

        if (c.tipo === 'toggle') {
          const on = Boolean(valor);
          return (
            <button
              key={c.id}
              type="button"
              role="switch"
              aria-checked={on}
              onClick={() => onChange(c.id, !on)}
              title={c.ayuda}
              className={`${pastilla} cursor-pointer`}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${on ? 'bg-emerald-400' : 'bg-slate-600'}`} />
              <span className={on ? 'font-medium text-slate-200' : etiqueta}>{c.etiqueta}</span>
            </button>
          );
        }

        if (c.tipo === 'select') {
          const opciones = c.opciones || [];
          const actual = opciones.find((o) => o.valor === String(valor));
          return (
            <label key={c.id} className={`${pastilla} cursor-pointer`} title={c.ayuda}>
              <span className={etiqueta}>{c.etiqueta}</span>
              <span className={valorTxt}>{actual?.etiqueta ?? String(valor)}</span>
              <Chevron />
              <select
                value={String(valor)}
                onChange={(e) => onChange(c.id, e.target.value)}
                aria-label={c.etiqueta}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              >
                {opciones.map((o) => (
                  <option key={o.valor} value={o.valor}>{o.etiqueta}</option>
                ))}
              </select>
            </label>
          );
        }

        return (
          <label key={c.id} className={pastilla} title={c.ayuda}>
            <span className={etiqueta}>{c.etiqueta}</span>
            {c.tipo === 'texto' ? (
              <input
                type="text"
                maxLength={200}
                value={String(valor)}
                onChange={(e) => onChange(c.id, e.target.value)}
                className="bg-transparent font-medium text-slate-200 outline-none w-24"
              />
            ) : (
              <input
                type="number"
                min={c.min}
                max={c.max}
                step={c.paso}
                value={Number(valor)}
                onChange={(e) => {
                  const n = e.target.valueAsNumber;
                  if (Number.isFinite(n)) onChange(c.id, n);
                }}
                className="bg-transparent font-medium tabular-nums text-slate-200 outline-none w-14"
              />
            )}
          </label>
        );
      })}
    </>
  );
};
