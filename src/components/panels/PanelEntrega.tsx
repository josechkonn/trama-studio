import React, { useState } from 'react';
import { CheckCircle2, Film, Folder, Download, ArrowRight, MessageSquare, AlertCircle } from 'lucide-react';
import { VideoProject, StudioPanelId } from '../../types';
import { YouTubePublisherCard } from '../YouTubePanel';
import { PublicarCard } from '../PublicarCard';
import { ConsumoIA } from '../ConsumoIA';
import { FEATURE_FLAGS } from '../../featureFlags';

interface PanelEntregaProps {
  darkMode: boolean;
  project: VideoProject;
  onCrearMiniatura: (cambios?: string) => void;
  creandoMiniatura: boolean;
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
  darkMode, project, onCrearMiniatura, creandoMiniatura, onNavigateToPanel, onNavigateToChat
}) => {
  const [error, setError] = useState('');
  const [mediaError, setMediaError] = useState(false);
  const [cambiosMiniatura, setCambiosMiniatura] = useState('');
  const miniatura = project.miniatura?.video === project.renderPath ? project.miniatura : undefined;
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

  const primaryBtn = darkMode
    ? 'bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] border border-white/10'
    : 'bg-trama-600 hover:bg-trama-700 text-white border border-black/10';
  const ghostBtn = darkMode
    ? 'text-[#A1A1AA] hover:text-[#F4F1EC] hover:bg-dark-elevated'
    : 'text-[#575760] hover:text-[#141417] hover:bg-light-elevated';
  const secondaryBtn = darkMode
    ? 'bg-dark-elevated hover:border-dark-border-strong border border-dark-border text-[#F4F1EC]'
    : 'bg-light-elevated hover:border-light-border-strong border border-light-border text-[#141417]';

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-4 sm:p-6 md:p-8 animate-fadeIn min-w-0">
      <div className="w-full max-w-5xl mx-auto space-y-6 min-w-0">
        <div className={`flex flex-wrap items-center justify-between gap-4 pb-4 border-b ${darkMode ? 'border-dark-border-subtle' : 'border-light-border-subtle'}`}>
          <div>
            <h2 className={`text-lg font-semibold tracking-tight ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>Video exportado</h2>
          </div>
          <button onClick={onNavigateToChat} className={`h-8 px-2.5 rounded-control text-[13px] flex items-center gap-2 transition-colors ${ghostBtn}`}>
            <MessageSquare className="w-3.5 h-3.5" /> Chat
          </button>
        </div>

        {!isVideoReady ? (
          <div className={`p-12 rounded-panel border text-center flex flex-col items-center gap-5 ${
            darkMode ? 'bg-dark-card border-dark-border-subtle' : 'bg-light-card border-light-border'
          }`}>
            <Film className={`w-9 h-9 ${darkMode ? 'text-trama-400' : 'text-trama-600'}`} />
            <div className="max-w-md space-y-1.5">
              <h3 className={`text-sm font-semibold ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>Todavía no hay una exportación verificada</h3>
              <p className={`text-xs leading-relaxed ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}>Revisa la composición en Video y expórtala. Aquí aparecerán el archivo final y las propiedades medidas de esa exportación.</p>
            </div>
            <button onClick={() => onNavigateToPanel('video')} className={`h-[34px] px-4 rounded-control text-[13px] font-medium flex items-center gap-2 transition-colors ${primaryBtn}`}>
              Ir al editor de video <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className={`p-5 rounded-panel border space-y-5 ${
            darkMode ? 'bg-dark-card border-dark-border-subtle' : 'bg-light-card border-light-border'
          }`}>
            {stale && (
              <div role="status" className={`rounded-control p-3 text-xs flex gap-2 border ${
                darkMode
                  ? 'bg-trama-500/15 text-trama-300'
                  : 'bg-trama-600/10 text-trama-700'
              }`}>
                <AlertCircle className="w-4 h-4 shrink-0" />
                La composición tiene cambios posteriores a esta exportación. Exporta otra vez desde Video para incluirlos.
              </div>
            )}
            <div className="space-y-1 min-w-0">
              <h3 className={`text-base font-semibold tracking-tight ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>{project.titulo}</h3>
              <p className={`text-xs font-mono break-all ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}>{filename}</p>
            </div>
            {/* The Dark Well Rule: video stage stays #0B0B0D in both Dark and Light modes */}
            <div className="rounded-panel overflow-hidden bg-trama-well border border-dark-border">
              <video key={videoUrl} controls preload="metadata" src={videoUrl} onError={() => setMediaError(true)} onLoadedMetadata={() => setMediaError(false)} className="w-full max-h-[52vh] bg-trama-well" />
            </div>
            {mediaError && <p role="alert" className="text-xs text-trama-400">El archivo no se puede reproducir. Comprueba que sigue en la carpeta de exportación o vuelve a exportar el proyecto.</p>}
            {error && <p role="alert" className="text-xs text-trama-400">{error}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <a href={downloadUrl(videoUrl!)} download={filename} className={`h-[34px] px-4 rounded-control text-[13px] font-medium flex items-center gap-2 transition-colors ${primaryBtn}`}><Download className="w-3.5 h-3.5" />Descargar MP4</a>
              {tramaNative?.openPath && folder && <button onClick={() => openPath(folder)} className={`h-[34px] px-3 rounded-control text-[13px] flex items-center gap-2 transition-colors ${ghostBtn}`}><Folder className="w-3.5 h-3.5" />Abrir carpeta</button>}
              <button onClick={() => onNavigateToPanel('video')} className={`h-[34px] px-3.5 rounded-control text-[13px] font-medium flex items-center gap-2 transition-colors ${secondaryBtn}`}><Film className="w-3.5 h-3.5" />Volver al editor</button>
              {project.portadaPath && <a href={downloadUrl(fileUrl(project.portadaPath))} download="portada.png" className={`h-[34px] px-3 rounded-control text-[13px] flex items-center gap-2 transition-colors ${ghostBtn}`}><Download className="w-3.5 h-3.5" />Descargar portada</a>}
              {tramaNative?.openPath && project.videoProjectPath && <button onClick={() => openPath(project.videoProjectPath!)} className={`h-[34px] px-3 rounded-control text-[13px] flex items-center gap-2 transition-colors ${ghostBtn}`}><Folder className="w-3.5 h-3.5" />Archivos del proyecto</button>}
            </div>
            <section aria-label="Miniatura de YouTube" className={`space-y-3 pt-3 border-t ${darkMode ? 'border-dark-border-subtle' : 'border-light-border-subtle'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className={`text-xs font-semibold ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>Miniatura de YouTube</h4>
                {miniatura && [['16:9', miniatura.horizontal], ['9:16', miniatura.vertical]].map(([nombre, ruta]) => ruta && (
                  <a key={nombre} href={downloadUrl(fileUrl(ruta))} download={ruta.split(/[\\/]/).pop()} className={`text-[11px] hover:underline flex items-center gap-1 font-semibold ${darkMode ? 'text-trama-400' : 'text-trama-600'}`}>
                    <Download className="w-3.5 h-3.5" /> Descargar {nombre}
                  </a>
                ))}
              </div>
              {miniatura && (
                <div className={`flex items-start gap-3 ${creandoMiniatura ? 'opacity-50' : ''}`}>
                  <img src={`${fileUrl(miniatura.horizontal)}&v=${miniatura.creada}`} alt={`Miniatura: ${miniatura.titular}`} className="min-w-0 flex-1 rounded-panel border border-dark-border bg-trama-well object-contain" />
                  {miniatura.vertical && <img src={`${fileUrl(miniatura.vertical)}&v=${miniatura.creada}`} alt={`Portada vertical: ${miniatura.titular}`} className="w-[24%] rounded-panel border border-dark-border bg-trama-well object-contain" />}
                </div>
              )}
              {miniatura?.aviso && <p className="text-xs text-trama-400">{miniatura.aviso}</p>}
              <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); onCrearMiniatura(cambiosMiniatura.trim()); setCambiosMiniatura(''); }}>
                <input value={cambiosMiniatura} onChange={(e) => setCambiosMiniatura(e.target.value)} maxLength={500} disabled={creandoMiniatura} aria-label="Qué cambiar en la miniatura" placeholder="Opcional: qué quieres ver o qué debe decir"
                  className={`h-[34px] min-w-0 flex-1 px-3 rounded-control text-[13px] border bg-transparent ${darkMode ? 'border-dark-border text-[#F4F1EC] placeholder:text-[#63636E]' : 'border-light-border text-[#141417] placeholder:text-[#8A8A94]'}`} />
                <button type="submit" disabled={creandoMiniatura} className={`h-[34px] px-3.5 rounded-control text-[13px] font-medium transition-colors disabled:opacity-50 ${secondaryBtn}`}>
                  {creandoMiniatura ? 'Pintando la miniatura…' : miniatura ? 'Hacer otra' : 'Crear miniatura'}
                </button>
              </form>
            </section>
            {FEATURE_FLAGS.youtube && <YouTubePublisherCard project={project} darkMode={darkMode} />}
            <PublicarCard project={project} darkMode={darkMode} />
            <ConsumoIA projectId={project.id} darkMode={darkMode} />
            <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-3">
              {[
                ['Resolución', metadata?.width && metadata?.height ? `${metadata.width} × ${metadata.height}` : 'Sin medir'],
                ['Fotogramas por segundo', metadata?.fps ? `${Number(metadata.fps.toFixed(3))} FPS` : 'Sin medir'],
                ['Duración', durationText(metadata?.duration)],
                ['Tamaño del archivo', metadata?.sizeBytes != null ? `${(metadata.sizeBytes / 1048576).toFixed(2)} MB` : 'Sin medir'],
                ...(metadata?.loudness ? [['Sonoridad EBU R128', `${metadata.loudness.lufs} LUFS · Pico ${metadata.loudness.truePeak} dBTP`]] : []),
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className={`text-[12px] ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}>{label}</dt>
                  <dd className={`text-[13px] font-medium font-mono tabular-nums mt-0.5 ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>{value}</dd>
                </div>
              ))}
            </dl>
            {(project.hojaUrl || project.hojaPath) && (
              <div className={`space-y-2 pt-3 border-t ${darkMode ? 'border-dark-border-subtle' : 'border-light-border-subtle'}`}>
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-semibold flex items-center gap-1.5 ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>
                    <span>Hoja de contactos</span>
                  </span>
                  <a
                    href={downloadUrl(project.hojaUrl || fileUrl(project.hojaPath!))}
                    download="hoja.png"
                    className={`text-[11px] hover:underline flex items-center gap-1 font-semibold ${darkMode ? 'text-trama-400' : 'text-trama-600'}`}
                  >
                    <Download className="w-3.5 h-3.5" /> Descargar hoja
                  </a>
                </div>
                <img
                  src={project.hojaUrl || fileUrl(project.hojaPath!)}
                  alt="Hoja de contactos del video exportado"
                  className="w-full rounded-panel border border-dark-border bg-trama-well object-contain"
                />
              </div>
            )}
            <p className={`text-xs font-mono tabular-nums ${darkMode ? 'text-[#63636E]' : 'text-[#8A8A94]'}`}>Revisión exportada: {revision}{metadata?.exportedAt ? ` · ${new Date(metadata.exportedAt).toLocaleString()}` : ''}</p>
          </div>
        )}
      </div>
    </div>
  );
};
