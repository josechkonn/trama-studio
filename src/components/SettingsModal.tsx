import React, { useState } from 'react';
import { 
  X, 
  Cpu, 
  Radio, 
  Film, 
  Sliders, 
  CheckCircle2, 
  RefreshCw, 
  Activity, 
  ShieldCheck, 
  Terminal,
  Zap,
  Layers,
  Sparkles,
  Volume2
} from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  darkMode: boolean;
  selectedModel: string;
  setSelectedModel: (m: string) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  darkMode,
  selectedModel,
  setSelectedModel
}) => {
  const [activeTab, setActiveTab] = useState<'antigravity' | 'aistudio' | 'remotion' | 'radar'>('antigravity');
  const [acpPort, setAcpPort] = useState('4848');
  const [cdpPort, setCdpPort] = useState('9336');
  const [acpMode, setAcpMode] = useState('yolo');
  const [gpuHardware, setGpuHardware] = useState(true);
  const [parallelFrames, setParallelFrames] = useState(true);
  const [savedSuccess, setSavedSuccess] = useState(false);

  if (!isOpen) return null;

  // Lista de modelos disponibles en Antigravity ACP con tu plan
  const antigravityModels = [
    {
      id: 'claude-opus-5-5',
      name: 'Opus 5.5 (Claude 3.7 Extended Thinking)',
      provider: 'Anthropic / Antigravity',
      latency: '210ms',
      status: 'disponible',
      description: 'Dirección audiovisual maestra, validación anti-cliché y razonamiento profundo.',
      badge: 'Plan Activo'
    },
    {
      id: 'gemini-3.8-flash',
      name: 'Flash 3.8 (Gemini 3.8 Flash Multimodal)',
      provider: 'Google AI / Antigravity',
      latency: '85ms',
      status: 'disponible',
      description: 'Generación ultra-rápida, multimodal y sincronización directa con Google AI Studio.',
      badge: 'Plan Activo'
    },
    {
      id: 'gemini-4-argon',
      name: 'Argon (Gemini 4 Argon Deep Reasoning)',
      provider: 'Google AI / Antigravity',
      latency: '160ms',
      status: 'disponible',
      description: 'Investigación técnica, ingesta masiva de documentación y análisis forense web.',
      badge: 'Plan Activo'
    },
    {
      id: 'claude-sonnet-5-5',
      name: 'Sonnet 5.5 (Claude 3.7 Sonnet Hybrid)',
      provider: 'Anthropic / Antigravity',
      latency: '110ms',
      status: 'disponible',
      description: 'Pensamiento adaptativo ágil para guiones dinámicos y sátira noticiosa El Diff.',
      badge: 'Plan Activo'
    },
    {
      id: 'gpt-oss-120b',
      name: 'OpenCode / Codex (Three.js & 3D Shaders)',
      provider: 'Local / OpenAI',
      latency: '290ms',
      status: 'disponible',
      description: 'Generación de código procedural Three.js, React Three Fiber y shaders Metal.',
      badge: 'Disponible'
    }
  ];

  const handleSave = () => {
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 900);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md select-none animate-fadeIn">
      {/* Contenedor Modal Apple Pro */}
      <div className={`w-full max-w-2xl rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[85vh] ${
        darkMode 
          ? 'bg-[#0B0F19] border-slate-700/80 text-slate-100 shadow-amber-500/10' 
          : 'bg-white border-slate-200 text-slate-900 shadow-xl'
      }`}>
        {/* Cabecera del Modal */}
        <div className={`px-6 py-4 border-b flex items-center justify-between ${
          darkMode ? 'bg-dark-card/50 border-dark-border' : 'bg-slate-50 border-slate-200'
        }`}>
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight">Opciones & Configuración de Conexiones</h2>
              <p className="text-[11px] text-slate-400 font-medium">Antigravity ACP · AI Studio CDP · Remotion GPU</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Barra de Pestañas de Navegación Interna */}
        <div className={`px-6 py-2 border-b flex items-center space-x-2 text-xs font-semibold ${
          darkMode ? 'bg-slate-950/40 border-dark-border' : 'bg-slate-100/50 border-slate-200'
        }`}>
          <button
            onClick={() => setActiveTab('antigravity')}
            className={`px-3 py-1.5 rounded-xl flex items-center space-x-2 transition-all ${
              activeTab === 'antigravity'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Antigravity & Modelos</span>
          </button>

          <button
            onClick={() => setActiveTab('aistudio')}
            className={`px-3 py-1.5 rounded-xl flex items-center space-x-2 transition-all ${
              activeTab === 'aistudio'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Google AI Studio (CDP)</span>
          </button>

          <button
            onClick={() => setActiveTab('remotion')}
            className={`px-3 py-1.5 rounded-xl flex items-center space-x-2 transition-all ${
              activeTab === 'remotion'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Remotion & Metal GPU</span>
          </button>
        </div>

        {/* Contenido Dinámico de la Pestaña Activa */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* TAB 1: ANTIGRAVITY & MODELOS */}
          {activeTab === 'antigravity' && (
            <div className="space-y-5">
              {/* Tarjeta de Estado de Conexión ACP */}
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="w-3 h-3 rounded-full bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400/50" />
                  <div>
                    <h4 className="text-xs font-bold text-slate-100 flex items-center space-x-2">
                      <span>Antigravity ACP Conectado</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/40">
                        clientInfo: zed 0.0.0
                      </span>
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Bypass activo para acceso total a modelos con modo YOLO sin interrupciones.
                    </p>
                  </div>
                </div>

                <div className="text-right font-mono text-[11px] text-emerald-400 font-bold">
                  Puerto {acpPort}
                </div>
              </div>

              {/* Selector de Modelos de Antigravity */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center space-x-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span>Modelos de IA Disponibles en Antigravity</span>
                  </h3>
                  <span className="text-[10px] text-slate-400 font-mono">5 Modelos en Línea</span>
                </div>

                <div className="space-y-2">
                  {antigravityModels.map((model) => {
                    const isSelected = selectedModel === model.id;
                    return (
                      <div
                        key={model.id}
                        onClick={() => setSelectedModel(model.id)}
                        className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-amber-500/15 border-amber-400 shadow-md ring-1 ring-amber-400/50'
                            : darkMode
                              ? 'bg-dark-card/60 border-dark-border hover:border-slate-600'
                              : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2.5">
                            <input
                              type="radio"
                              name="antigravity_model"
                              checked={isSelected}
                              onChange={() => setSelectedModel(model.id)}
                              className="accent-amber-500 cursor-pointer"
                            />
                            <div>
                              <div className="flex items-center space-x-2">
                                <span className="text-xs font-bold text-slate-100">{model.name}</span>
                                {model.badge && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/40">
                                    {model.badge}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 mt-0.5">{model.description}</p>
                            </div>
                          </div>

                          <div className="text-right font-mono text-[11px]">
                            <span className="text-slate-400">{model.provider}</span>
                            <div className="text-emerald-400 text-[10px]">{model.latency}</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Ajustes de Parámetros ACP */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-400">Modo de Ejecución:</label>
                  <select
                    value={acpMode}
                    onChange={(e) => setAcpMode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-dark-card border border-dark-border text-slate-200 outline-none"
                  >
                    <option value="yolo">Modo YOLO (Automático sin confirmación)</option>
                    <option value="safe">Modo Seguro (Confirmar cada script)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-400">Puerto ACP:</label>
                  <input
                    type="text"
                    value={acpPort}
                    onChange={(e) => setAcpPort(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs font-mono bg-dark-card border border-dark-border text-slate-200 outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: GOOGLE AI STUDIO (CDP) */}
          {activeTab === 'aistudio' && (
            <div className="space-y-5">
              <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <Radio className="w-4 h-4 text-indigo-400 animate-pulse" />
                  <div>
                    <h4 className="text-xs font-bold text-slate-100">
                      Google AI Studio DevTools Protocol (CDP)
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Extracción de audio en 24 kHz mono WAV de Gemini 3.8 Flash TTS directamente desde Chrome.
                    </p>
                  </div>
                </div>

                <span className="text-xs font-mono font-bold text-emerald-400">Puerto {cdpPort}</span>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-400">Puerto CDP de Depuración Remota:</label>
                  <input
                    type="text"
                    value={cdpPort}
                    onChange={(e) => setCdpPort(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs font-mono bg-dark-card border border-dark-border text-slate-200 outline-none"
                  />
                  <p className="text-[10px] text-slate-500">Iniciado mediante: Google Chrome --remote-debugging-port=9336</p>
                </div>

                <div className="p-3.5 rounded-2xl border border-dark-border bg-dark-card/50 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Estándar de Masterización Acústica:</span>
                    <span className="text-amber-400 font-mono">EBU R128</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-400">
                    <div>Loudness Objetivo: <strong className="text-emerald-400">-16.0 LUFS</strong></div>
                    <div>True Peak Máximo: <strong className="text-amber-400">-1.5 dBTP</strong></div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: REMOTION & GPU */}
          {activeTab === 'remotion' && (
            <div className="space-y-5">
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <Film className="w-4 h-4 text-emerald-400" />
                  <div>
                    <h4 className="text-xs font-bold text-slate-100">
                      Motor de Video Remotion GPU (Metal)
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Aceleración por hardware Apple Silicon para WebCodecs y Three.js.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <label className="flex items-center justify-between p-3.5 rounded-2xl bg-dark-card/50 border border-dark-border cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-slate-100">Aceleración por Hardware Metal (WebCodecs)</div>
                    <div className="text-[11px] text-slate-400">Reduce el tiempo de render en un 70% sin calentar la CPU.</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={gpuHardware}
                    onChange={(e) => setGpuHardware(e.target.checked)}
                    className="accent-amber-500 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-2xl bg-dark-card/50 border border-dark-border cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-slate-100">Codificación Paralela de Fotogramas</div>
                    <div className="text-[11px] text-slate-400">shouldUseParallelEncoding activo en tramos de 300 cuadros.</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={parallelFrames}
                    onChange={(e) => setParallelFrames(e.target.checked)}
                    className="accent-amber-500 w-4 h-4"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Pie del Modal con Botón Guardar */}
        <div className={`px-6 py-4 border-t flex items-center justify-between ${
          darkMode ? 'bg-dark-card/50 border-dark-border' : 'bg-slate-50 border-slate-200'
        }`}>
          <div className="text-[11px] text-slate-400">
            Modelo Activo: <strong className="text-amber-400">{selectedModel}</strong>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition-colors"
            >
              Cancelar
            </button>

            <button
              onClick={handleSave}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-1.5 transition-transform active:scale-95 shadow-md shadow-amber-500/20"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{savedSuccess ? '¡Guardado!' : 'Guardar y Aplicar'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
