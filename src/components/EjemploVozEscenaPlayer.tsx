import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, Volume2 } from 'lucide-react';

const API = 'http://localhost:4949';
let audioActivoGlobal: HTMLAudioElement | null = null;

export const toAudioMediaUrl = (url?: string | null): string => {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:') || url.startsWith('data:')) {
    return url;
  }
  return url.startsWith('/') ? `${API}${url}` : `${API}/${url}`;
};

interface EjemploVozEscenaPlayerProps {
  url: string;
  label?: string;
  emocion?: string;
  duracionSeg?: number;
  compact?: boolean;
}

export const EjemploVozEscenaPlayer: React.FC<EjemploVozEscenaPlayerProps> = ({
  url,
  label,
  emocion,
  duracionSeg,
  compact = false
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dur, setDur] = useState<number>(duracionSeg || 0);

  const src = toAudioMediaUrl(url);

  useEffect(() => {
    setPlaying(false);
    setProgress(0);
    if (duracionSeg) setDur(duracionSeg);
  }, [src, duracionSeg]);

  useEffect(() => {
    const el = audioRef.current;
    return () => {
      if (el && audioActivoGlobal === el) audioActivoGlobal = null;
    };
  }, []);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
      return;
    }
    if (audioActivoGlobal && audioActivoGlobal !== el) {
      audioActivoGlobal.pause();
    }
    audioActivoGlobal = el;
    el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  };

  if (!src) return null;

  return (
    <div
      className={`rounded-xl border transition-all ${
        playing
          ? 'bg-amber-500/15 border-amber-400/50'
          : 'bg-slate-900/70 border-slate-800/90 hover:border-amber-500/40'
      } ${compact ? 'px-2.5 py-2 space-y-1.5' : 'px-3 py-2.5 space-y-1.5'}`}
      onClick={(e) => e.stopPropagation()}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="none"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDur(Math.round(d * 10) / 10);
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (el.duration > 0) setProgress(Math.min(100, (el.currentTime / el.duration) * 100));
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
        }}
      />
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={togglePlay}
          title={playing ? 'Pausar ejemplo de voz' : 'Escuchar ejemplo de voz (emoción e intensidad)'}
          className={`flex-shrink-0 rounded-full flex items-center justify-center transition-all active:scale-95 ${
            compact ? 'w-6 h-6' : 'w-7 h-7'
          } ${
            playing
              ? 'bg-amber-400 text-slate-950'
              : 'bg-amber-500/20 hover:bg-amber-500/35 text-amber-300 border border-amber-500/40'
          }`}
        >
          {playing ? <Pause className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} /> : <Play className={`${compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} ml-0.5`} />}
        </button>

        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className={`${compact ? 'text-[11px]' : 'text-xs'} font-semibold text-slate-200 truncate flex items-center gap-1.5 min-w-0`}>
              {!compact && <Volume2 className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />}
              <span className="truncate">{label || 'Ejemplo de voz'}</span>
            </span>
            {dur > 0 && (
              <span className="text-[11px] font-mono tabular-nums text-amber-300/90 flex-shrink-0">
                {dur.toFixed(1)}s
              </span>
            )}
          </div>
          <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-orange-400 transition-all duration-100"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>

      {emocion && (
        <div
          title={`Intensidad: ${emocion}`}
          className={`${compact ? 'text-[11px] leading-snug line-clamp-2' : 'text-[11px] leading-snug pl-9'} text-amber-200/85 font-medium`}
        >
          Intensidad: {emocion}
        </div>
      )}
    </div>
  );
};
