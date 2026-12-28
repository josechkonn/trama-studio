import React from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import { PASTILLA, PASTILLA_ICONO, PastillaSelect } from './Pastilla';
import type { FormatoCap } from '../../../resources/motor/interfaz/capacidades.mjs';

interface ControlFormatoProps {
  formato: 'horizontal' | 'vertical';
  /** Formats the style allows; one format shows a fixed label instead of a select. */
  formatos: FormatoCap[];
  onChange: (formato: 'horizontal' | 'vertical') => void;
}

const ETIQUETAS: Record<FormatoCap, string> = { horizontal: '16:9 YouTube', vertical: '9:16 Shorts' };

export const ControlFormato: React.FC<ControlFormatoProps> = ({ formato, formatos, onChange }) => {
  const Icono = formato === 'horizontal' ? Monitor : Smartphone;
  const icono = <Icono className={PASTILLA_ICONO} />;
  if (formatos.length === 1) return <span className={`${PASTILLA} pointer-events-none`}>{icono}{ETIQUETAS[formatos[0]]}</span>;
  return (
    <PastillaSelect
      etiqueta="Formato" icono={icono} valor={formato} texto={ETIQUETAS[formato]}
      opciones={(['horizontal', 'vertical'] as const).filter((f) => formatos.includes(f)).map((f) => ({ valor: f, texto: ETIQUETAS[f] }))}
      onChange={(v) => onChange(v as 'horizontal' | 'vertical')}
    />
  );
};
