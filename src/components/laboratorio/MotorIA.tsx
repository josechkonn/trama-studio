import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Cpu } from 'lucide-react';
import { useCodex, useAntigravity, effortLabel, type CodexModel } from '../../hooks/useCodex';
import { useClaudeCode } from '../../hooks/useClaudeCode';
import { useOtrasIA, nombreCortoModelo } from '../../hooks/useOtrasIA';
import { pedirConectarIA } from '../ConectarIA';

/** Nivel de razonamiento: el que soporta el modelo elegido en la cuenta (low, medium, high, xhigh, max…). */
export type Intensidad = string;

/** Modelos que la cuenta tiene disponibles hoy (Claude, ChatGPT · Codex y Antigravity), igual que en el chat. */
export function useModelosCuenta() {
  const { status: codex } = useCodex();
  const { status: claude } = useClaudeCode();
  const { status: agy } = useAntigravity();
  const { modelos: otras } = useOtrasIA();
  const grupos: { titulo: string; modelos: CodexModel[] }[] = [
    { titulo: 'Claude', modelos: claude?.models || [] },
    { titulo: 'ChatGPT · Codex', modelos: codex?.models || [] },
    { titulo: 'Antigravity', modelos: agy?.models || [] },
    { titulo: 'Más IA', modelos: otras }
  ].filter((g) => g.modelos.length);
  return { grupos, todos: grupos.flatMap((g) => g.modelos) };
}

interface Props {
  modelo: string;
  intensidad: Intensidad;
  onCambiarModelo: (m: string) => void;
  onCambiarIntensidad: (v: Intensidad) => void;
  deshabilitado?: boolean;
}

/**
 * Motor de IA del Laboratorio en un solo control: el modelo y, debajo, solo los niveles de razonamiento que ese
 * modelo soporta en la cuenta. Mismo lenguaje que el selector del chat del Director.
 */
export const MotorIA: React.FC<Props> = ({ modelo, intensidad, onCambiarModelo, onCambiarIntensidad, deshabilitado }) => {
  const { grupos, todos } = useModelosCuenta();
  const [abierto, setAbierto] = useState(false);
  // Un desplegable por agente: lo que el usuario abre o cierra manda; si no, está abierto el del modelo activo.
  const [plegados, setPlegados] = useState<Record<string, boolean>>({});
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (!raiz.current?.contains(e.target as Node)) setAbierto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', tecla); };
  }, [abierto]);
  useEffect(() => { if (deshabilitado) setAbierto(false); }, [deshabilitado]);

  const actual = todos.find((m) => m.id === modelo);
  const niveles = actual?.efforts || [];
  const nombre = actual?.name || nombreCortoModelo(modelo) || 'Elegir modelo';

  const elegirModelo = (m: CodexModel) => {
    onCambiarModelo(m.id);
    if (!m.efforts.some((n) => n.id === intensidad)) {
      onCambiarIntensidad(m.defaultEffort || (m.efforts.some((n) => n.id === 'medium') ? 'medium' : m.efforts[0]?.id) || '');
    }
  };

  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        disabled={deshabilitado}
        onClick={() => setAbierto((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        title="Motor de IA y nivel de razonamiento"
        className={`group inline-flex items-center gap-2 pl-2.5 pr-2 py-1.5 rounded-lg border text-[12px] transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
          abierto ? 'border-slate-500 bg-slate-800' : 'border-slate-700 bg-slate-900 hover:border-slate-500 hover:bg-slate-800/70'
        }`}
      >
        <Cpu className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
        <span className="font-semibold text-slate-100 max-w-[180px] truncate">{nombre}</span>
        {niveles.length ? (
          <span className="text-slate-400">{effortLabel(intensidad) || 'Auto'}</span>
        ) : null}
        <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>

      {abierto ? (
        <div className="absolute left-0 top-full mt-2 z-50 w-[320px] rounded-2xl border border-slate-600/80 bg-slate-900 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.9)] ring-1 ring-white/5 overflow-hidden">
          <div className="max-h-[min(50vh,340px)] overflow-y-auto p-1.5 [scrollbar-width:thin]" role="listbox" aria-label="Modelos de tu cuenta">
            {grupos.length === 0 ? (
              <div className="px-3 py-4 space-y-2 text-[12px] text-slate-400">
                <p>Todavía no hay ninguna IA conectada.</p>
                <button type="button" onClick={() => { setAbierto(false); pedirConectarIA(); }} className="h-8 px-3 rounded-lg bg-trama-600 hover:bg-trama-700 text-white font-medium transition-colors">Conectar una IA</button>
              </div>
            ) : grupos.map((g) => {
              const contieneActivo = g.modelos.some((m) => m.id === modelo);
              const desplegado = plegados[g.titulo] ?? contieneActivo;
              return (
                <div key={g.titulo} className="mb-0.5 last:mb-0">
                  <button
                    type="button"
                    aria-expanded={desplegado}
                    onClick={() => setPlegados((p) => ({ ...p, [g.titulo]: !desplegado }))}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left hover:bg-slate-800/70 transition-colors"
                  >
                    <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform ${desplegado ? '' : '-rotate-90'}`} />
                    <span className="flex-1 text-[12px] font-medium text-slate-400">{g.titulo}</span>
                    {!desplegado && contieneActivo ? <span className="w-1.5 h-1.5 rounded-full bg-slate-300" title="Modelo activo" /> : null}
                    <span className="text-[11px] font-semibold text-slate-500 tabular-nums">{g.modelos.length}</span>
                  </button>
                  {desplegado ? g.modelos.map((m) => {
                    const activo = m.id === modelo;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="option"
                        aria-selected={activo}
                        onClick={() => elegirModelo(m)}
                        className={`w-full flex items-start gap-2 pl-7 pr-2.5 py-2 rounded-lg text-left transition-colors ${activo ? 'bg-slate-800' : 'hover:bg-slate-800'}`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className={`block text-[13px] leading-tight truncate ${activo ? 'font-semibold text-slate-100' : 'text-slate-200'}`}>{m.name}</span>
                        </span>
                        <span className="mt-0.5 w-4 flex-shrink-0">{activo ? <Check className="w-4 h-4 text-amber-400" /> : null}</span>
                      </button>
                    );
                  }) : null}
                </div>
              );
            })}
          </div>

          <div className="border-t border-slate-700/80 bg-slate-950/50 px-3 py-2.5">
            <p className="text-[12px] text-slate-500 mb-2">
              Razonamiento
            </p>
            {niveles.length ? (
              <>
                <div className="flex gap-0.5 rounded-lg bg-slate-800/80 p-0.5" role="radiogroup" aria-label="Nivel de razonamiento">
                  {niveles.map((n) => {
                    const activo = n.id === intensidad;
                    return (
                      <button
                        key={n.id}
                        type="button"
                        role="radio"
                        aria-checked={activo}
                        onClick={() => onCambiarIntensidad(n.id)}
                        title={n.description}
                        className={`flex-1 min-w-0 px-1.5 py-1 rounded-md text-[11px] font-semibold truncate transition-colors ${
                          activo ? 'bg-amber-400 text-slate-950 shadow-sm' : 'text-slate-400 hover:text-slate-100'
                        }`}
                      >
                        {effortLabel(n.id)}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="text-[11px] leading-snug text-slate-500">Este modelo no ofrece niveles de razonamiento: usa el suyo por defecto.</p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
};
