import React from 'react';
import { CreadorCuenta } from '../../types';

interface Props {
  cuentas: CreadorCuenta[];
  valor: string;
  onChange: (id: string) => void;
  etiqueta?: string;
  ayuda?: string;
}

/** TikTok account a video is made for (or an evaluation is about). Hidden while there is nothing to choose. */
export const SelectorCuentaTikTok: React.FC<Props> = ({
  cuentas, valor, onChange,
  etiqueta = 'Cuenta de TikTok de este video',
  ayuda = 'Cuenta de TikTok para la que se hace este video. Cada una tiene su nicho, sus referencias y su memoria.'
}) => {
  const conectadas = cuentas.filter((c) => c.conectado);
  const falta = !cuentas.some((c) => c.id === valor);
  if (!conectadas.length || (conectadas.length === 1 && !falta && valor === conectadas[0].id)) return null;
  return (
    <select
      aria-label={etiqueta}
      title={ayuda}
      value={conectadas.some((c) => c.id === valor) ? valor : ''}
      onChange={(e) => onChange(e.target.value)}
      className="px-2 py-1.5 max-w-[11rem] rounded-control border border-slate-700 bg-slate-900 text-slate-200 text-[11px] font-medium outline-none hover:border-slate-500 focus-visible:border-trama-500"
    >
      {!conectadas.some((c) => c.id === valor) && <option value="" disabled>Elige la cuenta</option>}
      {conectadas.map((c) => <option key={c.id} value={c.id}>{c.handle || c.nombrePerfil}</option>)}
    </select>
  );
};
