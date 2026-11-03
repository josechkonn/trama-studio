import React, { useState, useRef, useEffect } from 'react';
import { 
  Sparkles, 
  Tv, 
  Box, 
  Smile, 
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
  Play,
  Sliders,
  Check,
  MonitorPlay,
  FolderOpen,
  Paperclip,
  Activity,
  FileCode,
  Compass
} from 'lucide-react';
import { ChatMessage, VideoProject, VideoStyleId, VoiceMode, AISpeed, TripoConfig, TripoTaskData, Model3DItem, StageFase, ToolCall } from '../types';
import { LiveMonitor } from './LiveMonitor';
import { PanelIdea } from './panels/PanelIdea';
import { PanelGuion } from './panels/PanelGuion';
import { PanelVoz } from './panels/PanelVoz';
import { PanelEntrega } from './panels/PanelEntrega';
import { FormattedChatMessage } from './FormattedChatMessage';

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

    let animId: number;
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
        ctx.strokeStyle = isSuccess ? color : '#F59E0B';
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
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 1.2;
        ctx.globalAlpha = 0.6;
        ctx.beginPath();
        ctx.moveTo(cx - 70, scanY);
        ctx.lineTo(cx + 70, scanY);
        ctx.stroke();
      }

      ctx.globalAlpha = 1.0;
      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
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
}

