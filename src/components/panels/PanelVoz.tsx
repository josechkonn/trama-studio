import React, { useState } from 'react';
import { 
  Mic, 
  Volume2, 
  Play, 
  Check, 
  Radio, 
  Sliders, 
  ShieldCheck, 
  ArrowRight, 
  MessageSquare,
  Sparkles,
  FileAudio,
  Upload
} from 'lucide-react';
import { VideoProject, StudioPanelId, VoiceOption } from '../../types';

interface PanelVozProps {
  darkMode: boolean;
  project: VideoProject;
  setProject: React.Dispatch<React.SetStateAction<VideoProject>>;
  onNavigateToPanel: (panel: StudioPanelId) => void;
  onNavigateToChat: () => void;
}

export const PanelVoz: React.FC<PanelVozProps> = ({
  darkMode,
  project,
  setProject,
  onNavigateToPanel,
  onNavigateToChat
}) => {
  const [isPlayingSample, setIsPlayingSample] = useState(false);
  const [sampleVoice, setSampleVoice] = useState(project.vozSeleccionada || 'Fola');

  const voices: VoiceOption[] = [
    { nombre: 'Fola', descripcion: 'Voz profunda, madura y autoritaria (Noticiero y Sátira El Diff)', grupo: 'News', genero: 'M', idioma: 'es-ES' },
    { nombre: 'Kore', descripcion: 'Voz serena, documental e institucional (Explicativo 3D & Tech)', grupo: 'Podcast', genero: 'F', idioma: 'es-ES' },
    { nombre: 'Orus', descripcion: 'Voz técnica, nítida y pedagógica (Software Web y Walkthroughs)', grupo: 'Storyteller', genero: 'M', idioma: 'es-419' },
    { nombre: 'Zephyr', descripcion: 'Voz enérgica, rápida y moderna (Shorts, Reels y TikToks)', grupo: 'Casual', genero: 'F', idioma: 'es-419' },
    { nombre: 'Puck', descripcion: 'Voz ácida, satírica y de ritmo rápido (Comedia y Parodia)', grupo: 'Casual', genero: 'M', idioma: 'es-MX' },
    { nombre: 'Fenrir', descripcion: 'Voz cinematográfica grave y pesada (Documentales de impacto)', grupo: 'Deep', genero: 'M', idioma: 'es-ES' },
  ];

  const handleSelectVoice = (vName: string) => {
    setSampleVoice(vName);
    setProject(prev => ({
      ...prev,
      vozSeleccionada: vName,
      vozModo: 'ai-studio'
    }));
  };

  const handlePlaySample = () => {
    setIsPlayingSample(true);
    setTimeout(() => setIsPlayingSample(false), 2400);
  };

  const phoneticText = project.vozData?.textoFonetico || 
    (project.guionData?.escenas ? project.guionData.escenas.map(e => e.locucion).join(' ') : 'El noventa y cuatro punto ocho por ciento de las cifras son procesadas fonéticamente.');

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-6 md:p-8 select-none animate-fadeIn">
      <div className="max-w-4xl mx-auto w-full space-y-6">
        {/* Encabezado del Panel de Voz */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div>
            <div className="flex items-center space-x-2 text-xs font-bold text-amber-400 uppercase tracking-widest mb-1">
              <Mic className="w-4 h-4" />
              <span>Etapa 3 · Acústica & Locución</span>
            </div>
            <h2 className="text-xl md:text-2xl font-black tracking-tight text-slate-100 flex items-center space-x-3">
              <span>Estación de Voces & Síntesis TTS</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-semibold flex items-center space-x-1">
                <Radio className="w-3 h-3 animate-pulse" />
                <span>Gemini 3.8 Flash TTS · 24 kHz Mono</span>
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Normalización fonética con cifras.py y masterización broadcast calibrada a −16.0 LUFS y &le; −1.5 dBTP.
            </p>
          </div>

          <div className="flex items-center space-x-2 flex-shrink-0">
            <button
              onClick={onNavigateToChat}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border flex items-center space-x-1.5 transition-all shadow-sm ${
                darkMode
                  ? 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
              <span>Ajustar en Chat</span>
            </button>
            <button
              onClick={() => onNavigateToPanel('video')}
              className="px-4 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-1.5 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
            >
              <span>Ver Monitor de Video</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Catálogo de Voces de Estudio */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Voces Nativas de Síntesis (Google AI Studio)
            </span>
            <span className="text-xs text-amber-400 font-semibold">
              Voz Activa: {project.vozSeleccionada || 'Fola'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {voices.map((v) => {
              const isSelected = (project.vozSeleccionada || 'Fola') === v.nombre;
              return (
                <div
                  key={v.nombre}
                  onClick={() => handleSelectVoice(v.nombre)}
                  className={`p-4 rounded-2xl border cursor-pointer transition-all duration-150 flex flex-col justify-between ${
                    isSelected
                      ? 'bg-amber-500/10 border-amber-400 shadow-md ring-1 ring-amber-400/40'
                      : darkMode
                        ? 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center space-x-3">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm ${
                        isSelected ? 'bg-amber-500 text-slate-950 shadow-sm' : 'bg-slate-800 text-slate-300'
                      }`}>
                        {v.nombre[0]}
                      </div>
                      <div>
                        <h4 className="text-sm font-bold flex items-center space-x-2 text-slate-200">
                          <span>{v.nombre}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded font-mono bg-slate-800 text-slate-400">
                            {v.genero === 'M' ? 'Masc' : 'Fem'} · {v.idioma}
                          </span>
                        </h4>
                        <span className="text-[11px] text-amber-400 font-semibold">{v.grupo}</span>
                      </div>
                    </div>

                    {isSelected && (
                      <span className="w-6 h-6 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {v.descripcion}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Reproductor de Prueba y Normalización Fonética cifras.py */}
        <div className={`p-5 rounded-2xl border space-y-4 ${
          darkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
        }`}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <div className="flex items-center space-x-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Normalización Fonética (cifras.py)</span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Convierte dígitos, divisas y porcentajes a letra exacta para evitar que el alineador desplace palabras.
              </p>
            </div>

            <button
              onClick={handlePlaySample}
              disabled={isPlayingSample}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition-all shadow-sm ${
                isPlayingSample
                  ? 'bg-amber-500 text-slate-950 animate-pulse'
                  : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/30'
              }`}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{isPlayingSample ? 'Reproduciendo Muestra...' : `Escuchar Muestra con ${sampleVoice}`}</span>
            </button>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 font-mono text-xs text-slate-300 leading-relaxed max-h-36 overflow-y-auto">
            {phoneticText}
          </div>

          {/* Tarjeta de Calibración Acústica Broadcast */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
            <div className="p-3 rounded-xl bg-slate-800/30 border border-slate-800">
              <span className="text-[11px] text-slate-400 block font-semibold">Sonoridad Integrada</span>
              <span className="text-sm font-bold text-amber-400 font-mono">−16.0 LUFS</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-800/30 border border-slate-800">
              <span className="text-[11px] text-slate-400 block font-semibold">True Peak Máximo</span>
              <span className="text-sm font-bold text-emerald-400 font-mono">&le; −1.5 dBTP</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-800/30 border border-slate-800">
              <span className="text-[11px] text-slate-400 block font-semibold">Frecuencia de Muestreo</span>
              <span className="text-sm font-bold text-slate-200 font-mono">24.0 kHz WAV</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
