import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  Volume2, 
  VolumeX, 
  Smartphone, 
  Monitor, 
  Sparkles, 
  Camera, 
  Film, 
  Mic, 
  Music, 
  Type, 
  MessageSquare,
  ArrowRight
} from 'lucide-react';
import { VideoProject, StudioPanelId } from '../types';

interface LiveMonitorProps {
  darkMode: boolean;
  project: VideoProject;
  setProject: React.Dispatch<React.SetStateAction<VideoProject>>;
  onNavigateToChat?: () => void;
  onNavigateToPanel?: (panel: StudioPanelId) => void;
}

export const LiveMonitor: React.FC<LiveMonitorProps> = ({ 
  darkMode, 
  project, 
  setProject,
  onNavigateToChat,
  onNavigateToPanel
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const timelineRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const hasScript = Boolean(project.guionData?.escenas && project.guionData.escenas.length > 0);
  const hasVideo = Boolean(project.videoUrl || project.videoGenerado);

  const parseTimeToSeconds = (timeStr: string) => {
    if (!timeStr) return 0;
    const parts = timeStr.split(':').map(Number);
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return parseFloat(timeStr) || 0;
  };

  // Solo cargar escenas si el proyecto las tiene realmente generadas
  const rawEscenas = hasScript ? (project.guionData?.escenas || []) : [];

  const escenas = rawEscenas.map((e, idx) => {
    const start = parseTimeToSeconds(e.tiempoInicio);
    let end = parseTimeToSeconds(e.tiempoFin);
    if (end <= start) end = start + (e.duracionSegundos || 10);
    return {
      ...e,
      startSec: start,
      endSec: end,
      durSec: Math.max(1, end - start),
      color: ['#F59E0B', '#10B981', '#3B82F6', '#8B5CF6', '#EC4899'][idx % 5]
    };
  });

  const totalDuration = hasScript && escenas.length > 0 
    ? (project.duracionSegundos || escenas[escenas.length - 1].endSec)
    : (project.duracionSegundos || 0);

  // Escena activa según el cabezal de tiempo
  const currentSceneIndex = hasScript
    ? Math.max(0, escenas.findIndex(e => currentTime >= e.startSec && currentTime < e.endSec))
    : -1;
  const activeScene = currentSceneIndex >= 0 ? escenas[currentSceneIndex] : null;

  // Reproducción por temporizador o sincronizada con video nativo
  useEffect(() => {
    let interval: any;
    if (isPlaying && totalDuration > 0) {
      if (videoRef.current) {
        videoRef.current.play().catch(() => {});
      }
      interval = setInterval(() => {
        setCurrentTime((prev) => {
          if (prev >= totalDuration) {
            setIsPlaying(false);
            return 0;
          }
          return prev + 0.1;
        });
      }, 100);
    } else {
      if (videoRef.current) {
        videoRef.current.pause();
      }
    }
    return () => clearInterval(interval);
  }, [isPlaying, totalDuration]);

  // Teclado: Espacio para reproducir/pausar (solo si hay contenido)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (totalDuration === 0) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying(prev => !prev);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setCurrentTime(t => Math.max(0, t - 1));
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        setCurrentTime(t => Math.min(totalDuration, t + 1));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [totalDuration]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 30);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
  };

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!timelineRef.current || totalDuration === 0) return;
    const rect = timelineRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const progress = Math.max(0, Math.min(1, clickX / rect.width));
    const newTime = progress * totalDuration;
    setCurrentTime(newTime);
    if (videoRef.current) {
      videoRef.current.currentTime = newTime;
    }
  };

  const isVertical = project.formato === 'vertical';
  const progressPercent = totalDuration > 0 ? Math.min(100, (currentTime / totalDuration) * 100) : 0;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden select-none bg-[#070A12] text-slate-200">
      {/* 1. Barra Superior del Monitor */}
      <div className={`px-6 py-3 border-b flex items-center justify-between select-none ${
        darkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200 text-slate-800'
      } backdrop-blur-xl`}>
        <div className="flex items-center space-x-3 min-w-0">
          {hasScript && activeScene ? (
            <>
              <div className="flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                <Film className="w-3.5 h-3.5" />
                <span>Escena {String(currentSceneIndex + 1).padStart(2, '0')} / {String(escenas.length).padStart(2, '0')}</span>
              </div>
              <span className="text-slate-600">·</span>
              <span className="text-xs sm:text-sm text-slate-300 font-semibold truncate max-w-[280px] sm:max-w-md">
                «{activeScene.nombre}»
              </span>
            </>
          ) : (
            <div className="flex items-center space-x-2 text-xs font-semibold text-slate-400">
              <Film className="w-3.5 h-3.5 text-slate-500" />
              <span>Sin escenas definidas aún</span>
            </div>
          )}
        </div>

        {/* Selector de Formato 16:9 vs 9:16 */}
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setProject(prev => ({ ...prev, formato: 'horizontal' }))}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5 border transition-all ${
              !isVertical 
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm' 
                : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>16:9 YouTube</span>
          </button>

          <button
            onClick={() => setProject(prev => ({ ...prev, formato: 'vertical' }))}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5 border transition-all ${
              isVertical 
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm' 
                : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>9:16 Shorts / Reels</span>
          </button>
        </div>
      </div>

      {/* 2. Canvas Central */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6 bg-[#05070D] relative overflow-hidden min-h-0">
        <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px] opacity-25 pointer-events-none" />

        <div className={`relative rounded-2xl overflow-hidden shadow-2xl border transition-all duration-300 flex flex-col items-center justify-center ${
          isVertical 
            ? 'w-[280px] sm:w-[320px] h-[480px] sm:h-[540px] bg-slate-950 border-slate-800 shadow-amber-500/5' 
            : 'w-full max-w-[680px] sm:max-w-[760px] aspect-video bg-slate-950 border-slate-800 shadow-amber-500/5'
        }`}>
          {/* Caso 1: Video final real renderizado */}
          {project.videoUrl ? (
            <video
              ref={videoRef}
              src={project.videoUrl}
              className="w-full h-full object-cover"
              muted={isMuted}
              playsInline
              onTimeUpdate={(e) => setCurrentTime((e.target as HTMLVideoElement).currentTime)}
            />
          ) : hasScript && activeScene ? (
            /* Caso 2: Guion real activo en previsualización */
            <div className="w-full h-full relative flex flex-col justify-between p-5 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950">
              <div className="flex items-center justify-between z-10">
                <div className="px-3 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/10 text-[11px] font-bold text-white flex items-center space-x-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                  <span>ESCENA {currentSceneIndex + 1}: {activeScene.nombre.toUpperCase()}</span>
                </div>
                <div className="flex items-center space-x-1 text-[10px] text-amber-400 font-mono bg-black/70 backdrop-blur-md px-2.5 py-0.5 rounded-full border border-amber-500/20">
                  <Camera className="w-3 h-3 text-amber-400" />
                  <span>{activeScene.tiempoInicio} → {activeScene.tiempoFin}</span>
                </div>
              </div>

              {/* Centro Visual con datos reales de la escena */}
              <div className="flex-1 flex flex-col items-center justify-center relative my-2">
                {activeScene.elemento3D ? (
                  <div className="w-32 h-32 rounded-2xl bg-amber-500/10 border border-amber-500/30 p-2 flex flex-col items-center justify-center text-center">
                    <Sparkles className="w-6 h-6 text-amber-400 mb-1" />
                    <span className="text-[11px] font-bold text-white">{activeScene.elemento3D}</span>
                    <span className="text-[9px] text-slate-400 font-mono">Modelo 3D</span>
                  </div>
                ) : (
                  <div className="px-4 py-3 rounded-2xl bg-slate-900/80 border border-slate-800 text-center max-w-sm">
                    <Film className="w-6 h-6 text-amber-400 mx-auto mb-1.5 opacity-80" />
                    <span className="text-xs font-bold text-slate-200 block">{activeScene.nombre}</span>
                    <span className="text-[10px] text-slate-400 font-mono block mt-0.5">{activeScene.direccionVisual}</span>
                  </div>
                )}

                {/* Subtítulo real de la escena actual */}
                {activeScene.locucion && (
                  <div className="mt-5 px-5 py-2.5 rounded-2xl bg-black/80 backdrop-blur-md border border-white/15 text-center max-w-sm sm:max-w-md shadow-2xl">
                    <p className="text-xs sm:text-sm font-semibold text-slate-100 leading-snug line-clamp-2">
                      «{activeScene.locucion}»
                    </p>
                  </div>
                )}
              </div>

              {/* Pie de Pantalla */}
              <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono z-10 pt-1">
                <span>Tiempo: {formatTime(currentTime)}</span>
                <span className="text-amber-400/80">{project.vozSeleccionada || 'Google AI Studio'}</span>
                <span>1080p</span>
              </div>
            </div>
          ) : (
            /* Caso 3: Estado Vacío Real (Sin indicaciones ni guion generado) */
            <div className="w-full h-full p-6 flex flex-col items-center justify-center text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500">
                <Film className="w-7 h-7 opacity-40 text-amber-400" />
              </div>

              <div className="space-y-1.5 max-w-xs sm:max-w-sm">
                <h3 className="text-sm sm:text-base font-bold text-slate-200">
                  Sin flujo de video aún
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Este proyecto todavía no cuenta con guion ni escenas estructuradas. Escribe un tema en el Chat del Director para comenzar.
                </p>
              </div>

              {onNavigateToChat && (
                <button
                  onClick={onNavigateToChat}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-all flex items-center space-x-2 shadow-lg shadow-amber-500/20 active:scale-95"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Abrir Chat del Director</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 3. Editor de Video: Línea de Flujo Multicapa */}
      <div className={`border-t select-none transition-colors ${
        darkMode ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200 text-slate-800'
      } backdrop-blur-2xl flex flex-col`}>
        {/* Barra de Transporte Superior */}
        <div className="px-6 py-2.5 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              disabled={totalDuration === 0}
              className="p-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:hover:bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20 transition-transform active:scale-95"
              title={totalDuration > 0 ? "Reproducir o Pausar (Espacio)" : "Sin contenido para reproducir"}
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>

            <button
              onClick={() => {
                setCurrentTime(0);
                if (videoRef.current) videoRef.current.currentTime = 0;
              }}
              disabled={totalDuration === 0}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 border border-slate-700 transition-colors"
              title="Reiniciar al inicio"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <div className="font-mono text-xs font-bold text-slate-200 tracking-wider px-2 py-1 rounded-lg bg-slate-950/60 border border-slate-800">
              <span className={totalDuration > 0 ? "text-amber-400" : "text-slate-500"}>{formatTime(currentTime)}</span>
              <span className="text-slate-600 mx-1.5">/</span>
              <span className="text-slate-400">{formatTime(totalDuration)}</span>
            </div>
          </div>

          {/* Medidores de Sonoridad */}
          <div className="flex items-center space-x-3 text-xs font-mono">
            <div className="flex items-center space-x-2">
              <span className="text-slate-400 text-[11px] hidden sm:inline">Sonoridad:</span>
              <span className="text-emerald-400 font-bold px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-[11px]">
                -16.0 LUFS
              </span>
            </div>

            <button
              onClick={() => setIsMuted(!isMuted)}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white transition-colors"
              title={isMuted ? 'Desmutear' : 'Mutear'}
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Área Multicapa del Editor */}
        <div className="p-4 space-y-2 relative overflow-x-auto">
          {/* Regla de Tiempo (Time Ruler) */}
          <div 
            ref={timelineRef}
            onClick={handleTimelineClick}
            className={`relative h-6 bg-slate-950/80 rounded-lg border border-slate-800/80 flex items-center overflow-hidden ${
              totalDuration > 0 ? 'cursor-pointer' : 'cursor-default'
            }`}
          >
            <div className="absolute inset-0 flex justify-between px-3 text-[10px] font-mono text-slate-400 pointer-events-none">
              <span>00:00</span>
              <span>{formatTime(totalDuration * 0.25)}</span>
              <span>{formatTime(totalDuration * 0.5)}</span>
              <span>{formatTime(totalDuration * 0.75)}</span>
              <span>{formatTime(totalDuration)}</span>
            </div>

            {totalDuration > 0 && (
              <div 
                className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-30 shadow-lg pointer-events-none"
                style={{ left: `${progressPercent}%` }}
              >
                <div className="w-2.5 h-2.5 -ml-1 bg-amber-400 rotate-45 transform origin-center shadow-md" />
              </div>
            )}
          </div>

          {/* Pista 1: Video / Escenas (V1) */}
          <div className="flex items-center space-x-2">
            <div className="w-24 sm:w-28 flex-shrink-0 flex items-center space-x-1.5 px-2 py-1 rounded-md bg-slate-800/60 border border-slate-700/60 text-[11px] font-bold text-slate-300">
              <Film className="w-3.5 h-3.5 text-amber-400" />
              <span>V1 Video</span>
            </div>

            <div className="flex-1 h-9 bg-slate-950/60 rounded-lg border border-slate-800/80 flex overflow-hidden relative">
              {hasScript && escenas.length > 0 ? (
                escenas.map((esc) => {
                  const widthPercent = (esc.durSec / totalDuration) * 100;
                  const isCurrent = currentTime >= esc.startSec && currentTime < esc.endSec;
                  return (
                    <div
                      key={esc.numero}
                      onClick={() => {
                        setCurrentTime(esc.startSec);
                        if (videoRef.current) videoRef.current.currentTime = esc.startSec;
                      }}
                      style={{ width: `${widthPercent}%` }}
                      className={`h-full border-r border-slate-900 px-2 flex items-center justify-between cursor-pointer transition-all ${
                        isCurrent 
                          ? 'bg-amber-500/25 border-t-2 border-t-amber-400 text-amber-200' 
                          : 'bg-slate-800/40 hover:bg-slate-800/70 text-slate-400'
                      }`}
                      title={`Escena ${esc.numero}: ${esc.nombre} (${esc.tiempoInicio} - ${esc.tiempoFin})`}
                    >
                      <span className="text-[10px] font-bold truncate">E{esc.numero}: {esc.nombre}</span>
                      <span className="text-[9px] font-mono text-slate-400 hidden md:inline">{esc.durSec}s</span>
                    </div>
                  );
                })
              ) : (
                <div className="w-full h-full flex items-center px-3 text-[10px] text-slate-500 font-mono">
                  <span>Sin escenas · Se generarán al redactar el guion</span>
                </div>
              )}

              {totalDuration > 0 && (
                <div 
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-30 pointer-events-none"
                  style={{ left: `${progressPercent}%` }}
                />
              )}
            </div>
          </div>

          {/* Pista 2: Voz & Locución (A1) */}
          <div className="flex items-center space-x-2">
            <div className="w-24 sm:w-28 flex-shrink-0 flex items-center space-x-1.5 px-2 py-1 rounded-md bg-slate-800/60 border border-slate-700/60 text-[11px] font-bold text-slate-300">
              <Mic className="w-3.5 h-3.5 text-emerald-400" />
              <span>A1 Voz</span>
            </div>

            <div className="flex-1 h-8 bg-slate-950/60 rounded-lg border border-slate-800/80 flex overflow-hidden relative">
              {hasScript && escenas.length > 0 ? (
                escenas.map((esc) => {
                  const widthPercent = (esc.durSec / totalDuration) * 100;
                  return (
                    <div
                      key={esc.numero}
                      style={{ width: `${widthPercent}%` }}
                      className="h-full border-r border-slate-900 bg-emerald-500/10 px-2 flex items-center space-x-1 overflow-hidden"
                    >
                      <div className="w-full flex items-center space-x-0.5 opacity-60">
                        {[40, 70, 30, 90, 60, 100, 45, 80, 20, 95, 60, 40].map((h, i) => (
                          <span 
                            key={i} 
                            className="w-1 bg-emerald-400 rounded-full" 
                            style={{ height: `${h * 0.2}px` }} 
                          />
                        ))}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="w-full h-full flex items-center px-3 text-[10px] text-slate-500 font-mono">
                  <span>Sin pista de locución activa</span>
                </div>
              )}

              {totalDuration > 0 && (
                <div 
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-30 pointer-events-none"
                  style={{ left: `${progressPercent}%` }}
                />
              )}
            </div>
          </div>

          {/* Pista 3: Música de Fondo (A2) */}
          <div className="flex items-center space-x-2">
            <div className="w-24 sm:w-28 flex-shrink-0 flex items-center space-x-1.5 px-2 py-1 rounded-md bg-slate-800/60 border border-slate-700/60 text-[11px] font-bold text-slate-300">
              <Music className="w-3.5 h-3.5 text-blue-400" />
              <span>A2 Música</span>
            </div>

            <div className="flex-1 h-7 bg-slate-950/60 rounded-lg border border-slate-800/80 flex overflow-hidden relative">
              {hasScript && totalDuration > 0 ? (
                <div className="w-full h-full bg-blue-500/10 flex items-center px-3 space-x-1">
                  <span className="text-[10px] font-mono text-blue-300/80 truncate">
                    Score Dinámico · Auto-Ducking activo
                  </span>
                </div>
              ) : (
                <div className="w-full h-full flex items-center px-3 text-[10px] text-slate-500 font-mono">
                  <span>Sin banda sonora configurada</span>
                </div>
              )}

              {totalDuration > 0 && (
                <div 
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-30 pointer-events-none"
                  style={{ left: `${progressPercent}%` }}
                />
              )}
            </div>
          </div>

          {/* Pista 4: Subtítulos Dinámicos (T1) */}
          <div className="flex items-center space-x-2">
            <div className="w-24 sm:w-28 flex-shrink-0 flex items-center space-x-1.5 px-2 py-1 rounded-md bg-slate-800/60 border border-slate-700/60 text-[11px] font-bold text-slate-300">
              <Type className="w-3.5 h-3.5 text-purple-400" />
              <span>T1 Texto</span>
            </div>

            <div className="flex-1 h-7 bg-slate-950/60 rounded-lg border border-slate-800/80 flex overflow-hidden relative">
              {hasScript && escenas.length > 0 ? (
                escenas.map((esc) => {
                  const widthPercent = (esc.durSec / totalDuration) * 100;
                  return (
                    <div
                      key={esc.numero}
                      style={{ width: `${widthPercent}%` }}
                      className="h-full border-r border-slate-900 bg-purple-500/10 px-2 flex items-center overflow-hidden"
                    >
                      <span className="text-[9px] font-mono text-purple-300 truncate">
                        Subtítulo E{esc.numero}
                      </span>
                    </div>
                  );
                })
              ) : (
                <div className="w-full h-full flex items-center px-3 text-[10px] text-slate-500 font-mono">
                  <span>Sin subtítulos cinéticos</span>
                </div>
              )}

              {totalDuration > 0 && (
                <div 
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-30 pointer-events-none"
                  style={{ left: `${progressPercent}%` }}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
