import React from 'react';
import { 
  Lightbulb, 
  Sparkles, 
  Target, 
  Clock, 
  CheckCircle2, 
  ArrowRight, 
  MessageSquare, 
  ShieldCheck, 
  Layers, 
  FileText,
  Compass,
  Database
} from 'lucide-react';
import { VideoProject, StudioPanelId } from '../../types';

interface PanelIdeaProps {
  darkMode: boolean;
  project: VideoProject;
  onNavigateToPanel: (panel: StudioPanelId) => void;
  onNavigateToChat: () => void;
}

export const PanelIdea: React.FC<PanelIdeaProps> = ({
  darkMode,
  project,
  onNavigateToPanel,
  onNavigateToChat
}) => {
  const idea = project.ideaData;
  const liveIdeaDraft = project.drafts
    ? Object.values(project.drafts).find((d) => d.path.includes('investigacion') || d.path.startsWith('fuentes/'))
    : undefined;

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-4 sm:p-6 md:p-8 select-none animate-fadeIn min-w-0">
      <div className="w-full max-w-5xl mx-auto space-y-6 min-w-0">
        {/* Encabezado del Panel */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div className="min-w-0">
            <div className="flex items-center space-x-2 text-xs font-bold text-amber-400 uppercase tracking-widest mb-1">
              <Lightbulb className="w-4 h-4 flex-shrink-0" />
              <span>Etapa 1 · Idea</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-100">
              Idea & Premisa
            </h2>
          </div>

          <div className="flex items-center space-x-2 flex-shrink-0 flex-wrap gap-2">
            <button
              onClick={() => onNavigateToPanel('guion')}
              className="px-4 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-1.5 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
            >
              <span>Ver Guion Desglosado</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {liveIdeaDraft && (
          <div className={`p-5 rounded-2xl border border-amber-500/40 bg-slate-950/90 shadow-lg shadow-amber-500/5 space-y-2.5 animate-fadeIn`}>
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
              <div className="flex items-center space-x-2 text-xs font-mono text-amber-400">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                <span>✎ Escribiendo en vivo: {liveIdeaDraft.path}</span>
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                {liveIdeaDraft.text.length} caracteres
              </span>
            </div>
            <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
              {liveIdeaDraft.text}
              <span className="inline-block w-2 h-4 ml-1 align-middle bg-amber-400 animate-pulse" />
            </pre>
          </div>
        )}

        {!idea || !idea.hook ? (
          <div className={`p-10 rounded-3xl border text-center space-y-4 ${
            darkMode ? 'bg-slate-900/40 border-slate-800' : 'bg-white border-slate-200'
          }`}>
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-400 mx-auto flex items-center justify-center">
              <Compass className="w-6 h-6 animate-spin" />
            </div>
            <h3 className="text-base font-bold text-slate-200">Aún no se ha generado la idea para este proyecto</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Escribe un tema o premisa en el Chat del Director para que el Agente Antigravity investigue y formule el gancho de retención.
            </p>
            <button
              onClick={onNavigateToChat}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-all inline-flex items-center space-x-2 shadow-lg shadow-amber-500/20"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Ir al Chat del Director</span>
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Tarjeta del Gancho Hook (3 segundos) */}
            <div className="p-5 md:p-6 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-transparent relative overflow-hidden shadow-lg shadow-amber-500/5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-extrabold text-amber-400 uppercase tracking-widest flex items-center space-x-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>Hook de Retención (0 - 3 Segundos) · Regla del Foco Único</span>
                </span>
                <span className="text-[11px] font-mono text-amber-300/80 bg-amber-500/20 px-2 py-0.5 rounded-md">
                  Máxima Retención
                </span>
              </div>
              <blockquote className="text-base md:text-lg font-bold text-amber-100 leading-snug italic">
                «{idea.hook}»
              </blockquote>
              <p className="text-xs text-amber-300/70 mt-2">
                Diseñado para retener la atención inmediata del espectador sin rodeos ni saludos vacíos.
              </p>
            </div>

            {/* Premisa & Ficha Técnica */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className={`p-4 rounded-2xl border md:col-span-2 ${
                darkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
              }`}>
                <div className="flex items-center space-x-2 text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                  <Target className="w-3.5 h-3.5 text-amber-400" />
                  <span>Premisa Central</span>
                </div>
                <h4 className="text-sm font-semibold text-slate-200 leading-relaxed">
                  {idea.premisa}
                </h4>
              </div>

              <div className={`p-4 rounded-2xl border space-y-3 ${
                darkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
              }`}>
                <div className="flex items-center space-x-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
                  <Compass className="w-3.5 h-3.5 text-amber-400" />
                  <span>Enfoque & Audiencia</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block font-medium">Género / Ángulo:</span>
                  <span className="text-xs font-bold text-slate-200">{idea.enfoque}</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block font-medium">Público Objetivo:</span>
                  <span className="text-xs font-semibold text-slate-300">{idea.audiencia}</span>
                </div>
              </div>
            </div>

            {/* Puntos Clave */}
            {idea.puntosClave && idea.puntosClave.length > 0 && (
              <div className={`p-5 rounded-2xl border ${
                darkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
              }`}>
                <div className="flex items-center space-x-2 text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
                  <Layers className="w-3.5 h-3.5 text-amber-400" />
                  <span>Puntos Clave del Desarrollo Narrativo</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {idea.puntosClave.map((punto, idx) => (
                    <div 
                      key={idx} 
                      className={`p-3 rounded-xl border flex items-start space-x-2.5 ${
                        darkMode ? 'bg-slate-800/40 border-slate-700/60' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-md bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-xs flex-shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="text-xs text-slate-300 font-medium leading-relaxed">
                        {punto}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Cifras Verificadas y Pruebas Empíricas (Estándar FOCAL) */}
            {idea.cifrasClave && idea.cifrasClave.length > 0 && (
              <div className={`p-5 rounded-2xl border ${
                darkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
              }`}>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center space-x-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
                    <Database className="w-3.5 h-3.5 text-amber-400" />
                    <span>Cifras Clave & Evidencia Verificada</span>
                  </div>
                  <span className="text-[11px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                    Estándar FOCAL (Letra Fonética)
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className={`border-b ${darkMode ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-600'}`}>
                        <th className="pb-2 font-bold uppercase tracking-wider">Dato / Métrica</th>
                        <th className="pb-2 font-bold uppercase tracking-wider">Valor Registrado</th>
                        <th className="pb-2 font-bold uppercase tracking-wider">Fuente de Prueba</th>
                        <th className="pb-2 font-bold uppercase tracking-wider text-right">Rango</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {idea.cifrasClave.map((cifra, idx) => (
                        <tr key={idx} className="hover:bg-slate-800/20 transition-colors">
                          <td className="py-2.5 font-semibold text-slate-200">{cifra.dato}</td>
                          <td className="py-2.5 font-bold font-mono text-amber-400">{cifra.valor}</td>
                          <td className="py-2.5 text-slate-400">{cifra.fuente || 'Documentación Primaria'}</td>
                          <td className="py-2.5 text-right">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              PRIMARIA
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
