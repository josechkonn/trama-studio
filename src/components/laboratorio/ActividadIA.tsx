// Bloque de pensamiento y actividad en vivo para el chat del Laboratorio, alineado con el estilo minimalista de StudioDirector.
import React, { useEffect, useRef, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';

export interface EntradaActividad { id: string; t: string; tipo: 'herramienta' | 'pensando' | 'texto' | 'aviso'; texto: string; estado?: 'en-curso' | 'ok' }
export interface TrabajoActividad { fase?: string; mensaje?: string; desde?: string; actividad?: EntradaActividad[] }

const transcurrido = (desde?: string, ahora = Date.now()) => {
  const ms = desde ? ahora - new Date(desde).getTime() : NaN;
  if (!Number.isFinite(ms) || ms < 0) return '';
  const s = Math.floor(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
};

export function ActividadIA({ trabajo, className = '' }: { trabajo: TrabajoActividad; className?: string }) {
  const [ahora, setAhora] = useState(Date.now());
  const [abierto, setAbierto] = useState(false);
  const finRef = useRef<HTMLDivElement>(null);
  const lista = trabajo.actividad || [];

  useEffect(() => {
    const t = window.setInterval(() => setAhora(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (abierto) finRef.current?.scrollIntoView({ block: 'nearest' });
  }, [abierto, lista.length, lista[lista.length - 1]?.texto]);

  const pensamientos = lista.filter((e) => e.tipo === 'pensando' || e.tipo === 'texto').map((e) => e.texto).filter(Boolean);
  const herramientas = lista.filter((e) => e.tipo === 'herramienta' || e.tipo === 'aviso');
  const ultimaLinea = (pensamientos.at(-1) || herramientas.at(-1)?.texto || trabajo.mensaje || 'Trabajando…')
    .trim().split('\n').filter(Boolean).at(-1) || '';
  const tiempo = transcurrido(trabajo.desde, ahora);

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div
        onClick={() => setAbierto((v) => !v)}
        className="flex items-center space-x-2 text-[12px] cursor-pointer select-none text-[#787882] hover:text-[#D4D4D8] transition-colors"
      >
        <Loader2 className="w-3 h-3 animate-spin flex-shrink-0 text-trama-400" />
        <span className="font-medium flex-shrink-0">
          {abierto ? '▾' : '▸'} Pensando
        </span>
        {!abierto && ultimaLinea ? (
          <span className="italic truncate text-[11px] opacity-80 min-w-0">
            {ultimaLinea}
          </span>
        ) : null}
        {tiempo ? (
          <span className="ml-auto text-[11px] font-mono tabular-nums opacity-60 flex-shrink-0">
            {tiempo}
          </span>
        ) : null}
      </div>

      {abierto && pensamientos.length > 0 ? (
        <div className="mt-1.5 text-[11px] p-2.5 rounded-xl border font-mono whitespace-pre-line leading-relaxed break-words max-h-48 overflow-y-auto text-[#A1A1AA] bg-[#16161A] border-[#27272D]">
          {pensamientos.join('\n')}
          <div ref={finRef} />
        </div>
      ) : null}

      {herramientas.length > 0 ? (
        <div className="space-y-0.5 pl-4">
          {herramientas.slice(abierto ? 0 : -3).map((e) => (
            <div key={e.id} className={`flex items-start gap-1.5 font-mono text-[11px] leading-relaxed ${e.tipo === 'aviso' ? 'text-amber-300' : 'text-[#A1A1AA]'}`}>
              <span className="w-3 shrink-0 text-center mt-0.5">
                {e.estado === 'en-curso'
                  ? <Loader2 className="w-3 h-3 animate-spin inline text-trama-400" />
                  : e.estado === 'ok'
                    ? <Check className="w-3 h-3 inline text-emerald-400" />
                    : '·'}
              </span>
              <span className="break-words min-w-0">{e.texto}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
