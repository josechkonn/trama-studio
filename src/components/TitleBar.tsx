import React from 'react';
import { Sun, Moon, Cpu, Radio, Film, Sparkles, Settings2, Plus, Check } from 'lucide-react';
import { StageFase } from '../types';

interface TitleBarProps {
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  activeProjectTitle: string;
  etapaActual: StageFase;
  onOpenSettings: () => void;
  onNewProject: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({ 
  darkMode, 
  setDarkMode, 
  activeProjectTitle,
  etapaActual,
  onOpenSettings,
  onNewProject
}) => {
  // Las 5 etapas humanas solicitadas: Idea -> Guion -> Voz -> Video -> Entrega
  const sequenceStages: { id: StageFase; label: string }[] = [
    { id: 'idea', label: 'Idea' },
    { id: 'guion', label: 'Guion' },
    { id: 'voz', label: 'Voz' },
    { id: 'video', label: 'Video' },
    { id: 'entrega', label: 'Entrega' },
  ];

  const currentStageIndex = sequenceStages.findIndex(s => s.id === etapaActual);

  return (
    <header className={`h-12 px-4 flex items-center justify-between border-b select-none transition-colors duration-200 z-40 ${
      darkMode 
        ? 'bg-[#080B12]/90 border-slate-800 text-slate-200' 
        : 'bg-[#FFFFFF]/95 border-slate-200 text-slate-800'
    } backdrop-blur-2xl app-drag`}>
      {/* Spacer izquierdo para los semáforos NATIVOS de macOS (Sin dibujar círculos falsos) */}
      <div className="flex items-center space-x-3 w-56 flex-shrink-0 no-drag">
        {/* Espacio reservado para los semáforos de macOS */}
        <div className="w-16 h-full flex-shrink-0" />

        {/* Botón Nuevo Proyecto / Nuevo Chat */}
        <button
          onClick={onNewProject}
          className="px-2.5 py-1 rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/30 flex items-center space-x-1.5 transition-all active:scale-95 shadow-sm"
          title="Crear un nuevo proyecto / chat independiente"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Nuevo Proyecto</span>
        </button>
      </div>

      {/* Centro: Barra de Secuencia Humana (Idea -> Guion -> Voz -> Video -> Entrega) */}
      <div className="flex items-center justify-center flex-1 max-w-xl no-drag">
        <div className={`px-4 py-1.5 rounded-full text-xs font-medium border flex items-center space-x-3 ${
          darkMode 
            ? 'bg-slate-900/60 border-slate-800 text-slate-300' 
            : 'bg-slate-100/80 border-slate-200 text-slate-700'
        }`}>
          {sequenceStages.map((stage, idx) => {
            const isCompleted = idx < currentStageIndex;
            const isCurrent = idx === currentStageIndex;
            return (
              <React.Fragment key={stage.id}>
                <div className="flex items-center space-x-1.5">
                  <div className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold transition-all ${
                    isCompleted
                      ? 'bg-emerald-500 text-slate-950'
                      : isCurrent
                        ? 'bg-amber-500 text-slate-950 ring-2 ring-amber-400/50 animate-pulse'
                        : darkMode ? 'bg-slate-800 text-slate-500' : 'bg-slate-200 text-slate-500'
                  }`}>
                    {isCompleted ? <Check className="w-2.5 h-2.5" /> : idx + 1}
                  </div>
                  <span className={`font-semibold tracking-wide ${
                    isCurrent 
                      ? 'text-amber-400 font-bold' 
                      : isCompleted ? 'text-slate-200' : 'text-slate-500'
                  }`}>
                    {stage.label}
                  </span>
                </div>

                {idx < sequenceStages.length - 1 && (
                  <span className="text-slate-600 font-mono text-[10px]">→</span>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Acciones Derecha: Botón de Opciones & Settings + Switch Día/Noche */}
      <div className="flex items-center space-x-2.5 w-56 justify-end flex-shrink-0 no-drag">
        {/* Botón de Opciones y Settings Completo */}
        <button
          onClick={onOpenSettings}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center space-x-1.5 transition-all ${
            darkMode 
              ? 'bg-slate-800/80 hover:bg-slate-700/80 border-slate-700 text-slate-200 hover:text-white' 
              : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700 hover:text-black'
          }`}
          title="Abrir Opciones, Modelos de Antigravity y Conexiones"
        >
          <Settings2 className="w-3.5 h-3.5 text-amber-400" />
          <span>Opciones</span>
        </button>

        {/* Selector Modo Día / Noche */}
        <button
          onClick={() => setDarkMode(!darkMode)}
          className={`p-1.5 rounded-xl border transition-all ${
            darkMode 
              ? 'bg-slate-800/80 border-slate-700 text-amber-400 hover:bg-slate-700' 
              : 'bg-slate-100 border-slate-300 text-slate-600 hover:bg-slate-200'
          }`}
          title={darkMode ? "Cambiar a Modo Día" : "Cambiar a Modo Noche"}
        >
          {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>
      </div>
    </header>
  );
};
