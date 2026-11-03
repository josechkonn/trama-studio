import React, { useState } from 'react';
import { 
  Mic, 
  Volume2, 
  Check, 
  Sparkles, 
  Play, 
  Radio, 
  Sliders, 
  Layers, 
  ShieldCheck,
  Cpu
} from 'lucide-react';
import { VoiceOption } from '../types';

interface VoiceStudioProps {
  darkMode: boolean;
  selectedVoice: string;
  setSelectedVoice: (name: string) => void;
}

export const VoiceStudio: React.FC<VoiceStudioProps> = ({
  darkMode,
  selectedVoice,
  setSelectedVoice
}) => {
  const [testText, setTestText] = useState('El 99.2% de los $450 fueron procesados en 2026 sin demoras.');
  const [isPlayingSample, setIsPlayingSample] = useState(false);

  const voices: VoiceOption[] = [
    { nombre: 'Fola', descripcion: 'Voz profunda, madura y autoritaria (Ideal para Noticiero El Diff)', grupo: 'News', genero: 'M', idioma: 'es-ES' },
    { nombre: 'Kore', descripcion: 'Voz institucional, serena y documental (Ideal para 3D Explicativo)', grupo: 'Podcast', genero: 'F', idioma: 'es-ES' },
    { nombre: 'Orus', descripcion: 'Voz técnica, nítida y pedagógica (Ideal para Software Web)', grupo: 'Storyteller', genero: 'M', idioma: 'es-419' },
    { nombre: 'Zephyr', descripcion: 'Voz enérgica, rápida y moderna (Ideal para Reels & Shorts)', grupo: 'Casual', genero: 'F', idioma: 'es-419' },
    { nombre: 'Puck', descripcion: 'Voz sarcástica, seca y de ritmo rápido (Comedia y parodia)', grupo: 'Casual', genero: 'M', idioma: 'es-MX' },
    { nombre: 'Fenrir', descripcion: 'Voz grave de cine y misterio (Documentales de impacto)', grupo: 'Deep', genero: 'M', idioma: 'es-ES' },
  ];

  const handlePlaySample = () => {
    setIsPlayingSample(true);
    setTimeout(() => setIsPlayingSample(false), 2400);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-8 select-none">
      <div className="max-w-4xl mx-auto w-full space-y-8">
        {/* Encabezado Hero */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white flex items-center space-x-2">
              <Mic className="w-5 h-5 text-focal-500" />
              <span>Estación de Voces · Google AI Studio</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Síntesis nativa Gemini 3.8 Flash TTS sin coste por API · Extracción CDP en puerto 9336
            </p>
          </div>

          <div className="flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            <span>Sesión Google Activa (WAV 24 kHz)</span>
          </div>
        </div>

        {/* Catálogo de Voces (Cards con Ley Anti-Rotura) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {voices.map((v) => {
            const isSelected = selectedVoice === v.nombre;
            return (
              <div
                key={v.nombre}
                onClick={() => setSelectedVoice(v.nombre)}
                className={`p-4 rounded-2xl border cursor-pointer transition-all duration-150 flex flex-col justify-between ${
                  isSelected
                    ? 'bg-focal-600/15 border-focal-500 shadow-md ring-1 ring-focal-500/50'
                    : darkMode
                      ? 'bg-dark-card/60 border-dark-border hover:bg-dark-card'
                      : 'bg-white border-light-border hover:bg-slate-50'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center space-x-2.5">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs ${
                        isSelected ? 'bg-focal-500 text-white' : 'bg-slate-800 text-slate-300'
                      }`}>
                        {v.nombre[0]}
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-white flex items-center space-x-2">
                          <span>{v.nombre}</span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded font-mono bg-slate-800 text-slate-300">
                            {v.genero === 'M' ? 'Masculino' : 'Femenino'} · {v.idioma}
                          </span>
                        </h4>
                        <span className="text-[11px] text-focal-300 font-semibold">{v.grupo}</span>
                      </div>
                    </div>

                    {isSelected && (
                      <span className="w-5 h-5 rounded-full bg-focal-500 text-white flex items-center justify-center">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-400 line-clamp-2 mt-2 leading-relaxed">
                    {v.descripcion}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-inherit flex items-center justify-between text-[11px] text-slate-400">
                  <span className="font-mono">Frecuencia: 24 kHz mono</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePlaySample();
                    }}
                    className="flex items-center space-x-1 text-focal-400 hover:text-focal-300 font-semibold"
                  >
                    <Play className="w-3 h-3" />
                    <span>Muestra</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Banco de Prueba y Normalizador de Cifras */}
        <div className={`p-5 rounded-2xl border ${
          darkMode ? 'bg-dark-card/40 border-dark-border' : 'bg-light-card border-light-border'
        }`}>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-3 flex items-center space-x-2">
            <Sliders className="w-4 h-4 text-focal-cyan" />
            <span>Prueba de Síntesis Fonética con Pre-Normalización (cifras.py)</span>
          </h3>

          <div className="flex items-center space-x-3 mb-4">
            <input
              type="text"
              value={testText}
              onChange={(e) => setTestText(e.target.value)}
              className={`flex-1 px-4 py-2.5 rounded-xl text-xs border outline-none font-medium ${
                darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
              }`}
            />
            <button
              onClick={handlePlaySample}
              disabled={isPlayingSample}
              className="px-5 py-2.5 rounded-xl bg-focal-600 hover:bg-focal-500 text-white text-xs font-semibold shadow-mac-button flex items-center space-x-2"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>{isPlayingSample ? 'Reproduciendo...' : 'Sintetizar'}</span>
            </button>
          </div>

          <div className="p-3 rounded-xl bg-black/40 border border-white/5 text-xs font-mono text-slate-300 space-y-1">
            <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">Pronunciación en Letras:</p>
            <p className="text-emerald-400">
              «El noventa y nueve punto dos por ciento de los cuatrocientos cincuenta dólares fueron procesados en dos mil veintiséis sin demoras.»
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
