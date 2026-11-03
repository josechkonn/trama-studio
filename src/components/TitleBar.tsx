import React from 'react';
import { Sun, Moon, Cpu, Radio, Film, Sparkles } from 'lucide-react';

interface TitleBarProps {
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  activeProjectTitle: string;
}

export const TitleBar: React.FC<TitleBarProps> = ({ darkMode, setDarkMode, activeProjectTitle }) => {
  return (
    <header className={`h-11 px-4 flex items-center justify-between border-b select-none transition-colors duration-200 z-50 ${
      darkMode 
        ? 'bg-dark-surface/80 border-dark-border text-slate-200' 
        : 'bg-light-surface/90 border-light-border text-slate-800'
    } acrylic-blur`}>
      {/* Tráfico de macOS */}
      <div className="flex items-center space-x-2 w-48">
        <span className="traffic-dot bg-[#FF5F56] border border-[#E0443E]" />
        <span className="traffic-dot bg-[#FFBD2E] border border-[#DEA123]" />
        <span className="traffic-dot bg-[#27C93F] border border-[#1AAB29]" />
        <span className="text-xs font-semibold tracking-wide ml-2 text-focal-500 flex items-center space-x-1">
          <Sparkles className="w-3.5 h-3.5" />
          <span>FOCAL</span>
        </span>
      </div>

      {/* Centro Visual: Ley Anti-Rotura de Texto */}
      <div className="flex items-center justify-center flex-1 max-w-xl">
        <div className={`px-3 py-1 rounded-full text-xs font-medium border flex items-center space-x-2 truncate ${
          darkMode 
            ? 'bg-dark-card/60 border-dark-border text-slate-300' 
            : 'bg-light-card border-light-border text-slate-700'
        }`}>
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="font-semibold text-focal-400 truncate">{activeProjectTitle}</span>
          <span className="text-slate-500">·</span>
          <span className="text-slate-400 whitespace-nowrap">1080p 60fps</span>
          <span className="text-slate-500">·</span>
          <span className="text-emerald-400 font-mono text-[11px] whitespace-nowrap">-16.0 LUFS</span>
        </div>
      </div>

      {/* Indicadores de Núcleo y Switch Día/Noche */}
      <div className="flex items-center space-x-3 w-64 justify-end">
        {/* Antigravity Status */}
        <div className="flex items-center space-x-1 text-[11px] text-slate-400 font-medium px-2 py-0.5 rounded border border-transparent hover:border-slate-700" title="Antigravity ACP (Spoofing Zed 0.0.0 Activo)">
          <Cpu className="w-3.5 h-3.5 text-focal-cyan" />
          <span className="hidden sm:inline">AGY</span>
        </div>

        {/* AI Studio Voice Status */}
        <div className="flex items-center space-x-1 text-[11px] text-slate-400 font-medium px-2 py-0.5 rounded border border-transparent hover:border-slate-700" title="Google AI Studio CDP Port 9336 Conectado">
          <Radio className="w-3.5 h-3.5 text-focal-iris" />
          <span className="hidden sm:inline">TTS</span>
        </div>

        {/* Remotion GPU Status */}
        <div className="flex items-center space-x-1 text-[11px] text-slate-400 font-medium px-2 py-0.5 rounded border border-transparent hover:border-slate-700" title="Remotion WebCodecs GPU H.264 Activo">
          <Film className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden sm:inline">GPU</span>
        </div>

        {/* Day/Night Toggle Button */}
        <button
          onClick={() => setDarkMode(!darkMode)}
          className={`p-1.5 rounded-lg border transition-all ${
            darkMode 
              ? 'bg-dark-card border-dark-border text-amber-400 hover:bg-slate-800' 
              : 'bg-light-card border-light-border text-slate-600 hover:bg-slate-200'
          }`}
          title={darkMode ? "Cambiar a Modo Día" : "Cambiar a Modo Noche"}
        >
          {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>
      </div>
    </header>
  );
};
