import { useCodex, useAntigravity, effortLabel, type CodexModel } from '../hooks/useCodex';
import { useClaudeCode } from '../hooks/useClaudeCode';
import { animateCanvas } from '../canvasAnimation';
import React, { useState, useRef, useEffect } from 'react';
import { EstiloPropioCreator, MuestraEstilo } from './EstiloPropioCreator';
import { 
  Sparkles, 
  MousePointerClick,
  Waves,
  Clapperboard,
  Box, 
  FileText,
  RotateCw,
  Send,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Volume2,
  Clock,
  CheckCircle2,
  Cpu,
  MessageSquare,
  X,
  Lightbulb,
  ArrowRight,
  Monitor,
  Smartphone,
  Image as ImageIcon,
  Film,
  Mic,
  Upload,
  Download,
  Play,
  Sliders,
  Check,
  MonitorPlay,
  FolderOpen,
  Paperclip,
  Activity,
  FileCode,
  Compass,
  AlertCircle,
  Palette,
  Plus,
  Flame,
  Wand2,
  Settings2,
  TrendingUp,
  Video,
  Loader2
} from 'lucide-react';
import { ChatMessage, CreadorEstadoPublico, ElevenLabsStatus, VoiceStudioStatus, AIStudioVoiceItem, EstiloPropio, VideoProject, VideoStyleId, VoiceMode, AISpeed, TripoConfig, TripoTaskData, Model3DItem, StageFase, ToolCall } from '../types';
import { FEATURE_FLAGS } from '../featureFlags';
import { CompositionMonitor } from './CompositionMonitor';
import { VoiceSelectorPopover } from './VoiceSelectorPopover';
import { PanelIdea } from './panels/PanelIdea';
import { PanelGuion } from './panels/PanelGuion';
import { PanelVoz } from './panels/PanelVoz';
import { PanelEntrega } from './panels/PanelEntrega';
import { FormattedChatMessage, parseTramaOpciones } from './FormattedChatMessage';
import { EjemploVozEscenaPlayer } from './EjemploVozEscenaPlayer';
import { CroquisLightboxModal, CroquisLightboxData } from './CroquisLightboxModal';

// Canvas 3D Interactivo para la previsualización directa de Tripo 3D en el chat
const ChatMessage3DCanvas: React.FC<{
  progress?: number;
  isSuccess: boolean;
  color?: string;
}> = ({ progress = 100, isSuccess, color = '#38BDF8' }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let angleY = 0;
    let angleX = 0.3;

    // Vértices de un prisma poliédrico / octaedro estilizado
    const vertices = [
      [0, 1.2, 0],
      [1.1, 0, 0],
      [0, 0, 1.1],
      [-1.1, 0, 0],
      [0, 0, -1.1],
      [0, -1.2, 0],
    ];

    const edges = [
      [0, 1], [0, 2], [0, 3], [0, 4],
      [5, 1], [5, 2], [5, 3], [5, 4],
      [1, 2], [2, 3], [3, 4], [4, 1]
    ];

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const scale = isSuccess ? 52 : 44 + Math.sin(angleY * 2) * 3;

      angleY += isSuccess ? 0.022 : 0.045;
      angleX = 0.3 + Math.sin(angleY * 0.7) * 0.15;

      const cosY = Math.cos(angleY), sinY = Math.sin(angleY);
      const cosX = Math.cos(angleX), sinX = Math.sin(angleX);

      const projected = vertices.map(([x, y, z]) => {
        const x1 = x * cosY + z * sinY;
        const z1 = -x * sinY + z * cosY;
        const y2 = y * cosX - z1 * sinX;
        const z2 = y * sinX + z1 * cosX;
        const dist = 3.2;
        const pScale = scale / (dist - z2 * 0.35);
        return [cx + x1 * pScale, cy - y2 * pScale, z2];
      });

      // Dibujar Aristas de la Malla 3D
      ctx.lineWidth = 1.6;
      edges.forEach(([i, j]) => {
        const p1 = projected[i];
        const p2 = projected[j];
        const alpha = isSuccess ? 0.85 : 0.45 + (progress / 200);
        ctx.strokeStyle = isSuccess ? color : '#FF5C64';
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
        ctx.stroke();
      });

      // Dibujar Nodos / Vértices
      projected.forEach(([px, py]) => {
        ctx.fillStyle = isSuccess ? '#F8FAFC' : '#FBBF24';
        ctx.globalAlpha = 0.95;
        ctx.beginPath();
        ctx.arc(px, py, isSuccess ? 3 : 2.5, 0, Math.PI * 2);
        ctx.fill();
      });

      // Efecto láser de escaneo durante la generación activa
      if (!isSuccess) {
        const scanY = cy + Math.sin(angleY * 3) * (canvas.height * 0.36);
        ctx.strokeStyle = '#FF5C64';
        ctx.lineWidth = 1.2;
        ctx.globalAlpha = 0.6;
        ctx.beginPath();
        ctx.moveTo(cx - 70, scanY);
        ctx.lineTo(cx + 70, scanY);
        ctx.stroke();
      }

      ctx.globalAlpha = 1.0;
    };

    return animateCanvas(canvas, render, !isSuccess);
  }, [progress, isSuccess, color]);

  return (
    <canvas 
      ref={canvasRef} 
      width={240} 
      height={170} 
      className="w-full h-full object-contain pointer-events-none"
    />
  );
};

interface OperationsLogProps {
  tools: ToolCall[];
  isRunning?: boolean;
  defaultExpanded?: boolean;
  darkMode?: boolean;
}

/**
 * Bloques del registro de operaciones del chat:
 * - Iconos y verbos en español exactos (›_ Comando, ◔ Lee, ✎ Escribe, ✎ Edita, ⌕ Busca, ✦ Skill, ◈ Subagente)
 * - Punto de estado (.dot.running / .dot.ok / .dot.error)
 * - Clic en cada herramienta para expandir input JSON y output (truncado a 6000 chars con "Ver todo")
 * - Soporte de tarjetas de subagente con temporizador en vivo
 */
