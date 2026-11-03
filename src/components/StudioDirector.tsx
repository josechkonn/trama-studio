import React, { useState } from 'react';
import { 
  Send, 
  Sparkles, 
  ChevronDown, 
  ChevronRight, 
  Play, 
  CheckCircle2, 
  Clock, 
  Terminal, 
  Tv, 
  Box, 
  Smile, 
  FileText,
  Wand2,
  AlertCircle
} from 'lucide-react';
import { ChatMessage, VideoProject, VideoStyleId, StageFase } from '../types';

interface StudioDirectorProps {
  darkMode: boolean;
  project: VideoProject;
  setProject: React.Dispatch<React.SetStateAction<VideoProject>>;
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  onTriggerRender: () => void;
  isGenerating: boolean;
}

export const StudioDirector: React.FC<StudioDirectorProps> = ({
  darkMode,
  project,
  setProject,
  messages,
  onSendMessage,
  onTriggerRender,
  isGenerating
}) => {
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
    { id: 'el-diff' as VideoStyleId, title: 'El Diff', icon: Tv, desc: 'Noticiero satírico con humor seco y pruebas reales' },
    { id: 'explicativo-3d' as VideoStyleId, title: '3D Explicativo', icon: Box, desc: 'Un solo mundo 3D continuo sin cortes y foco estricto' },
    { id: 'reel-collage' as VideoStyleId, title: 'Reel Collage', icon: Smile, desc: 'Sketch de comedia absurda con poses recortadas y stickers' },
    { id: 'documental-ev1' as VideoStyleId, title: 'Documental Rápido', icon: FileText, desc: 'Montaje de archivo a 60–180 fotos/minuto con clics en cada corte' },
  ];

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden select-text">
      {/* Barra de Etapas del Pipeline (State Machine) */}
      <div className={`px-6 py-3 border-b flex items-center justify-between select-none ${
        darkMode ? 'bg-dark-surface/40 border-dark-border' : 'bg-light-surface/50 border-light-border'
      } acrylic-blur`}>
        {/* Selector de Estilo Activo */}
        <div className="flex items-center space-x-2">
          {styles.map((s) => {
            const Icon = s.icon;
            const isSelected = project.estilo === s.id;
            return (
              <button
                key={s.id}
                onClick={() => setProject(prev => ({ ...prev, estilo: s.id }))}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-2 transition-all ${
                  isSelected
                    ? 'bg-focal-600 text-white shadow-mac-button'
                    : darkMode
                      ? 'bg-dark-card/60 text-slate-400 hover:text-slate-200 border border-dark-border'
                      : 'bg-light-card text-slate-600 hover:text-slate-900 border border-light-border'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{s.title}</span>
              </button>
            );
          })}
        </div>

        {/* Chips de Progreso de Etapas (Ley Anti-Rotura) */}
        <div className="flex items-center space-x-2">
          {project.etapas.map((etapa, idx) => (
            <div 
              key={etapa.id}
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                etapa.completada
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : project.etapaActual === etapa.fase
                    ? 'bg-focal-500/20 border-focal-500/40 text-focal-300 animate-pulse'
                    : darkMode ? 'bg-slate-900/40 border-slate-800 text-slate-400' : 'bg-slate-100 border-slate-200 text-slate-600'
              }`}
            >
              {etapa.completada ? (
                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
              ) : (
                <Clock className="w-3 h-3 text-slate-400" />
              )}
              <span className="whitespace-nowrap">{etapa.nombre}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Área de Conversación y Dirección */}
      <div className="flex-1 overflow-y-auto p-6 space-y-5">
        {messages.map((msg) => (
          <div 
            key={msg.id} 
            className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'} max-w-4xl mx-auto`}
          >
            {/* Cabecera del Mensaje */}
            <div className="flex items-center space-x-2 text-[11px] text-slate-400 mb-1 px-1">
              <span className="font-semibold">{msg.sender === 'user' ? 'Tú (Director)' : 'FOCAL Agent (Claude Opus 5.5)'}</span>
              <span>·</span>
              <span>{msg.timestamp}</span>
            </div>

            {/* Caja de Pensamiento Extendido (Thought Chunks) */}
            {msg.thinking && (
              <div className="w-full mb-2">
                <button
                  onClick={() => toggleThinking(msg.id)}
                  className={`w-full px-3 py-2 rounded-xl text-xs flex items-center justify-between border transition-colors ${
                    darkMode
                      ? 'bg-slate-900/60 border-slate-800/80 text-focal-300 hover:bg-slate-800/50'
                      : 'bg-slate-100 border-slate-200 text-focal-700 hover:bg-slate-200/50'
                  }`}
                >
                  <span className="flex items-center space-x-2 font-mono text-[11px]">
                    <Sparkles className="w-3.5 h-3.5 text-focal-iris animate-pulse" />
                    <span>Razonamiento del Director (Extended Thinking)</span>
                  </span>
                  {expandedThinking[msg.id] ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                </button>

                {expandedThinking[msg.id] && (
                  <div className={`mt-1 p-3.5 rounded-xl border text-xs font-mono whitespace-pre-wrap leading-relaxed ${
                    darkMode ? 'bg-[#080C14] border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}>
                    {msg.thinking}
                  </div>
                )}
              </div>
            )}

            {/* Herramientas Ejecutadas (Tool Calls) */}
            {msg.tools && msg.tools.length > 0 && (
              <div className="w-full space-y-1.5 mb-2">
                {msg.tools.map((t) => (
                  <div 
                    key={t.id}
                    className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between font-mono ${
                      darkMode ? 'bg-dark-card/50 border-dark-border text-slate-300' : 'bg-light-card border-light-border text-slate-700'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5 truncate">
                      <Terminal className="w-3.5 h-3.5 text-focal-cyan flex-shrink-0" />
                      <span className="font-semibold text-focal-400">{t.name}</span>
                      <span className="text-slate-400 truncate text-[11px]">{JSON.stringify(t.input)}</span>
                    </div>
                    <span className="text-[10px] uppercase font-bold text-emerald-400 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 whitespace-nowrap ml-2">
                      {t.status}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Burbuja Principal del Mensaje */}
            <div className={`p-4 rounded-2xl text-sm leading-relaxed border max-w-3xl shadow-sm ${
              msg.sender === 'user'
                ? 'bg-focal-600 text-white border-focal-500 rounded-br-none'
                : darkMode
                  ? 'bg-dark-card border-dark-border text-slate-100 rounded-bl-none'
                  : 'bg-white border-light-border text-slate-900 rounded-bl-none'
            }`}>
              <div className="whitespace-pre-wrap">{msg.text}</div>

              {/* Botones de Opciones Interactivas (<opciones>) */}
              {msg.opciones && msg.opciones.length > 0 && (
                <div className="mt-3 pt-3 border-t border-inherit flex flex-wrap gap-2">
                  {msg.opciones.map((op, i) => (
                    <button
                      key={i}
                      onClick={() => onSendMessage(op)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                        darkMode
                          ? 'bg-focal-500/20 border-focal-500/40 text-focal-200 hover:bg-focal-500 hover:text-white'
                          : 'bg-focal-50 border-focal-300 text-focal-700 hover:bg-focal-600 hover:text-white'
                      }`}
                    >
                      {op}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Barra de Entrada + Botón Maestro Flotante */}
      <div className={`p-4 border-t select-none transition-colors ${
        darkMode ? 'bg-dark-surface/80 border-dark-border' : 'bg-light-surface/90 border-light-border'
      } acrylic-blur`}>
        <div className="max-w-4xl mx-auto flex items-center space-x-3">
          {/* Botón Maestro Flotante (CleanMyMac Action Capsule) */}
          <button
            onClick={onTriggerRender}
            disabled={isGenerating}
            className={`px-5 py-3 rounded-xl font-semibold text-xs tracking-wide text-white flex items-center space-x-2 transition-all duration-200 flex-shrink-0 ${
              isGenerating
                ? 'bg-slate-700 opacity-60 cursor-not-allowed'
                : 'bg-gradient-to-r from-focal-600 via-focal-iris to-focal-500 hover:brightness-110 shadow-mac-button active:scale-95'
            }`}
          >
            <Wand2 className="w-4 h-4" />
            <span className="whitespace-nowrap">
              {isGenerating ? 'Renderizando...' : 'Renderizar Video'}
            </span>
          </button>

          {/* Formulario de Input del Chat */}
          <form onSubmit={handleSend} className="flex-1 flex items-center relative">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Indica un tema, pega un enlace o pide cambios en el guion..."
              className={`w-full pl-4 pr-12 py-3 rounded-xl text-xs border outline-none transition-all ${
                darkMode
                  ? 'bg-dark-card border-dark-border text-slate-100 focus:border-focal-500 placeholder-slate-500'
                  : 'bg-white border-light-border text-slate-900 focus:border-focal-500 placeholder-slate-400'
              }`}
            />
            <button
              type="submit"
              disabled={!inputText.trim()}
              className={`absolute right-2 p-2 rounded-lg transition-colors ${
                inputText.trim()
                  ? 'bg-focal-500 text-white hover:bg-focal-600'
                  : 'text-slate-500 cursor-not-allowed'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
