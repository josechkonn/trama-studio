import React from 'react';
import { Sun, Moon, Sparkles, Settings2, Plus, Check } from 'lucide-react';
import { StageFase } from '../types';

interface TitleBarProps {
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  activeProjectTitle: string;
  etapaActual: StageFase;
  activeStage?: StageFase;
  onSelectStage?: (stage: StageFase) => void;
  hasStarted: boolean;
  onOpenSettings: () => void;
  onNewProject: () => void;
  totalWorkMs: number;
  activeWork?: { label: string; elapsedMs: number };
}

export const TitleBar: React.FC<TitleBarProps> = ({ 
  darkMode, 
  setDarkMode, 
  activeProjectTitle,
  etapaActual,
  activeStage,
  onSelectStage,
  hasStarted,
  onOpenSettings,
  onNewProject,
  totalWorkMs,
  activeWork
}) => {
  // Las 5 etapas humanas de producción: Idea -> Guion -> Voz -> Video -> Entrega
  const sequenceStages: { id: StageFase; label: string }[] = [
    { id: 'idea', label: 'Idea' },
    { id: 'guion', label: 'Guion' },
    { id: 'voz', label: 'Voz' },
    { id: 'video', label: 'Video' },
    { id: 'entrega', label: 'Entrega' },
  ];

  const currentStageIndex = sequenceStages.findIndex(s => s.id === etapaActual);
  const selectedStage = activeStage || etapaActual;

  return (
    <header className={`h-14 px-5 flex items-center justify-between border-b select-none transition-colors duration-200 z-40 ${
      darkMode 
        ? 'bg-[#141416]/95 border-slate-800 text-slate-100' 
        : 'bg-[#FFFFFF]/95 border-slate-200 text-slate-900'
    } backdrop-blur-2xl app-drag`}>
      {/* Spacer izquierdo para los semáforos NATIVOS de macOS (sin duplicados) */}
      <div className="flex items-center space-x-3 w-64 flex-shrink-0 no-drag">
        {/* Espacio reservado para los botones de ventana nativos de macOS */}
        <div className="w-16 h-full flex-shrink-0" />

        {/* Botón Nuevo Proyecto */}
        <button
          onClick={onNewProject}
          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/30 flex items-center space-x-1.5 transition-all active:scale-95 shadow-sm"
          title="Crear un nuevo proyecto / chat independiente"
        >
          <Plus className="w-4 h-4" />
          <span>Nuevo Proyecto</span>
        </button>
      </div>

      {/* Centro: Barra de Secuencia Humana y Navegación entre Etapas */}
      {hasStarted ? (
        <div className="flex items-center justify-center flex-1 max-w-2xl no-drag animate-fadeIn">
          <div className={`px-3 py-1 rounded-full border flex items-center space-x-2 ${
            darkMode 
              ? 'bg-slate-900/90 border-slate-800 text-slate-200' 
              : 'bg-slate-100 border-slate-200 text-slate-800'
          }`}>
            {sequenceStages.map((stage, idx) => {
              const isCompleted = idx < currentStageIndex;
              const isCurrent = stage.id === etapaActual;
              const isSelected = stage.id === selectedStage;
              return (
                <React.Fragment key={stage.id}>
                  <button
                    onClick={() => onSelectStage && onSelectStage(stage.id)}
                    className={`flex items-center space-x-1.5 px-3 py-1 rounded-full transition-all group ${
                      isSelected
                        ? 'bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/20'
                        : isCurrent
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : isCompleted
                            ? 'text-slate-200 hover:bg-slate-800/60'
                            : 'text-slate-500 hover:text-slate-300'
                    }`}
                    title={`Ver qué sacó de la etapa de ${stage.label}`}
                  >
                    <div className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-black transition-all ${
                      isSelected
                        ? 'bg-slate-950 text-amber-400'
                        : isCompleted
                          ? 'bg-emerald-500 text-slate-950'
                          : isCurrent
                            ? 'bg-amber-500 text-slate-950 ring-2 ring-amber-400/50'
                            : darkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-300 text-slate-600'
                    }`}>
                      {isCompleted ? <Check className="w-2.5 h-2.5 stroke-[3]" /> : idx + 1}
                    </div>
                    <span className="text-xs tracking-tight">
                      {stage.label}
                    </span>
                  </button>

                  {idx < sequenceStages.length - 1 && (
                    <span className="text-slate-700 font-bold text-xs select-none">→</span>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center flex-1 no-drag">
          <div className="flex items-center space-x-2 text-slate-400">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-xs font-semibold tracking-wide text-slate-300 truncate max-w-md">
              {activeProjectTitle}
            </span>
          </div>
        </div>
      )}

      {/* Acciones Derecha: Botón de Opciones & Settings + Switch Día/Noche */}
      <div className="flex items-center space-x-3 w-auto min-w-64 justify-end flex-shrink-0 no-drag">
        <div className={`text-right leading-tight ${darkMode ? 'text-slate-300' : 'text-slate-600'}`} title={activeWork ? `${activeWork.label} · tiempo acumulado del proyecto` : 'Tiempo acumulado de trabajos de este proyecto'}>
          <div className="text-[10px] uppercase tracking-wide text-slate-500">{activeWork ? 'Trabajando · total' : 'Tiempo total'}</div>
          <div className="text-xs font-mono font-semibold tabular-nums">
            {formatWorkTime(totalWorkMs + (activeWork?.elapsedMs || 0))}
          </div>
        </div>
        {/* Botón de Opciones */}
        <button
          onClick={onOpenSettings}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border flex items-center space-x-1.5 transition-all shadow-sm ${
            darkMode 
              ? 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-200 hover:text-white' 
              : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800 hover:text-black'
          }`}
          title="Opciones, Modelos de IA y Conexiones"
        >
          <Settings2 className="w-4 h-4 text-amber-400" />
          <span>Opciones</span>
        </button>

        {/* Selector Modo Día / Noche */}
        <button
          onClick={() => setDarkMode(!darkMode)}
          className={`p-2 rounded-xl border transition-all ${
            darkMode 
              ? 'bg-slate-800/80 border-slate-700 text-amber-400 hover:bg-slate-700' 
              : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
          }`}
          title={darkMode ? "Cambiar a Modo Día" : "Cambiar a Modo Noche"}
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};

function formatWorkTime(ms: number): string {
  const totalSeconds = Math.floor(Math.max(0, ms) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? `${minutes} min ${seconds} s` : `${seconds} s`;
}
