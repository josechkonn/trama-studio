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
  ChevronUp
} from 'lucide-react';
import { VideoProject, StudioPanelId, AIStudioStatus, AIStudioVoiceItem } from '../../types';

interface PanelVozProps {
  darkMode: boolean;
  project: VideoProject;
  setProject: React.Dispatch<React.SetStateAction<VideoProject>>;
  onNavigateToPanel: (panel: StudioPanelId) => void;
  onNavigateToChat: () => void;
  onStartPipeline?: (voice?: string) => void;
  onSynthesizeVoice?: (voice?: string, fromOptionClick?: boolean, styleInstructions?: string, speed?: number) => Promise<void> | void;
  isGenerating?: boolean;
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
  isGenerating = false
}) => {
  const currentVoice = project.vozSeleccionada || 'Achird';
  const currentStyle = project.vozEstilo ?? STYLE_PRESETS[0].instruction;
  const currentSpeed = project.vozVelocidad ?? 1.0;

  // Modo de voz activo: 'ai-studio' o 'custom-upload'
  const [activeMode, setActiveMode] = useState<'ai-studio' | 'custom-upload'>(
    project.vozOrigen || project.vozModo || 'ai-studio'
  );

  const [isSynthesizingLocal, setIsSynthesizingLocal] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploadError, setUploadError] = useState<string>('');
  const [voiceSearchQuery, setVoiceSearchQuery] = useState<string>('');
  const [refreshingVoices, setRefreshingVoices] = useState(false);
  const [showApiKeyInput, setShowApiKeyInput] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [savingApiKey, setSavingApiKey] = useState(false);
  const [isScriptExpanded, setIsScriptExpanded] = useState(false);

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
    if (!isConnectedAIStudio) {
      await handleConectarGoogle();
      return;
    }
    if (onSynthesizeVoice) {
      setIsSynthesizingLocal(true);
      try {
        await onSynthesizeVoice(currentVoice, false, currentStyle, currentSpeed);
      } finally {
        setIsSynthesizingLocal(false);
      }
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
            text: `🎙️ **Audio propio verificado y masterizado:** \`${file.name}\` (${data.duration}s · WAV 24 kHz −16.0 LUFS).\n\nYa puedes escucharlo en el reproductor o aprobarlo para pasar al montaje de video.`,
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
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-4 sm:p-6 md:p-8 select-none animate-fadeIn min-w-0">
      <div className="w-full max-w-4xl mx-auto space-y-6 min-w-0">

        {/* Encabezado Superior con Acciones */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-400 border border-amber-500/30">
                Etapa 3 · Sonido y Locución
              </span>
              {hasAudio && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center space-x-1">
                  <Check className="w-3 h-3 stroke-[3]" />
                  <span>Audio Listo</span>
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-100 mt-1.5">
              Locución y Voz del Video
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Genera con la voz real de Google AI Studio o sube tu propia narración grabada.
            </p>
          </div>

          {hasAudio && (
            <button
              type="button"
              onClick={handleContinueToVideo}
              disabled={busy}
              className="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 flex items-center space-x-2 shadow-lg shadow-amber-500/20 active:scale-95 transition-all flex-shrink-0"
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
              ? 'bg-gradient-to-b from-[#0E1525] to-[#0A0E19] border-emerald-500/40 ring-1 ring-emerald-500/20'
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
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center flex-shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center space-x-2">
                    <span className="text-sm font-extrabold text-slate-100 truncate">
                      {project.vozOrigen === 'custom-upload'
                        ? 'Locución con Audio Propio Subido'
                        : `Locución Google AI Studio (${currentVoice})`}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      isPlaying
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse'
                        : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    }`}>
                      {isPlaying ? 'Reproduciendo' : 'WAV Listo'}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                    {project.archivoVozPropio
                      ? project.archivoVozPropio.split('/').slice(-2).join('/')
                      : `audio/locuciones/locucion_${currentVoice.toLowerCase()}.wav`}
                    {' · '}24 kHz mono · −16.0 LUFS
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
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {r}x
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#070A12] border border-slate-800/90 flex items-center space-x-3.5">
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
                className="w-12 h-12 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center shadow-lg shadow-amber-500/25 active:scale-95 transition-all flex-shrink-0"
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
        {/* SELECTOR DE MODO SUPERIOR (APPLE PRO SEGMENTED TABS)                  */}
        {/* RESPONSIVE, 100% ANCHO Y CON FIN DE LÍNEA PROTEGIDO (ANTI-DESBORDE)   */}
        {/* ===================================================================== */}
        <div className="w-full max-w-full p-1.5 rounded-2xl bg-[#090D16] border border-slate-800/90 grid grid-cols-1 sm:grid-cols-2 gap-1.5 min-w-0 overflow-hidden">
          <button
            type="button"
            onClick={() => {
              setActiveMode('ai-studio');
              setProject((p) => ({ ...p, vozModo: 'ai-studio', vozOrigen: 'ai-studio' }));
            }}
            className={`w-full min-w-0 py-2.5 px-3 sm:px-4 rounded-xl text-left transition-all flex items-center space-x-2.5 sm:space-x-3 overflow-hidden ${
              activeMode === 'ai-studio'
                ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
            }`}
          >
            <div className={`p-2 rounded-lg flex-shrink-0 ${
              activeMode === 'ai-studio' ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800/80 text-amber-400'
            }`}>
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0 flex-1 overflow-hidden">
              <div className="flex items-center space-x-1.5 min-w-0">
                <span className="text-xs font-black tracking-tight truncate">Voces Google AI Studio</span>
                <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase flex-shrink-0 ${
                  activeMode === 'ai-studio' ? 'bg-slate-950/20 text-slate-900' : 'bg-amber-500/15 text-amber-300'
                }`}>
                  IA Oficial
                </span>
              </div>
              <p className={`text-[10px] sm:text-[11px] truncate mt-0.5 ${
                activeMode === 'ai-studio' ? 'text-slate-900 font-medium' : 'text-slate-500'
              }`}>
                Achird, Kore, Orus (+60 voces)
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveMode('custom-upload');
              setProject((p) => ({ ...p, vozModo: 'custom-upload', vozOrigen: 'custom-upload' }));
            }}
            className={`w-full min-w-0 py-2.5 px-3 sm:px-4 rounded-xl text-left transition-all flex items-center space-x-2.5 sm:space-x-3 overflow-hidden ${
              activeMode === 'custom-upload'
                ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
            }`}
          >
            <div className={`p-2 rounded-lg flex-shrink-0 ${
              activeMode === 'custom-upload' ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800/80 text-amber-400'
            }`}>
              <FileAudio className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0 flex-1 overflow-hidden">
              <div className="flex items-center space-x-1.5 min-w-0">
                <span className="text-xs font-black tracking-tight truncate">Subir mi Propio Audio</span>
                <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase flex-shrink-0 ${
                  activeMode === 'custom-upload' ? 'bg-slate-950/20 text-slate-900' : 'bg-slate-800 text-slate-400'
                }`}>
                  Propio
                </span>
              </div>
              <p className={`text-[10px] sm:text-[11px] truncate mt-0.5 ${
                activeMode === 'custom-upload' ? 'text-slate-900 font-medium' : 'text-slate-500'
              }`}>
                Grabación externa en WAV o MP3
              </p>
            </div>
          </button>
        </div>

        {/* ===================================================================== */}
        {/* MODO 1: GOOGLE AI STUDIO (ESPACIOSO, JERARQUIZADO Y ORDENADO)         */}
        {/* ===================================================================== */}
        {activeMode === 'ai-studio' && (
          <div className="space-y-5 animate-fadeIn">

            {/* BARRA SUPERIOR: ESTADO Y CONECTIVIDAD CON GOOGLE */}
            <div className={`p-4 rounded-2xl border transition-all ${
              isConnectedAIStudio
                ? 'bg-[#0A131F]/90 border-emerald-500/30'
                : 'bg-[#12131D]/90 border-amber-500/30'
            }`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center space-x-3 min-w-0">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${
                    isConnectedAIStudio
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                      : 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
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
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center space-x-1.5 shadow-md active:scale-95 transition-all"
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
              darkMode ? 'bg-[#101012] border-slate-800/90' : 'bg-white border-slate-200'
            }`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center space-x-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center flex-shrink-0 shadow-inner">
                    <Mic className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <h3 className="text-lg font-black text-slate-100 tracking-tight">
                        {selectedVoiceInfo.nombre}
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        Voz Seleccionada
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5">
                      {selectedVoiceInfo.descripcion}
                    </p>
                  </div>
                </div>

                <div className="flex items-center flex-wrap gap-1.5">
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
                    24 kHz Mono
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
                    −16.0 LUFS
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
                    Español Neutro
                  </span>
                </div>
              </div>
            </div>

            {/* GRILLA VISUAL DE VOCES DESTACADAS (SELECCIÓN RÁPIDA CON 1 CLIC) */}
            <div className={`p-5 rounded-2xl border space-y-3.5 ${
              darkMode ? 'bg-[#101012] border-slate-800/90' : 'bg-white border-slate-200'
            }`}>
              <div className="flex items-center justify-between pb-2 border-b border-slate-800/70">
                <span className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center space-x-2">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>Voces de Estudio Destacadas (1 Clic)</span>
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
                          ? 'bg-amber-500/20 border-amber-400 ring-1 ring-amber-400/50 shadow-md shadow-amber-500/10'
                          : 'bg-[#070A12] border-slate-800/90 hover:border-slate-700 text-slate-300 hover:bg-slate-900/40'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-sm font-black ${active ? 'text-amber-300' : 'text-slate-100'}`}>
                          {v.nombre}
                        </span>
                        <span className={`text-[9px] px-1.5 py-0.5 rounded font-mono font-bold uppercase ${
                          active ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-400'
                        }`}>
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
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#070A12] border border-slate-700 text-xs font-bold text-slate-100 focus:border-amber-400 outline-none cursor-pointer"
                  >
                    {filteredVoices.map((v) => (
                      <option key={v.nombre} value={v.nombre} className="bg-[#101012] text-slate-100">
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
                      className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-[#070A12] border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-400 outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* PANEL DE CONTROL DE ESTILO Y VELOCIDAD */}
            <div className={`p-5 rounded-2xl border space-y-4 ${
              darkMode ? 'bg-[#101012] border-slate-800/90' : 'bg-white border-slate-200'
            }`}>
              <div className="flex items-center justify-between pb-2 border-b border-slate-800/70">
                <span className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center space-x-2">
                  <Sliders className="w-3.5 h-3.5 text-amber-400" />
                  <span>Dirección Escénica y Velocidad (Style Instructions)</span>
                </span>
                <span className="text-[10px] text-slate-400 font-mono">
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
                            ? 'bg-amber-500/20 border-amber-400 text-amber-300 shadow-sm'
                            : 'bg-[#070A12] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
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
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#070A12] border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-400 outline-none"
                />

                <div className="flex items-center space-x-2 pt-0.5">
                  <span className="text-[10px] text-slate-500">Insertar expresión en texto:</span>
                  {['<short pause>', '<sigh>', '<laugh>', '<breath>'].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleInsertTag(tag)}
                      className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400 hover:text-amber-300 hover:border-amber-400/40 transition-colors"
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
                <div className="flex items-center gap-1.5 bg-[#070A12] border border-slate-800 rounded-xl p-1">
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
                          ? 'bg-amber-500 text-slate-950'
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
              className="w-full py-4 px-6 rounded-2xl text-sm font-black bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 flex items-center justify-center space-x-2.5 shadow-xl shadow-amber-500/20 active:scale-95 transition-all cursor-pointer"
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
        {/* MODO 2: SUBIR AUDIO PROPIO (100% ANCHO, ESPACIOSO Y CLARO)            */}
        {/* ===================================================================== */}
        {activeMode === 'custom-upload' && (
          <div className="space-y-4 animate-fadeIn">
            <div className={`p-6 sm:p-8 rounded-2xl border space-y-5 ${
              darkMode ? 'bg-[#101012] border-slate-800/90' : 'bg-white border-slate-200'
            }`}>
              <div className="flex items-center justify-between pb-3 border-b border-slate-800/70">
                <div className="flex items-center space-x-3">
                  <div className="p-3 rounded-xl bg-amber-500 text-slate-950 shadow-md">
                    <FileAudio className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-100">
                      Subir mi Propio Archivo de Audio
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Graba el guion con tu propio micrófono o teléfono móvil y súbelo aquí
                    </p>
                  </div>
                </div>
                {project.vozOrigen === 'custom-upload' && hasAudio && (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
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
                    ? 'border-amber-400 bg-amber-500/15 text-amber-200 scale-[1.01]'
                    : 'border-slate-700/80 bg-[#070A12] hover:border-amber-400/70 text-slate-300 hover:bg-slate-900/30'
                }`}
              >
                <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto mb-4">
                  <Upload className="w-8 h-8" />
                </div>
                <p className="text-base font-bold text-slate-100">
                  {isUploading ? 'Subiendo y masterizando tu audio a -16.0 LUFS...' : 'Arrastra aquí tu archivo de audio o haz clic para seleccionarlo'}
                </p>
                <p className="text-xs text-slate-400 mt-2 max-w-md mx-auto">
                  Formatos soportados: <strong className="text-slate-200">WAV, MP3, M4A, OGG, FLAC</strong>. El sistema lo convertirá y normalizará automáticamente a WAV 24 kHz mono (−16.0 LUFS broadcast).
                </p>
              </div>

              {uploadError && (
                <p className="text-xs text-red-400 font-semibold p-3 rounded-xl bg-red-950/40 border border-red-500/30">
                  {uploadError}
                </p>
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
          darkMode ? 'bg-[#101012]/90 border-slate-800/80' : 'bg-white border-slate-200'
        }`}>
          <div
            onClick={() => setIsScriptExpanded(!isScriptExpanded)}
            className="flex items-center justify-between cursor-pointer select-none"
          >
            <div className="flex items-center space-x-2">
              <Volume2 className="w-4 h-4 text-amber-400" />
              <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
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
