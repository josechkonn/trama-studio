import React from 'react';
import type { EstiloCatalogo } from '../../types';
import { buscarEstilos } from '../../../resources/motor/estilos/proyecto.mjs';
import { PortadaEstilo } from './PortadaEstilo';

/** What is being typed after an @, or null when the @ already names a whole style. */
export function mencionEnCurso(texto: string, catalogo: EstiloCatalogo[]): string | null {
  const m = /(?:^|\s)@([^@\n]{0,24})$/.exec(texto);
  return m && !catalogo.some((e) => m[1].startsWith(`${e.nombre} `)) ? m[1] : null;
}
export const opcionesMencion = (consulta: string | null, catalogo: EstiloCatalogo[]) => (consulta === null ? [] : buscarEstilos(catalogo, consulta).slice(0, 5));

export const MenuMenciones: React.FC<{ opciones: EstiloCatalogo[]; indice: number; arriba: boolean; darkMode: boolean; onElegir: (e: EstiloCatalogo) => void }> = ({ opciones, indice, arriba, darkMode, onElegir }) => opciones.length ? (
  <div role="listbox" aria-label="Estilos" className={`absolute left-2 z-50 w-60 p-1 rounded-panel border shadow-trama-popover ${arriba ? 'bottom-full mb-2' : 'top-full mt-2'} ${darkMode ? 'bg-dark-card border-dark-border' : 'bg-light-card border-light-border'}`}>
    {opciones.map((e, i) => (
      <button key={e.ref} type="button" role="option" aria-selected={i === indice} tabIndex={-1} onMouseDown={(ev) => { ev.preventDefault(); onElegir(e); }}
        className={`w-full min-h-9 px-1.5 flex items-center gap-2 rounded-control text-left text-[13px] ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'} ${i === indice ? (darkMode ? 'bg-dark-elevated' : 'bg-light-elevated') : ''}`}>
        <span className="relative w-7 h-7 rounded overflow-hidden flex-shrink-0"><PortadaEstilo estilo={e} /></span>
        <span className="truncate">{e.nombre}</span>
      </button>
    ))}
  </div>
) : null;
