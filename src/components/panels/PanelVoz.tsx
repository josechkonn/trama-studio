import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Mic,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Check,
  ArrowRight,
  Sparkles,
  FileAudio,
  Upload,
  CheckCircle2,
  RotateCw,
  RotateCcw,
  RefreshCw,
  Download,
  LogIn,
  LogOut,
  Sliders,
  AlertCircle,
  Search,
  Key,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  AudioWaveform,
  Star,
  Settings2,
  Zap,
  HardDrive,
  ShieldCheck,
  Power
} from 'lucide-react';
import {
  VideoProject,
  StudioPanelId,
  AIStudioStatus,
  AIStudioVoiceItem,
  ElevenLabsStatus,
  ElevenLabsVoiceItem,
  VoiceStudioStatus,
  VoiceStudioVoiceItem,
  VoiceMode
} from '../../types';
import type { ModoVozCap } from '../../../resources/motor/interfaz/capacidades.mjs';

interface PanelVozProps {
  darkMode: boolean;
  project: VideoProject;
  setProject: React.Dispatch<React.SetStateAction<VideoProject>>;
  onNavigateToPanel: (panel: StudioPanelId) => void;
  onNavigateToChat: () => void;
  onStartPipeline?: (voice?: string) => void;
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
  onOpenVozSettings?: () => void;
  isGenerating?: boolean;
  /** Measured progress of the voice being generated. */
  avanceVoz?: { porcentaje: number; texto: string };
  /** Modos de voz que el estilo permite; por defecto todos. */
  modosPermitidos?: ModoVozCap[];
}

const DEFAULT_FALLBACK_VOICES: AIStudioVoiceItem[] = [
  { nombre: 'Achird', descripcion: 'Friendly & warm · Amigable, cercana y natural', grupo: 'Clásicas AI Studio' },
  { nombre: 'Kore', descripcion: 'Firm & serene · Firme, profesional y documental', grupo: 'Clásicas AI Studio' },
  { nombre: 'Orus', descripcion: 'Firm & clear · Pedagógica, técnica y articulada', grupo: 'Clásicas AI Studio' },
  { nombre: 'Zephyr', descripcion: 'Bright & energetic · Brillante y dinámica (Reels)', grupo: 'Clásicas AI Studio' },
  { nombre: 'Puck', descripcion: 'Upbeat & witty · Ágil, conversacional y expresiva', grupo: 'Clásicas AI Studio' },
  { nombre: 'Charon', descripcion: 'Informative & deep · Informativa, seria y profunda', grupo: 'Clásicas AI Studio' },
  { nombre: 'Fenrir', descripcion: 'Excitable & intense · Grave, intensa y cinematográfica', grupo: 'Clásicas AI Studio' },
  { nombre: 'Aoede', descripcion: 'Breezy & natural · Fluida, cálida y melódica', grupo: 'Clásicas AI Studio' },
  { nombre: 'Sulafat', descripcion: 'Warm & rich · Cálida y envolvente', grupo: 'Clásicas AI Studio' },
  { nombre: 'Sadaltager', descripcion: 'Knowledgeable · Experta y divulgativa', grupo: 'Clásicas AI Studio' },
  { nombre: 'Fola', descripcion: 'Clear and friendly · Medium pitch', grupo: 'Call Center / News' },
  { nombre: 'Bodi', descripcion: 'Quiet and intimate · Low pitch', grupo: 'Tutor' },
  { nombre: 'Lumi', descripcion: 'Warm and approachable · Low pitch', grupo: 'Tutor' },
  { nombre: 'Enzo', descripcion: 'Crisp and eager · Low pitch', grupo: 'Storyteller' },
  { nombre: 'Riko', descripcion: 'Confident and clear · Deep pitch', grupo: 'Storyteller' },
  { nombre: 'Brio', descripcion: 'Quiet and intimate · Medium-low pitch', grupo: 'Podcast' },
  { nombre: 'Cruz', descripcion: 'Poised and professional · Deep pitch', grupo: 'Professional' },
  { nombre: 'Tova', descripcion: 'Resonant and soothing · Medium-low pitch', grupo: 'Professional' }
];

const TOP_FEATURED_VOICES = [
  { nombre: 'Achird', rol: 'Favorita', desc: 'Amigable, cálida y natural' },
  { nombre: 'Kore', rol: 'Documental', desc: 'Serena, científica y formal' },
  { nombre: 'Orus', rol: 'Didáctica', desc: 'Pedagógica, técnica y clara' },
  { nombre: 'Zephyr', rol: 'Reels / Shorts', desc: 'Enérgica, moderna y dinámica' },
  { nombre: 'Puck', rol: 'Conversacional', desc: 'Ágil, ingeniosa y satírica' },
  { nombre: 'Fenrir', rol: 'Cine & Impacto', desc: 'Grave, dramática y solemne' },
  { nombre: 'Aoede', rol: 'Narrativa', desc: 'Melódica, cálida y fluida' },
  { nombre: 'Fola', rol: 'Noticiero', desc: 'Directa, formal y periodística' }
];

const STYLE_PRESETS = [
  {
    id: 'natural',
    label: 'Natural & Cercano',
    instruction: 'Lee en español neutro con tono cálido, natural, cercano y dicción clara'
  },
  {
    id: 'documental',
    label: 'Documental Formal',
    instruction: 'Lee en español neutro con tono documental, firme, sobrio y cinematográfico'
  },
  {
    id: 'dinamico',
    label: 'Dinámico / YouTube',
    instruction: 'Lee en español neutro con ritmo ágil, entusiasta, dinámico y expresivo'
  },
  {
    id: 'pedagogico',
    label: 'Pedagógico / Tutorial',
    instruction: 'Lee en español neutro de forma didáctica, pausada y muy articulada'
  },
  {
    id: 'podcast',
    label: 'Conversacional / Podcast',
    instruction: 'Lee en español de forma espontánea, íntima y relajada como en un podcast'
  }
];

const SPEED_OPTIONS = [
  { value: 0.85, label: '0.85x', desc: 'Pausada' },
  { value: 1.0, label: '1.0x', desc: 'Normal' },
  { value: 1.15, label: '1.15x', desc: 'Ágil' },
  { value: 1.25, label: '1.25x', desc: 'Rápida' }
];

