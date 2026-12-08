import React from 'react';
import { Flame } from 'lucide-react';

interface ToggleModoCreadorProps {
  activo: boolean;
  onToggle: () => void;
}

export const ToggleModoCreador: React.FC<ToggleModoCreadorProps> = ({ activo, onToggle }) => (
  <button
    type="button"
    onClick={onToggle}
    aria-pressed={activo}
    className={`px-2.5 py-1.5 rounded-control border flex items-center gap-1.5 transition-colors font-medium ${
      activo
        ? 'bg-slate-800 text-slate-100 border-slate-600'
        : 'border-slate-700 text-slate-400 hover:border-slate-500 hover:text-slate-200'
    }`}
    title={
      activo
        ? 'Modo Creador ACTIVADO: analiza tendencias del nicho, tu cuenta de TikTok y te da recomendaciones antes de generar. Haz clic para desactivar.'
        : 'Activar Modo Creador: analiza tendencias del nicho, tu cuenta de TikTok y recomienda tema y fórmula antes de generar.'
    }
  >
    <Flame className={`w-3.5 h-3.5 ${activo ? 'text-amber-400' : ''}`} />
    <span>Modo Creador</span>
  </button>
);
