import React from 'react';
import { Box, ChevronDown } from 'lucide-react';
import type { TripoConfig } from '../../types';

interface ControlTripoProps {
  /** The studio keeps the wrapper in the DOM but hidden when the style turns 3D generation off. */
  oculto: boolean;
  contenedorRef: React.RefObject<HTMLDivElement | null>;
  abierto: boolean;
  onToggleAbierto: () => void;
  config: TripoConfig;
  webConectado: boolean;
  webTokens: number;
  modoActivo: boolean;
  onModoActivo: (activo: boolean) => void;
  tipoGeneracion: 'text' | 'image';
  onTipoGeneracion: (tipo: 'text' | 'image') => void;
  onActivarAhora: () => void;
}

export const ControlTripo: React.FC<ControlTripoProps> = ({
  oculto, contenedorRef, abierto, onToggleAbierto, config, webConectado, webTokens,
  modoActivo, onModoActivo, tipoGeneracion, onTipoGeneracion, onActivarAhora
}) => (
  <div className={`relative ${oculto ? 'hidden' : ''}`} ref={contenedorRef}>
    <button
      type="button"
      onClick={onToggleAbierto}
      className={`px-2.5 py-1.5 rounded-control border flex items-center gap-1.5 transition-colors font-medium text-[12px] ${
        modoActivo && (config.enabled || webConectado)
          ? 'bg-slate-800 text-slate-100 border-slate-500'
          : 'border-slate-700 text-slate-300 hover:border-slate-500 hover:text-slate-100'
      }`}
      title="Configurar Generación 3D con Tripo AI"
    >
      <Box className={`w-3.5 h-3.5 ${modoActivo && (config.enabled || webConectado) ? 'text-trama-400' : 'text-slate-400'}`} />
      <span>3D Tripo</span>
      {webConectado && (
        <span className="text-[11px] font-mono tabular-nums text-slate-400">
          {webTokens || 880}
        </span>
      )}
      <ChevronDown className="w-3 h-3 text-slate-400" />
    </button>

    {/* Popover Tripo */}
    {abierto && (
      <div className="absolute bottom-full left-0 mb-2 w-72 rounded-2xl bg-dark-card border border-slate-600/90 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] p-3 z-50 animate-fadeIn space-y-3 select-none">
        <div className="flex items-center justify-between pb-2 border-b border-slate-700/80">
          <span className="text-xs font-bold text-slate-200 flex items-center space-x-1.5">
            <Box className="w-4 h-4 text-amber-400" />
            <span>Generador Tripo 3D AI</span>
          </span>
          <span className="text-[11px] font-mono text-amber-400 font-bold">
            {webConectado ? 'Web ⚡' + (webTokens || 880) : config.modelVersion}
          </span>
        </div>

        {!config.enabled && !webConectado ? (
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
            <p className="text-xs text-slate-400 leading-relaxed">
              Módulo Tripo 3D inactivo. Puedes habilitarlo o vincular tu cuenta web en Opciones & Configuración.
            </p>
            <button
              type="button"
              onClick={onActivarAhora}
              className="w-full py-1.5 rounded-lg text-xs font-bold bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] transition-colors"
            >
              Activar Ahora
            </button>
          </div>
        ) : (
          <div className="space-y-2 text-xs">
            <label className="flex items-center justify-between p-2 rounded-xl bg-slate-900 border border-slate-800 cursor-pointer">
              <span className="font-semibold text-slate-200">Generar 3D en este chat</span>
              <input
                type="checkbox"
                checked={modoActivo}
                onChange={(e) => onModoActivo(e.target.checked)}
                className="accent-amber-500 w-4 h-4"
              />
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onTipoGeneracion('text')}
                className={`py-1 px-2 rounded-lg text-xs font-bold border transition-all text-center ${
                  tipoGeneracion === 'text'
                    ? 'bg-trama-500 text-[#F4F1EC] border-amber-400'
                    : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}
              >
                Texto a 3D
              </button>
              <button
                type="button"
                onClick={() => onTipoGeneracion('image')}
                className={`py-1 px-2 rounded-lg text-xs font-bold border transition-all text-center ${
                  tipoGeneracion === 'image'
                    ? 'bg-trama-500 text-[#F4F1EC] border-amber-400'
                    : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}
              >
                Imagen a 3D
              </button>
            </div>
          </div>
        )}
      </div>
    )}
  </div>
);