export const PanelVoz: React.FC<PanelVozProps> = ({
  darkMode,
  project,
  setProject,
  onNavigateToPanel,
  onStartPipeline,
  onSynthesizeVoice,
  onOpenVozSettings,
  isGenerating = false,
  avanceVoz,
  modosPermitidos = ['ai-studio', 'elevenlabs', 'voicestudio', 'custom-upload']
}) => {
  const permite = (modo: ModoVozCap) => modosPermitidos.includes(modo);
  const currentVoice = project.vozSeleccionada || 'Achird';
  const currentStyle = project.vozEstilo ?? STYLE_PRESETS[0].instruction;
  const currentSpeed = project.vozVelocidad ?? 1.0;

  // Modo de voz activo: 'ai-studio', 'elevenlabs' o 'custom-upload'
  const [activeMode, setActiveMode] = useState<VoiceMode>(() => {
    const inicial: VoiceMode = project.vozOrigen || project.vozModo || 'ai-studio';
    return modosPermitidos.includes(inicial as ModoVozCap) ? inicial : (modosPermitidos[0] as VoiceMode);
  });

  useEffect(() => {
    const modoProyecto = project.vozModo || project.vozOrigen;
    if (modoProyecto && modoProyecto !== activeMode) {
      setActiveMode(modoProyecto);
    }
  }, [project.vozModo, project.vozOrigen]);

  const [isSynthesizingLocal, setIsSynthesizingLocal] = useState(false);
  const [synthError, setSynthError] = useState<string>('');
  const [isUploading, setIsUploading] = useState(false);
  const [isMejorando, setIsMejorando] = useState(false);
  const esVozEstudio = /\.estudio(?:-(?:suave|agresivo))?\.wav$/i.test(project.archivoVozPropio || '');
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploadError, setUploadError] = useState<string>('');
  const [voiceSearchQuery, setVoiceSearchQuery] = useState<string>('');
  const [refreshingVoices, setRefreshingVoices] = useState(false);
  const [showApiKeyInput, setShowApiKeyInput] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [savingApiKey, setSavingApiKey] = useState(false);
  const [isScriptExpanded, setIsScriptExpanded] = useState(false);

  // Estado real de ElevenLabs (/api/elevenlabs/estado)
  const [elevenStatus, setElevenStatus] = useState<ElevenLabsStatus | null>(null);
  const [elevenKeyInput, setElevenKeyInput] = useState('');
  const [savingElevenKey, setSavingElevenKey] = useState(false);
  const [refreshingEleven, setRefreshingEleven] = useState(false);
  const [elevenSearchQuery, setElevenSearchQuery] = useState('');
  const [elevenAutoEmociones, setElevenAutoEmociones] = useState<boolean>(true);
  const [elevenEmotionalDraft, setElevenEmotionalDraft] = useState<string>('');
  const [enrichingEmotions, setEnrichingEmotions] = useState<boolean>(false);
  const [emotionsBadge, setEmotionsBadge] = useState<string>('');
  const [previewPlayingId, setPreviewPlayingId] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  // Estado real de VoiceStudio local (/api/voicestudio/estado)
  const [vsStatus, setVsStatus] = useState<VoiceStudioStatus | null>(null);
  const [startingVs, setStartingVs] = useState(false);
  const [refreshingVs, setRefreshingVs] = useState(false);
  const [vsCloneOpen, setVsCloneOpen] = useState(false);
  const [vsCloneName, setVsCloneName] = useState('');
  const [vsCloneRefText, setVsCloneRefText] = useState('');
  const [vsCloneFile, setVsCloneFile] = useState<File | null>(null);
  const [vsCloning, setVsCloning] = useState(false);

  const cargarEstadoVoiceStudio = useCallback(async (refrescar = false) => {
    try {
      const r = await fetch(`http://localhost:4949/api/voicestudio/estado${refrescar ? '?refrescar=1' : ''}`);
      if (!r.ok) return;
      const data: VoiceStudioStatus = await r.json();
      setVsStatus(data);
    } catch {}
  }, []);

  const cargarEstadoEleven = useCallback(async (refrescar = false) => {
    try {
      const r = await fetch(`http://localhost:4949/api/elevenlabs/estado${refrescar ? '?refrescar=1' : ''}`);
      if (!r.ok) return;
      const data: ElevenLabsStatus = await r.json();
      setElevenStatus(data);
      if (typeof data.autoEmociones === 'boolean') setElevenAutoEmociones(data.autoEmociones);
    } catch {}
  }, []);

  useEffect(() => {
    cargarEstadoEleven();
    cargarEstadoVoiceStudio();
    const handler = (e: any) => {
      if (e?.detail && typeof e.detail === 'object') setElevenStatus(e.detail);
      else cargarEstadoEleven(true);
    };
    const handlerVs = (e: any) => {
      if (e?.detail && typeof e.detail === 'object') setVsStatus(e.detail);
      else cargarEstadoVoiceStudio(true);
    };
    window.addEventListener('trama_elevenlabs_updated', handler);
    window.addEventListener('trama_voicestudio_updated', handlerVs);
    return () => {
      window.removeEventListener('trama_elevenlabs_updated', handler);
      window.removeEventListener('trama_voicestudio_updated', handlerVs);
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
    };
  }, [cargarEstadoEleven, cargarEstadoVoiceStudio]);

  const selectedVsVoice: VoiceStudioVoiceItem | null = useMemo(() => {
    const list = vsStatus?.voces || [];
    if (!list.length) return null;
    if (project.voiceStudioVoiceId) {
      const byId = list.find((v) => v.id === project.voiceStudioVoiceId);
      if (byId) return byId;
    }
    const byName = list.find((v) => v.nombre.toLowerCase() === currentVoice.toLowerCase());
    return byName || list.find((v) => v.esClonada) || list[0];
  }, [vsStatus?.voces, project.voiceStudioVoiceId, currentVoice]);

  const handleTogglePreviewUrl = (id: string, url: string) => {
    if (!url) return;
    if (previewPlayingId === id) {
      previewAudioRef.current?.pause();
      setPreviewPlayingId(null);
      return;
    }
    if (previewAudioRef.current) previewAudioRef.current.pause();
    const full = url.startsWith('/') ? `http://localhost:4949${url}` : url;
    const audio = new Audio(full);
    previewAudioRef.current = audio;
    audio.onended = () => setPreviewPlayingId(null);
    audio.onerror = () => setPreviewPlayingId(null);
    setPreviewPlayingId(id);
    audio.play().catch(() => setPreviewPlayingId(null));
  };

  const handleStartVoiceStudio = async () => {
    setStartingVs(true);
    setSynthError('');
    try {
      const r = await fetch('http://localhost:4949/api/voicestudio/iniciar', { method: 'POST' });
      const d = await r.json();
      if (!r.ok || !d.success) {
        setSynthError(d.error || 'No se pudo iniciar VoiceStudio local.');
      } else {
        setVsStatus(d);
        window.dispatchEvent(new CustomEvent('trama_voicestudio_updated', { detail: d }));
      }
    } catch (e: any) {
      setSynthError(e.message || 'Error arrancando VoiceStudio local.');
    } finally {
      setStartingVs(false);
    }
  };

  const handleCloneVsVoice = async () => {
    if (!vsCloneName.trim() || !vsCloneFile) return;
    setVsCloning(true);
    setSynthError('');
    try {
      const b64 = await new Promise<string>((ok, mal) => {
        const rd = new FileReader();
        rd.onload = () => ok(String(rd.result || ''));
        rd.onerror = () => mal(new Error('No se pudo leer el archivo'));
        rd.readAsDataURL(vsCloneFile);
      });
      const r = await fetch('http://localhost:4949/api/voicestudio/clonar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: vsCloneName.trim(),
          audioBase64: b64,
          audioFilename: vsCloneFile.name,
          refText: vsCloneRefText.trim(),
          idioma: 'Spanish'
        })
      });
      const d = await r.json();
      if (!r.ok || !d.success) {
        setSynthError(d.error || 'No se pudo clonar la voz en VoiceStudio.');
      } else {
        setVsStatus(d);
        if (d.perfil?.id) {
          setProject((p) => ({
            ...p,
            vozModo: 'voicestudio',
            vozOrigen: 'voicestudio',
            vozSeleccionada: d.perfil.nombre,
            voiceStudioVoiceId: d.perfil.id
          }));
        }
        setVsCloneName('');
        setVsCloneRefText('');
        setVsCloneFile(null);
        setVsCloneOpen(false);
        window.dispatchEvent(new CustomEvent('trama_voicestudio_updated', { detail: d }));
      }
    } catch (e: any) {
      setSynthError(e.message || 'Error clonando voz en VoiceStudio.');
    } finally {
      setVsCloning(false);
    }
  };

  const handleGenerateVoiceStudioVoice = async () => {
    setUploadError('');
    setSynthError('');
    if (!vsStatus?.ejecutando) {
      await handleStartVoiceStudio();
      return;
    }
    if (!selectedVsVoice) {
      setSynthError('Selecciona o clona primero una voz en VoiceStudio.');
      return;
    }
    if (onSynthesizeVoice) {
      setIsSynthesizingLocal(true);
      try {
        const forceRegen = hasAudio && project.vozOrigen === 'voicestudio';
        const res = await onSynthesizeVoice(
          selectedVsVoice.nombre,
          false,
          project.vozEstilo || '',
          currentSpeed,
          forceRegen,
          {
            provider: 'voicestudio',
            voiceId: selectedVsVoice.id
          }
        );
        if (res && !res.ok && res.error) {
          setSynthError(res.error);
        }
      } finally {
        setIsSynthesizingLocal(false);
      }
    }
  };

  const handleTogglePreviewVoice = (v: ElevenLabsVoiceItem) => {
    if (!v.previewUrl) return;
    if (previewPlayingId === v.voiceId) {
      previewAudioRef.current?.pause();
      setPreviewPlayingId(null);
      return;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    const audio = new Audio(v.previewUrl);
    previewAudioRef.current = audio;
    audio.onended = () => setPreviewPlayingId(null);
    audio.onerror = () => setPreviewPlayingId(null);
    setPreviewPlayingId(v.voiceId);
    audio.play().catch(() => setPreviewPlayingId(null));
  };

  const handleConectarElevenInline = async () => {
    if (!elevenKeyInput.trim()) return;
    setSavingElevenKey(true);
    setSynthError('');
    try {
      const r = await fetch('http://localhost:4949/api/elevenlabs/conectar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: elevenKeyInput.trim() })
      });
      const d = await r.json();
      if (!r.ok || !d.success) {
        setSynthError(d.error || 'No se pudo conectar ElevenLabs.');
      } else {
        setElevenStatus(d);
        setElevenKeyInput('');
        window.dispatchEvent(new CustomEvent('trama_elevenlabs_updated', { detail: d }));
      }
    } catch (e: any) {
      setSynthError(e.message || 'Error conectando con ElevenLabs.');
    } finally {
      setSavingElevenKey(false);
    }
  };

  const handleRefrescarEleven = async () => {
    setRefreshingEleven(true);
    try {
      const r = await fetch('http://localhost:4949/api/elevenlabs/refrescar', { method: 'POST' });
      const d = await r.json();
      if (d && typeof d === 'object') {
        setElevenStatus(d);
        window.dispatchEvent(new CustomEvent('trama_elevenlabs_updated', { detail: d }));
      }
    } finally {
      setRefreshingEleven(false);
    }
  };

  const selectedElevenVoice: ElevenLabsVoiceItem | null = useMemo(() => {
    const list = elevenStatus?.voces || [];
    if (!list.length) return null;
    if (project.elevenLabsVoiceId) {
      const byId = list.find((v) => v.voiceId === project.elevenLabsVoiceId);
      if (byId) return byId;
    }
    const byName = list.find((v) => v.nombre.toLowerCase() === currentVoice.toLowerCase());
    return byName || list[0];
  }, [elevenStatus?.voces, project.elevenLabsVoiceId, currentVoice]);

  const currentElevenModel = project.elevenLabsModel || elevenStatus?.modeloPorDefecto || 'eleven_v4';
  const currentElevenModelInfo = useMemo(() => {
    const list = elevenStatus?.modelos || [];
    return list.find((m) => m.id === currentElevenModel) || { id: currentElevenModel, nombre: 'Eleven v4', descripcion: '', factorCosto: 1.0, soportaEmociones: true };
  }, [elevenStatus?.modelos, currentElevenModel]);
  const modelSupportsEmotions = Boolean(currentElevenModelInfo.soportaEmociones ?? /^eleven_v[34]/i.test(currentElevenModel));

  const rawScriptForCount = useMemo(() => {
    if (elevenEmotionalDraft.trim()) return elevenEmotionalDraft;
    if (project.vozData?.textoFonetico) return project.vozData.textoFonetico;
    if (project.guionData?.escenas?.length) return project.guionData.escenas.map((e) => e.locucion).join('\n\n');
    return project.guionMd || '';
  }, [elevenEmotionalDraft, project.vozData?.textoFonetico, project.guionData?.escenas, project.guionMd]);

  const handleInyectarEmociones = async (forzar = false) => {
    const baseText =
      elevenEmotionalDraft.trim() ||
      project.vozData?.textoFonetico ||
      (project.guionData?.escenas?.length ? project.guionData.escenas.map((e) => e.locucion).join('\n\n') : project.guionMd || '');
    if (!baseText.trim()) {
      setSynthError('Genera o escribe primero el guion para poder añadir emociones.');
      return;
    }
    setSynthError('');
    setEnrichingEmotions(true);
    setEmotionsBadge('');
    try {
      const r = await fetch('http://localhost:4949/api/elevenlabs/emociones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto: baseText, forzar })
      });
      const d = await r.json();
      if (!r.ok || !d.success) {
        setSynthError(d.error || 'No se pudieron inyectar las emociones.');
      } else {
        setElevenEmotionalDraft(d.textoConEmociones || baseText);
        const count = Array.isArray(d.etiquetasDetectadas) ? d.etiquetasDetectadas.length : 0;
        setEmotionsBadge(`${count} emociones listas (${d.metodo === 'ia' ? 'Director IA' : 'Prosodia'})`);
      }
    } catch (e: any) {
      setSynthError(e.message || 'Error inyectando emociones.');
    } finally {
      setEnrichingEmotions(false);
    }
  };

  const handleInsertElevenTag = (tag: string) => {
    const base =
      elevenEmotionalDraft.trim() ||
      project.vozData?.textoFonetico ||
      (project.guionData?.escenas?.length ? project.guionData.escenas.map((e) => e.locucion).join('\n\n') : project.guionMd || '');
    setElevenEmotionalDraft(`${tag} ${base}`.trim());
  };

  const estimatedChars = rawScriptForCount.trim().length;
  const estimatedElevenCredits = Math.ceil(estimatedChars * (currentElevenModelInfo.factorCosto ?? 1.0));
  const estimatedFlashCredits = Math.ceil(estimatedChars * 0.5);
  const elevenRemaining = elevenStatus?.suscripcion?.disponibles ?? null;
  const elevenQuotaExceeded =
    Boolean(elevenStatus?.conectado) &&
    estimatedChars > 0 &&
    typeof elevenRemaining === 'number' &&
    (elevenStatus?.suscripcion?.limite ?? 0) > 0 &&
    estimatedElevenCredits > elevenRemaining;

  const elevenCustomVoices = useMemo(
    () => (elevenStatus?.voces || []).filter((v) => v.esPersonalizada),
    [elevenStatus?.voces]
  );
  const elevenLibraryVoices = useMemo(
    () => (elevenStatus?.voces || []).filter((v) => v.esGuardada && !v.esPersonalizada),
    [elevenStatus?.voces]
  );
  const filteredElevenCatalog = useMemo(() => {
    const list = elevenStatus?.voces || [];
    const q = elevenSearchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((v) => `${v.nombre} ${v.descripcion} ${v.grupo} ${v.idioma} ${v.acento}`.toLowerCase().includes(q));
  }, [elevenStatus?.voces, elevenSearchQuery]);

  // Estado real de conexión con Google AI Studio (/api/voz)
  const [vozStatus, setVozStatus] = useState<AIStudioStatus>({
    cuenta: null,
    conectando: false,
    tieneApiKey: false,
    voces: DEFAULT_FALLBACK_VOICES,
    enFila: 0
  });

  const cargarEstadoVoz = useCallback(async () => {
    try {
      const r = await fetch('http://localhost:4949/api/voz');
      if (!r.ok) return;
      const data: AIStudioStatus = await r.json();
      setVozStatus((prev) => ({
        ...prev,
        ...data,
        voces: Array.isArray(data.voces) && data.voces.length > 0 ? data.voces : prev.voces
      }));
    } catch {}
  }, []);

  useEffect(() => {
    cargarEstadoVoz();
    const handler = () => cargarEstadoVoz();
    window.addEventListener('trama_voz_updated', handler);
    return () => window.removeEventListener('trama_voz_updated', handler);
  }, [cargarEstadoVoz]);

  // Polling mientras el usuario se autentica en la ventana de Chrome
  useEffect(() => {
    if (!vozStatus.conectando) return;
    const timer = setInterval(() => {
      cargarEstadoVoz();
    }, 1500);
    return () => clearInterval(timer);
  }, [vozStatus.conectando, cargarEstadoVoz]);

  const handleConectarGoogle = async () => {
    setUploadError('');
    setVozStatus((prev) => ({ ...prev, conectando: true, error: undefined }));
    try {
      const r = await fetch('http://localhost:4949/api/voz/conectar', { method: 'POST' });
      const data = await r.json();
      setVozStatus((prev) => ({ ...prev, ...data, conectando: true }));
    } catch (e: any) {
      setVozStatus((prev) => ({ ...prev, conectando: false, error: e.message }));
    }
  };

  const handleDesconectarGoogle = async () => {
    try {
      const r = await fetch('http://localhost:4949/api/voz/desconectar', { method: 'POST' });
      const data = await r.json();
      setVozStatus((prev) => ({ ...prev, ...data }));
      window.dispatchEvent(new CustomEvent('trama_voz_updated'));
    } catch {}
  };

  const handleActualizarVoces = async () => {
    setRefreshingVoices(true);
    try {
      const r = await fetch('http://localhost:4949/api/voz/voces', { method: 'POST' });
      const data = await r.json();
      if (r.ok) {
        setVozStatus((prev) => ({ ...prev, ...data }));
      }
    } catch {}
    setRefreshingVoices(false);
  };

  const isConnectedAIStudio = Boolean(vozStatus.cuenta || vozStatus.tieneApiKey);

  // Filtrado de voces de AI Studio por buscador
  const filteredVoices = useMemo(() => {
    const list = vozStatus.voces.length > 0 ? vozStatus.voces : DEFAULT_FALLBACK_VOICES;
    const q = voiceSearchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((v) => `${v.nombre} ${v.descripcion} ${v.grupo}`.toLowerCase().includes(q));
  }, [vozStatus.voces, voiceSearchQuery]);

  // Info de la voz actualmente seleccionada
  const selectedVoiceInfo = useMemo(() => {
    const found = vozStatus.voces.find(
      (v) => v.nombre.toLowerCase() === currentVoice.toLowerCase()
    );
    return (
      found || {
        nombre: currentVoice,
        descripcion: 'Voz seleccionada de Google AI Studio',
        grupo: 'AI Studio'
      }
    );
  }, [vozStatus.voces, currentVoice]);

  // Estado del reproductor de audio unificado
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(project.vozDuracion || 0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [volume, setVolume] = useState<number>(1);
  const [isMuted, setIsMuted] = useState(false);
  const [peaks, setPeaks] = useState<number[]>([]);

  const playableAudioUrl = useMemo(() => {
    const url = project.audioLocucionUrl;
    const path = project.archivoVozPropio;
    if (!url && !path) return '';
    if (url && (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:'))) {
      return url;
    }
    if (url && url.startsWith('/')) {
      return `http://localhost:4949${url}`;
    }
    if (path) {
      return `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(path)}`;
    }
    return url ? `http://localhost:4949${url}` : '';
  }, [project.audioLocucionUrl, project.archivoVozPropio]);

  const hasAudio = Boolean(playableAudioUrl);
  const busy = isGenerating || isSynthesizingLocal || isUploading;

  useEffect(() => {
    if (audioRef.current && playableAudioUrl) {
      audioRef.current.load();
      setIsPlaying(false);
      setCurrentTime(0);
    }
  }, [playableAudioUrl]);

  useEffect(() => {
    const rawPath = project.archivoVozPropio;
    if (!rawPath && !project.audioLocucionUrl) {
      setPeaks([]);
      return;
    }
    const pathParam = rawPath || 'audio/locuciones/locucion.wav';
    fetch(`http://localhost:4949/api/onda?path=${encodeURIComponent(pathParam)}`)
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.peaks) && data.peaks.length > 0) {
          // 120 barras que resumen TODO el audio (el pico de cada tramo), no sus primeros segundos.
          const barras = 120;
          const tramo = data.peaks.length / barras;
          setPeaks(data.peaks.length <= barras ? data.peaks : Array.from({ length: barras }, (_, i) =>
            Math.max(...data.peaks.slice(Math.floor(i * tramo), Math.max(Math.floor(i * tramo) + 1, Math.floor((i + 1) * tramo))))));
        }
        if (data.duration && (!duration || duration === 0 || Math.abs(duration - data.duration) > 1)) {
          setDuration(data.duration);
        }
      })
      .catch(() => {});
  }, [project.archivoVozPropio, project.audioLocucionUrl]);

  const formatTime = (sec: number) => {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      const p = audioRef.current.play();
      if (p !== undefined) {
        p.then(() => setIsPlaying(true)).catch((err) => {
          console.warn('Audio play error:', err);
          setIsPlaying(false);
        });
      }
    }
  };

  const handleRestart = () => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = 0;
    setCurrentTime(0);
    const p = audioRef.current.play();
    if (p !== undefined) {
      p.then(() => setIsPlaying(true)).catch(() => {});
    }
  };

  const handleSeek = (ratio: number) => {
    if (!audioRef.current) return;
    const dur = duration || audioRef.current.duration;
    if (!dur || !Number.isFinite(dur)) return;
    const nextTime = Math.max(0, Math.min(dur, ratio * dur));
    audioRef.current.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const handleChangeRate = (rate: number) => {
    setPlaybackRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    audioRef.current.muted = nextMute;
  };

  const handleVolumeChange = (newVol: number) => {
    setVolume(newVol);
    setIsMuted(newVol === 0);
    if (audioRef.current) {
      audioRef.current.volume = newVol;
      audioRef.current.muted = newVol === 0;
    }
  };

  const handleDownloadAudio = () => {
    if (!playableAudioUrl) return;
    const link = document.createElement('a');
    link.href = playableAudioUrl;
    link.download = project.archivoVozPropio ? project.archivoVozPropio.split('/').pop() || 'locucion.wav' : 'locucion.wav';
    link.click();
  };

  const handleGenerateAiVoice = async () => {
    setUploadError('');
    setSynthError('');
    if (!isConnectedAIStudio) {
      await handleConectarGoogle();
      return;
    }
    if (onSynthesizeVoice) {
      setIsSynthesizingLocal(true);
      try {
        const forceRegen = hasAudio && project.vozOrigen === 'ai-studio';
        const res = await onSynthesizeVoice(currentVoice, false, currentStyle, currentSpeed, forceRegen, {
          provider: 'ai-studio'
        });
        if (res && !res.ok && res.error) {
          setSynthError(res.error);
        }
      } finally {
        setIsSynthesizingLocal(false);
      }
    }
  };

  const handleGenerateElevenVoice = async () => {
    setUploadError('');
    setSynthError('');
    if (!elevenStatus?.conectado) {
      onOpenVozSettings?.();
      return;
    }
    if (!selectedElevenVoice) {
      setSynthError('Selecciona una voz de ElevenLabs antes de generar.');
      return;
    }
    if (onSynthesizeVoice) {
      setIsSynthesizingLocal(true);
      try {
        const forceRegen = hasAudio && project.vozOrigen === 'elevenlabs';
        const res = await onSynthesizeVoice(
          selectedElevenVoice.nombre,
          false,
          '',
          currentSpeed,
          forceRegen,
          {
            provider: 'elevenlabs',
            voiceId: selectedElevenVoice.voiceId,
            modelId: currentElevenModel,
            autoEmociones: modelSupportsEmotions ? elevenAutoEmociones : false,
            customText: elevenEmotionalDraft.trim() || undefined
          }
        );
        if (res && !res.ok && res.error) {
          setSynthError(res.error);
        } else {
          void cargarEstadoEleven(true);
        }
      } finally {
        setIsSynthesizingLocal(false);
      }
    }
  };

  /** Switches between the recording and its studio take; the recording is always kept. */
  const alternarVozEstudio = async () => {
    setIsMejorando(true);
    setUploadError('');
    try {
      const res = await fetch('http://localhost:4949/api/voice/estudio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: project.id, audioPath: project.archivoVozPropio, usarOriginal: esVozEstudio })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'No se pudo mejorar la voz.');
      setIsPlaying(false);
      setCurrentTime(0);
      setProject((prev) => ({
        ...prev,
        archivoVozPropio: data.audioPath,
        audioLocucionUrl: data.audioUrl,
        vozDuracion: data.duration,
        vozEstudio: Boolean(data.vozEstudio),
        videoFase: undefined
      }));
    } catch (err: any) {
      setUploadError(err.message || 'No se pudo mejorar la voz.');
    } finally {
      setIsMejorando(false);
    }
  };

  const handleUploadAudioFile = async (file?: File | null) => {
    if (!file) return;
    const validExt = /\.(wav|mp3|m4a|aac|ogg|oga|opus|flac)$/i.test(file.name) || file.type.startsWith('audio/');
    if (!validExt) {
      setUploadError('Selecciona un archivo de audio válido (.WAV, .MP3, .M4A, .OGG o .FLAC).');
      return;
    }

    setUploadError('');
    setIsUploading(true);

    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('http://localhost:4949/api/voice/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.id,
          fileName: file.name,
          audioBase64: base64Data,
          title: project.titulo,
          vozEstudio: project.vozEstudio,
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Error al subir y procesar el archivo de audio.');
      }

      setDuration(data.duration || 15);
      setCurrentTime(0);
      setIsPlaying(false);

      setProject((prev) => ({
        ...prev,
        vozModo: 'custom-upload',
        vozOrigen: 'custom-upload',
        vozGenerada: true,
        archivoVozPropio: data.audioPath,
        videoFase: undefined, // voz nueva: el próximo montaje se prepara de cero
        audioLocucionUrl: data.audioUrl,
        vozDuracion: data.duration,
        duracionSegundos: Math.round(data.duration || prev.duracionSegundos),
        etapaActual: 'voz',
        seccionActiva: 'voz',
        etapas: prev.etapas.map((e) =>
          e.id === 's1' || e.id === 's2' || e.id === 's3' || e.fase === 'idea' || e.fase === 'guion' || e.fase === 'voz'
            ? { ...e, completada: true }
            : e
        ),
        messages: [
          ...(prev.messages || []),
          {
            id: `msg_upload_voz_${Date.now()}`,
            sender: 'agent',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            text: `🎙️ **Audio propio listo:** \`${file.name}\` (${data.duration}s).${data.resumenVoz ? `\n\n${data.resumenVoz}` : ''}\n\nYa puedes escucharlo en el reproductor o aprobarlo para pasar al montaje de video.`,
            opciones: [
              'Aprobar voz y pasar al montaje del video',
              'Subir otro archivo de audio'
            ]
          }
        ]
      }));
    } catch (err: any) {
      setUploadError(err.message || 'Error al subir el archivo de audio.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleContinueToVideo = () => {
    setProject((prev) => ({
      ...prev,
      vozGenerada: true,
      etapaActual: 'video',
      seccionActiva: 'video',
      etapas: prev.etapas.map((e) => (e.fase === 'voz' || e.id === 's3' ? { ...e, completada: true } : e))
    }));
    onNavigateToPanel('video');
    if (onStartPipeline) {
      onStartPipeline(currentVoice);
    }
  };

  const handleInsertTag = (tag: string) => {
    setProject((prev) => ({
      ...prev,
      vozEstilo: `${prev.vozEstilo || ''} ${tag}`.trim()
    }));
  };

  const scriptNarrationText =
    project.vozData?.textoFonetico ||
    (project.guionData?.escenas && project.guionData.escenas.length > 0
      ? project.guionData.escenas.map((e) => `[Escena ${e.numero} · ${e.tiempoInicio}-${e.tiempoFin}]\n${e.locucion}`).join('\n\n')
      : project.guionMd || 'Aún no hay guion generado. Escribe tu idea en el chat para generar el guion primero.');

  const displayBars = peaks.length > 0
    ? peaks
    : Array.from({ length: 80 }, (_, i) => Math.max(0.15, Math.min(0.92, Math.abs(Math.sin(i * 0.35) * Math.cos(i * 0.17)) + 0.15)));

  const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-4 sm:p-6 md:p-8 animate-fadeIn min-w-0">
      <div className="w-full max-w-4xl mx-auto space-y-6 min-w-0">

        {/* Encabezado Superior con Acciones */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-2">
              {hasAudio && (
                <span className="text-[12px] text-emerald-400 flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  <span>Audio listo</span>
                </span>
              )}
            </div>
            <h2 className="text-[18px] font-semibold text-slate-100 mt-1.5">
              Voz
            </h2>
          </div>

          {hasAudio && (
            <button
              type="button"
              onClick={handleContinueToVideo}
              disabled={busy}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 flex items-center space-x-2 shadow-lg shadow-amber-500/20 active:scale-95 transition-all flex-shrink-0"
            >
              <span>Aprobar Voz y Continuar a Video</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* ===================================================================== */}
        {/* REPRODUCTOR WAVEFORM UNIFICADO (CUANDO EXISTE AUDIO)                   */}
        {/* ===================================================================== */}
        {hasAudio && (
          <div className={`p-5 sm:p-6 rounded-3xl border shadow-2xl space-y-4 animate-fadeIn ${
            darkMode
              ? 'bg-gradient-to-b from-light-card to-light-surface dark:from-dark-card dark:to-dark-base border-emerald-500/40 ring-1 ring-emerald-500/20'
              : 'bg-white border-emerald-300'
          }`}>
            <audio
              ref={audioRef}
              src={playableAudioUrl}
              preload="auto"
              onLoadedMetadata={(e) => {
                const d = e.currentTarget.duration;
                if (Number.isFinite(d) && d > 0) setDuration(d);
              }}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => {
                setIsPlaying(false);
                setCurrentTime(0);
              }}
              onError={(e) => {
                console.error('Audio load error:', e);
                setIsPlaying(false);
              }}
              className="hidden"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center space-x-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl text-emerald-400 flex items-center justify-center flex-shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center space-x-2">
                    <span className="text-sm font-semibold text-slate-100 truncate">
                      {project.vozOrigen === 'custom-upload'
                        ? 'Locución con Audio Propio Subido'
                        : project.vozOrigen === 'elevenlabs'
                          ? `Locución ElevenLabs (${currentVoice})`
                          : `Locución Google AI Studio (${currentVoice})`}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      isPlaying
                        ? 'text-amber-300 animate-pulse'
                        : 'text-emerald-400 '
                    }`}>
                      {isPlaying ? 'Reproduciendo' : 'WAV Listo'}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                    {project.archivoVozPropio
                      ? project.archivoVozPropio.split('/').slice(-2).join('/')
                      : `audio/locuciones/locucion_${currentVoice.toLowerCase()}.wav`}
                    {esVozEstudio ? ' · Voz de estudio · −16.0 LUFS' : project.vozOrigen === 'custom-upload' ? ' · Grabación original' : ' · 24 kHz mono · −16.0 LUFS'}
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-1 bg-slate-900/90 border border-slate-800 rounded-xl p-1">
                {[1, 1.25, 1.5].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleChangeRate(r)}
                    className={`px-2.5 py-0.5 rounded-lg text-[11px] font-mono font-bold transition-colors ${
                      playbackRate === r
                        ? 'bg-slate-700 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {r}x
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-light-surface dark:bg-dark-base border border-slate-800/90 flex items-center space-x-3.5">
              <button
                type="button"
                onClick={handleRestart}
                className="w-10 h-10 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors flex-shrink-0"
                title="Reiniciar a 00:00"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={togglePlay}
                className="w-12 h-12 rounded-full bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] flex items-center justify-center shadow-lg shadow-amber-500/25 active:scale-95 transition-all flex-shrink-0"
                title={isPlaying ? 'Pausar locución' : 'Reproducir locución'}
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                )}
              </button>

              <div
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = (e.clientX - rect.left) / rect.width;
                  handleSeek(ratio);
                }}
                className="flex-1 h-12 flex items-center gap-[2px] cursor-pointer select-none overflow-hidden px-1 rounded-lg hover:bg-slate-900/40 transition-colors"
                title="Haz clic para saltar en el audio"
              >
                {displayBars.map((peak, idx) => {
                  const barRatio = idx / displayBars.length;
                  const active = barRatio <= progressRatio;
                  const heightPct = Math.max(14, Math.min(100, Math.round(peak * 100)));
                  return (
                    <div
                      key={idx}
                      style={{ height: `${heightPct}%` }}
                      className={`flex-1 min-w-[2px] rounded-full transition-colors ${
                        active ? 'bg-amber-400' : 'bg-slate-700 hover:bg-slate-500'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="text-xs font-mono text-slate-300 flex-shrink-0 tabular-nums">
                <span className="text-amber-400 font-bold">{formatTime(currentTime)}</span>
                <span className="text-slate-600"> / </span>
                <span>{formatTime(duration || project.duracionSegundos || 15)}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-800/60 text-xs">
              <div className="flex items-center space-x-2 text-slate-400">
                <button
                  type="button"
                  onClick={toggleMute}
                  className="p-1 rounded text-slate-400 hover:text-slate-200 transition-colors"
                  title={isMuted ? 'Activar sonido' : 'Silenciar'}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-4 h-4 text-red-400" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-amber-400" />
                  )}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isMuted ? 0 : volume}
                  onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                  className="w-24 sm:w-28 h-1.5 bg-slate-800 accent-amber-500 rounded-lg cursor-pointer"
                  title={`Volumen: ${Math.round((isMuted ? 0 : volume) * 100)}%`}
                />
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  {Math.round((isMuted ? 0 : volume) * 100)}%
                </span>
              </div>

              <div className="flex items-center space-x-3">
                <button
                  type="button"
                  onClick={handleDownloadAudio}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-800 hover:border-slate-700 bg-slate-900/70 hover:bg-slate-800 text-slate-300 hover:text-white flex items-center space-x-1.5 text-xs transition-colors"
                  title="Descargar archivo WAV"
                >
                  <Download className="w-3.5 h-3.5 text-amber-400" />
                  <span>Descargar WAV</span>
                </button>
                <span className="text-[11px] text-emerald-400 font-medium flex items-center space-x-1.5">
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                  <span>Sincronizado</span>
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ===================================================================== */}
        {/* SELECTOR DE MODO SUPERIOR (APPLE PRO SEGMENTED TABS — 4 OPCIONES)     */}
        {/* ===================================================================== */}
        <div className="w-full max-w-full p-1.5 rounded-2xl bg-light-surface dark:bg-dark-base border border-slate-800/90 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-1.5 min-w-0 overflow-hidden">
          {permite('ai-studio') && (
          <button
            type="button"
            onClick={() => {
              setSynthError('');
              setActiveMode('ai-studio');
              setProject((p) => ({ ...p, vozModo: 'ai-studio', vozOrigen: 'ai-studio' }));
            }}
            className={`w-full min-w-0 py-2.5 px-3 rounded-xl text-left transition-all flex items-center space-x-2.5 overflow-hidden ${
              activeMode === 'ai-studio'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
            }`}
          >
            <div className={`p-2 rounded-lg flex-shrink-0 ${
              activeMode === 'ai-studio' ? 'text-slate-200' : 'text-slate-500'
            }`}>
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1 overflow-hidden">
              <div className="flex items-center space-x-1.5 min-w-0">
                <span className="text-xs font-semibold tracking-tight truncate">Google AI Studio</span>
                <span className={`text-[11px] px-1.5 py-0.2 rounded font-bold flex-shrink-0 hidden 2xl:inline ${
                  activeMode === 'ai-studio' ? 'text-slate-400' : 'text-slate-500'
                }`}>
                  Gratis
                </span>
              </div>
              <p className={`text-[11px] truncate mt-0.5 ${
                activeMode === 'ai-studio' ? 'text-slate-400' : 'text-slate-500'
              }`}>
                Achird, Kore, Orus (+60)
              </p>
            </div>
          </button>
          )}

          {permite('elevenlabs') && (
          <button
            type="button"
            onClick={() => {
              setSynthError('');
              setActiveMode('elevenlabs');
              const defVoice = selectedElevenVoice;
              setProject((p) => ({
                ...p,
                vozModo: 'elevenlabs',
                vozOrigen: 'elevenlabs',
                ...(defVoice ? { vozSeleccionada: defVoice.nombre, elevenLabsVoiceId: defVoice.voiceId } : {}),
                elevenLabsModel: p.elevenLabsModel || elevenStatus?.modeloPorDefecto || 'eleven_v4'
              }));
            }}
            className={`w-full min-w-0 py-2.5 px-3 rounded-xl text-left transition-all flex items-center space-x-2.5 overflow-hidden ${
              activeMode === 'elevenlabs'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
            }`}
          >
            <div className={`p-2 rounded-lg flex-shrink-0 ${
              activeMode === 'elevenlabs' ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800/80 text-emerald-400'
            }`}>
              <AudioWaveform className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1 overflow-hidden">
              <div className="flex items-center space-x-1.5 min-w-0">
                <span className="text-xs font-semibold tracking-tight truncate">ElevenLabs</span>
                <span className={`text-[11px] px-1.5 py-0.2 rounded font-bold flex-shrink-0 hidden 2xl:inline ${
                  activeMode === 'elevenlabs'
                    ? 'bg-slate-950/20 text-slate-900'
                    : elevenStatus?.conectado
                      ? 'text-emerald-300'
                      : 'bg-slate-800 text-slate-400'
                }`}>
                  {elevenStatus?.conectado && elevenStatus.suscripcion
                    ? `${elevenStatus.suscripcion.disponibles.toLocaleString('es')} tok`
                    : 'Voces Pro'}
                </span>
              </div>
              <p className={`text-[11px] truncate mt-0.5 ${
                activeMode === 'elevenlabs' ? 'text-slate-400' : 'text-slate-500'
              }`}>
                {elevenStatus?.conectado
                  ? `${elevenStatus.vocesPersonalizadas} personalizada${elevenStatus.vocesPersonalizadas === 1 ? '' : 's'} · ${elevenStatus.voces.length} voces`
                  : 'Tus voces clonadas y creadas'}
              </p>
            </div>
          </button>
          )}

          {permite('voicestudio') && (
          <button
            type="button"
            onClick={() => {
              setSynthError('');
              setActiveMode('voicestudio');
              const defVs = selectedVsVoice;
              setProject((p) => ({
                ...p,
                vozModo: 'voicestudio',
                vozOrigen: 'voicestudio',
                ...(defVs ? { vozSeleccionada: defVs.nombre, voiceStudioVoiceId: defVs.id } : {})
              }));
            }}
            className={`w-full min-w-0 py-2.5 px-3 rounded-xl text-left transition-all flex items-center space-x-2.5 overflow-hidden ${
              activeMode === 'voicestudio'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
            }`}
          >
            <div className={`p-2 rounded-lg flex-shrink-0 ${
              activeMode === 'voicestudio' ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800/80 text-emerald-400'
            }`}>
              <HardDrive className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1 overflow-hidden">
              <div className="flex items-center space-x-1.5 min-w-0">
                <span className="text-xs font-semibold tracking-tight truncate">VoiceStudio</span>
                <span className={`text-[11px] px-1.5 py-0.2 rounded font-bold flex-shrink-0 hidden 2xl:inline ${
                  activeMode === 'voicestudio'
                    ? 'bg-slate-950/20 text-slate-900'
                    : vsStatus?.ejecutando
                      ? 'text-emerald-300'
                      : 'bg-slate-800 text-slate-400'
                }`}>
                  Local · 0 tok
                </span>
              </div>
              <p className={`text-[11px] truncate mt-0.5 ${
                activeMode === 'voicestudio' ? 'text-slate-400' : 'text-slate-500'
              }`}>
                {vsStatus?.ejecutando
                  ? `${vsStatus.vocesClonadas} clonada${vsStatus.vocesClonadas === 1 ? '' : 's'} · Respaldo auto`
                  : vsStatus?.instalado
                    ? 'Listo para iniciar local'
                    : 'Clonación en tu Mac'}
              </p>
            </div>
          </button>
          )}

          {permite('custom-upload') && (
          <button
            type="button"
            onClick={() => {
              setSynthError('');
              setActiveMode('custom-upload');
              setProject((p) => ({ ...p, vozModo: 'custom-upload', vozOrigen: 'custom-upload' }));
            }}
            className={`w-full min-w-0 py-2.5 px-3 rounded-xl text-left transition-all flex items-center space-x-2.5 overflow-hidden ${
              activeMode === 'custom-upload'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
            }`}
          >
            <div className={`p-2 rounded-lg flex-shrink-0 ${
              activeMode === 'custom-upload' ? 'text-slate-200' : 'text-slate-500'
            }`}>
              <FileAudio className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1 overflow-hidden">
              <div className="flex items-center space-x-1.5 min-w-0">
                <span className="text-xs font-semibold tracking-tight truncate">Audio Propio</span>
                <span className={`text-[11px] px-1.5 py-0.2 rounded font-bold flex-shrink-0 hidden 2xl:inline ${
                  activeMode === 'custom-upload' ? 'bg-slate-950/20 text-slate-900' : 'bg-slate-800 text-slate-400'
                }`}>
                  Subir
                </span>
              </div>
              <p className={`text-[11px] truncate mt-0.5 ${
                activeMode === 'custom-upload' ? 'text-slate-400' : 'text-slate-500'
              }`}>
                Grabación WAV o MP3
              </p>
            </div>
          </button>
          )}
        </div>

        {/* ALERTA INLINE DE ERROR EN SÍNTESIS (NUNCA FALLAR EN SILENCIO) */}
        {synthError && (
          <div className="p-3.5 rounded-2xl bg-red-950/50 text-xs text-red-200 flex items-start gap-2.5 animate-fadeIn">
            <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="font-bold text-red-300">No se pudo generar la locución</p>
              <p className="mt-0.5 leading-relaxed">{synthError}</p>
            </div>
          </div>
        )}

        {/* ===================================================================== */}
        {/* MODO 1: GOOGLE AI STUDIO (ESPACIOSO, JERARQUIZADO Y ORDENADO)         */}
        {/* ===================================================================== */}
        {activeMode === 'ai-studio' && (
          <div className="space-y-5 animate-fadeIn">

            {/* BARRA SUPERIOR: ESTADO Y CONECTIVIDAD CON GOOGLE */}
            <div className={`p-4 rounded-2xl border transition-all ${
              isConnectedAIStudio
                ? 'bg-light-elevated dark:bg-dark-elevated border-emerald-500/30'
                : 'bg-light-elevated dark:bg-dark-elevated border-amber-500/30'
            }`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center space-x-3 min-w-0">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${
                    isConnectedAIStudio
                      ? 'text-emerald-400 '
                      : 'text-amber-400 '
                  }`}>
                    {vozStatus.conectando ? (
                      <RotateCw className="w-4 h-4 animate-spin" />
                    ) : isConnectedAIStudio ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <LogIn className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-bold text-slate-200">
                        {vozStatus.conectando
                          ? 'Abriendo Google Chrome para iniciar sesión...'
                          : isConnectedAIStudio
                          ? 'Google AI Studio Conectado'
                          : 'Conexión con Google AI Studio'}
                      </span>
                      {isConnectedAIStudio && (
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {vozStatus.conectando
                        ? 'Inicia sesión en la ventana de Chrome; se guardará automáticamente.'
                        : isConnectedAIStudio
                        ? `${vozStatus.voces?.length || 60} voces disponibles · Acceso directo oficial sin costo`
                        : 'Inicia sesión con Google una sola vez para sintetizar con voces reales.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-2 flex-shrink-0">
                  {isConnectedAIStudio ? (
                    <>
                      <button
                        type="button"
                        onClick={handleActualizarVoces}
                        disabled={refreshingVoices}
                        className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 flex items-center space-x-1.5 transition-colors"
                      >
                        <RefreshCw className={`w-3 h-3 ${refreshingVoices ? 'animate-spin' : ''}`} />
                        <span>Actualizar</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDesconectarGoogle}
                        className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-red-950/50 border border-slate-700 hover:border-red-500/40 text-xs font-bold text-slate-300 hover:text-red-300 transition-colors"
                      >
                        Desconectar
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={handleConectarGoogle}
                      disabled={vozStatus.conectando}
                      className="px-4 py-2 rounded-xl bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] text-xs font-semibold flex items-center space-x-1.5 shadow-md active:scale-95 transition-all"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>{vozStatus.conectando ? 'Conectando...' : 'Conectar con Google'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Opcional: Gemini API Key */}
              <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px]">
                <button
                  type="button"
                  onClick={() => setShowApiKeyInput(!showApiKeyInput)}
                  className="text-amber-400/90 hover:text-amber-300 flex items-center space-x-1 font-medium"
                >
                  <Key className="w-3 h-3" />
                  <span>{showApiKeyInput ? 'Ocultar opción de API Key' : '¿Tienes una Gemini API Key? Configúrala como alternativa directa'}</span>
                </button>
                {vozStatus.tieneApiKey && (
                  <span className="font-mono text-emerald-400 font-bold">API Key activa</span>
                )}
              </div>

              {showApiKeyInput && (
                <div className="flex items-center space-x-2 mt-2 pt-2 border-t border-slate-800/60">
                  <input
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder="Pega tu API Key de Gemini (AIzaSy...)"
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs font-mono text-slate-200 outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    disabled={savingApiKey || !apiKeyInput.trim()}
                    onClick={async () => {
                      setSavingApiKey(true);
                      try {
                        const r = await fetch('http://localhost:4949/api/voz/apikey', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ apiKey: apiKeyInput })
                        });
                        const d = await r.json();
                        setVozStatus((prev) => ({ ...prev, ...d }));
                        setApiKeyInput('');
                        setShowApiKeyInput(false);
                      } finally {
                        setSavingApiKey(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 border border-slate-700"
                  >
                    Guardar Key
                  </button>
                </div>
              )}

              {vozStatus.error && (
                <p className="text-[11px] text-red-400 font-semibold mt-2 pt-2 border-t border-slate-800">
                  {vozStatus.error}
                </p>
              )}
            </div>

            {/* HERO CARD DE LA VOZ ACTIVA SELECCIONADA */}
            <div className={`p-5 rounded-2xl border ${
              darkMode ? 'bg-dark-base border-slate-800/90' : 'bg-white border-zinc-200'
            }`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center space-x-3.5">
                  <div className="w-10 h-10 rounded-full bg-slate-800 text-slate-300 flex items-center justify-center flex-shrink-0">
                    <Mic className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <h3 className="text-lg font-semibold text-slate-100 tracking-tight">
                        {selectedVoiceInfo.nombre}
                      </h3>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5">
                      {selectedVoiceInfo.descripcion}
                    </p>
                  </div>
                </div>

                <div className="flex items-center flex-wrap gap-1.5">
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
                    24 kHz Mono
                  </span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
                    −16.0 LUFS
                  </span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
                    Español Neutro
                  </span>
                </div>
              </div>
            </div>

            {/* GRILLA VISUAL DE VOCES DESTACADAS (SELECCIÓN RÁPIDA CON 1 CLIC) */}
            <div className={`p-5 rounded-2xl border space-y-3.5 ${
              darkMode ? 'bg-dark-base border-slate-800/90' : 'bg-white border-zinc-200'
            }`}>
              <div className="flex items-center justify-between pb-2 border-b border-slate-800/70">
                <span className="text-xs font-semibold text-slate-300 flex items-center space-x-2">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>Voces destacadas</span>
                </span>
                <span className="text-[11px] text-slate-500">
                  Haz clic en cualquier voz para activarla
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {TOP_FEATURED_VOICES.map((v) => {
                  const active = currentVoice.toLowerCase() === v.nombre.toLowerCase();
                  return (
                    <button
                      key={v.nombre}
                      type="button"
                      onClick={() =>
                        setProject((p) => ({
                          ...p,
                          vozSeleccionada: v.nombre,
                          vozModo: 'ai-studio'
                        }))
                      }
                      className={`p-3.5 rounded-xl border text-left transition-all ${
                        active
                          ? 'bg-slate-800 border-slate-500'
                          : 'border-slate-800/90 hover:border-slate-600 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[14px] font-semibold text-slate-100">
                          {v.nombre}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {v.rol}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-1.5">
                        {v.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* CATÁLOGO EXTENDIDO Y BÚSQUEDA */}
              <div className="pt-3 border-t border-slate-800/70 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-7">
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">
                    Otras voces del catálogo completo (+60 voces):
                  </label>
                  <select
                    value={currentVoice}
                    onChange={(e) =>
                      setProject((p) => ({
                        ...p,
                        vozSeleccionada: e.target.value,
                        vozModo: 'ai-studio'
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface dark:bg-dark-base border border-slate-700 text-xs font-bold text-slate-100 focus:border-amber-400 outline-none cursor-pointer"
                  >
                    {filteredVoices.map((v) => (
                      <option key={v.nombre} value={v.nombre} className="bg-dark-base text-slate-100">
                        {v.nombre} — {v.descripcion} ({v.grupo})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-5">
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">
                    Buscar o ingresar nombre exacto (+2.000 voces):
                  </label>
                  <div className="relative flex items-center">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 pointer-events-none" />
                    <input
                      type="text"
                      value={voiceSearchQuery}
                      onChange={(e) => setVoiceSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && voiceSearchQuery.trim()) {
                          const exact = voiceSearchQuery.trim();
                          setProject((p) => ({
                            ...p,
                            vozSeleccionada: exact,
                            vozModo: 'ai-studio'
                          }));
                        }
                      }}
                      placeholder="Ej. Achird, Kore..."
                      className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-light-surface dark:bg-dark-base border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-400 outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* PANEL DE CONTROL DE ESTILO Y VELOCIDAD */}
            <div className={`p-5 rounded-2xl border space-y-4 ${
              darkMode ? 'bg-dark-base border-slate-800/90' : 'bg-white border-zinc-200'
            }`}>
              <div className="flex items-center justify-between pb-2 border-b border-slate-800/70">
                <span className="text-xs font-semibold text-slate-300 flex items-center space-x-2">
                  <Sliders className="w-3.5 h-3.5 text-amber-400" />
                  <span>Dirección Escénica y Velocidad (Style Instructions)</span>
                </span>
                <span className="text-[11px] text-slate-400 font-mono">
                  Soporta pausas y emociones
                </span>
              </div>

              {/* Presets Rápidos */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-slate-400">
                  Estilo de Interpretación:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {STYLE_PRESETS.map((pst) => {
                    const active = currentStyle === pst.instruction;
                    return (
                      <button
                        key={pst.id}
                        type="button"
                        onClick={() =>
                          setProject((p) => ({
                            ...p,
                            vozEstilo: pst.instruction
                          }))
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                          active
                            ? 'text-amber-300 shadow-sm'
                            : 'bg-light-surface dark:bg-dark-base border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        {pst.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Input de Estilo Personalizado */}
              <div className="space-y-1.5">
                <input
                  type="text"
                  value={currentStyle}
                  onChange={(e) =>
                    setProject((p) => ({
                      ...p,
                      vozEstilo: e.target.value
                    }))
                  }
                  placeholder="Instrucciones para la voz (ej: Lee en español neutro con tono cálido, pausado y dicción perfecta...)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface dark:bg-dark-base border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-400 outline-none"
                />

                <div className="flex items-center space-x-2 pt-0.5">
                  <span className="text-[11px] text-slate-500">Insertar expresión en texto:</span>
                  {['<short pause>', '<sigh>', '<laugh>', '<breath>'].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleInsertTag(tag)}
                      className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400 hover:text-amber-300 hover:border-amber-400/40 transition-colors"
                    >
                      +{tag}
                    </button>
                  ))}
                </div>
              </div>

              {/* Selector de Velocidad */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/70">
                <span className="text-[11px] font-bold text-slate-300">
                  Velocidad de reproducción (sin distorsión de tono):
                </span>
                <div className="flex items-center gap-1.5 bg-light-surface dark:bg-dark-base border border-slate-800 rounded-xl p-1">
                  {SPEED_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setProject((p) => ({
                          ...p,
                          vozVelocidad: opt.value
                        }))
                      }
                      className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition-colors ${
                        Math.abs(currentSpeed - opt.value) < 0.02
                          ? 'bg-slate-700 text-slate-100'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label} ({opt.desc})
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* BOTÓN MAESTRO DE ACCIÓN */}
            <button
              type="button"
              disabled={busy || vozStatus.conectando}
              onClick={handleGenerateAiVoice}
              className="w-full py-4 px-6 rounded-2xl text-sm font-semibold bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 flex items-center justify-center space-x-2.5 shadow-xl shadow-amber-500/20 active:scale-95 transition-all cursor-pointer"
            >
              {isSynthesizingLocal || isGenerating ? (
                <>
                  <RotateCw className="w-5 h-5 animate-spin" />
                  <span>Sintetizando locución con {currentVoice} en Google AI Studio...</span>
                </>
              ) : !isConnectedAIStudio ? (
                <>
                  <LogIn className="w-5 h-5" />
                  <span>Conectar cuenta de Google para sintetizar con {currentVoice}</span>
                </>
              ) : hasAudio && project.vozOrigen === 'ai-studio' ? (
                <>
                  <RefreshCw className="w-5 h-5" />
                  <span>Regenerar locución con {currentVoice} ({currentSpeed}x)</span>
                </>
              ) : (
                <>
                  <Mic className="w-5 h-5" />
                  <span>Generar locución real con {currentVoice} (Google AI Studio)</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* ===================================================================== */}
        {/* MODO 2: ELEVENLABS (VOCES PERSONALIZADAS/CLONADAS + CONTROL TOKENS)   */}
        {/* ===================================================================== */}
        {activeMode === 'elevenlabs' && (
          <div className="space-y-5 animate-fadeIn">
            {/* BARRA SUPERIOR: ESTADO Y TOKENS DISPONIBLES */}
            <div className={`p-4 rounded-2xl border space-y-3 ${
              elevenStatus?.conectado
                ? 'bg-light-elevated dark:bg-dark-elevated border-emerald-500/35'
                : 'bg-light-elevated dark:bg-dark-elevated border-amber-500/30'
            }`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center space-x-3 min-w-0">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                    elevenStatus?.conectado
                      ? 'text-emerald-400 '
                      : 'text-amber-400 '
                  }`}>
                    <AudioWaveform className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-semibold text-slate-100">
                        {elevenStatus?.conectado ? 'ElevenLabs Conectado' : 'Conectar ElevenLabs'}
                      </span>
                      {elevenStatus?.conectado && elevenStatus.suscripcion?.tier && (
                        <span className="text-[11px] px-2 py-0.5 rounded text-emerald-300 font-bold">
                          Plan {elevenStatus.suscripcion.tier}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {elevenStatus?.conectado
                        ? `${elevenStatus.vocesPersonalizadas} voz personalizada · ${elevenStatus.voces.length} voces disponibles · Clave ${elevenStatus.muestraClave}`
                        : 'Conecta tu API Key en Opciones → Voz o pégala abajo para usar tus voces clonadas/creadas.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-2 flex-shrink-0">
                  {elevenStatus?.conectado && (
                    <button
                      type="button"
                      onClick={handleRefrescarEleven}
                      disabled={refreshingEleven}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 flex items-center space-x-1.5 transition-colors"
                    >
                      <RefreshCw className={`w-3 h-3 ${refreshingEleven ? 'animate-spin' : ''}`} />
                      <span>Actualizar cuota</span>
                    </button>
                  )}
                  {onOpenVozSettings && (
                    <button
                      type="button"
                      onClick={onOpenVozSettings}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 flex items-center space-x-1.5 transition-colors"
                    >
                      <Settings2 className="w-3 h-3" />
                      <span>Configurar</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Barra de tokens + estimación del guion actual */}
              {elevenStatus?.conectado && elevenStatus.suscripcion && (
                <div className="pt-2.5 border-t border-slate-800/80 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-200 font-bold">
                      Tokens disponibles:{' '}
                      <span className={elevenQuotaExceeded ? 'text-rose-400' : 'text-emerald-400'}>
                        {elevenStatus.suscripcion.disponibles.toLocaleString('es')}
                      </span>{' '}
                      <span className="text-slate-500 font-normal">
                        / {elevenStatus.suscripcion.limite.toLocaleString('es')}
                      </span>
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {estimatedChars > 0
                        ? `Este guion: ~${estimatedElevenCredits.toLocaleString('es')} tokens (${estimatedChars.toLocaleString('es')} car.)`
                        : 'Sin guion cargado todavía'}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        elevenStatus.suscripcion.porcentajeUsado >= 90
                          ? 'bg-rose-500'
                          : elevenStatus.suscripcion.porcentajeUsado >= 75
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, elevenStatus.suscripcion.porcentajeUsado)}%` }}
                    />
                  </div>
                  {elevenQuotaExceeded && (
                    <div className="p-2.5 rounded-xl bg-amber-950/50 text-[11px] text-amber-200 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Este guion necesita <strong>~{estimatedElevenCredits.toLocaleString('es')}</strong> tokens y te quedan{' '}
                        <strong>{elevenStatus.suscripcion.disponibles.toLocaleString('es')}</strong>.
                      </span>
                      <div className="flex items-center gap-1.5">
                        {currentElevenModel !== 'eleven_flash_v2_5' && estimatedFlashCredits <= elevenStatus.suscripcion.disponibles && (
                          <button
                            type="button"
                            onClick={() => setProject((p) => ({ ...p, elevenLabsModel: 'eleven_flash_v2_5' }))}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-[11px]"
                          >
                            Usar Flash v2.5 (~{estimatedFlashCredits.toLocaleString('es')} tok)
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setActiveMode('voicestudio');
                            setProject((p) => ({
                              ...p,
                              vozModo: 'voicestudio',
                              vozOrigen: 'voicestudio',
                              ...(selectedVsVoice ? { vozSeleccionada: selectedVsVoice.nombre, voiceStudioVoiceId: selectedVsVoice.id } : {})
                            }));
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-[11px]"
                        >
                          Usar VoiceStudio local (0 tok)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveMode('ai-studio');
                            setProject((p) => ({ ...p, vozModo: 'ai-studio', vozOrigen: 'ai-studio' }));
                          }}
                          className="px-2.5 py-1 rounded-lg bg-trama-500 text-[#F4F1EC] font-semibold text-[11px]"
                        >
                          Usar AI Studio gratis
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Conexión rápida si no está conectado */}
              {!elevenStatus?.conectado && (
                <div className="pt-2.5 border-t border-slate-800/80 space-y-2">
                  <div className="flex items-center space-x-2">
                    <input
                      type="password"
                      value={elevenKeyInput}
                      onChange={(e) => setElevenKeyInput(e.target.value)}
                      placeholder="Pega tu API Key de ElevenLabs (sk_...)"
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-200 outline-none focus:border-emerald-400"
                    />
                    <button
                      type="button"
                      disabled={savingElevenKey || !elevenKeyInput.trim()}
                      onClick={handleConectarElevenInline}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-semibold flex items-center space-x-1.5"
                    >
                      <Key className="w-3.5 h-3.5" />
                      <span>{savingElevenKey ? 'Probando...' : 'Conectar'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {elevenStatus?.conectado && (
              <>
                {/* TUS VOCES PERSONALIZADAS / CLONADAS */}
                {elevenCustomVoices.length > 0 && (
                  <div className={`p-5 rounded-2xl border space-y-3.5 ${
                    darkMode ? 'bg-dark-base border-emerald-500/30' : 'bg-white border-zinc-200'
                  }`}>
                    <div className="flex items-center justify-between pb-2 border-b border-slate-800/70">
                      <span className="text-xs font-semibold text-emerald-300 flex items-center space-x-2">
                        <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                        <span>Tus Voces Personalizadas y Clonadas ({elevenCustomVoices.length})</span>
                      </span>
                      <span className="text-[11px] text-slate-500">Creadas en tu cuenta</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {elevenCustomVoices.map((v) => {
                        const active = selectedElevenVoice?.voiceId === v.voiceId;
                        return (
                          <div
                            key={v.voiceId}
                            onClick={() =>
                              setProject((p) => ({
                                ...p,
                                vozModo: 'elevenlabs',
                                vozOrigen: 'elevenlabs',
                                vozSeleccionada: v.nombre,
                                elevenLabsVoiceId: v.voiceId
                              }))
                            }
                            className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                              active
                                ? 'bg-slate-800 ring-1 ring-slate-500'
                                : 'bg-light-surface dark:bg-dark-base border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className={`text-sm font-semibold truncate ${active ? 'text-emerald-300' : 'text-slate-100'}`}>
                                  {v.nombre}
                                </span>
                                <span className="text-[11px] px-1.5 py-0.5 rounded text-amber-300 font-bold flex-shrink-0">
                                  {v.categoria === 'cloned' ? 'Clonada' : 'Personalizada'}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 truncate mt-1">
                                {v.descripcion}{v.idioma ? ` · ${v.idioma.toUpperCase()}` : ''}
                              </p>
                            </div>
                            {v.previewUrl && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleTogglePreviewVoice(v);
                                }}
                                title="Escuchar muestra"
                                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-slate-200 flex items-center justify-center flex-shrink-0 transition-colors"
                              >
                                {previewPlayingId === v.voiceId ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* TU BIBLIOTECA GUARDADA */}
                {elevenLibraryVoices.length > 0 && (
                  <div className={`p-5 rounded-2xl border space-y-3.5 ${
                    darkMode ? 'bg-dark-base border-slate-800/90' : 'bg-white border-zinc-200'
                  }`}>
                    <div className="flex items-center justify-between pb-2 border-b border-slate-800/70">
                      <span className="text-xs font-semibold text-slate-300 flex items-center space-x-2">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Tu Biblioteca Guardada ({elevenLibraryVoices.length})</span>
                      </span>
                      <span className="text-[11px] text-slate-500">Haz clic para seleccionar o escuchar</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {elevenLibraryVoices.map((v) => {
                        const active = selectedElevenVoice?.voiceId === v.voiceId;
                        return (
                          <div
                            key={v.voiceId}
                            onClick={() =>
                              setProject((p) => ({
                                ...p,
                                vozModo: 'elevenlabs',
                                vozOrigen: 'elevenlabs',
                                vozSeleccionada: v.nombre,
                                elevenLabsVoiceId: v.voiceId
                              }))
                            }
                            className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                              active
                                ? 'bg-slate-800 ring-1 ring-slate-500'
                                : 'bg-light-surface dark:bg-dark-base border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className={`text-xs font-semibold truncate ${active ? 'text-emerald-300' : 'text-slate-100'}`}>
                                  {v.nombre}
                                </span>
                                {v.idioma && (
                                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono flex-shrink-0">
                                    {v.idioma}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 truncate mt-0.5">{v.descripcion}</p>
                            </div>
                            {v.previewUrl && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleTogglePreviewVoice(v);
                                }}
                                title="Escuchar muestra"
                                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-slate-200 flex items-center justify-center flex-shrink-0 transition-colors"
                              >
                                {previewPlayingId === v.voiceId ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* CATÁLOGO COMPLETO + MODELO + VELOCIDAD */}
                <div className={`p-5 rounded-2xl border space-y-4 ${
                  darkMode ? 'bg-dark-base border-slate-800/90' : 'bg-white border-zinc-200'
                }`}>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-7">
                      <label className="text-[11px] font-bold text-slate-400 block mb-1">
                        Todas tus voces de ElevenLabs ({elevenStatus.voces.length}):
                      </label>
                      <select
                        value={selectedElevenVoice?.voiceId || ''}
                        onChange={(e) => {
                          const found = elevenStatus.voces.find((v) => v.voiceId === e.target.value);
                          if (!found) return;
                          setProject((p) => ({
                            ...p,
                            vozModo: 'elevenlabs',
                            vozOrigen: 'elevenlabs',
                            vozSeleccionada: found.nombre,
                            elevenLabsVoiceId: found.voiceId
                          }));
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface dark:bg-dark-base border border-slate-700 text-xs font-bold text-slate-100 focus:border-emerald-400 outline-none cursor-pointer"
                      >
                        {filteredElevenCatalog.map((v) => (
                          <option key={v.voiceId} value={v.voiceId} className="bg-dark-base text-slate-100">
                            {v.esPersonalizada ? '★ ' : ''}{v.nombre} — {v.grupo}{v.idioma ? ` [${v.idioma.toUpperCase()}]` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-5">
                      <label className="text-[11px] font-bold text-slate-400 block mb-1">
                        Filtrar por nombre o idioma:
                      </label>
                      <div className="relative flex items-center">
                        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 pointer-events-none" />
                        <input
                          type="text"
                          value={elevenSearchQuery}
                          onChange={(e) => setElevenSearchQuery(e.target.value)}
                          placeholder="Ej. Bity, Miguel, es..."
                          className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-light-surface dark:bg-dark-base border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-400 outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Selector de Modelo (con ahorro de tokens) */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-800/70">
                    <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-emerald-400" />
                      Modelo de ElevenLabs (afecta consumo de tokens):
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(elevenStatus.modelos || []).map((m) => {
                        const active = currentElevenModel === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setProject((p) => ({ ...p, elevenLabsModel: m.id }))}
                            className={`p-2.5 rounded-xl border text-left transition-all ${
                              active
                                ? 'text-emerald-200'
                                : 'bg-light-surface dark:bg-dark-base border-slate-800 text-slate-400 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold">{m.nombre}</span>
                              {m.badge && (
                                <span className={`text-[11px] px-1.5 py-0.5 rounded font-bold ${
                                  m.factorCosto < 1 ? 'text-emerald-300' : 'bg-slate-800 text-slate-300'
                                }`}>
                                  {m.badge}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5">{m.descripcion}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Velocidad */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/70">
                    <span className="text-[11px] font-bold text-slate-300">
                      Velocidad de reproducción:
                    </span>
                    <div className="flex items-center gap-1.5 bg-light-surface dark:bg-dark-base border border-slate-800 rounded-xl p-1">
                      {SPEED_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setProject((p) => ({ ...p, vozVelocidad: opt.value }))}
                          className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition-colors ${
                            Math.abs(currentSpeed - opt.value) < 0.02
                              ? 'bg-emerald-500 text-slate-950'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {opt.label} ({opt.desc})
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* EMOCIONES Y AUDIO TAGS AUTOMÁTICOS (ELEVEN v4 / v3) */}
                {modelSupportsEmotions && (
                  <div className={`p-5 rounded-2xl border space-y-3.5 ${
                    darkMode ? 'bg-dark-base border-emerald-500/35' : 'bg-white border-emerald-200'
                  }`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/70">
                      <div className="flex items-center space-x-2">
                        <Sparkles className="w-4 h-4 text-emerald-400" />
                        <span className="text-xs font-semibold text-emerald-300">
                          Emociones Automáticas · Eleven v4 (Audio Tags)
                        </span>
                        {emotionsBadge && (
                          <span className="text-[11px] px-2 py-0.5 rounded text-emerald-300 font-bold">
                            {emotionsBadge}
                          </span>
                        )}
                      </div>
                      <label className="flex items-center gap-2 text-[11px] font-bold text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={elevenAutoEmociones}
                          onChange={(e) => setElevenAutoEmociones(e.target.checked)}
                          className="accent-emerald-500 w-3.5 h-3.5"
                        />
                        <span>Meter emociones automáticamente al generar</span>
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={enrichingEmotions}
                        onClick={() => handleInyectarEmociones(Boolean(elevenEmotionalDraft.trim()))}
                        className="px-3.5 py-2 rounded-xl hover:bg-emerald-500/30 text-emerald-200 text-xs font-semibold flex items-center space-x-1.5 transition-all active:scale-95"
                      >
                        {enrichingEmotions ? <RotateCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                        <span>{enrichingEmotions ? 'Analizando emociones...' : 'Meter emociones al guion ahora (v4)'}</span>
                      </button>
                      {elevenEmotionalDraft.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            setElevenEmotionalDraft('');
                            setEmotionsBadge('');
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-400 hover:text-slate-200"
                        >
                          Restaurar guion original
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-500 mr-1">Insertar emoción:</span>
                      {(elevenStatus.etiquetasEmocion || [
                        { tag: '[excited]', label: 'Entusiasmado' },
                        { tag: '[curious]', label: 'Curioso' },
                        { tag: '[urgent]', label: 'Urgente' },
                        { tag: '[serious]', label: 'Serio' },
                        { tag: '[warmly]', label: 'Cálido' },
                        { tag: '[softly]', label: 'Suave' },
                        { tag: '[laughs warmly]', label: 'Risa cálida' },
                        { tag: '[sighs]', label: 'Suspiro' },
                        { tag: '[whispers]', label: 'Susurro' }
                      ]).map((item) => (
                        <button
                          key={item.tag}
                          type="button"
                          onClick={() => handleInsertElevenTag(item.tag)}
                          title={item.label}
                          className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-emerald-300 hover:border-emerald-400/40 transition-colors"
                        >
                          +{item.tag}
                        </button>
                      ))}
                    </div>

                    <textarea
                      value={elevenEmotionalDraft}
                      onChange={(e) => setElevenEmotionalDraft(e.target.value)}
                      rows={3}
                      placeholder="Pulsa «Meter emociones al guion ahora (v4)» para previsualizar o editar las etiquetas [urgent], [curious], [excited], [softly] antes de generar (si lo dejas vacío y el check está ON, se inyectan automáticamente al generar)."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface dark:bg-dark-base border border-slate-700 text-xs font-mono text-slate-100 placeholder-slate-500 focus:border-emerald-400 outline-none resize-y select-text"
                    />
                  </div>
                )}

                {/* BOTÓN MAESTRO ELEVENLABS */}
                <button
                  type="button"
                  disabled={busy || elevenQuotaExceeded || !selectedElevenVoice}
                  onClick={handleGenerateElevenVoice}
                  className="w-full py-4 px-6 rounded-2xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 flex items-center justify-center space-x-2.5 shadow-xl shadow-emerald-500/20 active:scale-95 transition-all cursor-pointer"
                >
                  {isSynthesizingLocal || isGenerating ? (
                    <>
                      <RotateCw className="w-5 h-5 animate-spin" />
                      <span>Generando voz «{selectedElevenVoice?.nombre}» en ElevenLabs...</span>
                    </>
                  ) : elevenQuotaExceeded ? (
                    <>
                      <AlertCircle className="w-5 h-5" />
                      <span>Tokens insuficientes ({elevenRemaining?.toLocaleString('es')} disp. · necesita ~{estimatedElevenCredits.toLocaleString('es')})</span>
                    </>
                  ) : (
                    <>
                      <AudioWaveform className="w-5 h-5" />
                      <span>
                        {hasAudio && project.vozOrigen === 'elevenlabs' ? 'Regenerar' : 'Generar'} locución con {selectedElevenVoice?.nombre || 'ElevenLabs'}
                        {estimatedChars > 0 ? ` (~${estimatedElevenCredits.toLocaleString('es')} tokens)` : ''}
                      </span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        )}

        {/* ===================================================================== */}
        {/* MODO VOICESTUDIO (LOCAL · APPLE SILICON · 0 TOKENS · CLONACIÓN)       */}
        {/* ===================================================================== */}
        {activeMode === 'voicestudio' && (
          <div className="space-y-5 animate-fadeIn">
            <div className={`p-4 rounded-2xl border space-y-3 ${
              vsStatus?.ejecutando
                ? 'bg-light-elevated dark:bg-dark-elevated border-emerald-500/35'
                : 'bg-light-elevated dark:bg-dark-elevated border-amber-500/30'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center space-x-3 min-w-0">
                  <div className={`p-2.5 rounded-xl flex-shrink-0 ${
                    vsStatus?.ejecutando ? 'text-emerald-400' : 'text-amber-400'
                  }`}>
                    <HardDrive className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      <h3 className="text-sm font-semibold text-slate-100">
                        VoiceStudio Local (Apple Silicon)
                      </h3>
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                        vsStatus?.ejecutando
                          ? 'text-emerald-300'
                          : 'text-amber-300'
                      }`}>
                        {vsStatus?.ejecutando ? 'Activo · 0 tokens' : vsStatus?.instalado ? 'En reposo' : 'No instalado'}
                      </span>
                      {vsStatus?.respaldoAutomaticoElevenLabs && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded text-emerald-300">
                          <ShieldCheck className="w-3 h-3" /> Respaldo auto de ElevenLabs
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {vsStatus?.ejecutando
                        ? `${vsStatus.url} · Motor ${vsStatus.motorActivo || 'omnivoice'} · ${vsStatus.voces.length} voces disponibles`
                        : 'Voces clonadas sin límites ni suscripción, directo en tu Mac.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  {!vsStatus?.ejecutando && vsStatus?.instalado && (
                    <button
                      type="button"
                      disabled={startingVs}
                      onClick={handleStartVoiceStudio}
                      className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold flex items-center space-x-1.5"
                    >
                      <Power className={`w-3.5 h-3.5 ${startingVs ? 'animate-pulse' : ''}`} />
                      <span>{startingVs ? 'Iniciando...' : 'Iniciar VoiceStudio'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={refreshingVs}
                    onClick={async () => {
                      setRefreshingVs(true);
                      try { await cargarEstadoVoiceStudio(true); } finally { setRefreshingVs(false); }
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-bold flex items-center space-x-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshingVs ? 'animate-spin' : ''}`} />
                    <span>Actualizar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVsCloneOpen((v) => !v)}
                    className="px-3 py-2 rounded-xl text-emerald-300 text-xs font-semibold flex items-center space-x-1.5"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>{vsCloneOpen ? 'Cerrar clonador' : '+ Clonar voz'}</span>
                  </button>
                </div>
              </div>

              {vsCloneOpen && (
                <div className="pt-3 border-t border-slate-800/80 space-y-2.5 animate-fadeIn">
                  <p className="text-[11px] font-bold text-emerald-300">
                    Clona una nueva voz local (sube 10–15 s de voz limpia sin música):
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={vsCloneName}
                      onChange={(e) => setVsCloneName(e.target.value)}
                      placeholder="Nombre (ej. Bity, Narrador...)"
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-emerald-400"
                    />
                    <label className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 flex items-center justify-center space-x-1.5 cursor-pointer truncate">
                      <Upload className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                      <span className="truncate">{vsCloneFile ? vsCloneFile.name : 'Elegir WAV / MP3 / MP4'}</span>
                      <input
                        type="file"
                        accept="audio/*,video/*,.wav,.mp3,.m4a,.mp4"
                        className="hidden"
                        onChange={(e) => setVsCloneFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={vsCloneRefText}
                      onChange={(e) => setVsCloneRefText(e.target.value)}
                      placeholder="Transcripción exacta del audio (opcional, recomendada para máxima fidelidad)"
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-emerald-400"
                    />
                    <button
                      type="button"
                      disabled={vsCloning || !vsCloneName.trim() || !vsCloneFile}
                      onClick={handleCloneVsVoice}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-semibold"
                    >
                      {vsCloning ? 'Clonando...' : 'Clonar ahora'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {vsStatus?.ejecutando && (
              <>
                <div className={`p-5 rounded-2xl border space-y-3.5 ${
                  darkMode ? 'bg-dark-base border-emerald-500/30' : 'bg-white border-zinc-200'
                }`}>
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800/70">
                    <span className="text-xs font-semibold text-emerald-300 flex items-center space-x-2">
                      <Star className="w-3.5 h-3.5 text-emerald-400 fill-emerald-400" />
                      <span>Voces Clonadas y Locales ({vsStatus.voces.length})</span>
                    </span>
                    <span className="text-[11px] text-slate-500">100% offline · sin tokens</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {vsStatus.voces.map((v) => {
                      const isSel = selectedVsVoice?.id === v.id;
                      const pKey = `vs:${v.id}`;
                      return (
                        <div
                          key={v.id}
                          onClick={() => {
                            setProject((p) => ({
                              ...p,
                              vozModo: 'voicestudio',
                              vozOrigen: 'voicestudio',
                              vozSeleccionada: v.nombre,
                              voiceStudioVoiceId: v.id
                            }));
                          }}
                          className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                            isSel
                              ? 'bg-slate-800 ring-1 ring-slate-500'
                              : 'bg-light-surface dark:bg-dark-base border-slate-800 hover:border-slate-600'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className={`text-xs font-semibold truncate ${isSel ? 'text-emerald-200' : 'text-slate-100'}`}>
                                {v.nombre}
                              </span>
                              {v.esClonada && (
                                <span className="text-[11px] px-1.5 py-0.2 rounded text-emerald-300 font-bold">
                                  ★ Clonada
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400 truncate mt-0.5">
                              {v.idioma} · {v.descripcion}
                            </p>
                          </div>
                          {v.audioUrl && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleTogglePreviewUrl(pKey, v.audioUrl);
                              }}
                              className={`p-2 rounded-lg border flex-shrink-0 ${
                                previewPlayingId === pKey
                                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                              }`}
                              title="Escuchar muestra"
                            >
                              {previewPlayingId === pKey ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Motor VoiceStudio (OmniVoice 24 kHz vs VoxCPM2 48 kHz + Emociones MPS) */}
                {vsStatus.motores && vsStatus.motores.some((m) => m.id === 'voxcpm2') && (
                  <div className={`p-4 rounded-2xl border space-y-3 ${
                    darkMode ? 'bg-dark-base border-slate-800' : 'bg-white border-zinc-200'
                  }`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-slate-200">Motor de síntesis y emociones local</div>
                        <p className="text-[11px] text-slate-500">
                          {vsStatus.motorActivo === 'voxcpm2'
                            ? 'VoxCPM2 activo: 48 kHz estudio en Apple Silicon con dirección emocional controlada (tipo ElevenLabs).'
                            : 'OmniVoice activo: rápido, 600+ idiomas y etiquetas [laughter]/[sigh]. Cambia a VoxCPM2 para dirigir emociones en español.'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {[
                          { id: 'omnivoice', label: 'OmniVoice · 24 kHz' },
                          { id: 'voxcpm2', label: 'VoxCPM2 · 48 kHz Emociones' }
                        ].map((eng) => {
                          const activo = (vsStatus.motorActivo || 'omnivoice') === eng.id;
                          return (
                            <button
                              key={eng.id}
                              type="button"
                              disabled={refreshingVs}
                              onClick={async () => {
                                setRefreshingVs(true);
                                setSynthError('');
                                try {
                                  const r = await fetch('http://localhost:4949/api/voicestudio/motor', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ motor: eng.id })
                                  });
                                  const d = await r.json();
                                  if (d?.success) {
                                    setVsStatus(d);
                                    window.dispatchEvent(new CustomEvent('trama_voicestudio_updated', { detail: d }));
                                  } else {
                                    setSynthError(d?.error || 'No se pudo cambiar el motor local.');
                                  }
                                } finally {
                                  setRefreshingVs(false);
                                }
                              }}
                              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all ${
                                activo
                                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                              }`}
                            >
                              {eng.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {vsStatus.motorActivo === 'voxcpm2' && (
                      <div className="space-y-2 pt-1 border-t border-slate-800/80">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[
                            ['Urgente', 'Habla en español natural con tono urgente, alerta y directo'],
                            ['Entusiasmado', 'Habla en español dinámico, entusiasmado y lleno de energía'],
                            ['Curioso', 'Habla en español cercano, curioso e intrigante'],
                            ['Cálido', 'Habla en español cálido, sonriente y conversacional']
                          ].map(([lbl, prompt]) => (
                            <button
                              key={lbl}
                              type="button"
                              onClick={() => setProject((p) => ({ ...p, vozEstilo: prompt }))}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                project.vozEstilo === prompt
                                  ? 'text-emerald-200'
                                  : 'bg-slate-900/90 border-slate-700/80 text-slate-300 hover:text-white'
                              }`}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={project.vozEstilo || ''}
                          onChange={(e) => setProject((p) => ({ ...p, vozEstilo: e.target.value }))}
                          placeholder="Dirección emocional para VoxCPM2 (o déjalo vacío para leer los [tags] del guion automáticamente)…"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-emerald-400"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Velocidad VoiceStudio */}
                <div className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
                  darkMode ? 'bg-dark-base border-slate-800' : 'bg-white border-zinc-200'
                }`}>
                  <div>
                    <div className="text-xs font-semibold text-slate-200">Velocidad de locución</div>
                    <p className="text-[11px] text-slate-500">1.0x conserva la cadencia más natural de la voz clonada</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {SPEED_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setProject((p) => ({ ...p, vozVelocidad: opt.value }))}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                          currentSpeed === opt.value
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {isGenerating && avanceVoz && (
                  <div className="space-y-2">
                    <div
                      role="progressbar"
                      aria-label="Avance de la locución"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={avanceVoz.porcentaje}
                      aria-valuetext={avanceVoz.texto}
                      className={`h-2 w-full overflow-hidden rounded-full ${darkMode ? 'bg-zinc-800' : 'bg-slate-200'}`}
                    >
                      <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${avanceVoz.porcentaje}%` }} />
                    </div>
                    <p className={`text-xs tabular-nums ${darkMode ? 'text-zinc-300' : 'text-slate-600'}`}>{avanceVoz.texto}</p>
                  </div>
                )}

                <button
                  type="button"
                  disabled={busy || !selectedVsVoice || !vsStatus.modeloListo}
                  onClick={handleGenerateVoiceStudioVoice}
                  className="w-full py-4 px-6 rounded-2xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 flex items-center justify-center space-x-2.5 shadow-xl shadow-emerald-500/20 active:scale-95 transition-all cursor-pointer"
                >
                  {isSynthesizingLocal || isGenerating ? (
                    <>
                      <RotateCw className="w-5 h-5 animate-spin" />
                      <span>Generando voz «{selectedVsVoice?.nombre}» localmente en VoiceStudio...</span>
                    </>
                  ) : !vsStatus.modeloListo ? (
                    <>
                      <RotateCw className="w-5 h-5 animate-spin" />
                      <span>VoiceStudio está terminando de preparar el modelo local...</span>
                    </>
                  ) : (
                    <>
                      <HardDrive className="w-5 h-5" />
                      <span>
                        {hasAudio && project.vozOrigen === 'voicestudio' ? 'Regenerar' : 'Generar'} locución local con {selectedVsVoice?.nombre || 'VoiceStudio'} (0 tokens)
                      </span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        )}

        {/* ===================================================================== */}
        {/* MODO 2: SUBIR AUDIO PROPIO (100% ANCHO, ESPACIOSO Y CLARO)            */}
        {/* ===================================================================== */}
        {activeMode === 'custom-upload' && (
          <div className="space-y-4 animate-fadeIn">
            <div className={`p-6 sm:p-8 rounded-2xl border space-y-5 ${
              darkMode ? 'bg-dark-base border-slate-800/90' : 'bg-white border-zinc-200'
            }`}>
              <div className="flex items-center justify-between pb-3 border-b border-slate-800/70">
                <div className="flex items-center space-x-3">
                  <div className="p-3 rounded-xl bg-trama-500 text-[#F4F1EC] shadow-md">
                    <FileAudio className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-slate-100">
                      Subir mi Propio Archivo de Audio
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Graba el guion con tu propio micrófono o teléfono móvil y súbelo aquí
                    </p>
                  </div>
                </div>
                {project.vozOrigen === 'custom-upload' && hasAudio && (
                  <span className="px-3 py-1 rounded text-xs font-bold text-emerald-300 ">
                    Audio Propio Activo
                  </span>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac,.opus"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadAudioFile(f);
                  e.target.value = '';
                }}
              />

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragOver(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleUploadAudioFile(f);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`p-10 sm:p-14 rounded-2xl border-2 border-dashed text-center transition-all cursor-pointer ${
                  isDragOver
                    ? ' text-amber-200 scale-[1.01]'
                    : 'border-slate-700/80 bg-light-surface dark:bg-dark-base hover:border-amber-400/70 text-slate-300 hover:bg-slate-900/30'
                }`}
              >
                <div className="w-16 h-16 rounded-2xl text-amber-400 flex items-center justify-center mx-auto mb-4">
                  <Upload className="w-8 h-8" />
                </div>
                <p className="text-base font-bold text-slate-100">
                  {isUploading ? 'Subiendo tu audio y dándole sonido de estudio...' : 'Arrastra aquí tu archivo de audio o haz clic para seleccionarlo'}
                </p>
                <p className="text-xs text-slate-400 mt-2 max-w-md mx-auto">
                  Formatos soportados: <strong className="text-slate-200">WAV, MP3, M4A, OGG, FLAC</strong>. TRAMA quita el ruido de fondo, equilibra graves, medios y agudos, y empareja el volumen (−16 LUFS). Tu grabación original se conserva.
                </p>
              </div>

              {uploadError && (
                <p className="text-xs text-red-400 font-semibold p-3 rounded-xl bg-red-950/40 ">
                  {uploadError}
                </p>
              )}

              {hasAudio && project.vozOrigen === 'custom-upload' && project.archivoVozPropio && (
                <button
                  type="button"
                  disabled={busy || isMejorando}
                  onClick={alternarVozEstudio}
                  className="w-full py-3.5 px-5 rounded-xl text-xs font-bold bg-trama-500 hover:opacity-90 disabled:opacity-50 text-[#F4F1EC] flex items-center justify-center space-x-2 transition-all active:scale-95 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>{isMejorando ? 'Mejorando tu voz…' : esVozEstudio ? 'Volver a mi grabación original' : 'Mejorar mi voz (sonido de estudio)'}</span>
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-3.5 px-5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 border border-slate-700 flex items-center justify-center space-x-2 transition-all active:scale-95 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-amber-400" />
                <span>
                  {hasAudio && project.vozOrigen === 'custom-upload'
                    ? 'Reemplazar archivo de audio grabado'
                    : 'Examinar archivos en este equipo...'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* ===================================================================== */}
        {/* TEXTO DEL GUION DE REFERENCIA (DESPLEGABLE / VERIFICACIÓN)             */}
        {/* ===================================================================== */}
        <div className={`p-4 rounded-2xl border space-y-3 ${
          darkMode ? 'bg-dark-base/90 border-slate-800/80' : 'bg-white border-zinc-200'
        }`}>
          <div
            onClick={() => setIsScriptExpanded(!isScriptExpanded)}
            className="flex items-center justify-between cursor-pointer select-none"
          >
            <div className="flex items-center space-x-2">
              <Volume2 className="w-4 h-4 text-amber-400" />
              <h3 className="text-xs font-bold text-slate-300 ">
                Guion a Narrar (Normalizado con cifras.py)
              </h3>
            </div>
            <div className="flex items-center space-x-2 text-slate-400 text-xs">
              <span className="font-mono text-[11px]">
                {project.guionData?.palabrasTotales || scriptNarrationText.split(/\s+/).filter(Boolean).length} palabras
              </span>
              {isScriptExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </div>
          </div>

          {isScriptExpanded && (
            <div className="p-4 rounded-xl bg-slate-950/90 border border-slate-800/90 font-mono text-xs text-slate-200 leading-relaxed max-h-56 overflow-y-auto whitespace-pre-line select-text">
              {scriptNarrationText}
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
