import React, { useState } from 'react';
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

  const currentStyleObj = styles.find(s => s.id === project.estilo) || styles[0];
  const hasMessages = project.messages && project.messages.length > 0;

  const quickIdeas = [
    'Cómo funciona la memoria en bucle de los agentes en 2026',
    'Por qué WebCodecs y GPU Metal cambiaron el video web',
    'El nuevo estándar de audio broadcast a -16 LUFS'
  ];

  return (
    <div className="flex-1 flex h-full overflow-hidden select-none relative">
      {/* ======================================================== */}
      {/* ESCENARIO PRINCIPAL HERO (CleanMyMac 5 Pro)              */}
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

          {/* Botón para Abrir Copiloto de Conversación */}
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

        {/* Centro Visual Hero Despejado */}
        <div className="flex-1 flex flex-col items-center justify-center p-8 max-w-4xl mx-auto w-full">
          {/* El Orbe FOCAL (Elegante y Limpio) */}
          <div className="relative flex items-center justify-center mb-6 group cursor-pointer" onClick={onTriggerRender}>
            <div className={`absolute -inset-8 rounded-full blur-3xl opacity-30 transition-all duration-700 ${
              isGenerating
                ? 'bg-gradient-to-tr from-amber-500 via-rose-500 to-indigo-600 animate-spin-slow opacity-75'
                : 'bg-gradient-to-tr from-amber-500/30 via-indigo-500/20 to-cyan-500/30 group-hover:opacity-60'
            }`} />

            <div className={`w-44 h-44 rounded-full border border-dashed p-3 transition-all duration-500 ${
              darkMode ? 'border-slate-700/60' : 'border-slate-300'
            } ${isGenerating ? 'animate-spin-slow' : 'group-hover:rotate-45'}`}>
              <div className={`w-full h-full rounded-full border p-3 flex items-center justify-center ${
                darkMode ? 'border-amber-500/40 bg-dark-surface/80' : 'border-amber-500/30 bg-white/90'
              } backdrop-blur-2xl shadow-xl`}>
                <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-[#0F172A] to-[#1E293B] border border-amber-500/40 flex flex-col items-center justify-center shadow-inner">
                  {isGenerating ? (
                    <RotateCw className="w-9 h-9 text-amber-400 animate-spin" />
                  ) : (
                    <currentStyleObj.icon className="w-9 h-9 text-amber-400 transition-transform group-hover:scale-110" />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Título Principal con Tipografía Grande y Clara */}
          <div className="text-center mb-8 max-w-2xl">
            <h2 className="text-3xl font-extrabold tracking-tight text-slate-100 mb-2 leading-snug">
              {project.titulo}
            </h2>
            <p className="text-base text-slate-400 font-medium">
              Formato {project.formato === 'horizontal' ? '16:9 YouTube' : '9:16 Shorts'} · Voz {project.vozSeleccionada} · {currentStyleObj.tag}
            </p>
          </div>

          {/* Selector de Estilo: 4 Tarjetas Grandes y Espaciosas */}
          <div className="w-full mb-8">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 text-center">
              Selecciona el Estilo Audiovisual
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

          {/* Campo de Entrada de Idea (Si no hay mensajes iniciados) */}
          {!hasMessages && (
            <div className="w-full max-w-xl mb-8">
              <form onSubmit={handleSend} className="relative flex items-center">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="¿De qué quieres que sea el video? Escribe el tema o idea..."
                  className={`w-full pl-5 pr-14 py-3.5 rounded-2xl text-sm outline-none border transition-all shadow-xl ${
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

          {/* ======================================================== */}
          {/* EL BOTÓN MAESTRO FLOTANTE (Grande, Claro, Contundente)    */}
          {/* ======================================================== */}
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
        <aside className={`w-[400px] flex-shrink-0 flex flex-col h-full border-l select-text z-30 transition-all ${
          darkMode ? 'bg-slate-950/95 border-slate-800' : 'bg-white/95 border-slate-200'
        } backdrop-blur-2xl`}>
          {/* Cabecera del Copiloto */}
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

          {/* Historial de Mensajes y Razonamiento */}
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
                    {/* Tarjeta de Pensamiento Extendido */}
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

                    {/* Herramientas Ejecutadas */}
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

          {/* Formulario de Entrada */}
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
