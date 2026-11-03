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
  Layers, 
  Film, 
  Mic, 
  Music, 
  Type, 
  SkipBack, 
  SkipForward, 
  ZoomIn, 
  ZoomOut,
  Maximize2
} from 'lucide-react';
import { VideoProject } from '../types';

interface LiveMonitorProps {
  darkMode: boolean;
  project: VideoProject;
  setProject: React.Dispatch<React.SetStateAction<VideoProject>>;
}

export const LiveMonitor: React.FC<LiveMonitorProps> = ({ darkMode, project, setProject }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const timelineRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Escenas del proyecto o plantilla por defecto si aún no se ha generado el guion
  const rawEscenas = project.guionData?.escenas && project.guionData.escenas.length > 0
    ? project.guionData.escenas
    : [
        { numero: 1, nombre: 'Hook de Retención', tiempoInicio: '00:00', tiempoFin: '00:03', locucion: project.ideaData?.hook || '¿Sabías que la inteligencia artificial acaba de cambiar para siempre?', direccionVisual: 'Cámara orbital en primer plano con iluminación reactiva.' },
        { numero: 2, nombre: 'Premisa & Núcleo', tiempoInicio: '00:03', tiempoFin: '00:20', locucion: 'Analizamos cómo los nuevos agentes procesan información en tiempo real.', direccionVisual: 'Transición suave a modelo 3D central con rotación continua.' },
        { numero: 3, nombre: 'Evidencia & Cifras', tiempoInicio: '00:20', tiempoFin: '00:45', locucion: 'Más del 85% de los desarrolladores ya integran pipelines multimodales.', direccionVisual: 'Infografía flotante con gráficos de barras animados en shaders Metal.' },
        { numero: 4, nombre: 'Conclusión & Cierre', tiempoInicio: '00:45', tiempoFin: '01:10', locucion: 'El futuro del software ya no se escribe a mano, se dirige.', direccionVisual: 'Plano general cenital con logotipo y llamada a la acción.' }
      ];

  const parseTimeToSeconds = (timeStr: string) => {
    if (!timeStr) return 0;
    const parts = timeStr.split(':').map(Number);
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return parseFloat(timeStr) || 0;
  };

  const escenas = rawEscenas.map((e, idx) => {
    const start = parseTimeToSeconds(e.tiempoInicio);
    let end = parseTimeToSeconds(e.tiempoFin);
    if (end <= start) end = start + 15;
    return {
      ...e,
      startSec: start,
      endSec: end,
      durSec: Math.max(1, end - start),
      color: ['#F59E0B', '#10B981', '#3B82F6', '#8B5CF6', '#EC4899'][idx % 5]
    };
  });

  const totalDuration = Math.max(
    project.duracionSegundos || 60,
    escenas.length > 0 ? escenas[escenas.length - 1].endSec : 60
  );

  // Escena activa según el cabezal de tiempo
  const currentSceneIndex = Math.max(
    0,
    escenas.findIndex(e => currentTime >= e.startSec && currentTime < e.endSec)
  );
  const activeScene = escenas[currentSceneIndex] || escenas[0];

  // Reproducción por temporizador o sincronizada con video nativo
  useEffect(() => {
    let interval: any;
    if (isPlaying) {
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

  // Teclado: Espacio para reproducir/pausar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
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
    if (!timelineRef.current) return;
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
  const progressPercent = Math.min(100, (currentTime / totalDuration) * 100);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden select-none bg-[#070A12] text-slate-200">
      {/* 1. Barra Superior del Monitor (Sin la etiqueta 'Remotion GPU Metal') */}
      <div className={`px-6 py-3 border-b flex items-center justify-between select-none ${
        darkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200 text-slate-800'
      } backdrop-blur-xl`}>
        <div className="flex items-center space-x-3 min-w-0">
          <div className="flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Film className="w-3.5 h-3.5" />
            <span>Escena {String(currentSceneIndex + 1).padStart(2, '0')} / {String(escenas.length).padStart(2, '0')}</span>
          </div>

          <span className="text-slate-600">·</span>

          <span className="text-xs sm:text-sm text-slate-300 font-semibold truncate max-w-[280px] sm:max-w-md">
            «{activeScene?.nombre || 'Escena Principal'}»
          </span>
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

      {/* 2. Canvas Central del Video Generado / Composición en Vivo */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6 bg-[#05070D] relative overflow-hidden min-h-0">
        {/* Grilla Sutil de Fondo */}
        <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px] opacity-25 pointer-events-none" />

        {/* Marco de Pantalla según Proporción */}
        <div className={`relative rounded-2xl overflow-hidden shadow-2xl border transition-all duration-300 flex flex-col items-center justify-center ${
          isVertical 
            ? 'w-[280px] sm:w-[320px] h-[480px] sm:h-[540px] bg-slate-950 border-slate-800 shadow-amber-500/5' 
            : 'w-full max-w-[680px] sm:max-w-[760px] aspect-video bg-slate-950 border-slate-800 shadow-amber-500/5'
        }`}>
          {/* Si el video final ya está renderizado y disponible */}
          {project.videoUrl ? (
            <video
              ref={videoRef}
              src={project.videoUrl}
              className="w-full h-full object-cover"
              muted={isMuted}
              playsInline
              onTimeUpdate={(e) => setCurrentTime((e.target as HTMLVideoElement).currentTime)}
            />
          ) : (
            /* Simulación Dinámica y Realista del Video en Generación */
            <div className="w-full h-full relative flex flex-col justify-between p-5 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950">
              {/* Header Superpuesto con Timecode y Escena */}
              <div className="flex items-center justify-between z-10">
                <div className="px-3 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/10 text-[11px] font-bold text-white flex items-center space-x-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                  <span>ESCENA {currentSceneIndex + 1}: {activeScene?.nombre.toUpperCase()}</span>
                </div>
                <div className="flex items-center space-x-1 text-[10px] text-amber-400 font-mono bg-black/70 backdrop-blur-md px-2.5 py-0.5 rounded-full border border-amber-500/20">
                  <Camera className="w-3 h-3 text-amber-400" />
                  <span>Orbit Cam (1.0x · 60fps)</span>
                </div>
              </div>

              {/* Centro Visual: Modelo 3D & Gráficos Activos */}
              <div className="flex-1 flex flex-col items-center justify-center relative my-2">
                <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center relative shadow-inner">
                  <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl bg-gradient-to-tr from-amber-500/30 via-amber-400/20 to-amber-600/30 border border-amber-400/40 p-1 flex items-center justify-center transform rotate-3 hover:rotate-0 transition-transform">
                    <div className="w-full h-full bg-[#080C16] rounded-xl flex flex-col items-center justify-center p-3 text-center shadow-lg">
                      <Sparkles className="w-7 h-7 text-amber-400 mb-1.5 animate-bounce" />
                      <span className="text-[11px] font-extrabold text-white tracking-wide">
                        {project.objeto3dNombre || 'Modelo 3D Activo'}
                      </span>
                      <span className="text-[9px] text-slate-400 font-mono truncate max-w-[100px]">
                        {activeScene?.direccionVisual || 'Animación orbital'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Subtítulos Palabra por Palabra Sincronizados al Guion */}
                <div className="mt-5 px-5 py-2.5 rounded-2xl bg-black/80 backdrop-blur-md border border-white/15 text-center max-w-sm sm:max-w-md shadow-2xl">
                  <p className="text-xs sm:text-sm font-semibold text-slate-100 leading-snug line-clamp-2">
                    «{activeScene?.locucion || 'Generando locución con IA...'}»
                  </p>
                </div>
              </div>

              {/* Pie de Pantalla */}
              <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono z-10 pt-1">
                <span>Frame: {Math.round(currentTime * 30)} / {Math.round(totalDuration * 30)}</span>
                <span className="text-amber-400/80">{project.vozSeleccionada || 'Fola (Google AI Studio)'}</span>
                <span>1080p · BT.709</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Editor de Video: Línea de Flujo Multicapa (Multitrack Timeline) */}
      <div className={`border-t select-none transition-colors ${
        darkMode ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200 text-slate-800'
      } backdrop-blur-2xl flex flex-col`}>
        {/* Barra de Transporte Superior */}
        <div className="px-6 py-2.5 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="p-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md shadow-amber-500/20 transition-transform active:scale-95"
              title="Reproducir o Pausar (Espacio)"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>

            <button
              onClick={() => {
                setCurrentTime(0);
                if (videoRef.current) videoRef.current.currentTime = 0;
              }}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
              title="Reiniciar al inicio"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <div className="font-mono text-xs font-bold text-slate-200 tracking-wider px-2 py-1 rounded-lg bg-slate-950/60 border border-slate-800">
              <span className="text-amber-400">{formatTime(currentTime)}</span>
              <span className="text-slate-600 mx-1.5">/</span>
              <span className="text-slate-400">{formatTime(totalDuration)}</span>
            </div>
          </div>

          {/* Medidores de Sonoridad & Audio */}
          <div className="flex items-center space-x-3 text-xs font-mono">
            <div className="flex items-center space-x-2">
              <span className="text-slate-400 text-[11px] hidden sm:inline">Sonoridad:</span>
              <span className="text-emerald-400 font-bold px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-[11px]">
                -16.0 LUFS
              </span>
              <span className="text-amber-400 font-bold px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-[11px]">
                -1.5 dBTP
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
            className="relative h-6 bg-slate-950/80 rounded-lg cursor-pointer border border-slate-800/80 flex items-center overflow-hidden"
          >
            {/* Ticks de Segundos */}
            <div className="absolute inset-0 flex justify-between px-3 text-[10px] font-mono text-slate-400 pointer-events-none">
              <span>00:00</span>
              <span>{formatTime(totalDuration * 0.25)}</span>
              <span>{formatTime(totalDuration * 0.5)}</span>
              <span>{formatTime(totalDuration * 0.75)}</span>
              <span>{formatTime(totalDuration)}</span>
            </div>

            {/* Cabezal de Reproducción (Playhead) */}
            <div 
              className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-30 shadow-lg pointer-events-none"
              style={{ left: `${progressPercent}%` }}
            >
              <div className="w-2.5 h-2.5 -ml-1 bg-amber-400 rotate-45 transform origin-center shadow-md" />
            </div>
          </div>

          {/* Pista 1: Video / Escenas (V1) */}
          <div className="flex items-center space-x-2">
            <div className="w-24 sm:w-28 flex-shrink-0 flex items-center space-x-1.5 px-2 py-1 rounded-md bg-slate-800/60 border border-slate-700/60 text-[11px] font-bold text-slate-300">
              <Film className="w-3.5 h-3.5 text-amber-400" />
              <span>V1 Video</span>
            </div>

            <div className="flex-1 h-9 bg-slate-950/60 rounded-lg border border-slate-800/80 flex overflow-hidden relative">
              {escenas.map((esc) => {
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
              })}

              {/* Cursor Playhead Overlay */}
              <div 
                className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-30 pointer-events-none"
                style={{ left: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Pista 2: Voz & Locución (A1) con forma de onda */}
          <div className="flex items-center space-x-2">
            <div className="w-24 sm:w-28 flex-shrink-0 flex items-center space-x-1.5 px-2 py-1 rounded-md bg-slate-800/60 border border-slate-700/60 text-[11px] font-bold text-slate-300">
              <Mic className="w-3.5 h-3.5 text-emerald-400" />
              <span>A1 Voz</span>
            </div>

            <div className="flex-1 h-8 bg-slate-950/60 rounded-lg border border-slate-800/80 flex overflow-hidden relative">
              {escenas.map((esc) => {
                const widthPercent = (esc.durSec / totalDuration) * 100;
                return (
                  <div
                    key={esc.numero}
                    style={{ width: `${widthPercent}%` }}
                    className="h-full border-r border-slate-900 bg-emerald-500/10 px-2 flex items-center space-x-1 overflow-hidden"
                  >
                    {/* Simulación visual de onda senoidal de voz */}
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
              })}

              <div 
                className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-30 pointer-events-none"
                style={{ left: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Pista 3: Música de Fondo (A2) */}
          <div className="flex items-center space-x-2">
            <div className="w-24 sm:w-28 flex-shrink-0 flex items-center space-x-1.5 px-2 py-1 rounded-md bg-slate-800/60 border border-slate-700/60 text-[11px] font-bold text-slate-300">
              <Music className="w-3.5 h-3.5 text-blue-400" />
              <span>A2 Música</span>
            </div>

            <div className="flex-1 h-7 bg-slate-950/60 rounded-lg border border-slate-800/80 flex overflow-hidden relative">
              <div className="w-full h-full bg-blue-500/10 flex items-center px-3 space-x-1">
                <span className="text-[10px] font-mono text-blue-300/80 truncate">
                  Score Dinámico · Auto-Ducking (-18dB durante locución)
                </span>
              </div>

              <div 
                className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-30 pointer-events-none"
                style={{ left: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Pista 4: Subtítulos Dinámicos (T1) */}
          <div className="flex items-center space-x-2">
            <div className="w-24 sm:w-28 flex-shrink-0 flex items-center space-x-1.5 px-2 py-1 rounded-md bg-slate-800/60 border border-slate-700/60 text-[11px] font-bold text-slate-300">
              <Type className="w-3.5 h-3.5 text-purple-400" />
              <span>T1 Texto</span>
            </div>

            <div className="flex-1 h-7 bg-slate-950/60 rounded-lg border border-slate-800/80 flex overflow-hidden relative">
              {escenas.map((esc) => {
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
              })}

              <div 
                className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-30 pointer-events-none"
                style={{ left: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
