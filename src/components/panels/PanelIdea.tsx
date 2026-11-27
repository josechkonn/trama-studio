import React, { useState, useEffect } from 'react';
import { 
  Lightbulb, 
  Sparkles, 
  ArrowRight, 
  MessageSquare, 
  CheckCircle2, 
  ExternalLink,
  Maximize2, 
  RefreshCw, 
  FolderOpen, 
  ShieldCheck, 
  Database, 
  Image as ImageIcon, 
  FileText,
  X,
  Layers,
  Sparkle,
  Compass,
  Flame,
  AlertTriangle,
  Volume2,
  Loader2,
  Video
} from 'lucide-react';
import { 
  VideoProject, 
  StudioPanelId, 
  RecursosInvestigacion, 
  CapturaInvestigacion 
} from '../../types';
import { EjemploVozEscenaPlayer } from '../EjemploVozEscenaPlayer';
import { CroquisLightboxModal, CroquisLightboxData } from '../CroquisLightboxModal';

const API = 'http://localhost:4949';

const toMediaUrl = (url?: string | null): string => {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  if (url.startsWith('/')) {
    return `${API}${url}`;
  }
  return `${API}/${url}`;
};

interface PanelIdeaProps {
  darkMode: boolean;
  project: VideoProject;
  onNavigateToPanel: (panel: StudioPanelId) => void;
  onNavigateToChat: () => void;
  onToggleEjemploVoz?: () => void;
  onGenerarEjemploVoz?: () => void;
  generandoEjemploVoz?: boolean;
  errorEjemploVoz?: string | null;
}

