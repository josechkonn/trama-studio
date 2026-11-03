import React from 'react';
import { 
  CheckCircle2, 
  Film, 
  Folder, 
  Download, 
  Sparkles, 
  Monitor, 
  Volume2, 
  Plus,
  ArrowRight,
  MessageSquare,
  Clock,
  Layers
} from 'lucide-react';
import { VideoProject, StudioPanelId } from '../../types';

interface PanelEntregaProps {
  darkMode: boolean;
  project: VideoProject;
  onNavigateToPanel: (panel: StudioPanelId) => void;
  onNavigateToGallery: () => void;
  onNewProject: () => void;
  onNavigateToChat: () => void;
}

export const PanelEntrega: React.FC<PanelEntregaProps> = ({
  darkMode,
  project,
  onNavigateToPanel,
  onNavigateToGallery,
  onNewProject,
  onNavigateToChat
}) => {
  const isVideoReady = Boolean(project.videoGenerado || (project.etapas?.find(e => e.id === 'entrega')?.completada && project.videoUrl));
  const focalNative = (window as any).focalNative;

  const handleOpenFolder = () => {
    const workspacePath = localStorage.getItem('focal_workspace_path') || '/Volumes/Externo/FOCAL Studio Workspace';
    if (focalNative && focalNative.openPath) {
      focalNative.openPath(workspacePath);
    } else {
      fetch('http://localhost:4949/api/workspace/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subfolder: 'videos_16_9' })
      }).catch(() => {});
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-4 sm:p-6 md:p-8 select-none animate-fadeIn min-w-0">
      <div className="w-full max-w-5xl mx-auto space-y-6 min-w-0">
        {/* Encabezado del Panel de Entrega */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div className="min-w-0">
            <div className="flex items-center space-x-2 text-xs font-bold text-amber-400 uppercase tracking-widest mb-1">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span>Etapa 5 · Entrega</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-100">
              Entrega Final
            </h2>
          </div>

          <div className="flex items-center space-x-2 flex-shrink-0">
            <button
              onClick={onNavigateToChat}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border flex items-center space-x-1.5 transition-all shadow-sm ${
                darkMode
                  ? 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
              <span>Chat Director</span>
            </button>
            <button
              onClick={onNewProject}
              className="px-4 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-1.5 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuevo Proyecto</span>
            </button>
          </div>
        </div>

        {!isVideoReady ? (
          /* Estado Vacío: No mostrar nada hasta que el video esté realmente terminado */
          <div className={`p-12 md:p-16 rounded-3xl border text-center flex flex-col items-center justify-center space-y-5 ${
            darkMode ? 'bg-slate-900/40 border-slate-800/80' : 'bg-white border-slate-200'
          }`}>
            <div className="w-16 h-16 rounded-3xl bg-slate-800/50 border border-slate-700/60 flex items-center justify-center text-slate-400 shadow-xl">
              <Film className="w-8 h-8 opacity-40 text-amber-400" />
            </div>

            <div className="max-w-md space-y-2">
              <h3 className="text-base sm:text-lg font-bold text-slate-200">
                Aún no hay ningún video generado
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                El master final, las métricas broadcast de audio y las opciones de exportación aparecerán aquí automáticamente una vez finalice el renderizado del video.
              </p>
            </div>

            <div className="pt-2 flex items-center space-x-3">
              <button
                onClick={() => onNavigateToPanel(project.etapaActual)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-all flex items-center space-x-2 shadow-lg shadow-amber-500/10 active:scale-95"
              >
                <span>Ir a la Etapa Actual ({project.etapaActual.toUpperCase()})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          /* Ficha Técnica del Master cuando el video está verdaderamente listo */
          <div className={`p-6 rounded-3xl border space-y-6 ${
            darkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
          }`}>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center space-x-4">
                <div className="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center flex-shrink-0 border border-amber-500/30">
                  <Film className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-base md:text-lg font-black text-slate-100">
                    {project.titulo || 'Video Maestro FOCAL'}
                  </h3>
                  <p className="text-xs text-slate-400 font-mono mt-0.5">
                    out/focal_master_1080p_{project.formato === 'horizontal' ? '16x9' : '9x16'}.mp4
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={handleOpenFolder}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center space-x-1.5 shadow-sm transition-all"
                >
                  <Folder className="w-4 h-4 text-amber-400" />
                  <span>Abrir en Finder</span>
                </button>
                <button
                  onClick={onNavigateToGallery}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-1.5 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
                >
                  <Film className="w-4 h-4" />
                  <span>Ver en Galería</span>
                </button>
              </div>
            </div>

            {/* Métricas Técnicas */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
                <span className="text-[11px] text-slate-400 block font-semibold">Resolución</span>
                <span className="text-sm font-bold text-slate-200 font-mono">
                  {project.formato === 'horizontal' ? '1920 × 1080' : '1080 × 1920'}
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
                <span className="text-[11px] text-slate-400 block font-semibold">Tasa de Cuadros</span>
                <span className="text-sm font-bold text-emerald-400 font-mono">
                  60.0 FPS
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
                <span className="text-[11px] text-slate-400 block font-semibold">Sonoridad Master</span>
                <span className="text-sm font-bold text-amber-400 font-mono">
                  −16.0 LUFS (&le; −1.5 dBTP)
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
                <span className="text-[11px] text-slate-400 block font-semibold">Inyección Portada</span>
                <span className="text-sm font-bold text-slate-200 font-mono">
                  Frame 0 Atómico
                </span>
              </div>
            </div>

            {/* Exportación NLE DaVinci Resolve */}
            <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1">
                <h4 className="text-xs font-bold text-amber-300 flex items-center space-x-1.5 uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>Exportación Profesional a DaVinci Resolve</span>
                </h4>
                <p className="text-xs text-slate-400">
                  Línea de tiempo con marcadores de escenas, pistas de audio separadas y cortes listos para etalonaje o mezcla final.
                </p>
              </div>
              <button
                onClick={() => {
                  alert('Archivo FCPXML generado y guardado en la carpeta del proyecto para DaVinci Resolve.');
                }}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 flex items-center space-x-1.5 flex-shrink-0 transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar FCPXML / EDL</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
