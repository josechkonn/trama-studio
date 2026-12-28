import React from 'react';
import { Star, X } from 'lucide-react';
import type { EstiloActivo, EstiloCatalogo } from '../../types';
import { partirRef } from '../../../resources/motor/estilos/proyecto.mjs';

export const nombreDeEstilo = (catalogo: EstiloCatalogo[], ref: string) => catalogo.find((e) => e.ref === ref)?.nombre || partirRef(ref).id;

interface Props {
  activos: EstiloActivo[];
  catalogo: EstiloCatalogo[];
  darkMode: boolean;
  onPrincipal: (ref: string) => void;
  onQuitar: (ref: string) => void;
  onAbrir: () => void;
}

/** Active styles above the message. The first one is the main style: voice, captions, colour, music and format. */
export const FichasEstilos: React.FC<Props> = ({ activos, catalogo, darkMode, onPrincipal, onQuitar, onAbrir }) => {
  if (!activos.length) return null;
  const ficha = darkMode ? 'bg-dark-elevated text-[#F4F1EC]' : 'bg-light-elevated text-[#141417]';
  return (
    <div className="flex flex-wrap items-center gap-1 pb-1">
      {activos.slice(0, 3).map((a, i) => {
        const nombre = nombreDeEstilo(catalogo, a.id);
        return (
          <span key={a.id} className={`inline-flex items-center h-7 rounded-control max-w-full ${ficha}`}>
            <button type="button" onClick={() => onPrincipal(a.id)} title={i ? 'Hacer principal' : 'Estilo principal: marca la voz, los subtítulos, el color y la música'} className="h-full flex items-center gap-1.5 pl-2.5 pr-1 min-w-0 text-xs">
              {i === 0 && activos.length > 1 && <Star className="w-3 h-3 fill-current flex-shrink-0" aria-label="Principal" />}
              <span className="truncate">{nombre}</span>
            </button>
            <button type="button" onClick={() => onQuitar(a.id)} aria-label={`Quitar ${nombre}`} className="h-full px-2 opacity-60 hover:opacity-100"><X className="w-3 h-3" /></button>
          </span>
        );
      })}
      {activos.length > 3 && <button type="button" onClick={onAbrir} className="h-7 px-2 text-xs opacity-70 hover:opacity-100">+{activos.length - 3}</button>}
      {activos.length > 3 && <span className={`text-xs ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}>Con {activos.length} estilos el video tarda más.</span>}
    </div>
  );
};
