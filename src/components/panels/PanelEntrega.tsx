import React, { useState } from 'react';
import { CheckCircle2, Film, Folder, Download, ArrowRight, MessageSquare, AlertCircle } from 'lucide-react';
import { VideoProject, StudioPanelId } from '../../types';

interface PanelEntregaProps {
  darkMode: boolean;
  project: VideoProject;
  onNavigateToPanel: (panel: StudioPanelId) => void;
  onNavigateToGallery: () => void;
  onNewProject: () => void;
  onNavigateToChat: () => void;
}

const fileUrl = (path: string) => `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(path)}`;
const downloadUrl = (url: string) => `${url}${url.includes('?') ? '&' : '?'}download=1`;
const mediaUrl = (value?: string) => value?.startsWith('/') ? `http://localhost:4949${value}` : value;
const durationText = (value?: number) => Number.isFinite(value) ? `${Math.floor(value! / 60)}:${String(Math.floor(value! % 60)).padStart(2, '0')}` : 'Sin medir';

export const PanelEntrega: React.FC<PanelEntregaProps> = ({
  darkMode, project, onNavigateToPanel, onNavigateToChat
}) => {
  const [error, setError] = useState('');
  const [mediaError, setMediaError] = useState(false);
  const tramaNative = (window as any).tramaNative;
  const metadata = project.videoMetadata;
  const videoUrl = mediaUrl(project.videoUrl) || (project.renderPath ? fileUrl(project.renderPath) : undefined);
  const isVideoReady = Boolean(project.videoGenerado && videoUrl && metadata);
  // Renders de Flujo anteriores guardaron aquí las métricas de la revisión visual (un objeto), no el número.
  const revision = typeof metadata?.revision === 'number' ? metadata.revision : project.videoRevision;
  const stale = metadata && project.videoRevision != null && revision !== project.videoRevision;
  const folder = project.renderPath?.replace(/[\\/][^\\/]+$/, '');
  const filename = project.renderPath?.split(/[\\/]/).pop() || 'video.mp4';

  const openPath = async (path: string) => {
    setError('');
    try {
      await tramaNative.openPath(path);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo abrir el archivo.');
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-4 sm:p-6 md:p-8 select-none animate-fadeIn min-w-0">
      <div className="w-full max-w-5xl mx-auto space-y-6 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-amber-400 uppercase tracking-widest mb-1">
              <CheckCircle2 className="w-4 h-4" />
              <span>Etapa 5 · Entrega</span>
            </div>
            <h2 className="text-2xl font-black tracking-tight text-slate-100">Video exportado</h2>
          </div>
          <button onClick={onNavigateToChat} className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-700 text-slate-300 flex items-center gap-2">
            <MessageSquare className="w-4 h-4" /> Chat Director
          </button>
        </div>

        {!isVideoReady ? (
          <div className={`p-12 rounded-3xl border text-center flex flex-col items-center gap-5 ${darkMode ? 'bg-slate-900/40 border-slate-800' : 'bg-white border-slate-200'}`}>
            <Film className="w-10 h-10 text-amber-400" />
            <div className="max-w-md space-y-2">
              <h3 className="text-base font-bold text-slate-200">Todavía no hay una exportación verificada</h3>
              <p className="text-xs text-slate-400 leading-relaxed">Revisa la composición en Video y expórtala. Aquí aparecerán el archivo final y las propiedades medidas de esa exportación.</p>
            </div>
            <button onClick={() => onNavigateToPanel('video')} className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 text-slate-950 flex items-center gap-2">
              Ir al editor de video <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className={`p-5 rounded-3xl border space-y-5 ${darkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'}`}>
            {stale && <div role="status" className="rounded-xl p-3 bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex gap-2"><AlertCircle className="w-4 h-4 shrink-0" />La composición tiene cambios posteriores a esta exportación. Exporta otra vez desde Video para incluirlos.</div>}
            <div className="space-y-1 min-w-0">
              <h3 className="text-lg font-bold text-slate-100">{project.titulo}</h3>
              <p className="text-xs text-slate-400 font-mono break-all">{project.renderPath || filename}</p>
            </div>
            <video key={videoUrl} controls preload="metadata" src={videoUrl} onError={() => setMediaError(true)} onLoadedMetadata={() => setMediaError(false)} className="w-full max-h-[52vh] rounded-xl bg-black" />
            {mediaError && <p role="alert" className="text-xs text-red-400">El archivo no se puede reproducir. Comprueba que sigue en la carpeta de exportación o vuelve a exportar el proyecto.</p>}
            {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <a href={downloadUrl(videoUrl!)} download={filename} className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 text-slate-950 flex items-center gap-2"><Download className="w-4 h-4" />Descargar MP4</a>
              {tramaNative?.openPath && folder && <button onClick={() => openPath(folder)} className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 text-slate-200 flex items-center gap-2"><Folder className="w-4 h-4" />Abrir carpeta</button>}
              <button onClick={() => onNavigateToPanel('video')} className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 text-slate-200 flex items-center gap-2"><Film className="w-4 h-4" />Volver al editor</button>
              {project.portadaPath && <a href={downloadUrl(fileUrl(project.portadaPath))} download="portada.png" className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 text-slate-200 flex items-center gap-2"><Download className="w-4 h-4" />Descargar portada</a>}
              {project.hojaPath && <a href={downloadUrl(fileUrl(project.hojaPath))} download="hoja.png" className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 text-slate-200 flex items-center gap-2"><Download className="w-4 h-4" />Descargar hoja de contactos</a>}
              {tramaNative?.openPath && project.videoProjectPath && <button onClick={() => openPath(project.videoProjectPath!)} className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 text-slate-200 flex items-center gap-2"><Folder className="w-4 h-4" />Archivos del proyecto</button>}
            </div>
            <dl className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                ['Resolución', metadata?.width && metadata?.height ? `${metadata.width} × ${metadata.height}` : 'Sin medir'],
                ['Fotogramas por segundo', metadata?.fps ? `${Number(metadata.fps.toFixed(3))} FPS` : 'Sin medir'],
                ['Duración', durationText(metadata?.duration)],
                ['Tamaño del archivo', metadata?.sizeBytes != null ? `${(metadata.sizeBytes / 1048576).toFixed(2)} MB` : 'Sin medir'],
                ...(metadata?.loudness ? [['Sonoridad EBU R128', `${metadata.loudness.lufs} LUFS · Pico ${metadata.loudness.truePeak} dBTP`]] : []),
              ].map(([label, value]) => <div key={label} className="p-3 rounded-xl bg-slate-950/60 border border-slate-800"><dt className="text-[11px] text-slate-400">{label}</dt><dd className="text-sm font-bold text-slate-200 font-mono mt-1">{value}</dd></div>)}
            </dl>
            {(project.hojaUrl || project.hojaPath) && (
              <div className="space-y-2 pt-3 border-t border-slate-800/80">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <span>📸 Hoja de Contactos (Auditoría Visual de Planos y Mascota)</span>
                  </span>
                  <a
                    href={downloadUrl(project.hojaUrl || fileUrl(project.hojaPath!))}
                    download="hoja.png"
                    className="text-[11px] text-amber-400 hover:underline flex items-center gap-1 font-bold"
                  >
                    <Download className="w-3.5 h-3.5" /> Descargar hoja
                  </a>
                </div>
                <img
                  src={project.hojaUrl || fileUrl(project.hojaPath!)}
                  alt="Hoja de contactos del video exportado"
                  className="w-full rounded-xl border border-slate-800 bg-black/40 object-contain shadow-md"
                />
              </div>
            )}
            <p className="text-xs text-slate-500">Revisión exportada: {revision}{metadata?.exportedAt ? ` · ${new Date(metadata.exportedAt).toLocaleString()}` : ''}</p>
          </div>
        )}
      </div>
    </div>
  );
};
