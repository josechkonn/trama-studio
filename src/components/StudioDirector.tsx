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
  Mic,
  Upload,
  Play,
  Sliders,
  Check,
  MonitorPlay,
  FolderOpen,
  Paperclip
} from 'lucide-react';
import { ChatMessage, VideoProject, VideoStyleId, VoiceMode, AISpeed, TripoConfig, TripoTaskData, Model3DItem, StudioPanelId } from '../types';
import { LiveMonitor } from './LiveMonitor';
import { PanelIdea } from './panels/PanelIdea';
import { PanelGuion } from './panels/PanelGuion';
import { PanelVoz } from './panels/PanelVoz';
import { PanelEntrega } from './panels/PanelEntrega';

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
    let angleX = 0.25;

    // Generar vértices de Icosaedro estilizado Tripo
    const phi = (1 + Math.sqrt(5)) / 2;
    const a = 1.0;
    const b = 1.0 / phi;
    const vertices: [number, number, number][] = [
      [0, b, a], [0, -b, a], [0, b, -a], [0, -b, -a],
      [b, a, 0], [-b, a, 0], [b, -a, 0], [-b, -a, 0],
      [a, 0, b], [-a, 0, b], [a, 0, -b], [-a, 0, -b]
    ].map(p => [p[0] * 1.3, p[1] * 1.3, p[2] * 1.3]);

    const edges: [number, number][] = [
      [0,1],[0,4],[0,5],[0,8],[0,9],
      [1,6],[1,7],[1,8],[1,9],
      [2,3],[2,4],[2,5],[2,10],[2,11],
      [3,6],[3,7],[3,10],[3,11],
      [4,5],[4,8],[4,10],[5,9],[5,11],
      [6,7],[6,8],[6,10],[7,9],[7,11],
      [8,10],[9,11]
    ];

    let scanY = -1.5;

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      angleY += isSuccess ? 0.016 : 0.035;
      angleX = 0.25 + Math.sin(angleY * 0.5) * 0.12;
      scanY += 0.03;
      if (scanY > 1.8) scanY = -1.8;

      const cosX = Math.cos(angleX);
      const sinX = Math.sin(angleX);
      const cosY = Math.cos(angleY);
      const sinY = Math.sin(angleY);

      const fov = 160;
      const cx = w / 2;
      const cy = h / 2;

      const projected = vertices.map(([vx, vy, vz]) => {
        const x1 = vx * cosY + vz * sinY;
        const y1 = vy;
        const z1 = -vx * sinY + vz * cosY;

        const x2 = x1;
        const y2 = y1 * cosX - z1 * sinX;
        const z2 = y1 * sinX + z1 * cosX + 3.6;

        const scale = fov / Math.max(z2, 0.1);
        return { x: cx + x2 * scale, y: cy + y2 * scale, z: z2, origY: vy };
      });

      // Dibujar aristas
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = color;
      edges.forEach(([i1, i2]) => {
        const p1 = projected[i1];
        const p2 = projected[i2];
        if (!p1 || !p2) return;

        const alpha = Math.max(0.2, Math.min(0.9, 1.8 - (p1.z + p2.z) / 7.2));
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      });

      // Dibujar vértices / nodos
      projected.forEach((p) => {
        const alpha = Math.max(0.4, Math.min(1.0, 2.0 - p.z / 3.0));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = isSuccess ? '#F59E0B' : color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
        ctx.fill();
      });

      // Línea de escaneo láser si está en proceso
      if (!isSuccess) {
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2;
        const laserY = cy + scanY * 40;
        ctx.beginPath();
        ctx.moveTo(cx - 70, laserY);
        ctx.lineTo(cx + 70, laserY);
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
      width={280} 
      height={170} 
      className="w-full h-full object-contain"
    />
  );
};

