import React from 'react';
import { PASTILLA, PASTILLA_ACTIVA, PastillaSelect } from './Pastilla';
import type { CampoPropio, ValorCampo } from '../../../resources/motor/interfaz/capacidades.mjs';

interface CamposEstiloProps {
  campos: CampoPropio[];
  valores: Record<string, ValorCampo>;
  onChange: (id: string, valor: ValorCampo) => void;
}

const etiqueta = 'text-slate-400 whitespace-nowrap';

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
              className={`${PASTILLA} ${on ? PASTILLA_ACTIVA : ''}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${on ? 'bg-emerald-400' : 'bg-slate-600'}`} />
              <span>{c.etiqueta}</span>
            </button>
          );
        }

        if (c.tipo === 'select') {
          const opciones = c.opciones || [];
          const actual = opciones.find((o) => o.valor === String(valor));
          return (
            <PastillaSelect
              key={c.id} etiqueta={c.etiqueta} ayuda={c.ayuda} valor={String(valor)}
              texto={<><span className="text-slate-400">{c.etiqueta}</span> {actual?.etiqueta ?? String(valor)}</>}
              opciones={opciones.map((o) => ({ valor: o.valor, texto: o.etiqueta }))}
              onChange={(v) => onChange(c.id, v)}
            />
          );
        }

        return (
          <label key={c.id} className={PASTILLA} title={c.ayuda}>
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
