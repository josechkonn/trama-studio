import React, { useState } from 'react';
import { 
  Settings2, 
  Cpu, 
  Radio, 
  Film, 
  ShieldCheck, 
  Terminal, 
  Sliders, 
  CheckCircle2, 
  RefreshCw,
  HardDrive,
  Activity,
  Key
} from 'lucide-react';

interface CoreSettingsProps {
  darkMode: boolean;
}

export const CoreSettings: React.FC<CoreSettingsProps> = ({ darkMode }) => {
  const [acpMode, setAcpMode] = useState('yolo');
  const [cdpPort, setCdpPort] = useState('9336');
  const [gpuEnabled, setGpuEnabled] = useState(true);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSave = () => {
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-8 select-none">
      <div className="max-w-4xl mx-auto w-full space-y-6">
        {/* Encabezado */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight flex items-center space-x-2">
              <Settings2 className="w-5 h-5 text-amber-400" />
              <span>Núcleo & Motores de Substrato</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Configuración de pasarelas locales: Antigravity ACP, Google AI Studio CDP y Remotion GPU
            </p>
          </div>

          <button
            onClick={handleSave}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-1.5 transition-transform active:scale-95 shadow-sm"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{savedSuccess ? 'Guardado Exitoso' : 'Aplicar Cambios'}</span>
          </button>
        </div>

        {/* Sección 1: Antigravity ACP (Agent Client Protocol) */}
        <div className={`p-5 rounded-2xl border ${
          darkMode ? 'bg-dark-card/60 border-dark-border' : 'bg-white border-light-border'
        }`}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                <Cpu className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-100">Antigravity ACP Gateway</h3>
                <p className="text-xs text-slate-400">Suplantación de cliente para acceso ilimitado a Claude 3.7 y Opus 5.5</p>
              </div>
            </div>

            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              Conectado (Zed 0.0.0)
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs font-mono">
            <div className="space-y-1.5">
              <label className="text-[11px] text-slate-400">clientInfo Name:</label>
              <input
                type="text"
                disabled
                value="zed"
                className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-800 text-slate-300"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] text-slate-400">Modo de Aprobación de Herramientas:</label>
              <select
                value={acpMode}
                onChange={(e) => setAcpMode(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-800 text-slate-300 outline-none"
              >
                <option value="yolo">Modo YOLO (Ejecución Instantánea Sin Confirmación)</option>
                <option value="ask">Modo Seguro (Confirmar cada script)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Sección 2: Google AI Studio CDP Bridge */}
        <div className={`p-5 rounded-2xl border ${
          darkMode ? 'bg-dark-card/60 border-dark-border' : 'bg-white border-light-border'
        }`}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                <Radio className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-100">Google AI Studio CDP Bridge</h3>
                <p className="text-xs text-slate-400">Captura de audio TTS en tiempo real mediante Chrome DevTools Protocol</p>
              </div>
            </div>

            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              Puerto {cdpPort} Escuchando
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs font-mono">
            <div className="space-y-1.5">
              <label className="text-[11px] text-slate-400">Puerto de Depuración Remota (CDP):</label>
              <input
                type="text"
                value={cdpPort}
                onChange={(e) => setCdpPort(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-800 text-slate-300 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] text-slate-400">Formato de Salida Vocal:</label>
              <input
                type="text"
                disabled
                value="24 kHz Mono WAV (EBU R128 -16 LUFS)"
                className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-800 text-slate-300"
              />
            </div>
          </div>
        </div>

        {/* Sección 3: Remotion GPU Hardware Acceleration */}
        <div className={`p-5 rounded-2xl border ${
          darkMode ? 'bg-dark-card/60 border-dark-border' : 'bg-white border-light-border'
        }`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <Film className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-100">Aceleración Gráfica Remotion (Apple Silicon)</h3>
                <p className="text-xs text-slate-400">Codificación directa con WebCodecs por Metal GPU sin sobrecalentamiento</p>
              </div>
            </div>

            <label className="relative inline-flex items-center cursor-pointer">
              <input 
                type="checkbox" 
                checked={gpuEnabled} 
                onChange={(e) => setGpuEnabled(e.target.checked)} 
                className="sr-only peer" 
              />
              <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
