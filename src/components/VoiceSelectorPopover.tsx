import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Mic,
  ChevronDown,
  Check,
  Play,
  Pause,
  Search,
  Settings2,
  Sparkles,
  HardDrive,
  Upload,
  ShieldCheck,
  Loader2,
  Power
} from 'lucide-react';
import {
  VideoProject,
  ElevenLabsStatus,
  VoiceStudioStatus,
  AIStudioVoiceItem
} from '../types';

const AI_STUDIO_FEATURED: AIStudioVoiceItem[] = [
  { nombre: 'Achird', descripcion: 'Cálida, amigable y natural', grupo: 'Favorita' },
  { nombre: 'Kore', descripcion: 'Firme, serena y documental', grupo: 'Documental' },
  { nombre: 'Orus', descripcion: 'Pedagógica, técnica y clara', grupo: 'Didáctica' },
  { nombre: 'Zephyr', descripcion: 'Brillante y dinámica (Reels)', grupo: 'Reels' },
  { nombre: 'Puck', descripcion: 'Ágil, conversacional y expresiva', grupo: 'Conversacional' },
  { nombre: 'Fenrir', descripcion: 'Grave, intensa y cinematográfica', grupo: 'Cine' },
  { nombre: 'Aoede', descripcion: 'Fluida, cálida y melódica', grupo: 'Narrativa' },
  { nombre: 'Charon', descripcion: 'Informativa, seria y profunda', grupo: 'Noticiero' },
  { nombre: 'Sulafat', descripcion: 'Cálida y envolvente', grupo: 'Narrativa' },
  { nombre: 'Sadaltager', descripcion: 'Experta y divulgativa', grupo: 'Didáctica' }
];

const ELEVEN_QUICK_MODELS = [
  { id: 'eleven_v4', label: 'v4', desc: 'Máxima naturalidad + emociones [tags]' },
  { id: 'eleven_v4_turbo', label: 'v4 Turbo', desc: 'Rápido + emociones [tags]' },
  { id: 'eleven_v3', label: 'v3', desc: 'Expresivo con [tags]' },
  { id: 'eleven_flash_v2_5', label: 'Flash 2.5', desc: '0.5x tokens · baja latencia' }
];

interface VoiceSelectorPopoverProps {
  project: VideoProject;
  setProject: React.Dispatch<React.SetStateAction<VideoProject>>;
  elevenEstado: ElevenLabsStatus | null;
  voiceStudioEstado: VoiceStudioStatus | null;
  aiStudioVoces: AIStudioVoiceItem[];
  aiStudioConectado: boolean;
  onRefreshVoiceStudio?: () => Promise<void> | void;
  onOpenVozSettings?: () => void;
  placement?: 'input' | 'header';
}