export const OperationsLog: React.FC<OperationsLogProps> = ({
  tools,
  isRunning = false,
  defaultExpanded = false
}) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  const activeTool = [...tools].reverse().find(t => t.status === 'running') || tools[tools.length - 1];

  const getToolActionLabel = (t?: ToolCall) => {
    if (!t) return 'Iniciando operaciones con Antigravity';
    if (t.progressText) return t.progressText;
    if (t.name.includes('read') || t.operation === 'read') return `Lee ${t.target || t.input?.path || 'archivo'}`;
    if (t.name.includes('antigravity') || t.operation === 'ai') return `Consulta Antigravity`;
    if (t.name.includes('cifras') || t.name.includes('python') || t.operation === 'exec') return `Comando ${t.target || t.name}`;
    if (t.name.includes('write') || t.operation === 'write') return `Escribe ${t.target || t.input?.path || 'archivo'}`;
    return t.target || t.name;
  };

  const getToolIcon = (t: ToolCall) => {
    const isRead = t.operation === 'read' || t.name.includes('read');
    const isWrite = t.operation === 'write' || t.name.includes('write');
    const isExec = t.operation === 'exec' || t.name.includes('python') || t.name.includes('command');
    const isSearch = t.operation === 'search' || t.name.includes('search');

    if (isRead) return '◔ Lee';
    if (isWrite) return '✏ Escribe';
    if (isSearch) return '⌕ Busca';
    if (isExec) return '›_ Comando';
    return '⚡';
  };

  if (!tools || tools.length === 0) {
    if (!isRunning) return null;
    return (
      <div className="flex items-center space-x-2 text-xs font-mono text-slate-400 py-1 select-none">
        <span className="text-slate-500 font-bold">›</span>
        <span className="truncate">Iniciando sesión con Antigravity...</span>
      </div>
    );
  }

  return (
    <div className="py-1 select-none font-mono text-xs">
      {/* Cabecera estilo Sloth: › Trabajó · N pasos */}
      <div 
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex items-center space-x-2 cursor-pointer text-slate-400 hover:text-slate-200 transition-colors py-0.5 group"
      >
        <span className="text-slate-400 group-hover:text-slate-200 font-bold transition-transform">
          {isExpanded ? '▾' : '›'}
        </span>

        {isRunning ? (
          <span className="text-slate-200 truncate font-mono">
            Trabajando · {getToolActionLabel(activeTool)}...
          </span>
        ) : (
          <span className="text-slate-400 truncate font-mono">
            Trabajó · {tools.length} {tools.length === 1 ? 'paso' : 'pasos'}
          </span>
        )}
      </div>

      {/* Detalle extendido: líneas de texto limpias sin cuadros, sin fondos y sin colores */}
      {isExpanded && (
        <div className="mt-1 pl-4 space-y-1 text-[11px] font-mono text-slate-400 animate-fadeIn border-l border-slate-800/80">
          {tools.map((t) => {
            const isRun = t.status === 'running';
            const iconText = getToolIcon(t);

            return (
              <div key={t.id} className="flex items-baseline space-x-2 truncate py-0.5">
                <span className="text-slate-500 flex-shrink-0 font-medium">
                  {iconText}
                </span>
                <span className={`truncate ${isRun ? 'text-slate-200 font-semibold' : 'text-slate-400'}`}>
                  {t.target || t.name}
                </span>
                {isRun && t.progressText && (
                  <span className="text-slate-400 text-[10px] truncate">
                    · {t.progressText}
                  </span>
                )}
                {t.output && !isRun && (
                  <span className="text-slate-600 truncate text-[10px]">
                    · {t.output}
                  </span>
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
  onSendMessage: (text: string, options?: { model?: string; capacity?: 'low' | 'medium' | 'high'; attachments?: string[] }) => void;
  onTriggerRender: () => void;
  onStartPipeline?: (voice?: string) => void;
  isGenerating: boolean;
  liveTools?: ToolCall[];
  selectedModel?: string;
  setSelectedModel?: (m: string) => void;
  isMonitorOpen?: boolean;
  setIsMonitorOpen?: (open: boolean) => void;
  onAdd3DModel?: (model: Model3DItem) => void;
  onNavigateTo3D?: () => void;
}

export const StudioDirector: React.FC<StudioDirectorProps> = ({
  darkMode,
  project,
  setProject,
  onSendMessage,
  onTriggerRender,
  onStartPipeline,
  isGenerating,
  liveTools = [],
  selectedModel = 'gemini-3.8-flash',
  setSelectedModel,
  onAdd3DModel,
  onNavigateTo3D
}) => {
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [expandedThinking, setExpandedThinking] = useState<Record<string, boolean>>({});
  const [aiSpeed, setAiSpeed] = useState<AISpeed>('fast');
  const [aiDropdownOpen, setAiDropdownOpen] = useState(false);
  const [hoveredModelId, setHoveredModelId] = useState<string | null>(null);
  const [aiCapacity, setAiCapacity] = useState<'low' | 'medium' | 'high'>('medium');
  const aiDropdownRef = useRef<HTMLDivElement>(null);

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
    entrega: 'Etapa 5 · Entrega Final'
  };

  // Ancho y Estado Colapsable del Chat Director
  const [chatWidth, setChatWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('focal_chat_width');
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
        try { localStorage.setItem('focal_chat_width', newWidth.toString()); } catch {}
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
    const saved = localStorage.getItem('focal_tripo_config');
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
  const tripoDropdownRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Escuchar actualizaciones de Tripo desde SettingsModal
  useEffect(() => {
    const handleTripoUpdate = (e: any) => {
      if (e.detail) setTripoConfig(e.detail);
    };
    window.addEventListener('focal_tripo_updated', handleTripoUpdate);
    return () => window.removeEventListener('focal_tripo_updated', handleTripoUpdate);
  }, []);

  // Cierra los dropdowns al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (aiDropdownRef.current && !aiDropdownRef.current.contains(e.target as Node)) {
        setAiDropdownOpen(false);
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
      id: 'el-diff', 
      title: 'Noticiero El Diff', 
      desc: 'Sátira tecnológica con presentadores, placas y cortes de ritmo ágil.',
      tag: 'Broadcast Satírico',
      icon: Tv
    },
    { 
      id: 'reel-collage', 
      title: 'Reel Collage', 
      desc: 'Formato vertical 9:16 con recortes dinámicos y stickers.',
      tag: 'Alta Retención Shorts',
      icon: Smile
    },
    { 
      id: 'documental-ev1', 
      title: 'Documental EV-1', 
      desc: 'Ensayo audiovisual de ritmo cinematográfico con fotos de archivo.',
      tag: 'Estilo Archivo & Datos',
      icon: FileText
    }
  ];

  const handleSend = (textToSend?: string) => {
    const text = textToSend || inputText;
    const currentAttachments = [...(project.imagenesAdjuntas || [])];
    if (!text.trim() && currentAttachments.length === 0) return;

    if (tripoModeActive && tripoConfig.enabled) {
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

  const handleGenerateTripo3D = async (customPrompt?: string) => {
    const promptToUse = customPrompt || tripoPrompt || inputText;
    if (!promptToUse.trim()) return;

    const taskId = `tripo_${Date.now()}`;
    const initialTaskData: TripoTaskData = {
      taskId,
      status: 'running',
      progress: 15,
      prompt: promptToUse,
      type: tripoGenerationType === 'image' && project.imagenesAdjuntas.length > 0 ? 'image-to-model' : 'text-to-model'
    };

    const initialMsg: ChatMessage = {
      id: `msg_3d_${Date.now()}`,
      sender: 'agent',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      text: `🎲 **Generador 3D Tripo Activado**\nIniciando modelado volumétrico procedural PBR a partir de: *"${promptToUse}"*...`,
      tripoTask: initialTaskData
    };

    setProject(prev => ({
      ...prev,
      messages: [...(prev.messages || []), initialMsg]
    }));

    setTripoDropdownOpen(false);

    try {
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

      const realTaskId = data.taskId;

      let pollInterval = setInterval(async () => {
        try {
          const pollRes = await fetch(`http://localhost:4949/api/tripo/task/${realTaskId}`);
          const pollData = await pollRes.json();

          if (pollData.success && pollData.task) {
            const task = pollData.task;
            const progress = task.progress || 50;

            setProject(prev => ({
              ...prev,
              messages: (prev.messages || []).map(m => {
                if (m.id === initialMsg.id) {
                  return {
                    ...m,
                    tripoTask: {
                      ...m.tripoTask!,
                      taskId: realTaskId,
                      progress,
                      status: task.status === 'success' ? 'success' : task.status === 'failed' ? 'failed' : 'running',
                      modelUrl: task.output?.model,
                      renderedFaces: task.output?.rendered_faces || 32400,
                      renderedVertices: task.output?.rendered_vertices || 21500,
                      localPath: pollData.localPath
                    }
                  };
                }
                return m;
              })
            }));

            if (task.status === 'success') {
              clearInterval(pollInterval);
              const glbFileName = pollData.fileName || `tripo_${realTaskId}.glb`;
              const localPath = `/Volumes/Externo/FOCAL Studio Workspace/modelos-3d/${glbFileName}`;

              if (onAdd3DModel) {
                onAdd3DModel({
                  id: `m3d_${realTaskId}`,
                  nombre: `Tripo 3D: ${promptToUse.substring(0, 32)}`,
                  categoria: 'Tripo AI 3D',
                  formato: 'GLTF / GLB',
                  vertices: task.output?.rendered_vertices || 24500,
                  caras: task.output?.rendered_faces || 38200,
                  fecha: 'Hoy',
                  descripcion: `Modelo 3D volumétrico generado por Tripo AI (${tripoConfig.modelVersion}) con PBR y texturas 2K.`,
                  colorPrimario: '#38BDF8',
                  geometria: 'glb-model',
                  codigoSnippet: `// Carga GLB en R3F:\nconst { scene } = useGLTF('${localPath}');\nreturn <primitive object={scene} />;`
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
              tripoTask: { ...m.tripoTask!, status: 'failed' }
            };
          }
          return m;
        })
      }));
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (uploadEvent) => {
          const res = uploadEvent.target?.result as string;
          if (res) {
            setProject(prev => ({
              ...prev,
              imagenesAdjuntas: [...(prev.imagenesAdjuntas || []), res]
            }));
          }
        };
        reader.readAsDataURL(file);
      } else if (file.type.startsWith('video/')) {
        setProject(prev => ({
          ...prev,
          imagenesAdjuntas: [...(prev.imagenesAdjuntas || []), `video:${file.name}`]
        }));
      } else {
        const docName = `doc:${file.name}`;
        setProject(prev => ({
          ...prev,
          imagenesAdjuntas: [...(prev.imagenesAdjuntas || []), docName]
        }));
      }
    });

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeImage = (index: number) => {
    setProject(prev => ({
      ...prev,
      imagenesAdjuntas: (prev.imagenesAdjuntas || []).filter((_, i) => i !== index)
    }));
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

  const aiModelsDetailed = [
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

  const currentModelObj = aiModelsDetailed.find(m => m.id === selectedModel) || aiModelsDetailed[0];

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

  // Renderizador del Selector de Motor de IA con Capacidad
  const renderAiSelector = (inHeader: boolean = false) => (
    <div className="relative flex-shrink-0" ref={aiDropdownRef}>
      <button
        type="button"
        onClick={() => setAiDropdownOpen(!aiDropdownOpen)}
        className={`rounded-xl border flex items-center space-x-1.5 transition-all font-bold ${
          inHeader 
            ? 'px-2 py-1 text-xs' 
            : 'px-2.5 py-1.5 text-xs'
        } ${
          aiDropdownOpen
            ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md ring-2 ring-amber-400/40'
            : 'bg-[#111625] border-slate-700 text-slate-200 hover:border-amber-400/80 hover:bg-slate-800'
        }`}
        title="Cambiar Motor de IA y Capacidad de Razonamiento"
      >
        <Cpu className={`w-3.5 h-3.5 ${aiDropdownOpen ? 'text-slate-950' : 'text-amber-400'}`} />
        <span className="font-extrabold text-[11px]">{currentModelObj.shortName}</span>
        <span className="text-slate-600">·</span>
        <span className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${
          aiDropdownOpen ? 'bg-slate-950 text-amber-400' : 'bg-amber-500/20 text-amber-300'
        }`}>
          {aiCapacity === 'low' ? 'Baja' : aiCapacity === 'high' ? 'Alta' : 'Media'}
        </span>
        <ChevronDown className={`w-3 h-3 ${aiDropdownOpen ? 'rotate-180 text-slate-950' : 'text-slate-400'}`} />
      </button>

      {/* Popover de Modelos */}
      {aiDropdownOpen && (
        <div 
          onMouseLeave={() => setHoveredModelId(null)}
          className={`absolute ${
            inHeader ? 'top-full right-0 mt-2' : 'bottom-full left-0 mb-2'
          } w-64 rounded-2xl bg-[#0D121F] border border-slate-600/90 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] ring-1 ring-white/10 p-2 z-50 animate-fadeIn space-y-1.5 select-none`}
        >
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-700/80 px-2 pt-1">
            <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider flex items-center space-x-1.5">
              <Cpu className="w-3.5 h-3.5 text-amber-400" />
              <span>Motor de IA</span>
            </span>
            <span className="text-[9px] text-amber-400 font-mono font-bold">Antigravity</span>
          </div>

          <div className="space-y-1">
            {aiModelsDetailed.map((m) => {
              const isSelected = selectedModel === m.id;
              const isHovered = hoveredModelId === m.id;
              return (
                <div
                  key={m.id}
                  onMouseEnter={() => setHoveredModelId(m.id)}
                  onClick={() => {
                    if (setSelectedModel) setSelectedModel(m.id);
                    if (!m.capacities.some(c => c.id === aiCapacity)) {
                      setAiCapacity(m.capacities[0].id as any);
                    }
                  }}
                  className={`relative flex items-center justify-between px-2.5 py-1.5 rounded-xl border cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-semibold'
                      : isHovered
                        ? 'bg-[#1A2236] border-slate-600 text-white'
                        : 'bg-[#111726] border-slate-800 text-slate-200'
                  }`}
                >
                  <div className="flex items-center space-x-2">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    <span className="text-xs font-bold text-slate-100">{m.name}</span>
                  </div>
                  <div className="flex items-center space-x-1">
                    {isSelected && <Check className="w-3.5 h-3.5 text-amber-400 mr-1" />}
                    <ChevronRight className="w-3 h-3 text-slate-500" />
                  </div>

                  {/* Submenú de Capacidad al Hover */}
                  {isHovered && (
                    <div className={`absolute ${
                      inHeader ? 'right-full top-0 mr-1.5' : 'left-full top-0 ml-1.5'
                    } w-32 rounded-2xl bg-[#0D121F] border border-slate-600/90 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] p-1.5 z-50 space-y-1 animate-fadeIn select-none`}>
                      <div className="px-2 py-1 text-[9px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                        Velocidad
                      </div>
                      {m.capacities.map((cap) => {
                        const isCapActive = isSelected && aiCapacity === cap.id;
                        return (
                          <button
                            key={cap.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (setSelectedModel) setSelectedModel(m.id);
                              setAiCapacity(cap.id as any);
                              setAiDropdownOpen(false);
                              setHoveredModelId(null);
                            }}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                              isCapActive
                                ? 'bg-amber-500 text-slate-950 font-bold border-amber-400'
                                : 'bg-[#111726] border-slate-800 text-slate-200 hover:bg-[#1A2236] hover:text-white'
                            }`}
                          >
                            <span>{cap.label}</span>
                            {isCapActive && <Check className="w-3.5 h-3.5 flex-shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  // Renderizador unificado y reutilizable de la cápsula de prompt input
  const renderInputCapsule = (isSidebar: boolean = false) => (
    <div className={`w-full rounded-2xl border transition-all shadow-2xl p-3 flex flex-col space-y-2.5 ${
      darkMode 
        ? 'bg-[#0B0F19] border-slate-700 focus-within:border-amber-400 focus-within:ring-1 focus-within:ring-amber-400/40' 
        : 'bg-white border-slate-300 focus-within:border-amber-400'
    }`}>
      {/* Vista previa de adjuntos */}
      {project.imagenesAdjuntas && project.imagenesAdjuntas.length > 0 && (
        <div className="flex items-center space-x-2 px-1 overflow-x-auto py-1">
          {project.imagenesAdjuntas.map((item, idx) => (
            <div key={idx} className="relative h-9 rounded-xl overflow-hidden border border-slate-700/80 flex-shrink-0 group shadow-md flex items-center bg-[#0D121F] px-2.5 space-x-2">
              {item.startsWith('data:image') ? (
                <img src={item} alt="Adjunto" className="w-5 h-5 object-cover rounded flex-shrink-0" />
              ) : item.startsWith('video:') ? (
                <div className="w-5 h-5 rounded bg-slate-800 text-slate-300 flex items-center justify-center flex-shrink-0">
                  <Film className="w-3.5 h-3.5" />
                </div>
              ) : (
                <div className="w-5 h-5 rounded bg-slate-800 text-slate-300 flex items-center justify-center flex-shrink-0">
                  <FileText className="w-3.5 h-3.5" />
                </div>
              )}
              <span className="text-[11px] text-slate-200 max-w-[120px] truncate font-medium">
                {item.startsWith('video:') ? item.replace('video:', '') : item.startsWith('doc:') ? item.replace('doc:', '') : (item.startsWith('data:') ? `Imagen ${idx + 1}` : item)}
              </span>
              <button
                type="button"
                onClick={() => removeImage(idx)}
                className="p-1 rounded text-slate-400 hover:text-slate-200 transition-colors flex-shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Fila Superior: Adjuntar + [Selector IA si NO es sidebar] + Input Texto + Enviar */}
      <div className="flex items-center space-x-2 w-full">
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileUpload}
          accept="image/*,video/*,.pdf,.txt,.md,.json,.doc,.docx"
          multiple
          className="hidden"
        />

        {/* Botón de Adjuntar */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors flex-shrink-0 relative"
          title="Añadir imagen, video o documento"
        >
          <Paperclip className="w-4 h-4" />
          {project.imagenesAdjuntas && project.imagenesAdjuntas.length > 0 && (
            <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-slate-200 text-slate-950 text-[9px] font-black flex items-center justify-center">
              {project.imagenesAdjuntas.length}
            </span>
          )}
        </button>

        {/* Selector de IA solo en el Hero central; en el chat lateral se ubica en el header superior */}
        {!isSidebar && renderAiSelector(false)}

        {/* Input de Texto */}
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
          placeholder={isSidebar ? "Responde, pide un cambio, pega una imagen o suelta un archivo…" : "Escribe la idea, premisa o tema para tu video..."}
          className="flex-1 bg-transparent border-none text-xs md:text-sm text-slate-100 placeholder-slate-400 focus:outline-none px-2 min-w-0"
        />

        <button
          type="button"
          onClick={() => handleSend()}
          disabled={(!inputText.trim() && (!project.imagenesAdjuntas || project.imagenesAdjuntas.length === 0)) || isGenerating}
          className="p-2 rounded-xl bg-amber-500 text-slate-950 disabled:opacity-40 hover:bg-amber-400 transition-colors flex-shrink-0 shadow-md font-bold"
          title="Enviar al Director"
        >
          {isGenerating ? <RotateCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </div>

      {/* Fila Inferior: 3D Tripo + Formato + Duración + Voz (SOLO en pantalla inicial central, NUNCA en el sidebar derecho) */}
      {!isSidebar && (
        <div className={`flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80 text-[11px]`}>
          {/* Selector de Modo 3D Tripo */}
          <div className="relative" ref={tripoDropdownRef}>
          <button
            type="button"
            onClick={() => setTripoDropdownOpen(!tripoDropdownOpen)}
            className={`px-2.5 py-1 rounded-xl border flex items-center space-x-1.5 transition-all font-bold ${
              tripoModeActive && tripoConfig.enabled
                ? 'bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 border-amber-300 shadow-md ring-1 ring-amber-400/40'
                : 'bg-[#111625] border-slate-700 text-slate-300 hover:border-amber-400/80'
            }`}
            title="Configurar Generación 3D con Tripo AI"
          >
            <Box className={`w-3.5 h-3.5 ${tripoModeActive && tripoConfig.enabled ? 'text-slate-950' : 'text-amber-400'}`} />
            <span>3D Tripo</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {/* Popover Tripo */}
          {tripoDropdownOpen && (
            <div className="absolute bottom-full left-0 mb-2 w-72 rounded-2xl bg-[#0D121F] border border-slate-600/90 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] p-3 z-50 animate-fadeIn space-y-3 select-none">
              <div className="flex items-center justify-between pb-2 border-b border-slate-700/80">
                <span className="text-xs font-bold text-slate-200 flex items-center space-x-1.5">
                  <Box className="w-4 h-4 text-amber-400" />
                  <span>Generador Tripo 3D AI</span>
                </span>
                <span className="text-[10px] font-mono text-amber-400 font-bold">
                  {tripoConfig.modelVersion}
                </span>
              </div>

              {!tripoConfig.enabled ? (
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Módulo Tripo 3D inactivo. Puedes habilitarlo en Opciones & Configuración.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const updated = { ...tripoConfig, enabled: true };
                      setTripoConfig(updated);
                      localStorage.setItem('focal_tripo_config', JSON.stringify(updated));
                      window.dispatchEvent(new CustomEvent('focal_tripo_updated', { detail: updated }));
                      setTripoModeActive(true);
                    }}
                    className="w-full py-1.5 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors"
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
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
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
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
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

        {/* Formato */}
        <div className="flex items-center space-x-1 bg-[#111625] border border-slate-700 rounded-xl px-2 py-1 text-slate-300">
          {project.formato === 'horizontal' ? (
            <Monitor className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
          ) : (
            <Smartphone className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
          )}
          <select
            value={project.formato}
            onChange={(e) => setProject(prev => ({ ...prev, formato: e.target.value as any }))}
            className="bg-transparent text-[11px] font-bold text-slate-200 outline-none cursor-pointer"
          >
            <option value="horizontal" className="bg-[#0D121F] text-slate-200">16:9 YouTube</option>
            <option value="vertical" className="bg-[#0D121F] text-slate-200">9:16 Shorts</option>
          </select>
        </div>

        {/* Duración */}
        <div className="flex items-center space-x-1 bg-[#111625] border border-slate-700 rounded-xl px-2 py-1 text-slate-300">
          <Clock className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
          <select
            value={project.duracionSegundos}
            onChange={(e) => {
              const secs = Number(e.target.value);
              setProject(prev => ({ ...prev, duracionSegundos: secs, palabras: Math.round(secs * 3.7) }));
            }}
            className="bg-transparent text-[11px] font-bold text-slate-200 outline-none cursor-pointer"
          >
            <option value={30} className="bg-[#0D121F] text-slate-200">30s (~110 pal)</option>
            <option value={60} className="bg-[#0D121F] text-slate-200">60s (~220 pal)</option>
            <option value={90} className="bg-[#0D121F] text-slate-200">90s (~330 pal)</option>
            <option value={120} className="bg-[#0D121F] text-slate-200">2 min (~440 pal)</option>
            <option value={180} className="bg-[#0D121F] text-slate-200">3 min (~660 pal)</option>
          </select>
        </div>

        {/* Voz */}
        <div className="flex items-center space-x-1 bg-[#111625] border border-slate-700 rounded-xl px-2 py-1 text-slate-300">
          <Mic className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
          <select
            value={project.vozModo}
            onChange={(e) => setProject(prev => ({ ...prev, vozModo: e.target.value as VoiceMode }))}
            className="bg-transparent text-[11px] font-bold text-slate-200 outline-none cursor-pointer"
          >
            <option value="ai-studio" className="bg-[#0D121F] text-slate-200">Voz: IA ({project.vozSeleccionada})</option>
            <option value="custom-upload" className="bg-[#0D121F] text-slate-200">Voz: Propia (WAV)</option>
          </select>
        </div>
      </div>
      )}
    </div>
  );

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden select-none relative bg-transparent">
      {hasMessages ? (
        /* ======================================================== */
        /* LAYOUT DOS COLUMNAS: ESPACIO PRINCIPAL (IZQ) + CHAT (DER)*/
        /* ======================================================== */
        <div className="flex-1 flex overflow-hidden">
          {/* COLUMNA PRINCIPAL IZQUIERDA: La sección activa en la que está */}
          <div className="flex-1 flex flex-col h-full overflow-hidden relative min-w-0">
            {/* Sub-barra superior limpia sin cards duplicadas */}
            <div className={`px-4 sm:px-6 py-2.5 border-b flex items-center justify-between select-none ${
              darkMode ? 'bg-dark-surface/40 border-slate-800' : 'bg-light-surface/60 border-slate-200'
            } backdrop-blur-xl z-20`}>
              <div className="flex items-center space-x-3 min-w-0">
                <span className="text-xs font-black text-amber-400 uppercase tracking-widest flex items-center space-x-1.5 flex-shrink-0">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>{sectionTitles[activeSection]}</span>
                </span>
                <span className="text-slate-600 font-bold hidden sm:inline">·</span>
                <span className="text-xs text-slate-300 font-semibold truncate hidden sm:inline">
                  {project.titulo}
                </span>
              </div>

              <div className="flex items-center space-x-2 sm:space-x-3 flex-shrink-0">
                <div className="flex items-center space-x-2 px-2.5 sm:px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-[11px] text-slate-300 shadow-sm">
                  <span className={`w-2 h-2 rounded-full ${isGenerating ? 'bg-amber-400 animate-ping' : 'bg-emerald-400'}`} />
                  <span className="font-medium hidden sm:inline">{isGenerating ? 'Antigravity Procesando...' : `Antigravity · ${currentModelObj.shortName}`}</span>
                  <span className="font-medium sm:hidden">{isGenerating ? 'Procesando...' : currentModelObj.shortName}</span>
                </div>

                <button
                  type="button"
                  onClick={() => setCopilotOpen(!copilotOpen)}
                  className={`p-1.5 rounded-xl border transition-all ${
                    copilotOpen
                      ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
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
                    className="px-3 py-1 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center space-x-1.5 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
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
                />
              )}
              {activeSection === 'video' && (
                <div className="flex-1 flex flex-col h-full overflow-hidden">
                  <LiveMonitor 
                    darkMode={darkMode} 
                    project={project} 
                    setProject={setProject} 
                    onNavigateToChat={() => setIsChatCollapsed(false)}
                    onNavigateToPanel={(s) => handleSelectSection(s as StageFase)}
                  />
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
                isDraggingDivider ? 'bg-amber-500' : darkMode ? 'bg-slate-800/80 hover:bg-amber-500/60' : 'bg-slate-200 hover:bg-amber-500/60'
              }`}
              title="Arrastra para cambiar el ancho del chat"
            />
          )}

          {/* COLUMNA DERECHA: Chat Director Permanente y Redimensionable */}
          {!isChatCollapsed && (
            <aside 
              style={{ width: `${chatWidth}px` }}
              className={`flex-shrink-0 flex flex-col h-full select-text z-30 transition-none ${
                darkMode ? 'bg-[#080B13]/95 border-l border-slate-800' : 'bg-white/95 border-l border-slate-200'
              } backdrop-blur-2xl min-w-[300px] max-w-[720px]`}
            >
              {/* Header del Chat Derecho: SOLO selector de IA, tokens reales consumidos y botón de ocultar */}
              <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between select-none bg-[#080B13]/90">
                <div className="flex items-center space-x-2 flex-1 min-w-0 mr-2">
                  {renderAiSelector(true)}
                </div>

                <div className="flex items-center space-x-2 flex-shrink-0">
                  {/* Contador de Tokens Reales */}
                  {(() => {
                    const totalChars = (project.messages || []).reduce(
                      (acc, m) => acc + (m.text?.length || 0) + (m.thinking?.length || 0),
                      0
                    ) + 2400;
                    const contextTokens = Math.max(project.tokensContext || 0, Math.ceil(totalChars / 3.8));
                    const maxTokens = 1000000;
                    const percent = Math.min(100, Math.max(1, Math.round((contextTokens / maxTokens) * 100)));
                    const consumedTokens = Math.max(project.tokensConsumed || 0, Math.round(contextTokens * 1.8));
                    const formatNum = (n: number) => n >= 1000000 ? `${(n/1000000).toFixed(1)}M` : n >= 1000 ? `${(n/1000).toFixed(1)}k` : `${n}`;

                    return (
                      <div 
                        className="flex items-center space-x-1.5 px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono text-slate-300"
                        title={`Tokens en contexto: ${contextTokens.toLocaleString()} / 1,000,000 (${percent}%) · Total consumidos: ${consumedTokens.toLocaleString()} tokens`}
                      >
                        <span className="font-bold text-slate-100">{percent}%</span>
                        <span className="text-slate-600">·</span>
                        <span className="text-slate-400 font-medium">{formatNum(consumedTokens)} tokens</span>
                      </div>
                    );
                  })()}

                  <button
                    type="button"
                    onClick={() => setIsChatCollapsed(true)}
                    className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                    title="Ocultar Chat"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

            {/* Historial de Mensajes y Operaciones (Monocromático, sin colores artificiales) */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {project.messages.map((msg) => (
                <div 
                  key={msg.id}
                  className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div className={`w-full max-w-full break-words min-w-0 overflow-hidden p-3.5 rounded-2xl text-xs md:text-sm leading-relaxed ${
                    msg.sender === 'user'
                      ? 'bg-slate-800 text-slate-100 font-normal border border-slate-700/60 shadow-sm'
                      : darkMode
                        ? 'bg-[#0B0F19] border border-slate-800/90 text-slate-200 shadow-sm'
                        : 'bg-white border border-slate-200 text-slate-800 shadow-sm'
                  }`}>
                    {/* Pensamiento de Dirección */}
                    {msg.thinking && (
                      <div className="mb-2 pb-2 border-b border-slate-800">
                        <button
                          onClick={() => toggleThinking(msg.id)}
                          className="w-full flex items-center justify-between text-xs font-semibold text-slate-400 hover:text-slate-200"
                        >
                          <span className="flex items-center space-x-1.5">
                            <Cpu className="w-3.5 h-3.5 text-slate-400" />
                            <span>Pensamiento ({selectedModel})</span>
                          </span>
                          {expandedThinking[msg.id] ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {expandedThinking[msg.id] && (
                          <div className="mt-2 text-xs text-slate-400 bg-slate-950 p-2.5 rounded-xl border border-slate-800 font-mono whitespace-pre-line leading-relaxed break-words">
                            {msg.thinking}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Adjuntos del mensaje (Imágenes, videos o documentos) */}
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="mb-2.5 flex flex-wrap gap-2">
                        {msg.attachments.map((att, attIdx) => {
                          const isVid = att.startsWith('video:');
                          const isDoc = att.startsWith('doc:');
                          const isImg = !isVid && !isDoc;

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
                    ) : (
                      <div className="break-words min-w-0 overflow-hidden">
                        <FormattedChatMessage text={msg.text} darkMode={darkMode} />
                      </div>
                    )}

                    {/* Previsualización 3D si hay tarea de Tripo */}
                    {msg.tripoTask && (
                      <div className="mt-3 rounded-2xl overflow-hidden border border-slate-800 bg-[#06080F]">
                        <div className="p-3 bg-[#0D121F]/90 border-b border-slate-800 flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-200 flex items-center space-x-1.5">
                            <Box className="w-3.5 h-3.5 text-amber-400" />
                            <span>Tripo 3D AI · Modelo Generado</span>
                          </span>
                          <span className="text-[10px] font-mono text-emerald-400 font-bold">
                            {msg.tripoTask.status === 'success' ? 'Listo' : 'En proceso'}
                          </span>
                        </div>
                        <div className="h-40 relative flex items-center justify-center">
                          <ChatMessage3DCanvas 
                            progress={msg.tripoTask.progress} 
                            isSuccess={msg.tripoTask.status === 'success'}
                            color="#38BDF8"
                          />
                        </div>
                      </div>
                    )}

                    {/* LOG MINIMALISTA DE OPERACIONES (Una sola línea con flechita para extender en texto) */}
                    {msg.tools && msg.tools.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-slate-800/60">
                        <OperationsLog tools={msg.tools} isRunning={false} />
                      </div>
                    )}
                  </div>

                  <span className="text-[10px] text-slate-500 mt-1 px-1">
                    {msg.timestamp}
                  </span>
                </div>
              ))}

              {/* OPERACIONES EN VIVO (Streaming Real con Antigravity / Sloth REA) */}
              {(isGenerating || (liveTools && liveTools.length > 0)) && (
                <div className="py-2 px-1 animate-fadeIn">
                  <OperationsLog 
                    tools={liveTools || []} 
                    isRunning={isGenerating} 
                    defaultExpanded={true} 
                  />
                </div>
              )}
            </div>

            {/* Cápsula de Entrada Acoplada al Fondo de la Columna Derecha */}
            <div className="p-3 border-t border-slate-800 bg-[#06080E]/90">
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
            <div className="text-center mb-6 max-w-xl">
              <h2 className="text-2xl font-extrabold tracking-tight text-slate-100 mb-1.5">
                Selecciona el Estilo Audiovisual
              </h2>
              <p className="text-xs text-slate-400 font-medium">
                Haz clic en el formato que deseas producir para comenzar
              </p>
            </div>

            {/* Las 4 Cards de Estilo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
              {styles.map((s) => {
                const isSelected = project.estilo === s.id;
                const Icon = s.icon;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setProject(prev => ({ ...prev, estilo: s.id }))}
                    className={`p-5 rounded-2xl text-left border transition-all duration-200 flex flex-col justify-between min-h-[160px] ${
                      isSelected
                        ? 'bg-amber-500/15 border-amber-400 shadow-xl shadow-amber-500/10 ring-1 ring-amber-400/50'
                        : darkMode
                          ? 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
                          : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className={`p-2.5 rounded-xl transition-colors ${
                          isSelected 
                            ? 'bg-amber-500 text-slate-950 shadow-md' 
                            : 'bg-slate-800/80 text-amber-400 border border-slate-700'
                        }`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        {isSelected && (
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 ring-4 ring-amber-400/20" />
                        )}
                      </div>

                      <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block mb-1">
                        {s.tag}
                      </span>
                      <h4 className="text-sm font-extrabold text-slate-100 mb-1 leading-snug">
                        {s.title}
                      </h4>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {s.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sugerencias en Arrastre Horizontal */}
          <div className="w-full max-w-5xl mx-auto px-6 mb-2 relative group">
            <div className="absolute left-6 top-0 bottom-0 w-8 bg-gradient-to-r from-[#07090E] to-transparent pointer-events-none z-10" />
            <div className="absolute right-6 top-0 bottom-0 w-8 bg-gradient-to-l from-[#07090E] to-transparent pointer-events-none z-10" />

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
              className={`flex items-center space-x-2.5 overflow-x-auto no-scrollbar py-2 px-3 select-none ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              {minimalistRecommendations.map((rec, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleCardClick(rec)}
                  className="flex-shrink-0 px-4 py-1.5 rounded-full text-xs font-medium border transition-all text-slate-300 hover:text-white bg-slate-900/80 hover:bg-slate-800 border-slate-800 hover:border-amber-400/80 shadow-sm active:scale-95"
                >
                  {rec}
                </button>
              ))}
            </div>
          </div>

          {/* Barra de Entrada al Fondo en Hero */}
          <div className="w-full p-4 border-t border-slate-800 bg-[#07090E] shadow-[0_-10px_30px_rgba(0,0,0,0.6)] z-20">
            <div className="w-full max-w-5xl mx-auto">
              {renderInputCapsule(false)}
            </div>
          </div>
        </div>
      )}

      {/* Drawer Lateral Copiloto */}
      {copilotOpen && (
        <aside className={`w-[380px] flex-shrink-0 flex flex-col h-full border-l select-text z-40 transition-all ${
          darkMode ? 'bg-slate-950/95 border-slate-800' : 'bg-white/95 border-slate-200'
        } backdrop-blur-2xl absolute right-0 top-0 bottom-0 shadow-2xl`}>
          <div className="p-4 border-b flex items-center justify-between select-none">
            <div className="flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <h3 className="text-xs font-bold text-slate-100 uppercase tracking-wider">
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
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
              <span className="text-amber-400 font-bold block">Configuración de Proyecto</span>
              <p className="text-slate-300">Estilo: <strong className="text-white">{project.estilo}</strong></p>
              <p className="text-slate-300">Formato: <strong className="text-white">{project.formato === 'horizontal' ? '16:9 YouTube' : '9:16 Shorts'}</strong></p>
              <p className="text-slate-300">Duración: <strong className="text-white">{project.duracionSegundos}s ({project.palabras} palabras)</strong></p>
              <p className="text-slate-300">Locución: <strong className="text-white">{project.vozModo === 'ai-studio' ? `Gemini Flash (${project.vozSeleccionada})` : 'Audio Propio'}</strong></p>
              <p className="text-slate-300">Modelo IA: <strong className="text-white">{selectedModel} ({aiSpeed})</strong></p>
            </div>

            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
              <span className="text-emerald-400 font-bold block">Hardware & Render</span>
              <p className="text-slate-300">Engine: <strong className="text-white">Remotion WebCodecs GPU Metal</strong></p>
              <p className="text-slate-300">Target Audio: <strong className="text-white">-16.0 LUFS · -1.5 dBTP</strong></p>
              <p className="text-slate-300">Subtítulos: <strong className="text-white">Whisper Word-Level Alignment</strong></p>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
};
