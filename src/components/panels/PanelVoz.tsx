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
  const [isSynthesizing, setIsSynthesizing] = useState(false);

  const handleContinueToVideo = async () => {
    setIsSynthesizing(true);
    try {
      const continuousScript = project.guionData?.escenas ? project.guionData.escenas.map(e => e.locucion).join(' ') : (project.guionData?.textoCompletoMd || '');
      await fetch('http://localhost:4949/api/voice/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voice: currentVoice,
          text: continuousScript,
          projectId: project.id
        })
      }).catch(() => {});
    } catch (err) {
      console.error('Error sintetizando locución con AI Studio:', err);
    } finally {
      setIsSynthesizing(false);
      setProject(prev => ({
        ...prev,
        etapaActual: 'video',
        seccionActiva: 'video',
        vozSeleccionada: currentVoice,
        etapas: prev.etapas.map(e => e.id === 'voz' ? { ...e, completada: true } : e)
      }));
      onNavigateToPanel('video');
    }
  };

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
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-100">
              Voces
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Selecciona la voz para la narración de tu video.
            </p>
          </div>

          <div className="flex items-center space-x-3 flex-shrink-0">
            <div className="flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-semibold">
              <span className="text-slate-400">Voz activa:</span>
              <span className="font-bold text-amber-400">{currentVoice}</span>
            </div>

            <button
              onClick={handleContinueToVideo}
              disabled={isSynthesizing}
              className="px-4 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 flex items-center space-x-1.5 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
            >
              <span>{isSynthesizing ? 'Sintetizando...' : 'Continuar a Video'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Catálogo de Voces */}
        <div className="space-y-4 min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Catálogo de Voces Disponibles
            </span>
            <span className="text-xs text-slate-500 font-mono">
              6 voces disponibles
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {voices.map((v) => {
              const isSelected = currentVoice === v.nombre;
              const isPlaying = playingVoice === v.nombre;
              const regionName = v.idioma === 'es-ES' ? 'España' : v.idioma === 'es-MX' ? 'México' : 'Latam';
              const genderName = v.genero === 'M' ? 'Masculino' : 'Femenino';

              return (
                <div
                  key={v.nombre}
                  className={`p-5 rounded-2xl border transition-all duration-200 flex flex-col justify-between space-y-4 ${
                    isSelected
                      ? 'bg-amber-500/10 border-amber-400/80 shadow-lg shadow-amber-500/10 ring-1 ring-amber-400/40'
                      : darkMode
                        ? 'bg-[#0E131F]/80 border-slate-800/80 hover:border-slate-700 hover:bg-[#121929]'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {/* Encabezado limpio: Avatar + Nombre en fila propia + Metadatos debajo */}
                  <div className="flex items-start justify-between gap-3 min-w-0">
                    <div className="flex items-start space-x-3 min-w-0 flex-1">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm flex-shrink-0 transition-colors ${
                        isSelected 
                          ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20' 
                          : 'bg-slate-800 text-slate-300'
                      }`}>
                        {v.nombre[0]}
                      </div>
                      <div className="min-w-0 flex-1">
                        {/* Nombre de la voz en su propia línea completa */}
                        <h4 className="text-base font-extrabold text-slate-100 truncate block">
                          {v.nombre}
                        </h4>
                        {/* Metadatos ordenados debajo del nombre */}
                        <div className="flex items-center space-x-1.5 text-xs text-slate-400 mt-0.5 truncate">
                          <span>{genderName}</span>
                          <span className="text-slate-600">·</span>
                          <span>{regionName}</span>
                          <span className="text-slate-600">·</span>
                          <span className="text-amber-400/90 font-medium truncate">{v.grupo}</span>
                        </div>
                      </div>
                    </div>

                    {/* Badge o botón de selección superior */}
                    {isSelected ? (
                      <span className="px-2.5 py-1 rounded-full bg-amber-500 text-slate-950 font-bold text-[10px] flex items-center space-x-1 shadow-sm flex-shrink-0">
                        <Check className="w-3 h-3 stroke-[3]" />
                        <span>Activa</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSelectVoice(v.nombre)}
                        className="px-2.5 py-1 rounded-full text-[10px] font-semibold border border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-600 transition-colors flex-shrink-0"
                      >
                        Seleccionar
                      </button>
                    )}
                  </div>

                  {/* Descripción de estilo en dos líneas limpias */}
                  <p className="text-xs text-slate-300/80 leading-relaxed line-clamp-2">
                    {v.descripcion}
                  </p>

                  {/* Acciones de la tarjeta */}
                  <div className="pt-3 border-t border-slate-800/60 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handlePlayVoice(v)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-all ${
                        isPlaying
                          ? 'bg-amber-500 text-slate-950 font-bold animate-pulse'
                          : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white'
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

                    {isSelected ? (
                      <div className="flex items-center space-x-1.5 text-xs font-bold text-amber-400">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Voz del video</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSelectVoice(v.nombre)}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition-all"
                      >
                        Usar esta voz
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Preescucha de la Locución */}
        <div className={`p-5 rounded-2xl border space-y-3.5 ${
          darkMode ? 'bg-[#0E131F]/80 border-slate-800/80' : 'bg-white border-slate-200'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-200 flex items-center space-x-2">
                <Volume2 className="w-4 h-4 text-amber-400" />
                <span>Preescucha del Guion</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Verifica la locución corrida de las escenas con la voz activa ({currentVoice}).
              </p>
            </div>

            <button
              onClick={() => {
                const targetVoice = voices.find(v => v.nombre === currentVoice) || voices[0];
                handlePlayVoice(targetVoice);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition-all shadow-sm ${
                playingVoice
                  ? 'bg-amber-500 text-slate-950 font-extrabold animate-pulse'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              {playingVoice ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              <span>{playingVoice ? 'Detener Locución' : `Escuchar con ${currentVoice}`}</span>
            </button>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/80 font-mono text-xs text-slate-300 leading-relaxed max-h-32 overflow-y-auto break-words select-text">
            {phoneticText}
          </div>
        </div>

      </div>
    </div>
  );
};