export const VoiceSelectorPopover: React.FC<VoiceSelectorPopoverProps> = ({
  project,
  setProject,
  elevenEstado,
  voiceStudioEstado,
  aiStudioVoces,
  aiStudioConectado,
  onRefreshVoiceStudio,
  onOpenVozSettings,
  placement = 'input'
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [startingVs, setStartingVs] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const stopPreview = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlayingKey(null);
  };

  const togglePreview = (key: string, url: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!url) return;
    if (playingKey === key) {
      stopPreview();
      return;
    }
    stopPreview();
    const resolved = url.startsWith('/') ? `http://localhost:4949${url}` : url;
    const audio = new Audio(resolved);
    audioRef.current = audio;
    audio.onended = () => setPlayingKey(null);
    audio.onerror = () => setPlayingKey(null);
    setPlayingKey(key);
    audio.play().catch(() => setPlayingKey(null));
  };

  const handleStartVoiceStudio = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setStartingVs(true);
    try {
      await fetch('http://localhost:4949/api/voicestudio/iniciar', { method: 'POST' });
      await onRefreshVoiceStudio?.();
      window.dispatchEvent(new CustomEvent('trama_voicestudio_updated'));
    } finally {
      setStartingVs(false);
    }
  };

  const activeMode = project.vozModo || project.vozOrigen || 'ai-studio';
  const currentVoiceName =
    activeMode === 'custom-upload'
      ? 'Audio propio'
      : project.vozSeleccionada || 'Achird';

  const providerBadge = useMemo(() => {
    if (activeMode === 'voicestudio') {
      return { label: 'VoiceStudio', cls: 'bg-emerald-500/20 text-emerald-300', activeCls: 'bg-slate-950 text-emerald-400' };
    }
    if (activeMode === 'elevenlabs') {
      const mod = project.elevenLabsModel || elevenEstado?.modeloPorDefecto || 'eleven_v4';
      const shortMod = mod.includes('v4_turbo') ? 'v4T' : mod.includes('v4') ? 'v4' : mod.includes('v3') ? 'v3' : 'EL';
      return { label: `Eleven ${shortMod}`, cls: 'bg-amber-500/20 text-amber-300', activeCls: 'bg-slate-950 text-amber-400' };
    }
    if (activeMode === 'custom-upload') {
      return { label: 'Archivo', cls: 'bg-slate-700/80 text-slate-300', activeCls: 'bg-slate-950 text-slate-200' };
    }
    return { label: 'AI Studio', cls: 'bg-sky-500/20 text-sky-300', activeCls: 'bg-slate-950 text-sky-300' };
  }, [activeMode, project.elevenLabsModel, elevenEstado?.modeloPorDefecto]);

  const q = query.trim().toLowerCase();

  const vsVoces = useMemo(() => {
    const list = voiceStudioEstado?.voces || [];
    if (!q) return list;
    return list.filter((v) => `${v.nombre} ${v.idioma} ${v.descripcion}`.toLowerCase().includes(q));
  }, [voiceStudioEstado?.voces, q]);

  const elVoces = useMemo(() => {
    const list = elevenEstado?.voces || [];
    if (!q) return list;
    return list.filter((v) => `${v.nombre} ${v.descripcion} ${v.grupo} ${v.acento}`.toLowerCase().includes(q));
  }, [elevenEstado?.voces, q]);

  const aiVoces = useMemo(() => {
    const map = new Map<string, AIStudioVoiceItem>();
    for (const v of AI_STUDIO_FEATURED) map.set(v.nombre.toLowerCase(), v);
    for (const v of aiStudioVoces || []) {
      if (!map.has(v.nombre.toLowerCase())) map.set(v.nombre.toLowerCase(), v);
    }
    const list = [...map.values()];
    if (!q) return list;
    return list.filter((v) => `${v.nombre} ${v.descripcion} ${v.grupo}`.toLowerCase().includes(q));
  }, [aiStudioVoces, q]);

  const menuPositionClass =
    placement === 'input'
      ? 'bottom-full left-0 mb-2'
      : 'top-full right-0 mt-2';

  const disponiblesEl = elevenEstado?.suscripcion?.disponibles;
  const currentElevenModel = project.elevenLabsModel || elevenEstado?.modeloPorDefecto || 'eleven_v4';

  const vsVisible = expandedGroups.vs || q ? vsVoces : vsVoces.slice(0, 4);
  const vsHidden = Math.max(0, vsVoces.length - vsVisible.length);

  const elPrincipales = useMemo(() => {
    const custom = elVoces.filter((v) => v.esPersonalizada);
    const resto = elVoces.filter((v) => !v.esPersonalizada);
    const sel = elVoces.find((v) => v.voiceId === project.elevenLabsVoiceId);
    const base = [...custom.slice(0, 4), ...resto.slice(0, Math.max(2, 4 - custom.length))];
    if (sel && !base.some((x) => x.voiceId === sel.voiceId)) base.unshift(sel);
    return base;
  }, [elVoces, project.elevenLabsVoiceId]);
  const elVisible = expandedGroups.el || q ? elVoces : elPrincipales;
  const elHidden = Math.max(0, elVoces.length - elVisible.length);

  const aiPrincipales = useMemo(() => {
    const base = aiVoces.slice(0, 4);
    const sel = aiVoces.find((v) => v.nombre === project.vozSeleccionada);
    if (activeMode === 'ai-studio' && sel && !base.some((x) => x.nombre === sel.nombre)) {
      return [sel, ...base.slice(0, 3)];
    }
    return base;
  }, [aiVoces, project.vozSeleccionada, activeMode]);
  const aiVisible = expandedGroups.ai || q ? aiVoces : aiPrincipales;
  const aiHidden = Math.max(0, aiVoces.length - aiVisible.length);

  return (
    <div ref={rootRef} className="relative flex-shrink-0" data-voice-selector="true">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`rounded-xl border flex items-center space-x-1.5 transition-all font-bold px-2.5 py-1.5 text-xs ${
          open
            ? 'bg-trama-500 text-[#F4F1EC] border-amber-400 shadow-md ring-2 ring-amber-400/40'
            : 'bg-light-elevated dark:bg-dark-elevated border-slate-700 text-slate-200 hover:border-amber-400/80 hover:bg-slate-800'
        }`}
        title="Elegir motor y voz (VoiceStudio local, ElevenLabs v4, Google AI Studio o Audio propio)"
      >
        <Mic className={`w-3.5 h-3.5 ${open ? 'text-slate-950' : activeMode === 'voicestudio' ? 'text-emerald-400' : 'text-amber-400'}`} />
        <span className="font-extrabold text-[11px] max-w-[110px] truncate">{currentVoiceName}</span>
        <span className={open ? 'text-slate-800' : 'text-slate-600'}>·</span>
        <span className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${open ? providerBadge.activeCls : providerBadge.cls}`}>
          {providerBadge.label}
        </span>
        <ChevronDown className={`w-3 h-3 transition-transform ${open ? 'rotate-180 text-slate-950' : 'text-slate-400'}`} />
      </button>

      {open && (
        <div
          className={`absolute ${menuPositionClass} w-80 rounded-2xl bg-dark-card border border-slate-600/90 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] ring-1 ring-white/10 p-2.5 z-50 animate-fadeIn space-y-2 select-none`}
        >
          {/* Cabecera estilo Selector de IA */}
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-700/80 px-1.5 pt-0.5">
            <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider flex items-center space-x-1.5">
              <Mic className="w-3.5 h-3.5 text-amber-400" />
              <span>Motor de Voz</span>
            </span>
            <div className="flex items-center space-x-1.5">
              <span className="text-[9px] text-emerald-400 font-mono font-bold">Local · Eleven · Google</span>
              {onOpenVozSettings && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenVozSettings();
                  }}
                  className="p-1 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-slate-800 transition-colors"
                  title="Configurar conectores de voz"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Buscador rápido */}
          <div className="relative px-0.5">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar voz (Bity, Achird, Kore…)"
              className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-light-elevated dark:bg-dark-elevated border border-slate-800 text-[11px] text-slate-100 placeholder-slate-500 outline-none focus:border-amber-400/70"
            />
          </div>

          {/* Lista agrupada por proveedor */}
          <div className="max-h-[min(62vh,440px)] overflow-y-auto pr-0.5 space-y-3 [scrollbar-width:thin]">
            {/* 1. VOICESTUDIO LOCAL (0 TOKENS · RESPALDO AUTOMÁTICO) */}
            <div className="space-y-1">
              <div className="flex items-center justify-between px-1.5 pt-0.5">
                <div className="flex items-center space-x-1.5">
                  <HardDrive className="w-3 h-3 text-emerald-400" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">VoiceStudio</span>
                  {voiceStudioEstado?.respaldoAutomaticoElevenLabs && (
                    <span
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[8.5px] font-bold text-emerald-300"
                      title="Si ElevenLabs falla o se queda sin tokens, TRAMA usa VoiceStudio automáticamente"
                    >
                      <ShieldCheck className="w-2.5 h-2.5" /> Respaldo auto
                    </span>
                  )}
                </div>
                <span className="text-[9px] text-slate-500">
                  {voiceStudioEstado?.ejecutando ? 'Local · 0 tokens' : voiceStudioEstado?.instalado ? 'Detenido' : 'Sin instalar'}
                </span>
              </div>

              {voiceStudioEstado?.ejecutando && vsVisible.length > 0 ? (
                <>
                  {vsVisible.map((v) => {
                    const isSelected = activeMode === 'voicestudio' && (project.voiceStudioVoiceId === v.id || project.vozSeleccionada === v.nombre);
                    const pKey = `vs:${v.id}`;
                    return (
                      <div
                        key={v.id}
                        className={`rounded-xl border transition-all ${
                          isSelected
                            ? 'bg-emerald-500/15 border-emerald-400/80'
                            : 'bg-light-elevated dark:bg-dark-elevated border-slate-800 hover:bg-light-elevated dark:hover:bg-dark-elevated hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between px-2.5 py-1.5 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setProject((prev) => ({
                                ...prev,
                                vozModo: 'voicestudio',
                                vozOrigen: 'voicestudio',
                                vozSeleccionada: v.nombre,
                                voiceStudioVoiceId: v.id
                              }));
                              setOpen(false);
                            }}
                            className="flex-1 text-left min-w-0"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className={`text-xs font-bold truncate ${isSelected ? 'text-emerald-200' : 'text-slate-100'}`}>
                                {v.nombre}
                              </span>
                              {v.esClonada && (
                                <span className="px-1.5 py-0.2 rounded text-[8.5px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                  ★ Clonada
                                </span>
                              )}
                              {v.esDemo && (
                                <span className="px-1.5 py-0.2 rounded text-[8.5px] font-semibold bg-slate-800 text-slate-400">
                                  Demo
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 truncate mt-0.5">
                              {v.idioma} · Apple Silicon · Gratis
                            </p>
                          </button>

                          <div className="flex items-center gap-1 flex-shrink-0">
                            {v.audioUrl && (
                              <button
                                type="button"
                                onClick={(e) => togglePreview(pKey, v.audioUrl, e)}
                                className={`p-1 rounded-lg border transition-colors ${
                                  playingKey === pKey
                                    ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                    : 'bg-dark-card border-slate-700 text-slate-300 hover:text-white'
                                }`}
                                title="Escuchar muestra de voz"
                              >
                                {playingKey === pKey ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                              </button>
                            )}
                            {isSelected && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {vsHidden > 0 && (
                    <button
                      type="button"
                      onClick={() => setExpandedGroups((prev) => ({ ...prev, vs: !prev.vs }))}
                      className="w-full flex items-center justify-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold text-slate-400 hover:text-slate-200"
                    >
                      <ChevronDown className={`w-3 h-3 transition-transform ${expandedGroups.vs ? 'rotate-180' : ''}`} />
                      {expandedGroups.vs ? 'Menos voces' : `Más voces (${vsHidden})`}
                    </button>
                  )}
                </>
              ) : (
                <div className="rounded-xl bg-light-elevated dark:bg-dark-elevated border border-slate-800 px-2.5 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-slate-200">
                      {voiceStudioEstado?.instalado ? 'VoiceStudio está en reposo' : 'VoiceStudio no detectado'}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">
                      {voiceStudioEstado?.instalado ? 'Inícialo en 1 clic para ver tus voces clonadas' : 'Instala o configura su URL en Opciones → Voz'}
                    </p>
                  </div>
                  {voiceStudioEstado?.instalado ? (
                    <button
                      type="button"
                      disabled={startingVs}
                      onClick={handleStartVoiceStudio}
                      className="px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30 text-[10px] font-bold flex items-center gap-1 flex-shrink-0"
                    >
                      {startingVs ? <Loader2 className="w-3 h-3 animate-spin" /> : <Power className="w-3 h-3" />}
                      <span>{startingVs ? 'Iniciando…' : 'Iniciar'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => { setOpen(false); onOpenVozSettings?.(); }}
                      className="px-2 py-1 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 text-[10px] font-bold flex-shrink-0"
                    >
                      Configurar
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 2. ELEVENLABS (CLOUD · v4 CON EMOCIONES INLINE) */}
            <div className="space-y-1">
              <div className="flex items-center justify-between px-1.5 pt-0.5">
                <div className="flex items-center space-x-1.5">
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">ElevenLabs</span>
                </div>
                <span className={`text-[9px] font-mono ${typeof disponiblesEl === 'number' && disponiblesEl < 500 ? 'text-amber-400' : 'text-slate-500'}`}>
                  {elevenEstado?.conectado
                    ? typeof disponiblesEl === 'number'
                      ? `${disponiblesEl.toLocaleString('es')} tokens`
                      : 'Conectado'
                    : 'Sin conectar'}
                </span>
              </div>

              {elevenEstado?.conectado && elVisible.length > 0 ? (
                <>
                  {elVisible.map((v) => {
                    const isSelected = activeMode === 'elevenlabs' && project.elevenLabsVoiceId === v.voiceId;
                    const pKey = `el:${v.voiceId}`;
                    return (
                      <div
                        key={v.voiceId}
                        className={`rounded-xl border transition-all ${
                          isSelected
                            ? 'bg-amber-500/15 border-amber-400/80'
                            : 'bg-light-elevated dark:bg-dark-elevated border-slate-800 hover:bg-light-elevated dark:hover:bg-dark-elevated hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between px-2.5 py-1.5 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setProject((prev) => ({
                                ...prev,
                                vozModo: 'elevenlabs',
                                vozOrigen: 'elevenlabs',
                                vozSeleccionada: v.nombre,
                                elevenLabsVoiceId: v.voiceId,
                                elevenLabsModel: prev.elevenLabsModel || elevenEstado.modeloPorDefecto || 'eleven_v4'
                              }));
                            }}
                            className="flex-1 text-left min-w-0"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className={`text-xs font-bold truncate ${isSelected ? 'text-amber-200' : 'text-slate-100'}`}>
                                {v.nombre}
                              </span>
                              {v.esPersonalizada && (
                                <span className="px-1.5 py-0.2 rounded text-[8.5px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                  ★ Tuya
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 truncate mt-0.5">
                              {v.descripcion || v.grupo || 'Voz ElevenLabs'}
                            </p>
                          </button>

                          <div className="flex items-center gap-1 flex-shrink-0">
                            {v.previewUrl && (
                              <button
                                type="button"
                                onClick={(e) => togglePreview(pKey, v.previewUrl, e)}
                                className={`p-1 rounded-lg border transition-colors ${
                                  playingKey === pKey
                                    ? 'bg-trama-500 text-[#F4F1EC] border-amber-400'
                                    : 'bg-dark-card border-slate-700 text-slate-300 hover:text-white'
                                }`}
                                title="Escuchar muestra de voz"
                              >
                                {playingKey === pKey ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                              </button>
                            )}
                            {isSelected && <Check className="w-3.5 h-3.5 text-amber-400" />}
                          </div>
                        </div>

                        {/* Sub-selector de modelo inline (igual que Capacidad en el Selector de IA) */}
                        {isSelected && (
                          <div className="flex gap-1 px-2 pb-2" role="group" aria-label={`Modelo ElevenLabs para ${v.nombre}`}>
                            {ELEVEN_QUICK_MODELS.map((m) => {
                              const activo = currentElevenModel === m.id;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  title={m.desc}
                                  aria-pressed={activo}
                                  onClick={() => {
                                    setProject((prev) => ({ ...prev, elevenLabsModel: m.id }));
                                    setOpen(false);
                                  }}
                                  className={`flex-1 px-1.5 py-1 rounded-lg text-[9.5px] font-semibold border transition-colors ${
                                    activo
                                      ? 'bg-trama-500 text-[#F4F1EC] border-amber-400'
                                      : 'bg-dark-card border-slate-700 text-slate-300 hover:text-white hover:border-slate-500'
                                  }`}
                                >
                                  {m.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {elHidden > 0 && (
                    <button
                      type="button"
                      onClick={() => setExpandedGroups((prev) => ({ ...prev, el: !prev.el }))}
                      className="w-full flex items-center justify-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold text-slate-400 hover:text-slate-200"
                    >
                      <ChevronDown className={`w-3 h-3 transition-transform ${expandedGroups.el ? 'rotate-180' : ''}`} />
                      {expandedGroups.el ? 'Menos voces' : `Más voces (${elHidden})`}
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => { setOpen(false); onOpenVozSettings?.(); }}
                  className="w-full rounded-xl bg-light-elevated dark:bg-dark-elevated border border-slate-800 hover:border-amber-400/60 px-2.5 py-2 text-left flex items-center justify-between"
                >
                  <div>
                    <p className="text-[11px] font-semibold text-slate-200">Conectar ElevenLabs</p>
                    <p className="text-[10px] text-slate-500">Usa tus voces clonadas con Eleven v4 + emociones</p>
                  </div>
                  <span className="text-[10px] font-bold text-amber-400">Configurar →</span>
                </button>
              )}
            </div>

            {/* 3. GOOGLE AI STUDIO (GRATIS) */}
            <div className="space-y-1">
              <div className="flex items-center justify-between px-1.5 pt-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300">Google AI Studio</span>
                <span className="text-[9px] text-slate-500">
                  {aiStudioConectado ? 'Gratis · Gemini TTS' : 'Requiere cuenta'}
                </span>
              </div>

              {aiVisible.map((v) => {
                const isSelected = activeMode === 'ai-studio' && project.vozSeleccionada === v.nombre;
                return (
                  <button
                    key={v.nombre}
                    type="button"
                    onClick={() => {
                      setProject((prev) => ({
                        ...prev,
                        vozModo: 'ai-studio',
                        vozOrigen: 'ai-studio',
                        vozSeleccionada: v.nombre
                      }));
                      setOpen(false);
                    }}
                    className={`w-full rounded-xl border px-2.5 py-1.5 text-left flex items-center justify-between transition-all ${
                      isSelected
                        ? 'bg-sky-500/15 border-sky-400/80'
                        : 'bg-light-elevated dark:bg-dark-elevated border-slate-800 hover:bg-light-elevated dark:hover:bg-dark-elevated hover:border-slate-600'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-bold ${isSelected ? 'text-sky-200' : 'text-slate-100'}`}>
                          {v.nombre}
                        </span>
                        {v.grupo && (
                          <span className="text-[9px] text-slate-500">{v.grupo}</span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 truncate">{v.descripcion}</p>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-sky-400 flex-shrink-0" />}
                  </button>
                );
              })}

              {aiHidden > 0 && (
                <button
                  type="button"
                  onClick={() => setExpandedGroups((prev) => ({ ...prev, ai: !prev.ai }))}
                  className="w-full flex items-center justify-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold text-slate-400 hover:text-slate-200"
                >
                  <ChevronDown className={`w-3 h-3 transition-transform ${expandedGroups.ai ? 'rotate-180' : ''}`} />
                  {expandedGroups.ai ? 'Menos voces' : `Más voces (${aiHidden})`}
                </button>
              )}
            </div>

            {/* 4. AUDIO PROPIO */}
            <div className="pt-1 border-t border-slate-800/90">
              <button
                type="button"
                onClick={() => {
                  setProject((prev) => ({ ...prev, vozModo: 'custom-upload', vozOrigen: 'custom-upload' }));
                  setOpen(false);
                }}
                className={`w-full rounded-xl border px-2.5 py-1.5 text-left flex items-center justify-between transition-all ${
                  activeMode === 'custom-upload'
                    ? 'bg-slate-700/60 border-slate-500 text-white'
                    : 'bg-light-elevated dark:bg-dark-elevated border-slate-800 text-slate-300 hover:bg-light-elevated dark:hover:bg-dark-elevated'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Upload className="w-3.5 h-3.5 text-slate-400" />
                  <div>
                    <p className="text-xs font-bold">Usar audio propio (.wav / .mp3)</p>
                    <p className="text-[10px] text-slate-500">Sube una locución ya grabada en el panel Voz</p>
                  </div>
                </div>
                {activeMode === 'custom-upload' && <Check className="w-3.5 h-3.5 text-amber-400" />}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
