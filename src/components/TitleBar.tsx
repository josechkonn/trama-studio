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
    <header className={`h-13 py-2 px-4 flex items-center justify-between border-b select-none transition-colors duration-150 z-40 ${
      darkMode 
        ? 'bg-dark-surface border-dark-border-subtle text-[#F4F1EC]' 
        : 'bg-light-surface border-light-border-subtle text-[#141417]'
    } app-drag`}>
      {/* Spacer izquierdo para los semáforos NATIVOS de macOS (sin duplicados) */}
      <div className="flex items-center space-x-3 w-64 flex-shrink-0 no-drag">
        <div className="w-16 h-full flex-shrink-0" />

        {/* Botón Nuevo Proyecto — Tally Red */}
        <button
          onClick={onNewProject}
          className={`h-[32px] px-3 rounded-control text-xs font-medium flex items-center space-x-1.5 transition-colors duration-150 active:scale-[0.98] border ${
            darkMode
              ? 'bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] border-white/10'
              : 'bg-trama-600 hover:bg-trama-700 text-white border-black/10'
          }`}
          title="Crear un nuevo proyecto / chat independiente"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Nuevo Proyecto</span>
        </button>
      </div>

      {/* Centro: Barra de Secuencia Humana y Navegación entre Etapas */}
      {hasStarted ? (
        <div className="flex items-center justify-center flex-1 max-w-2xl no-drag">
          <div className={`p-1 rounded-panel border flex items-center space-x-1 ${
            darkMode 
              ? 'bg-dark-base border-dark-border text-[#F4F1EC]' 
              : 'bg-light-elevated border-light-border text-[#141417]'
          }`}>
            {sequenceStages.map((stage, idx) => {
              const isCompleted = idx < currentStageIndex;
              const isCurrent = stage.id === etapaActual;
              const isSelected = stage.id === selectedStage;
              return (
                <React.Fragment key={stage.id}>
                  <button
                    onClick={() => onSelectStage && onSelectStage(stage.id)}
                    className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-control transition-colors duration-150 text-xs font-medium ${
                      isSelected
                        ? darkMode
                          ? 'bg-trama-500 text-[#F4F1EC] font-semibold'
                          : 'bg-trama-600 text-white font-semibold'
                        : isCurrent
                          ? darkMode
                            ? 'bg-trama-500/15 text-trama-400 border border-trama-500/35'
                            : 'bg-trama-600/10 text-trama-700 border border-trama-600/30'
                          : isCompleted
                            ? darkMode
                              ? 'text-[#F4F1EC] hover:bg-dark-elevated'
                              : 'text-[#141417] hover:bg-light-card'
                            : darkMode
                              ? 'text-[#63636E] hover:text-[#A1A1AA]'
                              : 'text-[#8A8A94] hover:text-[#575760]'
                    }`}
                    title={`Ver qué sacó de la etapa de ${stage.label}`}
                  >
                    <div className={`w-4 h-4 rounded-clip flex items-center justify-center text-[10px] font-mono font-semibold tabular-nums transition-colors ${
                      isSelected
                        ? 'bg-black/25 text-white'
                        : isCompleted
                          ? 'bg-emerald-500/20 text-emerald-500'
                          : isCurrent
                            ? darkMode ? 'bg-trama-500/25 text-trama-400' : 'bg-trama-600/20 text-trama-700'
                            : darkMode ? 'bg-dark-elevated text-[#A1A1AA]' : 'bg-light-card text-[#575760]'
                    }`}>
                      {isCompleted ? <Check className="w-2.5 h-2.5 stroke-[3]" /> : idx + 1}
                    </div>
                    <span className="tracking-tight">
                      {stage.label}
                    </span>
                  </button>

                  {idx < sequenceStages.length - 1 && (
                    <span className={`text-[10px] select-none px-0.5 ${darkMode ? 'text-[#63636E]' : 'text-[#8A8A94]'}`}>/</span>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center flex-1 no-drag">
          <div className={`flex items-center space-x-2 ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}>
            <Sparkles className={`w-3.5 h-3.5 ${darkMode ? 'text-trama-400' : 'text-trama-600'}`} />
            <span className={`text-[13px] font-semibold tracking-tight truncate max-w-md ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>
              {activeProjectTitle}
            </span>
          </div>
        </div>
      )}

      {/* Acciones Derecha: Telemetría + Opciones + Switch Día/Noche */}
      <div className="flex items-center space-x-2.5 w-auto min-w-64 justify-end flex-shrink-0 no-drag">
        <div
          className={`text-right leading-tight pr-1 ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}
          title={activeWork ? `${activeWork.label} · tiempo acumulado del proyecto` : 'Tiempo acumulado de trabajos de este proyecto'}
        >
          <div className={`text-[10px] uppercase tracking-[0.06em] font-semibold flex items-center justify-end gap-1.5 ${darkMode ? 'text-[#63636E]' : 'text-[#8A8A94]'}`}>
            {activeWork && <span className="w-1.5 h-1.5 rounded-full bg-trama-400 animate-pulse" />}
            <span>{activeWork ? 'Trabajando' : 'Tiempo total'}</span>
          </div>
          <div className={`text-xs font-mono font-medium tabular-nums ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>
            {formatWorkTime(totalWorkMs + (activeWork?.elapsedMs || 0))}
          </div>
        </div>

        {/* Botón de Opciones */}
        <button
          onClick={onOpenSettings}
          className={`h-[32px] px-3 rounded-control text-xs font-medium border flex items-center space-x-1.5 transition-colors duration-150 ${
            darkMode 
              ? 'bg-dark-elevated hover:border-dark-border-strong border-dark-border text-[#F4F1EC]' 
              : 'bg-light-card hover:bg-light-elevated border-light-border text-[#141417]'
          }`}
          title="Opciones, Modelos de IA y Conexiones"
        >
          <Settings2 className={`w-3.5 h-3.5 ${darkMode ? 'text-trama-400' : 'text-trama-600'}`} />
          <span>Opciones</span>
        </button>

        {/* Selector Modo Día / Noche */}
        <button
          onClick={() => setDarkMode(!darkMode)}
          className={`h-[32px] w-[32px] rounded-control border flex items-center justify-center transition-colors duration-150 ${
            darkMode 
              ? 'bg-dark-elevated border-dark-border text-[#A1A1AA] hover:text-[#F4F1EC] hover:border-dark-border-strong' 
              : 'bg-light-card border-light-border text-[#575760] hover:text-[#141417] hover:bg-light-elevated'
          }`}
          title={darkMode ? 'Cambiar a Modo Día (Film-Lab Light Table)' : 'Cambiar a Modo Noche (Cinema Grading Bay)'}
          aria-label={darkMode ? 'Cambiar a Modo Día' : 'Cambiar a Modo Noche'}
        >
          {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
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
