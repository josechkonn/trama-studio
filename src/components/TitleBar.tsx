import React, { useEffect, useState } from 'react';
import { Sun, Moon, Sparkles, Check, Clock } from 'lucide-react';
import { StageFase } from '../types';
import { barraEtapas, type EtapaEstiloProyecto, type ProgresoProceso } from '../etapasEstilo';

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
  activeWork?: { label: string; startedAt: number };
  etapasEstilo?: EtapaEstiloProyecto[];
  /** Real progress of the style's process; when present the bar marks stages by what is actually done. */
  progresoProceso?: ProgresoProceso | null;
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
  activeWork,
  etapasEstilo,
  progresoProceso
}) => {
  // The running clock lives here: only the title bar re-renders every second, not the whole studio.
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (!activeWork) return;
    setAhora(Date.now());
    const id = window.setInterval(() => setAhora(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeWork?.startedAt]);
  // The 5 native phases, or the Laboratorio style's own stages (each opens the panel of its phase).
  const sequenceStages = barraEtapas(etapasEstilo, etapaActual, undefined, progresoProceso);
  const selectedStage = activeStage || etapaActual;

  return (
    <header className={`h-13 py-2 px-4 flex items-center justify-between border-b select-none transition-colors duration-150 z-40 ${
      darkMode 
        ? 'bg-dark-surface border-dark-border-subtle text-[#F4F1EC]' 
        : 'bg-light-surface border-light-border-subtle text-[#141417]'
    } app-drag`}>
      {/* Spacer izquierdo para los semáforos NATIVOS de macOS (sin duplicados) */}
      <div className="w-40 flex-shrink-0" />

      {/* Centro: Barra de Secuencia Humana y Navegación entre Etapas */}
      {hasStarted ? (
        <div className="flex items-center justify-center flex-1 max-w-2xl no-drag">
          <div className={`p-0.5 rounded-control flex items-center gap-0.5 ${
            darkMode ? 'bg-dark-base text-[#F4F1EC]' : 'bg-light-elevated text-[#141417]'
          }`}>
            {sequenceStages.map((stage, idx) => {
              const isCompleted = stage.completada;
              const isCurrent = stage.actual;
              const isSelected = stage.fase === selectedStage && (stage.actual || !sequenceStages.some(s => s.actual && s.fase === stage.fase));
              return (
                <React.Fragment key={stage.key}>
                  <button
                    onClick={() => onSelectStage && onSelectStage(stage.fase)}
                    className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-control transition-colors duration-150 text-[13px] font-medium ${
                      isSelected
                        ? darkMode
                          ? 'bg-dark-elevated text-[#F4F1EC] font-semibold'
                          : 'bg-light-card text-[#141417] font-semibold'
                        : isCurrent
                          ? darkMode
                            ? 'text-[#F4F1EC] hover:bg-dark-elevated'
                            : 'text-[#141417] hover:bg-light-card'
                          : isCompleted
                            ? darkMode
                              ? 'text-[#F4F1EC] hover:bg-dark-elevated'
                              : 'text-[#141417] hover:bg-light-card'
                            : darkMode
                              ? 'text-[#63636E] hover:text-[#A1A1AA]'
                              : 'text-[#8A8A94] hover:text-[#575760]'
                    }`}
                    title={stage.detalle ? `${stage.label}: ${stage.detalle}` : `Ver qué sacó de la etapa de ${stage.label}`}
                  >
                    <div className={`w-4 h-4 rounded-clip flex items-center justify-center text-[11px] font-mono font-semibold tabular-nums transition-colors ${
                      isCompleted
                        ? 'text-emerald-500'
                        : isCurrent
                          ? darkMode ? 'bg-trama-500 text-[#F4F1EC]' : 'bg-trama-600 text-white'
                          : darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'
                    }`}>
                      {isCompleted ? <Check className="w-2.5 h-2.5 stroke-[3]" /> : idx + 1}
                    </div>
                    <span className="tracking-tight">
                      {stage.label}
                    </span>
                  </button>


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
      <div className="flex items-center gap-2 w-40 justify-end flex-shrink-0 no-drag">
        <div
          className={`flex items-center gap-1.5 text-[12px] font-mono tabular-nums ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}
          title={activeWork ? `${activeWork.label} · tiempo acumulado del proyecto` : 'Tiempo acumulado de trabajos de este proyecto'}
        >
          {activeWork ? <span className="w-1.5 h-1.5 rounded-full bg-trama-400 animate-pulse" /> : <Clock className="w-3.5 h-3.5" />}
          {formatWorkTime(totalWorkMs + (activeWork ? Math.max(0, ahora - activeWork.startedAt) : 0))}
        </div>

        {/* Selector Modo Día / Noche */}
        <button
          onClick={() => setDarkMode(!darkMode)}
          className={`h-8 w-8 rounded-control flex items-center justify-center transition-colors duration-150 ${
            darkMode ? 'text-[#A1A1AA] hover:text-[#F4F1EC] hover:bg-dark-elevated' : 'text-[#575760] hover:text-[#141417] hover:bg-light-elevated'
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