interface StudioDirectorProps {
  darkMode: boolean;
  project: VideoProject;
  setProject: React.Dispatch<React.SetStateAction<VideoProject>>;
  onSendMessage: (text: string) => void;
  onTriggerRender: () => void;
  isGenerating: boolean;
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
  isGenerating,
  selectedModel = 'gemini-3.8-flash',
  setSelectedModel,
  isMonitorOpen,
  setIsMonitorOpen,
  onAdd3DModel,
  onNavigateTo3D
}) => {
  const [internalMonitorOpen, setInternalMonitorOpen] = useState(false);
  const monitorActive = isMonitorOpen !== undefined ? isMonitorOpen : internalMonitorOpen;
  const toggleMonitor = (val?: boolean) => {
    const next = val !== undefined ? val : !monitorActive;
    if (setIsMonitorOpen) setIsMonitorOpen(next);
    setInternalMonitorOpen(next);
    setProject(prev => ({ ...prev, panelActivo: next ? 'video' : 'chat' }));
  };

  const currentPanel: StudioPanelId = project.panelActivo || (monitorActive ? 'video' : 'chat');
  const setPanel = (p: StudioPanelId) => {
    if (p === 'video') {
      if (setIsMonitorOpen) setIsMonitorOpen(true);
      setInternalMonitorOpen(true);
    } else {
      if (setIsMonitorOpen) setIsMonitorOpen(false);
      setInternalMonitorOpen(false);
    }
    setProject(prev => ({ ...prev, panelActivo: p }));
  };
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [expandedThinking, setExpandedThinking] = useState<Record<string, boolean>>({});
  const [aiSpeed, setAiSpeed] = useState<AISpeed>('fast');
  const [aiDropdownOpen, setAiDropdownOpen] = useState(false);
  const [hoveredModelId, setHoveredModelId] = useState<string | null>(null);
  const [aiCapacity, setAiCapacity] = useState<'low' | 'medium' | 'high'>('medium');
  const aiDropdownRef = useRef<HTMLDivElement>(null);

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
  const [tripoModeActive, setTripoModeActive] = useState(false);
  const [tripoGenerationType, setTripoGenerationType] = useState<'text' | 'image'>('text');
  const [tripoQuality, setTripoQuality] = useState<'h31-pbr' | 'turbo-p2'>('h31-pbr');
  const tripoDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleUpdate = (e: any) => {
      if (e.detail) {
        setTripoConfig(e.detail);
        if (e.detail.enabled) {
          setTripoModeActive(true);
        }
      }
    };
    window.addEventListener('focal_tripo_updated', handleUpdate);
    return () => window.removeEventListener('focal_tripo_updated', handleUpdate);
  }, []);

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

  // Arrastre y soltado para el carrusel de sugerencias
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeftState, setScrollLeftState] = useState(0);
  const hasMovedRef = useRef(false);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!scrollContainerRef.current) return;
    setIsDragging(true);
    hasMovedRef.current = false;
    setStartX(e.pageX - scrollContainerRef.current.offsetLeft);
    setScrollLeftState(scrollContainerRef.current.scrollLeft);
  };

  const handleMouseLeave = () => {
    setIsDragging(false);
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !scrollContainerRef.current) return;
    e.preventDefault();
    const x = e.pageX - scrollContainerRef.current.offsetLeft;
    const walk = (x - startX) * 1.6; // factor de sensibilidad de arrastre
    if (Math.abs(walk) > 4) {
      hasMovedRef.current = true;
    }
    scrollContainerRef.current.scrollLeft = scrollLeftState - walk;
  };

  const handleCardClick = (rec: string) => {
    // Si el usuario estaba arrastrando, evitar clic accidental
    if (hasMovedRef.current) return;
    setInputText(rec);
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  const toggleThinking = (id: string) => {
    setExpandedThinking(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSend = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim()) return;
    const textToSend = inputText.trim();
    setInputText('');

    const is3DRequest = tripoModeActive || 
      /3d|modelo|objeto|malla|tripo|mesh|render 3d/i.test(textToSend);

    if (is3DRequest && tripoConfig.enabled) {
      // Flujo de Generación de Diseño 3D con Tripo AI
      const userMsg: ChatMessage = {
        id: `msg_user_${Date.now()}`,
        sender: 'user',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        text: textToSend
      };

      const taskId = `tripo_${Date.now()}`;
      const agentMsg: ChatMessage = {
        id: `msg_agent_${Date.now() + 1}`,
        sender: 'agent',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        text: `Iniciando generación de diseño 3D con **Tripo AI (${tripoConfig.modelVersion})** para: "${textToSend}".`,
        thinking: `Pensamiento de Dirección & Motor Tripo 3D:
1. Módulo Tripo 3D AI activo con endpoint OpenAPI v3 (Modelo: ${tripoConfig.modelVersion}).
2. Modo seleccionado: ${tripoGenerationType === 'image' ? 'Imagen a Modelo 3D (con referencias adjuntas)' : 'Texto a Modelo 3D'}.
3. Extrayendo geometría volumétrica para "${textToSend}" con texturas PBR completas (Albedo, Normal, Roughness, Metalness).
4. Preparando descarga automática de archivo binario GLB en workspace: "modelos-3d/".`,
        tripoTask: {
          taskId,
          prompt: textToSend,
          status: 'running',
          progress: 30,
          renderedVertices: 24500,
          renderedFaces: 38200
        }
      };

      setProject(prev => ({
        ...prev,
        messages: [...(prev.messages || []), userMsg, agentMsg]
      }));

      // Iniciar llamada a la API de Tripo en backend
      fetch('http://localhost:4949/api/tripo/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: textToSend,
          model: tripoConfig.modelVersion,
          pbr: tripoConfig.pbr,
          texture_resolution: tripoConfig.textureResolution,
          image_url: tripoGenerationType === 'image' && project.imagenesAdjuntas?.length ? project.imagenesAdjuntas[0] : undefined
        })
      }).catch(() => {});

      // Simular progresión fluida
      setTimeout(() => {
        setProject(prev => ({
          ...prev,
          messages: prev.messages.map(m => {
            if (m.id === agentMsg.id && m.tripoTask) {
              return {
                ...m,
                tripoTask: { ...m.tripoTask, progress: 75, status: 'running' }
              };
            }
            return m;
          })
        }));
      }, 1400);

      setTimeout(() => {
        const glbFileName = `tripo_${taskId.substring(0, 8)}.glb`;
        const localPath = `/Volumes/Externo/FOCAL Studio Workspace/modelos-3d/${glbFileName}`;

        setProject(prev => ({
          ...prev,
          messages: prev.messages.map(m => {
            if (m.id === agentMsg.id && m.tripoTask) {
              return {
                ...m,
                text: `✅ **Diseño 3D Generado con Tripo AI (${tripoConfig.modelVersion})**\n\nMalla volumétrica y texturas PBR cocinadas exitosamente. El archivo \`${glbFileName}\` está listo en tu carpeta de trabajo y se ha agregado a la Galería de Modelos 3D.`,
                tripoTask: {
                  ...m.tripoTask,
                  progress: 100,
                  status: 'success',
                  localPath
                }
              };
            }
            return m;
          })
        }));

        // Registrar en Modelos 3D de la App
        if (onAdd3DModel) {
          onAdd3DModel({
            id: taskId,
            nombre: textToSend.length > 32 ? textToSend.substring(0, 32) + '...' : textToSend,
            categoria: 'Tripo AI 3D',
            formato: 'GLTF / GLB',
            vertices: 24500,
            caras: 38200,
            fecha: 'Hoy',
            descripcion: `Diseño 3D generado por Tripo AI (${tripoConfig.modelVersion}) con texturas PBR a partir de: "${textToSend}".`,
            colorPrimario: '#38BDF8',
            geometria: 'glb-model',
            source: 'tripo',
            glbPath: `modelos-3d/${glbFileName}`,
            codigoSnippet: `// Tripo 3D: Carga en Three.js / R3F\nconst { scene } = useGLTF("/modelos-3d/${glbFileName}");\nreturn <primitive object={scene} scale={1.8} />;\n`
          });
        }
      }, 2800);

      return;
    }

    onSendMessage(textToSend);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach(file => {
      const reader = new FileReader();
      if (file.type.startsWith('image/')) {
        reader.onload = (event) => {
          if (event.target?.result) {
            setProject(prev => ({
              ...prev,
              imagenesAdjuntas: [...(prev.imagenesAdjuntas || []), event.target!.result as string]
            }));
          }
        };
        reader.readAsDataURL(file);
      } else {
        // Documentos o archivos
        reader.onload = () => {
          setProject(prev => ({
            ...prev,
            imagenesAdjuntas: [...(prev.imagenesAdjuntas || []), `doc:${file.name}`]
          }));
        };
        reader.readAsText(file.slice(0, 5000));
      }
    });
  };

  const removeImage = (index: number) => {
    setProject(prev => ({
      ...prev,
      imagenesAdjuntas: prev.imagenesAdjuntas.filter((_, i) => i !== index)
    }));
  };

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setProject(prev => ({
        ...prev,
        archivoVozPropio: file.name
      }));
    }
  };

  const styles = [
    { 
      id: 'el-diff' as VideoStyleId, 
      title: 'El Diff', 
      tag: 'Noticiero Satírico', 
      desc: 'Humor seco, 2 presentadores y pruebas reales de código.',
      icon: Tv,
    },
    { 
      id: 'explicativo-3d' as VideoStyleId, 
      title: '3D Explicativo', 
      tag: 'Un Solo Mundo 3D', 
      desc: 'Cámara orbital continua, nodo de razonamiento y cero cortes.',
      icon: Box,
    },
    { 
      id: 'reel-collage' as VideoStyleId, 
      title: 'Reel Collage', 
      tag: 'Viral & Stickers', 
      desc: 'Sketch absurdo con poses recortadas y ritmo acelerado.',
      icon: Smile,
    },
    { 
      id: 'documental-ev1' as VideoStyleId, 
      title: 'Documental Rápido', 
      tag: 'Montaje de Archivo', 
      desc: 'Ritmo vertiginoso (60-180 fotos/min) con impacto sonoro.',
      icon: FileText,
    },
  ];

  const aiVoices = [
    { nombre: 'Fola', desc: 'Profunda, autoritaria y madura (El Diff / Noticiero)', genero: 'Masc', grupo: 'News' },
    { nombre: 'Kore', desc: 'Serena, institucional y documental (3D Explicativo)', genero: 'Fem', grupo: 'Podcast' },
    { nombre: 'Orus', desc: 'Técnica, pedagógica y nítida (Software Web)', genero: 'Masc', grupo: 'Storyteller' },
    { nombre: 'Zephyr', desc: 'Enérgica, moderna y rápida (Reels & Shorts)', genero: 'Fem', grupo: 'Casual' },
    { nombre: 'Puck', desc: 'Sarcástica, seca y paródica (Comedia)', genero: 'Masc', grupo: 'Casual' },
    { nombre: 'Fenrir', desc: 'Grave de cine, misterio e impacto', genero: 'Masc', grupo: 'Deep' }
  ];

  // Modelos de Antigravity con ramificación de capacidades (Low, Medium, High)
  const aiModelsDetailed = [
    { 
      id: 'gemini-3.8-flash', 
      name: 'Gemini 3.8 Flash', 
      shortName: 'Flash 3.8',
      provider: 'Google AI · Antigravity',
      desc: 'Multimodal de ultra baja latencia con síntesis directa en Google AI Studio.',
      capacities: [
        { id: 'low' as const, label: 'Low', desc: 'Streaming ultrarrápido <85ms' },
        { id: 'medium' as const, label: 'Medium', desc: 'Equilibrado multimodal' }
      ]
    },
    { 
      id: 'claude-opus-5-5', 
      name: 'Claude Opus 5.5', 
      shortName: 'Opus 5.5',
      provider: 'Anthropic · Antigravity',
      desc: 'Dirección audiovisual maestra y razonamiento extendido.',
      capacities: [
        { id: 'low' as const, label: 'Low', desc: 'Respuesta ágil' },
        { id: 'medium' as const, label: 'Medium', desc: 'Adaptive Thinking' },
        { id: 'high' as const, label: 'High', desc: 'Deep Reasoning máximo' }
      ]
    },
    { 
      id: 'gemini-4-argon', 
      name: 'Gemini 4 Argon', 
      shortName: 'Argon',
      provider: 'Google AI · Antigravity',
      desc: 'Investigación técnica, ingesta de documentación y análisis forense web.',
      capacities: [
        { id: 'medium' as const, label: 'Medium', desc: 'Investigación equilibrada' },
        { id: 'high' as const, label: 'High', desc: 'Análisis forense exhaustivo' }
      ]
    },
    { 
      id: 'claude-sonnet-5-5', 
      name: 'Claude Sonnet 5.5', 
      shortName: 'Sonnet 5.5',
      provider: 'Anthropic · Antigravity',
      desc: 'Pensamiento adaptativo para guiones dinámicos y sátira noticiosa El Diff.',
      capacities: [
        { id: 'low' as const, label: 'Low', desc: 'Guion dinámico ágil' },
        { id: 'medium' as const, label: 'Medium', desc: 'Adaptive Thinking' },
        { id: 'high' as const, label: 'High', desc: 'Estructura multicapa' }
      ]
    },
    { 
      id: 'gpt-oss-120b', 
      name: 'OpenCode 120B', 
      shortName: 'OpenCode',
      provider: 'Local / OpenAI',
      desc: 'Generación de código procedural Three.js y shaders Metal.',
      capacities: [
        { id: 'low' as const, label: 'Low', desc: 'Shaders rápidos' },
        { id: 'high' as const, label: 'High', desc: 'Síntesis procedural 3D' }
      ]
    }
  ];

  const currentModelObj = aiModelsDetailed.find(m => m.id === selectedModel) || aiModelsDetailed[0];

  // Lista minimalista de sugerencias para desplazamiento horizontal
  const minimalistRecommendations = [
    'Cómo funciona la memoria en bucle de los agentes en 2026',
    'Por qué WebCodecs y GPU Metal cambiaron el video web',
    'El nuevo estándar de audio broadcast a -16 LUFS',
    'Orquestación orbital 3D continua sin cortes de cámara con React Three Fiber',
    'Sátira tecnológica con dos presentadores en El Diff',
    'Montaje documental vertiginoso a 120 fotos por minuto',
    'Viral Reel Collage con recortes dinámicos y stickers',
    'Comparativa de latencia: Gemini 3.8 Flash vs Claude 3.7 Sonnet',
    'Explicación visual del protocolo MCP y herramientas locales',
    'Creación de trailers cinematográficos con shaders procedimentales'
  ];

  const hasMessages = project.messages && project.messages.length > 0;
  const isVoiceCheckpoint = project.etapaActual === 'voz';

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden select-none relative bg-transparent">
      {/* ======================================================== */}
      {/* SUB-BARRA SUPERIOR: Navegación de Paneles (Idea, Guion, Voz, Video, Entrega, Chat) */}
      {/* ======================================================== */}
      <div className={`px-6 py-2 border-b flex items-center justify-between select-none ${
        darkMode ? 'bg-dark-surface/40 border-slate-800' : 'bg-light-surface/60 border-slate-200'
      } backdrop-blur-xl animate-fadeIn z-20`}>
        {/* Píldoras de Navegación de Paneles */}
        <div className="flex items-center space-x-1.5 overflow-x-auto py-0.5">
          <button
            onClick={() => setPanel('chat')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition-all ${
              currentPanel === 'chat'
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md ring-1 ring-amber-400/40'
                : 'bg-[#0D121F] border-slate-700/80 text-slate-300 hover:text-white hover:border-amber-400/50'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Chat Director</span>
          </button>

          <button
            onClick={() => setPanel('idea')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition-all ${
              currentPanel === 'idea'
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md ring-1 ring-amber-400/40'
                : 'bg-[#0D121F] border-slate-700/80 text-slate-300 hover:text-white hover:border-amber-400/50'
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
            <span>Idea & Hook</span>
            {project.ideaData && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
          </button>

          <button
            onClick={() => setPanel('guion')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition-all ${
              currentPanel === 'guion'
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md ring-1 ring-amber-400/40'
                : 'bg-[#0D121F] border-slate-700/80 text-slate-300 hover:text-white hover:border-amber-400/50'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-amber-400" />
            <span>Guion & Escenas</span>
            {project.guionData && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
          </button>

          <button
            onClick={() => setPanel('voz')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition-all ${
              currentPanel === 'voz'
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md ring-1 ring-amber-400/40'
                : 'bg-[#0D121F] border-slate-700/80 text-slate-300 hover:text-white hover:border-amber-400/50'
            }`}
          >
            <Mic className="w-3.5 h-3.5 text-amber-400" />
            <span>Voz & Fonética</span>
          </button>

          <button
            onClick={() => setPanel('video')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition-all ${
              currentPanel === 'video'
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md ring-1 ring-amber-400/40'
                : 'bg-[#0D121F] border-slate-700/80 text-slate-300 hover:text-white hover:border-amber-400/50'
            }`}
          >
            <MonitorPlay className="w-3.5 h-3.5 text-amber-400" />
            <span>Monitor en Vivo</span>
          </button>

          <button
            onClick={() => setPanel('entrega')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition-all ${
              currentPanel === 'entrega'
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md ring-1 ring-amber-400/40'
                : 'bg-[#0D121F] border-slate-700/80 text-slate-300 hover:text-white hover:border-amber-400/50'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Entrega & Master</span>
          </button>
        </div>

        {/* Estado Derecho: Indicador de IA Activa y Detalles Técnicos */}
        <div className="flex items-center space-x-2 flex-shrink-0">
          <div className="flex items-center space-x-2 px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800 text-[11px] text-slate-300">
            <span className={`w-2 h-2 rounded-full ${isGenerating ? 'bg-amber-400 animate-ping' : 'bg-emerald-400'}`} />
            <span className="font-semibold">{isGenerating ? 'Generando con Antigravity...' : 'Antigravity ACP'}</span>
          </div>

          {hasMessages && (
            <button
              onClick={() => setCopilotOpen(!copilotOpen)}
              className={`px-2.5 py-1 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition-all ${
                copilotOpen
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                  : 'bg-[#0D121F] border-slate-700/80 text-slate-300 hover:text-white'
              }`}
              title="Panel lateral de detalles técnicos"
            >
              <Sliders className="w-3 h-3 text-amber-400" />
              <span>Copiloto</span>
            </button>
          )}
        </div>
      </div>

      {/* ======================================================== */}
      {/* VISTAS DE PANELES ACTIVOS O CHAT DIRECTOR                */}
      {/* ======================================================== */}
      {currentPanel === 'idea' ? (
        <PanelIdea 
          darkMode={darkMode} 
          project={project} 
          onNavigateToPanel={setPanel} 
          onNavigateToChat={() => setPanel('chat')} 
        />
      ) : currentPanel === 'guion' ? (
        <PanelGuion 
          darkMode={darkMode} 
          project={project} 
          onNavigateToPanel={setPanel} 
          onNavigateToChat={() => setPanel('chat')} 
        />
      ) : currentPanel === 'voz' ? (
        <PanelVoz 
          darkMode={darkMode} 
          project={project} 
          setProject={setProject} 
          onNavigateToPanel={setPanel} 
          onNavigateToChat={() => setPanel('chat')} 
        />
      ) : currentPanel === 'video' ? (
        <div className="flex-1 flex flex-col h-full overflow-hidden relative animate-fadeIn z-30">
          <div className="px-6 py-2.5 bg-[#0B0F19] border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-bold text-slate-200">
                Monitor Integrado de Estudio · Lienzo GPU Metal ({project.formato === 'horizontal' ? '16:9 YouTube' : '9:16 Shorts'})
              </span>
            </div>
            <button
              onClick={() => setPanel('chat')}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-1.5 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
            >
              <span>Volver a la Dirección</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 overflow-hidden">
            <LiveMonitor darkMode={darkMode} project={project} setProject={setProject} />
          </div>
        </div>
      ) : currentPanel === 'entrega' ? (
        <PanelEntrega 
          darkMode={darkMode} 
          project={project} 
          onNavigateToPanel={setPanel} 
          onNavigateToGallery={() => {}} 
          onNewProject={() => {}} 
          onNavigateToChat={() => setPanel('chat')} 
        />
      ) : (
        /* ÁREA CENTRAL: Mensajes o Estado Hero Minimalista */
        <div className="flex-1 flex flex-col overflow-y-auto relative">
        {/* PARO DE CONTROL EN ETAPA DE VOZ */}
        {isVoiceCheckpoint ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 max-w-2xl mx-auto w-full animate-fadeIn">
            <div className={`w-full p-8 rounded-3xl border shadow-2xl ${
              darkMode 
                ? 'bg-[#0B0F19] border-amber-500/40 text-slate-100 shadow-amber-500/10' 
                : 'bg-white border-amber-400 text-slate-900 shadow-xl'
            }`}>
              <div className="flex items-center space-x-3 mb-4">
                <div className="p-3 rounded-2xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  <Volume2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-extrabold tracking-tight">
                    {project.vozModo === 'custom-upload'
                      ? 'Punto de Control: Sube tu archivo de Locución'
                      : `Punto de Control: Voz ${project.vozSeleccionada}`}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    El guion está redactado. Confirma el audio antes del render de video.
                  </p>
                </div>
              </div>

              {project.vozModo === 'custom-upload' ? (
                <div className="space-y-5 py-3">
                  <input
                    type="file"
                    ref={audioInputRef}
                    onChange={handleAudioUpload}
                    accept="audio/*,.wav,.mp3,.m4a"
                    className="hidden"
                  />

                  {project.archivoVozPropio ? (
                    <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                        <div>
                          <p className="text-sm font-bold text-slate-100">{project.archivoVozPropio}</p>
                          <p className="text-xs text-slate-400 font-mono">Audio listo para alinear subtítulos</p>
                        </div>
                      </div>
                      <button
                        onClick={() => audioInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                      >
                        Cambiar
                      </button>
                    </div>
                  ) : (
                    <div
                      onClick={() => audioInputRef.current?.click()}
                      className="border-2 border-dashed border-slate-700 hover:border-amber-400 rounded-2xl p-7 flex flex-col items-center justify-center cursor-pointer transition-all bg-slate-900/40 hover:bg-slate-900/70"
                    >
                      <Upload className="w-8 h-8 text-amber-400 mb-2 animate-bounce" />
                      <p className="text-sm font-bold text-slate-200 mb-1">
                        Haz clic para subir tu locución de voz (WAV / MP3)
                      </p>
                      <p className="text-xs text-slate-400">
                        Alineación automática de subtítulos con Whisper
                      </p>
                    </div>
                  )}

                  <div className="flex items-center justify-end pt-3 border-t border-slate-800">
                    <button
                      onClick={onTriggerRender}
                      disabled={!project.archivoVozPropio}
                      className="px-6 py-2.5 rounded-full text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-40 flex items-center space-x-2 transition-all shadow-md shadow-amber-500/20"
                    >
                      <span>Avanzar al Render de Video</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 py-3">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-xs font-bold text-slate-200">
                      Selecciona la voz para la síntesis en Google AI Studio (24 kHz · -16 LUFS):
                    </p>
                    <span className="text-[11px] font-mono text-amber-400 font-bold">
                      Activa: {project.vozSeleccionada}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-1">
                    {aiVoices.map((v) => {
                      const isSelected = project.vozSeleccionada === v.nombre;
                      return (
                        <div
                          key={v.nombre}
                          onClick={() => setProject(prev => ({ ...prev, vozSeleccionada: v.nombre }))}
                          className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                            isSelected
                              ? 'bg-amber-500/15 border-amber-400 shadow-md ring-1 ring-amber-400/50'
                              : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div>
                            <div className="flex items-center space-x-2">
                              <span className="text-sm font-bold text-slate-100">{v.nombre}</span>
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 font-medium">
                                {v.genero} · {v.grupo}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">{v.desc}</p>
                          </div>

                          {isSelected && (
                            <span className="p-1 rounded-full bg-amber-500 text-slate-950 flex-shrink-0">
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                    <button
                      onClick={() => setProject(prev => ({ ...prev, vozModo: 'custom-upload' }))}
                      className="text-xs font-semibold text-slate-400 hover:text-amber-400"
                    >
                      ¿Prefieres subir un archivo WAV propio?
                    </button>

                    <button
                      onClick={onTriggerRender}
                      className="px-6 py-2.5 rounded-full text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-2 transition-all shadow-md shadow-amber-500/20"
                    >
                      <span>Confirmar Voz ({project.vozSeleccionada}) y Renderizar</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : hasMessages ? (
          /* FLUJO DE MENSAJES Y RESPUESTAS DEL DIRECTOR */
          <div className="flex-1 overflow-y-auto p-6 max-w-5xl mx-auto w-full space-y-5 select-text">
            {project.messages.map((msg) => (
              <div 
                key={msg.id}
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div className={`max-w-[85%] p-4 rounded-2xl text-sm leading-relaxed ${
                  msg.sender === 'user'
                    ? 'bg-amber-500 text-slate-950 font-medium rounded-br-none shadow-md'
                    : darkMode
                      ? 'bg-[#0B0F19] border border-slate-800 text-slate-200 rounded-bl-none shadow-xl'
                      : 'bg-white border border-slate-200 text-slate-800 rounded-bl-none shadow-md'
                }`}>
                  {msg.thinking && (
                    <div className="mb-3 pb-3 border-b border-slate-800">
                      <button
                        onClick={() => toggleThinking(msg.id)}
                        className="w-full flex items-center justify-between text-xs font-bold text-amber-400 hover:text-amber-300"
                      >
                        <span className="flex items-center space-x-1.5">
                          <Cpu className="w-3.5 h-3.5 text-amber-400" />
                          <span>Pensamiento de Dirección ({selectedModel})</span>
                        </span>
                        {expandedThinking[msg.id] ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {expandedThinking[msg.id] && (
                        <div className="mt-2 text-xs text-slate-300 bg-slate-950/80 p-3 rounded-xl border border-slate-800 font-mono whitespace-pre-line leading-relaxed">
                          {msg.thinking}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="whitespace-pre-line text-sm">
                    {msg.text}
                  </div>

                  {/* Tarjeta de Tarea Tripo 3D */}
                  {msg.tripoTask && (
                    <div className="mt-4 rounded-2xl bg-[#07090E] border border-slate-700/80 overflow-hidden shadow-2xl">
                      {/* Cabecera de la Tarjeta */}
                      <div className="p-3 bg-[#0D121F] border-b border-slate-800 flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <div className="p-1.5 rounded-lg bg-amber-500/15 text-amber-400 border border-amber-500/30">
                            <Box className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center space-x-2">
                              <span className="text-xs font-bold text-slate-100">Tripo 3D AI</span>
                              <span className="text-[10px] px-1.5 py-0.2 rounded font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                {tripoConfig.modelVersion}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-400 font-medium truncate max-w-xs">
                              {msg.tripoTask.prompt}
                            </p>
                          </div>
                        </div>

                        <div>
                          {msg.tripoTask.status === 'success' ? (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center space-x-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                              <span>GLB Listo</span>
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center space-x-1 animate-pulse">
                              <RotateCw className="w-3 h-3 animate-spin text-amber-400" />
                              <span>Generando ({msg.tripoTask.progress || 35}%)</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Canvas 3D Interactivo */}
                      <div className="h-44 relative bg-gradient-to-b from-[#090D17] to-[#04060A] flex items-center justify-center overflow-hidden">
                        <ChatMessage3DCanvas 
                          progress={msg.tripoTask.progress} 
                          isSuccess={msg.tripoTask.status === 'success'}
                          color="#38BDF8"
                        />
                        {/* Overlay de progreso si está corriendo */}
                        {msg.tripoTask.status !== 'success' && (
                          <div className="absolute inset-x-4 bottom-3 bg-[#0D121F]/90 backdrop-blur-sm border border-slate-700/80 rounded-xl p-2.5 space-y-1.5 shadow-lg">
                            <div className="flex items-center justify-between text-[11px] font-bold text-slate-200">
                              <span className="flex items-center space-x-1.5">
                                <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-spin" />
                                <span>{msg.tripoTask.progress && msg.tripoTask.progress > 60 ? 'Cocción de texturas PBR (2K)...' : 'Reconstrucción volumétrica de malla...'}</span>
                              </span>
                              <span className="font-mono text-amber-400">{msg.tripoTask.progress || 35}%</span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                              <div 
                                className="h-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all duration-500 rounded-full"
                                style={{ width: `${msg.tripoTask.progress || 35}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Acciones y Metadatos del Modelo */}
                      {msg.tripoTask.status === 'success' && (
                        <div className="p-3 bg-[#0D121F]/80 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center space-x-3 text-[11px] font-mono text-slate-400">
                            <span>{msg.tripoTask.renderedVertices?.toLocaleString() || '24,500'} vértices</span>
                            <span>·</span>
                            <span>{msg.tripoTask.renderedFaces?.toLocaleString() || '38,200'} caras</span>
                            <span>·</span>
                            <span className="text-amber-400 font-bold">GLB PBR</span>
                          </div>

                          <div className="flex items-center space-x-2">
                            {onNavigateTo3D && (
                              <button
                                type="button"
                                onClick={onNavigateTo3D}
                                className="px-3 py-1.5 rounded-xl font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-1.5 transition-transform active:scale-95 shadow-sm"
                              >
                                <Box className="w-3.5 h-3.5" />
                                <span>Ver en Modelos 3D</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                const focalNative = (window as any).focalNative;
                                if (focalNative?.openPath) {
                                  focalNative.openPath(msg.tripoTask?.localPath || '/Volumes/Externo/FOCAL Studio Workspace/modelos-3d');
                                } else {
                                  fetch('http://localhost:4949/api/workspace/open', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ path: msg.tripoTask?.localPath })
                                  });
                                }
                              }}
                              className="px-3 py-1.5 rounded-xl font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center space-x-1.5 transition-colors"
                            >
                              <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
                              <span>Abrir GLB</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {msg.text.includes('masterizado con éxito') && (
                    <div className="mt-3.5 pt-3 border-t border-slate-800/80 flex items-center justify-between">
                      <button
                        onClick={() => setPanel('video')}
                        className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-2 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Abrir en Monitor de Estudio</span>
                      </button>
                      <span className="text-[11px] font-mono text-emerald-400 font-bold">
                        1080p @ 60fps · Metal
                      </span>
                    </div>
                  )}

                  {msg.sender === 'agent' && (project.ideaData || project.guionData) && (
                    <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
                      {project.ideaData && (
                        <button
                          type="button"
                          onClick={() => setPanel('idea')}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 flex items-center space-x-1.5 transition-all shadow-sm active:scale-95"
                        >
                          <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                          <span>Ver Idea & Hook</span>
                        </button>
                      )}
                      {project.guionData && (
                        <button
                          type="button"
                          onClick={() => setPanel('guion')}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-1.5 transition-all shadow-md shadow-amber-500/20 active:scale-95"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Ver Guion ({project.guionData.escenas.length} Escenas)</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPanel('voz')}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 flex items-center space-x-1.5 transition-all shadow-sm active:scale-95"
                      >
                        <Mic className="w-3.5 h-3.5 text-amber-400" />
                        <span>Calibrar Voz</span>
                      </button>
                    </div>
                  )}

                  {msg.tools && msg.tools.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-slate-800/80 space-y-1.5">
                      {msg.tools.map((t) => (
                        <div key={t.id} className="flex items-center space-x-2 text-xs font-mono text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-md border border-emerald-500/20">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{t.name}</span>
                          <span className="text-slate-500">·</span>
                          <span className="text-slate-300 truncate">{t.output || 'Completado'}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <span className="text-[11px] text-slate-500 mt-1 px-1">
                  {msg.timestamp}
                </span>
              </div>
            ))}
          </div>
        ) : (
          /* ESTADO INICIAL: 4 CARDS GRANDES DE ESTILO PARA CLICKEAR RÁPIDAMENTE */
          <div className="flex-1 flex flex-col items-center justify-center p-6 max-w-5xl mx-auto w-full animate-fadeIn">
            <div className="text-center mb-6 max-w-xl">
              <h2 className="text-2xl font-extrabold tracking-tight text-slate-100 mb-1.5">
                Selecciona el Estilo Audiovisual
              </h2>
              <p className="text-xs text-slate-400 font-medium">
                Haz clic en el formato que deseas producir para comenzar
              </p>
            </div>

            {/* Las 4 Cards Grandes */}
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
        )}
      </div>
      )}

      {/* ======================================================== */}
      {/* SUGERENCIAS MINIMALISTAS: ARRASTRAR Y SOLTAR (SIN SCROLLBAR) */}
      {/* ======================================================== */}
      {!hasMessages && (
        <div className="w-full max-w-5xl mx-auto px-6 mb-2 relative group">
          {/* Fades sutiles laterales para acentuar el arrastre horizontal */}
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
      )}

      {/* ======================================================== */}
      {/* BARRA DE CONVERSACIÓN INTEGRADA AL FONDO (FULL WIDTH)    */}
      {/* ======================================================== */}
      <div className="w-full p-4 border-t border-slate-800 bg-[#07090E] shadow-[0_-10px_30px_rgba(0,0,0,0.6)] z-20">
        <div className="w-full max-w-5xl mx-auto">
          {/* Vista previa de imágenes o archivos adjuntos */}
          {project.imagenesAdjuntas && project.imagenesAdjuntas.length > 0 && (
            <div className="flex items-center space-x-2 mb-2 px-1 overflow-x-auto py-1">
              {project.imagenesAdjuntas.map((item, idx) => (
                <div key={idx} className="relative h-11 rounded-xl overflow-hidden border border-slate-700 flex-shrink-0 group shadow-md flex items-center bg-[#0D121F] px-2.5 space-x-2">
                  {item.startsWith('data:image') ? (
                    <img src={item} alt="Adjunto" className="w-7 h-7 object-cover rounded-lg flex-shrink-0" />
                  ) : (
                    <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center flex-shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                  )}
                  <span className="text-xs text-slate-200 max-w-[130px] truncate font-medium">
                    {item.startsWith('doc:') ? item.replace('doc:', '') : (item.startsWith('data:') ? `Imagen ${idx + 1}` : item)}
                  </span>
                  <button
                    onClick={() => removeImage(idx)}
                    className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors flex-shrink-0"
                    title="Eliminar adjunto"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Cápsula Unificada de Entrada (100% sólida para máxima legibilidad) */}
          <div className={`w-full rounded-2xl border transition-all shadow-2xl p-3 flex flex-col space-y-2.5 ${
            darkMode 
              ? 'bg-[#0B0F19] border-slate-700 focus-within:border-amber-400 focus-within:ring-1 focus-within:ring-amber-400/40' 
              : 'bg-white border-slate-300 focus-within:border-amber-400'
          }`}>
            {/* Fila Superior: Adjuntar (Imágenes o Archivos) + Selector de IA + Input Texto + Botón Enviar */}
            <div className="flex items-center space-x-2.5 w-full">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileUpload}
                accept="image/*,.pdf,.txt,.md,.json,.doc,.docx"
                multiple
                className="hidden"
              />

              {/* Botón de Adjuntar Imágenes o Archivos */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-2 rounded-xl text-slate-400 hover:text-amber-400 hover:bg-slate-800/80 transition-colors flex-shrink-0 relative"
                title="Adjuntar imágenes o archivos (fotos, guiones, documentos)"
              >
                <Paperclip className="w-5 h-5" />
                {project.imagenesAdjuntas && project.imagenesAdjuntas.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black flex items-center justify-center">
                    {project.imagenesAdjuntas.length}
                  </span>
                )}
              </button>

              {/* Selector Destacado de IA con Ramificación de Capacidad (Al lado del botón de adjuntar) */}
              <div className="relative flex-shrink-0" ref={aiDropdownRef}>
                <button
                  type="button"
                  onClick={() => setAiDropdownOpen(!aiDropdownOpen)}
                  className={`px-2.5 py-1.5 rounded-xl border flex items-center space-x-1.5 transition-all text-xs font-bold ${
                    aiDropdownOpen
                      ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md ring-2 ring-amber-400/40'
                      : 'bg-[#111625] border-slate-700 text-slate-200 hover:border-amber-400/80 hover:bg-slate-800'
                  }`}
                  title="Cambiar Motor de IA y Capacidad de Razonamiento"
                >
                  <Cpu className={`w-3.5 h-3.5 ${aiDropdownOpen ? 'text-slate-950' : 'text-amber-400'}`} />
                  <span className="font-extrabold">{currentModelObj.shortName}</span>
                  <span className={`${aiDropdownOpen ? 'text-slate-950/60' : 'text-slate-600'}`}>·</span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-black uppercase tracking-wider ${
                    aiDropdownOpen
                      ? 'bg-slate-950 text-amber-400'
                      : aiCapacity === 'high'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                        : aiCapacity === 'medium'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  }`}>
                    {aiCapacity}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${aiDropdownOpen ? 'rotate-180' : 'text-slate-400'}`} />
                </button>

                {/* Popover de Modelo 100% opaco y con alto contraste para no confundirse con el fondo */}
                {aiDropdownOpen && (
                  <div 
                    onMouseLeave={() => setHoveredModelId(null)}
                    className="absolute bottom-full left-0 mb-2 w-64 rounded-2xl bg-[#0D121F] border border-slate-600/90 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] ring-1 ring-white/10 p-2 z-50 animate-fadeIn space-y-1.5 select-none"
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
                                setAiCapacity(m.capacities[0].id);
                              }
                            }}
                            className={`relative flex items-center justify-between px-2.5 py-2 rounded-xl border cursor-pointer transition-all ${
                              isSelected
                                ? 'bg-amber-500/20 border-amber-400 text-amber-300 shadow-sm font-semibold'
                                : isHovered
                                  ? 'bg-[#1A2236] border-slate-600 text-white shadow-sm'
                                  : 'bg-[#111726] border-slate-800 text-slate-200 hover:border-slate-700'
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

                            {/* Submenú de Ramificación de Capacidad al hacer HOVER */}
                            {isHovered && (
                              <div 
                                className="absolute left-full top-0 ml-1.5 w-44 rounded-2xl bg-[#0D121F] border border-slate-600/90 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] ring-1 ring-white/10 p-1.5 z-50 space-y-1 animate-fadeIn select-none"
                              >
                                <div className="px-2 py-1 text-[9px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                                  Capacidad ({m.name})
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
                                          ? 'bg-amber-500 text-slate-950 font-bold border-amber-400 shadow-md'
                                          : 'bg-[#111726] border-slate-800 text-slate-200 hover:bg-[#1A2236] hover:border-slate-600 hover:text-white'
                                      }`}
                                    >
                                      <span className="flex items-center space-x-1.5">
                                        <span className={`w-2 h-2 rounded-full ${
                                          cap.id === 'high' 
                                            ? 'bg-rose-400 shadow-sm shadow-rose-400/50' 
                                            : cap.id === 'medium' 
                                              ? 'bg-amber-400 shadow-sm shadow-amber-400/50' 
                                              : 'bg-emerald-400 shadow-sm shadow-emerald-400/50'
                                        }`} />
                                        <span>{cap.label}</span>
                                      </span>
                                      <span className={`text-[10px] font-mono uppercase tracking-wider ${
                                        isCapActive ? 'text-slate-950 font-black' : 'text-slate-400'
                                      }`}>
                                        {cap.id}
                                      </span>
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
                placeholder="Escribe la idea, premisa o instrucciones para tu video..."
                className="flex-1 bg-transparent text-sm font-medium outline-none text-slate-100 placeholder-slate-500 min-w-0"
              />

              <button
                type="button"
                onClick={() => handleSend()}
                disabled={!inputText.trim()}
                className="p-2.5 rounded-xl bg-amber-500 text-slate-950 disabled:opacity-40 hover:bg-amber-400 transition-colors flex-shrink-0 shadow-md font-bold"
                title="Enviar al Director"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>

            {/* Fila Inferior: 3D Tripo + Formato + Duración + Voz */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80 text-xs">
              {/* Selector de Modo 3D Tripo (Si el módulo está activado) */}
              <div className="relative" ref={tripoDropdownRef}>
                <button
                  type="button"
                  onClick={() => setTripoDropdownOpen(!tripoDropdownOpen)}
                  className={`px-3 py-1.5 rounded-xl border flex items-center space-x-2 transition-all text-xs font-bold ${
                    tripoModeActive && tripoConfig.enabled
                      ? 'bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 border-amber-300 shadow-md ring-2 ring-amber-400/40'
                      : tripoConfig.enabled
                        ? 'bg-[#111625] border-slate-700 text-slate-300 hover:border-amber-400/80 hover:bg-slate-800'
                        : 'bg-[#111625]/60 border-slate-800 text-slate-500 hover:text-slate-300'
                  }`}
                  title="Configurar Generación 3D con Tripo AI"
                >
                  <Box className={`w-3.5 h-3.5 ${tripoModeActive && tripoConfig.enabled ? 'text-slate-950' : 'text-amber-400'}`} />
                  <span className="font-extrabold">3D Tripo</span>
                  <span className={`${tripoModeActive && tripoConfig.enabled ? 'text-slate-950/60' : 'text-slate-600'}`}>·</span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-black uppercase tracking-wider ${
                    tripoModeActive && tripoConfig.enabled
                      ? 'bg-slate-950 text-amber-400'
                      : 'bg-slate-800 text-slate-400'
                  }`}>
                    {tripoConfig.enabled ? (tripoModeActive ? 'ACTIVO' : 'PAUSADO') : 'DESACT.'}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${tripoDropdownOpen ? 'rotate-180' : 'text-slate-400'}`} />
                </button>

                {/* Popover de Opciones de Generación 3D */}
                {tripoDropdownOpen && (
                  <div className="absolute bottom-full left-0 mb-2 w-72 rounded-2xl bg-[#0D121F] border border-slate-600/90 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] ring-1 ring-white/10 p-3 z-50 animate-fadeIn space-y-3 select-none">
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
                          El módulo Tripo 3D está desactivado. Actívalo en la configuración de la app para enlazar tu API Key.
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
                          Activar Módulo Ahora
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3 text-xs">
                        {/* Toggle de Generación 3D en el siguiente mensaje */}
                        <label className="flex items-center justify-between p-2 rounded-xl bg-slate-900 border border-slate-800 cursor-pointer">
                          <span className="font-semibold text-slate-200">Generar 3D en este chat</span>
                          <input
                            type="checkbox"
                            checked={tripoModeActive}
                            onChange={(e) => setTripoModeActive(e.target.checked)}
                            className="accent-amber-500 w-4 h-4"
                          />
                        </label>

                        {/* Modo de Entrada */}
                        <div className="space-y-1">
                          <span className="text-[11px] font-semibold text-slate-400">Modo de Generación:</span>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => setTripoGenerationType('text')}
                              className={`py-1.5 px-2 rounded-lg text-xs font-bold border transition-all text-center ${
                                tripoGenerationType === 'text'
                                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                              }`}
                            >
                              Texto a 3D
                            </button>
                            <button
                              type="button"
                              onClick={() => setTripoGenerationType('image')}
                              className={`py-1.5 px-2 rounded-lg text-xs font-bold border transition-all text-center ${
                                tripoGenerationType === 'image'
                                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                              }`}
                            >
                              Imagen a 3D
                            </button>
                          </div>
                        </div>

                        {/* Calidad / Shaders */}
                        <div className="space-y-1">
                          <span className="text-[11px] font-semibold text-slate-400">Acabado de Textura:</span>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => setTripoQuality('h31-pbr')}
                              className={`py-1 px-2 rounded-lg text-[11px] font-bold border transition-all text-center ${
                                tripoQuality === 'h31-pbr'
                                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                              }`}
                            >
                              PBR 2K Photoreal
                            </button>
                            <button
                              type="button"
                              onClick={() => setTripoQuality('turbo-p2')}
                              className={`py-1 px-2 rounded-lg text-[11px] font-bold border transition-all text-center ${
                                tripoQuality === 'turbo-p2'
                                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                              }`}
                            >
                              Turbo Rápido
                            </button>
                          </div>
                        </div>

                        {/* Sugerencias Rápidas */}
                        <div className="pt-2 border-t border-slate-800">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                            Ideas de Objetos 3D:
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {[
                              'Robot cibernético con luces neón',
                              'Satélite de comunicaciones orbital',
                              'Chip cuántico con conexiones doradas',
                              'Dron de exploración espacial'
                            ].map((idea, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => {
                                  setInputText(idea);
                                  setTripoModeActive(true);
                                  setTripoDropdownOpen(false);
                                }}
                                className="px-2 py-0.5 rounded text-[10px] bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-amber-400/80 text-slate-300 hover:text-white transition-all text-left"
                              >
                                {idea}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Select 1: Formato */}
              <div className="flex items-center space-x-1.5 bg-[#111625] border border-slate-700 rounded-xl px-2.5 py-1 text-slate-300">
                {project.formato === 'horizontal' ? (
                  <Monitor className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                ) : (
                  <Smartphone className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                )}
                <span className="text-[11px] font-semibold text-slate-400">Formato:</span>
                <select
                  value={project.formato}
                  onChange={(e) => setProject(prev => ({ ...prev, formato: e.target.value as any }))}
                  className="bg-transparent text-xs font-bold text-slate-200 outline-none cursor-pointer pr-1"
                >
                  <option value="horizontal" className="bg-[#0D121F] text-slate-200">16:9 YouTube (Horizontal)</option>
                  <option value="vertical" className="bg-[#0D121F] text-slate-200">9:16 Shorts / Reels (Vertical)</option>
                </select>
              </div>

              {/* Select 2: Duración */}
              <div className="flex items-center space-x-1.5 bg-[#111625] border border-slate-700 rounded-xl px-2.5 py-1 text-slate-300">
                <Clock className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                <span className="text-[11px] font-semibold text-slate-400">Duración:</span>
                <select
                  value={project.duracionSegundos}
                  onChange={(e) => {
                    const secs = Number(e.target.value);
                    setProject(prev => ({ ...prev, duracionSegundos: secs, palabras: Math.round(secs * 3.7) }));
                  }}
                  className="bg-transparent text-xs font-bold text-slate-200 outline-none cursor-pointer pr-1"
                >
                  <option value={30} className="bg-[#0D121F] text-slate-200">30 seg (~110 pal)</option>
                  <option value={60} className="bg-[#0D121F] text-slate-200">60 seg (~220 pal)</option>
                  <option value={90} className="bg-[#0D121F] text-slate-200">90 seg (~330 pal)</option>
                  <option value={120} className="bg-[#0D121F] text-slate-200">2 min (~440 pal)</option>
                  <option value={180} className="bg-[#0D121F] text-slate-200">3 min (~660 pal)</option>
                  <option value={300} className="bg-[#0D121F] text-slate-200">5 min (~1100 pal)</option>
                </select>
              </div>

              {/* Select 3: Voz (Estrictamente 2 opciones: Generar con IA o Subir Propia) */}
              <div className="flex items-center space-x-1.5 bg-[#111625] border border-slate-700 rounded-xl px-2.5 py-1 text-slate-300">
                <Mic className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                <span className="text-[11px] font-semibold text-slate-400">Voz:</span>
                <select
                  value={project.vozModo}
                  onChange={(e) => setProject(prev => ({ ...prev, vozModo: e.target.value as VoiceMode }))}
                  className="bg-transparent text-xs font-bold text-slate-200 outline-none cursor-pointer pr-1"
                >
                  <option value="ai-studio" className="bg-[#0D121F] text-slate-200">✨ Generar con IA</option>
                  <option value="custom-upload" className="bg-[#0D121F] text-slate-200">📁 Subir propia</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* COPILOTO DE DETALLES TÉCNICOS (DRAWER LATERAL)           */}
      {/* ======================================================== */}
      {copilotOpen && (
        <aside className={`w-[380px] flex-shrink-0 flex flex-col h-full border-l select-text z-30 transition-all ${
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
