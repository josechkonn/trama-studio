import React, { useState, useRef } from 'react';
import { 
  Sparkles, 
  Tv, 
  Box, 
  Smile, 
  FileText,
  RotateCw,
  Send,
  ChevronRight,
  ChevronDown,
  Volume2,
  Clock,
  CheckCircle2,
  Cpu,
  MessageSquare,
  X,
  Lightbulb,
  ArrowRight,
  Monitor,
  Smartphone,
  Image as ImageIcon,
  Mic,
  Upload,
  Play,
  Pause,
  Sliders,
  Check
} from 'lucide-react';
import { ChatMessage, VideoProject, VideoStyleId, VoiceMode } from '../types';

interface StudioDirectorProps {
  darkMode: boolean;
  project: VideoProject;
  setProject: React.Dispatch<React.SetStateAction<VideoProject>>;
  onSendMessage: (text: string) => void;
  onTriggerRender: () => void;
  isGenerating: boolean;
}

export const StudioDirector: React.FC<StudioDirectorProps> = ({
  darkMode,
  project,
  setProject,
  onSendMessage,
  onTriggerRender,
  isGenerating
}) => {
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [expandedThinking, setExpandedThinking] = useState<Record<string, boolean>>({});
  const [playingVoiceSample, setPlayingVoiceSample] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  const toggleThinking = (id: string) => {
    setExpandedThinking(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    onSendMessage(inputText.trim());
    setInputText('');
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach(file => {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setProject(prev => ({
            ...prev,
            imagenesAdjuntas: [...(prev.imagenesAdjuntas || []), event.target!.result as string]
          }));
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const removeImage = (index: number) => {
    setProject(prev => ({
      ...prev,
      imagenesAdjuntas: prev.imagenesAdjuntas.filter((_, i) => i !== index)
    }));
  };

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setProject(prev => ({
        ...prev,
        archivoVozPropio: file.name
      }));
    }
  };

  const styles = [
    { 
      id: 'el-diff' as VideoStyleId, 
      title: 'El Diff', 
      tag: 'Noticiero Satírico', 
      desc: 'Humor seco, 2 presentadores y pruebas reales de código.',
      icon: Tv,
    },
    { 
      id: 'explicativo-3d' as VideoStyleId, 
      title: '3D Explicativo', 
      tag: 'Un Solo Mundo 3D', 
      desc: 'Cámara orbital continua, nodo de razonamiento y cero cortes.',
      icon: Box,
    },
    { 
      id: 'reel-collage' as VideoStyleId, 
      title: 'Reel Collage', 
      tag: 'Viral & Stickers', 
      desc: 'Sketch absurdo con poses recortadas y ritmo acelerado.',
      icon: Smile,
    },
    { 
      id: 'documental-ev1' as VideoStyleId, 
      title: 'Documental Rápido', 
      tag: 'Montaje de Archivo', 
      desc: 'Ritmo vertiginoso (60-180 fotos/min) con impacto sonoro.',
      icon: FileText,
    },
  ];

  const durationPresets = [
    { label: '30s', secs: 30 },
    { label: '60s', secs: 60 },
    { label: '90s', secs: 90 },
    { label: '2 min', secs: 120 },
    { label: '3 min', secs: 180 },
    { label: '5 min', secs: 300 },
  ];

  const aiVoices = [
    { nombre: 'Fola', desc: 'Profunda y autoritaria (El Diff / Noticiero)', genero: 'Masc', grupo: 'News' },
    { nombre: 'Kore', desc: 'Serena e institucional (3D Explicativo)', genero: 'Fem', grupo: 'Podcast' },
    { nombre: 'Orus', desc: 'Técnica y pedagógica (Software Web)', genero: 'Masc', grupo: 'Storyteller' },
    { nombre: 'Zephyr', desc: 'Enérgica y moderna (Reels & Shorts)', genero: 'Fem', grupo: 'Casual' },
    { nombre: 'Puck', desc: 'Sarcástica y seca (Comedia absurda)', genero: 'Masc', grupo: 'Casual' },
    { nombre: 'Fenrir', desc: 'Grave de cine e impacto', genero: 'Masc', grupo: 'Deep' }
  ];

  const currentStyleObj = styles.find(s => s.id === project.estilo) || styles[0];
  const hasMessages = project.messages && project.messages.length > 0;
  const isVoiceCheckpoint = project.etapaActual === 'voz';

  const quickIdeas = [
    'Cómo funciona la memoria en bucle de los agentes en 2026',
    'Por qué WebCodecs y GPU Metal cambiaron el video web',
    'El nuevo estándar de audio broadcast a -16 LUFS'
  ];

  return (
    <div className="flex-1 flex h-full overflow-hidden select-none relative">
      {/* ======================================================== */}
      {/* ESCENARIO PRINCIPAL HERO                                 */}
      {/* ======================================================== */}
      <div className="flex-1 flex flex-col h-full overflow-y-auto">
        {/* Sub-barra Superior Despejada */}
        <div className={`px-8 py-3.5 border-b flex items-center justify-between select-none ${
          darkMode ? 'bg-dark-surface/40 border-slate-800' : 'bg-light-surface/60 border-slate-200'
        } backdrop-blur-xl`}>
          <div className="flex items-center space-x-3">
            <span className={`w-3 h-3 rounded-full ${
              isGenerating ? 'bg-amber-400 animate-ping' : 'bg-emerald-400'
            }`} />
            <span className="text-sm font-bold tracking-tight text-slate-200">
              {isGenerating ? 'Renderizando Video...' : `Etapa Activa: ${project.etapaActual.toUpperCase()}`}
            </span>
          </div>

          <button
            onClick={() => setCopilotOpen(!copilotOpen)}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 border transition-all ${
              copilotOpen
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                : darkMode
                  ? 'bg-slate-800/80 border-slate-700 text-slate-200 hover:text-white hover:bg-slate-700'
                  : 'bg-white border-slate-300 text-slate-700 hover:text-black hover:bg-slate-100'
            }`}
          >
            <MessageSquare className="w-4 h-4 text-amber-400" />
            <span>Copiloto de Dirección</span>
            {hasMessages && (
              <span className="w-2 h-2 rounded-full bg-amber-400" />
            )}
          </button>
        </div>

        {/* ======================================================== */}
        {/* PARO DE CONTROL: CHECKPOINT EN LA ETAPA DE VOZ           */}
        {/* ======================================================== */}
        {isVoiceCheckpoint ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 max-w-3xl mx-auto w-full animate-fadeIn">
            <div className={`w-full p-8 rounded-3xl border shadow-2xl ${
              darkMode 
                ? 'bg-[#0B0F19] border-amber-500/40 text-slate-100 shadow-amber-500/10' 
                : 'bg-white border-amber-400 text-slate-900 shadow-xl'
            }`}>
              <div className="flex items-center space-x-3 mb-4">
                <div className="p-3 rounded-2xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  <Volume2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-extrabold tracking-tight">
                    {project.vozModo === 'custom-upload'
                      ? 'Punto de Control: Sube tu archivo de Locución'
                      : 'Punto de Control: Selecciona la Voz de Google AI Studio'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    El guion está listo. Define el audio antes de proceder a la generación y render del video.
                  </p>
                </div>
              </div>

              {/* MODO A: SUBIR MI PROPIA VOZ */}
              {project.vozModo === 'custom-upload' ? (
                <div className="space-y-6 py-4">
                  <input
                    type="file"
                    ref={audioInputRef}
                    onChange={handleAudioUpload}
                    accept="audio/*,.wav,.mp3,.m4a"
                    className="hidden"
                  />

                  {project.archivoVozPropio ? (
                    <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                        <div>
                          <p className="text-sm font-bold text-slate-100">{project.archivoVozPropio}</p>
                          <p className="text-xs text-slate-400 font-mono">Audio cargado correctamente</p>
                        </div>
                      </div>

                      <button
                        onClick={() => audioInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                      >
                        Cambiar archivo
                      </button>
                    </div>
                  ) : (
                    <div
                      onClick={() => audioInputRef.current?.click()}
                      className="border-2 border-dashed border-slate-700 hover:border-amber-400 rounded-3xl p-8 flex flex-col items-center justify-center cursor-pointer transition-all bg-slate-900/40 hover:bg-slate-900/70"
                    >
                      <Upload className="w-10 h-10 text-amber-400 mb-3 animate-bounce" />
                      <p className="text-sm font-bold text-slate-200 mb-1">
                        Haz clic para subir tu locución de voz
                      </p>
                      <p className="text-xs text-slate-400">
                        Formatos soportados: WAV, MP3, M4A (Sincronización automática de subtítulos con Whisper)
                      </p>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-4 border-t border-slate-800">
                    <button
                      onClick={() => setProject(prev => ({ ...prev, vozModo: 'ai-studio' }))}
                      className="text-xs font-semibold text-slate-400 hover:text-amber-400"
                    >
                      ← Cambiar a generar con Google AI Studio
                    </button>

                    <button
                      onClick={onTriggerRender}
                      disabled={!project.archivoVozPropio}
                      className="px-6 py-3 rounded-full text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-40 flex items-center space-x-2 transition-all shadow-md shadow-amber-500/20"
                    >
                      <span>Continuar al Render de Video</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                /* MODO B: SELECCIÓN DE VOZ GOOGLE AI STUDIO */
                <div className="space-y-6 py-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-64 overflow-y-auto p-1">
                    {aiVoices.map((v) => {
                      const isSelected = project.vozSeleccionada === v.nombre;
                      return (
                        <div
                          key={v.nombre}
                          onClick={() => setProject(prev => ({ ...prev, vozSeleccionada: v.nombre }))}
                          className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex items-center justify-between ${
                            isSelected
                              ? 'bg-amber-500/15 border-amber-400 shadow-md ring-1 ring-amber-400/50'
                              : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div>
                            <div className="flex items-center space-x-2">
                              <span className="text-sm font-bold text-slate-100">{v.nombre}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                                {v.genero} · {v.grupo}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 mt-1 line-clamp-1">{v.desc}</p>
                          </div>

                          {isSelected && (
                            <span className="p-1 rounded-full bg-amber-500 text-slate-950">
                              <Check className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-slate-800">
                    <button
                      onClick={() => setProject(prev => ({ ...prev, vozModo: 'custom-upload' }))}
                      className="text-xs font-semibold text-slate-400 hover:text-amber-400"
                    >
                      ¿Prefieres subir tu propia voz? Haz clic aquí
                    </button>

                    <button
                      onClick={onTriggerRender}
                      className="px-6 py-3 rounded-full text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-2 transition-all shadow-md shadow-amber-500/20"
                    >
                      <span>Confirmar Voz y Renderizar Video</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ======================================================== */
          /* PANTALLA DE INICIO HERO Y CONFIGURACIÓN PREVIA AL CHAT    */
          /* ======================================================== */
          <div className="flex-1 flex flex-col items-center justify-center p-8 max-w-4xl mx-auto w-full">
            {/* Título Principal */}
            <div className="text-center mb-6 max-w-2xl">
              <h2 className="text-3xl font-extrabold tracking-tight text-slate-100 mb-2 leading-snug">
                {project.titulo}
              </h2>
              <p className="text-sm text-slate-400 font-medium">
                Configura los parámetros iniciales de tu video antes de comenzar a dirigir con IA
              </p>
            </div>

            {/* Selector de Estilo: 4 Tarjetas Grandes */}
            <div className="w-full mb-6">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 text-center">
                1. Selecciona el Estilo Audiovisual
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {styles.map((s) => {
                  const isSelected = project.estilo === s.id;
                  const Icon = s.icon;
                  return (
                    <button
                      key={s.id}
                      onClick={() => setProject(prev => ({ ...prev, estilo: s.id }))}
                      className={`p-4 rounded-2xl text-left border transition-all flex flex-col justify-between ${
                        isSelected
                          ? 'bg-amber-500/15 border-amber-400 shadow-lg shadow-amber-500/10 ring-1 ring-amber-400/50'
                          : darkMode
                            ? 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <Icon className={`w-5 h-5 ${isSelected ? 'text-amber-400' : 'text-slate-400'}`} />
                          {isSelected && (
                            <span className="w-2 h-2 rounded-full bg-amber-400" />
                          )}
                        </div>
                        <h4 className="text-sm font-bold text-slate-100 mb-0.5">
                          {s.title}
                        </h4>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          {s.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* CONTROLES INICIALES SOLICITADOS: PROPORCIÓN, DURACIÓN Y TIPO DE VOZ */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full mb-6">
              {/* Proporción / Formato */}
              <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 block">
                  2. Proporción / Aspect Ratio
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setProject(prev => ({ ...prev, formato: 'horizontal' }))}
                    className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 border transition-all ${
                      project.formato === 'horizontal'
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>16:9 YouTube</span>
                  </button>

                  <button
                    onClick={() => setProject(prev => ({ ...prev, formato: 'vertical' }))}
                    className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 border transition-all ${
                      project.formato === 'vertical'
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>9:16 Shorts</span>
                  </button>
                </div>
              </div>

              {/* Duración */}
              <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    3. Duración del Video
                  </span>
                  <span className="text-xs font-mono font-bold text-amber-400">
                    {Math.floor(project.duracionSegundos / 60)}m {project.duracionSegundos % 60}s
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {durationPresets.map(preset => (
                    <button
                      key={preset.secs}
                      onClick={() => setProject(prev => ({ ...prev, duracionSegundos: preset.secs, palabras: Math.round(preset.secs * 3.7) }))}
                      className={`py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                        project.duracionSegundos === preset.secs
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Fuente de la Voz */}
              <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 block">
                  4. Fuente de la Voz
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setProject(prev => ({ ...prev, vozModo: 'ai-studio' }))}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center border transition-all ${
                      project.vozModo === 'ai-studio'
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5 mb-1" />
                    <span>Google AI Studio</span>
                  </button>

                  <button
                    onClick={() => setProject(prev => ({ ...prev, vozModo: 'custom-upload' }))}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center border transition-all ${
                      project.vozModo === 'custom-upload'
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5 mb-1" />
                    <span>Subir Locución</span>
                  </button>
                </div>
              </div>
            </div>

            {/* VISTA PREVIA DE IMÁGENES ASOCIADAS */}
            {project.imagenesAdjuntas && project.imagenesAdjuntas.length > 0 && (
              <div className="w-full max-w-xl mb-4 p-3 rounded-2xl bg-slate-900/60 border border-slate-800">
                <span className="text-xs font-bold text-slate-400 mb-2 block">
                  Imágenes de Referencia Asociadas ({project.imagenesAdjuntas.length})
                </span>
                <div className="flex items-center space-x-2 overflow-x-auto py-1">
                  {project.imagenesAdjuntas.map((img, idx) => (
                    <div key={idx} className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-700 flex-shrink-0 group">
                      <img src={img} alt="Referencia" className="w-full h-full object-cover" />
                      <button
                        onClick={() => removeImage(idx)}
                        className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Campo de Entrada de Idea con Botón de Adjuntar Imágenes */}
            {!hasMessages && (
              <div className="w-full max-w-xl mb-6">
                <form onSubmit={handleSend} className="relative flex items-center">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleImageUpload}
                    accept="image/*"
                    multiple
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute left-2.5 p-2 rounded-xl text-slate-400 hover:text-amber-400 hover:bg-slate-800 transition-colors"
                    title="Asociar imágenes al proyecto"
                  >
                    <ImageIcon className="w-5 h-5" />
                  </button>

                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Escribe la idea de tu video..."
                    className={`w-full pl-12 pr-14 py-3.5 rounded-2xl text-sm outline-none border transition-all shadow-xl ${
                      darkMode
                        ? 'bg-slate-900/90 border-slate-700 text-slate-100 placeholder-slate-500 focus:border-amber-400'
                        : 'bg-white border-slate-300 text-slate-900 placeholder-slate-400 focus:border-amber-400'
                    }`}
                  />

                  <button
                    type="submit"
                    disabled={!inputText.trim()}
                    className="absolute right-2 p-2.5 rounded-xl bg-amber-500 text-slate-950 disabled:opacity-40 hover:bg-amber-400 transition-colors shadow-md"
                    title="Enviar idea al Director"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>

                {/* Ideas Rápidas */}
                <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                  <span className="text-xs text-slate-400 font-semibold flex items-center space-x-1 mr-1">
                    <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                    <span>Sugerencias:</span>
                  </span>
                  {quickIdeas.map((idea, idx) => (
                    <button
                      key={idx}
                      onClick={() => onSendMessage(idea)}
                      className="text-xs px-3 py-1.5 rounded-full bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* BOTÓN MAESTRO FLOTANTE */}
            <button
              onClick={onTriggerRender}
              disabled={isGenerating}
              className={`px-10 py-4 rounded-full text-sm font-black tracking-wider uppercase flex items-center space-x-3 shadow-2xl transition-all duration-300 transform active:scale-95 ${
                isGenerating
                  ? 'bg-amber-600/50 text-slate-300 cursor-not-allowed border border-amber-500/40'
                  : 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-slate-950 hover:brightness-110 shadow-amber-500/30 border border-amber-300 hover:shadow-amber-500/50'
              }`}
            >
              {isGenerating ? (
                <>
                  <RotateCw className="w-5 h-5 animate-spin" />
                  <span>RENDERIZANDO PIPELINE MAESTRO...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5" />
                  <span>INICIAR DIRECCIÓN Y AVANZAR PROYECTO</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* ======================================================== */}
      {/* COPILOTO DE DIRECCIÓN LATERAL (Drawer / Split View)      */}
      {/* ======================================================== */}
      {copilotOpen && (
        <aside className={`w-[400px] flex-shrink-0 flex flex-col h-full border-l select-text z-30 transition-all ${
          darkMode ? 'bg-slate-950/95 border-slate-800' : 'bg-white/95 border-slate-200'
        } backdrop-blur-2xl`}>
          <div className="p-4 border-b flex items-center justify-between select-none">
            <div className="flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider">
                Copiloto de Dirección IA
              </h3>
            </div>
            <button
              onClick={() => setCopilotOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {!hasMessages ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500">
                <MessageSquare className="w-8 h-8 text-slate-600 mb-2" />
                <p className="text-sm font-bold text-slate-300">Sin mensajes aún</p>
                <p className="text-xs text-slate-400 mt-1">
                  Escribe una idea en el campo inferior para comenzar a dirigir este proyecto con IA.
                </p>
              </div>
            ) : (
              project.messages.map((msg) => (
                <div 
                  key={msg.id}
                  className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div className={`max-w-[90%] p-4 rounded-2xl text-sm leading-relaxed ${
                    msg.sender === 'user'
                      ? 'bg-amber-500 text-slate-950 font-medium rounded-br-none shadow-sm'
                      : darkMode
                        ? 'bg-slate-900 border border-slate-800 text-slate-200 rounded-bl-none'
                        : 'bg-slate-100 border border-slate-200 text-slate-800 rounded-bl-none shadow-sm'
                  }`}>
                    {msg.thinking && (
                      <div className="mb-3 pb-3 border-b border-slate-700/60">
                        <button
                          onClick={() => toggleThinking(msg.id)}
                          className="w-full flex items-center justify-between text-xs font-bold text-amber-400 hover:text-amber-300"
                        >
                          <span className="flex items-center space-x-1.5">
                            <Cpu className="w-3.5 h-3.5 text-amber-400" />
                            <span>Pensamiento Extendido</span>
                          </span>
                          {expandedThinking[msg.id] ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {expandedThinking[msg.id] && (
                          <div className="mt-2 text-xs text-slate-300 bg-slate-950/70 p-3 rounded-xl border border-slate-800 font-mono whitespace-pre-line leading-relaxed">
                            {msg.thinking}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="whitespace-pre-line text-sm">
                      {msg.text}
                    </div>

                    {msg.tools && msg.tools.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-slate-700/40 space-y-1.5">
                        {msg.tools.map((t) => (
                          <div key={t.id} className="flex items-center space-x-2 text-xs font-mono text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-md border border-emerald-500/20">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{t.name}</span>
                            <span className="text-slate-500">·</span>
                            <span className="text-slate-300 truncate">{t.output || 'OK'}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <span className="text-xs text-slate-500 mt-1 px-1">
                    {msg.timestamp}
                  </span>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSend} className="p-3.5 border-t border-slate-800 select-none">
            <div className="relative flex items-center">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Instruye al director o pide cambios..."
                className={`w-full pl-4 pr-12 py-3 rounded-xl text-sm outline-none transition-all ${
                  darkMode
                    ? 'bg-slate-900 border border-slate-800 text-slate-100 placeholder-slate-500 focus:border-amber-400'
                    : 'bg-slate-100 border border-slate-300 text-slate-900 placeholder-slate-400 focus:border-amber-400'
                }`}
              />
              <button
                type="submit"
                disabled={!inputText.trim()}
                className="absolute right-2 p-2 rounded-lg bg-amber-500 text-slate-950 disabled:opacity-40 hover:bg-amber-400 transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </aside>
      )}
    </div>
  );
};
