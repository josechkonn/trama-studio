import React from 'react';
import { Mic, Volume2 } from 'lucide-react';
import { VoiceSelectorPopover, type VoiceSelectorPopoverProps } from '../VoiceSelectorPopover';
import type { ModoVozCap } from '../../../resources/motor/interfaz/capacidades.mjs';

interface ControlVozProps {
  origen: 'sintetica' | 'grabacion';
  modos: ModoVozCap[];
  voz: Omit<VoiceSelectorPopoverProps, 'modosPermitidos' | 'placement'>;
  ejemploVoz: boolean;
  onToggleEjemploVoz: () => void;
}

/** Voice control of the input bar: the creator's own recorded voice, or the synthetic voice picker. */
export const ControlVoz: React.FC<ControlVozProps> = ({ origen, modos, voz, ejemploVoz, onToggleEjemploVoz }) => {
  if (origen !== 'grabacion') {
    return <VoiceSelectorPopover {...voz} modosPermitidos={modos} placement="input" />;
  }
  return (
    <>
      <div className="flex items-center gap-1.5 border border-slate-700 rounded-control px-2.5 py-1.5 text-slate-200" title="Tu voz grabada en cámara/micrófono se limpia automáticamente con DeepFilterNet + Pedalboard a -16 LUFS">
        <Mic className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
        <span className="text-[12px] font-medium text-slate-200">Tu voz real · Estudio Pro</span>
      </div>
      <button
        type="button"
        onClick={onToggleEjemploVoz}
        title="Activa o desactiva generar una voz guía con emoción e intensidad partida para cada escena en la fase de Idea/Croquis"
        className={`flex items-center gap-1.5 rounded-control px-2.5 py-1.5 border text-[12px] font-medium transition-colors cursor-pointer ${
          ejemploVoz
            ? 'bg-slate-800 text-slate-100 border-slate-500'
            : 'border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-500'
        }`}
      >
        <Volume2 className={`w-3.5 h-3.5 flex-shrink-0 ${ejemploVoz ? 'text-slate-200' : 'text-slate-400'}`} />
        <span>Ejemplo voz</span>
        <span className={`text-[11px] font-mono tabular-nums ${ejemploVoz ? 'text-emerald-400' : 'text-slate-500'}`}>
          {ejemploVoz ? 'ON' : 'OFF'}
        </span>
      </button>
      {ejemploVoz && <VoiceSelectorPopover {...voz} modosPermitidos={modos} placement="input" />}
    </>
  );
};
