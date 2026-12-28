import React from 'react';
import { Flame } from 'lucide-react';
import { PASTILLA, PASTILLA_ACTIVA, PASTILLA_ICONO } from './Pastilla';

interface ToggleModoCreadorProps {
  activo: boolean;
  onToggle: () => void;
  /** Icon only, for the narrow side chat. */
  compacto?: boolean;
}

export const ToggleModoCreador: React.FC<ToggleModoCreadorProps> = ({ activo, onToggle, compacto }) => (
  <button
    type="button"
    onClick={onToggle}
    aria-pressed={activo}
    aria-label="Modo Creador"
    className={`${PASTILLA} ${activo ? PASTILLA_ACTIVA : ''}`}
    title={
      activo
        ? 'Modo Creador ACTIVADO: analiza tendencias del nicho, tu cuenta de TikTok y te da recomendaciones antes de generar. Haz clic para desactivar.'
        : 'Activar Modo Creador: analiza tendencias del nicho, tu cuenta de TikTok y recomienda tema y fórmula antes de generar.'
    }
  >
    <Flame className={activo ? 'w-3.5 h-3.5 flex-shrink-0 text-trama-500' : PASTILLA_ICONO} />
    {!compacto && <span>Modo Creador</span>}
  </button>
);
