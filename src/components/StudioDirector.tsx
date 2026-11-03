import React, { useState } from 'react';
import { 
  Sparkles, 
  Tv, 
  Box, 
  Smile, 
  FileText,
  Play,
  RotateCw,
  Send,
  ChevronRight,
  ChevronDown,
  Volume2,
  Clock,
  Layers,
  Sliders,
  CheckCircle2,
  Cpu,
  MessageSquare,
  X,
  Lightbulb,
  ArrowRight
} from 'lucide-react';
import { ChatMessage, VideoProject, VideoStyleId } from '../types';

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

  const toggleThinking = (id: string) => {
    setExpandedThinking(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    onSendMessage(inputText.trim());
    setInputText('');
  };

  const styles = [
    { 
      id: 'el-diff' as VideoStyleId, 
      title: 'El Diff', 
      tag: 'Noticiero Satírico', 
      desc: 'Humor seco, 2 presentadores y pruebas forenses reales.',
      icon: Tv,
      color: 'from-amber-500 to-orange-600'
    },
    { 
      id: 'explicativo-3d' as VideoStyleId, 
      title: '3D Explicativo', 
      tag: 'Un Solo Mundo 3D', 
      desc: 'Cámara orbital continua, nodo cognitivo y cero cortes.',
      icon: Box,
      color: 'from-blue-500 to-cyan-500'
    },
    { 
      id: 'reel-collage' as VideoStyleId, 
      title: 'Reel Collage', 
      tag: 'Viral Vertical', 
      desc: 'Sketch absurdo con recortes sin fondo y stickers.',
      icon: Smile,
      color: 'from-pink-500 to-rose-600'
    },
    { 
      id: 'documental-ev1' as VideoStyleId, 
      title: 'Documental', 
      tag: 'Montaje Rápido', 
      desc: 'Ritmo vertiginoso (60-180 fotos/min) con clics en cada corte.',
      icon: FileText,
      color: 'from-indigo-500 to-purple-600'
    },
  ];

  const currentStyleObj = styles.find(s => s.id === project.estilo) || styles[0];
  const hasMessages = project.messages && project.messages.length > 0;

  const quickIdeas = [
    'Cómo funciona la memoria en bucle de la IA agéntica',
    'Por qué WebCodecs y la GPU reemplazan el render tradicional',
    'Las 3 mentiras más grandes sobre los modelos de lenguaje',
    'El nuevo estándar de audio broadcast a -16 LUFS'
  ];

  return (
    <div className="flex-1 flex h-full overflow-hidden select-none relative">
      {/* ======================================================== */}
      {/* ESCENARIO PRINCIPAL HERO (Estilo CleanMyMac 5)            */}
      {/* ======================================================== */}
      <div className="flex-1 flex flex-col h-full overflow-y-auto">
        {/* Sub-barra de Estado de Producción */}
        <div className={`px-8 py-3 border-b flex items-center justify-between select-none ${
          darkMode ? 'bg-dark-surface/40 border-slate-800' : 'bg-light-surface/60 border-slate-200'
        } backdrop-blur-xl`}>
          <div className="flex items-center space-x-3">
            <span className={`w-2.5 h-2.5 rounded-full ${
              isGenerating ? 'bg-amber-400 animate-ping' : 'bg-emerald-400'
            }`} />
            <span className="text-xs font-semibold tracking-wider uppercase text-slate-300">
              {isGenerating ? 'Renderizando Video...' : `Etapa Activa: ${project.etapaActual.toUpperCase()}`}
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-xs text-slate-400 font-medium">
              {hasMessages ? `${project.messages.length} intercambios de dirección` : 'Sin iniciar'}
            </span>
          </div>

          {/* Botón para Abrir Copiloto IA (solo si hay chat o si se quiere abrir) */}
          <button
            onClick={() => setCopilotOpen(!copilotOpen)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center space-x-2 border transition-all ${
              copilotOpen
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm'
                : darkMode
                  ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white hover:border-slate-600'
                  : 'bg-white border-slate-300 text-slate-700 hover:text-black'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Copiloto de Dirección</span>
            {hasMessages && (
              <span className="w-2 h-2 rounded-full bg-amber-400" />
            )}
          </button>
        </div>

        {/* Centro Visual Hero de CleanMyMac 5 */}
        <div className="flex-1 flex flex-col items-center justify-center p-8 max-w-4xl mx-auto w-full">
          {/* El Orbe Cinematográfico FOCAL (Aperture Iris) */}
          <div className="relative flex items-center justify-center mb-6 group cursor-pointer" onClick={onTriggerRender}>
            {/* Halo de Resplandor Neón */}
            <div className={`absolute -inset-8 rounded-full blur-3xl opacity-35 transition-all duration-700 ${
              isGenerating
                ? 'bg-gradient-to-tr from-amber-500 via-rose-500 to-indigo-600 animate-spin-slow opacity-75'
                : 'bg-gradient-to-tr from-amber-500/30 via-indigo-500/20 to-cyan-500/30 group-hover:opacity-60'
            }`} />

            {/* Anillos concéntricos de apertura */}
            <div className={`w-48 h-48 rounded-full border border-dashed p-3 transition-all duration-500 ${
              darkMode ? 'border-slate-700/60' : 'border-slate-300'
            } ${isGenerating ? 'animate-spin-slow' : 'group-hover:rotate-45'}`}>
              <div className={`w-full h-full rounded-full border p-3 flex items-center justify-center ${
                darkMode ? 'border-amber-500/40 bg-dark-surface/80' : 'border-amber-500/30 bg-white/90'
              } backdrop-blur-2xl shadow-2xl`}>
                {/* Iris Interno */}
                <div className="w-28 h-28 rounded-full bg-gradient-to-tr from-[#0F172A] to-[#1E293B] border border-amber-500/40 flex flex-col items-center justify-center relative overflow-hidden shadow-inner">
                  <div className="absolute inset-0 bg-[radial-gradient(#f59e0b_1px,transparent_1px)] [background-size:12px_12px] opacity-25" />
                  
                  {isGenerating ? (
                    <RotateCw className="w-9 h-9 text-amber-400 animate-spin relative z-10" />
                  ) : (
                    <currentStyleObj.icon className="w-9 h-9 text-amber-400 relative z-10 transition-transform group-hover:scale-110" />
                  )}

                  <span className="text-[9px] uppercase font-bold tracking-widest text-amber-400 mt-1.5 relative z-10">
                    {isGenerating ? 'PROCESANDO' : 'FOCAL CORE'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Título Principal */}
          <div className="text-center mb-6">
            <h2 className="text-2xl font-black tracking-tight text-slate-100 mb-1">
              {project.titulo}
            </h2>
            <p className="text-xs text-slate-400 font-medium">
              Estilo activo: <strong className="text-amber-400">{currentStyleObj.title}</strong> · {currentStyleObj.desc}
            </p>
          </div>

          {/* Cuadrícula Bento de Parámetros */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full mb-6">
            {/* Tarjeta 1: Estilo Visual */}
            <div className={`p-3.5 rounded-2xl border transition-all ${
              darkMode 
                ? 'bg-dark-card/60 border-slate-800 hover:border-slate-700' 
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}>
              <div className="flex items-center space-x-1.5 text-slate-400 text-xs mb-1 font-medium">
                <currentStyleObj.icon className="w-3.5 h-3.5 text-amber-400" />
                <span>Estilo</span>
              </div>
              <div className="text-xs font-bold text-slate-100 truncate">
                {currentStyleObj.title}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                {currentStyleObj.tag}
              </div>
            </div>

            {/* Tarjeta 2: Voz y Audio */}
            <div className={`p-3.5 rounded-2xl border transition-all ${
              darkMode 
                ? 'bg-dark-card/60 border-slate-800 hover:border-slate-700' 
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}>
              <div className="flex items-center space-x-1.5 text-slate-400 text-xs mb-1 font-medium">
                <Volume2 className="w-3.5 h-3.5 text-indigo-400" />
                <span>Voz Principal</span>
              </div>
              <div className="text-xs font-bold text-slate-100 truncate">
                {project.vozSeleccionada} (ES)
              </div>
              <div className="text-[10px] text-emerald-400 font-mono mt-0.5 truncate">
                -16.0 LUFS EBU R128
              </div>
            </div>

            {/* Tarjeta 3: Métricas de Video */}
            <div className={`p-3.5 rounded-2xl border transition-all ${
              darkMode 
                ? 'bg-dark-card/60 border-slate-800 hover:border-slate-700' 
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}>
              <div className="flex items-center space-x-1.5 text-slate-400 text-xs mb-1 font-medium">
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                <span>Duración</span>
              </div>
              <div className="text-xs font-bold text-slate-100 truncate">
                {Math.floor(project.duracionSegundos / 60)}m {project.duracionSegundos % 60}s
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                {project.palabras} palabras (~224 ppm)
              </div>
            </div>

            {/* Tarjeta 4: Motor y GPU */}
            <div className={`p-3.5 rounded-2xl border transition-all ${
              darkMode 
                ? 'bg-dark-card/60 border-slate-800 hover:border-slate-700' 
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}>
              <div className="flex items-center space-x-1.5 text-slate-400 text-xs mb-1 font-medium">
                <Cpu className="w-3.5 h-3.5 text-rose-400" />
                <span>Aceleración</span>
              </div>
              <div className="text-xs font-bold text-slate-100 truncate">
                Remotion GPU
              </div>
              <div className="text-[10px] text-emerald-400 mt-0.5 truncate">
                WebCodecs 60 fps
              </div>
            </div>
          </div>

          {/* Selector de Estilo Rápido */}
          <div className="w-full flex items-center justify-center space-x-2 mb-6">
            {styles.map((s) => {
              const isSelected = project.estilo === s.id;
              const Icon = s.icon;
              return (
                <button
                  key={s.id}
                  onClick={() => setProject(prev => ({ ...prev, estilo: s.id }))}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5 border transition-all ${
                    isSelected
                      ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md shadow-amber-500/20'
                      : darkMode
                        ? 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                        : 'bg-white border-slate-200 text-slate-600 hover:text-black hover:border-slate-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{s.title}</span>
                </button>
              );
            })}
          </div>

          {/* Campo de Entrada de Idea (Si no hay mensajes iniciados) */}
          {!hasMessages && (
            <div className="w-full max-w-xl mb-6">
              <form onSubmit={handleSend} className="relative flex items-center">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Escribe la idea de tu video para que el director la desarrolle..."
                  className={`w-full pl-4 pr-12 py-3 rounded-2xl text-xs outline-none border transition-all shadow-lg ${
                    darkMode
                      ? 'bg-slate-900/80 border-slate-700 text-slate-100 focus:border-amber-400'
                      : 'bg-white border-slate-300 text-slate-900 focus:border-amber-400'
                  }`}
                />
                <button
                  type="submit"
                  disabled={!inputText.trim()}
                  className="absolute right-2 p-2 rounded-xl bg-amber-500 text-slate-950 disabled:opacity-40 hover:bg-amber-400 transition-colors shadow-sm"
                  title="Enviar idea al Director"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>

              {/* Ideas Rápidas de Ejemplo */}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                <span className="text-[10px] text-slate-500 font-medium flex items-center space-x-1 mr-1">
                  <Lightbulb className="w-3 h-3 text-amber-400" />
                  <span>Ideas:</span>
                </span>
                {quickIdeas.map((idea, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      onSendMessage(idea);
                    }}
                    className="text-[10px] px-2.5 py-1 rounded-full bg-slate-800/60 hover:bg-slate-700 text-slate-300 border border-slate-700/60 transition-colors"
                  >
                    {idea}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* EL BOTÓN MAESTRO FLOTANTE (CleanMyMac Master Button)     */}
          {/* ======================================================== */}
          <button
            onClick={onTriggerRender}
            disabled={isGenerating}
            className={`px-8 py-3.5 rounded-full text-xs font-black tracking-wider uppercase flex items-center space-x-2.5 shadow-2xl transition-all duration-300 transform active:scale-95 ${
              isGenerating
                ? 'bg-amber-600/50 text-slate-300 cursor-not-allowed border border-amber-500/40'
                : 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-slate-950 hover:brightness-110 shadow-amber-500/30 border border-amber-300 hover:shadow-amber-500/50'
            }`}
          >
            {isGenerating ? (
              <>
                <RotateCw className="w-4 h-4 animate-spin" />
                <span>RENDERIZANDO PIPELINE MAESTRO...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>INICIAR DIRECCIÓN Y RENDERIZAR VIDEO</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ======================================================== */}
      {/* COPILOTO DE DIRECCIÓN LATERAL (Drawer / Split View)      */}
      {/* ======================================================== */}
      {copilotOpen && (
        <aside className={`w-[380px] flex-shrink-0 flex flex-col h-full border-l select-text z-30 transition-all ${
          darkMode ? 'bg-slate-950/95 border-slate-800' : 'bg-white/95 border-slate-200'
        } backdrop-blur-2xl`}>
          {/* Cabecera del Copiloto */}
          <div className="p-4 border-b flex items-center justify-between select-none">
            <div className="flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <h3 className="text-xs font-bold text-slate-100 uppercase tracking-wider">
                Copiloto de Dirección IA
              </h3>
            </div>
            <button
              onClick={() => setCopilotOpen(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Historial de Mensajes y Razonamiento */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {!hasMessages ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500">
                <MessageSquare className="w-8 h-8 text-slate-600 mb-2" />
                <p className="text-xs font-semibold text-slate-400">Sin conversación activa</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Escribe una idea en el campo inferior para comenzar a dirigir este proyecto con IA.
                </p>
              </div>
            ) : (
              project.messages.map((msg) => (
                <div 
                  key={msg.id}
                  className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div className={`max-w-[90%] p-3.5 rounded-2xl text-xs leading-relaxed ${
                    msg.sender === 'user'
                      ? 'bg-amber-500 text-slate-950 font-medium rounded-br-none shadow-sm'
                      : darkMode
                        ? 'bg-slate-900 border border-slate-800 text-slate-200 rounded-bl-none'
                        : 'bg-slate-100 border border-slate-200 text-slate-800 rounded-bl-none shadow-sm'
                  }`}>
                    {/* Tarjeta de Pensamiento Extendido */}
                    {msg.thinking && (
                      <div className="mb-2.5 pb-2.5 border-b border-slate-700/60">
                        <button
                          onClick={() => toggleThinking(msg.id)}
                          className="w-full flex items-center justify-between text-[11px] font-semibold text-amber-400/90 hover:text-amber-300"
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
                          <div className="mt-2 text-[10px] text-slate-400 bg-slate-950/60 p-2.5 rounded-xl border border-slate-800 font-mono whitespace-pre-line leading-relaxed">
                            {msg.thinking}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="whitespace-pre-line">
                      {msg.text}
                    </div>

                    {/* Herramientas Ejecutadas */}
                    {msg.tools && msg.tools.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-slate-700/40 space-y-1.5">
                        {msg.tools.map((t) => (
                          <div key={t.id} className="flex items-center space-x-1.5 text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded-md border border-emerald-500/20">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            <span>{t.name}</span>
                            <span className="text-slate-500">·</span>
                            <span className="text-slate-400 truncate">{t.output || 'OK'}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <span className="text-[10px] text-slate-500 mt-1 px-1">
                    {msg.timestamp}
                  </span>
                </div>
              ))
            )}
          </div>

          {/* Formulario de Entrada */}
          <form onSubmit={handleSend} className="p-3 border-t border-slate-800 select-none">
            <div className="relative flex items-center">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Instruye al director o pide cambios..."
                className={`w-full pl-3 pr-10 py-2.5 rounded-xl text-xs outline-none transition-all ${
                  darkMode
                    ? 'bg-slate-900 border border-slate-800 text-slate-100 focus:border-amber-500/60'
                    : 'bg-slate-100 border border-slate-300 text-slate-900 focus:border-amber-500/60'
                }`}
              />
              <button
                type="submit"
                disabled={!inputText.trim()}
                className="absolute right-1.5 p-1.5 rounded-lg bg-amber-500 text-slate-950 disabled:opacity-40 hover:bg-amber-400 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        </aside>
      )}
    </div>
  );
};
