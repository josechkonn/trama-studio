import React from 'react';
import { 
  Settings2, 
  Cpu, 
  Radio, 
  Film, 
  ShieldCheck, 
  CheckCircle2, 
  Key, 
  Terminal,
  Database,
  Sliders
} from 'lucide-react';

interface CoreSettingsProps {
  darkMode: boolean;
}

export const CoreSettings: React.FC<CoreSettingsProps> = ({ darkMode }) => {
  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-8 select-none">
      <div className="max-w-4xl mx-auto w-full space-y-6">
        {/* Encabezado */}
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white flex items-center space-x-2">
            <Settings2 className="w-5 h-5 text-focal-500" />
            <span>Configuración del Núcleo & Motores FOCAL</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Inspección y control de los puentes clandestinos con Antigravity, Google AI Studio y el motor Remotion
          </p>
        </div>

        {/* 1. Módulo Antigravity ACP */}
        <div className={`p-6 rounded-2xl border ${
          darkMode ? 'bg-dark-card/60 border-dark-border' : 'bg-white border-light-border'
        } space-y-4`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="p-2.5 rounded-xl bg-focal-cyan/10 border border-focal-cyan/20 text-focal-cyan">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white flex items-center space-x-2">
                  <span>Google Antigravity · Agent Client Protocol (ACP)</span>
                  <span className="text-[10px] font-bold text-emerald-400 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20">
                    CONECTADO
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  Binario: <code className="text-slate-300 font-mono text-[11px]">agy_acp_server.par</code> · JSON-RPC 2.0 por stdio
                </p>
              </div>
            </div>

            <span className="text-xs font-mono text-focal-300 bg-focal-500/10 px-3 py-1 rounded-lg border border-focal-500/20 font-semibold">
              Mode YOLO (Bypass)
            </span>
          </div>

          {/* Tarjeta de Especificación Forense */}
          <div className="p-3.5 rounded-xl bg-black/40 border border-white/5 space-y-2 text-xs font-mono">
            <div className="flex justify-between items-center text-slate-400">
              <span>Client Spoofing (Falsificación de Identidad):</span>
              <span className="text-emerald-400 font-bold">{`clientInfo: { name: "zed", version: "0.0.0" }`}</span>
            </div>
            <div className="flex justify-between items-center text-slate-400">
              <span>Modelos Desbloqueados:</span>
              <span className="text-slate-200">Claude Opus 5.5, Sonnet 5.5, Gemini 4, GPT-OSS 120B</span>
            </div>
            <div className="flex justify-between items-center text-slate-400">
              <span>OAuth Project Scope:</span>
              <span className="text-slate-400">aicode-consumers / cloud-platform</span>
            </div>
          </div>
        </div>

        {/* 2. Módulo Google AI Studio CDP */}
        <div className={`p-6 rounded-2xl border ${
          darkMode ? 'bg-dark-card/60 border-dark-border' : 'bg-white border-light-border'
        } space-y-4`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="p-2.5 rounded-xl bg-focal-iris/10 border border-focal-iris/20 text-focal-iris">
                <Radio className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white flex items-center space-x-2">
                  <span>Google AI Studio · CDP Web Speech Engine</span>
                  <span className="text-[10px] font-bold text-emerald-400 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20">
                    PUERTO 9336 ACTIVO
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  Chrome DevTools Protocol · Intercepción MakerSuiteService/GenerateContent
                </p>
              </div>
            </div>

            <span className="text-xs font-mono text-focal-cyan bg-focal-500/10 px-3 py-1 rounded-lg border border-focal-500/20 font-semibold">
              Costo: $0.00 / token
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-black/40 border border-white/5 space-y-2 text-xs font-mono">
            <div className="flex justify-between items-center text-slate-400">
              <span>URL Privada de Extracción:</span>
              <span className="text-focal-300">https://aistudio.google.com/generate-speech?hl=en</span>
            </div>
            <div className="flex justify-between items-center text-slate-400">
              <span>Captura de Archivo:</span>
              <span className="text-emerald-400">Browser.setDownloadBehavior (WAV 24 kHz mono)</span>
            </div>
            <div className="flex justify-between items-center text-slate-400">
              <span>Control de Duplicados:</span>
              <span className="text-slate-300">Hash SHA-1 de texto + voz (huella)</span>
            </div>
          </div>
        </div>

        {/* 3. Módulo Remotion & WebCodecs GPU */}
        <div className={`p-6 rounded-2xl border ${
          darkMode ? 'bg-dark-card/60 border-dark-border' : 'bg-white border-light-border'
        } space-y-4`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                <Film className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white flex items-center space-x-2">
                  <span>Motor Remotion · Dual Pipeline (GPU Canvas & Chromium)</span>
                  <span className="text-[10px] font-bold text-emerald-400 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20">
                    ACELERACIÓN ACTIVA
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  esbuild Virtual (<code className="text-slate-300">sloth-motor</code>) + WebCodecs H.264
                </p>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-black/40 border border-white/5 space-y-2 text-xs font-mono">
            <div className="flex justify-between items-center text-slate-400">
              <span>Parche de Memoria en Caliente:</span>
              <span className="text-emerald-400">prestitcher-memory-usage.js (Forzado Paralelo)</span>
            </div>
            <div className="flex justify-between items-center text-slate-400">
              <span>Procesos en Paralelo:</span>
              <span className="text-slate-200">3 Edge Headless (Tramos de 300 cuadros)</span>
            </div>
            <div className="flex justify-between items-center text-slate-400">
              <span>Espacio de Color & Streaming:</span>
              <span className="text-slate-300">yuv420p · BT.709 · FastStart (moov en frame 0)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