export const PanelIdea: React.FC<PanelIdeaProps> = ({
  darkMode,
  project,
  onNavigateToPanel,
  onNavigateToChat,
  onToggleEjemploVoz,
  onGenerarEjemploVoz,
  generandoEjemploVoz = false,
  errorEjemploVoz = null
}) => {
  const idea = project.ideaData;
  const liveIdeaDraft = project.drafts
    ? Object.values(project.drafts).find((d) => d.path.includes('investigacion') || d.path.startsWith('fuentes/'))
    : undefined;

  const [recursos, setRecursos] = useState<RecursosInvestigacion | null>(project.recursosInvestigacion || null);
  const [cargandoRecursos, setCargandoRecursos] = useState<boolean>(false);
  const [croquisLightbox, setCroquisLightbox] = useState<CroquisLightboxData | null>(null);
  const [modalPreview, setModalPreview] = useState<{
    tipo: 'captura' | 'hoja';
    url: string;
    titulo: string;
    frase?: string;
    fuenteUrl?: string;
  } | null>(null);

  const cargarRecursos = async () => {
    setCargandoRecursos(true);
    try {
      const params = new URLSearchParams();
      if (project.id) params.set('projectId', project.id);
      if (project.researchPath) params.set('workspace', project.researchPath);
      else if (project.videoProjectPath) params.set('workspace', project.videoProjectPath);

      const res = await fetch(`http://localhost:4949/api/workspace/recursos-investigacion?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setRecursos({
            capturas: data.capturas || [],
            hojaCapturas: data.hojaCapturas || null,
            fuentes: data.fuentes || [],
            logos: data.logos || [],
            recortes: data.recortes || [],
            cifras: data.cifras || []
          });
        }
      }
    } catch (err) {
      console.warn('No se pudieron cargar los recursos de investigación:', err);
    } finally {
      setCargandoRecursos(false);
    }
  };

  useEffect(() => {
    cargarRecursos();
  }, [project.id, project.videoProjectPath, project.researchPath, project.ideaData]);

  const abrirCarpetaFuentes = async () => {
    try {
      await fetch('http://localhost:4949/api/workspace/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          projectId: project.id,
          path: project.researchPath ? `${project.researchPath}/fuentes` : project.videoProjectPath ? `${project.videoProjectPath}/fuentes` : undefined 
        })
      });
    } catch (e) {
      console.error(e);
    }
  };

  const tieneRecursos = recursos && (
    recursos.capturas.length > 0 ||
    recursos.fuentes.length > 0 ||
    recursos.logos.length > 0 ||
    recursos.recortes.length > 0 ||
    Boolean(recursos.hojaCapturas)
  );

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
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-100 flex items-center space-x-2">
              <span>Investigación</span>
            </h2>
          </div>

          <div className="flex items-center space-x-2 flex-shrink-0 flex-wrap gap-2">
            <button
              onClick={cargarRecursos}
              disabled={cargandoRecursos}
              title="Refrescar capturas y fuentes descargadas"
              className="p-2 rounded-xl text-xs font-semibold bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700/60 active:scale-95 transition-all flex items-center space-x-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${cargandoRecursos ? 'animate-spin text-amber-400' : ''}`} />
              <span className="hidden md:inline">Actualizar</span>
            </button>

            <button
              onClick={abrirCarpetaFuentes}
              title="Abrir carpeta fuentes/ en Finder"
              className="p-2 rounded-xl text-xs font-semibold bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700/60 active:scale-95 transition-all flex items-center space-x-1.5"
            >
              <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden md:inline">Abrir Fuentes</span>
            </button>

            <button
              onClick={() => onNavigateToPanel('guion')}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] flex items-center space-x-1.5 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
            >
              <span>Ver Guion Desglosado</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Borrador en vivo si el agente está escribiendo */}
        {liveIdeaDraft && (
          <div className="p-5 rounded-2xl border border-amber-500/40 bg-slate-950/90 shadow-lg shadow-amber-500/5 space-y-2.5 animate-fadeIn">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
              <div className="flex items-center space-x-2 text-xs font-mono text-amber-400">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                <span>✎ Investigando y escribiendo en vivo: {liveIdeaDraft.path}</span>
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

        {/* Recomendación estratégica del Modo Creador (antes de generar el video) */}
        {project.creadorRecomendacion && (() => {
          const rec = project.creadorRecomendacion!;
          const etiquetaVeredicto: Record<string, { texto: string; clase: string }> = {
            cambiar_formula: { texto: 'Cambiar fórmula', clase: 'bg-amber-500/20 text-amber-300 border-amber-400/40' },
            ajustar_tema: { texto: 'Tema con más tracción disponible', clase: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' },
            potenciar_angulo: { texto: 'Potenciar ángulo', clase: 'bg-sky-500/20 text-sky-300 border-sky-400/40' },
            luz_verde: { texto: 'Luz verde', clase: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' }
          };
          const badge = etiquetaVeredicto[rec.veredicto] || { texto: rec.veredicto, clase: 'bg-amber-500/20 text-amber-300 border-amber-400/40' };
          return (
            <div className={`p-5 rounded-3xl border space-y-4 shadow-lg animate-fadeIn ${
              darkMode ? 'bg-gradient-to-br from-amber-500/[0.07] via-slate-900/90 to-slate-950 border-amber-500/35' : 'bg-white border-amber-300'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400">
                    <Flame className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                      Modo Creador · Dictamen Pre-Video
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-100">
                      {rec.titular || 'Recomendación estratégica basada en tendencias y tu TikTok'}
                    </h3>
                  </div>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${badge.clase}`}>
                  {badge.texto}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {rec.temaRecomendado && (
                  <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-1">
                    <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-400">Tema / ángulo recomendado</span>
                    <p className="text-slate-100 font-semibold leading-snug">{rec.temaRecomendado}</p>
                  </div>
                )}
                {rec.formulaRecomendada && (
                  <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-1">
                    <span className="text-[10px] uppercase tracking-wider font-bold text-amber-400">Fórmula y ritmo sugeridos</span>
                    <p className="text-slate-100 font-semibold leading-snug">
                      {rec.formulaRecomendada}
                      {rec.ritmoRecomendado ? ` · ${rec.ritmoRecomendado}` : ''}
                      {rec.duracionRecomendadaSeg ? ` (~${rec.duracionRecomendadaSeg} s)` : ''}
                    </p>
                  </div>
                )}
                {rec.hookPropuesto && (
                  <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-1 md:col-span-2">
                    <span className="text-[10px] uppercase tracking-wider font-bold text-sky-400">Gancho sugerido (primeros 3 s)</span>
                    <p className="text-slate-200 italic leading-snug">«{rec.hookPropuesto}»</p>
                  </div>
                )}
                {rec.formulasAEvitar && rec.formulasAEvitar.length > 0 && (
                  <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-1 md:col-span-2">
                    <span className="text-[10px] uppercase tracking-wider font-bold text-amber-300 inline-flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      Fórmulas a evitar hoy (fatiga / caída detectada)
                    </span>
                    <p className="text-amber-100 font-medium">{rec.formulasAEvitar.join(' · ')}</p>
                  </div>
                )}
              </div>

              {rec.referencias && rec.referencias.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-800/70">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Referencias virales detectadas</span>
                  <div className="flex flex-wrap gap-2">
                    {rec.referencias.map((r, i) => (
                      <a
                        key={i}
                        href={r.url || '#'}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-amber-400/60 text-xs text-slate-200 inline-flex items-center gap-1.5 transition-colors"
                      >
                        <span className="truncate max-w-[260px]">{r.titulo || r.url || `Referencia ${i + 1}`}</span>
                        {r.url && <ExternalLink className="w-3 h-3 text-amber-400 flex-shrink-0" />}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-[11px] text-slate-400">
                {project.creadorRecomendacionAprobada
                  ? '✓ Decisión estratégica aplicada a la producción actual.'
                  : 'Elige una opción en el Chat Director para aplicar esta recomendación, ajustar el enfoque o producir tu idea original.'}
              </p>
            </div>
          );
        })()}

        {/* Control y ejemplos de voz por escena (emoción e intensidad) para Video Propio */}
        {project.estilo === 'video-propio' && (() => {
          const croquisEscenas = project.videoPropio?.croquis || [];
          const tieneAudios = croquisEscenas.some((e) => Boolean(e.audioEjemploUrl));
          return (
            <div className={`p-5 rounded-3xl border space-y-4 shadow-lg animate-fadeIn ${
              darkMode ? 'bg-slate-900/75 border-amber-500/30' : 'bg-white border-amber-300'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 flex-shrink-0">
                    <Volume2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                      Video Propio · Guía de Emoción e Intensidad
                    </div>
                    <h3 className="text-sm font-bold text-slate-100 truncate">
                      Ejemplo de voz partido por escena
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {onToggleEjemploVoz && (
                    <button
                      type="button"
                      onClick={onToggleEjemploVoz}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
                        project.videoPropioEjemploVoz
                          ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                          : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span>Incluir ejemplo de audio</span>
                      <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                        project.videoPropioEjemploVoz ? 'bg-amber-400/25 text-amber-300' : 'bg-slate-900 text-slate-500'
                      }`}>
                        {project.videoPropioEjemploVoz ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  )}

                  {croquisEscenas.length > 0 && onGenerarEjemploVoz && (
                    <button
                      type="button"
                      onClick={onGenerarEjemploVoz}
                      disabled={generandoEjemploVoz}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] flex items-center gap-1.5 shadow-md shadow-amber-500/20 active:scale-95 transition-all disabled:opacity-50"
                    >
                      {generandoEjemploVoz ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {generandoEjemploVoz
                          ? 'Generando y partiendo voz…'
                          : (tieneAudios ? 'Regenerar ejemplo de voz' : 'Generar ejemplo de voz ahora')}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {errorEjemploVoz && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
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

              {croquisEscenas.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {croquisEscenas.map((esc) => (
                    <div
                      key={esc.numero}
                      className={`p-3.5 rounded-2xl border space-y-2.5 ${
                        darkMode ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {esc.croquisUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setCroquisLightbox({
                                src: toMediaUrl(esc.croquisUrl),
                                title: `#${esc.numero} · ${esc.nombre}`,
                                subtitle: esc.plano
                              })
                            }
                            title={`Ampliar croquis de Escena ${esc.numero}`}
                            className="w-16 h-20 rounded-lg border border-slate-700 bg-white flex-shrink-0 overflow-hidden hover:opacity-90 transition-opacity cursor-zoom-in"
                          >
                            <img
                              src={toMediaUrl(esc.croquisUrl)}
                              alt={`Escena ${esc.numero}`}
                              className="w-full h-full object-contain block"
                            />
                          </button>
                        )}
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-100 truncate">
                              #{esc.numero} · {esc.nombre}
                            </span>
                            {esc.plano && (
                              <span className="text-[10px] font-mono text-slate-400 uppercase flex-shrink-0">
                                {esc.plano}
                              </span>
                            )}
                          </div>
                          {esc.emocion && (
                            <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              {esc.emocion}
                            </span>
                          )}
                          {esc.queDecir && (
                            <p className="text-xs text-slate-300 italic leading-snug line-clamp-3">
                              «{esc.queDecir}»
                            </p>
                          )}
                        </div>
                      </div>

                      {esc.audioEjemploUrl ? (
                        <EjemploVozEscenaPlayer
                          url={esc.audioEjemploUrl}
                          label={`Audio guía · Escena ${esc.numero}`}
                          duracionSeg={esc.audioEjemploDuracionSeg}
                          compact
                        />
                      ) : (
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 pt-0.5">
                          <Video className="w-3 h-3" />
                          <span>
                            {project.videoPropioEjemploVoz
                              ? 'Pulsa «Generar ejemplo de voz ahora» para crear el audio de esta escena.'
                              : 'Activa «Incluir ejemplo de audio» para escuchar cómo entonar esta escena.'}
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 leading-relaxed">
                  {project.videoPropioEjemploVoz
                    ? 'Activado: cuando el Director genere los croquis de tu idea, sintetizará automáticamente una locución con emoción e intensidad y la partirá para cada escena.'
                    : 'Desactivado: solo se generarán los croquis B/N y la guía de texto. Actívalo si quieres escuchar un ejemplo de voz por escena como referencia antes de grabarte.'}
                </p>
              )}
            </div>
          );
        })()}

        {/* Sin datos de idea ni recursos */}
        {!idea && !tieneRecursos && !project.creadorRecomendacion && !(project.estilo === 'video-propio' && project.videoPropio?.croquis?.length) ? (
          <div className={`p-10 rounded-3xl border text-center space-y-4 ${
            darkMode ? 'bg-slate-900/40 border-slate-800' : 'bg-white border-slate-200'
          }`}>
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-400 mx-auto flex items-center justify-center">
              <Compass className="w-6 h-6 animate-spin" />
            </div>
            <h3 className="text-base font-bold text-slate-200">Aún no se ha realizado la investigación visual</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              Pídele al Director en el Chat que investigue un tema o noticia. El agente descargará los comunicados oficiales, recortará capturas web HD con pruebas y verificará cifras automáticamente.
            </p>
            <button
              onClick={onNavigateToChat}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-trama-500 text-[#F4F1EC] hover:bg-amber-400 transition-all inline-flex items-center space-x-2 shadow-lg shadow-amber-500/20"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Ir al Chat del Director</span>
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            
            {/* Hook de Retención (0 - 3 Segundos) */}
            {idea?.hook && (
              <div className="p-4 sm:p-5 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-transparent relative overflow-hidden shadow-lg shadow-amber-500/5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-extrabold text-amber-400 uppercase tracking-widest flex items-center space-x-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span>Hook de Retención Inicial (0 - 3 Segundos) · Foco Único</span>
                  </span>
                  <span className="text-[10px] font-mono font-bold text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded-md border border-amber-500/30">
                    MÁXIMA ATENCIÓN
                  </span>
                </div>
                <blockquote className="text-base sm:text-lg font-bold text-amber-100 leading-snug italic">
                  «{idea.hook}»
                </blockquote>
              </div>
            )}

            {/* SECCIÓN 1: GALERÍA DE PRUEBAS VISUALES (CAPTURAS WEB RECORTADAS POR FRASE) */}
            {recursos?.capturas && recursos.capturas.length > 0 && (
              <div className={`p-5 rounded-2xl border space-y-4 ${
                darkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
              }`}>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center space-x-2">
                    <div className="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center">
                      <ImageIcon className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-100">Pruebas Visuales Recortadas por Frase</h3>
                      <p className="text-[11px] text-slate-400">
                        {recursos.capturas.length} evidencias capturadas en Chromium headless con metadatos DOM/OCR
                      </p>
                    </div>
                  </div>

                  {recursos.hojaCapturas && (
                    <button
                      onClick={() => setModalPreview({
                        tipo: 'hoja',
                        url: toMediaUrl(recursos.hojaCapturas!),
                        titulo: 'Hoja de Contactos Visual (Mosaico de Todas las Pruebas)'
                      })}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 flex items-center space-x-1.5 transition-all"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Ver Hoja de Contactos Completa</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {recursos.capturas.map((cap, idx) => (
                    <div 
                      key={idx}
                      className={`group rounded-xl border overflow-hidden transition-all hover:border-amber-500/50 flex flex-col ${
                        darkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      {/* Vista previa de imagen */}
                      <div 
                        onClick={() => cap.urlImg && setModalPreview({
                          tipo: 'captura',
                          url: toMediaUrl(cap.urlImg),
                          titulo: cap.dominio || 'Captura Web',
                          frase: cap.frase,
                          fuenteUrl: cap.url
                        })}
                        className="relative h-44 bg-slate-900/80 cursor-pointer overflow-hidden flex items-center justify-center border-b border-slate-800/60"
                      >
                        {cap.urlImg ? (
                          <img 
                            src={toMediaUrl(cap.urlImg)} 
                            alt={cap.frase || 'Captura web'} 
                            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                            loading="lazy"
                            onError={(e) => {
                              (e.currentTarget as HTMLElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <div className="text-xs text-slate-500 font-mono">Sin imagen disponible</div>
                        )}
                        <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center space-x-2">
                          <span className="px-3 py-1.5 rounded-lg bg-black/80 text-white text-xs font-bold flex items-center space-x-1 backdrop-blur-sm">
                            <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
                            <span>Ampliar Prueba</span>
                          </span>
                        </div>
                        {cap.dominio && (
                          <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-slate-950/80 backdrop-blur-md text-[10px] font-mono text-amber-300 border border-amber-500/20">
                            {cap.dominio}
                          </div>
                        )}
                      </div>

                      {/* Detalles y frase citada */}
                      <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                            Frase Recortada / Cita Visual:
                          </span>
                          <p className="text-xs font-semibold text-slate-200 leading-snug line-clamp-3">
                            «{cap.frase}»
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-slate-800/40 text-[11px]">
                          {cap.px ? (
                            <span className="font-mono text-slate-500 text-[10px]">
                              {cap.px[0]} × {cap.px[1]} px
                            </span>
                          ) : (
                            <span className="text-slate-500 text-[10px]">Prueba Verificada</span>
                          )}

                          {cap.url && (
                            <a 
                              href={cap.url} 
                              target="_blank" 
                              rel="noreferrer" 
                              className="text-amber-400 hover:text-amber-300 font-semibold flex items-center space-x-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span>Fuente Web</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SECCIÓN 2: FUENTES PRIMARIAS & CITAS TEXTUALES VERIFICADAS */}
            {recursos?.fuentes && recursos.fuentes.length > 0 && (
              <div className={`p-5 rounded-2xl border space-y-4 ${
                darkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
              }`}>
                <div className="flex items-center space-x-2">
                  <div className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-100">Fuentes Oficiales & Citas Textuales Literales</h3>
                    <p className="text-[11px] text-slate-400">
                      Documentos primarios extraídos con leer.mjs y cruzados por TF-IDF con citas.py
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  {recursos.fuentes.map((fuente, idx) => (
                    <div 
                      key={idx}
                      className={`p-4 rounded-xl border space-y-3 ${
                        darkMode ? 'bg-slate-950/60 border-slate-800/80' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/50 pb-2">
                        <div className="flex items-center space-x-2 min-w-0">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex-shrink-0">
                            PRIMARIA
                          </span>
                          <h4 className="text-xs font-bold text-slate-200 truncate">
                            {fuente.titulo}
                          </h4>
                        </div>
                        
                        <div className="flex items-center space-x-3 flex-shrink-0 text-[11px] text-slate-400">
                          {fuente.fecha && (
                            <span className="font-mono text-[10px] text-slate-500">
                              {new Date(fuente.fecha).toLocaleDateString()}
                            </span>
                          )}
                          {fuente.palabras && (
                            <span className="text-[10px] font-mono text-slate-400">
                              {fuente.palabras} palabras
                            </span>
                          )}
                          <a 
                            href={fuente.url} 
                            target="_blank" 
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700/80 flex items-center space-x-1 transition-all"
                          >
                            <span>Visitar</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>

                      {/* Citas textuales extraídas de esta fuente */}
                      {fuente.citas && fuente.citas.length > 0 ? (
                        <div className="space-y-2">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                            Cita Textual Verificada:
                          </span>
                          {fuente.citas.map((cita, cIdx) => (
                            <blockquote 
                              key={cIdx} 
                              className="text-xs text-slate-300 italic border-l-2 border-emerald-500/50 pl-3 py-1 bg-emerald-500/5 rounded-r-lg leading-relaxed"
                            >
                              «{cita}»
                            </blockquote>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 italic">
                          Texto oficial extraído para corroboración de datos y nombres.
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SECCIÓN 3: LOGOS OFICIALES & POSES DE PERSONAJE (RECURSOS DESCARGADOS) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              {/* Logos de Marcas y Entidades */}
              {recursos?.logos && recursos.logos.length > 0 && (
                <div className={`p-5 rounded-2xl border space-y-3 ${
                  darkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
                }`}>
                  <div className="flex items-center space-x-2">
                    <div className="w-6 h-6 rounded-lg bg-sky-500/20 text-sky-400 flex items-center justify-center">
                      <Sparkle className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-100 uppercase tracking-wider">Recursos del Proyecto</h4>
                      <p className="text-[10px] text-slate-400">Entidades y marcas de este video</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 pt-1">
                    {recursos.logos.map((logo, lIdx) => (
                      <div 
                        key={lIdx} 
                        className={`p-3 rounded-xl border flex flex-col items-center justify-center text-center space-y-1.5 ${
                          darkMode ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-100 border-slate-200'
                        }`}
                      >
                        <div className="w-12 h-12 flex items-center justify-center p-1 bg-slate-900/60 rounded-lg border border-slate-800">
                          <img 
                            src={toMediaUrl(logo.urlImg)} 
                            alt={logo.nombre} 
                            className="max-w-full max-h-full object-contain filter drop-shadow-md"
                            loading="lazy"
                            onError={(e) => {
                              (e.currentTarget as HTMLElement).style.display = 'none';
                            }}
                          />
                        </div>
                        <span className="text-[10px] font-bold text-slate-300 capitalize truncate w-full">
                          {logo.nombre}
                        </span>
                        <span className="text-[9px] font-mono text-slate-500 uppercase">
                          {logo.esSvg ? 'SVG' : 'PNG'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Poses del Personaje / Stickers */}
              {recursos?.recortes && recursos.recortes.length > 0 && (
                <div className={`p-5 rounded-2xl border space-y-3 ${
                  darkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
                }`}>
                  <div className="flex items-center space-x-2">
                    <div className="w-6 h-6 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
                      <Layers className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-100 uppercase tracking-wider">Poses de Personaje / Recortes</h4>
                      <p className="text-[10px] text-slate-400">Recortes transparentes en public/recortes/</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 pt-1">
                    {recursos.recortes.map((recorte, rIdx) => (
                      <div 
                        key={rIdx} 
                        className={`p-3 rounded-xl border flex flex-col items-center justify-center text-center space-y-1.5 ${
                          darkMode ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-100 border-slate-200'
                        }`}
                      >
                        <div className="w-12 h-12 flex items-center justify-center p-1 bg-slate-900/60 rounded-lg border border-slate-800 relative overflow-hidden">
                          {/* Patrón de transparencia */}
                          <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:6px_6px]" />
                          <img 
                            src={toMediaUrl(recorte.urlImg)} 
                            alt={recorte.nombre} 
                            className="max-w-full max-h-full object-contain filter drop-shadow-md z-10"
                            loading="lazy"
                            onError={(e) => {
                              (e.currentTarget as HTMLElement).style.display = 'none';
                            }}
                          />
                        </div>
                        <span className="text-[10px] font-bold text-slate-300 capitalize truncate w-full">
                          {recorte.nombre}
                        </span>
                        <span className="text-[9px] font-mono text-emerald-400">
                          Listo
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* SECCIÓN 4: TABLA DE CIFRAS CLAVE AUDITADAS (CIFRAS.PY + VERIFICAR.PY) */}
            {((recursos?.cifras && recursos.cifras.length > 0) || (idea?.cifrasClave && idea.cifrasClave.length > 0)) && (
              <div className={`p-5 rounded-2xl border ${
                darkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
              }`}>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center space-x-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
                    <Database className="w-3.5 h-3.5 text-amber-400" />
                    <span>Cifras Clave & Auditoría Empírica</span>
                  </div>
                  <span className="text-[11px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                    Auditado con verificar.py & cifras.py
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className={`border-b ${darkMode ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-600'}`}>
                        <th className="pb-2 font-bold uppercase tracking-wider">Afirmación / Dato</th>
                        <th className="pb-2 font-bold uppercase tracking-wider">Cifra / Valor</th>
                        <th className="pb-2 font-bold uppercase tracking-wider">Fuente Primaria</th>
                        <th className="pb-2 font-bold uppercase tracking-wider text-right">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {(recursos?.cifras || idea?.cifrasClave || []).map((cifra: any, idx: number) => (
                        <tr key={idx} className="hover:bg-slate-800/20 transition-colors">
                          <td className="py-2.5 font-semibold text-slate-200 max-w-xs">{cifra.dato}</td>
                          <td className="py-2.5 font-bold font-mono text-amber-400">{cifra.valor}</td>
                          <td className="py-2.5 text-slate-400 truncate max-w-xs">
                            {cifra.fuente || 'Comunicado Oficial Primario'}
                          </td>
                          <td className="py-2.5 text-right">
                            <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>CUADRA</span>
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

      {/* MODAL LIGHTBOX PARA VISUALIZAR CAPTURAS O HOJA DE CONTACTOS EN ALTA DEFINICIÓN */}
      {modalPreview && (
        <div 
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setModalPreview(null)}
        >
          <div 
            className="bg-slate-900 border border-slate-700 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl relative"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cabecera del modal */}
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-100">{modalPreview.titulo}</h3>
                {modalPreview.frase && (
                  <p className="text-xs text-amber-400 italic line-clamp-1">
                    «{modalPreview.frase}»
                  </p>
                )}
              </div>
              <button 
                onClick={() => setModalPreview(null)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Contenedor de la imagen */}
            <div className="flex-1 overflow-auto p-4 bg-slate-950 flex items-center justify-center">
              <img 
                src={toMediaUrl(modalPreview.url)} 
                alt={modalPreview.titulo} 
                className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-lg"
              />
            </div>

            {/* Pie del modal */}
            {modalPreview.fuenteUrl && (
              <div className="p-3 border-t border-slate-800 flex items-center justify-between text-xs bg-slate-900/80">
                <span className="text-slate-400">Fuente original consultada:</span>
                <a 
                  href={modalPreview.fuenteUrl} 
                  target="_blank" 
                  rel="noreferrer"
                  className="text-amber-400 hover:text-amber-300 font-bold flex items-center space-x-1"
                >
                  <span>Abrir en navegador</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      <CroquisLightboxModal item={croquisLightbox} onClose={() => setCroquisLightbox(null)} />
    </div>
  );
};
