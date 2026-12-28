import React, { useState } from 'react';
import { Check, SlidersHorizontal } from 'lucide-react';
import type { CreadorEstadoPublico, EstiloActivo, EstiloCatalogo } from '../../types';
import { PortadaEstilo } from './PortadaEstilo';

const VISIBLES = 5;
const CORTAS = 3;
const suave = (d: boolean) => (d ? 'text-[#A1A1AA]' : 'text-[#575760]');
const tinta = (d: boolean) => (d ? 'text-[#F4F1EC]' : 'text-[#141417]');
const enlace = (d: boolean) => `h-8 px-2 -mr-2 rounded-control inline-flex items-center gap-1.5 text-[12px] font-medium transition-colors ${suave(d)} ${d ? 'hover:text-[#F4F1EC] hover:bg-dark-elevated' : 'hover:text-[#141417] hover:bg-light-elevated'}`;

/** The TRAMA mark, sinking into the canvas above the start screen. */
export const MarcaFondo: React.FC<{ darkMode: boolean }> = ({ darkMode }) => (
  <svg
    aria-hidden
    viewBox="21 27 58 47"
    className="pointer-events-none block mx-auto w-[200px] h-[162px] -mb-10 flex-shrink-0"
    style={{ opacity: darkMode ? 0.32 : 0.22, maskImage: 'linear-gradient(to bottom, #000, transparent 92%)', WebkitMaskImage: 'linear-gradient(to bottom, #000, transparent 92%)' }}
  >
    <path d="M25 27H75V40H56V74H42V40H25Z" fill={darkMode ? '#F5F2EE' : '#141417'} />
    <path d="M59 48L79 61L59 74Z" fill="#DC2E38" />
  </svg>
);

/** Quick style choice: a click turns a style on or off, exactly like the full picker. */
export const EstilosRapidos: React.FC<{
  catalogo: EstiloCatalogo[];
  activos: EstiloActivo[];
  darkMode: boolean;
  onAlternar: (e: EstiloCatalogo) => void;
  onVerTodos: () => void;
}> = ({ catalogo, activos, darkMode, onAlternar, onVerTodos }) => {
  const [encima, setEncima] = useState<string | null>(null);
  const enUso = (e: EstiloCatalogo) => activos.some((a) => a.id === e.ref);
  if (!catalogo.length) return null;
  // Styles with a real frame go first; the order does not change when one is chosen.
  const lista = [...catalogo].sort((a, b) => Number(b.muestras.length > 0) - Number(a.muestras.length > 0)).slice(0, VISIBLES);
  return (
    <section aria-label="Estilos">
      <div className="flex items-center justify-between mb-1">
        <h2 className={`text-[13px] font-medium ${tinta(darkMode)}`}>Estilos</h2>
        <button type="button" onClick={onVerTodos} aria-haspopup="dialog" className={enlace(darkMode)}>Ver todos</button>
      </div>
      <div className="grid grid-cols-5 gap-3 max-[700px]:grid-cols-3">
        {lista.map((e) => (
          <button
            key={e.ref}
            type="button"
            aria-pressed={enUso(e)}
            onClick={() => onAlternar(e)}
            onMouseEnter={() => setEncima(e.ref)}
            onMouseLeave={() => setEncima(null)}
            className={`group min-w-0 text-left text-[12px] font-medium transition-colors ${enUso(e) ? tinta(darkMode) : `${suave(darkMode)} ${darkMode ? 'hover:text-[#F4F1EC]' : 'hover:text-[#141417]'}`}`}
          >
            <span className={`block relative aspect-[4/3] rounded-lg overflow-hidden bg-[#0B0B0D] ring-1 ${enUso(e) ? (darkMode ? 'ring-2 ring-[#F4F1EC]' : 'ring-2 ring-[#141417]') : (darkMode ? 'ring-dark-border group-hover:ring-dark-border-strong' : 'ring-light-border group-hover:ring-zinc-400')}`}>
              <PortadaEstilo estilo={e} mover={encima === e.ref && !matchMedia('(prefers-reduced-motion: reduce)').matches} />
              {enUso(e) && <Check aria-hidden className="absolute right-1.5 top-1.5 w-5 h-5 p-1 rounded bg-[#F4F1EC] text-[#0B0B0D]" strokeWidth={3.5} />}
            </span>
            <span className="block truncate pt-2">{e.nombre}</span>
          </button>
        ))}
      </div>
    </section>
  );
};

/** Topics from the creator's niche; a click writes the topic in the message box. */
export const TendenciasInicio: React.FC<{
  estado: CreadorEstadoPublico | null;
  darkMode: boolean;
  onElegir: (tema: string) => void;
  onConfigurar?: () => void;
}> = ({ estado, darkMode, onElegir, onConfigurar }) => {
  const [todas, setTodas] = useState(false);
  const pulso = estado?.ultimoPulsoResumen;
  const temas = [
    ...[...(pulso?.topClusters || []), ...(pulso?.topCisnes || [])].map((c) => ({ dato: `${c.outlierMax}x`, ayuda: `Su mejor video tuvo ${c.outlierMax} veces las vistas normales de esa cuenta`, tema: c.tema })),
    ...(pulso?.senalesExternas || []).slice(0, 3).map((s) => ({ dato: 'Noticia', ayuda: s.fuente, tema: s.titulo }))
  ];
  const fatiga = estado?.cuentaPropiaResumen?.analisis?.alertasFatiga?.[0]?.mensaje;
  const visibles = todas ? temas : temas.slice(0, CORTAS);
  return (
    <section aria-label="Tendencias">
      <div className="flex items-center justify-between gap-3 mb-1">
        <h2 className={`min-w-0 truncate text-[13px] font-medium ${tinta(darkMode)}`}>
          Tendencias
          <span className={`ml-2 text-[12px] font-normal ${suave(darkMode)}`}>{estado?.nicho?.nombre || 'Sin nicho'}</span>
        </h2>
        <span className="flex items-center gap-2 flex-shrink-0">
          {temas.length > CORTAS && <button type="button" onClick={() => setTodas(!todas)} className={enlace(darkMode)}>{todas ? 'Ver menos' : `Ver ${temas.length}`}</button>}
          {onConfigurar && <button type="button" onClick={onConfigurar} className={enlace(darkMode)}><SlidersHorizontal className="w-3.5 h-3.5" />Configurar</button>}
        </span>
      </div>
      {fatiga && <p className="mb-2 text-[12px] text-amber-500">{fatiga}</p>}
      {temas.length ? (
        <ul className={`border-t ${darkMode ? 'border-dark-border' : 'border-light-border'}`}>
          {visibles.map((t, i) => (
            <li key={i} className={`border-b ${darkMode ? 'border-dark-border' : 'border-light-border'}`}>
              <button type="button" onClick={() => onElegir(t.tema)} title={t.tema} className={`w-full h-10 flex items-center gap-3 text-left text-[13px] transition-colors ${suave(darkMode)} ${darkMode ? 'hover:text-[#F4F1EC]' : 'hover:text-[#141417]'}`}>
                <span title={t.ayuda} className={`w-14 flex-shrink-0 tabular-nums text-[12px] font-medium ${tinta(darkMode)}`}>{t.dato}</span>
                <span className="truncate">{t.tema}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={`text-[13px] ${suave(darkMode)}`}>Aún no hay tendencias. Aparecen al analizar tu nicho.</p>
      )}
    </section>
  );
};
