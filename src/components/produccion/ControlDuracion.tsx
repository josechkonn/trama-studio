import React from 'react';
import { Clock } from 'lucide-react';
import { PASTILLA_ICONO, PastillaSelect } from './Pastilla';

interface ControlDuracionProps {
  /** Duration the user picked, in seconds. */
  valor: number;
  opciones: number[];
  palabrasPorSegundo: number;
  onChange: (segundos: number) => void;
}

const etiquetaDuracion = (secs: number) => secs < 120 ? `${secs}s` : `${secs / 60} min`;

export const ControlDuracion: React.FC<ControlDuracionProps> = ({ valor, opciones, palabrasPorSegundo, onChange }) => (
  <PastillaSelect
    etiqueta="Duración" icono={<Clock className={PASTILLA_ICONO} />} valor={String(valor)} texto={etiquetaDuracion(valor)}
    opciones={(opciones.includes(valor) ? opciones : [...opciones, valor].sort((a, b) => a - b)).map((secs) => ({
      valor: String(secs), texto: `${etiquetaDuracion(secs)} (~${Math.round(secs * palabrasPorSegundo).toLocaleString('es')} palabras)`
    }))}
    onChange={(v) => onChange(Number(v))}
  />
);
