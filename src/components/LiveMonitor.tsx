import React, { useState, useEffect } from 'react';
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
  Activity,
  Layers,
  CheckCircle2,
  Film
} from 'lucide-react';
import { VideoProject } from '../types';

interface LiveMonitorProps {
  darkMode: boolean;
  project: VideoProject;
  setProject: React.Dispatch<React.SetStateAction<VideoProject>>;
}

export const LiveMonitor: React.FC<LiveMonitorProps> = ({ darkMode, project, setProject }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(14.5);
  const [isMuted, setIsMuted] = useState(false);
  const totalDuration = project.duracionSegundos || 147;

  useEffect(() => {
    let interval: any;
    if (isPlaying) {
      interval = setInterval(() => {
        setCurrentTime((prev) => (prev >= totalDuration ? 0 : prev + 0.1));
      }, 100);
    }
    return () => clearInterval(interval);
  }, [isPlaying, totalDuration]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 30);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
  };

  const isVertical = project.formato === 'vertical';

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden select-none">
      {/* Barra Superior del Monitor */}
      <div className={`px-8 py-3.5 border-b flex items-center justify-between select-none ${
        darkMode ? 'bg-dark-surface/40 border-dark-border' : 'bg-light-surface/60 border-light-border'
      } backdrop-blur-xl`}>
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2 px-3.5 py-1.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Remotion GPU Metal</span>
          </div>

          <span className="text-slate-500">·</span>

          <span className="text-sm text-slate-300 font-medium">
            Escena 02 / 06: <strong className="text-slate-100">«El Núcleo y la Memoria»</strong>
          </span>
        </div>

        {/* Selector de Formato 16:9 vs 9:16 */}
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setProject(prev => ({ ...prev, formato: 'horizontal' }))}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5 border transition-all ${
              !isVertical 
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm' 
                : darkMode ? 'bg-dark-card border-dark-border text-slate-400' : 'bg-light-card border-light-border text-slate-600'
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
                : darkMode ? 'bg-dark-card border-dark-border text-slate-400' : 'bg-light-card border-light-border text-slate-600'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>9:16 Shorts / Reels</span>
          </button>
        </div>
      </div>

      {/* Canvas del Reproductor (Centro Visual Hero) */}
      <div className="flex-1 flex items-center justify-center p-8 bg-[#06080F] relative overflow-hidden">
        {/* Grilla Sutil de Fondo */}
        <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px] opacity-30 pointer-events-none" />

        {/* Marco de Pantalla según Proporción */}
        <div className={`relative rounded-3xl overflow-hidden shadow-2xl border transition-all duration-500 flex flex-col items-center justify-center ${
          isVertical 
            ? 'w-[310px] h-[550px] bg-slate-950 border-slate-700/60 shadow-amber-500/5' 
            : 'w-[740px] h-[416px] bg-slate-950 border-slate-700/60 shadow-amber-500/5'
        }`}>
          {/* Simulación del Render Remotion */}
          <div className="w-full h-full relative flex flex-col justify-between p-6">
            {/* Header Superpuesto de Escena */}
            <div className="flex items-center justify-between z-10">
              <div className="px-3 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-[11px] font-bold text-white">
                FOCAL · ESCENA 02
              </div>
              <div className="flex items-center space-x-1 text-[10px] text-amber-400 font-mono bg-black/60 backdrop-blur-md px-2.5 py-0.5 rounded-full border border-amber-500/20">
                <Camera className="w-3 h-3 text-amber-400" />
                <span>Orbit Cam (x: 1.2, y: 0.8)</span>
              </div>
            </div>

            {/* Centro 3D Visual (Three.js / Modelo Sloth) */}
            <div className="flex-1 flex flex-col items-center justify-center relative">
              <div className="w-44 h-44 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center animate-pulse relative">
                <div className="w-32 h-32 rounded-3xl bg-gradient-to-tr from-amber-500 via-amber-400 to-amber-600 p-1 shadow-2xl flex items-center justify-center transform rotate-6 hover:rotate-0 transition-transform">
                  <div className="w-full h-full bg-[#0B0F19] rounded-[22px] flex flex-col items-center justify-center p-4 text-center">
                    <Sparkles className="w-8 h-8 text-amber-400 mb-2" />
                    <span className="text-xs font-bold text-white tracking-wide">MODELO 3D</span>
                    <span className="text-[10px] text-slate-400 font-mono">BovedaSegura.tsx</span>
                  </div>
                </div>
              </div>

              {/* Subtítulo Palabra por Palabra (Sincronía Whisper) */}
              <div className="mt-8 px-6 py-2 rounded-full bg-black/85 backdrop-blur-md border border-white/20 text-center max-w-md shadow-2xl">
                <p className="text-sm font-semibold text-slate-100">
                  «...y guardamos el <span className="text-amber-400 font-bold underline">premio seguro</span> en la bóveda.»
                </p>
              </div>
            </div>

            {/* Footer de Estado de Reproducción */}
            <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono z-10">
              <span>Frame: {Math.round(currentTime * 30)} / {totalDuration * 30}</span>
              <span>1080p · BT.709 · FastStart</span>
            </div>
          </div>
        </div>
      </div>

      {/* Línea de Tiempo y Controles de Transporte (macOS Standard) */}
      <div className={`p-5 border-t select-none transition-colors ${
        darkMode ? 'bg-dark-surface/90 border-dark-border' : 'bg-light-surface border-light-border'
      } backdrop-blur-2xl`}>
        {/* Barra de Progreso / Scrubbing */}
        <div className="relative mb-3 group">
          <input
            type="range"
            min={0}
            max={totalDuration}
            step={0.1}
            value={currentTime}
            onChange={(e) => setCurrentTime(parseFloat(e.target.value))}
            className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
          />
        </div>

        {/* Botones de Control */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="p-2.5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md shadow-amber-500/20 transition-transform active:scale-95"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>

            <button
              onClick={() => setCurrentTime(0)}
              className={`p-2 rounded-xl border transition-colors ${
                darkMode ? 'bg-dark-card border-dark-border text-slate-300 hover:bg-slate-800' : 'bg-light-card border-light-border text-slate-700 hover:bg-slate-200'
              }`}
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <div className="font-mono text-xs font-semibold text-slate-300 tracking-wider">
              <span>{formatTime(currentTime)}</span>
              <span className="text-slate-500 mx-1">/</span>
              <span className="text-slate-400">{formatTime(totalDuration)}</span>
            </div>
          </div>

          {/* Medidores de Sonoridad EBU R128 y Volumen */}
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2 text-xs font-mono">
              <span className="text-slate-400 text-[11px]">Sonoridad:</span>
              <span className="text-emerald-400 font-bold px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20">
                -16.0 LUFS
              </span>
              <span className="text-amber-400 font-bold px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20">
                -1.5 dBTP
              </span>
            </div>

            <button
              onClick={() => setIsMuted(!isMuted)}
              className={`p-2 rounded-xl border transition-colors ${
                darkMode ? 'bg-dark-card border-dark-border text-slate-300 hover:bg-slate-800' : 'bg-light-card border-light-border text-slate-700 hover:bg-slate-200'
              }`}
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
