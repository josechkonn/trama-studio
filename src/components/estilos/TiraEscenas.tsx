import React, { useMemo, useState } from 'react';
import { Pin } from 'lucide-react';
import type { EstiloActivo, EstiloCatalogo, ProjectScene, RepartoEstilo } from '../../types';
import { asignar } from '../../../resources/motor/fusion/reparto.mjs';
import { porEscena, repartoDeGuion } from '../../../resources/motor/fusion/tomas.mjs';
import { PortadaEstilo } from './PortadaEstilo';

interface Props {
  activos: EstiloActivo[];
  catalogo: EstiloCatalogo[];
  escenas: ProjectScene[];
  reparto: RepartoEstilo[];
  formato: 'vertical' | 'horizontal';
  darkMode: boolean;
  onCambiar: (reparto: RepartoEstilo[]) => void;
  /** Only when there is already a video: makes it again with the new assignment. */
  onRehacer?: () => void;
}

/** Which style makes each scene. A pin marks what the user chose; the rest is the director's decision. */
export const TiraEscenas: React.FC<Props> = ({ activos, catalogo, escenas, reparto: previo, formato, darkMode, onCambiar, onRehacer }) => {
  const [elegida, setElegida] = useState(0);
  const [cambiada, setCambiada] = useState(false);
  const estilos = useMemo(() => activos.map((a) => catalogo.find((e) => e.ref === a.id)).filter((e): e is EstiloCatalogo => Boolean(e)), [activos, catalogo]);
  const { tomas, reparto, avisos } = useMemo(() => repartoDeGuion({ escenas, estilos, previo, formato }), [escenas, estilos, previo, formato]);
  const grupos = useMemo(() => [...porEscena(reparto)], [reparto]);
  if (!grupos.length) return null;

  const indice = Math.min(elegida, grupos.length - 1);
  const [escenaId, partes] = grupos[indice];
  const de = (ref: string) => estilos.find((e) => e.ref === ref);
  const guardar = (nuevo: RepartoEstilo[]) => { onCambiar(nuevo); setCambiada(true); };
  const cambiar = (r: RepartoEstilo, ref: string | null) => {
    // Automatic: forget the choice and let the script's proposal come back.
    guardar(ref ? asignar(reparto, { tomaId: r.tomaId, estiloId: ref }) : repartoDeGuion({ escenas, estilos, previo: reparto.filter((x) => x.tomaId !== r.tomaId), formato }).reparto);
  };
  const tenue = darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]';
  const fuerte = darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]';
  const activo = darkMode ? 'bg-dark-elevated text-[#F4F1EC]' : 'bg-light-elevated text-[#141417]';

  return (
    <section aria-label="Estilo de cada escena" className="space-y-4">
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${formato === 'horizontal' ? 148 : 96}px, 1fr))` }}>
        {grupos.map(([id, suyas], i) => {
          const refs = [...new Set(suyas.map((r) => r.estiloId))];
          const nombres = refs.map((r) => de(r)?.nombre).join(' y ');
          const fijada = suyas.some((r) => r.origen === 'usuario');
          return (
            <button key={id} type="button" onClick={() => setElegida(i)} aria-pressed={i === indice} aria-label={`Escena ${id.slice(1)}, ${nombres}${fijada ? ', elegida por ti' : ''}`} className={`text-left grid gap-1.5 content-start min-w-0 rounded-control ${i === indice ? fuerte : tenue}`}>
              <span className={`flex w-full overflow-hidden rounded-control transition-opacity ${formato === 'horizontal' ? 'aspect-video' : 'aspect-[4/5]'} ${i === indice ? 'opacity-100 outline outline-2 outline-offset-2 outline-current' : 'opacity-70 hover:opacity-100'}`}>
                {refs.map((r) => <span key={r} className="relative flex-1 h-full">{de(r) && <PortadaEstilo estilo={de(r)!} indice={i % Math.max(1, de(r)!.muestras.length)} />}</span>)}
              </span>
              <span className="flex items-center gap-1 text-xs min-w-0"><span className="tabular-nums">{id.slice(1)}</span><span className="truncate">{nombres}</span>{fijada && <Pin className="w-3 h-3 flex-shrink-0" aria-hidden />}</span>
            </button>
          );
        })}
      </div>

      {partes.map((r) => {
        const toma = tomas.find((t) => t.id === r.tomaId);
        const estilo = de(r.estiloId);
        const usa = [...(estilo?.skills || []), ...(estilo?.mcps || []).map((m) => m.id)];
        return (
          <div key={r.tomaId} className="space-y-2 max-w-[65ch]">
            <p className={`text-[15px] leading-snug ${fuerte}`}>{toma?.texto}</p>
            <div role="group" aria-label={`Estilo de ${partes.length > 1 ? `la toma ${r.tomaId.slice(1)}` : `la escena ${escenaId.slice(1)}`}`} className="flex flex-wrap gap-0.5 -ml-2.5">
              {[null, ...estilos].map((e) => {
                const puesto = e ? r.origen === 'usuario' && r.estiloId === e.ref : r.origen !== 'usuario';
                return <button key={e?.ref || 'auto'} type="button" aria-pressed={puesto} onClick={() => cambiar(r, e?.ref || null)} className={`h-8 px-2.5 rounded-control text-[13px] ${puesto ? activo : `${tenue} hover:opacity-80`}`}>{e?.nombre || 'Automático'}</button>;
              })}
            </div>
            <details className={`text-[13px] ${tenue}`}>
              <summary className="cursor-pointer w-max">Por qué {estilo?.nombre}</summary>
              <p className="mt-1">{r.motivo}</p>
              {usa.length > 0 && <p className="mt-1">Usa {usa.join(', ')}.</p>}
            </details>
          </div>
        );
      })}

      {avisos.map((a) => <p key={a.tomaId + a.estiloId} role="status" className="text-[13px] text-amber-400">{a.mensaje}</p>)}
      {cambiada && onRehacer && <button type="button" onClick={() => { setCambiada(false); onRehacer(); }} className="h-8 px-3.5 rounded-control text-[13px] font-medium bg-trama-500 hover:bg-trama-400 text-[#F4F1EC]">Rehacer el video</button>}
    </section>
  );
};
