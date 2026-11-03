import React, { useState } from 'react';
import { 
  Mic, 
  Volume2, 
  Play, 
  Square,
  Check, 
  Radio, 
  Sliders, 
  ShieldCheck, 
  ArrowRight, 
  MessageSquare,
  Sparkles,
  FileAudio,
  Upload,
  CheckCircle2,
  ChevronDown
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
  const currentVoice = project.vozSeleccionada || 'Fola';
  const [playingVoice, setPlayingVoice] = useState<string | null>(null);
  const [justSelected, setJustSelected] = useState<string | null>(null);

  const voices: (VoiceOption & { muestraTexto: string; pitch: number; rate: number })[] = [
    { 
      nombre: 'Fola', 
      descripcion: 'Voz profunda, madura y autoritaria. Ideal para periodismo riguroso, sátira crítica (estilo El Diff) y análisis político.', 
      grupo: 'News & Sátira', 
      genero: 'M', 
      idioma: 'es-ES',
      muestraTexto: 'Buenas noches. Todo lo que creías saber sobre este tema está a punto de cambiar por completo.',
      pitch: 0.85,
      rate: 1.05
    },
    { 
      nombre: 'Kore', 
      descripcion: 'Voz serena, documental y científica. Diseñada para explicativos 3D, tecnología de punta e investigaciones profundas.', 
      grupo: 'Documental & Tech', 
      genero: 'F', 
      idioma: 'es-ES',
      muestraTexto: 'Cada milímetro de esta tecnología fue diseñado para operar con precisión absoluta en condiciones extremas.',
      pitch: 1.0,
      rate: 1.0
    },
    { 
      nombre: 'Orus', 
      descripcion: 'Voz pedagógica, clara y articulada. Perfecta para walkthroughs de software web, tutoriales y arquitectura de código.', 
      grupo: 'Educativo & Web', 
      genero: 'M', 
      idioma: 'es-419',
      muestraTexto: 'Vamos a examinar paso a paso cómo se comunican estos tres componentes en tiempo real.',
      pitch: 0.95,
      rate: 1.05
    },
    { 
      nombre: 'Zephyr', 
      descripcion: 'Voz enérgica, rápida y vibrante. Máxima retención para formatos verticales: Shorts, Reels de Instagram y TikTok.', 
      grupo: 'Shorts & Viral', 
      genero: 'F', 
      idioma: 'es-419',
      muestraTexto: '¡Espera un segundo! ¿Sabías que el noventa por ciento de la gente comete este error todos los días?',
      pitch: 1.15,
      rate: 1.2
    },
    { 
      nombre: 'Puck', 
      descripcion: 'Voz ácida, satírica y conversacional. Gran agilidad para sketches dinámicos, parodias y comentarios irónicos.', 
      grupo: 'Comedia & Ácido', 
      genero: 'M', 
      idioma: 'es-MX',
      muestraTexto: 'Claro, porque obviamente ponerle más botones a la pantalla iba a solucionar todo mágicamente.',
      pitch: 1.25,
      rate: 1.15
    },
    { 
      nombre: 'Fenrir', 
      descripcion: 'Voz cinematográfica grave, solemne y pesada. Perfecta para ensayos históricos, thrillers y documentales dramáticos.', 
      grupo: 'Cine & Épico', 
      genero: 'M', 
      idioma: 'es-ES',
      muestraTexto: 'En el silencio más absoluto, una sola decisión cambió para siempre el destino de esta industria.',
      pitch: 0.7,
      rate: 0.95
    },
  ];

  // Reproducción real con SpeechSynthesis en el navegador / Electron
  const handlePlayVoice = (v: typeof voices[0]) => {
    if (typeof window === 'undefined') return;

    if (playingVoice === v.nombre) {
      window.speechSynthesis?.cancel();
      setPlayingVoice(null);
      return;
    }

    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
      setPlayingVoice(v.nombre);

      const utterance = new SpeechSynthesisUtterance(v.muestraTexto);
      utterance.lang = v.idioma;
      utterance.pitch = v.pitch;
      utterance.rate = v.rate;

      // Buscar voz del sistema en español si existe
      const sysVoices = window.speechSynthesis.getVoices();
      const esVoice = sysVoices.find(sv => sv.lang.startsWith('es') && (v.genero === 'F' ? (sv.name.includes('Monica') || sv.name.includes('Paulina') || sv.name.includes('Helena')) : (sv.name.includes('Jorge') || sv.name.includes('Diego') || sv.name.includes('Juan')))) || sysVoices.find(sv => sv.lang.startsWith('es'));
      if (esVoice) utterance.voice = esVoice;

      utterance.onend = () => setPlayingVoice(null);
      utterance.onerror = () => setPlayingVoice(null);

      window.speechSynthesis.speak(utterance);
    } else {
      setPlayingVoice(v.nombre);
      setTimeout(() => setPlayingVoice(null), 2500);
    }
  };

  const handleSelectVoice = (vName: string) => {
    setJustSelected(vName);
    setProject(prev => ({
      ...prev,
      vozSeleccionada: vName,
      vozModo: 'ai-studio',
      vozData: prev.vozData ? {
        ...prev.vozData,
        vozRecomendada: vName
      } : {
        textoFonetico: '',
        vozRecomendada: vName,
        lufsObjetivo: -16.0,
        ppm: 224
      }
    }));

    try {
      localStorage.setItem('focal_selected_voice', vName);
    } catch (e) {}

    setTimeout(() => setJustSelected(null), 3000);
  };

  const phoneticText = project.vozData?.textoFonetico || 
    (project.guionData?.escenas ? project.guionData.escenas.map(e => e.locucion).join(' ') : 'El noventa y cuatro punto ocho por ciento de las cifras son procesadas fonéticamente a través del script cifras.py.');

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-4 sm:p-6 md:p-8 select-none animate-fadeIn min-w-0">
      <div className="w-full max-w-5xl mx-auto space-y-6 min-w-0">
        
        {/* Encabezado del Panel de Voz */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div className="min-w-0">
            <div className="flex items-center space-x-2 text-xs font-bold text-amber-400 uppercase tracking-widest mb-1">
              <Mic className="w-4 h-4 flex-shrink-0" />
              <span>Etapa 3 · Acústica & Locución</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-100 flex flex-wrap items-center gap-2">
              <span>Estación de Voces & Síntesis TTS</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-semibold flex items-center space-x-1">
                <Radio className="w-3 h-3 animate-pulse" />
                <span>Gemini 3.8 Flash TTS · 24 kHz Mono</span>
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Normalización fonética con cifras.py y calibración broadcast a −16.0 LUFS y &le; −1.5 dBTP.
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

        {/* Banner de Voz Activa para el Video con Selector Rápido */}
        <div className={`p-4 sm:p-5 rounded-2xl border transition-all ${
          justSelected
            ? 'bg-amber-500/20 border-amber-400 ring-2 ring-amber-400/50'
            : darkMode
              ? 'bg-gradient-to-r from-amber-500/10 via-slate-900/90 to-slate-900/90 border-amber-500/30'
              : 'bg-amber-50/80 border-amber-200'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center space-x-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-amber-500 text-slate-950 font-black text-lg flex items-center justify-center flex-shrink-0 shadow-lg shadow-amber-500/20">
                {currentVoice[0]}
              </div>
              <div className="min-w-0">
                <div className="flex items-center space-x-2">
                  <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                    Voz Configurada para este Video
                  </span>
                  {justSelected && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-black animate-bounce">
                      ¡Guardada!
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-black text-slate-100 flex items-center space-x-2 truncate">
                  <span>{currentVoice}</span>
                  <span className="text-xs font-normal text-slate-400">
                    ({voices.find(v => v.nombre === currentVoice)?.grupo || 'Gemini TTS'})
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 truncate">
                  {voices.find(v => v.nombre === currentVoice)?.descripcion}
                </p>
              </div>
            </div>

            {/* Selector Directo en Dropdown */}
            <div className="flex items-center space-x-2 flex-shrink-0">
              <span className="text-xs text-slate-400 font-semibold hidden md:inline">Cambiar a:</span>
              <div className="relative inline-block">
                <select
                  value={currentVoice}
                  onChange={(e) => handleSelectVoice(e.target.value)}
                  className={`appearance-none px-4 py-2 pr-9 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700 text-amber-400 hover:border-amber-400'
                      : 'bg-white border-slate-300 text-slate-900'
                  }`}
                >
                  {voices.map(v => (
                    <option key={v.nombre} value={v.nombre} className="bg-slate-900 text-slate-100">
                      {v.nombre} ({v.genero === 'M' ? 'Masc' : 'Fem'} · {v.grupo})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          </div>
        </div>

        {/* Catálogo de Voces de Estudio */}
        <div className="space-y-3 min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Catálogo de Voces Nativas (Google Gemini Flash TTS)
            </span>
            <span className="text-xs text-slate-400">
              Haz clic en <strong className="text-amber-400">"Usar esta voz"</strong> para aplicarla al video
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {voices.map((v) => {
              const isSelected = currentVoice === v.nombre;
              const isPlaying = playingVoice === v.nombre;

              return (
                <div
                  key={v.nombre}
                  className={`p-4 sm:p-5 rounded-2xl border transition-all duration-200 flex flex-col justify-between space-y-3.5 ${
                    isSelected
                      ? 'bg-amber-500/10 border-amber-400 shadow-xl shadow-amber-500/10 ring-1 ring-amber-400/50'
                      : darkMode
                        ? 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {/* Encabezado de la Card de Voz */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm flex-shrink-0 transition-colors ${
                        isSelected 
                          ? 'bg-amber-500 text-slate-950 shadow-md' 
                          : 'bg-slate-800 text-slate-300'
                      }`}>
                        {v.nombre[0]}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-extrabold flex items-center space-x-2 text-slate-100">
                          <span>{v.nombre}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded font-mono bg-slate-800 text-slate-300 border border-slate-700">
                            {v.genero === 'M' ? 'Masculino' : 'Femenino'} · {v.idioma}
                          </span>
                        </h4>
                        <span className="text-[11px] text-amber-400 font-bold block mt-0.5">{v.grupo}</span>
                      </div>
                    </div>

                    {isSelected && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-black text-[10px] flex items-center space-x-1 shadow-sm flex-shrink-0">
                        <Check className="w-3 h-3 stroke-[3]" />
                        <span>Activa</span>
                      </span>
                    )}
                  </div>

                  {/* Descripción */}
                  <p className="text-xs text-slate-300/90 leading-relaxed">
                    {v.descripcion}
                  </p>

                  {/* Muestra de Audio y Botones de Acción */}
                  <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                    {/* Botón de Escuchar Muestra */}
                    <button
                      type="button"
                      onClick={() => handlePlayVoice(v)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all ${
                        isPlaying
                          ? 'bg-amber-500 text-slate-950 animate-pulse'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      {isPlaying ? (
                        <>
                          <Square className="w-3 h-3 fill-current" />
                          <span>Detener</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                          <span>Probar voz</span>
                        </>
                      )}
                    </button>

                    {/* Botón de Selección Primaria */}
                    <button
                      type="button"
                      onClick={() => handleSelectVoice(v.nombre)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center space-x-1.5 transition-all ${
                        isSelected
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40 cursor-default'
                          : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md shadow-amber-500/20 active:scale-95'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" />
                          <span>Voz Seleccionada</span>
                        </>
                      ) : (
                        <span>Usar esta voz</span>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Reproductor de Prueba y Normalización Fonética cifras.py */}
        <div className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${
          darkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center space-x-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Normalización Fonética (cifras.py)</span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Convierte dígitos, divisas y porcentajes a letra exacta para evitar desalineación en Whisper.
              </p>
            </div>

            <button
              onClick={() => {
                const targetVoice = voices.find(v => v.nombre === currentVoice) || voices[0];
                handlePlayVoice(targetVoice);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition-all shadow-sm ${
                playingVoice
                  ? 'bg-amber-500 text-slate-950 animate-pulse'
                  : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/30'
              }`}
            >
              {playingVoice ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              <span>{playingVoice ? 'Detener Locución' : `Escuchar Guion con ${currentVoice}`}</span>
            </button>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 font-mono text-xs text-slate-300 leading-relaxed max-h-36 overflow-y-auto break-words select-text">
            {phoneticText}
          </div>

          {/* Tarjeta de Calibración Acústica Broadcast */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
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