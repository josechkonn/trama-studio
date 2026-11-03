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
  RotateCw,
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
    setTimeout(() => setIsPlayingSample(false), 2200);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-8 select-none">
      <div className="max-w-4xl mx-auto w-full space-y-6">
        {/* Encabezado Hero */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight flex items-center space-x-2">
              <Mic className="w-5 h-5 text-amber-400" />
              <span>Estación de Voces · Gemini 3.8 Flash TTS</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Síntesis acústica de alta fidelidad vía Google AI Studio CDP (Puerto 9336)
            </p>
          </div>

          <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            <span>CDP Activo (24 kHz Mono WAV)</span>
          </div>
        </div>

        {/* Catálogo de Voces */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {voices.map((v) => {
            const isSelected = selectedVoice === v.nombre;
            return (
              <div
                key={v.nombre}
                onClick={() => setSelectedVoice(v.nombre)}
                className={`p-4 rounded-2xl border cursor-pointer transition-all duration-150 flex flex-col justify-between ${
                  isSelected
                    ? 'bg-amber-500/10 border-amber-400 shadow-md ring-1 ring-amber-400/40'
                    : darkMode
                      ? 'bg-dark-card/60 border-dark-border hover:border-slate-600'
                      : 'bg-white border-light-border hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center space-x-3">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm ${
                        isSelected ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}>
                        {v.nombre[0]}
                      </div>
                      <div>
                        <h4 className="text-base font-bold flex items-center space-x-2">
                          <span>{v.nombre}</span>
                          <span className="text-xs px-2 py-0.5 rounded-md font-mono bg-slate-800 text-slate-300">
                            {v.genero === 'M' ? 'Masc' : 'Fem'} · {v.idioma}
                          </span>
                        </h4>
                        <span className="text-xs text-amber-400 font-semibold">{v.grupo}</span>
                      </div>
                    </div>

                    {isSelected && (
                      <span className="p-1.5 rounded-full bg-amber-500 text-slate-950 shadow-sm">
                        <Check className="w-4 h-4" />
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-slate-300 line-clamp-2 mt-2 leading-relaxed">
                    {v.descripcion}
                  </p>
                </div>

                <div className="mt-3 pt-2.5 border-t border-inherit flex items-center justify-between text-[11px] text-slate-400 font-mono">
                  <span>Target: -16.0 LUFS</span>
                  <span className="text-emerald-400 font-medium">True Peak: -1.5 dBTP</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Pre-Normalizador de Cifras (cifras.py) */}
        <div className={`p-5 rounded-2xl border ${
          darkMode ? 'bg-dark-card/40 border-dark-border' : 'bg-white border-light-border'
        }`}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center space-x-2">
              <Sliders className="w-4 h-4 text-amber-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Banco de Prueba Fonética (cifras.py)
              </h3>
            </div>
            <span className="text-[11px] text-slate-400 font-mono">EBU R128 Compliant</span>
          </div>

          <div className="space-y-3">
            <input
              type="text"
              value={testText}
              onChange={(e) => setTestText(e.target.value)}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs outline-none border transition-all ${
                darkMode ? 'bg-slate-950/60 border-slate-800 text-slate-200 focus:border-amber-400' : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-amber-400'
              }`}
            />

            <div className="flex items-center justify-between">
              <div className="text-[11px] text-slate-400 font-mono truncate max-w-lg">
                Fonético: <span className="text-amber-400">«El noventa y nueve punto dos por ciento de los cuatrocientos cincuenta dólares...»</span>
              </div>

              <button
                onClick={handlePlaySample}
                disabled={isPlayingSample}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-2 transition-transform active:scale-95 shadow-sm"
              >
                {isPlayingSample ? <RotateCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlayingSample ? 'Reproduciendo...' : 'Probar Muestra'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
