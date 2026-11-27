import React, { useState } from 'react';
import { 
  FileText, 
  Clock, 
  Volume2, 
  Camera, 
  Box, 
  Copy, 
  Check, 
  Download, 
  ArrowRight, 
  MessageSquare, 
  Sparkles,
  Layers,
  Code,
  Loader2
} from 'lucide-react';
import { VideoProject, StudioPanelId } from '../../types';
import { EjemploVozEscenaPlayer } from '../EjemploVozEscenaPlayer';
import { CroquisLightboxModal, CroquisLightboxData } from '../CroquisLightboxModal';

interface PanelGuionProps {
  darkMode: boolean;
  project: VideoProject;
  setProject?: React.Dispatch<React.SetStateAction<VideoProject>>;
  onNavigateToPanel: (panel: StudioPanelId) => void;
  onNavigateToChat: () => void;
  onApproveGuion?: () => void;
  onToggleEjemploVoz?: () => void;
  onGenerarEjemploVoz?: () => void;
  generandoEjemploVoz?: boolean;
  errorEjemploVoz?: string | null;
}

export const PanelGuion: React.FC<PanelGuionProps> = ({
  darkMode,
  project,
  setProject,
  onNavigateToPanel,
  onNavigateToChat,
  onApproveGuion,
  onToggleEjemploVoz,
  onGenerarEjemploVoz,
  generandoEjemploVoz = false,
  errorEjemploVoz = null
}) => {
  const [viewMode, setViewMode] = useState<'cards' | 'raw'>('cards');
  const [copied, setCopied] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [lightboxItem, setLightboxItem] = useState<CroquisLightboxData | null>(null);

  const guion = project.guionData;
  const liveGuionDraft = project.drafts
    ? Object.values(project.drafts).find((d) => d.path.includes('guion') || d.path.includes('segments'))
    : undefined;

  const continuousScript = guion?.escenas ? guion.escenas.map(e => e.locucion).join(' ') : (guion?.textoCompletoMd || '');

  const handleCopyContinuousScript = () => {
    if (!continuousScript) return;
    navigator.clipboard.writeText(continuousScript);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2000);
  };

  const handleCopyMarkdown = () => {
    if (!guion) return;
    const textToCopy = guion.textoCompletoMd || guion.escenas.map(e => `## Escena ${e.numero}: ${e.nombre} (${e.tiempoInicio} - ${e.tiempoFin})\n**Locución:** ${e.locucion}\n**Dirección Visual:** ${e.direccionVisual}\n`).join('\n\n');
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadMd = () => {
    if (!guion) return;
    const content = guion.textoCompletoMd || guion.escenas.map(e => `## Escena ${e.numero}: ${e.nombre} (${e.tiempoInicio} - ${e.tiempoFin})\n${e.locucion}\n`).join('\n\n');
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `guion_${(project.titulo || 'video').toLowerCase().replace(/\s+/g, '_')}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-4 sm:p-6 md:p-8 select-none animate-fadeIn min-w-0">
      <div className="w-full max-w-5xl mx-auto space-y-6 min-w-0">
        {/* Encabezado del Panel de Guion */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div className="min-w-0">
            <div className="flex items-center space-x-2 text-xs font-bold text-amber-400 uppercase tracking-widest mb-1">
              <FileText className="w-4 h-4 flex-shrink-0" />
              <span>Etapa 2 · Guion</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-100">
              Guion
            </h2>
          </div>

          <div className="flex items-center space-x-2 flex-shrink-0 flex-wrap gap-2">
            {/* Selector de Vista: Tarjetas vs Markdown */}
            <div className={`p-1 rounded-xl border flex items-center space-x-1 ${
              darkMode ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-200'
            }`}>
              <button
                onClick={() => setViewMode('cards')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'cards'
                    ? 'bg-trama-500 text-[#F4F1EC] shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Escenas
              </button>
              <button
                onClick={() => setViewMode('raw')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'raw'
                    ? 'bg-trama-500 text-[#F4F1EC] shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Markdown
              </button>
            </div>

            {guion && (
              <>
                <button
                  onClick={handleCopyMarkdown}
                  className={`p-2 rounded-xl border transition-all ${
                    darkMode ? 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white' : 'bg-white border-slate-300 text-slate-700'
                  }`}
                  title="Copiar guion al portapapeles"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
                <button
                  onClick={handleDownloadMd}
                  className={`p-2 rounded-xl border transition-all ${
                    darkMode ? 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white' : 'bg-white border-slate-300 text-slate-700'
                  }`}
                  title="Descargar guion.md"
                >
                  <Download className="w-4 h-4" />
                </button>
              </>
            )}

            {project.estilo === 'video-propio' ? (
              <button
                onClick={() => {
                  onNavigateToChat();
                  setTimeout(() => window.dispatchEvent(new CustomEvent('trama_open_media_upload')), 150);
                }}
                className="px-4 py-1.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center space-x-1.5 shadow-md shadow-emerald-500/20 active:scale-95 transition-all"
              >
                <span>Subir grabación en Chat</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                onClick={() => {
                  if (setProject) {
                    setProject(prev => ({
                      ...prev,
                      etapaActual: 'voz',
                      seccionActiva: 'voz',
                      etapas: prev.etapas.map(e => e.id === 'guion' ? { ...e, completada: true } : e)
                    }));
                  } else {
                    onNavigateToPanel('voz');
                  }
                  if (onApproveGuion) {
                    onApproveGuion();
                  }
                }}
                className="px-4 py-1.5 rounded-xl text-xs font-bold bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] flex items-center space-x-1.5 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
              >
                <span>Avanzar a Voz</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {liveGuionDraft && (
          <div className="p-5 rounded-2xl border border-amber-500/40 bg-slate-950/90 shadow-lg shadow-amber-500/5 space-y-2.5 animate-fadeIn">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
              <div className="flex items-center space-x-2 text-xs font-mono text-amber-400">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                <span>✎ Escribiendo en vivo: {liveGuionDraft.path}</span>
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                {liveGuionDraft.text.length} caracteres
              </span>
            </div>
            <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
              {liveGuionDraft.text}
              <span className="inline-block w-2 h-4 ml-1 align-middle bg-amber-400 animate-pulse" />
            </pre>
          </div>
        )}

        {!guion || !guion.escenas || guion.escenas.length === 0 ? (
          <div className={`p-10 rounded-3xl border text-center space-y-4 ${
            darkMode ? 'bg-slate-900/40 border-slate-800' : 'bg-white border-slate-200'
          }`}>
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-400 mx-auto flex items-center justify-center">
              <FileText className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-200">Aún no hay un guion generado</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Envía tu idea en el Chat del Director para que el Agente AI redacte el guion escena por escena con métricas fonéticas exactas.
            </p>
            <button
              onClick={onNavigateToChat}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-trama-500 text-[#F4F1EC] hover:bg-amber-400 transition-all inline-flex items-center space-x-2 shadow-lg shadow-amber-500/20"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Abrir Chat del Director</span>
            </button>
          </div>
        ) : viewMode === 'raw' ? (
          /* Vista Markdown Cruda */
          <div className={`p-6 rounded-2xl border font-mono text-xs leading-relaxed overflow-x-auto ${
            darkMode ? 'bg-slate-950/80 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-800'
          }`}>
            <pre className="whitespace-pre-wrap">{guion.textoCompletoMd || JSON.stringify(guion.escenas, null, 2)}</pre>
          </div>
        ) : (
          /* Vista de Guion Continuo y Tarjetas de Escena */
          <div className="space-y-4">
            {/* Cuadro de Guion Completo / Lectura Continua con Botón Copiar */}
            <div className={`p-4 sm:p-5 rounded-2xl border transition-all ${
              darkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
            }`}>
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800/60">
                <div className="flex items-center space-x-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center flex-shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-100">Guion Continuo</h3>
                    <span className="text-[11px] text-slate-400">
                      {guion.escenas.length} escenas · ~{guion.palabrasTotales} palabras
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyContinuousScript}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center space-x-1.5 transition-all shadow-sm ${
                    copiedScript
                      ? 'bg-emerald-500 text-slate-950 shadow-emerald-500/20'
                      : 'bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] shadow-amber-500/20 active:scale-95'
                  }`}
                  title="Copiar todo el guion continuo al portapapeles"
                >
                  {copiedScript ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedScript ? '¡Copiado!' : 'Copiar Guion'}</span>
                </button>
              </div>

              {/* Texto corrido y limpio del guion */}
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/80 font-sans text-xs sm:text-sm text-slate-200 leading-relaxed max-h-60 overflow-y-auto select-text">
                <p className="whitespace-pre-line leading-relaxed">
                  {continuousScript}
                </p>
              </div>
            </div>

            {/* Barra de Métricas del Guion */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
              <div className={`p-3.5 rounded-2xl border ${
                darkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200'
              }`}>
                <span className="text-[11px] text-slate-400 block font-semibold">Duración Estimada</span>
                <span className="text-base font-extrabold text-amber-400 font-mono">
                  {Math.floor(guion.duracionEstimada / 60)}m {guion.duracionEstimada % 60}s
                </span>
              </div>
              <div className={`p-3.5 rounded-2xl border ${
                darkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200'
              }`}>
                <span className="text-[11px] text-slate-400 block font-semibold">Total Palabras</span>
                <span className="text-base font-extrabold text-slate-200 font-mono">
                  {guion.palabrasTotales} palabras
                </span>
              </div>
              <div className={`p-3.5 rounded-2xl border ${
                darkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200'
              }`}>
                <span className="text-[11px] text-slate-400 block font-semibold">Ritmo Fonético</span>
                <span className="text-base font-extrabold text-emerald-400 font-mono">
                  ~224 PPM (3.7 p/s)
                </span>
              </div>
              <div className={`p-3.5 rounded-2xl border ${
                darkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200'
              }`}>
                <span className="text-[11px] text-slate-400 block font-semibold">Escenas Listadas</span>
                <span className="text-base font-extrabold text-slate-200 font-mono">
                  {guion.escenas.length} Escenas
                </span>
              </div>
            </div>

            {/* Storyboard monocromático completo y ejemplo de voz guía cuando el estilo es Video Propio */}
            {project.estilo === 'video-propio' && (
              <div className={`p-4 rounded-2xl border space-y-3 ${
                darkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
              }`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                    <span>Storyboard de Rodaje & Ejemplo de Voz</span>
                    <span className="text-[11px] font-mono text-slate-400 font-normal">
                      {guion.escenas.length} escenas
                    </span>
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {onToggleEjemploVoz && (
                      <button
                        type="button"
                        onClick={onToggleEjemploVoz}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all flex items-center gap-1.5 ${
                          project.videoPropioEjemploVoz
                            ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                            : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Ejemplo voz: {project.videoPropioEjemploVoz ? 'ON' : 'OFF'}</span>
                      </button>
                    )}
                    {onGenerarEjemploVoz && (
                      <button
                        type="button"
                        onClick={onGenerarEjemploVoz}
                        disabled={generandoEjemploVoz}
                        className="px-3 py-1 rounded-xl text-[11px] font-bold bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] flex items-center gap-1.5 transition-all disabled:opacity-50"
                      >
                        {generandoEjemploVoz ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                        <span>{generandoEjemploVoz ? 'Generando voz…' : (project.videoPropio?.audioEjemploCompletoUrl ? 'Regenerar ejemplo de voz' : 'Generar ejemplo de voz por escena')}</span>
                      </button>
                    )}
                  </div>
                </div>
                {errorEjemploVoz && (
                  <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                    {errorEjemploVoz}
                  </div>
                )}
                {project.videoPropio?.audioEjemploCompletoUrl && (
                  <EjemploVozEscenaPlayer
                    url={project.videoPropio.audioEjemploCompletoUrl}
                    label={`Locución guía completa${project.videoPropio.audioEjemploMeta?.voz ? ` · ${project.videoPropio.audioEjemploMeta.voz}` : ''}`}
                    duracionSeg={project.videoPropio.audioEjemploMeta?.duracionTotal}
                  />
                )}
                {project.videoPropio?.storyboardUrl && (() => {
                  const fullBoard = project.videoPropio.storyboardUrl.startsWith('/')
                    ? `http://localhost:4949${project.videoPropio.storyboardUrl}`
                    : project.videoPropio.storyboardUrl;
                  return (
                    <button
                      type="button"
                      onClick={() => setLightboxItem({ src: fullBoard, title: 'Storyboard de Rodaje' })}
                      title="Haz clic para ver en pantalla completa"
                      className="w-full rounded-xl overflow-hidden border border-slate-700 bg-white hover:opacity-95 transition-opacity block cursor-zoom-in"
                    >
                      <img
                        src={fullBoard}
                        alt="Storyboard monocromático de rodaje"
                        className="w-full max-h-[420px] object-contain block"
                      />
                    </button>
                  );
                })()}
              </div>
            )}

            {/* Listado de Tarjetas de Escenas */}
            <div className="space-y-3.5">
              {guion.escenas.map((escena) => (
                <div
                  key={escena.numero}
                  className={`p-5 rounded-2xl border transition-all duration-150 ${
                    darkMode 
                      ? 'bg-slate-900/70 border-slate-800 hover:border-slate-700' 
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-800/60">
                    <div className="flex items-center space-x-3">
                      <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 font-black text-xs flex items-center justify-center">
                        {escena.numero}
                      </div>
                      <h4 className="text-sm font-bold text-slate-200">
                        {escena.nombre}
                      </h4>
                    </div>

                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700/60 flex items-center space-x-1">
                        <Clock className="w-3 h-3 text-amber-400" />
                        <span>{escena.tiempoInicio} - {escena.tiempoFin} ({escena.duracionSegundos}s)</span>
                      </span>

                      {escena.elemento3D && (
                        <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/20 flex items-center space-x-1">
                          <Box className="w-3 h-3 text-amber-400" />
                          <span>3D: {escena.elemento3D}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className={`grid grid-cols-1 ${escena.croquisUrl ? 'md:grid-cols-[176px_minmax(0,1fr)] items-start gap-5' : 'md:grid-cols-2 gap-4'}`}>
                    {escena.croquisUrl && (() => {
                      const fullCroquis = escena.croquisUrl.startsWith('/')
                        ? `http://localhost:4949${escena.croquisUrl}`
                        : escena.croquisUrl;
                      return (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxItem({
                              src: fullCroquis,
                              title: `#${escena.numero} · ${escena.nombre}`,
                              subtitle: `${escena.tiempoInicio} - ${escena.tiempoFin}`
                            })
                          }
                          title={`Ampliar croquis de Escena ${escena.numero}`}
                          className="self-start w-full max-w-[200px] mx-auto md:mx-0 rounded-xl overflow-hidden border border-slate-700/80 bg-white hover:opacity-90 transition-opacity cursor-zoom-in block"
                        >
                          <img
                            src={fullCroquis}
                            alt={`Croquis Escena ${escena.numero}`}
                            className="w-full h-auto max-h-72 object-contain block"
                          />
                        </button>
                      );
                    })()}
                    <div className={escena.croquisUrl ? 'min-w-0 space-y-4' : 'contents'}>
                      {/* Locución */}
                      <div className="min-w-0 space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold text-slate-400 uppercase tracking-wider">
                          <span className="flex items-center space-x-1.5">
                            <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                            <span>{project.estilo === 'video-propio' ? 'Qué decir en cámara' : 'Locución en Off'}</span>
                          </span>
                          <span className="text-[11px] font-mono tabular-nums font-normal text-slate-500">
                            {escena.palabras || Math.round(escena.locucion.split(' ').length)} palabras
                          </span>
                        </div>
                        <p className="text-xs md:text-sm text-slate-200 leading-relaxed italic bg-slate-800/30 p-3 rounded-xl border border-slate-800/50">
                          «{escena.locucion}»
                        </p>
                        {project.estilo === 'video-propio' && (() => {
                          const croqEsc = project.videoPropio?.croquis?.find((c) => Number(c.numero) === Number(escena.numero));
                          const audioUrl = escena.audioEjemploUrl || croqEsc?.audioEjemploUrl;
                          const emocion = escena.emocion || croqEsc?.emocion;
                          const durEj = escena.audioEjemploDuracionSeg ?? croqEsc?.audioEjemploDuracionSeg;
                          if (!audioUrl && !emocion) return null;
                          return audioUrl ? (
                            <EjemploVozEscenaPlayer
                              url={audioUrl}
                              label={`Ejemplo de voz · Escena ${escena.numero}`}
                              emocion={emocion}
                              duracionSeg={durEj}
                            />
                          ) : (
                            <div className="text-[11px] text-amber-300/90 font-medium px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/25">
                              Emoción / intensidad: {emocion}
                            </div>
                          );
                        })()}
                      </div>

                      {/* Dirección Visual */}
                      <div className={`min-w-0 space-y-1.5 ${escena.croquisUrl ? 'pt-3 border-t border-slate-800/60' : ''}`}>
                        <div className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center space-x-1.5">
                          <Camera className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{project.estilo === 'video-propio' ? 'Qué hacer & Edición' : 'Dirección Visual & Cámara'}</span>
                        </div>
                        <p className="text-xs md:text-sm text-slate-300 leading-relaxed bg-slate-800/30 p-3 rounded-xl border border-slate-800/50">
                          {escena.direccionVisual}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <CroquisLightboxModal item={lightboxItem} onClose={() => setLightboxItem(null)} />
    </div>
  );
};
