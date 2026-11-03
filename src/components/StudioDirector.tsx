import React, { useState, useRef, useEffect } from 'react';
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
  Sliders,
  Check,
  MonitorPlay
} from 'lucide-react';
import { ChatMessage, VideoProject, VideoStyleId, VoiceMode, AISpeed } from '../types';
import { LiveMonitor } from './LiveMonitor';

interface StudioDirectorProps {
  darkMode: boolean;
  project: VideoProject;
  setProject: React.Dispatch<React.SetStateAction<VideoProject>>;
  onSendMessage: (text: string) => void;
  onTriggerRender: () => void;
  isGenerating: boolean;
  selectedModel?: string;
  setSelectedModel?: (m: string) => void;
  isMonitorOpen?: boolean;
  setIsMonitorOpen?: (open: boolean) => void;
}

export const StudioDirector: React.FC<StudioDirectorProps> = ({
  darkMode,
  project,
  setProject,
  onSendMessage,
  onTriggerRender,
  isGenerating,
  selectedModel = 'gemini-3.8-flash',
  setSelectedModel,
  isMonitorOpen,
  setIsMonitorOpen
}) => {
  const [internalMonitorOpen, setInternalMonitorOpen] = useState(false);
  const monitorActive = isMonitorOpen !== undefined ? isMonitorOpen : internalMonitorOpen;
  const toggleMonitor = (val?: boolean) => {
    const next = val !== undefined ? val : !monitorActive;
    if (setIsMonitorOpen) setIsMonitorOpen(next);
    setInternalMonitorOpen(next);
  };
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [expandedThinking, setExpandedThinking] = useState<Record<string, boolean>>({});
  const [aiSpeed, setAiSpeed] = useState<AISpeed>('fast');
  const [aiDropdownOpen, setAiDropdownOpen] = useState(false);
  const [hoveredModelId, setHoveredModelId] = useState<string | null>(null);
  const [aiCapacity, setAiCapacity] = useState<'low' | 'medium' | 'high'>('medium');
  const aiDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (aiDropdownRef.current && !aiDropdownRef.current.contains(e.target as Node)) {
        setAiDropdownOpen(false);
        setHoveredModelId(null);
      }
    };
    if (aiDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [aiDropdownOpen]);

  // Arrastre y soltado para el carrusel de sugerencias
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeftState, setScrollLeftState] = useState(0);
  const hasMovedRef = useRef(false);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!scrollContainerRef.current) return;
    setIsDragging(true);
    hasMovedRef.current = false;
    setStartX(e.pageX - scrollContainerRef.current.offsetLeft);
    setScrollLeftState(scrollContainerRef.current.scrollLeft);
  };

  const handleMouseLeave = () => {
    setIsDragging(false);
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !scrollContainerRef.current) return;
    e.preventDefault();
    const x = e.pageX - scrollContainerRef.current.offsetLeft;
    const walk = (x - startX) * 1.6; // factor de sensibilidad de arrastre
    if (Math.abs(walk) > 4) {
      hasMovedRef.current = true;
    }
    scrollContainerRef.current.scrollLeft = scrollLeftState - walk;
  };

  const handleCardClick = (rec: string) => {
    // Si el usuario estaba arrastrando, evitar clic accidental
    if (hasMovedRef.current) return;
    setInputText(rec);
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  const toggleThinking = (id: string) => {
    setExpandedThinking(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSend = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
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

  const aiVoices = [
    { nombre: 'Fola', desc: 'Profunda, autoritaria y madura (El Diff / Noticiero)', genero: 'Masc', grupo: 'News' },
    { nombre: 'Kore', desc: 'Serena, institucional y documental (3D Explicativo)', genero: 'Fem', grupo: 'Podcast' },
    { nombre: 'Orus', desc: 'Técnica, pedagógica y nítida (Software Web)', genero: 'Masc', grupo: 'Storyteller' },
    { nombre: 'Zephyr', desc: 'Enérgica, moderna y rápida (Reels & Shorts)', genero: 'Fem', grupo: 'Casual' },
    { nombre: 'Puck', desc: 'Sarcástica, seca y paródica (Comedia)', genero: 'Masc', grupo: 'Casual' },
    { nombre: 'Fenrir', desc: 'Grave de cine, misterio e impacto', genero: 'Masc', grupo: 'Deep' }
  ];

  // Modelos de Antigravity con ramificación de capacidades (Low, Medium, High)
  const aiModelsDetailed = [
    { 
      id: 'gemini-3.8-flash', 
      name: 'Gemini 3.8 Flash', 
      shortName: 'Flash 3.8',
      provider: 'Google AI · Antigravity',
      desc: 'Multimodal de ultra baja latencia con síntesis directa en Google AI Studio.',
      capacities: [
        { id: 'low' as const, label: 'Low', desc: 'Streaming ultrarrápido <85ms' },
        { id: 'medium' as const, label: 'Medium', desc: 'Equilibrado multimodal' }
      ]
    },
    { 
      id: 'claude-opus-5-5', 
      name: 'Claude Opus 5.5', 
      shortName: 'Opus 5.5',
      provider: 'Anthropic · Antigravity',
      desc: 'Dirección audiovisual maestra y razonamiento extendido.',
      capacities: [
        { id: 'low' as const, label: 'Low', desc: 'Respuesta ágil' },
        { id: 'medium' as const, label: 'Medium', desc: 'Adaptive Thinking' },
        { id: 'high' as const, label: 'High', desc: 'Deep Reasoning máximo' }
      ]
    },
    { 
      id: 'gemini-4-argon', 
      name: 'Gemini 4 Argon', 
      shortName: 'Argon',
      provider: 'Google AI · Antigravity',
      desc: 'Investigación técnica, ingesta de documentación y análisis forense web.',
      capacities: [
        { id: 'medium' as const, label: 'Medium', desc: 'Investigación equilibrada' },
        { id: 'high' as const, label: 'High', desc: 'Análisis forense exhaustivo' }
      ]
    },
    { 
      id: 'claude-sonnet-5-5', 
      name: 'Claude Sonnet 5.5', 
      shortName: 'Sonnet 5.5',
      provider: 'Anthropic · Antigravity',
      desc: 'Pensamiento adaptativo para guiones dinámicos y sátira noticiosa El Diff.',
      capacities: [
        { id: 'low' as const, label: 'Low', desc: 'Guion dinámico ágil' },
        { id: 'medium' as const, label: 'Medium', desc: 'Adaptive Thinking' },
        { id: 'high' as const, label: 'High', desc: 'Estructura multicapa' }
      ]
    },
    { 
      id: 'gpt-oss-120b', 
      name: 'OpenCode 120B', 
      shortName: 'OpenCode',
      provider: 'Local / OpenAI',
      desc: 'Generación de código procedural Three.js y shaders Metal.',
      capacities: [
        { id: 'low' as const, label: 'Low', desc: 'Shaders rápidos' },
        { id: 'high' as const, label: 'High', desc: 'Síntesis procedural 3D' }
      ]
    }
  ];

  const currentModelObj = aiModelsDetailed.find(m => m.id === selectedModel) || aiModelsDetailed[0];

  // Lista minimalista de sugerencias para desplazamiento horizontal
  const minimalistRecommendations = [
    'Cómo funciona la memoria en bucle de los agentes en 2026',
    'Por qué WebCodecs y GPU Metal cambiaron el video web',
    'El nuevo estándar de audio broadcast a -16 LUFS',
    'Orquestación orbital 3D continua sin cortes de cámara con React Three Fiber',
    'Sátira tecnológica con dos presentadores en El Diff',
    'Montaje documental vertiginoso a 120 fotos por minuto',
    'Viral Reel Collage con recortes dinámicos y stickers',
    'Comparativa de latencia: Gemini 3.8 Flash vs Claude 3.7 Sonnet',
    'Explicación visual del protocolo MCP y herramientas locales',
    'Creación de trailers cinematográficos con shaders procedimentales'
  ];

  const hasMessages = project.messages && project.messages.length > 0;
  const isVoiceCheckpoint = project.etapaActual === 'voz';

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden select-none relative bg-transparent">
      {/* ======================================================== */}
      {/* SUB-BARRA SUPERIOR: Visible siempre con acceso al Monitor */}
      {/* ======================================================== */}
      <div className={`px-8 py-2.5 border-b flex items-center justify-between select-none ${
        darkMode ? 'bg-dark-surface/40 border-slate-800' : 'bg-light-surface/60 border-slate-200'
      } backdrop-blur-xl animate-fadeIn z-20`}>
        <div className="flex items-center space-x-3">
          <span className={`w-2.5 h-2.5 rounded-full ${
            isGenerating ? 'bg-amber-400 animate-ping' : 'bg-emerald-400'
          }`} />
          <span className="text-xs font-bold tracking-tight text-slate-200">
            {isGenerating 
              ? 'Generando Contenido Audiovisual...' 
              : hasMessages 
                ? `Etapa Activa: ${project.etapaActual.toUpperCase()}`
                : 'Studio Director · Listo para comenzar'}
          </span>
        </div>

        <div className="flex items-center space-x-2">
          {/* Botón Integrado de Monitor de Video en Vivo */}
          <button
            onClick={() => toggleMonitor(!monitorActive)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-2 border transition-all ${
              monitorActive
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md ring-1 ring-amber-400/40'
                : 'bg-[#0D121F] border-slate-700/80 text-slate-200 hover:text-white hover:border-amber-400/60'
            }`}
            title="Abrir Lienzo de Monitor en Vivo (GPU Metal 60 FPS)"
          >
            <MonitorPlay className={`w-3.5 h-3.5 ${monitorActive ? 'text-slate-950' : 'text-amber-400'}`} />
            <span>Monitor en Vivo</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          </button>

          {hasMessages && (
            <button
              onClick={() => setCopilotOpen(!copilotOpen)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-2 border transition-all ${
                copilotOpen
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                  : 'bg-[#0D121F] border-slate-700/80 text-slate-200 hover:text-white hover:bg-slate-800'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
              <span>Detalles Técnicos</span>
            </button>
          )}
        </div>
      </div>

      {/* ======================================================== */}
      {/* VISTA DEL MONITOR INTEGRADO DENTRO DE STUDIO DIRECTOR    */}
      {/* ======================================================== */}
      {monitorActive ? (
        <div className="flex-1 flex flex-col h-full overflow-hidden relative animate-fadeIn z-30">
          <div className="px-6 py-2.5 bg-[#0B0F19] border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-bold text-slate-200">
                Monitor Integrado de Estudio · Lienzo GPU Metal ({project.formato === 'horizontal' ? '16:9 YouTube' : '9:16 Shorts'})
              </span>
            </div>
            <button
              onClick={() => toggleMonitor(false)}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-1.5 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
            >
              <span>Volver a la Dirección</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 overflow-hidden">
            <LiveMonitor darkMode={darkMode} project={project} setProject={setProject} />
          </div>
        </div>
      ) : (
        /* ÁREA CENTRAL: Mensajes o Estado Hero Minimalista */
        <div className="flex-1 flex flex-col overflow-y-auto relative">
        {/* PARO DE CONTROL EN ETAPA DE VOZ */}
        {isVoiceCheckpoint ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 max-w-2xl mx-auto w-full animate-fadeIn">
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
                      : `Punto de Control: Voz ${project.vozSeleccionada}`}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    El guion está redactado. Confirma el audio antes del render de video.
                  </p>
                </div>
              </div>

              {project.vozModo === 'custom-upload' ? (
                <div className="space-y-5 py-3">
                  <input
                    type="file"
                    ref={audioInputRef}
                    onChange={handleAudioUpload}
                    accept="audio/*,.wav,.mp3,.m4a"
                    className="hidden"
                  />

                  {project.archivoVozPropio ? (
                    <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                        <div>
                          <p className="text-sm font-bold text-slate-100">{project.archivoVozPropio}</p>
                          <p className="text-xs text-slate-400 font-mono">Audio listo para alinear subtítulos</p>
                        </div>
                      </div>
                      <button
                        onClick={() => audioInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                      >
                        Cambiar
                      </button>
                    </div>
                  ) : (
                    <div
                      onClick={() => audioInputRef.current?.click()}
                      className="border-2 border-dashed border-slate-700 hover:border-amber-400 rounded-2xl p-7 flex flex-col items-center justify-center cursor-pointer transition-all bg-slate-900/40 hover:bg-slate-900/70"
                    >
                      <Upload className="w-8 h-8 text-amber-400 mb-2 animate-bounce" />
                      <p className="text-sm font-bold text-slate-200 mb-1">
                        Haz clic para subir tu locución de voz (WAV / MP3)
                      </p>
                      <p className="text-xs text-slate-400">
                        Alineación automática de subtítulos con Whisper
                      </p>
                    </div>
                  )}

                  <div className="flex items-center justify-end pt-3 border-t border-slate-800">
                    <button
                      onClick={onTriggerRender}
                      disabled={!project.archivoVozPropio}
                      className="px-6 py-2.5 rounded-full text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-40 flex items-center space-x-2 transition-all shadow-md shadow-amber-500/20"
                    >
                      <span>Avanzar al Render de Video</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 py-3">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-xs font-bold text-slate-200">
                      Selecciona la voz para la síntesis en Google AI Studio (24 kHz · -16 LUFS):
                    </p>
                    <span className="text-[11px] font-mono text-amber-400 font-bold">
                      Activa: {project.vozSeleccionada}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-1">
                    {aiVoices.map((v) => {
                      const isSelected = project.vozSeleccionada === v.nombre;
                      return (
                        <div
                          key={v.nombre}
                          onClick={() => setProject(prev => ({ ...prev, vozSeleccionada: v.nombre }))}
                          className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                            isSelected
                              ? 'bg-amber-500/15 border-amber-400 shadow-md ring-1 ring-amber-400/50'
                              : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div>
                            <div className="flex items-center space-x-2">
                              <span className="text-sm font-bold text-slate-100">{v.nombre}</span>
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 font-medium">
                                {v.genero} · {v.grupo}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">{v.desc}</p>
                          </div>

                          {isSelected && (
                            <span className="p-1 rounded-full bg-amber-500 text-slate-950 flex-shrink-0">
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                    <button
                      onClick={() => setProject(prev => ({ ...prev, vozModo: 'custom-upload' }))}
                      className="text-xs font-semibold text-slate-400 hover:text-amber-400"
                    >
                      ¿Prefieres subir un archivo WAV propio?
                    </button>

                    <button
                      onClick={onTriggerRender}
                      className="px-6 py-2.5 rounded-full text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-2 transition-all shadow-md shadow-amber-500/20"
                    >
                      <span>Confirmar Voz ({project.vozSeleccionada}) y Renderizar</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : hasMessages ? (
          /* FLUJO DE MENSAJES Y RESPUESTAS DEL DIRECTOR */
          <div className="flex-1 overflow-y-auto p-6 max-w-5xl mx-auto w-full space-y-5 select-text">
            {project.messages.map((msg) => (
              <div 
                key={msg.id}
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div className={`max-w-[85%] p-4 rounded-2xl text-sm leading-relaxed ${
                  msg.sender === 'user'
                    ? 'bg-amber-500 text-slate-950 font-medium rounded-br-none shadow-md'
                    : darkMode
                      ? 'bg-[#0B0F19] border border-slate-800 text-slate-200 rounded-bl-none shadow-xl'
                      : 'bg-white border border-slate-200 text-slate-800 rounded-bl-none shadow-md'
                }`}>
                  {msg.thinking && (
                    <div className="mb-3 pb-3 border-b border-slate-800">
                      <button
                        onClick={() => toggleThinking(msg.id)}
                        className="w-full flex items-center justify-between text-xs font-bold text-amber-400 hover:text-amber-300"
                      >
                        <span className="flex items-center space-x-1.5">
                          <Cpu className="w-3.5 h-3.5 text-amber-400" />
                          <span>Pensamiento de Dirección ({selectedModel})</span>
                        </span>
                        {expandedThinking[msg.id] ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {expandedThinking[msg.id] && (
                        <div className="mt-2 text-xs text-slate-300 bg-slate-950/80 p-3 rounded-xl border border-slate-800 font-mono whitespace-pre-line leading-relaxed">
                          {msg.thinking}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="whitespace-pre-line text-sm">
                    {msg.text}
                  </div>

                  {msg.text.includes('masterizado con éxito') && (
                    <div className="mt-3.5 pt-3 border-t border-slate-800/80 flex items-center justify-between">
                      <button
                        onClick={() => toggleMonitor(true)}
                        className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-2 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Abrir en Monitor de Estudio</span>
                      </button>
                      <span className="text-[11px] font-mono text-emerald-400 font-bold">
                        1080p @ 60fps · Metal
                      </span>
                    </div>
                  )}

                  {msg.tools && msg.tools.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-slate-800/80 space-y-1.5">
                      {msg.tools.map((t) => (
                        <div key={t.id} className="flex items-center space-x-2 text-xs font-mono text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-md border border-emerald-500/20">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{t.name}</span>
                          <span className="text-slate-500">·</span>
                          <span className="text-slate-300 truncate">{t.output || 'Completado'}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <span className="text-[11px] text-slate-500 mt-1 px-1">
                  {msg.timestamp}
                </span>
              </div>
            ))}
          </div>
        ) : (
          /* ESTADO INICIAL: 4 CARDS GRANDES DE ESTILO PARA CLICKEAR RÁPIDAMENTE */
          <div className="flex-1 flex flex-col items-center justify-center p-6 max-w-5xl mx-auto w-full animate-fadeIn">
            <div className="text-center mb-6 max-w-xl">
              <h2 className="text-2xl font-extrabold tracking-tight text-slate-100 mb-1.5">
                Selecciona el Estilo Audiovisual
              </h2>
              <p className="text-xs text-slate-400 font-medium">
                Haz clic en el formato que deseas producir para comenzar
              </p>
            </div>

            {/* Las 4 Cards Grandes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
              {styles.map((s) => {
                const isSelected = project.estilo === s.id;
                const Icon = s.icon;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setProject(prev => ({ ...prev, estilo: s.id }))}
                    className={`p-5 rounded-2xl text-left border transition-all duration-200 flex flex-col justify-between min-h-[160px] ${
                      isSelected
                        ? 'bg-amber-500/15 border-amber-400 shadow-xl shadow-amber-500/10 ring-1 ring-amber-400/50'
                        : darkMode
                          ? 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
                          : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className={`p-2.5 rounded-xl transition-colors ${
                          isSelected 
                            ? 'bg-amber-500 text-slate-950 shadow-md' 
                            : 'bg-slate-800/80 text-amber-400 border border-slate-700'
                        }`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        {isSelected && (
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 ring-4 ring-amber-400/20" />
                        )}
                      </div>

                      <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block mb-1">
                        {s.tag}
                      </span>
                      <h4 className="text-sm font-extrabold text-slate-100 mb-1 leading-snug">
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
        )}
      </div>
      )}

      {/* ======================================================== */}
      {/* SUGERENCIAS MINIMALISTAS: ARRASTRAR Y SOLTAR (SIN SCROLLBAR) */}
      {/* ======================================================== */}
      {!hasMessages && (
        <div className="w-full max-w-5xl mx-auto px-6 mb-2 relative group">
          {/* Fades sutiles laterales para acentuar el arrastre horizontal */}
          <div className="absolute left-6 top-0 bottom-0 w-8 bg-gradient-to-r from-[#07090E] to-transparent pointer-events-none z-10" />
          <div className="absolute right-6 top-0 bottom-0 w-8 bg-gradient-to-l from-[#07090E] to-transparent pointer-events-none z-10" />

          <div 
            ref={scrollContainerRef}
            onMouseDown={handleMouseDown}
            onMouseLeave={handleMouseLeave}
            onMouseUp={handleMouseUp}
            onMouseMove={handleMouseMove}
            onWheel={(e) => {
              if (scrollContainerRef.current) {
                scrollContainerRef.current.scrollLeft += e.deltaY;
              }
            }}
            className={`flex items-center space-x-2.5 overflow-x-auto no-scrollbar py-2 px-3 select-none ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            {minimalistRecommendations.map((rec, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleCardClick(rec)}
                className="flex-shrink-0 px-4 py-1.5 rounded-full text-xs font-medium border transition-all text-slate-300 hover:text-white bg-slate-900/80 hover:bg-slate-800 border-slate-800 hover:border-amber-400/80 shadow-sm active:scale-95"
              >
                {rec}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* BARRA DE CONVERSACIÓN INTEGRADA AL FONDO (FULL WIDTH)    */}
      {/* ======================================================== */}
      <div className="w-full p-4 border-t border-slate-800 bg-[#07090E] shadow-[0_-10px_30px_rgba(0,0,0,0.6)] z-20">
        <div className="w-full max-w-5xl mx-auto">
          {/* Vista previa de imágenes adjuntas */}
          {project.imagenesAdjuntas && project.imagenesAdjuntas.length > 0 && (
            <div className="flex items-center space-x-2 mb-2 px-1 overflow-x-auto py-1">
              {project.imagenesAdjuntas.map((img, idx) => (
                <div key={idx} className="relative w-12 h-12 rounded-xl overflow-hidden border border-slate-700 flex-shrink-0 group shadow-md">
                  <img src={img} alt="Referencia" className="w-full h-full object-cover" />
                  <button
                    onClick={() => removeImage(idx)}
                    className="absolute inset-0 bg-black/70 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Cápsula Unificada de Entrada (100% sólida para máxima legibilidad) */}
          <div className={`w-full rounded-2xl border transition-all shadow-2xl p-3 flex flex-col space-y-2.5 ${
            darkMode 
              ? 'bg-[#0B0F19] border-slate-700 focus-within:border-amber-400 focus-within:ring-1 focus-within:ring-amber-400/40' 
              : 'bg-white border-slate-300 focus-within:border-amber-400'
          }`}>
            {/* Fila Superior: Adjuntar + Input Texto + Botón Enviar */}
            <div className="flex items-center space-x-3 w-full">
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
                className="p-2 rounded-xl text-slate-400 hover:text-amber-400 hover:bg-slate-800/80 transition-colors flex-shrink-0 relative"
                title="Adjuntar imágenes de referencia"
              >
                <ImageIcon className="w-5 h-5" />
                {project.imagenesAdjuntas && project.imagenesAdjuntas.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black flex items-center justify-center">
                    {project.imagenesAdjuntas.length}
                  </span>
                )}
              </button>

              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Escribe la idea, premisa o instrucciones para tu video..."
                className="flex-1 bg-transparent text-sm font-medium outline-none text-slate-100 placeholder-slate-500"
              />

              <button
                type="button"
                onClick={() => handleSend()}
                disabled={!inputText.trim()}
                className="p-2.5 rounded-xl bg-amber-500 text-slate-950 disabled:opacity-40 hover:bg-amber-400 transition-colors flex-shrink-0 shadow-md font-bold"
                title="Enviar al Director"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>

            {/* Fila Inferior: Selector de IA (Izquierda) + Formato + Duración + Voz */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80 text-xs">
              {/* Selector Destacado de IA con Ramificación de Capacidad (A la Izquierda) */}
              <div className="relative" ref={aiDropdownRef}>
                <button
                  type="button"
                  onClick={() => setAiDropdownOpen(!aiDropdownOpen)}
                  className={`px-3 py-1.5 rounded-xl border flex items-center space-x-2 transition-all text-xs font-bold ${
                    aiDropdownOpen
                      ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md ring-2 ring-amber-400/40'
                      : 'bg-[#111625] border-slate-700 text-slate-200 hover:border-amber-400/80 hover:bg-slate-800'
                  }`}
                  title="Cambiar Motor de IA y Capacidad de Razonamiento"
                >
                  <Cpu className={`w-3.5 h-3.5 ${aiDropdownOpen ? 'text-slate-950' : 'text-amber-400'}`} />
                  <span className="font-extrabold">{currentModelObj.shortName}</span>
                  <span className={`${aiDropdownOpen ? 'text-slate-950/60' : 'text-slate-600'}`}>·</span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-black uppercase tracking-wider ${
                    aiDropdownOpen
                      ? 'bg-slate-950 text-amber-400'
                      : aiCapacity === 'high'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                        : aiCapacity === 'medium'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  }`}>
                    {aiCapacity}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${aiDropdownOpen ? 'rotate-180' : 'text-slate-400'}`} />
                </button>

                {/* Popover de Modelo 100% opaco y con alto contraste para no confundirse con el fondo */}
                {aiDropdownOpen && (
                  <div 
                    onMouseLeave={() => setHoveredModelId(null)}
                    className="absolute bottom-full left-0 mb-2 w-64 rounded-2xl bg-[#0D121F] border border-slate-600/90 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] ring-1 ring-white/10 p-2 z-50 animate-fadeIn space-y-1.5 select-none"
                  >
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-700/80 px-2 pt-1">
                      <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider flex items-center space-x-1.5">
                        <Cpu className="w-3.5 h-3.5 text-amber-400" />
                        <span>Motor de IA</span>
                      </span>
                      <span className="text-[9px] text-amber-400 font-mono font-bold">Antigravity</span>
                    </div>

                    <div className="space-y-1">
                      {aiModelsDetailed.map((m) => {
                        const isSelected = selectedModel === m.id;
                        const isHovered = hoveredModelId === m.id;
                        return (
                          <div
                            key={m.id}
                            onMouseEnter={() => setHoveredModelId(m.id)}
                            onClick={() => {
                              if (setSelectedModel) setSelectedModel(m.id);
                              if (!m.capacities.some(c => c.id === aiCapacity)) {
                                setAiCapacity(m.capacities[0].id);
                              }
                            }}
                            className={`relative flex items-center justify-between px-2.5 py-2 rounded-xl border cursor-pointer transition-all ${
                              isSelected
                                ? 'bg-amber-500/20 border-amber-400 text-amber-300 shadow-sm font-semibold'
                                : isHovered
                                  ? 'bg-[#1A2236] border-slate-600 text-white shadow-sm'
                                  : 'bg-[#111726] border-slate-800 text-slate-200 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center space-x-2 min-w-0">
                              <span className="text-xs font-bold truncate">{m.name}</span>
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-400 font-mono flex-shrink-0">
                                {m.provider.split('·')[0].trim()}
                              </span>
                            </div>

                            <ChevronRight className={`w-3.5 h-3.5 flex-shrink-0 transition-transform ${
                              isHovered ? 'text-amber-400 translate-x-0.5' : 'text-slate-500'
                            }`} />

                            {/* Sub-select de capacidad en hover: 100% sólido, opaco, con relieve y sin transparencias confusas */}
                            {isHovered && (
                              <div
                                className="absolute left-full top-0 ml-2 w-52 rounded-2xl bg-[#0D121F] border border-slate-600/90 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] ring-1 ring-white/10 p-2 z-50 animate-fadeIn space-y-1 before:absolute before:-left-3 before:top-0 before:bottom-0 before:w-3 before:content-['']"
                                onMouseEnter={() => setHoveredModelId(m.id)}
                              >
                                <div className="flex items-center justify-between pb-1 mb-1 border-b border-slate-700/80 px-2 pt-0.5">
                                  <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">
                                    Capacidad
                                  </span>
                                  <span className="text-[9px] text-amber-400 font-mono font-bold">
                                    {m.shortName}
                                  </span>
                                </div>

                                {m.capacities.map((cap) => {
                                  const isCapActive = isSelected && aiCapacity === cap.id;
                                  return (
                                    <button
                                      key={cap.id}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (setSelectedModel) setSelectedModel(m.id);
                                        setAiCapacity(cap.id);
                                        setAiDropdownOpen(false);
                                        setHoveredModelId(null);
                                      }}
                                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                                        isCapActive
                                          ? 'bg-amber-500 text-slate-950 font-bold border-amber-400 shadow-md'
                                          : 'bg-[#111726] border-slate-800 text-slate-200 hover:bg-[#1A2236] hover:border-slate-600 hover:text-white'
                                      }`}
                                    >
                                      <span className="flex items-center space-x-1.5">
                                        <span className={`w-2 h-2 rounded-full ${
                                          cap.id === 'high' 
                                            ? 'bg-rose-400 shadow-sm shadow-rose-400/50' 
                                            : cap.id === 'medium' 
                                              ? 'bg-amber-400 shadow-sm shadow-amber-400/50' 
                                              : 'bg-emerald-400 shadow-sm shadow-emerald-400/50'
                                        }`} />
                                        <span>{cap.label}</span>
                                      </span>
                                      <span className={`text-[10px] font-mono uppercase tracking-wider ${
                                        isCapActive ? 'text-slate-950 font-black' : 'text-slate-400'
                                      }`}>
                                        {cap.id}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Select 1: Formato */}
              <div className="flex items-center space-x-1.5 bg-[#111625] border border-slate-700 rounded-xl px-2.5 py-1 text-slate-300">
                {project.formato === 'horizontal' ? (
                  <Monitor className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                ) : (
                  <Smartphone className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                )}
                <span className="text-[11px] font-semibold text-slate-400">Formato:</span>
                <select
                  value={project.formato}
                  onChange={(e) => setProject(prev => ({ ...prev, formato: e.target.value as any }))}
                  className="bg-transparent text-xs font-bold text-slate-200 outline-none cursor-pointer pr-1"
                >
                  <option value="horizontal" className="bg-[#0D121F] text-slate-200">16:9 YouTube (Horizontal)</option>
                  <option value="vertical" className="bg-[#0D121F] text-slate-200">9:16 Shorts / Reels (Vertical)</option>
                </select>
              </div>

              {/* Select 2: Duración */}
              <div className="flex items-center space-x-1.5 bg-[#111625] border border-slate-700 rounded-xl px-2.5 py-1 text-slate-300">
                <Clock className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                <span className="text-[11px] font-semibold text-slate-400">Duración:</span>
                <select
                  value={project.duracionSegundos}
                  onChange={(e) => {
                    const secs = Number(e.target.value);
                    setProject(prev => ({ ...prev, duracionSegundos: secs, palabras: Math.round(secs * 3.7) }));
                  }}
                  className="bg-transparent text-xs font-bold text-slate-200 outline-none cursor-pointer pr-1"
                >
                  <option value={30} className="bg-[#0D121F] text-slate-200">30 seg (~110 pal)</option>
                  <option value={60} className="bg-[#0D121F] text-slate-200">60 seg (~220 pal)</option>
                  <option value={90} className="bg-[#0D121F] text-slate-200">90 seg (~330 pal)</option>
                  <option value={120} className="bg-[#0D121F] text-slate-200">2 min (~440 pal)</option>
                  <option value={180} className="bg-[#0D121F] text-slate-200">3 min (~660 pal)</option>
                  <option value={300} className="bg-[#0D121F] text-slate-200">5 min (~1100 pal)</option>
                </select>
              </div>

              {/* Select 3: Voz (Estrictamente 2 opciones: Generar con IA o Subir Propia) */}
              <div className="flex items-center space-x-1.5 bg-[#111625] border border-slate-700 rounded-xl px-2.5 py-1 text-slate-300">
                <Mic className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                <span className="text-[11px] font-semibold text-slate-400">Voz:</span>
                <select
                  value={project.vozModo}
                  onChange={(e) => setProject(prev => ({ ...prev, vozModo: e.target.value as VoiceMode }))}
                  className="bg-transparent text-xs font-bold text-slate-200 outline-none cursor-pointer pr-1"
                >
                  <option value="ai-studio" className="bg-[#0D121F] text-slate-200">✨ Generar con IA</option>
                  <option value="custom-upload" className="bg-[#0D121F] text-slate-200">📁 Subir propia</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* COPILOTO DE DETALLES TÉCNICOS (DRAWER LATERAL)           */}
      {/* ======================================================== */}
      {copilotOpen && (
        <aside className={`w-[380px] flex-shrink-0 flex flex-col h-full border-l select-text z-30 transition-all ${
          darkMode ? 'bg-slate-950/95 border-slate-800' : 'bg-white/95 border-slate-200'
        } backdrop-blur-2xl absolute right-0 top-0 bottom-0 shadow-2xl`}>
          <div className="p-4 border-b flex items-center justify-between select-none">
            <div className="flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <h3 className="text-xs font-bold text-slate-100 uppercase tracking-wider">
                Detalles Técnicos del Pipeline
              </h3>
            </div>
            <button
              onClick={() => setCopilotOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
              <span className="text-amber-400 font-bold block">Configuración de Proyecto</span>
              <p className="text-slate-300">Estilo: <strong className="text-white">{project.estilo}</strong></p>
              <p className="text-slate-300">Formato: <strong className="text-white">{project.formato === 'horizontal' ? '16:9 YouTube' : '9:16 Shorts'}</strong></p>
              <p className="text-slate-300">Duración: <strong className="text-white">{project.duracionSegundos}s ({project.palabras} palabras)</strong></p>
              <p className="text-slate-300">Locución: <strong className="text-white">{project.vozModo === 'ai-studio' ? `Gemini Flash (${project.vozSeleccionada})` : 'Audio Propio'}</strong></p>
              <p className="text-slate-300">Modelo IA: <strong className="text-white">{selectedModel} ({aiSpeed})</strong></p>
            </div>

            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
              <span className="text-emerald-400 font-bold block">Hardware & Render</span>
              <p className="text-slate-300">Engine: <strong className="text-white">Remotion WebCodecs GPU Metal</strong></p>
              <p className="text-slate-300">Target Audio: <strong className="text-white">-16.0 LUFS · -1.5 dBTP</strong></p>
              <p className="text-slate-300">Subtítulos: <strong className="text-white">Whisper Word-Level Alignment</strong></p>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
};
