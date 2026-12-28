import React from 'react';
import { Mic, Volume2 } from 'lucide-react';
import { VoiceSelectorPopover, type VoiceSelectorPopoverProps } from '../VoiceSelectorPopover';
import { PASTILLA, PASTILLA_ACTIVA, PASTILLA_ICONO } from './Pastilla';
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
      <div className={`${PASTILLA} pointer-events-none`}>
        <Mic className={PASTILLA_ICONO} />
        <span>Tu voz</span>
      </div>
      <button
        type="button"
        onClick={onToggleEjemploVoz}
        title="Genera una voz de ejemplo para cada escena antes de grabar"
        aria-pressed={ejemploVoz}
        className={`${PASTILLA} ${ejemploVoz ? PASTILLA_ACTIVA : ''}`}
      >
        <Volume2 className={PASTILLA_ICONO} />
        <span>Voz guía</span>
      </button>
      {ejemploVoz && <VoiceSelectorPopover {...voz} modosPermitidos={modos} placement="input" />}
    </>
  );
};
