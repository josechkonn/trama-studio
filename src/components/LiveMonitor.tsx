import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, Volume2, VolumeX, Film, Mic, MessageSquare } from 'lucide-react';
import { VideoProject, StudioPanelId } from '../types';

interface LiveMonitorProps {
  darkMode: boolean;
  project: VideoProject;
  setProject: React.Dispatch<React.SetStateAction<VideoProject>>;
  onNavigateToChat?: () => void;
  onNavigateToPanel?: (panel: StudioPanelId) => void;
}

/** The monitor reflects playable project files, never a simulated script timeline. */
export const LiveMonitor: React.FC<LiveMonitorProps> = ({
  darkMode, project, onNavigateToChat, onNavigateToPanel,
}) => {
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  const hasVideo = Boolean(project.videoUrl);
  const mediaUrl = project.videoUrl || project.audioLocucionUrl;
  const playable = Boolean(mediaUrl) && !mediaError && duration > 0;

  useEffect(() => {
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    setMediaError(false);
    return () => { mediaRef.current?.pause(); };
  }, [project.id, mediaUrl]);

  const seek = (time: number) => {
    const media = mediaRef.current;
    if (!media || !Number.isFinite(media.duration) || media.duration <= 0) return;
    media.currentTime = Math.max(0, Math.min(time, media.duration));
    setCurrentTime(media.currentTime);
  };
  const togglePlayback = () => {
    const media = mediaRef.current;
    if (!media || !playable) return;
    if (media.paused) void media.play().catch(() => setIsPlaying(false));
    else media.pause();
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('input, textarea, select, button, a, [contenteditable="true"]')) return;
      const media = mediaRef.current;
      if (!playable || !media) return;
      if (event.code === 'Space') {
        event.preventDefault();
        if (media.paused) void media.play().catch(() => setIsPlaying(false));
        else media.pause();
      } else if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
        event.preventDefault();
        media.currentTime = Math.max(0, Math.min(media.duration, media.currentTime + (event.code === 'ArrowLeft' ? -1 : 1)));
        setCurrentTime(media.currentTime);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [playable]);

  const mediaEvents = {
    onLoadedMetadata: (event: React.SyntheticEvent<HTMLMediaElement>) => {
      const value = event.currentTarget.duration;
      setDuration(Number.isFinite(value) ? value : 0);
      setMediaError(false);
    },
    onDurationChange: (event: React.SyntheticEvent<HTMLMediaElement>) => {
      const value = event.currentTarget.duration;
      setDuration(Number.isFinite(value) ? value : 0);
    },
    onTimeUpdate: (event: React.SyntheticEvent<HTMLMediaElement>) => setCurrentTime(event.currentTarget.currentTime),
    onPlay: () => setIsPlaying(true),
    onPause: () => setIsPlaying(false),
    onEnded: () => setIsPlaying(false),
    onError: () => { setMediaError(true); setIsPlaying(false); setDuration(0); },
  };
  const formatTime = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden select-none bg-light-surface dark:bg-dark-base text-slate-200">
      <div className={`px-6 py-3 border-b flex items-center gap-3 ${darkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200 text-slate-800'}`}>
        <Film className="w-4 h-4 text-amber-400 flex-shrink-0" />
        <span className="text-sm font-semibold truncate">{hasVideo ? 'Video del proyecto' : 'Monitor del proyecto'}</span>
        <span className="ml-auto text-xs text-slate-400">{hasVideo ? 'Archivo de video' : project.audioLocucionUrl ? 'Locución disponible' : 'Esperando montaje'}</span>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 bg-light-surface dark:bg-dark-base min-h-0">
        {hasVideo ? (
          <video
            key={`${project.id}:${mediaUrl}`}
            ref={element => { mediaRef.current = element; }}
            src={mediaUrl}
            className="w-full h-full object-contain rounded-xl bg-black"
            muted={isMuted} playsInline preload="metadata" {...mediaEvents}
          />
        ) : (
          <div className="max-w-md text-center space-y-4">
            <Film className="w-12 h-12 mx-auto text-slate-600" />
            <h3 className="text-base font-semibold">El video todavía no está generado</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              {project.audioLocucionUrl
                ? 'La locución está disponible para escuchar. La imagen del video aparecerá cuando el flujo produzca un montaje.'
                : 'El guion describe el video que se va a crear. El monitor mostrará el montaje cuando exista un archivo del proyecto.'}
            </p>
            {project.audioLocucionUrl && (
              <audio
                key={`${project.id}:${mediaUrl}`}
                ref={element => { mediaRef.current = element; }}
                src={mediaUrl} muted={isMuted} preload="metadata" {...mediaEvents}
              />
            )}
            {onNavigateToChat && (
              <button onClick={onNavigateToChat} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950">
                <MessageSquare className="w-4 h-4" /> Abrir Chat del Director
              </button>
            )}
            {!project.audioLocucionUrl && onNavigateToPanel && (
              <button onClick={() => onNavigateToPanel('voz')} className="block mx-auto text-xs text-amber-400 hover:text-amber-300">Revisar locución</button>
            )}
          </div>
        )}
      </div>
      {mediaError && <p role="alert" className="px-6 py-3 text-xs text-red-300 bg-red-500/10">No se pudo cargar el archivo del proyecto. Comprueba que siga disponible antes de reproducirlo.</p>}

      <div className="border-t border-slate-800 bg-slate-900/70 px-6 py-4 space-y-3">
        <div className="flex items-center gap-3">
          <button onClick={togglePlayback} disabled={!playable} aria-label={isPlaying ? 'Pausar' : 'Reproducir'} className="p-2 rounded-xl bg-trama-500 text-[#F4F1EC] disabled:opacity-40">
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button onClick={() => seek(0)} disabled={!playable} aria-label="Volver al inicio" className="p-2 rounded-xl bg-slate-800 disabled:opacity-40"><RotateCcw className="w-4 h-4" /></button>
          <span className="text-xs font-mono">{formatTime(currentTime)} / {formatTime(duration)}</span>
          <button onClick={() => setIsMuted(value => !value)} disabled={!playable} aria-label={isMuted ? 'Activar sonido' : 'Silenciar'} className="ml-auto p-2 rounded-xl bg-slate-800 disabled:opacity-40">
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
        <input type="range" min={0} max={duration || 1} step={0.01} value={Math.min(currentTime, duration)} disabled={!playable} onChange={event => seek(Number(event.target.value))} aria-label="Posición de reproducción" className="w-full accent-amber-500 disabled:opacity-30" />
        <div className="flex items-center gap-2 text-xs text-slate-400">
          {hasVideo ? <Film className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          <span>{mediaUrl ? hasVideo ? 'Video renderizado · Audio integrado en el archivo' : 'Locución del proyecto' : 'Sin medios reproducibles'}</span>
        </div>
      </div>
    </div>
  );
};
