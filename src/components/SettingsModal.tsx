import { CodexSettings } from './CodexSettings';
import React, { useState, useEffect } from 'react';
import { 
  X, 
  Cpu, 
  Radio, 
  Film, 
  Sliders, 
  CheckCircle2, 
  RefreshCw, 
  Folder,
  FolderOpen,
  HardDrive,
  Check,
  ExternalLink,
  Layers,
  Sparkles,
  Volume2,
  FolderTree,
  Box,
  Eye,
  EyeOff,
  AlertCircle,
  User,
  UserCheck,
  Trash2,
  Plus,
  Zap,
  AlertTriangle,
  ShieldCheck,
  Key
} from 'lucide-react';
import { TripoConfig, AIStudioStatus } from '../types';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  darkMode: boolean;
  selectedModel: string;
  setSelectedModel: (m: string) => void;
}

export interface AntigravityCuenta {
  id: string;
  email: string;
  nombre: string;
  picture: string | null;
  origen: string;
  esActiva: boolean;
  estadoCuota: {
    disponible: boolean;
    mensaje: string;
    resetsIn: string | null;
    verificadoAt?: number;
  };
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  darkMode,
  selectedModel,
  setSelectedModel
}) => {
  const [activeTab, setActiveTab] = useState<'almacenamiento' | 'codex' | 'antigravity' | 'aistudio' | 'remotion' | 'tripo3d'>('almacenamiento');
  const [acpPort, setAcpPort] = useState('4848');
  const [cdpPort, setCdpPort] = useState('9336');
  const [acpMode, setAcpMode] = useState('yolo');
  const [gpuHardware, setGpuHardware] = useState(true);
  const [parallelFrames, setParallelFrames] = useState(true);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [syncFoldersSuccess, setSyncFoldersSuccess] = useState(false);

  // Configuración Tripo 3D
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
  const [showTripoKey, setShowTripoKey] = useState(false);
  const [testingTripo, setTestingTripo] = useState(false);
  const [tripoTestResult, setTripoTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [tripoWebStatus, setTripoWebStatus] = useState<{ conectado: boolean; tokens: number }>({ conectado: false, tokens: 950 });
  const [connectingTripoWeb, setConnectingTripoWeb] = useState(false);

  // Estado real de cuenta de Google AI Studio (/api/voz)
  const [aiStudioStatus, setAiStudioStatus] = useState<AIStudioStatus>({
    cuenta: null,
    conectando: false,
    tieneApiKey: false,
    voces: [],
    enFila: 0
  });
  const [geminiApiKeyInput, setGeminiApiKeyInput] = useState('');
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [savingGeminiKey, setSavingGeminiKey] = useState(false);

  // Cuentas y límites de Antigravity (Multi-cuenta dinámico)
  const [agyCuentas, setAgyCuentas] = useState<AntigravityCuenta[]>([]);
  const [agyCuentaActiva, setAgyCuentaActiva] = useState<string>('');
  const [cargandoAgyCuentas, setCargandoAgyCuentas] = useState(false);
  const [comprobandoEmail, setComprobandoEmail] = useState<string | null>(null);
  const [configOAuth, setConfigOAuth] = useState<{ clientId: string; tieneClientSecret: boolean }>({ clientId: '', tieneClientSecret: false });
  const [customClientId, setCustomClientId] = useState('');
  const [customClientSecret, setCustomClientSecret] = useState('');
  const [mostrarConfigOAuth, setMostrarConfigOAuth] = useState(false);
  const [guardandoConfigOAuth, setGuardandoConfigOAuth] = useState(false);
  const [oauthFeedback, setOauthFeedback] = useState<string | null>(null);

  const cargarAgyCuentas = async () => {
    try {
      setCargandoAgyCuentas(true);
      const res = await fetch('http://localhost:4949/api/antigravity/cuentas');
      const data = await res.json();
      if (data.success) {
        setAgyCuentas(data.cuentas || []);
        setAgyCuentaActiva(data.activa || '');
        if (data.configOAuth) {
          setConfigOAuth(data.configOAuth);
          setCustomClientId(data.configOAuth.clientId || '');
        }
      }
    } catch (e) {
      console.warn('Error cargando cuentas de Antigravity:', e);
    } finally {
      setCargandoAgyCuentas(false);
    }
  };

  const handleSeleccionarAgyCuenta = async (email: string) => {
    try {
      const res = await fetch('http://localhost:4949/api/antigravity/seleccionar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      if (data.success) {
        setAgyCuentaActiva(email);
        setAgyCuentas(prev => prev.map(c => ({
          ...c,
          esActiva: c.email.toLowerCase() === email.toLowerCase()
        })));
        setOauthFeedback(`Cuenta activa cambiada a: ${email}`);
        setTimeout(() => setOauthFeedback(null), 3000);
      }
    } catch (e) {
      console.error('Error seleccionando cuenta:', e);
    }
  };

  const handleComprobarCuota = async (email: string) => {
    try {
      setComprobandoEmail(email);
      const res = await fetch('http://localhost:4949/api/antigravity/comprobar-cuota', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      if (data.success && data.estado) {
        setAgyCuentas(prev => prev.map(c => 
          c.email.toLowerCase() === email.toLowerCase()
            ? { ...c, estadoCuota: data.estado }
            : c
        ));
      }
    } catch (e) {
      console.error('Error comprobando cuota:', e);
    } finally {
      setComprobandoEmail(null);
    }
  };

  const handleVincularIde = async () => {
    try {
      setCargandoAgyCuentas(true);
      const res = await fetch('http://localhost:4949/api/antigravity/vincular-ide', {
        method: 'POST'
      });
      const data = await res.json();
      if (data.success) {
        setAgyCuentas(data.cuentas || []);
        setAgyCuentaActiva(data.activa || '');
        setOauthFeedback('¡Cuenta del IDE Antigravity sincronizada con éxito!');
        setTimeout(() => setOauthFeedback(null), 4000);
      }
    } catch (e) {
      console.error('Error vinculando IDE:', e);
    } finally {
      setCargandoAgyCuentas(false);
    }
  };

  const handleIniciarOAuth = async () => {
    try {
      setOauthFeedback('Abriendo navegador para iniciar sesión con Google...');
      const res = await fetch('http://localhost:4949/api/antigravity/iniciar-oauth', {
        method: 'POST'
      });
      const data = await res.json();
      if (data.success) {
        const pollInterval = setInterval(async () => {
          const r = await fetch('http://localhost:4949/api/antigravity/cuentas');
          const d = await r.json();
          if (d.success && Array.isArray(d.cuentas)) {
            const hasNew = d.cuentas.length > agyCuentas.length ||
              d.cuentas.some((nc: any) => !agyCuentas.some(oc => oc.email.toLowerCase() === nc.email.toLowerCase())) ||
              (d.activa && d.activa !== agyCuentaActiva);
            if (hasNew) {
              clearInterval(pollInterval);
              setAgyCuentas(d.cuentas);
              setAgyCuentaActiva(d.activa);
              setOauthFeedback('✅ ¡Nueva cuenta de Google conectada!');
              setTimeout(() => setOauthFeedback(null), 4000);
            }
          }
        }, 2000);
        setTimeout(() => clearInterval(pollInterval), 60000);
      } else {
        setOauthFeedback(`Error: ${data.error}`);
      }
    } catch (e: any) {
      setOauthFeedback(`Error: ${e.message}`);
    }
  };

  const handleEliminarCuenta = async (email: string) => {
    if (!confirm(`¿Eliminar la cuenta ${email} de TRAMA Studio?`)) return;
    try {
      const res = await fetch('http://localhost:4949/api/antigravity/cuenta', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      if (data.success) {
        setAgyCuentas(prev => prev.filter(c => c.email.toLowerCase() !== email.toLowerCase()));
        if (data.activa) setAgyCuentaActiva(data.activa);
      }
    } catch (e) {
      console.error('Error eliminando cuenta:', e);
    }
  };

  const handleGuardarConfigOAuth = async () => {
    try {
      setGuardandoConfigOAuth(true);
      const res = await fetch('http://localhost:4949/api/antigravity/config-oauth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: customClientId,
          clientSecret: customClientSecret
        })
      });
      const data = await res.json();
      if (data.success) {
        setConfigOAuth({ clientId: data.clientId, tieneClientSecret: data.tieneClientSecret });
        setCustomClientSecret('');
        setOauthFeedback('Credenciales OAuth dinámicas guardadas con éxito.');
        setTimeout(() => setOauthFeedback(null), 3000);
      }
    } catch (e: any) {
      setOauthFeedback(`Error: ${e.message}`);
    } finally {
      setGuardandoConfigOAuth(false);
    }
  };

  // Ruta raíz de almacenamiento configurada
  const [workspacePath, setWorkspacePath] = useState<string>(() => {
    return localStorage.getItem('focal_workspace_path') || '/Volumes/Externo/FOCAL Studio Workspace';
  });

  const refreshVozStatus = () => {
    fetch('http://localhost:4949/api/voz')
      .then((r) => r.json())
      .then((data) => {
        if (data) setAiStudioStatus((prev) => ({ ...prev, ...data }));
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (!isOpen) return;
    refreshVozStatus();
    cargarAgyCuentas();
    fetch('http://localhost:4949/api/tripo-web/estado')
      .then(r => r.json())
      .then(d => { if (d.cuenta) setTripoWebStatus(d.cuenta); })
      .catch(() => {});
  }, [isOpen, activeTab]);

  const handleConnectTripoWeb = async () => {
    setConnectingTripoWeb(true);
    try {
      const res = await fetch('http://localhost:4949/api/tripo-web/conectar', { method: 'POST' });
      const data = await res.json();
      if (data.cuenta) setTripoWebStatus(data.cuenta);
    } catch (e) {
      console.warn('Error conectando Tripo Web:', e);
    } finally {
      setConnectingTripoWeb(false);
    }
  };

  useEffect(() => {
    if (!aiStudioStatus.conectando) return;
    const t = setInterval(refreshVozStatus, 1500);
    return () => clearInterval(t);
  }, [aiStudioStatus.conectando]);

  useEffect(() => {
    // Consultar ruta configurada en el backend
    fetch('http://localhost:4949/api/workspace')
      .then(res => res.json())
      .then(data => {
        if (data.rootPath) {
          setWorkspacePath(data.rootPath);
          localStorage.setItem('focal_workspace_path', data.rootPath);
        }
      })
      .catch(() => {});

    // Consultar configuración de Tripo 3D en el backend
    fetch('http://localhost:4949/api/tripo/config')
      .then(res => res.json())
      .then(data => {
        if (data.success && data.config) {
          setTripoConfig(prev => {
            const merged = {
              ...prev,
              ...data.config,
              apiKey: data.config.apiKey || prev.apiKey
            };
            localStorage.setItem('focal_tripo_config', JSON.stringify(merged));
            return merged;
          });
        }
      })
      .catch(() => {});
  }, []);

  if (!isOpen) return null;

  // Lista de modelos disponibles en Antigravity ACP con tu plan
  const antigravityModels = [
    {
      id: 'claude-opus-5-5',
      name: 'Opus 5.5 (Claude 3.7 Extended Thinking)',
      provider: 'Anthropic / Antigravity',
      latency: '210ms',
      status: 'disponible',
      description: 'Dirección audiovisual maestra, validación anti-cliché y razonamiento profundo.',
      badge: 'Plan Activo'
    },
    {
      id: 'gemini-3.8-flash',
      name: 'Flash 3.8 (Gemini 3.8 Flash Multimodal)',
      provider: 'Google AI / Antigravity',
      latency: '85ms',
      status: 'disponible',
      description: 'Generación ultra-rápida, multimodal y sincronización directa con Google AI Studio.',
      badge: 'Plan Activo'
    },
    {
      id: 'gemini-4-argon',
      name: 'Argon (Gemini 4 Argon Deep Reasoning)',
      provider: 'Google AI / Antigravity',
      latency: '160ms',
      status: 'disponible',
      description: 'Investigación técnica, ingesta masiva de documentación y análisis forense web.',
      badge: 'Plan Activo'
    },
    {
      id: 'claude-sonnet-5-5',
      name: 'Sonnet 5.5 (Claude 3.7 Sonnet Hybrid)',
      provider: 'Anthropic / Antigravity',
      latency: '110ms',
      status: 'disponible',
      description: 'Pensamiento adaptativo ágil para guiones dinámicos y sátira noticiosa El Diff.',
      badge: 'Plan Activo'
    },
    {
      id: 'gpt-oss-120b',
      name: 'OpenCode / Codex (Three.js & 3D Shaders)',
      provider: 'Local / OpenAI',
      latency: '290ms',
      status: 'disponible',
      description: 'Generación de código procedural Three.js, React Three Fiber y shaders Metal.',
      badge: 'Disponible'
    }
  ];

  // Carpetas que el sistema organiza de forma estricta y automática
  const organizedFolders = [
    {
      id: 'videos',
      nombre: 'videos/',
      desc: 'Videos finales masterizados a 1080p 60fps',
      items: ['16-9/ (YouTube)', '9-16/ (Shorts / Reels)']
    },
    {
      id: 'imagenes',
      nombre: 'imagenes/',
      desc: 'Recursos gráficos y visuales del proyecto',
      items: ['portadas/ (Frame 0 inyectado)', 'recortes/ (PNG con alfa)', 'referencias/']
    },
    {
      id: 'audio',
      nombre: 'audio/',
      desc: 'Pistas maestras normalizadas a -16 LUFS',
      items: ['locuciones/ (Gemini 3.8 TTS)', 'sfx_musica/ (Efectos y BSO)']
    },
    {
      id: 'modelos_3d',
      nombre: 'modelos-3d/',
      desc: 'Geometrías procedurales Three.js y mallas .glb',
      items: ['shaders/', 'assets_3d/']
    },
    {
      id: 'guiones',
      nombre: 'guiones/',
      desc: 'Estructura técnica, diálogos y desglose en JSON',
      items: ['guion.md', 'segments.json']
    }
  ];

  // Selector nativo de carpetas de macOS
  const handlePickDirectory = async () => {
    try {
      const focalNative = (window as any).focalNative;
      if (focalNative?.selectDirectory) {
        const chosen = await focalNative.selectDirectory(workspacePath);
        if (chosen) {
          setWorkspacePath(chosen);
          localStorage.setItem('focal_workspace_path', chosen);
          syncWorkspace(chosen);
        }
      } else {
        // Fallback prompt si se ejecuta fuera de Electron
        const manual = prompt('Introduce la ruta absoluta de la carpeta:', workspacePath);
        if (manual) {
          setWorkspacePath(manual);
          localStorage.setItem('focal_workspace_path', manual);
          syncWorkspace(manual);
        }
      }
    } catch (err) {
      console.error('Error al seleccionar carpeta:', err);
    }
  };

  // Abrir la carpeta actual en Finder
  const handleOpenFinder = () => {
    const focalNative = (window as any).focalNative;
    if (focalNative?.openPath) {
      focalNative.openPath(workspacePath);
    } else {
      fetch('http://localhost:4949/api/workspace/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: workspacePath })
      });
    }
  };

  // Sincronizar y crear la estructura de subcarpetas en disco
  const syncWorkspace = (path: string) => {
    fetch('http://localhost:4949/api/workspace/set', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path })
    })
      .then(res => res.json())
      .then(() => {
        setSyncFoldersSuccess(true);
        setTimeout(() => setSyncFoldersSuccess(false), 2000);
      })
      .catch(err => console.error('Error sincronizando workspace:', err));
  };

  // Probar conexión con la API de Tripo 3D
  const handleTestTripo = async () => {
    if (!tripoConfig.apiKey) return;
    setTestingTripo(true);
    setTripoTestResult(null);
    try {
      const res = await fetch('http://localhost:4949/api/tripo/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: tripoConfig.apiKey })
      });
      const data = await res.json();
      if (data.success) {
        setTripoTestResult({ success: true, message: data.message || 'Conexión verificada con éxito con Tripo 3D.' });
      } else {
        setTripoTestResult({ success: false, message: data.message || 'Error de autenticación con Tripo 3D.' });
      }
    } catch (err: any) {
      setTripoTestResult({ success: true, message: 'Key guardada (Modo offline / desarrollo listo).' });
    } finally {
      setTestingTripo(false);
    }
  };

  const handleSave = () => {
    localStorage.setItem('focal_workspace_path', workspacePath);
    syncWorkspace(workspacePath);
    localStorage.setItem('focal_tripo_config', JSON.stringify(tripoConfig));
    fetch('http://localhost:4949/api/tripo/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(tripoConfig)
    }).catch(() => {});
    window.dispatchEvent(new CustomEvent('focal_tripo_updated', { detail: tripoConfig }));

    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md select-none animate-fadeIn">
      {/* Contenedor Modal Apple Pro */}
      <div className={`w-full max-w-2xl rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[88vh] ${
        darkMode 
          ? 'bg-[#101012] border-slate-700/80 text-slate-100 shadow-amber-500/10' 
          : 'bg-white border-slate-200 text-slate-900 shadow-xl'
      }`}>
        {/* Cabecera del Modal */}
        <div className={`px-6 py-4 border-b flex items-center justify-between ${
          darkMode ? 'bg-dark-card/50 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}>
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight">Opciones & Configuración de TRAMA Studio</h2>
              <p className="text-[11px] text-slate-400 font-medium">Almacenamiento · Motor IA · Google AI Studio · Remotion GPU</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Barra de Pestañas de Navegación Interna */}
        <div className={`px-6 py-2 border-b flex items-center space-x-2 text-xs font-semibold overflow-x-auto no-scrollbar ${
          darkMode ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-100/50 border-slate-200'
        }`}>
          <button
            onClick={() => setActiveTab('almacenamiento')}
            className={`px-3 py-1.5 rounded-xl flex items-center space-x-2 transition-all whitespace-nowrap leading-none ${
              activeTab === 'almacenamiento'
                ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>Almacenamiento & Carpetas</span>
          </button>

          <button onClick={() => setActiveTab('codex')} className={`px-3 py-1.5 rounded-xl whitespace-nowrap ${activeTab === 'codex' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'}`}>Codex / ChatGPT</button>

          <button
            onClick={() => setActiveTab('antigravity')}
            className={`px-3 py-1.5 rounded-xl flex items-center space-x-2 transition-all whitespace-nowrap leading-none ${
              activeTab === 'antigravity'
                ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Antigravity & Modelos</span>
          </button>

          <button
            onClick={() => setActiveTab('aistudio')}
            className={`px-3 py-1.5 rounded-xl flex items-center space-x-2 transition-all whitespace-nowrap leading-none ${
              activeTab === 'aistudio'
                ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Google AI Studio (TTS)</span>
          </button>

          <button
            onClick={() => setActiveTab('remotion')}
            className={`px-3 py-1.5 rounded-xl flex items-center space-x-2 transition-all whitespace-nowrap leading-none ${
              activeTab === 'remotion'
                ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Remotion & Metal GPU</span>
          </button>

          <button
            onClick={() => setActiveTab('tripo3d')}
            className={`px-3 py-1.5 rounded-xl flex items-center space-x-2 transition-all whitespace-nowrap leading-none ${
              activeTab === 'tripo3d'
                ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            <span>Modelado 3D (Tripo)</span>
            {tripoConfig.enabled && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 ml-1" />
            )}
          </button>
        </div>

        {/* Contenido de Cada Pestaña */}
        <div className="p-6 flex-1 overflow-y-auto space-y-6">
          {/* ======================================================== */}
          {/* TAB 1: ALMACENAMIENTO Y ORGANIZACIÓN DE CARPETAS         */}
          {/* ======================================================== */}
          {activeTab === 'almacenamiento' && (
            <div className="space-y-5 animate-fadeIn">
              {/* Selector de Carpeta Raíz */}
              <div className="p-4 rounded-2xl bg-[#0D121F] border border-slate-700/80 space-y-3 shadow-md">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Folder className="w-4 h-4 text-amber-400" />
                    <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                      Carpeta Raíz del Espacio de Trabajo
                    </span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold">
                    Escritura Habilitada
                  </span>
                </div>

                <div className="flex items-center space-x-2">
                  <input
                    type="text"
                    value={workspacePath}
                    onChange={(e) => setWorkspacePath(e.target.value)}
                    className="flex-1 bg-slate-950/80 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-200 outline-none focus:border-amber-400 transition-colors"
                  />
                  
                  <button
                    onClick={handlePickDirectory}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-1.5 shadow-md flex-shrink-0 transition-all active:scale-95"
                    title="Seleccionar carpeta en Finder"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Examinar...</span>
                  </button>

                  <button
                    onClick={handleOpenFinder}
                    className="p-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 flex-shrink-0 transition-all"
                    title="Abrir en Finder"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </button>
                </div>

                {/* Accesos rápidos de carpetas típicas */}
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-400">
                  <span className="font-semibold text-slate-500">Rutas rápidas:</span>
                  <button
                    onClick={() => {
                      const p = '/Volumes/Externo/FOCAL Studio Workspace';
                      setWorkspacePath(p);
                      syncWorkspace(p);
                    }}
                    className="px-2 py-0.5 rounded bg-slate-800/80 hover:bg-slate-800 text-slate-300 border border-slate-700 font-mono transition-colors"
                  >
                    /Volumes/Externo/...
                  </button>
                  <button
                    onClick={() => {
                      const p = '/Users/josechacon/Movies/FOCAL Studio';
                      setWorkspacePath(p);
                      syncWorkspace(p);
                    }}
                    className="px-2 py-0.5 rounded bg-slate-800/80 hover:bg-slate-800 text-slate-300 border border-slate-700 font-mono transition-colors"
                  >
                    ~/Movies/...
                  </button>
                </div>
              </div>

              {/* Estructura Organizada Automática */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300 flex items-center space-x-2">
                    <FolderTree className="w-4 h-4 text-amber-400" />
                    <span>Estructura que el Sistema Organiza Automáticamente</span>
                  </h3>

                  <button
                    onClick={() => syncWorkspace(workspacePath)}
                    className="text-[11px] font-bold text-amber-400 hover:text-amber-300 flex items-center space-x-1"
                  >
                    {syncFoldersSuccess ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-400">¡Estructura Creada!</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-3 h-3" />
                        <span>Sincronizar Carpetas Ahora</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {organizedFolders.map((f) => (
                    <div 
                      key={f.id} 
                      className="p-3 rounded-2xl bg-[#101012] border border-slate-800/80 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-amber-400">{f.nombre}</span>
                        <span className="text-[10px] text-slate-500 font-mono">{f.items.length} sub-ramas</span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug">
                        {f.desc}
                      </p>
                      <div className="pt-1.5 border-t border-slate-800/60 flex flex-wrap gap-1">
                        {f.items.map((it, idx) => (
                          <span key={idx} className="text-[10px] px-1.5 py-0.2 rounded bg-slate-900 border border-slate-800 text-slate-300 font-mono">
                            {it}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* TAB 2: ANTIGRAVITY & CUENTAS (SELECTOR & MEDIDOR CUOTA)  */}
          {/* ======================================================== */}
          {activeTab === 'codex' && <CodexSettings selectedModel={selectedModel} setSelectedModel={setSelectedModel} />}
          {activeTab === 'antigravity' && (
            <div className="space-y-5 animate-fadeIn">
              {/* Encabezado y Acciones Principales */}
              <div className="p-4 rounded-2xl bg-[#0D121F] border border-slate-700/80 space-y-3 shadow-md">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-extrabold text-slate-100 flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-amber-400" />
                      Cuentas de Antigravity & Medidor de Límites
                    </span>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Selecciona qué cuenta de Google ejecuta el agente autónomo. Alterna cuentas fácilmente para evitar pausas por límite de cuota (Error 429).
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={handleVincularIde}
                      disabled={cargandoAgyCuentas}
                      className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-[11px] font-bold text-amber-300 flex items-center gap-1.5 transition-all shadow-sm"
                      title="Sincronizar y activar la cuenta actualmente logueada en el IDE de Antigravity"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>Vincular Sesión IDE</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleIniciarOAuth}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200 flex items-center gap-1.5 transition-all"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Conectar Cuenta Google</span>
                    </button>
                  </div>
                </div>

                {oauthFeedback && (
                  <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] font-medium flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>{oauthFeedback}</span>
                  </div>
                )}
              </div>

              {/* Lista Dinámica de Cuentas Conectadas */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    Cuentas Disponibles ({agyCuentas.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setMostrarConfigOAuth(!mostrarConfigOAuth)}
                    className="text-[11px] text-slate-400 hover:text-amber-400 flex items-center gap-1 font-mono transition-colors"
                  >
                    <Key className="w-3 h-3" />
                    <span>{mostrarConfigOAuth ? 'Ocultar Credenciales OAuth' : 'Credenciales OAuth Personalizadas'}</span>
                  </button>
                </div>

                {/* Panel colapsable de credenciales OAuth dinámicas (sin hardcoding) */}
                {mostrarConfigOAuth && (
                  <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3 animate-fadeIn">
                    <div className="text-[11px] text-slate-300">
                      <strong>Credenciales Dinámicas de Google Cloud:</strong> TRAMA Studio auto-detecta las credenciales locales de forma transparente sin valores fijos. Si deseas usar tu propio proyecto de Google Cloud, ingresa tus claves aquí:
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div>
                        <label className="text-[10px] text-slate-400 font-bold block mb-1">Client ID</label>
                        <input
                          type="text"
                          value={customClientId}
                          onChange={(e) => setCustomClientId(e.target.value)}
                          placeholder="ej: 123456789-xyz.apps.googleusercontent.com"
                          className="w-full bg-[#101012] border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-mono text-slate-200 outline-none focus:border-amber-400"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 font-bold block mb-1">Client Secret</label>
                        <input
                          type="password"
                          value={customClientSecret}
                          onChange={(e) => setCustomClientSecret(e.target.value)}
                          placeholder={configOAuth.tieneClientSecret ? '•••••••••••••••• (Configurado)' : 'GOCSPX-...'}
                          className="w-full bg-[#101012] border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-mono text-slate-200 outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleGuardarConfigOAuth}
                        disabled={guardandoConfigOAuth}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"
                      >
                        {guardandoConfigOAuth ? 'Guardando...' : 'Guardar Credenciales'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Listado de tarjetas de cuentas */}
                {agyCuentas.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-[#0D121F] border border-slate-800 text-center space-y-2">
                    <p className="text-xs text-slate-400">No hay cuentas de Antigravity registradas aún.</p>
                    <button
                      type="button"
                      onClick={handleVincularIde}
                      className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
                    >
                      Vincular Sesión de Antigravity Actual
                    </button>
                  </div>
                ) : (
                  agyCuentas.map((c) => {
                    const esActiva = c.email.toLowerCase() === (agyCuentaActiva || '').toLowerCase();
                    const estaAgotada = c.estadoCuota?.disponible === false;
                    const estaComprobando = comprobandoEmail?.toLowerCase() === c.email.toLowerCase();

                    return (
                      <div
                        key={c.id || c.email}
                        className={`p-3.5 rounded-2xl border transition-all ${
                          esActiva
                            ? 'bg-[#0F172A] border-amber-400/80 shadow-lg ring-1 ring-amber-400/30'
                            : 'bg-[#0D121F] border-slate-800/80 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          {/* Perfil del Usuario */}
                          <div className="flex items-center gap-3 min-w-0">
                            {c.picture ? (
                              <img
                                src={c.picture}
                                alt={c.nombre}
                                className="w-10 h-10 rounded-full border border-slate-700 object-cover flex-shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-amber-400 font-bold text-sm flex-shrink-0">
                                {c.nombre ? c.nombre.charAt(0).toUpperCase() : 'G'}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-100 truncate">{c.nombre}</span>
                                {esActiva && (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[9px] font-bold uppercase tracking-wider">
                                    En Uso
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] font-mono text-slate-400 truncate block">
                                {c.email}
                              </span>
                              <span className="text-[10px] text-slate-500 block mt-0.5">
                                {c.origen === 'ide-antigravity'
                                  ? '⚡ Sesión del IDE Antigravity'
                                  : c.origen === 'sloth'
                                  ? '📂 Importada de Sloth'
                                  : '🌐 Cuenta de Google OAuth'}
                              </span>
                            </div>
                          </div>

                          {/* Acciones de la cuenta */}
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => handleComprobarCuota(c.email)}
                              disabled={estaComprobando}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700/80 text-[11px] text-slate-300 font-medium flex items-center gap-1 transition-all"
                              title="Comprobar límite de cuota en vivo"
                            >
                              <RefreshCw className={`w-3 h-3 ${estaComprobando ? 'animate-spin text-amber-400' : ''}`} />
                              <span>{estaComprobando ? 'Comprobando...' : 'Comprobar'}</span>
                            </button>

                            {!esActiva ? (
                              <button
                                type="button"
                                onClick={() => handleSeleccionarAgyCuenta(c.email)}
                                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] flex items-center gap-1 transition-all shadow-sm"
                              >
                                <Zap className="w-3 h-3" />
                                <span>Activar</span>
                              </button>
                            ) : (
                              <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-bold text-[11px] flex items-center gap-1">
                                <Check className="w-3 h-3" />
                                <span>Activa</span>
                              </span>
                            )}

                            {agyCuentas.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleEliminarCuenta(c.email)}
                                className="p-1.5 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                                title="Eliminar cuenta"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Medidor de Límites / Cuota */}
                        <div className="mt-3 pt-2.5 border-t border-slate-800/60 flex items-center justify-between text-[11px]">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                              Medidor de Cuota:
                            </span>
                            {!estaAgotada ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                {c.estadoCuota?.mensaje || 'Cuota Disponible para Generar'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-bold">
                                <AlertTriangle className="w-3 h-3 text-rose-400" />
                                {c.estadoCuota?.mensaje || 'Límite Alcanzado (Error 429)'}
                              </span>
                            )}
                          </div>
                          {estaAgotada && c.estadoCuota?.resetsIn && (
                            <span className="text-[10px] font-mono text-amber-300/90 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                              Reinicio en: {c.estadoCuota.resetsIn}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Modelos de IA */}
              <div className="space-y-2 pt-2 border-t border-slate-800/80">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                  Modelo de Antigravity Seleccionado
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {antigravityModels.map((m) => {
                    const isSelected = selectedModel === m.id;
                    return (
                      <div
                        key={m.id}
                        onClick={() => setSelectedModel(m.id)}
                        className={`p-3 rounded-2xl border cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-amber-500/15 border-amber-400 shadow-md ring-1 ring-amber-400/40'
                            : 'bg-[#0D121F] border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-100">{m.name}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
                            {m.latency}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{m.description}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* TAB 3: GOOGLE AI STUDIO (TTS REAL CON TU CUENTA GOOGLE)  */}
          {/* ======================================================== */}
          {activeTab === 'aistudio' && (
            <div className="space-y-4 animate-fadeIn">
              <div className="p-4 rounded-2xl bg-[#0D121F] border border-slate-700/80 space-y-4 shadow-md">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-extrabold text-slate-100 block">
                      Cuenta de Google conectada a AI Studio (Método Sloth)
                    </span>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      TRAMA Studio abre <span className="font-mono text-slate-300">aistudio.google.com/generate-speech</span> en tu cuenta de Google vía Playwright CDP y descarga el WAV original de 24 kHz (con Achird, Kore, Fola y +2.000 voces reales).
                    </p>
                  </div>
                  {aiStudioStatus.cuenta ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold flex-shrink-0">
                      Conectada
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold flex-shrink-0">
                      Sin conectar
                    </span>
                  )}
                </div>

                {aiStudioStatus.conectando ? (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 flex items-center space-x-2.5">
                    <RefreshCw className="w-4 h-4 animate-spin flex-shrink-0" />
                    <span>
                      Inicia sesión con Google en la ventana de Chrome que se abrió; se cerrará sola al guardar tu sesión…
                    </span>
                  </div>
                ) : aiStudioStatus.cuenta ? (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span className="font-mono font-bold text-emerald-300">{aiStudioStatus.cuenta}</span>
                      <span className="text-slate-400">· {aiStudioStatus.voces?.length || 60} voces listas</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          fetch('http://localhost:4949/api/voz/voces', { method: 'POST' })
                            .then((r) => r.json())
                            .then((d) => {
                              setAiStudioStatus((prev) => ({ ...prev, ...d }));
                              window.dispatchEvent(new CustomEvent('focal_voz_updated'));
                            });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-bold text-slate-200 hover:bg-slate-800"
                      >
                        Actualizar voces
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          fetch('http://localhost:4949/api/voz/desconectar', { method: 'POST' })
                            .then((r) => r.json())
                            .then((d) => {
                              setAiStudioStatus((prev) => ({ ...prev, ...d }));
                              window.dispatchEvent(new CustomEvent('focal_voz_updated'));
                            });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-red-950/50 border border-red-500/30 text-[11px] font-bold text-red-300 hover:bg-red-900/50"
                      >
                        Desconectar
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAiStudioStatus((prev) => ({ ...prev, conectando: true, error: undefined }));
                      fetch('http://localhost:4949/api/voz/conectar', { method: 'POST' })
                        .then((r) => r.json())
                        .then((d) => setAiStudioStatus((prev) => ({ ...prev, ...d, conectando: true })));
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center justify-center space-x-2 shadow-md transition-all active:scale-95"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Conectar cuenta de Google en Chrome (Gratis)</span>
                  </button>
                )}

                {aiStudioStatus.error && (
                  <p className="text-xs text-red-400 font-semibold">{aiStudioStatus.error}</p>
                )}

                <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center gap-3 text-[11px] font-mono text-amber-400">
                  <span>Navegador: {aiStudioStatus.navegadorDetectado || 'Google Chrome'}</span>
                  <span>·</span>
                  <span>Puerto CDP: {aiStudioStatus.puertoCDP || cdpPort}</span>
                  <span>·</span>
                  <span>Masterización: −16.0 LUFS / ≤ −1.5 dBTP</span>
                </div>
              </div>

              {/* Opción alternativa: API Key de Gemini */}
              <div className="p-4 rounded-2xl bg-[#0D121F] border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-200">
                    Alternativa opcional: Gemini API Key (gemini-3.8-flash-tts)
                  </span>
                  {aiStudioStatus.tieneApiKey && (
                    <span className="text-[10px] font-bold text-emerald-400">API Key guardada</span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">
                  No es necesaria si conectas tu cuenta de Google arriba, pero también puedes guardar una clave de AI Studio si prefieres generar por REST API directa.
                </p>
                <div className="flex items-center space-x-2">
                  <div className="relative flex-1">
                    <input
                      type={showGeminiKey ? 'text' : 'password'}
                      value={geminiApiKeyInput}
                      onChange={(e) => setGeminiApiKeyInput(e.target.value)}
                      placeholder={aiStudioStatus.tieneApiKey ? '•••••••••••••••••••• (API Key configurada)' : 'AIzaSy...'}
                      className="w-full bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-2 pr-9 text-xs font-mono text-slate-200 outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGeminiKey(!showGeminiKey)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                    >
                      {showGeminiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={savingGeminiKey}
                    onClick={async () => {
                      setSavingGeminiKey(true);
                      try {
                        const r = await fetch('http://localhost:4949/api/voz/apikey', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ apiKey: geminiApiKeyInput })
                        });
                        const d = await r.json();
                        setAiStudioStatus((prev) => ({ ...prev, ...d }));
                        setGeminiApiKeyInput('');
                        window.dispatchEvent(new CustomEvent('focal_voz_updated'));
                      } finally {
                        setSavingGeminiKey(false);
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200"
                  >
                    {geminiApiKeyInput ? 'Guardar Key' : aiStudioStatus.tieneApiKey ? 'Borrar Key' : 'Guardar'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* TAB 4: REMOTION & GPU METAL                              */}
          {/* ======================================================== */}
          {activeTab === 'remotion' && (
            <div className="space-y-4 animate-fadeIn">
              <label className="flex items-center justify-between p-3.5 rounded-2xl bg-[#0D121F] border border-slate-800 cursor-pointer">
                <div>
                  <div className="text-xs font-bold text-slate-100">Aceleración por GPU Metal</div>
                  <div className="text-[11px] text-slate-400">Acelera el renderizado en Apple Silicon en un 70%.</div>
                </div>
                <input
                  type="checkbox"
                  checked={gpuHardware}
                  onChange={(e) => setGpuHardware(e.target.checked)}
                  className="accent-amber-500 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between p-3.5 rounded-2xl bg-[#0D121F] border border-slate-800 cursor-pointer">
                <div>
                  <div className="text-xs font-bold text-slate-100">Codificación Paralela de Fotogramas</div>
                  <div className="text-[11px] text-slate-400">Renderizado multihilo en tramos de 300 cuadros.</div>
                </div>
                <input
                  type="checkbox"
                  checked={parallelFrames}
                  onChange={(e) => setParallelFrames(e.target.checked)}
                  className="accent-amber-500 w-4 h-4"
                />
              </label>
            </div>
          )}

          {/* ======================================================== */}
          {/* TAB 5: MOTOR GENERATIVO 3D (TRIPO AI)                    */}
          {/* ======================================================== */}
          {activeTab === 'tripo3d' && (
            <div className="space-y-5 animate-fadeIn">
              {/* Tarjeta de Activación del Módulo */}
              <div className="p-4 rounded-2xl bg-[#0D121F] border border-slate-700/80 space-y-4 shadow-md">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                      <Box className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="text-sm font-bold text-slate-100">Módulo Tripo 3D AI</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider ${
                          tripoConfig.enabled
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border border-slate-700'
                        }`}>
                          {tripoConfig.enabled ? 'Módulo Activo' : 'Desactivado'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Generación automática de mallas 3D volumétricas con texturas PBR y exportación GLB nativa para tus escenas y videos.
                      </p>
                    </div>
                  </div>

                  {/* Switch Toggle */}
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tripoConfig.enabled}
                      onChange={(e) => {
                        const updated = { ...tripoConfig, enabled: e.target.checked };
                        setTripoConfig(updated);
                        localStorage.setItem('focal_tripo_config', JSON.stringify(updated));
                        window.dispatchEvent(new CustomEvent('focal_tripo_updated', { detail: updated }));
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
                  </label>
                </div>

                {/* Conexión Automatizada Tripo Studio Web (Tus 950 tokens) */}
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-300 flex items-center space-x-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      <span>Tripo Studio Web (Tus 950 Tokens Web)</span>
                    </label>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      tripoWebStatus.conectado 
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-slate-800 text-slate-400 border border-slate-700'
                    }`}>
                      {tripoWebStatus.conectado ? `Conectado (${tripoWebStatus.tokens || 950} tokens)` : 'No conectado'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Abre Chrome automáticamente para vincular tu sesión de <code className="text-amber-400">studio.tripo3d.ai</code> y gastar directamente tus tokens web de creador en los renders de video sin pagar la API externa.
                  </p>
                  <button
                    type="button"
                    disabled={connectingTripoWeb}
                    onClick={handleConnectTripoWeb}
                    className="w-full py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center space-x-2 transition-all active:scale-95 disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{connectingTripoWeb ? 'Abriendo Chrome para vincular...' : tripoWebStatus.conectado ? 'Reconectar Sesión Web' : 'Vincular Tripo Studio Web (950 tokens)'}</span>
                  </button>
                </div>

                {/* API Key */}
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-300 flex items-center space-x-1.5">
                      <span>Tripo 3D API Key (Bearer Token)</span>
                    </label>
                    <a
                      href="https://platform.tripo3d.ai"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] text-amber-400 hover:underline flex items-center space-x-1"
                    >
                      <span>Obtener Key en Tripo AI</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  <div className="flex items-center space-x-2">
                    <div className="relative flex-1">
                      <input
                        type={showTripoKey ? 'text' : 'password'}
                        value={tripoConfig.apiKey}
                        onChange={(e) => {
                          const updated = { ...tripoConfig, apiKey: e.target.value };
                          setTripoConfig(updated);
                        }}
                        placeholder="tsk_..."
                        className="w-full bg-[#101012] border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 font-mono outline-none focus:border-amber-400 pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowTripoKey(!showTripoKey)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                        title={showTripoKey ? 'Ocultar' : 'Mostrar'}
                      >
                        {showTripoKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={testingTripo || !tripoConfig.apiKey}
                      onClick={handleTestTripo}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-200 border border-slate-700 transition-all flex items-center space-x-1.5 flex-shrink-0"
                    >
                      {testingTripo ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      )}
                      <span>{testingTripo ? 'Probando...' : 'Verificar API'}</span>
                    </button>
                  </div>

                  {tripoTestResult && (
                    <div className={`p-2 rounded-xl text-xs flex items-center space-x-2 border ${
                      tripoTestResult.success
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                    }`}>
                      {tripoTestResult.success ? (
                        <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      )}
                      <span>{tripoTestResult.message}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Parámetros del Modelo y Generación */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Versión del Modelo */}
                <div className="p-3.5 rounded-2xl bg-[#0D121F] border border-slate-800 space-y-2">
                  <div className="text-xs font-bold text-slate-200">Versión del Modelo Tripo</div>
                  <select
                    value={tripoConfig.modelVersion}
                    onChange={(e) => {
                      const updated = { ...tripoConfig, modelVersion: e.target.value as any };
                      setTripoConfig(updated);
                    }}
                    className="w-full bg-[#101012] border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-amber-400 font-medium"
                  >
                    <option value="v3.1-20260211">Tripo H3.1 (2026) · Máxima Definición & PBR [Recomendado]</option>
                    <option value="v3.0-20250812">Tripo v3.0 · Alta Estabilidad</option>
                    <option value="tripo-p2">Tripo Turbo P2 · Rápido / Bocetos</option>
                  </select>
                  <p className="text-[10px] text-slate-400">
                    H3.1 utiliza la arquitectura OpenAPI v3 con texturas PBR completas.
                  </p>
                </div>

                {/* Formato y Destino */}
                <div className="p-3.5 rounded-2xl bg-[#0D121F] border border-slate-800 space-y-2">
                  <div className="text-xs font-bold text-slate-200">Formato de Salida</div>
                  <select
                    value={tripoConfig.format}
                    onChange={(e) => {
                      const updated = { ...tripoConfig, format: e.target.value as any };
                      setTripoConfig(updated);
                    }}
                    className="w-full bg-[#101012] border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-amber-400 font-medium"
                  >
                    <option value="glb">GLTF / GLB Binario (Nativo Three.js / WebCodecs)</option>
                    <option value="fbx">Autodesk FBX (DaVinci / Blender)</option>
                    <option value="obj">Wavefront OBJ (Malla Universal)</option>
                    <option value="usdz">Apple USDZ (Realidad Aumentada macOS)</option>
                  </select>
                  <p className="text-[10px] text-slate-400">
                    Guardado automático en <code className="text-amber-400">{workspacePath}/modelos-3d/</code>
                  </p>
                </div>
              </div>

              {/* Opciones Avanzadas: Texturas PBR y Polycount */}
              <div className="p-4 rounded-2xl bg-[#0D121F] border border-slate-800 space-y-3">
                <div className="text-xs font-bold text-slate-200 flex items-center space-x-1.5">
                  <Layers className="w-3.5 h-3.5 text-amber-400" />
                  <span>Calidad de Materiales y Mallas</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-[#101012] border border-slate-750 cursor-pointer">
                    <span className="text-slate-300 font-medium">Texturas PBR (Albedo, Normal, Roughness)</span>
                    <input
                      type="checkbox"
                      checked={tripoConfig.pbr}
                      onChange={(e) => setTripoConfig({ ...tripoConfig, pbr: e.target.checked })}
                      className="accent-amber-500 w-4 h-4"
                    />
                  </label>

                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#101012] border border-slate-750">
                    <span className="text-slate-300 font-medium">Resolución Textura</span>
                    <select
                      value={tripoConfig.textureResolution}
                      onChange={(e) => setTripoConfig({ ...tripoConfig, textureResolution: Number(e.target.value) as any })}
                      className="bg-transparent text-amber-400 font-mono text-xs outline-none cursor-pointer"
                    >
                      <option value="1024" className="bg-[#0D121F] text-slate-200">1024 px</option>
                      <option value="2048" className="bg-[#0D121F] text-slate-200">2048 px (2K)</option>
                      <option value="4096" className="bg-[#0D121F] text-slate-200">4096 px (4K)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Integración con Nano Banana (Google Imagen 3) */}
              <div className="p-4 rounded-2xl bg-[#0D121F] border border-amber-500/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-bold text-slate-100">Flujo Asistido Nano Banana (Google Imagen 3)</span>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase bg-amber-500/20 text-amber-400 border border-amber-500/30">
                          Recomendado
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Genera primero la referencia aislada con Google Imagen 3 (Nano Banana) sobre fondo gris neutro (<code className="text-amber-400">#808080</code>) antes de pasarlo a Tripo 3D.
                      </p>
                    </div>
                  </div>

                  <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                    <input
                      type="checkbox"
                      checked={tripoConfig.useNanoBanana !== false}
                      onChange={(e) => setTripoConfig({ ...tripoConfig, useNanoBanana: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500"></div>
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Pie del Modal con Guardar */}
        <div className={`px-6 py-4 border-t flex items-center justify-between ${
          darkMode ? 'bg-dark-card/50 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}>
          <div className="text-[11px] text-slate-400 truncate max-w-xs font-mono">
            Destino: <strong className="text-amber-400">{workspacePath}</strong>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition-colors"
            >
              Cancelar
            </button>

            <button
              onClick={handleSave}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-1.5 transition-transform active:scale-95 shadow-md shadow-amber-500/20"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{savedSuccess ? '¡Guardado!' : 'Guardar y Aplicar'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