export const OperationsLog: React.FC<OperationsLogProps> = ({
  tools,
  isRunning = false,
  defaultExpanded = false,
  darkMode = true
}) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [expandedToolIds, setExpandedToolIds] = useState<Record<string, boolean>>({});
  const [showFullOutputIds, setShowFullOutputIds] = useState<Record<string, boolean>>({});
  const [elapsedSecs, setElapsedSecs] = useState(0);

  useEffect(() => {
    if (!isRunning) return;
    const t0 = Date.now();
    const timer = setInterval(() => {
      setElapsedSecs(Math.floor((Date.now() - t0) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [isRunning]);

  const activeTool = [...tools].reverse().find(t => t.status === 'running') || tools[tools.length - 1];

  const getTramaToolMeta = (t: ToolCall): { icon: string; verb: string; detail: string } => {
    const rawName = t.name || '';
    const inp = t.input || {};
    if (rawName === 'Bash' || t.operation === 'exec' || rawName.includes('python')) {
      const cmd = inp.command || t.target || rawName;
      const desc = inp.description ? `${inp.description} · ${cmd}` : cmd;
      return { icon: '›_', verb: 'Comando', detail: String(desc) };
    }
    if (rawName === 'Read' || rawName === 'read_file' || rawName === 'read_asset' || t.operation === 'read') {
      return { icon: '◔', verb: 'Lee', detail: String(inp.file_path || inp.path || t.target || 'archivo') };
    }
    if (rawName === 'Write' || rawName === 'write_file' || t.operation === 'write') {
      return { icon: '✎', verb: 'Escribe', detail: String(inp.file_path || inp.path || t.target || 'archivo') };
    }
    if (rawName === 'Edit') {
      return { icon: '✎', verb: 'Edita', detail: String(inp.file_path || inp.path || t.target || 'archivo') };
    }
    if (rawName === 'Grep' || t.operation === 'search') {
      const pat = inp.pattern || t.target || '';
      const where = inp.path ? `${pat} en ${inp.path}` : pat;
      return { icon: '⌕', verb: 'Busca', detail: String(where) };
    }
    if (rawName === 'Glob') {
      return { icon: '⌕', verb: 'Archivos', detail: String(inp.pattern || t.target || '') };
    }
    if (rawName === 'WebSearch') {
      return { icon: '◍', verb: 'Busca en la web', detail: String(inp.query || t.target || '') };
    }
    if (rawName === 'WebFetch') {
      return { icon: '◍', verb: 'Lee la web', detail: String(inp.url || t.target || '') };
    }
    if (rawName === 'Skill') {
      return { icon: '✦', verb: 'Skill', detail: String(inp.skill || t.target || '') };
    }
    if (rawName === 'Agent' || rawName === 'Task' || rawName === 'antigravity' || t.operation === 'ai' || t.subagent) {
      return { icon: '◈', verb: 'Subagente', detail: String(inp.description || t.subagent?.titulo || t.target || 'Agente') };
    }
    if (rawName === 'Monitor') {
      return { icon: '◉', verb: 'Vigila', detail: String(inp.description || inp.command || t.target || '') };
    }
    if (rawName === 'ScheduleWakeup') {
      return { icon: '◷', verb: 'Vuelve en', detail: `${Math.round((inp.delaySeconds || 0) / 60)}m · ${inp.reason || ''}` };
    }
    return { icon: '⚙', verb: rawName.replace(/^mcp__/, '').replace(/__/g, ' · '), detail: String(t.target || '') };
  };

  if (!tools || tools.length === 0) {
    if (!isRunning) return null;
    return (
      <div className={`flex items-center justify-between gap-2 text-[12px] py-0.5 select-none ${darkMode ? 'text-[#E4E4E7]' : 'text-[#18181B]'}`}>
        <div className="flex items-center space-x-2 min-w-0">
          <span className="w-1.5 h-1.5 rounded-full bg-[#DC2E38] animate-pulse flex-shrink-0" />
          <span className="truncate">Trabajando...</span>
        </div>
        {elapsedSecs > 0 && (
          <span className="text-[11px] font-mono tabular-nums text-[#787882] flex-shrink-0">
            {elapsedSecs}s
          </span>
        )}
      </div>
    );
  }

  const activeMeta = activeTool ? getTramaToolMeta(activeTool) : null;

  return (
    <div className="py-0.5 select-none text-[12px]">
      {/* Cabecera colapsable minimalista: › Trabajó · N pasos / punto Tally en curso */}
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        className={`flex items-center justify-between cursor-pointer transition-colors py-0.5 group ${
          isRunning
            ? (darkMode ? 'text-[#E4E4E7]' : 'text-[#18181B]')
            : (darkMode ? 'text-[#787882] hover:text-[#D4D4D8]' : 'text-[#6B6B74] hover:text-[#18181B]')
        }`}
      >
        <div className="flex items-center space-x-2 min-w-0">
          {isRunning ? (
            <span className="w-1.5 h-1.5 rounded-full bg-[#DC2E38] animate-pulse flex-shrink-0" />
          ) : (
            <span className="font-semibold flex-shrink-0">
              {isExpanded ? '▾' : '›'}
            </span>
          )}

          {isRunning ? (
            <span className="truncate">
              {tools.length} {tools.length === 1 ? 'paso' : 'pasos'} · {activeMeta ? `${activeMeta.verb} ${activeMeta.detail}` : 'Trabajando'}
            </span>
          ) : (
            <span className="truncate">
              Trabajó · {tools.length} {tools.length === 1 ? 'paso' : 'pasos'}
            </span>
          )}
        </div>

        {isRunning && elapsedSecs > 0 && (
          <span className="text-[11px] font-mono tabular-nums text-[#787882] flex-shrink-0 ml-2">
            {elapsedSecs}s
          </span>
        )}
      </div>

      {/* Lista desplegable de herramientas y subagentes */}
      {isExpanded && (
        <div className={`mt-1.5 pl-3 space-y-1 text-[11px] font-mono animate-fadeIn border-l ${
          darkMode ? 'text-[#A1A1AA] border-[#27272D]' : 'text-[#575760] border-[#D6D2CB]'
        }`}>
          {tools.map((t) => {
            const isRun = t.status === 'running';
            const isErr = t.status === 'failed';
            const meta = getTramaToolMeta(t);
            const isToolOpen = Boolean(expandedToolIds[t.id]);
            const showFullOut = Boolean(showFullOutputIds[t.id]);
            const rawOut = t.output || '';
            const truncatedOut = rawOut.length > 6000 && !showFullOut ? `${rawOut.slice(0, 6000)}\n…` : rawOut;

            return (
              <div key={t.id} className="space-y-1">
                <div
                  onClick={() => setExpandedToolIds(prev => ({ ...prev, [t.id]: !prev[t.id] }))}
                  className={`flex items-center space-x-2 py-0.5 px-1.5 rounded-lg cursor-pointer transition-colors ${
                    darkMode ? 'hover:bg-[#18181C]' : 'hover:bg-[#E6E2DC]/60'
                  }`}
                >
                  {/* Punto de estado */}
                  <span
                    className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                      isRun
                        ? 'bg-[#DC2E38] animate-pulse'
                        : isErr
                          ? 'bg-red-400'
                          : 'bg-emerald-400/80'
                    }`}
                  />
                  {/* Icono y verbo en español */}
                  <span className={`flex-shrink-0 font-semibold ${darkMode ? 'text-[#D4D4D8]' : 'text-[#27272A]'}`}>
                    {meta.icon} {meta.verb}
                  </span>
                  {/* Detalle principal (comando, ruta, patrón) */}
                  <span className={`truncate flex-1 ${isRun ? (darkMode ? 'text-[#F4F4F5] font-semibold' : 'text-[#141417] font-semibold') : 'text-[#787882]'}`}>
                    {meta.detail}
                  </span>
                  {/* Si es subagente, mostrar chip de estado */}
                  {t.subagent && (
                    <span className={`text-[11px] px-1.5 py-0.2 rounded border ${
                      isRun
                        ? 'text-[#FF4D56] border-[#DC2E38]/40'
                        : 'text-emerald-400 border-emerald-500/30'
                    }`}>
                      {isRun ? 'Trabajando' : 'Listo'}
                    </span>
                  )}
                  <span className="text-[11px] text-[#787882] flex-shrink-0">
                    {isToolOpen ? '▾' : '▸'}
                  </span>
                </div>

                {/* Imágenes producidas por el paso (siempre visibles, sin expandir) */}
                {t.images && t.images.length > 0 && (
                  <div className="ml-4 flex flex-wrap gap-2 py-1">
                    {t.images.map((src, i) => (
                      <a key={i} href={src} target="_blank" rel="noreferrer" className={`block rounded-lg overflow-hidden border transition-colors ${
                        darkMode ? 'border-[#27272D] bg-[#16161A] hover:border-[#DC2E38]/60' : 'border-[#D6D2CB] bg-[#F5F3EF] hover:border-[#DC2E38]/60'
                      }`}>
                        <img src={src} alt={`Resultado ${i + 1}`} className="w-24 h-24 object-contain" />
                      </a>
                    ))}
                  </div>
                )}

                {/* Cuerpo expandido de la herramienta (JSON input + output truncado a 6000 chars) */}
                {isToolOpen && (
                  <div className={`ml-4 p-2 rounded-xl border space-y-1.5 text-[11px] overflow-x-auto ${
                    darkMode ? 'bg-[#16161A] border-[#27272D] text-[#D4D4D8]' : 'bg-[#F5F3EF] border-[#D6D2CB] text-[#27272A]'
                  }`}>
                    {t.input && Object.keys(t.input).length > 0 && (
                      <div>
                        <span className="text-[#787882] block mb-0.5 text-[11px]">Entrada</span>
                        <pre className="whitespace-pre-wrap break-all max-h-40 overflow-y-auto">
                          {JSON.stringify(t.input, null, 2)}
                        </pre>
                      </div>
                    )}
                    {rawOut && (
                      <div>
                        <span className="text-[#787882] block mb-0.5 text-[11px]">Salida</span>
                        <pre className={`whitespace-pre-wrap break-all max-h-48 overflow-y-auto ${darkMode ? 'text-emerald-300/90' : 'text-emerald-700'}`}>
                          {truncatedOut}
                        </pre>
                        {rawOut.length > 6000 && !showFullOut && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setShowFullOutputIds(prev => ({ ...prev, [t.id]: true }));
                            }}
                            className="mt-1 text-[11px] text-[#DC2E38] hover:underline"
                          >
                            Ver todo ({rawOut.length} caracteres)
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface StudioDirectorProps {
  darkMode: boolean;
  project: VideoProject;
  setProject: React.Dispatch<React.SetStateAction<VideoProject>>;
  onSendMessage: (text: string, options?: { model?: string; capacity?: string; attachments?: string[] }) => void;
  onSteerMessage?: (text: string) => void;
  onStopGeneration?: () => void;
  onTriggerRender: () => void;
  onStartPipeline?: (voice?: string, opts?: { resume?: boolean }) => void;
  onSynthesizeVoice?: (
    voice?: string,
    fromOptionClick?: boolean,
    styleInstructions?: string,
    speed?: number,
    forceRegen?: boolean,
    voiceOpts?: {
      provider?: 'ai-studio' | 'elevenlabs' | 'voicestudio';
      voiceId?: string;
      modelId?: string;
      autoEmociones?: boolean;
      customText?: string;
      stability?: number;
      similarityBoost?: number;
      style?: number;
    }
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  isGenerating: boolean;
  liveTools?: ToolCall[];
  liveThinking?: string;
  selectedModel?: string;
  setSelectedModel?: (m: string) => void;
  isMonitorOpen?: boolean;
  setIsMonitorOpen?: (open: boolean) => void;
  onAdd3DModel?: (model: Model3DItem) => void;
  onNavigateTo3D?: () => void;
  onOpenCreadorSettings?: () => void;
  onOpenVozSettings?: () => void;
  onOpenTallerEstilos?: () => void;
  onOpenTallerEstilosConSesion?: (sessionId: string) => void;
}

export const StudioDirector: React.FC<StudioDirectorProps> = ({
  darkMode,
  project,
  setProject,
  onSendMessage,
  onSteerMessage,
  onStopGeneration,
  onTriggerRender,
  onStartPipeline,
  onSynthesizeVoice,
  isGenerating,
  liveTools = [],
  liveThinking = '',
  selectedModel = 'gemini-3.8-flash',
  setSelectedModel,
  onAdd3DModel,
  onNavigateTo3D,
  onOpenCreadorSettings,
  onOpenVozSettings,
  onOpenTallerEstilos,
  onOpenTallerEstilosConSesion
}) => {
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [expandedThinking, setExpandedThinking] = useState<Record<string, boolean>>({});
  const [aiSpeed, setAiSpeed] = useState<AISpeed>('fast');
  const [activeAiMenu, setActiveAiMenu] = useState<'input' | 'chat-header' | 'stage-header' | null>(null);
  const [hoveredModelId, setHoveredModelId] = useState<string | null>(null);
  const [gruposAbiertos, setGruposAbiertos] = useState<Record<string, boolean>>({});
  const [aiCapacity, setAiCapacity] = useState<string>('medium');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadMediaError, setUploadMediaError] = useState<string | null>(null);
  const [analisisRef, setAnalisisRef] = useState<{
    cargando: boolean;
    necesitaInstalar?: boolean;
    instalando?: boolean;
    error?: string;
    videoPath?: string;
    resultado?: { hash: string; outDir: string; videoPath: string; tieneReporteHtml: boolean; resumen: string };
  } | null>(null);

  const analizarVideoReferenciaChat = async (videoPath: string) => {
    setAnalisisRef({ cargando: true, videoPath });
    try {
      const res = await fetch('http://localhost:4949/api/analisis-video/analizar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoPath })
      });
      const data = await res.json();
      if (res.status === 412) {
        setAnalisisRef({ cargando: false, necesitaInstalar: true, videoPath, error: data.error });
        return;
      }
      if (!data?.success) throw new Error(data?.error || 'No se pudo analizar el video.');
      setAnalisisRef({
        cargando: false,
        videoPath,
        resultado: {
          hash: data.hash,
          outDir: data.outDir,
          videoPath: data.videoPath,
          tieneReporteHtml: Boolean(data.tieneReporteHtml),
          resumen: data.resumen || data.videoMdTexto || ''
        }
      });
    } catch (err: any) {
      setAnalisisRef({ cargando: false, videoPath, error: err?.message || 'Error analizando referencia.' });
    }
  };

  const instalarReaVideoDesdeChat = async () => {
    const videoPath = analisisRef?.videoPath;
    setAnalisisRef((prev) => ({ ...(prev || { cargando: false }), instalando: true, error: undefined }));
    try {
      await fetch('http://localhost:4949/api/piezas/reaVideo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      });
      for (let i = 0; i < 180; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const st = await (await fetch('http://localhost:4949/api/piezas/reaVideo')).json();
        if (st?.estado?.listo) {
          if (videoPath) await analizarVideoReferenciaChat(videoPath);
          else setAnalisisRef(null);
          return;
        }
        if (st?.instalacion && !st.instalacion.activa && st.instalacion.error) {
          throw new Error(st.instalacion.error);
        }
      }
      throw new Error('La instalación tardó demasiado. Puedes continuarla en Opciones.');
    } catch (err: any) {
      setAnalisisRef((prev) => ({ ...(prev || { cargando: false }), instalando: false, error: err?.message }));
    }
  };

  const guardarAnalisisComoEstilo = async () => {
    if (!analisisRef?.resultado) return;
    try {
      const res = await fetch('http://localhost:4949/api/laboratorio/estilos/desde-analisis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outDir: analisisRef.resultado.outDir,
          videoPath: analisisRef.resultado.videoPath,
          titulo: `Estilo desde ${project.titulo || 'referencia'}`
        })
      });
      const data = await res.json();
      if (!data?.success || !data?.sesion?.id) throw new Error(data?.error || 'No se pudo abrir en Laboratorio.');
      onOpenTallerEstilosConSesion?.(data.sesion.id);
    } catch (err: any) {
      setAnalisisRef((prev) => (prev ? { ...prev, error: err?.message } : prev));
    }
  };
  const [zoomedCroquis, setZoomedCroquis] = useState<CroquisLightboxData | null>(null);
  const aiDropdownRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOpenUpload = () => fileInputRef.current?.click();
    window.addEventListener('trama_open_media_upload', onOpenUpload);
    return () => window.removeEventListener('trama_open_media_upload', onOpenUpload);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [project.messages?.length, isGenerating]);

  // Sección activa para el área principal de trabajo
  const activeSection: StageFase = project.seccionActiva || project.etapaActual || 'idea';
  const handleSelectSection = (s: StageFase) => {
    setProject(prev => ({ ...prev, seccionActiva: s }));
  };

  const sectionTitles: Record<StageFase, string> = {
    idea: 'Etapa 1 · Idea',
    guion: 'Etapa 2 · Guion',
    voz: 'Etapa 3 · Voces',
    video: 'Etapa 4 · Video',
    entrega: 'Etapa 5 · Entrega'
  };

  // Ancho y Estado Colapsable del Chat Director
  const [chatWidth, setChatWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('trama_chat_width');
      return saved ? parseInt(saved, 10) : 420;
    } catch {
      return 420;
    }
  });
  const [isChatCollapsed, setIsChatCollapsed] = useState<boolean>(false);
  const [isDraggingDivider, setIsDraggingDivider] = useState<boolean>(false);

  useEffect(() => {
    if (!isDraggingDivider) return;
    const handleMouseMove = (e: MouseEvent) => {
      const newWidth = window.innerWidth - e.clientX;
      if (newWidth >= 300 && newWidth <= 720) {
        setChatWidth(newWidth);
        try { localStorage.setItem('trama_chat_width', newWidth.toString()); } catch {}
      }
    };
    const handleMouseUp = () => setIsDraggingDivider(false);
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDraggingDivider]);

  // Estado y Configuración de Tripo 3D AI
  const [tripoConfig, setTripoConfig] = useState<TripoConfig>(() => {
    const saved = localStorage.getItem('trama_tripo_config');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return {
      enabled: false,
      apiKey: '',
      modelVersion: 'v3.1-20260211',
      format: 'glb',
      pbr: true,
      textureResolution: 2048,
      faceLimit: 30000
    };
  });

  const [tripoDropdownOpen, setTripoDropdownOpen] = useState(false);
  const [tripoPrompt, setTripoPrompt] = useState('');
  const [tripoGenerationType, setTripoGenerationType] = useState<'text' | 'image'>('text');
  const [tripoModeActive, setTripoModeActive] = useState(false);
  const [tripoWebConectado, setTripoWebConectado] = useState(false);
  const [tripoWebTokens, setTripoWebTokens] = useState<number>(0);
  const tripoDropdownRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Escuchar actualizaciones de Tripo y verificar estado web
  useEffect(() => {
    if (!FEATURE_FLAGS.tripoAi) return;
    const consultarTripoWeb = () => {
      fetch('http://localhost:4949/api/tripo-web/estado')
        .then(r => r.json())
        .then(d => {
          if (d?.cuenta?.conectado) {
            setTripoWebConectado(true);
            setTripoWebTokens(d.cuenta.tokens || 0);
          } else {
            setTripoWebConectado(false);
          }
        })
        .catch(() => {});
    };
    consultarTripoWeb();

    const handleTripoUpdate = (e: any) => {
      if (e.detail) setTripoConfig(e.detail);
      consultarTripoWeb();
    };
    window.addEventListener('trama_tripo_updated', handleTripoUpdate);
    return () => window.removeEventListener('trama_tripo_updated', handleTripoUpdate);
  }, []);

  // Cierra los dropdowns al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-ai-selector="true"]')) {
        setActiveAiMenu(null);
        setHoveredModelId(null);
      }
      if (tripoDropdownRef.current && !tripoDropdownRef.current.contains(e.target as Node)) {
        setTripoDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const styles: { id: VideoStyleId; title: string; desc: string; tag: string; icon: any }[] = [
    { 
      id: 'explicativo-3d', 
      title: '3D Explicativo', 
      desc: 'Modelos interactivos orbitales con estética premium y luz rasante.',
      tag: 'HyperFrames 3D',
      icon: Box
    },
    {
      id: 'tutorial-web',
      title: 'Tutorial Web',
      desc: 'Cómo usar o cómo funciona una web: la IA maneja Chrome, graba la pantalla y cada clic cae en la palabra que lo nombra.',
      tag: 'Screencast · hasta 15 min',
      icon: MousePointerClick
    },
    {
      id: 'motion-flujo',
      title: 'Flujo · Motion graphics',
      desc: 'Nada se queda quieto y las escenas se transforman una en otra: texto cinético, contadores, interfaces, recursos reales de internet y tu personaje, animado.',
      tag: 'Motion graphics · sin cortes',
      icon: Waves
    },
    {
      id: 'cartoon-3d',
      title: 'Cartoon 3D · Historias animadas',
      desc: 'Una historia real contada con personajes 2D con tinta en un mundo 3D pintado: lente desenfocada, cámaras que se deslizan, banda y efectos propios. Dura lo que elijas.',
      tag: 'three.js · personajes 2D en 3D',
      icon: Clapperboard
    },
    {
      id: 'video-propio',
      title: 'Video Propio · Cámara Real',
      desc: 'Croquis B/N y guía para grabarte tú (clonando virales si Modo Creador está ON), o sube directo tu video para limpiar voz a estudio pro y editarlo.',
      tag: 'Cámara Real · Voz Estudio',
      icon: Video
    },
    {
      id: 'libre',
      title: 'Libre · IA Autónoma',
      desc: 'Sin skills ni pasos fijos: la IA que elijas (Gemini, Claude o Codex) diseña, produce y verifica el video completo con un prompt maestro. TRAMA actúa solo como intermediario.',
      tag: 'IA directa · Sin skills',
      icon: Wand2
    }
  ];

  // Estado en vivo de ElevenLabs (cuota de tokens y voces personalizadas/guardadas)
  const [elevenEstado, setElevenEstado] = useState<ElevenLabsStatus | null>(null);
  const [voiceStudioEstado, setVoiceStudioEstado] = useState<VoiceStudioStatus | null>(null);
  const [aiStudioVoces, setAiStudioVoces] = useState<AIStudioVoiceItem[]>([]);
  const [aiStudioConectado, setAiStudioConectado] = useState<boolean>(false);

  const cargarVoiceStudio = async (refrescar = false) => {
    try {
      const r = await fetch(`http://localhost:4949/api/voicestudio/estado${refrescar ? '?refrescar=1' : ''}`);
      const d = await r.json();
      if (d && typeof d === 'object') setVoiceStudioEstado(d);
    } catch {}
  };

  useEffect(() => {
    const cargarEleven = () => {
      fetch('http://localhost:4949/api/elevenlabs/estado')
        .then((r) => r.json())
        .then((d) => { if (d && typeof d === 'object') setElevenEstado(d); })
        .catch(() => {});
    };
    const cargarAiStudio = () => {
      fetch('http://localhost:4949/api/voz')
        .then((r) => r.json())
        .then((d) => {
          if (d && typeof d === 'object') {
            setAiStudioConectado(Boolean(d.cuenta || d.tieneApiKey));
            if (Array.isArray(d.voces)) setAiStudioVoces(d.voces);
          }
        })
        .catch(() => {});
    };
    cargarEleven();
    cargarVoiceStudio(false);
    cargarAiStudio();

    const onUpdatedEl = (e: any) => {
      if (e?.detail && typeof e.detail === 'object') setElevenEstado(e.detail);
      else cargarEleven();
    };
    const onUpdatedVs = (e: any) => {
      if (e?.detail && typeof e.detail === 'object') setVoiceStudioEstado(e.detail);
      else cargarVoiceStudio(true);
    };
    window.addEventListener('trama_elevenlabs_updated', onUpdatedEl);
    window.addEventListener('trama_voicestudio_updated', onUpdatedVs);
    window.addEventListener('trama_voz_updated', cargarAiStudio);
    return () => {
      window.removeEventListener('trama_elevenlabs_updated', onUpdatedEl);
      window.removeEventListener('trama_voicestudio_updated', onUpdatedVs);
      window.removeEventListener('trama_voz_updated', cargarAiStudio);
    };
  }, []);

  // Estado en vivo del Modo Creador (nicho, cuenta de TikTok, tendencias y alertas de fatiga).
  const [creadorEstado, setCreadorEstado] = useState<CreadorEstadoPublico | null>(null);
  const [generandoEjemploVoz, setGenerandoEjemploVoz] = useState(false);
  const [errorEjemploVoz, setErrorEjemploVoz] = useState<string | null>(null);

  const handleToggleEjemploVoz = () => {
    setErrorEjemploVoz(null);
    setProject((prev) => ({ ...prev, videoPropioEjemploVoz: !prev.videoPropioEjemploVoz }));
  };

  const handleGenerarEjemploVoz = async () => {
    if (generandoEjemploVoz) return;
    setGenerandoEjemploVoz(true);
    setErrorEjemploVoz(null);
    try {
      const res = await fetch('http://localhost:4949/api/video-propio/generar-ejemplo-voz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.id,
          researchPath: project.researchPath || undefined,
          voiceProvider: project.vozModo || 'ai-studio',
          selectedVoice: project.vozSeleccionada || 'Charon',
          elevenLabsVoiceId: project.elevenLabsVoiceId || '',
          elevenLabsModel: project.elevenLabsModel || '',
          voiceStudioVoiceId: project.voiceStudioVoiceId || '',
          speed: 1.0,
          forzar: true
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.croquis) {
        throw new Error(data?.error || 'No se pudo generar el ejemplo de voz por escena.');
      }
      const cr = data.croquis;
      const porNum = new Map<number, any>();
      (cr.escenas || []).forEach((e: any) => porNum.set(Number(e.numero), e));
      setProject((prev) => ({
        ...prev,
        videoPropioEjemploVoz: true,
        videoPropio: {
          ...(prev.videoPropio || { fase: 'esperando_grabacion' }),
          titulo: cr.titulo || prev.videoPropio?.titulo,
          storyboardUrl: cr.storyboardUrl || prev.videoPropio?.storyboardUrl,
          storyboardPath: cr.storyboardPath || prev.videoPropio?.storyboardPath,
          audioEjemploCompletoUrl: cr.audioEjemploCompletoUrl,
          audioEjemploCompletoPath: cr.audioEjemploCompletoPath,
          audioEjemploMeta: cr.audioEjemploMeta || null,
          croquis: cr.escenas || prev.videoPropio?.croquis
        },
        guionData: prev.guionData
          ? {
              ...prev.guionData,
              escenas: prev.guionData.escenas.map((esc) => {
                const match = porNum.get(Number(esc.numero));
                if (!match) return esc;
                return {
                  ...esc,
                  audioEjemploUrl: match.audioEjemploUrl || esc.audioEjemploUrl,
                  audioEjemploPath: match.audioEjemploPath || esc.audioEjemploPath,
                  audioEjemploDuracionSeg: match.audioEjemploDuracionSeg ?? esc.audioEjemploDuracionSeg,
                  emocion: match.emocion || esc.emocion
                };
              })
            }
          : prev.guionData
      }));
    } catch (err: any) {
      setErrorEjemploVoz(err?.message || 'Error al generar el ejemplo de voz.');
    } finally {
      setGenerandoEjemploVoz(false);
    }
  };
  useEffect(() => {
    const cargarCreador = () => {
      fetch('http://localhost:4949/api/creador/config')
        .then((r) => r.json())
        .then((d) => { if (d?.success) setCreadorEstado(d); })
        .catch(() => {});
    };
    cargarCreador();
    const onUpdated = (e: any) => {
      if (e?.detail) setCreadorEstado(e.detail);
      else cargarCreador();
    };
    window.addEventListener('trama_creador_updated', onUpdated);
    return () => window.removeEventListener('trama_creador_updated', onUpdated);
  }, []);

  const toggleModoCreador = () => {
    setProject((prev) => {
      const next = !prev.modoCreador;
      return {
        ...prev,
        modoCreador: next,
        ...(next && !prev.guionData && !prev.videoGenerado ? { creadorRecomendacionAprobada: false } : {})
      };
    });
  };

  // Estilos visuales propios del usuario (creados con la IA y guardados en el espacio de trabajo).
  const [estilosPropios, setEstilosPropios] = useState<EstiloPropio[]>([]);
  const [creadorEstilo, setCreadorEstilo] = useState<{ estilo: EstiloPropio | null } | null>(null);
  const [estilosUsuario, setEstilosUsuario] = useState<Array<{ id: string; nombre: string; descripcion: string; motorBase: string; containsCode?: boolean; etapas?: { nombre: string; fase: string; secciones?: { nombre: string; tipo?: string }[] }[] }>>([]);
  const [importError, setImportError] = useState('');
  const importStyleRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    fetch('http://localhost:4949/api/estilos-propios').then((r) => r.json()).then((d) => { if (d.success) setEstilosPropios(d.estilos || []); }).catch(() => {});
    fetch('http://localhost:4949/api/estilos-usuario').then((r) => r.json()).then((d) => { if (d.success) setEstilosUsuario(d.estilos || []); }).catch(() => {});
  }, []);
  // Keep the title bar in step with the published style when it changes after the project picked it.
  useEffect(() => {
    const actual = estilosUsuario.find((e) => e.id === project.estiloUsuarioId);
    if (actual?.etapas && JSON.stringify(actual.etapas) !== JSON.stringify(project.etapasEstilo)) {
      setProject((prev) => ({ ...prev, etapasEstilo: actual.etapas }));
    }
  }, [estilosUsuario, project.estiloUsuarioId]);
  const motorBaseAEstilo = (motorBase: string): VideoStyleId => {
    const mapa: Record<string, VideoStyleId> = {
      flujo: 'motion-flujo', 'cartoon-3d': 'cartoon-3d', explicativo: 'explicativo-3d',
      documental: 'documental-ev1', 'el-diff': 'el-diff', 'reel-collage': 'reel-collage',
      'tutorial-web': 'tutorial-web', 'video-propio': 'video-propio', personalizado: 'libre'
    };
    return mapa[motorBase] || 'motion-flujo';
  };
  const usarEstiloUsuario = (e: { id: string; motorBase: string; etapas?: VideoProject['etapasEstilo'] }) => setProject((prev) => {
    const estiloId = motorBaseAEstilo(e.motorBase);
    const actual = prev.duracionObjetivo || prev.duracionSegundos;
    const duracion = estiloId === 'motion-flujo' && actual > 180 ? 45 : actual;
    return { ...prev, estilo: estiloId, estiloPropioId: undefined, estiloUsuarioId: e.id, etapasEstilo: e.etapas, duracionObjetivo: duracion, duracionSegundos: duracion, palabras: Math.round(duracion * palabrasPorSegundo(estiloId)) };
  });
  const importarPaqueteEstilo = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    setImportError('');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const archivoBase64 = btoa(bin);
      const insp = await fetch('http://localhost:4949/api/estilos-usuario/inspeccionar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ archivoBase64 })
      }).then((r) => r.json());
      if (!insp.success) throw new Error(insp.error || 'Paquete inválido');
      let aceptarCodigo = false;
      if (insp.containsCode) {
        aceptarCodigo = window.confirm(`El estilo «${insp.manifest.nombre}» contiene código o plantillas ejecutables.\n\n¿Confías en su origen y deseas importarlo?`);
        if (!aceptarCodigo) return;
      }
      const imp = await fetch('http://localhost:4949/api/estilos-usuario/importar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ archivoBase64, aceptarCodigo, sobrescribir: true })
      }).then((r) => r.json());
      if (!imp.success) throw new Error(imp.error || 'No se pudo importar');
      setEstilosUsuario(imp.estilos || []);
    } catch (err: any) {
      setImportError(err.message || 'Error al importar estilo');
    }
  };
  const actualizarEstiloPropio = (e: EstiloPropio) => setEstilosPropios((lista) => [e, ...lista.filter((x) => x.id !== e.id)]);
  const usarEstiloPropio = (e: EstiloPropio) => setProject((prev) => {
    const actual = prev.duracionObjetivo || prev.duracionSegundos;
    const duracion = actual > 180 ? 45 : actual;
    return { ...prev, estilo: 'motion-flujo', estiloPropioId: e.id, estiloUsuarioId: undefined, duracionObjetivo: duracion, duracionSegundos: duracion, palabras: Math.round(duracion * palabrasPorSegundo('motion-flujo')) };
  });

  // Palabras por segundo de la locución: un tutorial va más pausado que un explicativo.
  const palabrasPorSegundo = (estilo: VideoStyleId) => estilo === 'tutorial-web' ? 2.35 : estilo === 'motion-flujo' ? 2.75 : estilo === 'cartoon-3d' ? 3.0 : estilo === 'video-propio' ? 2.6 : estilo === 'libre' ? 2.8 : 3.7;
  const DURACIONES = [30, 60, 90, 120, 180, 300, 480, 600, 720, 900];
  const etiquetaDuracion = (secs: number) => secs < 120 ? `${secs}s` : `${secs / 60} min`;
  // La que eligió el usuario, no la que estimó el guion o midió la voz.
  const duracionElegida = project.duracionObjetivo || project.duracionSegundos;

  const handleSend = (textToSend?: string) => {
    const text = textToSend || inputText;
    const currentAttachments = [...(project.imagenesAdjuntas || [])];
    if (!text.trim() && currentAttachments.length === 0) return;

    // Si hay un turno activo en curso, enviar en mitad del turno (Steer estilo TRAMA)
    if (isGenerating && onSteerMessage && text.trim()) {
      onSteerMessage(text.trim());
      setInputText('');
      return;
    }

    const isTripoEnabled = FEATURE_FLAGS.tripoAi && (tripoConfig.enabled || tripoWebConectado);
    if (tripoModeActive && isTripoEnabled) {
      handleGenerateTripo3D(text);
      setInputText('');
      setProject(prev => ({ ...prev, imagenesAdjuntas: [] }));
      return;
    }

    onSendMessage(text, { 
      model: selectedModel, 
      capacity: aiCapacity,
      attachments: currentAttachments 
    });
    setInputText('');
    setProject(prev => ({ ...prev, imagenesAdjuntas: [] }));
  };

  const handleRetry = (failedMsg?: ChatMessage) => {
    if (isGenerating) return;

    const id = failedMsg?.id || '';
    const etapa = project.etapaActual;
    const seccion = project.seccionActiva;
    // El mensaje que falló dice dónde estaba; si no lo dice, la etapa actual. Nunca se rehace el guion
    // si ya hay voz o video: se retoma desde donde se quedó.
    const idVoz = /voz/.test(id);
    const idChat = /^msg_err_/.test(id);
    const esVideo = /^(video_|t_video|pipeline)/.test(id) || (!idVoz && !idChat &&
      (etapa === 'video' || etapa === 'entrega' || seccion === 'video' || seccion === 'entrega'));
    const esVoz = !esVideo && !idChat && (idVoz || etapa === 'voz' || seccion === 'voz' ||
      (!id && /voz|locuci[oó]n|sinteti/i.test(failedMsg?.text || '')));

    // 1. Video / montaje / entrega: retoma desde el render si la composición ya quedó preparada.
    if (esVideo && onStartPipeline) {
      onStartPipeline(project.vozSeleccionada, { resume: true });
      return;
    }

    // 2. Voz:
    if (esVoz && onSynthesizeVoice) {
      onSynthesizeVoice(project.vozSeleccionada, false, project.vozEstilo, project.vozVelocidad);
      return;
    }

    // 3. Fallo general de chat o IA, buscar el último prompt del usuario anterior al error:
    const allMsgs = project.messages || [];
    const failedIdx = failedMsg?.id ? allMsgs.findIndex(m => m.id === failedMsg.id) : -1;
    const searchPool = failedIdx > 0 ? allMsgs.slice(0, failedIdx) : allMsgs;
    const lastUserMsg = [...searchPool].reverse().find(m => m.sender === 'user' && !/^🔄?\s*reintentar(?:\s+generaci[oó]n)?$/i.test((m.text || '').trim()));
    if (lastUserMsg && (lastUserMsg.text || lastUserMsg.attachments?.length)) {
      onSendMessage(lastUserMsg.text || '', { 
        model: selectedModel, 
        capacity: aiCapacity,
        attachments: lastUserMsg.attachments 
      });
    } else {
      onSendMessage('Reintentar generación');
    }
  };

  const handleGenerateTripo3D = async (customPrompt?: string) => {
    const promptToUse = customPrompt || tripoPrompt || inputText;
    if (!promptToUse.trim()) return;

    const useNanoBanana = tripoConfig.useNanoBanana !== false;
    const taskId = `tripo_${Date.now()}`;
    const initialTaskData: TripoTaskData = {
      taskId,
      status: 'running',
      stage: useNanoBanana ? 'generating-image' : 'generating-3d',
      progress: 15,
      prompt: promptToUse,
      type: useNanoBanana ? 'image-to-model' : (tripoGenerationType === 'image' && project.imagenesAdjuntas.length > 0 ? 'image-to-model' : 'text-to-model')
    };

    const initialMsg: ChatMessage = {
      id: `msg_3d_${Date.now()}`,
      sender: 'agent',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      text: useNanoBanana
        ? `🎲 **Modelado 3D: Nano Banana + Tripo AI**\n\n1. Generando objeto de referencia fotorrealista con **Nano Banana** (Google Imagen 3)...\n2. Reconstruyendo malla volumétrica PBR con **Tripo 3D AI** (*"${promptToUse}"*)...`
        : `🎲 **Generador 3D Tripo Activado**\nIniciando modelado volumétrico procedural PBR a partir de: *"${promptToUse}"*...`,
      tripoTask: initialTaskData
    };

    setProject(prev => ({
      ...prev,
      messages: [...(prev.messages || []), initialMsg]
    }));

    setTripoDropdownOpen(false);

    try {
      let realTaskId = taskId;
      let nanoImgUrl: string | undefined = undefined;

      if (useNanoBanana) {
        // Flujo 1: Nano Banana genera primero la referencia en fondo gris neutro y la transmite a Tripo
        const nanoRes = await fetch('http://localhost:4949/api/tripo/pipeline-nanobanana', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subject: promptToUse,
            customPrompt: promptToUse,
            modelVersion: tripoConfig.modelVersion
          })
        });

        const nanoData = await nanoRes.json();
        if (!nanoData.success) {
          throw new Error(nanoData.error || 'Error en el pipeline Nano Banana + Tripo 3D.');
        }

        realTaskId = nanoData.taskId;
        nanoImgUrl = nanoData.nanoImageUrl;

        setProject(prev => ({
          ...prev,
          messages: (prev.messages || []).map(m => {
            if (m.id === initialMsg.id) {
              return {
                ...m,
                tripoTask: {
                  ...m.tripoTask!,
                  taskId: realTaskId,
                  nanoImageUrl: nanoImgUrl,
                  nanoPrompt: nanoData.nanoPrompt,
                  stage: 'generating-3d',
                  progress: 35
                }
              };
            }
            return m;
          })
        }));
      } else {
        // Flujo alternativo sin Nano Banana (text-to-model o imagen previa manual)
        const res = await fetch('http://localhost:4949/api/tripo/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: initialTaskData.type,
            prompt: promptToUse,
            imageBase64: tripoGenerationType === 'image' ? project.imagenesAdjuntas[0] : undefined,
            modelVersion: tripoConfig.modelVersion
          })
        });

        const data = await res.json();
        if (!data.success) {
          throw new Error(data.message || 'Error al iniciar generación con Tripo 3D.');
        }
        realTaskId = data.taskId;
      }

      let pollInterval = setInterval(async () => {
        try {
          const pollRes = await fetch(`http://localhost:4949/api/tripo/task/${realTaskId}`);
          const pollData = await pollRes.json();

          if (pollData.success && (pollData.task || pollData.status)) {
            const task = pollData.task || pollData;
            const progress = task.progress || 60;
            const isCompleted = task.status === 'success';

            setProject(prev => ({
              ...prev,
              messages: (prev.messages || []).map(m => {
                if (m.id === initialMsg.id) {
                  return {
                    ...m,
                    tripoTask: {
                      ...m.tripoTask!,
                      taskId: realTaskId,
                      nanoImageUrl: m.tripoTask?.nanoImageUrl || nanoImgUrl,
                      progress,
                      stage: isCompleted ? 'completed' : 'generating-3d',
                      status: isCompleted ? 'success' : task.status === 'failed' ? 'failed' : 'running',
                      modelUrl: task.output?.model || task.output?.pbr_model,
                      renderedFaces: task.output?.rendered_faces || task.output?.renderedFaces || 32400,
                      renderedVertices: task.output?.rendered_vertices || task.output?.renderedVertices || 21500,
                      localPath: pollData.localPath
                    }
                  };
                }
                return m;
              })
            }));

            if (isCompleted) {
              clearInterval(pollInterval);
              const glbFileName = pollData.fileName || `tripo_${realTaskId.substring(0, 8)}.glb`;
              const localPath = pollData.localPath || `/Volumes/Externo/TRAMA Studio Workspace/modelos-3d/${glbFileName}`;

              if (onAdd3DModel) {
                onAdd3DModel({
                  id: `m3d_${realTaskId}`,
                  nombre: `Tripo 3D: ${promptToUse.substring(0, 32)}`,
                  categoria: 'Tripo AI 3D',
                  formato: 'GLTF / GLB',
                  vertices: task.output?.rendered_vertices || task.output?.renderedVertices || 24500,
                  caras: task.output?.rendered_faces || task.output?.renderedFaces || 38200,
                  fecha: 'Hoy',
                  descripcion: `Modelo 3D volumétrico generado por Nano Banana + Tripo AI (${tripoConfig.modelVersion}) con PBR y texturas 2K.`,
                  colorPrimario: '#38BDF8',
                  geometria: 'glb-model',
                  glbPath: localPath,
                  thumbnailUrl: nanoImgUrl,
                  source: 'tripo',
                  codigoSnippet: `// Carga GLB en Remotion R3F:\nconst { scene } = useGLTF(staticFile('assets/${glbFileName}'));\nreturn <primitive object={scene} />;`
                });
              }
            } else if (task.status === 'failed') {
              clearInterval(pollInterval);
            }
          }
        } catch (pollErr) {
          console.error('Error polling Tripo:', pollErr);
        }
      }, 2500);

    } catch (err: any) {
      console.error('Error generando Tripo 3D:', err);
      setProject(prev => ({
        ...prev,
        messages: (prev.messages || []).map(m => {
          if (m.id === initialMsg.id) {
            return {
              ...m,
              text: `❌ **Error en Tripo 3D**: ${err.message}`,
              tripoTask: { ...m.tripoTask!, status: 'failed', stage: 'failed' }
            };
          }
          return m;
        })
      }));
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await adjuntarArchivos(Array.from(files));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Same path for the attach button and for files dragged onto the Director: videos and long audios are uploaded,
  // images and short audios go inline, anything else is attached as a document.
  const adjuntarArchivos = async (files: File[]) => {
    setUploadMediaError(null);
    for (const file of files) {
      const esVideo = file.type.startsWith('video/') || /\.(mp4|mov|m4v|mkv|avi)$/i.test(file.name);
      const esAudio = !esVideo && (file.type.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|opus|flac|aiff?|webm|amr)$/i.test(file.name));
      const subirAudioPorStream = esAudio && (project.estilo === 'video-propio' || file.size > 4 * 1024 * 1024);

      if (esVideo || subirAudioPorStream) {
        setUploadingMedia(true);
        try {
          const kind = esVideo ? 'video' : 'audio';
          const url = `http://localhost:4949/api/media/upload?projectId=${encodeURIComponent(project.id)}&fileName=${encodeURIComponent(file.name)}&kind=${kind}`;
          const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: file
          });
          const d = await resp.json();
          if (!resp.ok || !d?.success || !d.media?.path) {
            throw new Error(d?.error || `No se pudo subir el ${kind}.`);
          }
          const token = esVideo
            ? `video-path:${encodeURIComponent(d.media.path)}|${d.media.nombre}|${d.media.thumbUrl || ''}`
            : `audio-path:${encodeURIComponent(d.media.path)}|${d.media.nombre}|${d.media.mediaUrl || ''}`;
          setProject(prev => ({
            ...prev,
            imagenesAdjuntas: [...(prev.imagenesAdjuntas || []), token],
            videoPropio: {
              ...(prev.videoPropio || { fase: 'esperando_grabacion' }),
              grabaciones: [...(prev.videoPropio?.grabaciones || []), d.media]
            }
          }));
        } catch (err: any) {
          setUploadMediaError(err?.message || 'Error subiendo archivo multimedia.');
        } finally {
          setUploadingMedia(false);
        }
      } else if (file.type.startsWith('image/') || esAudio) {
        const reader = new FileReader();
        reader.onload = (uploadEvent) => {
          let res = uploadEvent.target?.result as string;
          // Algunos audios llegan sin tipo (p. ej. .m4a de WhatsApp): se marca como audio para que el servidor lo escuche.
          if (res && esAudio && !res.startsWith('data:audio/')) res = res.replace(/^data:[^;,]*/, `data:audio/${file.name.split('.').pop()?.toLowerCase() || 'mpeg'}`);
          if (res) {
            setProject(prev => ({
              ...prev,
              imagenesAdjuntas: [...(prev.imagenesAdjuntas || []), res]
            }));
          }
        };
        reader.readAsDataURL(file);
      } else {
        const docName = `doc:${file.name}`;
        setProject(prev => ({
          ...prev,
          imagenesAdjuntas: [...(prev.imagenesAdjuntas || []), docName]
        }));
      }
    }
  };

  // Drag and drop anywhere on the Director: a counter keeps the overlay steady while crossing child elements.
  const [arrastrandoArchivos, setArrastrandoArchivos] = useState(false);
  const profundidadArrastre = useRef(0);
  const traeArchivos = (e: React.DragEvent) => Array.from(e.dataTransfer?.types || []).includes('Files');
  const alEntrarArrastre = (e: React.DragEvent) => {
    if (!traeArchivos(e)) return;
    e.preventDefault();
    profundidadArrastre.current += 1;
    setArrastrandoArchivos(true);
  };
  const alArrastrarEncima = (e: React.DragEvent) => {
    if (!traeArchivos(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };
  const alSalirArrastre = (e: React.DragEvent) => {
    if (!traeArchivos(e)) return;
    profundidadArrastre.current = Math.max(0, profundidadArrastre.current - 1);
    if (profundidadArrastre.current === 0) setArrastrandoArchivos(false);
  };
  const alSoltarArchivos = (e: React.DragEvent) => {
    if (!traeArchivos(e)) return;
    e.preventDefault();
    profundidadArrastre.current = 0;
    setArrastrandoArchivos(false);
    const archivos = Array.from(e.dataTransfer.files || []);
    if (archivos.length) void adjuntarArchivos(archivos);
  };

  const removeImage = (index: number) => {
    const item = project.imagenesAdjuntas?.[index];
    let removedMediaPath: string | null = null;
    if (typeof item === 'string' && (item.startsWith('video-path:') || item.startsWith('audio-path:'))) {
      const prefix = item.startsWith('video-path:') ? 'video-path:' : 'audio-path:';
      const encoded = item.slice(prefix.length).split('|')[0];
      try { removedMediaPath = decodeURIComponent(encoded); } catch { removedMediaPath = encoded; }
    }
    setProject(prev => ({
      ...prev,
      imagenesAdjuntas: (prev.imagenesAdjuntas || []).filter((_, i) => i !== index),
      ...(removedMediaPath && prev.videoPropio ? {
        videoPropio: {
          ...prev.videoPropio,
          grabaciones: (prev.videoPropio.grabaciones || []).filter((g) => g.path !== removedMediaPath)
        }
      } : {})
    }));
    if (removedMediaPath) {
      fetch(`http://localhost:4949/api/media/grabacion?projectId=${encodeURIComponent(project.id)}&path=${encodeURIComponent(removedMediaPath)}`, {
        method: 'DELETE'
      }).catch(() => {});
    }
  };

  const toggleThinking = (msgId: string) => {
    setExpandedThinking(prev => ({ ...prev, [msgId]: !prev[msgId] }));
  };

  // Drag-to-scroll horizontal sin scrollbar visible
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeftState, setScrollLeftState] = useState(0);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!scrollContainerRef.current) return;
    setIsDragging(true);
    setStartX(e.pageX - scrollContainerRef.current.offsetLeft);
    setScrollLeftState(scrollContainerRef.current.scrollLeft);
  };

  const handleMouseLeave = () => setIsDragging(false);
  const handleMouseUp = () => setIsDragging(false);

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !scrollContainerRef.current) return;
    e.preventDefault();
    const x = e.pageX - scrollContainerRef.current.offsetLeft;
    const walk = (x - startX) * 1.5;
    scrollContainerRef.current.scrollLeft = scrollLeftState - walk;
  };

  const handleCardClick = (recText: string) => {
    setInputText(recText);
  };

  const { status: codexStatus } = useCodex();
  const { status: claudeStatus } = useClaudeCode();
  const { status: agyStatus } = useAntigravity();
  const agyDynamicModels = agyStatus?.models || [];
  const accountModels: CodexModel[] = [...(codexStatus?.models || []), ...(claudeStatus?.models || []), ...agyDynamicModels];
  const toDetailedModel = (model: CodexModel) => ({
    id: model.id, name: model.name, shortName: model.name,
    capacities: model.efforts.length ? model.efforts.map(option => ({ id: option.id, label: effortLabel(option.id), desc: option.description })) : [{ id: model.defaultEffort || '', label: 'Predeterminado', desc: '' }]
  });
  const codexModels = [...(codexStatus?.models || []), ...(claudeStatus?.models || [])].map(toDetailedModel);
  useEffect(() => {
    const model = accountModels.find(entry => entry.id === selectedModel);
    if (model && !model.efforts.some(option => option.id === aiCapacity)) setAiCapacity(model.defaultEffort || (model.efforts.some(option => option.id === 'high') ? 'high' : model.efforts[0]?.id) || '');
  }, [codexStatus, claudeStatus, agyStatus, selectedModel, aiCapacity]);

  const fallbackAgyModels = [
    { 
      id: 'gemini-3.8-flash', 
      name: 'Gemini 3.8 Flash', 
      shortName: 'Flash 3.8',
      capacities: [
        { id: 'low', label: 'Baja', desc: 'Respuesta inmediata' },
        { id: 'medium', label: 'Media', desc: 'Equilibrio ideal' },
        { id: 'high', label: 'Alta', desc: 'Máxima coherencia' }
      ]
    },
    { 
      id: 'gemini-4-argon', 
      name: 'Gemini 4 Argon', 
      shortName: 'Argon 4',
      capacities: [
        { id: 'low', label: 'Baja', desc: 'Alta velocidad' },
        { id: 'medium', label: 'Media', desc: 'Análisis detallado' },
        { id: 'high', label: 'Alta', desc: 'Razonamiento profundo' }
      ]
    },
    { 
      id: 'gemini-4-hydrogen', 
      name: 'Gemini 4 Hydrogen', 
      shortName: 'Hydrogen 4',
      capacities: [
        { id: 'low', label: 'Baja', desc: 'Alta velocidad' },
        { id: 'medium', label: 'Media', desc: 'Análisis detallado' },
        { id: 'high', label: 'Alta', desc: 'Razonamiento profundo' },
        { id: 'xhigh', label: 'Muy alto', desc: 'Máximo razonamiento' }
      ]
    },
    { 
      id: 'claude-opus-5-5', 
      name: 'Claude Opus 5.5', 
      shortName: 'Opus 5.5',
      capacities: [
        { id: 'low', label: 'Baja', desc: 'Generación ágil' },
        { id: 'medium', label: 'Media', desc: 'Pensamiento adaptativo' },
        { id: 'high', label: 'Alta', desc: 'Narrativa documental densa' }
      ]
    },
    { 
      id: 'claude-sonnet-5-5', 
      name: 'Claude Sonnet 5.5', 
      shortName: 'Sonnet 5.5',
      capacities: [
        { id: 'low', label: 'Baja', desc: 'Guiones rápidos' },
        { id: 'medium', label: 'Media', desc: 'Sátira y ritmo' },
        { id: 'high', label: 'Alta', desc: 'Desglose exhaustivo' }
      ]
    },
    { 
      id: 'gpt-oss-120b', 
      name: 'GPT-OSS 120B', 
      shortName: 'GPT-OSS',
      capacities: [
        { id: 'medium', label: 'Media', desc: 'Modelo de código abierto' }
      ]
    }
  ];

  const aiModelsDetailed = [...(agyDynamicModels.length ? agyDynamicModels.map(toDetailedModel) : fallbackAgyModels), ...codexModels];
  // Selector agrupado por proveedor. De cada familia (Opus, Sonnet, GPT-6 Sol…) se enseña la versión más nueva; las
  // anteriores quedan tras «Más versiones».
  const familiaYVersion = (nombre: string) => {
    const limpio = nombre.toLowerCase().replace(/^(claude|gemini)\s+/, '');
    const version = parseFloat((limpio.match(/\d+(?:\.\d+)?/) || ['0'])[0]);
    const familia = limpio.replace(/\d+(?:\.\d+)?/g, '').replace(/[\s\-_.]+/g, ' ').trim();
    return { familia, version };
  };
  const principalesDe = (modelos: { id: string; name: string }[]) => {
    const mejor = new Map<string, { id: string; version: number }>();
    for (const m of modelos) {
      const { familia, version } = familiaYVersion(m.name);
      const actual = mejor.get(familia);
      if (!actual || version > actual.version) mejor.set(familia, { id: m.id, version });
    }
    return new Set([...mejor.values()].map((x) => x.id));
  };
  const deClaude = aiModelsDetailed.filter((m) => m.id.startsWith('claude-code:'));
  const deCodex = aiModelsDetailed.filter((m) => m.id.startsWith('codex:'));
  const deAntigravity = aiModelsDetailed.filter((m) => !m.id.startsWith('claude-code:') && !m.id.startsWith('codex:'));
  const gruposModelos = [
    { id: 'claude', titulo: 'Claude', sub: 'tu suscripción', modelos: deClaude, principales: principalesDe(deClaude) },
    { id: 'codex', titulo: 'ChatGPT · Codex', sub: 'tu plan', modelos: deCodex, principales: principalesDe(deCodex) },
    { id: 'antigravity', titulo: 'Antigravity', sub: agyStatus?.tier?.name || 'Gemini y otros', modelos: deAntigravity, principales: new Set(deAntigravity.map((m) => m.id)) }
  ];
  const currentModelObj = aiModelsDetailed.find(m => m.id === selectedModel) || { shortName: selectedModel.replace(/^(codex|claude-code):/, ''), capacities: [] };

  const minimalistRecommendations = [
    'Cómo funciona la computación cuántica explicada para programadores',
    'El colapso de SVB en 2023 desglosado con datos reales y timeline',
    'Orquestación orbital 3D continua sin cortes de cámara con React Three Fiber',
    'Sátira tecnológica con dos presentadores en El Diff',
    'Montaje documental vertiginoso a 120 fotos por minuto',
    'Viral Reel Collage con recortes dinámicos y stickers',
    'Comparativa de latencia: Gemini 3.8 Flash vs Claude 3.7 Sonnet',
    'Explicación visual del protocolo MCP y herramientas locales',
    'Creación de trailers cinematográficos con shaders procedimentales'
  ];

  const hasMessages = Boolean(project.messages && project.messages.length > 0);

  // Renderizador del Selector de Motor de IA con Capacidad (Independiente por ubicación: input, chat-header, stage-header)
  const renderAiSelector = (placement: 'input' | 'chat-header' | 'stage-header' = 'input') => {
    const isOpen = activeAiMenu === placement;
    const isCompact = placement !== 'input';
    const menuPositionClass =
      placement === 'input'
        ? 'bottom-full left-0 mb-2'
        : placement === 'chat-header'
          ? 'top-full left-0 mt-2'
          : 'top-full right-0 mt-2';
    const subMenuPositionClass =
      placement === 'stage-header'
        ? 'right-full top-0 mr-1.5'
        : 'left-full top-0 ml-1.5';

    return (
      <div className="relative flex-shrink-0" data-ai-selector="true">
        <button
          type="button"
          onClick={() => {
            setActiveAiMenu(isOpen ? null : placement);
            setHoveredModelId(null);
          }}
          className={`rounded-control border flex items-center gap-1.5 transition-colors font-medium ${
            isCompact
              ? 'px-2 py-1 text-[12px]'
              : 'px-2.5 py-1.5 text-[12px]'
          } ${
            isOpen
              ? 'bg-slate-800 text-slate-100 border-slate-500'
              : 'border-slate-700 text-slate-200 hover:border-slate-500'
          }`}
          title="Cambiar Motor de IA y Capacidad de Razonamiento"
        >
          <Cpu className="w-3.5 h-3.5 text-slate-400" />
          <span className="font-semibold text-[11px]">{currentModelObj.shortName}</span>
          <span className="text-[12px] text-slate-400">
            {effortLabel(aiCapacity) || 'Predeterminado'}
          </span>
          <ChevronDown className={`w-3 h-3 text-slate-400 ${isOpen ? 'rotate-180' : ''}`} />
        </button>

        {/* Popover de Modelos */}
        {isOpen && (
          <div
            onMouseLeave={() => setHoveredModelId(null)}
            className={`absolute ${menuPositionClass} w-72 rounded-2xl bg-dark-card border border-slate-600/90 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] ring-1 ring-white/10 p-2 z-50 animate-fadeIn space-y-1.5 select-none`}
          >
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-700/80 px-2 pt-1">
              <span className="text-[11px] font-bold text-slate-300 flex items-center space-x-1.5">
                <Cpu className="w-3.5 h-3.5 text-amber-400" />
                <span>Motor de IA</span>
              </span>
              <span className="text-[11px] text-amber-400 font-mono font-bold">Antigravity · Codex · Claude</span>
            </div>

            <div className="max-h-[min(60vh,440px)] overflow-y-auto pr-0.5 space-y-2.5 [scrollbar-width:thin]">
              {gruposModelos.map((g) => {
                const abierto = !!gruposAbiertos[g.id];
                const visibles = abierto ? g.modelos : g.modelos.filter((m) => g.principales.has(m.id) || m.id === selectedModel);
                const ocultos = g.modelos.length - g.modelos.filter((m) => g.principales.has(m.id) || m.id === selectedModel).length;
                if (!g.modelos.length) return null;
                return (
                  <div key={g.id} className="space-y-1">
                    <div className="flex items-baseline justify-between px-2 pt-0.5">
                      <span className="text-[11px] font-bold text-slate-400">{g.titulo}</span>
                      <span className="text-[11px] text-slate-500">{g.sub}</span>
                    </div>
                    {visibles.map((m) => {
                      const isSelected = selectedModel === m.id;
                      return (
                        <div key={m.id} className={`rounded-xl border transition-all ${isSelected ? '' : 'bg-light-elevated dark:bg-dark-elevated border-slate-800 hover:bg-light-elevated dark:hover:bg-dark-elevated hover:border-slate-600'}`}>
                          <button
                            type="button"
                            onClick={() => {
                              if (setSelectedModel) setSelectedModel(m.id);
                              if (!m.capacities.some(c => c.id === aiCapacity)) setAiCapacity(m.capacities[0]?.id as any);
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-1.5 text-left"
                          >
                            <span className={`text-xs font-bold ${isSelected ? 'text-amber-200' : 'text-slate-100'}`}>{m.name}</span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />}
                          </button>
                          {/* La capacidad, en la misma fila del modelo elegido: sin submenús que se corten al hacer scroll */}
                          {isSelected && m.capacities.length > 1 && (
                            <div className="flex gap-1 px-2 pb-2" role="group" aria-label={`Razonamiento de ${m.name}`}>
                              {m.capacities.map((cap) => {
                                const activa = aiCapacity === cap.id;
                                return (
                                  <button
                                    key={cap.id}
                                    type="button"
                                    title={cap.desc || cap.label}
                                    aria-pressed={activa}
                                    onClick={() => { setAiCapacity(cap.id as any); setActiveAiMenu(null); }}
                                    className={`flex-1 px-1.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${activa ? 'bg-trama-500 text-[#F4F1EC] border-amber-400' : 'bg-dark-card border-slate-700 text-slate-300 hover:text-white hover:border-slate-500'}`}
                                  >
                                    {cap.label}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {ocultos > 0 && (
                      <button
                        type="button"
                        onClick={() => setGruposAbiertos((prev) => ({ ...prev, [g.id]: !abierto }))}
                        className="w-full flex items-center justify-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-slate-200"
                      >
                        <ChevronDown className={`w-3 h-3 transition-transform ${abierto ? 'rotate-180' : ''}`} />
                        {abierto ? 'Menos versiones' : `Más versiones (${ocultos})`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  // Renderizador unificado y reutilizable de la cápsula de prompt input
  const renderInputCapsule = (isSidebar: boolean = false) => (
    <div className={`w-full rounded-2xl border transition-all shadow-2xl p-3 flex flex-col space-y-2.5 ${
      darkMode 
        ? 'bg-dark-base border-slate-700 focus-within:border-amber-400 focus-within:ring-1 focus-within:ring-amber-400/40' 
        : 'bg-white border-zinc-300 focus-within:border-trama-400'
    }`}>
      {/* Estado de subida de video / error */}
      {uploadingMedia && (
        <div className="flex items-center space-x-2 px-2 py-1 rounded-lg text-[11px] text-amber-300 font-medium">
          <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" />
          <span>Subiendo grabación al proyecto y analizando pistas…</span>
        </div>
      )}
      {uploadMediaError && (
        <div className="flex items-center justify-between px-2 py-1 rounded-lg bg-red-500/10 text-[11px] text-red-300">
          <span>{uploadMediaError}</span>
          <button type="button" onClick={() => setUploadMediaError(null)} className="ml-2 text-red-400 hover:text-white"><X className="w-3 h-3" /></button>
        </div>
      )}

      {analisisRef && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-900/90 border border-amber-500/30 text-[11px] text-slate-200">
          {analisisRef.cargando ? (
            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Analizando referencia con rea-video (VIDEO.md)…
            </span>
          ) : analisisRef.necesitaInstalar ? (
            <>
              <span className="text-amber-200">rea-video no está instalado todavía (~420 MB en entorno aislado).</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={instalarReaVideoDesdeChat}
                  disabled={analisisRef.instalando}
                  className="px-2 py-1 rounded bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 disabled:opacity-50"
                >
                  {analisisRef.instalando ? 'Instalando rea-video…' : 'Instalar y analizar'}
                </button>
                <button type="button" onClick={() => setAnalisisRef(null)} className="p-1 text-slate-400 hover:text-white"><X className="w-3 h-3" /></button>
              </div>
            </>
          ) : analisisRef.error ? (
            <>
              <span className="text-red-300">{analisisRef.error}</span>
              <button type="button" onClick={() => setAnalisisRef(null)} className="p-1 text-slate-400 hover:text-white"><X className="w-3 h-3" /></button>
            </>
          ) : analisisRef.resultado ? (
            <>
              <span className="font-semibold text-emerald-300">VIDEO.md listo ({analisisRef.resultado.hash})</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {analisisRef.resultado.tieneReporteHtml && (
                  <a
                    href={`http://localhost:4949/api/analisis-video/reporte?outDir=${encodeURIComponent(analisisRef.resultado.outDir)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2 py-1 rounded border border-slate-700 hover:border-slate-500 text-slate-200"
                  >
                    Ver report.html
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setInputText((prev: string) => `${prev ? `${prev}\n\n` : ''}Referencia analizada con rea-video (VIDEO.md):\n${analisisRef.resultado!.resumen.slice(0, 3500)}`)}
                  className="px-2 py-1 rounded border border-slate-700 hover:border-amber-400 text-amber-200"
                >
                  Usar en chat
                </button>
                <button
                  type="button"
                  onClick={guardarAnalisisComoEstilo}
                  className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                >
                  Guardar como estilo en Laboratorio
                </button>
                <button type="button" onClick={() => setAnalisisRef(null)} className="p-1 text-slate-400 hover:text-white"><X className="w-3 h-3" /></button>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* Vista previa de adjuntos */}
      {project.imagenesAdjuntas && project.imagenesAdjuntas.length > 0 && (
        <div className="flex items-center space-x-2 px-1 overflow-x-auto py-1">
          {project.imagenesAdjuntas.map((item, idx) => {
            const isVidPath = item.startsWith('video-path:');
            const isAudPath = item.startsWith('audio-path:');
            const vidParts = isVidPath ? item.slice('video-path:'.length).split('|') : [];
            const audParts = isAudPath ? item.slice('audio-path:'.length).split('|') : [];
            const vidNombre = vidParts[1] || 'Video';
            const audNombre = audParts[1] || 'Audio PC';
            const vidThumb = vidParts[2] ? (vidParts[2].startsWith('/') ? `http://localhost:4949${vidParts[2]}` : vidParts[2]) : '';
            return (
            <div key={idx} className="relative h-9 rounded-xl overflow-hidden border border-slate-700/80 flex-shrink-0 group shadow-md flex items-center bg-dark-card px-2.5 space-x-2">
              {item.startsWith('data:image') ? (
                <img src={item} alt="Adjunto" className="w-5 h-5 object-cover rounded flex-shrink-0" />
              ) : isVidPath && vidThumb ? (
                <img src={vidThumb} alt={vidNombre} className="w-6 h-5 object-cover rounded flex-shrink-0 border border-slate-600" />
              ) : item.startsWith('data:audio') || isAudPath ? (
                <div className="w-5 h-5 rounded bg-slate-800 text-amber-400 flex items-center justify-center flex-shrink-0">
                  <Mic className="w-3.5 h-3.5" />
                </div>
              ) : item.startsWith('video:') || isVidPath ? (
                <div className="w-5 h-5 rounded bg-slate-800 text-amber-300 flex items-center justify-center flex-shrink-0">
                  <Film className="w-3.5 h-3.5" />
                </div>
              ) : (
                <div className="w-5 h-5 rounded bg-slate-800 text-slate-300 flex items-center justify-center flex-shrink-0">
                  <FileText className="w-3.5 h-3.5" />
                </div>
              )}
              <span className="text-[11px] text-slate-200 max-w-[140px] truncate font-medium">
                {isVidPath ? vidNombre : isAudPath ? audNombre : item.startsWith('video:') ? item.replace('video:', '') : item.startsWith('doc:') ? item.replace('doc:', '') : (item.startsWith('data:audio') ? `Audio ${idx + 1}` : item.startsWith('data:') ? `Imagen ${idx + 1}` : item)}
              </span>
              {isVidPath && vidParts[0] && (
                <button
                  type="button"
                  onClick={() => analizarVideoReferenciaChat(decodeURIComponent(vidParts[0]))}
                  disabled={Boolean(analisisRef?.cargando || analisisRef?.instalando)}
                  className="px-1.5 py-0.5 rounded text-[11px] font-semibold text-amber-300 hover:bg-amber-500/30 flex-shrink-0 disabled:opacity-40"
                  title="Deconstruir este video plano a plano con rea-video (VIDEO.md)"
                >
                  Analizar ref.
                </button>
              )}
              <button
                type="button"
                onClick={() => removeImage(idx)}
                className="p-1 rounded text-slate-400 hover:text-slate-200 transition-colors flex-shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            );
          })}
        </div>
      )}

      {/* Fila Superior: Adjuntar + Input Texto (100% ancho) + Enviar/Detener */}
      <div className="flex items-center space-x-2 w-full">
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileUpload}
          accept="image/*,audio/*,video/*,.mp3,.wav,.m4a,.ogg,.opus,.flac,.pdf,.txt,.md,.json,.doc,.docx"
          multiple
          className="hidden"
        />

        {/* Botón de Adjuntar */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors flex-shrink-0 relative"
          title="Añadir imagen, audio, video o documento"
        >
          <Paperclip className="w-4 h-4" />
          {project.imagenesAdjuntas && project.imagenesAdjuntas.length > 0 && (
            <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-slate-200 text-slate-950 text-[11px] font-semibold flex items-center justify-center">
              {project.imagenesAdjuntas.length}
            </span>
          )}
        </button>

        {/* Input de Texto (Soporta Steering en mitad del turno estilo TRAMA Jn) */}
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder={
            isGenerating
              ? 'Enter le llega ya, en mitad del turno'
              : isSidebar
                ? (project.estilo === 'libre'
                    ? 'Pide cambios directos sobre el video libre, o haz una pregunta…'
                    : project.estilo === 'video-propio'
                      ? 'Sube tu grabación (📎), pega un enlace de TikTok o pide ajustes…'
                      : 'Responde, pide un cambio, pega una imagen o suelta un archivo…')
                : project.estilo === 'video-propio'
                  ? (project.modoCreador
                      ? 'Escribe tu idea o pega un TikTok: buscaré un viral, haré croquis B/N y te pediré grabar…'
                      : 'Adjunta tu video grabado (📎) para editarlo directo, o pega un enlace de TikTok para generar croquis B/N…')
                  : project.modoCreador
                    ? (project.estilo === 'libre'
                        ? 'Escribe tu concepto: primero evaluaré tendencias y tu TikTok antes de producirlo en Modo Libre…'
                        : 'Escribe tu concepto o tema: primero te daré recomendaciones según tendencias y tu TikTok…')
                    : project.estilo === 'libre'
                      ? 'Describe el video que quieres que la IA genere de principio a fin (sin skills)…'
                      : 'Escribe la idea, premisa o tema para tu video...'
          }
          className="flex-1 bg-transparent border-none text-xs md:text-sm text-slate-100 placeholder-slate-400 focus:outline-none px-2 min-w-0"
        />

        {/* Si está corriendo y hay texto escrito, mostrar botón ↑ (Enviar ya, en mitad del turno) junto a ■ Detener */}
        {isGenerating ? (
          <div className="flex items-center space-x-1.5 flex-shrink-0">
            {inputText.trim() && (
              <button
                type="button"
                onClick={() => handleSend()}
                className="w-8 h-8 rounded-xl bg-trama-500 text-[#F4F1EC] hover:bg-amber-400 transition-colors flex items-center justify-center shadow-md font-semibold text-sm"
                title="Enviar ya, en mitad del turno (Enter)"
              >
                ↑
              </button>
            )}
            <button
              type="button"
              onClick={() => onStopGeneration?.()}
              className="w-8 h-8 rounded-xl bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors flex items-center justify-center shadow-sm font-bold text-xs"
              title="Detener respuesta"
            >
              ■
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleSend()}
            disabled={!inputText.trim() && (!project.imagenesAdjuntas || project.imagenesAdjuntas.length === 0)}
            className="p-2 rounded-xl bg-trama-500 text-[#F4F1EC] disabled:opacity-40 hover:bg-amber-400 transition-colors flex-shrink-0 shadow-md font-bold"
            title="Enviar (Enter)"
          >
            <Send className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Fila Inferior (Abajo): Selector de IA siempre abajo + Modo Creador + [3D Tripo, Formato, Duración, Voz en pantalla inicial] */}
      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80 text-[11px]">
        {/* Selector de IA ubicado en la barra inferior debajo del input */}
        {renderAiSelector('input')}

        {/* Botón Activar / Desactivar Modo Creador de Contenido */}
        <button
          type="button"
          onClick={toggleModoCreador}
          aria-pressed={Boolean(project.modoCreador)}
          className={`px-2.5 py-1.5 rounded-control border flex items-center gap-1.5 transition-colors font-medium ${
            project.modoCreador
              ? 'bg-slate-800 text-slate-100 border-slate-600'
              : 'border-slate-700 text-slate-400 hover:border-slate-500 hover:text-slate-200'
          }`}
          title={
            project.modoCreador
              ? 'Modo Creador ACTIVADO: analiza tendencias del nicho, tu cuenta de TikTok y te da recomendaciones antes de generar. Haz clic para desactivar.'
              : 'Activar Modo Creador: analiza tendencias del nicho, tu cuenta de TikTok y recomienda tema y fórmula antes de generar.'
          }
        >
          <Flame className={`w-3.5 h-3.5 ${project.modoCreador ? 'text-amber-400' : ''}`} />
          <span>Modo Creador</span>
        </button>

        {!isSidebar && (
          <>
          {/* Selector de Modo 3D Tripo (bajo feature flag FEATURE_FLAGS.tripoAi) */}
          {FEATURE_FLAGS.tripoAi && (
          <div className={`relative ${project.estilo === 'tutorial-web' || project.estilo === 'motion-flujo' || project.estilo === 'cartoon-3d' || project.estilo === 'video-propio' || project.estilo === 'libre' ? 'hidden' : ''}`} ref={tripoDropdownRef}>
          <button
            type="button"
            onClick={() => setTripoDropdownOpen(!tripoDropdownOpen)}
            className={`px-2.5 py-1.5 rounded-control border flex items-center gap-1.5 transition-colors font-medium text-[12px] ${
              tripoModeActive && (tripoConfig.enabled || tripoWebConectado)
                ? 'bg-slate-800 text-slate-100 border-slate-500'
                : 'border-slate-700 text-slate-300 hover:border-slate-500 hover:text-slate-100'
            }`}
            title="Configurar Generación 3D con Tripo AI"
          >
            <Box className={`w-3.5 h-3.5 ${tripoModeActive && (tripoConfig.enabled || tripoWebConectado) ? 'text-trama-400' : 'text-slate-400'}`} />
            <span>3D Tripo</span>
            {tripoWebConectado && (
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                {tripoWebTokens || 880}
              </span>
            )}
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {/* Popover Tripo */}
          {tripoDropdownOpen && (
            <div className="absolute bottom-full left-0 mb-2 w-72 rounded-2xl bg-dark-card border border-slate-600/90 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] p-3 z-50 animate-fadeIn space-y-3 select-none">
              <div className="flex items-center justify-between pb-2 border-b border-slate-700/80">
                <span className="text-xs font-bold text-slate-200 flex items-center space-x-1.5">
                  <Box className="w-4 h-4 text-amber-400" />
                  <span>Generador Tripo 3D AI</span>
                </span>
                <span className="text-[11px] font-mono text-amber-400 font-bold">
                  {tripoWebConectado ? 'Web ⚡' + (tripoWebTokens || 880) : tripoConfig.modelVersion}
                </span>
              </div>

              {!tripoConfig.enabled && !tripoWebConectado ? (
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Módulo Tripo 3D inactivo. Puedes habilitarlo o vincular tu cuenta web en Opciones & Configuración.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const updated = { ...tripoConfig, enabled: true };
                      setTripoConfig(updated);
                      localStorage.setItem('trama_tripo_config', JSON.stringify(updated));
                      window.dispatchEvent(new CustomEvent('trama_tripo_updated', { detail: updated }));
                      setTripoModeActive(true);
                    }}
                    className="w-full py-1.5 rounded-lg text-xs font-bold bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] transition-colors"
                  >
                    Activar Ahora
                  </button>
                </div>
              ) : (
                <div className="space-y-2 text-xs">
                  <label className="flex items-center justify-between p-2 rounded-xl bg-slate-900 border border-slate-800 cursor-pointer">
                    <span className="font-semibold text-slate-200">Generar 3D en este chat</span>
                    <input
                      type="checkbox"
                      checked={tripoModeActive}
                      onChange={(e) => setTripoModeActive(e.target.checked)}
                      className="accent-amber-500 w-4 h-4"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTripoGenerationType('text')}
                      className={`py-1 px-2 rounded-lg text-xs font-bold border transition-all text-center ${
                        tripoGenerationType === 'text'
                          ? 'bg-trama-500 text-[#F4F1EC] border-amber-400'
                          : 'bg-slate-900 border-slate-800 text-slate-300'
                      }`}
                    >
                      Texto a 3D
                    </button>
                    <button
                      type="button"
                      onClick={() => setTripoGenerationType('image')}
                      className={`py-1 px-2 rounded-lg text-xs font-bold border transition-all text-center ${
                        tripoGenerationType === 'image'
                          ? 'bg-trama-500 text-[#F4F1EC] border-amber-400'
                          : 'bg-slate-900 border-slate-800 text-slate-300'
                      }`}
                    >
                      Imagen a 3D
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
          )}

        {/* Formato */}
        <div className="flex items-center gap-1.5 border border-slate-700 hover:border-slate-500 rounded-control px-2.5 py-1.5 text-slate-200 transition-colors">
          {project.formato === 'horizontal' ? (
            <Monitor className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
          ) : (
            <Smartphone className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
          )}
          <select
            value={project.formato}
            onChange={(e) => setProject(prev => ({ ...prev, formato: e.target.value as any }))}
            className="bg-transparent text-[12px] font-medium text-slate-200 outline-none cursor-pointer"
          >
            <option value="horizontal" className="bg-dark-card text-slate-200">16:9 YouTube</option>
            <option value="vertical" className="bg-dark-card text-slate-200">9:16 Shorts</option>
          </select>
        </div>

        {/* Voz (en Video Propio usa tu voz real en edición + toggle opcional de ejemplo de voz guía por escena en Idea/Croquis) */}
        {project.estilo === 'video-propio' ? (
          <>
            <div className="flex items-center gap-1.5 border border-slate-700 rounded-control px-2.5 py-1.5 text-slate-200" title="Tu voz grabada en cámara/micrófono se limpia automáticamente con DeepFilterNet + Pedalboard a -16 LUFS">
              <Mic className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
              <span className="text-[12px] font-medium text-slate-200">Tu voz real · Estudio Pro</span>
            </div>
            <button
              type="button"
              onClick={handleToggleEjemploVoz}
              title="Activa o desactiva generar una voz guía con emoción e intensidad partida para cada escena en la fase de Idea/Croquis"
              className={`flex items-center gap-1.5 rounded-control px-2.5 py-1.5 border text-[12px] font-medium transition-colors cursor-pointer ${
                project.videoPropioEjemploVoz
                  ? 'bg-slate-800 text-slate-100 border-slate-500'
                  : 'border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-500'
              }`}
            >
              <Volume2 className={`w-3.5 h-3.5 flex-shrink-0 ${project.videoPropioEjemploVoz ? 'text-slate-200' : 'text-slate-400'}`} />
              <span>Ejemplo voz</span>
              <span className={`text-[11px] font-mono tabular-nums ${
                project.videoPropioEjemploVoz ? 'text-emerald-400' : 'text-slate-500'
              }`}>
                {project.videoPropioEjemploVoz ? 'ON' : 'OFF'}
              </span>
            </button>
            {project.videoPropioEjemploVoz && (
              <VoiceSelectorPopover
                project={project}
                setProject={setProject}
                elevenEstado={elevenEstado}
                voiceStudioEstado={voiceStudioEstado}
                aiStudioVoces={aiStudioVoces}
                aiStudioConectado={aiStudioConectado}
                onRefreshVoiceStudio={() => cargarVoiceStudio(true)}
                onOpenVozSettings={onOpenVozSettings}
                placement="input"
              />
            )}
          </>
        ) : (
          <VoiceSelectorPopover
            project={project}
            setProject={setProject}
            elevenEstado={elevenEstado}
            voiceStudioEstado={voiceStudioEstado}
            aiStudioVoces={aiStudioVoces}
            aiStudioConectado={aiStudioConectado}
            onRefreshVoiceStudio={() => cargarVoiceStudio(true)}
            onOpenVozSettings={onOpenVozSettings}
            placement="input"
          />
        )}
        </>
        )}
        {/* Duración */}
        <div className="flex items-center gap-1.5 border border-slate-700 hover:border-slate-500 rounded-control px-2.5 py-1.5 text-slate-200 transition-colors">
          <Clock className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
          <select
            value={duracionElegida}
            onChange={(e) => {
              const secs = Number(e.target.value);
              setProject(prev => ({ ...prev, duracionObjetivo: secs, duracionSegundos: secs, palabras: Math.round(secs * palabrasPorSegundo(prev.estilo)) }));
            }}
            className="bg-transparent text-[12px] font-medium tabular-nums text-slate-200 outline-none cursor-pointer"
          >
            {(DURACIONES.includes(duracionElegida) ? DURACIONES : [...DURACIONES, duracionElegida].sort((a, b) => a - b)).map(secs => (
              <option key={secs} value={secs} className="bg-dark-card text-slate-200">
                {etiquetaDuracion(secs)} (~{Math.round(secs * palabrasPorSegundo(project.estilo)).toLocaleString('es')} pal)
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="flex-1 flex flex-col h-full overflow-hidden select-none relative bg-transparent"
      onDragEnter={alEntrarArrastre}
      onDragOver={alArrastrarEncima}
      onDragLeave={alSalirArrastre}
      onDrop={alSoltarArchivos}
    >
      {arrastrandoArchivos && (
        <div
          aria-live="polite"
          className={`pointer-events-none absolute inset-2 z-[150] flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed ${
            darkMode ? 'border-trama-400/80 bg-black/70 text-[#F4F1EC]' : 'border-trama-500/80 bg-white/80 text-[#141417]'
          }`}
        >
          <Paperclip className="w-6 h-6 text-trama-400" />
          <span className="text-[15px] font-semibold">Suelta para adjuntar al chat</span>
          <span className={`text-[12px] ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}>Videos, imágenes, audios o documentos</span>
        </div>
      )}
      {hasMessages ? (
        /* ======================================================== */
        /* LAYOUT DOS COLUMNAS: ESPACIO PRINCIPAL (IZQ) + CHAT (DER)*/
        /* ======================================================== */
        <div className="flex-1 flex overflow-hidden">
          {/* COLUMNA PRINCIPAL IZQUIERDA: La sección activa en la que está */}
          <div className="flex-1 flex flex-col h-full overflow-hidden relative min-w-0">
            {/* Sub-barra superior limpia sin cards duplicadas */}
            <div className={`px-4 sm:px-6 py-2.5 border-b flex items-center justify-between select-none ${
              darkMode ? 'bg-dark-surface border-dark-border-subtle' : 'bg-light-surface border-light-border-subtle'
            } z-20`}>
              <div className="flex items-center space-x-3 min-w-0">
                <span className={`text-[13px] flex-shrink-0 ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}>
                  {sectionTitles[activeSection]}
                </span>
                <span className={darkMode ? 'text-[#63636E] hidden sm:inline' : 'text-[#8A8A94] hidden sm:inline'}>·</span>
                <span className={`text-xs font-medium truncate hidden sm:inline ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>
                  {project.titulo}
                </span>
              </div>

              <div className="flex items-center space-x-2 sm:space-x-3 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setCopilotOpen(!copilotOpen)}
                  className={`p-1.5 rounded-control border transition-colors ${
                    copilotOpen
                      ? darkMode
                        ? 'bg-trama-500 text-[#F4F1EC] border-trama-400'
                        : 'bg-trama-600 text-white border-trama-700'
                      : darkMode
                        ? 'bg-dark-elevated border-dark-border text-[#A1A1AA] hover:text-[#F4F1EC]'
                        : 'bg-light-card border-light-border text-[#575760] hover:text-[#141417]'
                  }`}
                  title="Detalles Técnicos"
                >
                  <Sliders className="w-3.5 h-3.5" />
                </button>

                {/* Si el chat está colapsado, botón para reabrirlo desde la sub-barra */}
                {isChatCollapsed && (
                  <button
                    type="button"
                    onClick={() => setIsChatCollapsed(false)}
                    className={`px-3 py-1 rounded-control text-xs font-medium flex items-center space-x-1.5 transition-colors ${
                      darkMode ? 'bg-trama-500 hover:bg-trama-400 text-[#F4F1EC]' : 'bg-trama-600 hover:bg-trama-700 text-white'
                    }`}
                    title="Mostrar Chat Director"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Chat</span>
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Contenido Dinámico de la Sección Activa */}
            <div className="flex-1 overflow-y-auto min-w-0">
              {activeSection === 'idea' && (
                <PanelIdea 
                  darkMode={darkMode} 
                  project={project} 
                  onNavigateToPanel={(s) => handleSelectSection(s as StageFase)} 
                  onNavigateToChat={() => setIsChatCollapsed(false)}
                  onToggleEjemploVoz={handleToggleEjemploVoz}
                  onGenerarEjemploVoz={handleGenerarEjemploVoz}
                  generandoEjemploVoz={generandoEjemploVoz}
                  errorEjemploVoz={errorEjemploVoz}
                />
              )}
              {activeSection === 'guion' && (
                <PanelGuion 
                  darkMode={darkMode} 
                  project={project} 
                  setProject={setProject}
                  onNavigateToPanel={(s) => handleSelectSection(s as StageFase)} 
                  onNavigateToChat={() => setIsChatCollapsed(false)} 
                  onApproveGuion={onTriggerRender}
                  onToggleEjemploVoz={handleToggleEjemploVoz}
                  onGenerarEjemploVoz={handleGenerarEjemploVoz}
                  generandoEjemploVoz={generandoEjemploVoz}
                  errorEjemploVoz={errorEjemploVoz}
                />
              )}
              {activeSection === 'voz' && (
                <PanelVoz 
                  darkMode={darkMode} 
                  project={project} 
                  setProject={setProject} 
                  onNavigateToPanel={(s) => handleSelectSection(s as StageFase)} 
                  onNavigateToChat={() => setIsChatCollapsed(false)} 
                  onStartPipeline={onStartPipeline}
                  onSynthesizeVoice={onSynthesizeVoice}
                  onOpenVozSettings={onOpenVozSettings}
                  isGenerating={isGenerating}
                />
              )}
              {activeSection === 'video' && (
                <div className="flex-1 flex flex-col h-full overflow-hidden">
                  {project.estilo === 'libre' ? (
                    <div className="flex-1 flex flex-col items-center justify-center gap-4 p-6 overflow-auto">
                      {project.videoUrl ? (
                        <>
                          <h2 className={`text-lg font-semibold ${darkMode ? 'text-white' : 'text-slate-900'}`}>{project.titulo}</h2>
                          <video
                            controls
                            src={project.videoUrl}
                            className="max-h-[75%] max-w-full rounded-lg bg-black"
                          />
                        </>
                      ) : (
                        <p className={`text-sm ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
                          Aún no hay video. Pídeselo al Director en el chat.
                        </p>
                      )}
                    </div>
                  ) : (
                  <CompositionMonitor
                    selectedModel={selectedModel}
                    reasoningEffort={aiCapacity}
                    darkMode={darkMode} 
                    project={project} 
                    setProject={setProject} 
                    onNavigateToChat={() => setIsChatCollapsed(false)}
                    onNavigateToPanel={(s) => handleSelectSection(s as StageFase)}
                  />
                  )}
                </div>
              )}
              {activeSection === 'entrega' && (
                <PanelEntrega 
                  darkMode={darkMode} 
                  project={project} 
                  onNavigateToPanel={(s) => handleSelectSection(s as StageFase)} 
                  onNavigateToGallery={() => {}} 
                  onNewProject={() => {}} 
                  onNavigateToChat={() => setIsChatCollapsed(false)} 
                />
              )}
            </div>
          </div>

          {/* Divisor Arrastrable para Redimensionar el Chat */}
          {!isChatCollapsed && (
            <div
              onMouseDown={(e) => {
                e.preventDefault();
                setIsDraggingDivider(true);
              }}
              className={`w-1 cursor-col-resize select-none relative z-40 transition-colors flex-shrink-0 ${
                isDraggingDivider ? 'bg-amber-500' : darkMode ? 'bg-slate-800/80 hover:bg-amber-500/60' : 'bg-zinc-200 hover:bg-trama-500/60'
              }`}
              title="Arrastra para cambiar el ancho del chat"
            />
          )}

          {/* COLUMNA DERECHA: Chat Director Permanente y Redimensionable */}
          {!isChatCollapsed && (
            <aside 
              style={{ width: `${chatWidth}px` }}
              className={`flex-shrink-0 flex flex-col h-full select-text z-30 transition-none border-l ${
                darkMode ? 'bg-dark-surface border-dark-border-subtle' : 'bg-light-surface border-light-border-subtle'
              } min-w-[300px] max-w-[720px]`}
            >
              {/* Header del Chat y botón de ocultar */}
              <div className={`px-3 py-2 border-b flex items-center justify-between select-none ${
                darkMode ? 'border-dark-border-subtle bg-dark-surface' : 'border-light-border-subtle bg-light-surface'
              }`}>
                <div className="flex items-center space-x-2 flex-1 min-w-0 mr-2">
                  <span className={`w-2 h-2 rounded-full flex-shrink-0 ${isGenerating ? 'bg-trama-400 animate-ping' : 'bg-emerald-500'}`} />
                  <span className={`text-xs font-semibold truncate ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>
                    Chat Director
                  </span>
                </div>

                <div className="flex items-center space-x-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsChatCollapsed(true)}
                    className={`p-1 rounded-clip transition-colors ${
                      darkMode ? 'text-[#A1A1AA] hover:text-[#F4F1EC] hover:bg-dark-elevated' : 'text-[#575760] hover:text-[#141417] hover:bg-light-elevated'
                    }`}
                    title="Ocultar Chat"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

            {/* Historial de Mensajes y Operaciones (Flujo minimalista sin globos para el Director) */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              {project.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`group flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div className={`break-words min-w-0 overflow-hidden text-[13px] leading-relaxed ${
                    msg.sender === 'user'
                      ? `max-w-[85%] rounded-2xl px-3.5 py-2.5 ${
                          darkMode
                            ? 'bg-[#1E1E24] text-[#F4F4F5]'
                            : 'bg-[#E6E2DC] text-[#141417]'
                        }`
                      : `w-full max-w-full py-0.5 ${
                          darkMode ? 'text-[#E4E4E7]' : 'text-[#1C1C21]'
                        }`
                  }`}>
                    {/* Bloque Pensando minimalista */}
                    {msg.thinking && (() => {
                      const isThinkOpen = Boolean(expandedThinking[msg.id]);
                      const lastLine = msg.thinking.trim().split('\n').filter(Boolean).at(-1) || '';
                      return (
                        <div className="mb-1.5">
                          <div
                            onClick={() => toggleThinking(msg.id)}
                            className={`flex items-center space-x-2 text-[12px] cursor-pointer select-none ${
                              darkMode ? 'text-[#787882] hover:text-[#D4D4D8]' : 'text-[#6B6B74] hover:text-[#18181B]'
                            }`}
                          >
                            <span className="font-medium flex-shrink-0">
                              {isThinkOpen ? '▾' : '▸'} Pensando
                            </span>
                            {!isThinkOpen && lastLine && (
                              <span className="italic truncate text-[11px] opacity-80">
                                {lastLine}
                              </span>
                            )}
                          </div>

                          {isThinkOpen && (
                            <div className={`mt-1.5 text-[11px] p-2.5 rounded-xl border font-mono whitespace-pre-line leading-relaxed break-words ${
                              darkMode ? 'text-[#A1A1AA] bg-[#16161A] border-[#27272D]' : 'text-[#575760] bg-[#F5F3EF] border-[#D6D2CB]'
                            }`}>
                              {msg.thinking}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* LOG DE OPERACIONES COLAPSABLE */}
                    {msg.tools && msg.tools.length > 0 && (
                      <div className="mb-1">
                        <OperationsLog tools={msg.tools} isRunning={false} darkMode={darkMode} />
                      </div>
                    )}

                    {/* Adjuntos del mensaje (Imágenes, videos, audios o documentos) */}
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="mb-2.5 flex flex-wrap gap-2">
                        {msg.attachments.map((att, attIdx) => {
                          const isVidPath = att.startsWith('video-path:');
                          const isAudPath = att.startsWith('audio-path:');
                          const vidParts = isVidPath ? att.slice('video-path:'.length).split('|') : [];
                          const audParts = isAudPath ? att.slice('audio-path:'.length).split('|') : [];
                          const vidNombre = vidParts[1] || 'Video grabado';
                          const audNombre = audParts[1] || 'Audio PC';
                          const vidThumb = vidParts[2] ? (vidParts[2].startsWith('/') ? `http://localhost:4949${vidParts[2]}` : vidParts[2]) : '';
                          const audSrc = audParts[2] ? (audParts[2].startsWith('/') ? `http://localhost:4949${audParts[2]}` : audParts[2]) : '';
                          const isVid = att.startsWith('video:') || isVidPath;
                          const isDoc = att.startsWith('doc:');
                          const isAudio = att.startsWith('data:audio') || isAudPath;
                          const isImg = !isVid && !isDoc && !isAudio;

                          if (isAudio) {
                            return (
                              <div key={attIdx} className="flex items-center space-x-2 px-2.5 py-1.5 rounded-xl bg-slate-900/90 border border-slate-700">
                                <Mic className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                                <div className="min-w-0">
                                  {isAudPath && <div className="text-[11px] text-slate-300 font-medium truncate max-w-[220px]">{audNombre}</div>}
                                  <audio controls src={isAudPath ? audSrc : att} className="h-8 max-w-[260px]" />
                                </div>
                              </div>
                            );
                          }

                          if (isVidPath) {
                            return (
                              <div key={attIdx} className="flex items-center space-x-2 px-2.5 py-1.5 rounded-xl bg-slate-900/90 border border-slate-700 text-xs text-slate-200 max-w-[260px]">
                                {vidThumb ? (
                                  <img src={vidThumb} alt={vidNombre} className="w-10 h-10 rounded-lg object-cover border border-slate-600 flex-shrink-0" />
                                ) : (
                                  <Film className="w-4 h-4 text-amber-400 flex-shrink-0" />
                                )}
                                <div className="min-w-0">
                                  <div className="font-semibold text-[11px] truncate">{vidNombre}</div>
                                  <div className="text-[11px] text-slate-400 font-mono">Grabación real</div>
                                </div>
                              </div>
                            );
                          }

                          if (isImg) {
                            return (
                              <div key={attIdx} className="relative rounded-xl overflow-hidden border border-slate-700/80 bg-slate-900 shadow max-w-[240px]">
                                <img
                                  src={att}
                                  alt={`Adjunto ${attIdx + 1}`}
                                  className="w-full max-h-[180px] object-cover rounded-xl"
                                />
                              </div>
                            );
                          }
                          return (
                            <div key={attIdx} className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-700 text-xs text-slate-200">
                              {isVid ? <Film className="w-3.5 h-3.5 text-slate-300" /> : <FileText className="w-3.5 h-3.5 text-slate-300" />}
                              <span className="font-mono text-[11px] truncate max-w-[180px]">
                                {isVid ? att.replace('video:', '') : att.replace('doc:', '')}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {msg.sender === 'user' ? (
                      <div className="whitespace-pre-line break-words">
                        {msg.text}
                      </div>
                    ) : msg.avance ? (
                      <p className="text-[13px] leading-relaxed break-words">
                        {msg.text}
                      </p>
                    ) : (
                      <div className="break-words min-w-0 overflow-hidden">
                        <FormattedChatMessage text={msg.text} darkMode={darkMode} />
                      </div>
                    )}

                    {/* Previsualización 3D y Referencia Nano Banana */}
                    {msg.tripoTask && (
                      <div className="mt-3 rounded-2xl overflow-hidden border border-slate-800 bg-light-surface dark:bg-dark-base shadow-lg">
                        <div className="p-3 bg-dark-card/90 border-b border-slate-800 flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-200 flex items-center space-x-1.5">
                            <Box className="w-3.5 h-3.5 text-amber-400" />
                            <span>Pipeline 3D: Nano Banana + Tripo AI</span>
                          </span>
                          <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-full ${
                            msg.tripoTask.status === 'success'
                              ? 'text-emerald-400 '
                              : 'text-amber-400 animate-pulse'
                          }`}>
                            {msg.tripoTask.status === 'success' 
                              ? 'Listo para Remotion' 
                              : msg.tripoTask.stage === 'generating-image'
                                ? 'Nano Banana (Gris Estudio)...'
                                : `Tripo 3D (${msg.tripoTask.progress || 50}%)`}
                          </span>
                        </div>
                        
                        <div className="p-3 flex flex-col sm:flex-row gap-3 items-center">
                          {/* Miniatura de referencia con fondo gris neutro de Nano Banana */}
                          {msg.tripoTask.nanoImageUrl && (
                            <div className="relative flex-shrink-0 group">
                              <img 
                                src={msg.tripoTask.nanoImageUrl.startsWith('http') ? msg.tripoTask.nanoImageUrl : `http://localhost:4949${msg.tripoTask.nanoImageUrl}`}
                                alt="Nano Banana Reference" 
                                className="w-24 h-24 object-cover rounded-xl border border-slate-700/80 shadow-md bg-[#808080]"
                              />
                              <span className="absolute bottom-1 left-1 right-1 text-[11px] font-bold text-center bg-black/70 backdrop-blur-sm text-slate-300 py-0.5 rounded px-1 truncate">
                                Objeto Fotorrealista
                              </span>
                            </div>
                          )}

                          {/* Canvas 3D de previsualización o alambre volumétrico */}
                          <div className="flex-1 w-full h-32 relative flex items-center justify-center bg-slate-950/60 rounded-xl border border-slate-800/80 overflow-hidden">
                            <ChatMessage3DCanvas 
                              progress={msg.tripoTask.progress} 
                              isSuccess={msg.tripoTask.status === 'success'}
                              color="#38BDF8"
                            />
                            {msg.tripoTask.status === 'success' && (
                              <div className="absolute top-2 right-2 flex items-center gap-1.5 bg-emerald-950/80 backdrop-blur-sm px-2 py-0.5 rounded-lg text-[11px] font-bold text-emerald-300">
                                <Sparkles className="w-2.5 h-2.5" />
                                <span>GLB PBR 2K</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Pie de tarjeta con acciones rápidas al completar */}
                        {msg.tripoTask.status === 'success' && onNavigateTo3D && (
                          <div className="px-3 py-2 bg-slate-900/60 border-t border-slate-800/80 flex items-center justify-between text-xs">
                            <span className="text-[11px] text-slate-400 font-medium">
                              Modelo 3D guardado en la biblioteca del proyecto
                            </span>
                            <button
                              type="button"
                              onClick={() => onNavigateTo3D()}
                              className="px-2.5 py-1 rounded-lg hover:bg-amber-500/30 text-amber-300 text-[11px] font-bold transition-all flex items-center gap-1"
                            >
                              <span>Ver en Galería 3D</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Croquis monocromáticos (blanco/gris/negro) y petición de grabación (Video Propio Fase 3) */}
                    {(msg.storyboardUrl || (msg.croquisImages && msg.croquisImages.length > 0)) && (
                      <div className="mt-3 rounded-2xl overflow-hidden border border-slate-800 bg-light-surface dark:bg-dark-base p-3.5 space-y-3">
                        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                          <span className="text-xs font-bold text-slate-100 flex items-center space-x-2">
                            <Video className="w-4 h-4 text-slate-300" />
                            <span>Croquis B/N de Escenas · Guía de Rodaje</span>
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-400">
                            {msg.croquisImages?.length || 0} escenas
                          </span>
                        </div>
                        {msg.storyboardUrl && (() => {
                          const fullBoard = msg.storyboardUrl.startsWith('/') ? `http://localhost:4949${msg.storyboardUrl}` : msg.storyboardUrl;
                          return (
                            <button
                              type="button"
                              onClick={() => setZoomedCroquis({ src: fullBoard, title: 'Storyboard monocromático de rodaje' })}
                              className="w-full rounded-xl overflow-hidden border border-slate-700 bg-white hover:opacity-95 transition-opacity block text-left cursor-zoom-in"
                              title="Haz clic para ampliar el storyboard completo"
                            >
                              <img src={fullBoard} alt="Storyboard monocromático de rodaje" className="w-full max-h-72 object-contain block" />
                            </button>
                          );
                        })()}
                        {msg.audioEjemploCompletoUrl && (
                          <EjemploVozEscenaPlayer
                            url={msg.audioEjemploCompletoUrl}
                            label={`Locución guía completa${msg.audioEjemploMeta?.voz ? ` · ${msg.audioEjemploMeta.voz}` : ''}`}
                            duracionSeg={msg.audioEjemploMeta?.duracionTotal}
                          />
                        )}
                        {msg.croquisImages && msg.croquisImages.length > 0 && (
                          <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800/90 bg-slate-950/70 overflow-hidden">
                            {msg.croquisImages.map((c) => {
                              const fullImg = c.croquisUrl ? (c.croquisUrl.startsWith('/') ? `http://localhost:4949${c.croquisUrl}` : c.croquisUrl) : '';
                              return (
                                <div key={c.numero} className="p-2.5 sm:p-3 flex items-start gap-3">
                                  {fullImg && (
                                    <button
                                      type="button"
                                      onClick={() => setZoomedCroquis({ src: fullImg, title: `#${c.numero} · ${c.nombre}`, subtitle: c.plano })}
                                      title={`Ampliar croquis de Escena ${c.numero}`}
                                      className="w-16 sm:w-20 flex-shrink-0 rounded-lg overflow-hidden border border-slate-700/80 bg-white hover:opacity-90 transition-opacity self-start cursor-zoom-in"
                                    >
                                      <img src={fullImg} alt={`Croquis Escena ${c.numero}`} className="w-full h-auto max-h-28 object-contain block" />
                                    </button>
                                  )}
                                  <div className="flex-1 min-w-0 space-y-1.5">
                                    <div className="flex items-center justify-between gap-2 min-w-0">
                                      <div className="text-xs font-bold text-slate-100 truncate">
                                        #{c.numero} · {c.nombre}
                                      </div>
                                      {c.plano && (
                                        <span className="text-[11px] font-mono text-slate-400 px-1.5 py-0.5 rounded bg-slate-900 flex-shrink-0">
                                          {c.plano}
                                        </span>
                                      )}
                                    </div>
                                    {c.queDecir && (
                                      <p className="text-xs text-slate-300 leading-snug italic line-clamp-2">
                                        «{c.queDecir}»
                                      </p>
                                    )}
                                    {c.audioEjemploUrl ? (
                                      <div className="pt-0.5">
                                        <EjemploVozEscenaPlayer
                                          url={c.audioEjemploUrl}
                                          label={`Escena ${c.numero}`}
                                          emocion={c.emocion}
                                          duracionSeg={c.audioEjemploDuracionSeg}
                                          compact
                                        />
                                      </div>
                                    ) : c.emocion ? (
                                      <div className="text-[11px] text-amber-200/85 font-medium">
                                        Intensidad: {c.emocion}
                                      </div>
                                    ) : null}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {msg.pedirGrabacion && project.estilo === 'video-propio' && (
                      <div className="mt-3 p-3 rounded-2xl bg-emerald-950/20 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-bold text-emerald-300 flex items-center space-x-1.5">
                            <Upload className="w-4 h-4" />
                            <span>Paso siguiente: sube tu grabación real (Video MP4/MOV y/o Audio)</span>
                          </div>
                          {project.videoPropio?.grabaciones && project.videoPropio.grabaciones.length > 0 && (
                            <span className="text-[11px] font-mono px-2 py-0.5 rounded text-emerald-300 ">
                              {project.videoPropio.grabaciones.length} archivo(s) subido(s)
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={uploadingMedia || isGenerating}
                            onClick={() => fileInputRef.current?.click()}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-slate-100 border border-slate-600 flex items-center space-x-1.5 transition-all disabled:opacity-50"
                          >
                            <Upload className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{uploadingMedia ? 'Subiendo…' : 'Subir mi grabación ahora'}</span>
                          </button>
                          {project.videoPropio?.grabaciones && project.videoPropio.grabaciones.length > 0 && (
                            <button
                              type="button"
                              disabled={isGenerating || uploadingMedia}
                              onClick={() => handleSend('Ya subí mi grabación, edita el video ahora (Fase 4)')}
                              className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center space-x-1.5 transition-all shadow-md disabled:opacity-50"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>Editar video ahora (Voz Estudio + Montaje)</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Botones de respuesta rápida <opciones> estilo TRAMA (Cu: div.respuestas / button.respuesta) */}
                    {msg.sender === 'agent' && (() => {
                      const rawOpts = (msg.opciones && msg.opciones.length > 0)
                        ? msg.opciones
                        : parseTramaOpciones(msg.text || '').opciones;
                      const opts = Array.from(new Set(
                        (rawOpts || [])
                          .map(o => String(o || '').replace(/^[-*•\d.)\s]+/, '').trim())
                          .filter(o => o && !o.toLowerCase().includes('opciones') && !o.startsWith('<') && !o.endsWith('>'))
                      )).slice(0, 4);
                      if (!opts || opts.length === 0) return null;
                      return (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {opts.map((opcion, oIdx) => (
                            <button
                              key={oIdx}
                              type="button"
                              disabled={isGenerating}
                              onClick={() => {
                                if (/^🔄?\s*reintentar(?:\s+generaci[oó]n)?$/i.test(opcion.trim())) {
                                  handleRetry(msg);
                                } else {
                                  handleSend(opcion);
                                }
                              }}
                              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors text-left disabled:opacity-40 active:scale-95 ${
                                darkMode
                                  ? 'bg-[#18181C] text-[#E4E4E7] border-[#27272D] hover:border-[#DC2E38]/60 hover:text-white'
                                  : 'bg-[#F5F3EF] text-[#1C1C21] border-[#D6D2CB] hover:border-[#DC2E38]/60'
                              }`}
                            >
                              {opcion}
                            </button>
                          ))}
                        </div>
                      );
                    })()}

                    {/* Botón de reintentar si ocurrió un fallo o un corte inesperado */}
                    {/* Si el turno trae turnEnd, manda él: un turno ok con avisos (⚠️ de auditoría) no es un fallo. */}
                    {msg.sender === 'agent' && (
                      msg.turnEnd
                        ? !msg.turnEnd.ok
                        : (msg.id.includes('err') || /^\s*(⚠️|❌)/.test(msg.text || ''))
                    ) && (
                      <div className="mt-2.5 p-2.5 rounded-xl bg-red-950/40 flex items-center justify-between gap-2">
                        <div className="flex items-center space-x-2 text-xs text-red-200 font-medium min-w-0">
                          <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
                          <span className="truncate text-[11px]">
                            {msg.turnEnd?.error || 'Se produjo un fallo o corte en la generación.'}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={isGenerating}
                          onClick={() => handleRetry(msg)}
                          className="flex-shrink-0 flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 active:scale-95 text-white transition-all shadow-sm shadow-red-950/40 cursor-pointer disabled:opacity-40"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                          <span>Reintentar</span>
                        </button>
                      </div>
                    )}

                    {/* Pie de fin de turno estilo TRAMA (turn_end: duración, costo, tokens) */}
                    {msg.turnEnd && (
                      <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-[#787882]">
                        <span>
                          {msg.turnEnd.ok ? '✓ Turno completado' : `✕ ${msg.turnEnd.error || 'Turno detenido'}`}
                          {msg.turnEnd.durationMs ? ` · ${formatElapsed(msg.turnEnd.durationMs)}` : ''}
                        </span>
                        {/* No alucinar costo; solo mostrar tokens si están disponibles */}
                        {msg.turnEnd.usageSource && msg.turnEnd.tokens && Number.isFinite(msg.turnEnd.tokens.in) && Number.isFinite(msg.turnEnd.tokens.out) ? (
                          <span>
                            {msg.turnEnd.tokens.in + msg.turnEnd.tokens.out} tok
                          </span>
                        ) : null}
                      </div>
                    )}
                  </div>

                  {!msg.avance && (
                    <span className="opacity-0 group-hover:opacity-100 transition-opacity text-[11px] font-mono tabular-nums text-[#787882] mt-1 px-1">
                      {msg.timestamp}
                    </span>
                  )}
                </div>
              ))}

              {/* OPERACIONES Y PENSAMIENTO EN VIVO (Streaming minimalista sobre el lienzo) */}
              {(isGenerating || (liveTools && liveTools.length > 0) || liveThinking) && (
                <div className="py-1 space-y-1.5 animate-fadeIn">
                  {liveThinking && (() => {
                    const isLiveThinkOpen = Boolean(expandedThinking['__live__']);
                    const lastLine = liveThinking.trim().split('\n').filter(Boolean).at(-1) || '';
                    return (
                      <div>
                        <div
                          onClick={() => toggleThinking('__live__')}
                          className={`flex items-center space-x-2 text-[12px] cursor-pointer select-none ${
                            darkMode ? 'text-[#787882] hover:text-[#D4D4D8]' : 'text-[#6B6B74] hover:text-[#18181B]'
                          }`}
                        >
                          <span className="font-medium flex-shrink-0">
                            {isLiveThinkOpen ? '▾' : '▸'} Pensando
                          </span>
                          {!isLiveThinkOpen && lastLine && (
                            <span className="italic truncate text-[11px] opacity-80">
                              {lastLine}
                            </span>
                          )}
                        </div>
                        {isLiveThinkOpen && (
                          <div className={`mt-1.5 text-[11px] p-2.5 rounded-xl border font-mono whitespace-pre-line ${
                            darkMode ? 'text-[#A1A1AA] bg-[#16161A] border-[#27272D]' : 'text-[#575760] bg-[#F5F3EF] border-[#D6D2CB]'
                          }`}>
                            {liveThinking}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  <OperationsLog 
                    tools={liveTools || []} 
                    isRunning={isGenerating} 
                    defaultExpanded={false}
                    darkMode={darkMode}
                  />
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Cápsula de Entrada Acoplada al Fondo de la Columna Derecha */}
            <div className={`p-3 border-t ${darkMode ? 'border-dark-border-subtle bg-dark-surface' : 'border-light-border-subtle bg-light-surface'}`}>
              {renderInputCapsule(true)}
            </div>
          </aside>
          )}
        </div>
      ) : (
        /* ======================================================== */
        /* ESTADO INICIAL HERO CUANDO NO HAY MENSAJES (FULL WIDTH)  */
        /* ======================================================== */
        <div className="flex-1 flex flex-col justify-between h-full overflow-y-auto">
          <div className="flex-1 flex flex-col items-center justify-center p-6 max-w-5xl mx-auto w-full animate-fadeIn">
            <div className="w-full flex items-end justify-between gap-4 mb-4 px-0.5">
              <div>
                <h2 className={`text-lg font-semibold tracking-tight ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>
                  Selecciona el Estilo Audiovisual
                </h2>
                <p className={`text-xs font-medium mt-1 ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}>
                  Haz clic en el formato que deseas producir para comenzar
                </p>
              </div>
              <span className={`flex-shrink-0 text-[11px] font-semibold font-mono tabular-nums ${darkMode ? 'text-[#63636E]' : 'text-[#8A8A94]'}`}>
                {styles.length + estilosPropios.length} estilos
              </span>
            </div>

            {/* Las cards de estilo: compactas y en grilla automática, caben 8+ sin crecer hacia abajo */}
            <div className="grid gap-2.5 w-full [grid-template-columns:repeat(auto-fill,minmax(220px,1fr))]">
              {styles.map((s) => {
                const isSelected = project.estilo === s.id && !project.estiloPropioId && !project.estiloUsuarioId;
                const Icon = s.icon;
                return (
                  <button
                    key={s.id}
                    type="button"
                    title={s.desc}
                    aria-pressed={isSelected}
                    onClick={() => setProject(prev => {
                      // Un tutorial web suele ser largo: si venía de un short, arranca en 8 minutos.
                      const actual = prev.duracionObjetivo || prev.duracionSegundos;
                      // Un motion graphics es corto: si venía de un video largo, arranca en 45 s.
                      const duracion = s.id === 'tutorial-web' && actual < 300 ? 480 : s.id === 'motion-flujo' && actual > 180 ? 45 : (s.id === 'cartoon-3d' || s.id === 'libre' || s.id === 'video-propio') && actual > 180 ? 60 : actual;
                      return { ...prev, estilo: s.id, estiloPropioId: undefined, estiloUsuarioId: undefined, duracionObjetivo: duracion, duracionSegundos: duracion, palabras: Math.round(duracion * palabrasPorSegundo(s.id)) };
                    })}
                    className={`group relative flex items-start gap-3 p-3.5 rounded-panel text-left border transition-colors duration-150 ${
                      isSelected
                        ? darkMode
                          ? 'bg-trama-500/15 '
                          : 'bg-trama-600/10 '
                        : darkMode
                          ? 'bg-dark-card border-dark-border-subtle hover:border-dark-border-strong hover:bg-dark-elevated'
                          : 'bg-light-card border-light-border hover:border-light-border-strong hover:bg-light-surface'
                    }`}
                  >
                    <div className={`flex-shrink-0 p-2 rounded-control border transition-colors ${
                      isSelected
                        ? darkMode
                          ? 'bg-trama-500 text-[#F4F1EC] border-white/10'
                          : 'bg-trama-600 text-white border-black/10'
                        : darkMode
                          ? 'bg-dark-elevated text-trama-400 border-dark-border group-hover:border-dark-border-strong'
                          : 'bg-light-elevated text-trama-600 border-light-border group-hover:border-light-border-strong'
                    }`}>
                      <Icon className="w-4 h-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h4 className={`text-[13px] font-semibold leading-tight truncate ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>
                          {s.title}
                        </h4>
                        {isSelected && (
                          <Check className={`w-3.5 h-3.5 flex-shrink-0 ml-auto ${darkMode ? 'text-trama-400' : 'text-trama-600'}`} />
                        )}
                      </div>
                      <span className={`block text-[11px] font-semibold mt-0.5 truncate ${darkMode ? 'text-trama-400' : 'text-trama-600'}`}>
                        {s.tag}
                      </span>
                      <p className={`text-[11px] leading-snug mt-1.5 line-clamp-2 ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}>
                        {s.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
              {estilosPropios.map((e) => {
                const isSelected = project.estiloPropioId === e.id;
                return (
                  <div key={e.id} role="button" tabIndex={0} title={e.descripcion} aria-pressed={isSelected}
                    onClick={() => usarEstiloPropio(e)} onKeyDown={(ev) => { if (ev.key === 'Enter') usarEstiloPropio(e); }}
                    className={`group relative flex items-start gap-3 p-3.5 rounded-panel text-left border cursor-pointer transition-colors duration-150 ${
                      isSelected
                        ? darkMode
                          ? 'bg-trama-500/15 '
                          : 'bg-trama-600/10 '
                        : darkMode
                          ? 'bg-dark-card border-dark-border-subtle hover:border-dark-border-strong hover:bg-dark-elevated'
                          : 'bg-light-card border-light-border hover:border-light-border-strong hover:bg-light-surface'
                    }`}>
                    <MuestraEstilo estilo={e} alto={64} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h4 className={`text-[13px] font-semibold leading-tight truncate ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>{e.nombre}</h4>
                        {isSelected && <Check className={`w-3.5 h-3.5 flex-shrink-0 ml-auto ${darkMode ? 'text-trama-400' : 'text-trama-600'}`} />}
                      </div>
                      <span className={`block text-[11px] font-semibold mt-0.5 truncate ${darkMode ? 'text-trama-400' : 'text-trama-600'}`}>
                        Tu estilo · {e.estado === 'guardado' ? `v${e.version}` : 'borrador'}
                      </span>
                      <p className={`text-[11px] leading-snug mt-1.5 line-clamp-2 ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}>{e.descripcion}</p>
                    </div>
                    <button type="button" onClick={(ev) => { ev.stopPropagation(); setCreadorEstilo({ estilo: e }); }}
                      className={`absolute bottom-2 right-2 text-[11px] font-semibold opacity-0 group-hover:opacity-100 transition-opacity ${darkMode ? 'text-[#A1A1AA] hover:text-trama-400' : 'text-[#575760] hover:text-trama-600'}`}>
                      Editar
                    </button>
                  </div>
                );
              })}
              {estilosUsuario.map((eu) => {
                const isSelected = project.estiloUsuarioId === eu.id;
                return (
                  <div key={eu.id} role="button" tabIndex={0} title={eu.descripcion} aria-pressed={isSelected}
                    onClick={() => usarEstiloUsuario(eu)} onKeyDown={(ev) => { if (ev.key === 'Enter') usarEstiloUsuario(eu); }}
                    className={`group relative flex items-start gap-3 p-3.5 rounded-panel text-left border cursor-pointer transition-colors duration-150 ${
                      isSelected
                        ? darkMode ? 'bg-trama-500/15 ' : 'bg-trama-600/10 '
                        : darkMode ? 'bg-dark-card border-dark-border-subtle hover:border-dark-border-strong hover:bg-dark-elevated' : 'bg-light-card border-light-border hover:border-light-border-strong hover:bg-light-surface'
                    }`}>
                    <div className={`flex-shrink-0 p-2 rounded-control border ${darkMode ? 'bg-dark-elevated text-amber-400 border-dark-border' : 'bg-light-elevated text-trama-600 border-light-border'}`}>
                      <Palette className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h4 className={`text-[13px] font-semibold leading-tight truncate ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>{eu.nombre}</h4>
                        {isSelected && <Check className={`w-3.5 h-3.5 flex-shrink-0 ml-auto ${darkMode ? 'text-trama-400' : 'text-trama-600'}`} />}
                      </div>
                      <span className={`block text-[11px] font-semibold mt-0.5 truncate ${darkMode ? 'text-amber-400' : 'text-trama-600'}`}>
                        Paquete · {eu.motorBase}
                      </span>
                      <p className={`text-[11px] leading-snug mt-1.5 line-clamp-2 ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}>{eu.descripcion}</p>
                    </div>
                    <button type="button" onClick={(ev) => { ev.stopPropagation(); window.open(`http://localhost:4949/api/estilos-usuario/${encodeURIComponent(eu.id)}/exportar`, '_blank'); }}
                      title="Exportar .trama-style"
                      className={`absolute bottom-2 right-2 inline-flex items-center gap-1 text-[11px] font-semibold opacity-0 group-hover:opacity-100 transition-opacity ${darkMode ? 'text-[#A1A1AA] hover:text-amber-300' : 'text-[#575760] hover:text-trama-600'}`}>
                      <Download className="w-3 h-3" /> Exportar
                    </button>
                  </div>
                );
              })}
              {onOpenTallerEstilos ? (
                <button type="button" onClick={onOpenTallerEstilos}
                  title="Abre el Taller de Creación de Estilos en el Laboratorio (con selector de modelo, intensidad y Council)."
                  className={`group relative flex items-start gap-3 p-3.5 rounded-panel text-left border border-dashed transition-colors duration-150 ${
                    darkMode
                      ? ' hover:border-amber-400 bg-dark-card/40'
                      : ' hover:border-trama-600 hover:bg-trama-600/5 bg-light-surface/60'
                  }`}>
                  <div className={`flex-shrink-0 p-2 rounded-control border transition-colors ${
                    darkMode
                      ? 'bg-dark-elevated text-amber-400 border-dark-border group-hover:border-amber-400/60'
                      : 'bg-light-elevated text-trama-600 border-light-border group-hover:border-trama-600/60'
                  }`}>
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className={`text-[13px] font-semibold leading-tight flex items-center gap-1.5 ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>
                      <span>Nuevo estilo en Laboratorio</span>
                      <Plus className={`w-3.5 h-3.5 flex-shrink-0 ${darkMode ? 'text-amber-400' : 'text-trama-600'}`} />
                    </h4>
                    <p className={`text-[11px] leading-snug mt-1 ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}>
                      Diseña un estilo completo con IA, Council y verificación nativa.
                    </p>
                  </div>
                </button>
              ) : null}
              <input ref={importStyleRef} type="file" accept=".trama-style,.zip" className="hidden" onChange={importarPaqueteEstilo} />
              <button type="button" onClick={() => importStyleRef.current?.click()}
                title="Importa un archivo .trama-style compartido por otro creador."
                className={`group relative flex items-start gap-3 p-3.5 rounded-panel text-left border border-dashed transition-colors duration-150 ${
                  darkMode
                    ? 'border-slate-700 hover:border-amber-400/70 hover:bg-slate-800/50 bg-dark-card/30'
                    : 'border-light-border hover:border-trama-600/60 hover:bg-light-surface bg-light-surface/50'
                }`}>
                <div className={`flex-shrink-0 p-2 rounded-control border ${darkMode ? 'bg-dark-elevated text-amber-400 border-dark-border' : 'bg-light-elevated text-trama-600 border-light-border'}`}>
                  <Upload className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className={`text-[13px] font-semibold leading-tight ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>Importar .trama-style</h4>
                  <p className={`text-[11px] leading-snug mt-1 ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}>
                    {importError ? <span className="text-red-400">{importError}</span> : 'Carga en un clic un estilo exportado.'}
                  </p>
                </div>
              </button>
              <button type="button" onClick={() => setCreadorEstilo({ estilo: null })}
                title="Cuéntale a la IA cómo quieres tus videos y crea tu propio estilo visual; se guarda y lo puedes seguir afinando o eliminar."
                className={`group relative flex items-start gap-3 p-3.5 rounded-panel text-left border border-dashed transition-colors duration-150 ${
                  darkMode
                    ? ' hover:border-trama-400 hover:bg-trama-500/10 bg-dark-card/40'
                    : ' hover:border-trama-600 hover:bg-trama-600/5 bg-light-surface/60'
                }`}>
                <div className={`flex-shrink-0 p-2 rounded-control border transition-colors ${
                  darkMode
                    ? 'bg-dark-elevated text-trama-400 border-dark-border group-hover:border-trama-400/60'
                    : 'bg-light-elevated text-trama-600 border-light-border group-hover:border-trama-600/60'
                }`}>
                  <Palette className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className={`text-[13px] font-semibold leading-tight flex items-center gap-1.5 ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>
                    <span>Crea tu propio estilo visual</span>
                    <Plus className={`w-3.5 h-3.5 flex-shrink-0 ${darkMode ? 'text-trama-400' : 'text-trama-600'}`} />
                  </h4>
                  <span className={`block text-[11px] font-semibold mt-0.5 truncate ${darkMode ? 'text-trama-400' : 'text-trama-600'}`}>Diseñado contigo y la IA</span>
                  <p className={`text-[11px] leading-snug mt-1.5 line-clamp-2 ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}>Dile cómo quieres tus videos y la IA arma tu estilo; lo afinas pidiendo cambios y queda guardado.</p>
                </div>
              </button>
            </div>
            {creadorEstilo ? (
              <EstiloPropioCreator estilo={creadorEstilo.estilo} model={selectedModel}
                onClose={() => setCreadorEstilo(null)} onChange={actualizarEstiloPropio} onUse={(e) => { usarEstiloPropio(e); setCreadorEstilo(null); }}
                onDelete={(id) => { setEstilosPropios((l) => l.filter((x) => x.id !== id)); if (project.estiloPropioId === id) setProject((p) => ({ ...p, estiloPropioId: undefined })); }} />
            ) : null}
          </div>

          {/* Franja de estado del Modo Creador cuando está encendido */}
          {project.modoCreador && (
            <div className="w-full max-w-5xl mx-auto px-6 mb-2 animate-fadeIn">
              <div className={`rounded-panel border px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${
                darkMode
                  ? 'border-trama-500/35 bg-dark-card text-[#F4F1EC]'
                  : 'border-trama-600/30 bg-light-card text-[#141417]'
              }`}>
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className={`inline-flex items-center gap-1.5 font-semibold ${darkMode ? 'text-trama-400' : 'text-trama-600'}`}>
                    <Flame className="w-3.5 h-3.5" />
                    Modo Creador activo
                  </span>
                  <span className={darkMode ? 'text-[#63636E]' : 'text-[#8A8A94]'}>·</span>
                  <span className={`truncate ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}>
                    {creadorEstado?.nicho?.nombre
                      ? <>Nicho: <strong className={darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}>{creadorEstado.nicho.nombre}</strong></>
                      : 'Sin nicho fijo (deducirá tendencias desde tu tema)'}
                  </span>
                  {creadorEstado?.tiktok?.conectado && (
                    <>
                      <span className={darkMode ? 'text-[#63636E]' : 'text-[#8A8A94]'}>·</span>
                      <span className={`font-medium inline-flex items-center gap-1 ${darkMode ? 'text-emerald-400' : 'text-emerald-700'}`}>
                        <TrendingUp className="w-3 h-3" />
                        TikTok {creadorEstado.tiktok.handle}
                        {creadorEstado.cuentaPropiaResumen?.analisis?.tieneDatos
                          ? ` (mediana ${creadorEstado.cuentaPropiaResumen.analisis.medianaVistas.toLocaleString('es')})`
                          : ''}
                      </span>
                    </>
                  )}
                  {(creadorEstado?.cuentaPropiaResumen?.analisis?.alertasFatiga?.length || 0) > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-clip border text-[11px] font-semibold ${
                        darkMode
                          ? 'bg-trama-500/15 text-trama-300'
                          : 'bg-trama-600/10 text-trama-700'
                      }`}
                      title={creadorEstado?.cuentaPropiaResumen?.analisis?.alertasFatiga?.[0]?.mensaje}
                    >
                      Fatiga de fórmula detectada
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className={`text-[11px] hidden sm:inline ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}>
                    Te recomendará tema y fórmula antes de producir
                  </span>
                  {onOpenCreadorSettings && (
                    <button
                      type="button"
                      onClick={onOpenCreadorSettings}
                      className="px-2.5 py-1 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                    >
                      <Settings2 className="w-3 h-3 text-amber-400" />
                      Configurar
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Sugerencias en Arrastre Horizontal (si Modo Creador está ON y hay tendencias detectadas, las prioriza) */}
          <div className="w-full max-w-5xl mx-auto px-6 mb-2 relative group">
            <div className={`absolute left-6 top-0 bottom-0 w-8 bg-gradient-to-r to-transparent pointer-events-none z-10 ${darkMode ? 'from-dark-base' : 'from-light-base'}`} />
            <div className={`absolute right-6 top-0 bottom-0 w-8 bg-gradient-to-l to-transparent pointer-events-none z-10 ${darkMode ? 'from-dark-base' : 'from-light-base'}`} />

            <div 
              ref={scrollContainerRef}
              onMouseDown={handleMouseDown}
              onMouseLeave={handleMouseLeave}
              onMouseUp={handleMouseUp}
              onMouseMove={handleMouseMove}
              onWheel={(e) => {
                if (scrollContainerRef.current) {
                  scrollContainerRef.current.scrollLeft += e.deltaY;
                }

              }}
              className={`flex items-center space-x-2 overflow-x-auto no-scrollbar py-2 px-3 select-none ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              {(() => {
                const tendenciasChips = project.modoCreador
                  ? [
                      ...(creadorEstado?.ultimoPulsoResumen?.topClusters || []).map((c) => `🔥 Tendencia (${c.outlierMax}x): ${c.tema}`),
                      ...(creadorEstado?.ultimoPulsoResumen?.topCisnes || []).map((c) => `⚡ Cisne negro (${c.outlierMax}x): ${c.tema}`),
                      ...(creadorEstado?.ultimoPulsoResumen?.senalesExternas || []).slice(0, 3).map((s) => `🌐 ${s.titulo}`)
                    ]
                  : [];
                const lista = tendenciasChips.length > 0 ? tendenciasChips : minimalistRecommendations;
                return lista.map((rec, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleCardClick(rec.replace(/^(?:🔥 Tendencia \([^)]+\): |⚡ Cisne negro \([^)]+\): |🌐 )/, ''))}
                    className={`flex-shrink-0 px-3.5 py-1.5 rounded-control text-xs font-medium border transition-colors active:scale-[0.98] ${
                      darkMode
                        ? 'text-[#A1A1AA] hover:text-[#F4F1EC] bg-dark-card hover:bg-dark-elevated border-dark-border hover:border-trama-500/50'
                        : 'text-[#575760] hover:text-[#141417] bg-light-card hover:bg-light-elevated border-light-border hover:border-trama-600/50'
                    }`}
                  >
                    {rec}
                  </button>
                ));
              })()}
            </div>
          </div>

          {/* Barra de Entrada al Fondo en Hero */}
          <div className={`w-full p-4 border-t z-20 ${
            darkMode ? 'border-dark-border-subtle bg-dark-surface' : 'border-light-border-subtle bg-light-surface'
          }`}>
            <div className="w-full max-w-5xl mx-auto">
              {renderInputCapsule(false)}
            </div>
          </div>
        </div>
      )}

      {/* Drawer Lateral Copiloto */}
      {copilotOpen && (
        <aside className={`w-[380px] flex-shrink-0 flex flex-col h-full border-l select-text z-40 transition-colors ${
          darkMode ? 'bg-dark-surface border-dark-border shadow-trama-modal' : 'bg-light-card border-light-border shadow-trama-light-float'
        } absolute right-0 top-0 bottom-0`}>
          <div className={`p-4 border-b flex items-center justify-between select-none ${darkMode ? 'border-dark-border-subtle' : 'border-light-border-subtle'}`}>
            <div className="flex items-center space-x-2">
              <Sparkles className={`w-4 h-4 ${darkMode ? 'text-trama-400' : 'text-trama-600'}`} />
              <h3 className={`text-[11px] font-semibold ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>
                Detalles Técnicos del Pipeline
              </h3>
            </div>
            <button
              onClick={() => setCopilotOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
            <div className={`p-3 rounded-panel border space-y-1.5 ${darkMode ? 'bg-dark-card border-dark-border-subtle' : 'bg-light-surface border-light-border-subtle'}`}>
              <span className={`font-semibold block ${darkMode ? 'text-trama-400' : 'text-trama-600'}`}>Configuración de Proyecto</span>
              <p className={darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}>Estilo: <strong className={darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}>{project.estilo}</strong></p>
              <p className={darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}>Formato: <strong className={darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}>{project.formato === 'horizontal' ? '16:9 YouTube' : '9:16 Shorts'}</strong></p>
              <p className={darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}>Duración: <strong className={`font-mono tabular-nums ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>{project.duracionSegundos}s ({project.palabras} palabras)</strong></p>
              <p className={darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}>Locución: <strong className={darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}>{project.vozModo === 'elevenlabs' ? `ElevenLabs (${project.vozSeleccionada})` : project.vozModo === 'ai-studio' ? `Gemini Flash (${project.vozSeleccionada})` : 'Audio Propio'}</strong></p>
              <p className={darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}>Modelo IA: <strong className={darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}>{selectedModel} ({aiSpeed})</strong></p>
            </div>

            <div className={`p-3 rounded-panel border space-y-1.5 ${darkMode ? 'bg-dark-card border-dark-border-subtle' : 'bg-light-surface border-light-border-subtle'}`}>
              <span className={`font-semibold block ${darkMode ? 'text-emerald-400' : 'text-emerald-700'}`}>Hardware & Render</span>
              <p className={darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}>Engine: <strong className={darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}>Remotion WebCodecs GPU Metal</strong></p>
              <p className={darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}>Target Audio: <strong className={`font-mono tabular-nums ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>-16.0 LUFS · -1.5 dBTP</strong></p>
              <p className={darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}>Subtítulos: <strong className={darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}>Whisper Word-Level Alignment</strong></p>
            </div>
          </div>
        </aside>
      )}
      {/* Lightbox de croquis B/N ampliado */}
      <CroquisLightboxModal item={zoomedCroquis} onClose={() => setZoomedCroquis(null)} />
    </div>
  );
};

function formatElapsed(ms: number): string {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return minutes > 0 ? `${minutes} min ${remainder} s` : `${remainder} s`;
}
