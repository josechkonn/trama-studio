import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { 
  Play, Pause, SkipBack, SkipForward, RotateCcw, Volume2, VolumeX, Repeat, 
  ZoomIn, ZoomOut, Maximize2, Film, Mic, Music, Type, Clapperboard, 
  RefreshCw, Download, Undo2, Redo2, Save, Layers, Sparkles, Check, AlertCircle
} from 'lucide-react';
import { LiveMonitor } from './LiveMonitor';
import { VideoProject, StudioPanelId, VideoMetadata } from '../types';

const API = 'http://localhost:4949';

interface Scene {
  id: string; title: string; text: string; visual: string; duration: number;
  media?: {path: string; type: 'image' | 'video'}; color?: string;
  x?: number; y?: number; scale?: number; textSize?: number; transition?: 'fade' | 'slide' | 'none';
  layout?: 'portada' | 'titular' | 'cifra' | 'lista' | 'cita' | 'palabras' | 'diagrama' | 'medio';
  emphasis?: string[];
  items?: string[];
  stat?: {value: string; label?: string};
  quote?: string;
}

interface RenderResult extends VideoMetadata { videoPath: string; videoUrl: string }

interface Manifest {
  schema: number; projectId: string; revision: number; projectDir: string;
  title: string; format: 'horizontal' | 'vertical'; fps: number; width: number; height: number;
  audio: {path: string; duration: number}; timing: string; scenes: Scene[];
  music?: {path:string;volume:number}; render?: RenderResult;
  theme: {background: string; foreground: string; accent: string}; duration: number; updatedAt: string;
}

interface Draft { scenes: Scene[]; theme: Manifest['theme']; music?: {path:string;volume:number} }

interface Props {
  darkMode: boolean; project: VideoProject;
  selectedModel?: string; reasoningEffort?: string;
  setProject: React.Dispatch<React.SetStateAction<VideoProject>>;
  onNavigateToChat?: () => void; onNavigateToPanel?: (panel: StudioPanelId) => void;
}

// The server always uses the workspace folder chosen in Settings.
const workspace = (): string | undefined => undefined;
const apiPath = (id: string) => `${API}/api/video/projects/${encodeURIComponent(id)}`;
const snapshot = (manifest: Manifest): Draft => structuredClone({scenes: manifest.scenes, theme: manifest.theme, music: manifest.music});

function formatTimecode(seconds: number, fps = 30): string {
  if (isNaN(seconds) || seconds < 0) seconds = 0;
  const totalFrames = Math.floor(seconds * fps);
  const ff = totalFrames % fps;
  const totalSeconds = Math.floor(seconds);
  const ss = totalSeconds % 60;
  const mm = Math.floor((totalSeconds / 60) % 60);
  const hh = Math.floor(totalSeconds / 3600);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}:${String(ff).padStart(2, '0')}`;
}

export function CompositionMonitor(props: Props) {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [history, setHistory] = useState<Draft[]>([]);
  const [future, setFuture] = useState<Draft[]>([]);
  const [dirty, setDirty] = useState(false);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState({stage: '', progress: 0});
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [loop, setLoop] = useState(false);
  const [showFile, setShowFile] = useState(false);
  const [externalChange, setExternalChange] = useState(false);

  // Controles de Timeline estilo DaVinci
  const [zoom, setZoom] = useState(1); // 1 = fit, 2 = 2x, etc.
  const [isScrubbing, setIsScrubbing] = useState(false);
  const timelineTracksRef = useRef<HTMLDivElement>(null);

  const draftKey = () => `trama_video_draft:${workspace() || ''}:${latestProps.current.project.id}`;
  const frame = useRef<HTMLIFrameElement>(null);
  const request = useRef<AbortController | null>(null);
  const renderRequest = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const state = useRef({manifest, dirty, busy, rendering, playing, url});
  state.current = {manifest, dirty, busy, rendering, playing, url};
  const latestProps = useRef(props); latestProps.current = props;

  const send = (message: object) => frame.current?.contentWindow?.postMessage(message, API);
  const selected = draft?.scenes.find(scene => scene.id === selectedId);
  const total = draft?.scenes.reduce((sum, scene) => sum + scene.duration, 0) || duration || 0;
  const fps = manifest?.fps || 30;

  const startOf = useCallback((id: string) => {
    let start = 0;
    for (const scene of draft?.scenes || []) { 
      if (scene.id === id) return start; 
      start += scene.duration; 
    }
    return 0;
  }, [draft?.scenes]);

  const report = (value: unknown) => setError(value instanceof Error ? value.message : String(value));
  const readResponse = async (response: Response) => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Error ${response.status}`);
    return data;
  };

  const withRender = (project: VideoProject, render?: RenderResult): VideoProject => {
    if (!render?.videoPath || !render.videoUrl) return project;
    const videoUrl = new URL(render.videoUrl, API).toString();
    const hojaUrl = render.hojaUrl ? new URL(render.hojaUrl, API).toString() : undefined;
    const current = project.videoRevision == null || (typeof render.revision !== 'number' || render.revision === project.videoRevision);
    return {
      ...project, videoUrl, renderPath: render.videoPath, portadaPath: render.portadaPath,
      hojaPath: render.hojaPath, hojaUrl,
      videoGenerado: true, duracionSegundos: render.duration,
      videoMetadata: {...render, videoUrl, hojaUrl}, etapaActual: current ? 'entrega' : 'video', seccionActiva: 'video',
      etapas: project.etapas.map(stage => stage.fase === 'video' || stage.fase === 'entrega' ? {...stage, completada: current} : stage)
    };
  };

  const persistDraft = (next: Draft) => {
    try { localStorage.setItem(draftKey(), JSON.stringify({revision: manifest?.revision, draft: next})); }
    catch { setError('No se pudo guardar la copia local del borrador.'); }
  };
  const clearDraft = () => { localStorage.removeItem(draftKey()); };

  const accept = (data: {manifest: Manifest; projectDir: string}, restoreDraft = false) => {
    let restored: {revision: number; draft: Draft} | null = null;
    if (restoreDraft) {
      try {
        const value = JSON.parse(localStorage.getItem(draftKey()) || 'null');
        if (value?.draft?.theme && Array.isArray(value.draft.scenes) && value.draft.scenes.length) restored = value;
      } catch { /* Ignorar snapshot local inválido */ }
    }
    setManifest(data.manifest); 
    setDraft(restored?.draft || snapshot(data.manifest)); 
    setDirty(Boolean(restored));
    setHistory([]); 
    setFuture([]); 
    setExternalChange(Boolean(restored && restored.revision !== data.manifest.revision));
    const currentScenes = restored?.draft.scenes || data.manifest.scenes;
    setSelectedId(id => currentScenes.some(s => s.id === id) ? id : currentScenes[0]?.id || '');
    latestProps.current.setProject(p => withRender({...p, videoProjectPath: data.projectDir || data.manifest.projectDir, videoRevision: data.manifest.revision}, data.manifest.render));
  };

  const openPreview = async (folder: string, signal: AbortSignal, token: number) => {
    const data = await readResponse(await fetch(`${API}/api/video/preview`, {
      method: 'POST', headers: {'Content-Type': 'application/json'}, signal,
      body: JSON.stringify({folder, projectId: latestProps.current.project.id}),
    }));
    if (token !== generation.current || signal.aborted) return;
    const nextUrl = new URL(data.url, API); nextUrl.searchParams.set('refresh', String(Date.now()));
    setUrl(nextUrl.toString());
    setShowFile(false); setPlaying(false); setTime(0); setDuration(0);
  };

  const load = async (refresh = false) => {
    const token = generation.current;
    request.current?.abort(); const controller = new AbortController(); request.current = controller;
    if (!refresh) setBusy('Cargando composición…');
    try {
      const suffix = workspace() ? `?workspace=${encodeURIComponent(workspace()!)}` : '';
      const response = await fetch(apiPath(latestProps.current.project.id) + suffix, {signal: controller.signal});
      if (response.status === 404 && !state.current.manifest) return;
      const data = await readResponse(response);
      if (token !== generation.current || controller.signal.aborted) return;
      if (refresh && state.current.manifest?.revision === data.manifest.revision) {
        if (data.manifest.render?.videoPath && latestProps.current.project.renderPath !== data.manifest.render.videoPath) {
          latestProps.current.setProject(p => withRender(p, data.manifest.render));
        }
        return;
      }
      if (refresh && state.current.dirty) { setExternalChange(true); return; }
      accept(data, true);
      await openPreview(data.projectDir || data.manifest.projectDir, controller.signal, token);
    } catch (e) { if (!controller.signal.aborted && token === generation.current) report(e); }
    finally { if (!controller.signal.aborted && token === generation.current) setBusy(''); }
  };

  useEffect(() => {
    generation.current += 1;
    request.current?.abort(); renderRequest.current?.abort();
    setManifest(null); setDraft(null); setHistory([]); setFuture([]); setDirty(false);
    setSelectedId(''); setUrl(''); setError(''); setBusy(''); setRendering(false);
    setTime(0); setDuration(0); setPlaying(false); setExternalChange(false); setShowFile(false);
    void load();
    return () => { generation.current += 1; request.current?.abort(); renderRequest.current?.abort(); };
  }, [props.project.id]);

  useEffect(() => {
    if (props.project.videoProjectPath && !state.current.manifest && !state.current.busy) void load();
  }, [props.project.videoProjectPath]);

  useEffect(() => {
    const poll = () => { if (!document.hidden && !state.current.busy && !state.current.rendering && !state.current.playing) void load(true); };
    const interval = window.setInterval(poll, 15000);
    const visibility = () => { if (document.hidden) send({vivo: 'pausa'}); else poll(); };
    document.addEventListener('visibilitychange', visibility);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', visibility); };
  }, [props.project.id]);

  useEffect(() => {
    let stopped = false;
    let checking = false;
    const check = async () => {
      const current = state.current;
      if (checking || document.hidden || !current.url || current.busy || current.rendering || current.playing) return;
      checking = true;
      try {
        const response = await fetch(new URL('status', current.url));
        if (stopped) return;
        if (response.status === 404) { if (!current.dirty) void load(); return; }
        const data = await readResponse(response);
        if (data.changed) {
          if (state.current.dirty) setExternalChange(true);
          else void load();
        }
      } catch { /* Polling silencioso */ }
      finally { checking = false; }
    };
    const timer = window.setInterval(check, 4000);
    return () => { stopped = true; clearInterval(timer); };
  }, [props.project.id]);

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== API || event.source !== frame.current?.contentWindow) return;
      const m = event.data;
      if (m?.vivo === 'listo') {
        setDuration(m.duracion); send({vivo: 'silencio', si: muted}); send({vivo: 'velocidad', x: rate});
      }
      if (m?.vivo === 'tiempo') { 
        setTime(m.t); 
        setPlaying(m.playing); 
      }
      if (m?.vivo === 'error') { setError(String(m.mensaje)); setPlaying(false); }
      if (m?.vivo === 'tecla') {
        if (m.code === 'Space') send({vivo: playing ? 'pausa' : 'play'});
        if (m.code === 'ArrowLeft' || m.code === 'ArrowRight') send({vivo: 'ir', t: Math.max(0, time + (m.code === 'ArrowLeft' ? -1 : 1))});
      }
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [playing, time, muted, rate]);

  useEffect(() => {
    if (!selected) { send({vivo: 'bucle', si: false}); return; }
    send({vivo: 'bucle', si: loop && !dirty, desde: startOf(selected.id), hasta: startOf(selected.id) + selected.duration});
  }, [selectedId, loop, dirty, total, url, selected, startOf]);

  const change = (next: Draft) => {
    if (!draft) return;
    setHistory(items => [...items.slice(-49), structuredClone(draft)]);
    setFuture([]); setDraft(next); setDirty(true); persistDraft(next);
    send({vivo: 'props', props: {scenes: next.scenes, theme: next.theme, music: next.music}});
  };

  const undo = () => {
    if (!draft || !history.length) return;
    setFuture(items => [structuredClone(draft), ...items]); 
    setDraft(history[history.length - 1]); 
    persistDraft(history[history.length - 1]);
    setHistory(items => items.slice(0, -1)); 
    setDirty(true);
  };

  const redo = () => {
    if (!draft || !future.length) return;
    setHistory(items => [...items, structuredClone(draft)]); 
    setDraft(future[0]); 
    persistDraft(future[0]); 
    setFuture(items => items.slice(1)); 
    setDirty(true);
  };

  const prepare = async (regenerate = false) => {
    if (regenerate && !window.confirm('Se regenerará el montaje de video a partir del guion y la voz actuales. ¿Continuar?')) return;
    const token = generation.current;
    request.current?.abort(); const controller = new AbortController(); request.current = controller;
    setBusy('Generando montaje cinematográfico desde guion y voz…'); setError('');
    try {
      const p = latestProps.current.project;
      const data = await readResponse(await fetch(`${API}/api/video/projects/prepare`, {
        method: 'POST', headers: {'Content-Type': 'application/json'}, signal: controller.signal,
        body: JSON.stringify({
          model: latestProps.current.selectedModel || p.aiModel, effort: latestProps.current.reasoningEffort || p.aiReasoningEffort,
          researchPath: p.researchPath, ideaData: p.ideaData, recursosInvestigacion: p.recursosInvestigacion,
          character: p.guionData?.character, projectId: p.id, title: p.titulo, format: p.formato,
          guionEscenas: p.guionData?.escenas, guionMd: p.guionMd || p.guionData?.textoCompletoMd,
          audioPath: p.archivoVozPropio, style: p.estilo, workspace: workspace(), regenerate
        }),
      }));
      if (token !== generation.current || controller.signal.aborted) return;
      clearDraft(); accept(data); await openPreview(data.projectDir || data.manifest.projectDir, controller.signal, token);
    } catch (e) { if (!controller.signal.aborted && token === generation.current) report(e); }
    finally { if (!controller.signal.aborted && token === generation.current) setBusy(''); }
  };

  const save = async () => {
    if (!manifest || !draft) return;
    const token = generation.current;
    request.current?.abort(); const controller = new AbortController(); request.current = controller;
    setBusy('Guardando composición…'); setError('');
    try {
      const data = await readResponse(await fetch(apiPath(props.project.id), {
        method: 'PUT', headers: {'Content-Type': 'application/json'}, signal: controller.signal,
        body: JSON.stringify({workspace: workspace(), revision: manifest.revision, scenes: draft.scenes, theme: draft.theme, music: draft.music || null}),
      }));
      if (token !== generation.current || controller.signal.aborted) return;
      clearDraft(); accept(data);
      await openPreview(data.projectDir || data.manifest.projectDir, controller.signal, token);
    } catch(e) { if (!controller.signal.aborted && token === generation.current) report(e); }
    finally { if (!controller.signal.aborted && token === generation.current) setBusy(''); }
  };

  const exportVideo = async () => {
    if (!manifest || dirty) return;
    const token = generation.current;
    const controller = new AbortController(); renderRequest.current = controller;
    setRendering(true); setError(''); setProgress({stage: 'Preparando exportación', progress: 0}); send({vivo: 'pausa'});
    let completed = false;
    try {
      const response = await fetch(`${apiPath(props.project.id)}/render`, {
        method: 'POST', headers: {'Content-Type': 'application/json'}, signal: controller.signal, body: JSON.stringify({workspace: workspace()}),
      });
      if (!response.ok) { await readResponse(response); return; }
      if (!response.body) throw new Error('El servidor no envió el progreso de exportación.');
      const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = '';
      const event = (block: string) => {
        const text = block.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
        if (!text || token !== generation.current) return;
        const data = JSON.parse(text);
        const type = data.type || block.split('\n').find(line => line.startsWith('event:'))?.slice(6).trim();
        if (type === 'progress') setProgress({stage: ({bundle: 'Preparando composición 3D', render: 'Renderizando video 3D (GPU ANGLE + multi-core)', master: 'Masterizando sonoridad (-14 LUFS / -1.5 dBTP)', cover: 'Inyectando fotograma de portada', audit: 'Generando hoja de auditoría visual'} as Record<string, string>)[data.stage] || 'Exportando video', progress: Math.min(100, Math.max(0, (Number(data.progress) || 0) * 100))});
        if (type === 'error') throw new Error(data.error || data.message || 'La exportación falló.');
        if (type === 'cancelled') throw new Error('Exportación cancelada.');
        if (type === 'done') {
          if (!data.videoPath || !data.videoUrl) throw new Error('La exportación no devolvió un archivo de video.');
          completed = true;
          latestProps.current.setProject(p => withRender({...p, videoRevision: data.revision}, data));
          setProgress({stage: 'Video exportado', progress: 100});
        }
      };
      while (true) {
        const chunk = await reader.read(); if (chunk.done) break;
        buffer += decoder.decode(chunk.value, {stream: true}).replace(/\r\n/g, '\n');
        let boundary;
        while ((boundary = buffer.indexOf('\n\n')) >= 0) { event(buffer.slice(0, boundary)); buffer = buffer.slice(boundary + 2); }
      }
      if (buffer.trim()) event(buffer);
      if (!completed && !controller.signal.aborted) throw new Error('La exportación terminó sin confirmar un archivo de video.');
    } catch(e) { if (!controller.signal.aborted && token === generation.current) report(e); }
    finally { if (token === generation.current) setRendering(false); }
  };

  const cancelRender = async () => {
    const token = generation.current;
    const controller = renderRequest.current;
    try {
      const result = await readResponse(await fetch(`${apiPath(props.project.id)}/cancel`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({workspace: workspace()})}));
      if (token !== generation.current || controller !== renderRequest.current) return;
      if (result.cancelled === true) {
        controller?.abort(); setRendering(false); setProgress({stage: 'Exportación cancelada', progress: 0});
      } else if (state.current.rendering) {
        setProgress(previous => ({...previous, stage: 'Confirmando archivo exportado'}));
      }
    } catch(e) { if (token === generation.current) report(e); }
  };

  useEffect(() => {
    const onTriggerExport = () => {
      if (manifest && !dirty && !rendering && !busy) {
        void exportVideo();
      }
    };
    window.addEventListener('trama_trigger_export', onTriggerExport);
    return () => window.removeEventListener('trama_trigger_export', onTriggerExport);
  }, [manifest, dirty, rendering, busy]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('input, textarea, [contenteditable="true"]')) return;
      
      if (event.code === 'Space') {
        event.preventDefault();
        send({vivo: playing ? 'pausa' : 'play'});
      } else if (event.code === 'ArrowLeft') {
        event.preventDefault();
        const step = event.shiftKey ? 5 : 1;
        const nextTime = Math.max(0, time - step);
        send({vivo: 'ir', t: nextTime});
        setTime(nextTime);
      } else if (event.code === 'ArrowRight') {
        event.preventDefault();
        const step = event.shiftKey ? 5 : 1;
        const nextTime = Math.min(total, time + step);
        send({vivo: 'ir', t: nextTime});
        setTime(nextTime);
      } else if ((event.metaKey || event.ctrlKey) && !event.altKey) {
        const key = event.key.toLowerCase();
        if (key === 's') {
          event.preventDefault();
          if (dirty && !busy && !rendering && !externalChange) void save();
        } else if (key === 'z') {
          event.preventDefault();
          if (!busy && !rendering) event.shiftKey ? redo() : undo();
        }
      }
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [playing, time, total, dirty, busy, rendering, externalChange, draft, history, future]);

  // Manejador de Scrubbing sobre la Línea de Tiempo DaVinci
  const seekToClientX = useCallback((clientX: number) => {
    if (!timelineTracksRef.current || total <= 0) return;
    const rect = timelineTracksRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const ratio = rect.width > 0 ? x / rect.width : 0;
    const targetTime = Math.max(0, Math.min(total, ratio * total));
    send({vivo: 'ir', t: targetTime});
    setTime(targetTime);
  }, [total]);

  const handleTimelineMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || total <= 0) return;
    setIsScrubbing(true);
    seekToClientX(e.clientX);

    const onMouseMove = (moveEvent: MouseEvent) => {
      seekToClientX(moveEvent.clientX);
    };

    const onMouseUp = () => {
      setIsScrubbing(false);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  // Posición porcentual de la aguja / playhead
  const playheadPercent = total > 0 ? Math.min(100, Math.max(0, (time / total) * 100)) : 0;

  // Formato y relación de aspecto
  const isVertical = manifest?.format === 'vertical';

  // Generador de forma de onda estilizada Fairlight para A1
  const waveformBars = useMemo(() => {
    const bars: number[] = [];
    const count = 120;
    for (let i = 0; i < count; i++) {
      const v = Math.abs(Math.sin(i * 0.28) * 0.6 + Math.cos(i * 0.45) * 0.3 + (i % 7 === 0 ? 0.35 : 0.1));
      bars.push(Math.min(1, Math.max(0.12, v)));
    }
    return bars;
  }, []);

  return (
    <div className="flex flex-col h-full w-full bg-light-surface dark:bg-dark-base text-slate-200 select-none overflow-hidden font-sans">
      
      {/* ── BARRA SUPERIOR DE ESTUDIO (Header DaVinci Style) ── */}
      <div className="flex-shrink-0 px-4 py-2 bg-light-surface dark:bg-dark-base border-b border-dark-border flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-6 h-6 rounded bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <Clapperboard className="w-3.5 h-3.5" />
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-100 tracking-wide truncate">
                {manifest?.title || props.project.titulo || 'Secuencia Principal'}
              </span>
              {manifest && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                  {manifest.width}×{manifest.height} · {fps} fps
                </span>
              )}
              {manifest?.timing === 'measured-alignment' && (
                <span className="text-[10px] text-emerald-400 flex items-center gap-1 font-medium bg-emerald-950/40 border border-emerald-800/40 px-1.5 py-0.5 rounded">
                  <Check className="w-2.5 h-2.5" /> Sync Precisa
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Acciones principales de producción */}
        <div className="flex items-center gap-2">
          {manifest && (
            <>
              <button 
                onClick={() => void prepare(true)}
                disabled={!!busy || rendering || !props.project.archivoVozPropio}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-light-elevated dark:bg-dark-elevated border border-light-border dark:border-dark-border hover:bg-light-elevated dark:hover:bg-dark-elevated text-slate-300 text-xs transition-colors disabled:opacity-40"
                title="Actualizar montaje desde el guion y la voz aprobados"
              >
                <RefreshCw className="w-3 h-3 text-slate-400" />
                <span>Actualizar Composición</span>
              </button>

              <div className="h-4 w-px bg-slate-800 mx-0.5" />

              <button 
                onClick={undo} 
                disabled={!!busy || rendering || !history.length}
                className="p-1.5 rounded bg-light-elevated dark:bg-dark-elevated border border-light-border dark:border-dark-border hover:bg-light-elevated dark:hover:bg-dark-elevated text-slate-300 text-xs disabled:opacity-30"
                title="Deshacer (Cmd+Z)"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button 
                onClick={redo} 
                disabled={!!busy || rendering || !future.length}
                className="p-1.5 rounded bg-light-elevated dark:bg-dark-elevated border border-light-border dark:border-dark-border hover:bg-light-elevated dark:hover:bg-dark-elevated text-slate-300 text-xs disabled:opacity-30"
                title="Rehacer (Cmd+Shift+Z)"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>

              {dirty && (
                <button 
                  onClick={save} 
                  disabled={!!busy || rendering || externalChange}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-blue-600/90 hover:bg-blue-600 text-white text-xs font-medium transition-colors shadow-sm disabled:opacity-40"
                  title="Guardar cambios de la composición (Cmd+S)"
                >
                  <Save className="w-3 h-3" />
                  <span>Guardar</span>
                </button>
              )}

              <button 
                onClick={exportVideo}
                disabled={!!busy || rendering || dirty}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black font-semibold text-xs transition-all shadow-md shadow-amber-500/20 disabled:opacity-40 disabled:pointer-events-none"
              >
                <Download className="w-3.5 h-3.5 text-black" />
                <span>Exportar Video</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Alertas y barra de renderizado */}
      {busy && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-1.5 text-xs text-amber-300 flex items-center gap-2">
          <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />
          <span>{busy}</span>
        </div>
      )}
      {error && (
        <div className="bg-red-500/10 border-b border-red-500/20 px-4 py-1.5 text-xs text-red-300 flex items-center justify-between">
          <span className="flex items-center gap-1.5"><AlertCircle className="w-3 h-3 text-red-400" /> {error}</span>
          <button onClick={() => setError('')} className="text-slate-400 hover:text-white text-[10px]">Cerrar</button>
        </div>
      )}
      {(rendering || progress.stage) && (
        <div className="bg-light-surface dark:bg-dark-base border-b border-amber-500/30 px-4 py-2 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-amber-400 font-medium flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              {progress.stage} · {progress.progress.toFixed(0)}%
            </span>
            {rendering && (
              <button onClick={cancelRender} className="px-2 py-0.5 rounded bg-red-950/60 border border-red-800/60 hover:bg-red-900/60 text-red-300 text-[11px]">
                Cancelar Exportación
              </button>
            )}
          </div>
          <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden">
            <div className="bg-gradient-to-r from-amber-500 to-amber-400 h-full transition-all duration-300 ease-out" style={{ width: `${progress.progress}%` }} />
          </div>
        </div>
      )}

      {/* ── CUERPO PRINCIPAL: MONITOR SUPERIOR + LÍNEA DE TIEMPO DAVINCI ── */}
      {!manifest ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-dark-base">
          <div className="max-w-md w-full bg-dark-card border border-dark-border rounded-panel p-6 space-y-4">
            <div className="w-11 h-11 rounded-control bg-trama-500/15 border border-trama-500/30 flex items-center justify-center mx-auto text-trama-400">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#F4F1EC]">Crear Montaje de Video</h3>
              <p className="text-xs text-[#A1A1AA] mt-1">
                Genera la composición cinematográfica y la línea de tiempo a partir del guion estructurado y la voz del proyecto.
              </p>
            </div>
            <button
              onClick={() => void prepare()}
              disabled={!!busy || !props.project.archivoVozPropio}
              className="w-full h-[34px] px-4 rounded-control bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] font-medium text-xs transition-colors disabled:opacity-40 border border-white/10"
            >
              Cargar Composición en Línea de Tiempo
            </button>
            {!props.project.archivoVozPropio && (
              <p className="text-[11px] text-trama-400/90">
                Se requiere tener la locución en la etapa de Voz para armar la línea de tiempo sincronizada.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0">
          
          {/* 1. MONITOR DE VIDEO SUPERIOR (Viewer — The Dark Well Rule) */}
          <div className="flex-1 min-h-[220px] bg-trama-well relative flex items-center justify-center overflow-hidden border-b border-dark-border-subtle">
            {showFile ? (
              <div className="w-full h-full p-2 flex items-center justify-center">
                <LiveMonitor {...props} />
              </div>
            ) : url ? (
              <div className={`relative max-w-full max-h-full flex items-center justify-center p-2 ${isVertical ? 'aspect-[9/16] h-full' : 'aspect-video w-full h-full'}`}>
                <iframe 
                  key={url} 
                  ref={frame} 
                  title="Monitor Cinematográfico de Video" 
                  src={url} 
                  className="w-full h-full rounded-clip border border-dark-border bg-trama-well" 
                  allow="autoplay"
                />
              </div>
            ) : (
              <div className="p-6 text-xs text-slate-400 text-center space-y-2">
                <p>{busy || 'Previsualización cargando…'}</p>
                <button onClick={() => void load()} className="px-3 py-1.5 rounded bg-slate-800 text-slate-200 hover:bg-slate-700 text-xs">
                  Recargar Monitor
                </button>
              </div>
            )}

            {/* Alternancia Composición / Video Exportado */}
            {props.project.videoUrl && (
              <div className="absolute top-3 right-3 z-10">
                <button
                  onClick={() => { send({vivo: 'pausa'}); setShowFile(!showFile); }}
                  className="px-2.5 py-1 rounded-md bg-light-elevated dark:bg-dark-elevated border border-slate-700 hover:border-amber-500/50 text-slate-300 hover:text-white text-[11px] font-medium backdrop-blur-md transition-colors shadow-lg"
                >
                  {showFile ? 'Ver Composición 3D' : 'Ver Video Final Exportado'}
                </button>
              </div>
            )}
          </div>

          {/* 2. BARRA DE TRANSPORTE Y TIMECODE DAVINCI (Transport Bar) */}
          <div className="flex-shrink-0 bg-light-surface dark:bg-dark-base border-b border-light-border dark:border-dark-border px-4 py-2 flex items-center justify-between gap-4 select-none">
            
            {/* Display de Timecode Digital DaVinci */}
            <div className="flex items-center gap-2">
              <div className="bg-light-surface dark:bg-dark-base border border-light-border dark:border-dark-border rounded-md px-3 py-1 font-mono text-sm tracking-widest text-amber-400 shadow-inner flex items-baseline gap-1">
                <span className="font-semibold">{formatTimecode(time, fps)}</span>
                <span className="text-[10px] text-slate-500 tracking-normal">/ {formatTimecode(total, fps)}</span>
              </div>
            </div>

            {/* Controles de Transporte de Precisión NLE */}
            <div className="flex items-center gap-1 bg-light-elevated dark:bg-dark-elevated border border-light-border dark:border-dark-border rounded-lg p-1 shadow-sm">
              <button 
                onClick={() => { send({vivo: 'ir', t: 0}); setTime(0); }}
                className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                title="Saltar al inicio (Home)"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button 
                onClick={() => { const prev = Math.max(0, time - (1 / fps)); send({vivo: 'ir', t: prev}); setTime(prev); }}
                className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                title="Frame anterior (Flecha Izquierda)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button 
                onClick={() => send({vivo: playing ? 'pausa' : 'play'})}
                disabled={!url || total <= 0 || !!busy || rendering}
                className="px-3 py-1.5 rounded bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] font-semibold transition-all shadow-sm flex items-center justify-center disabled:opacity-40"
                title="Reproducir / Pausar (Espacio)"
              >
                {playing ? <Pause className="w-4 h-4 fill-black" /> : <Play className="w-4 h-4 fill-black ml-0.5" />}
              </button>
              <button 
                onClick={() => { const next = Math.min(total, time + (1 / fps)); send({vivo: 'ir', t: next}); setTime(next); }}
                className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                title="Frame siguiente (Flecha Derecha)"
              >
                <RotateCcw className="w-3.5 h-3.5 scale-x-[-1]" />
              </button>
              <button 
                onClick={() => { send({vivo: 'ir', t: Math.max(0, total - 0.05)}); setTime(total); }}
                className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                title="Saltar al final (End)"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
              <div className="w-px h-4 bg-slate-800 mx-1" />
              <button 
                onClick={() => {
                  setLoop(!loop);
                  if (selected) send({vivo: 'bucle', si: !loop, desde: startOf(selected.id), hasta: startOf(selected.id) + selected.duration});
                }}
                className={`p-1.5 rounded transition-colors ${loop ? 'bg-amber-500/20 text-amber-400' : 'hover:bg-slate-800 text-slate-400 hover:text-white'}`}
                title="Repetir en bucle la escena actual"
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Audio, Velocidad y Zoom de Timeline */}
            <div className="flex items-center gap-3">
              <button 
                onClick={() => { setMuted(!muted); send({vivo: 'silencio', si: !muted}); }}
                className={`p-1.5 rounded border border-light-border dark:border-dark-border hover:bg-slate-800 transition-colors ${muted ? 'text-red-400 bg-red-950/20' : 'text-slate-300'}`}
                title={muted ? 'Activar audio' : 'Silenciar'}
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>

              <select 
                aria-label="Velocidad de reproducción" 
                value={rate} 
                onChange={e => { const r = Number(e.target.value); setRate(r); send({vivo: 'velocidad', x: r}); }}
                className="bg-light-elevated dark:bg-dark-elevated border border-light-border dark:border-dark-border rounded px-2 py-1 text-xs text-slate-300 focus:outline-none focus:border-amber-500"
              >
                <option value={0.5}>0.5×</option>
                <option value={1}>1.0×</option>
                <option value={1.5}>1.5×</option>
                <option value={2}>2.0×</option>
              </select>

              <div className="h-4 w-px bg-slate-800" />

              {/* Controles de Escala / Zoom del Timeline */}
              <div className="flex items-center gap-1 bg-light-elevated dark:bg-dark-elevated border border-light-border dark:border-dark-border rounded p-0.5">
                <button 
                  onClick={() => setZoom(z => Math.max(1, z - 0.5))}
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors disabled:opacity-30"
                  disabled={zoom <= 1}
                  title="Reducir zoom de línea de tiempo"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button 
                  onClick={() => setZoom(1)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-medium transition-colors ${zoom === 1 ? 'bg-amber-500/20 text-amber-400' : 'text-slate-400 hover:text-white'}`}
                  title="Ajustar secuencia a la pantalla (Fit)"
                >
                  FIT
                </button>
                <button 
                  onClick={() => setZoom(z => Math.min(4, z + 0.5))}
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors disabled:opacity-30"
                  disabled={zoom >= 4}
                  title="Aumentar zoom de línea de tiempo"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* 3. LÍNEA DE TIEMPO MULTIPISTA DAVINCI (Multitrack Timeline) */}
          <div className="h-64 sm:h-72 flex flex-col bg-light-surface dark:bg-dark-base border-t border-light-border dark:border-dark-border select-none">
            
            {/* Barra superior de herramientas de edición del Timeline */}
            <div className="h-7 bg-light-surface dark:bg-dark-base border-b border-dark-border px-3 flex items-center justify-between text-[11px] text-slate-400">
              <div className="flex items-center gap-3">
                <span className="font-semibold text-slate-300 uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                  <Layers className="w-3 h-3 text-amber-500" /> Línea de Tiempo
                </span>
                <span className="text-slate-600">|</span>
                <span>{draft?.scenes.length || 0} cortes de montaje</span>
                {selected && (
                  <>
                    <span className="text-slate-600">|</span>
                    <span className="text-amber-400 truncate max-w-xs">
                      Seleccionado: {selected.title || 'Escena'} ({selected.duration.toFixed(1)}s)
                    </span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono">
                <span>V2: TÍTULOS</span>
                <span>•</span>
                <span>V1: VIDEO</span>
                <span>•</span>
                <span>A1: VOZ</span>
                {draft?.music?.path && (
                  <>
                    <span>•</span>
                    <span className="text-cyan-400">A2: MÚSICA</span>
                  </>
                )}
              </div>
            </div>

            {/* Área scrolleable: Cabeceras de pistas a la izquierda + Pistas horizontales a la derecha */}
            <div className="flex-1 flex overflow-hidden">
              
              {/* Cabeceras de Pistas (Track Headers fixed ~100px) */}
              <div className="w-24 sm:w-28 flex-shrink-0 bg-light-surface dark:bg-dark-base border-r border-dark-border flex flex-col text-[11px] font-mono z-20">
                {/* Espacio para la regla de tiempo */}
                <div className="h-6 border-b border-dark-border bg-light-surface dark:bg-dark-base flex items-center justify-center text-[10px] text-slate-500 font-semibold">
                  TC
                </div>

                {/* Cabecera Pista V2 (Titles & Graphics) */}
                <div className="h-10 border-b border-dark-border px-2 flex items-center justify-between bg-light-surface dark:bg-dark-base text-purple-300">
                  <span className="font-bold flex items-center gap-1">
                    <Type className="w-3 h-3 text-purple-400" /> V2
                  </span>
                  <span className="text-[9px] text-slate-500">TITLES</span>
                </div>

                {/* Cabecera Pista V1 (Video / Composición 3D) */}
                <div className="h-14 border-b border-dark-border px-2 flex items-center justify-between bg-dark-base text-blue-300">
                  <span className="font-bold flex items-center gap-1">
                    <Film className="w-3 h-3 text-blue-400" /> V1
                  </span>
                  <span className="text-[9px] text-slate-500">VIDEO</span>
                </div>

                {/* Cabecera Pista A1 (Locución / Fairlight) */}
                <div className="h-12 border-b border-dark-border px-2 flex items-center justify-between bg-light-surface dark:bg-dark-base text-emerald-300">
                  <span className="font-bold flex items-center gap-1">
                    <Mic className="w-3 h-3 text-emerald-400" /> A1
                  </span>
                  <span className="text-[9px] text-slate-500">VOZ</span>
                </div>

                {/* Cabecera Pista A2 (Música de Fondo) */}
                <div className="h-10 border-b border-dark-border px-2 flex items-center justify-between bg-light-surface dark:bg-dark-base text-cyan-300">
                  <span className="font-bold flex items-center gap-1">
                    <Music className="w-3 h-3 text-cyan-400" /> A2
                  </span>
                  <span className="text-[9px] text-slate-500">MÚSICA</span>
                </div>
              </div>

              {/* Área del Timeline de Pistas (Scrolleable Horizontalmente) */}
              <div 
                ref={timelineTracksRef}
                onMouseDown={handleTimelineMouseDown}
                className="flex-1 relative overflow-x-auto overflow-y-hidden bg-light-surface dark:bg-dark-base cursor-crosshair select-none"
              >
                {/* Contenedor con ancho proporcional al Zoom */}
                <div 
                  className="h-full relative min-w-full"
                  style={{ width: `${zoom * 100}%` }}
                >
                  
                  {/* REGLA DE TIEMPO (Time Ruler) */}
                  <div className="h-6 bg-light-surface dark:bg-dark-base border-b border-dark-border relative flex items-end">
                    {Array.from({ length: Math.ceil(total / (zoom >= 2 ? 1 : zoom >= 1.5 ? 2 : 5)) + 1 }).map((_, i) => {
                      const step = zoom >= 2 ? 1 : zoom >= 1.5 ? 2 : 5;
                      const s = i * step;
                      if (s > total && i > 0) return null;
                      const leftPercent = total > 0 ? (s / total) * 100 : 0;
                      return (
                        <div 
                          key={s} 
                          className="absolute bottom-0 flex flex-col items-start pointer-events-none"
                          style={{ left: `${leftPercent}%` }}
                        >
                          <span className="text-[9px] font-mono text-slate-500 pl-1 -translate-y-1">
                            {formatTimecode(s, fps).slice(3, 8)}
                          </span>
                          <div className="w-px h-2.5 bg-slate-700" />
                        </div>
                      );
                    })}
                  </div>

                  {/* PISTA V2: Títulos, Overlays y Motion Graphics */}
                  <div className="h-10 border-b border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-base relative flex items-center px-0.5">
                    {draft?.scenes.map((scene) => {
                      const sceneStart = startOf(scene.id);
                      const leftPercent = total > 0 ? (sceneStart / total) * 100 : 0;
                      const widthPercent = total > 0 ? (scene.duration / total) * 100 : 0;
                      const isPortada = scene.layout === 'portada';
                      const isCifra = scene.layout === 'cifra';
                      const isCita = scene.layout === 'cita';
                      const hasGraphic = isPortada || isCifra || isCita || scene.emphasis?.length || scene.items?.length;

                      if (!hasGraphic) return null;

                      return (
                        <div
                          key={`v2-${scene.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedId(scene.id);
                            send({vivo: 'ir', t: sceneStart});
                            setTime(sceneStart);
                          }}
                          style={{ left: `${leftPercent}%`, width: `${widthPercent}%` }}
                          className={`absolute top-1 bottom-1 rounded px-2 flex items-center gap-1.5 overflow-hidden transition-all cursor-pointer ${
                            selectedId === scene.id 
                              ? 'bg-purple-600/60 border border-purple-400 shadow-sm shadow-purple-500/30' 
                              : 'bg-purple-950/60 border border-purple-800/60 hover:bg-purple-900/60'
                          }`}
                        >
                          <Type className="w-2.5 h-2.5 text-purple-300 flex-shrink-0" />
                          <span className="text-[10px] font-medium text-purple-100 truncate">
                            {isPortada ? 'Portada' : isCifra ? `Cifra: ${scene.stat?.value || ''}` : isCita ? 'Cita' : 'Gráfico'}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* PISTA V1: Clips de Video / 3D Continuos DaVinci */}
                  <div className="h-14 border-b border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-base relative flex items-center px-0.5">
                    {draft?.scenes.map((scene, index) => {
                      const sceneStart = startOf(scene.id);
                      const leftPercent = total > 0 ? (sceneStart / total) * 100 : 0;
                      const widthPercent = total > 0 ? (scene.duration / total) * 100 : 0;
                      const isSelected = selectedId === scene.id;

                      return (
                        <div
                          key={`v1-${scene.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedId(scene.id);
                            send({vivo: 'ir', t: sceneStart});
                            setTime(sceneStart);
                          }}
                          style={{ left: `${leftPercent}%`, width: `${widthPercent}%` }}
                          className={`absolute top-1 bottom-1 rounded border overflow-hidden flex flex-col justify-between p-1.5 transition-all cursor-pointer ${
                            isSelected 
                              ? 'bg-blue-600/40 border-amber-400 shadow-md shadow-blue-900/50 z-10' 
                              : 'bg-blue-950/40 border-blue-900/60 hover:bg-blue-900/40'
                          }`}
                        >
                          {/* Barra superior de corte */}
                          <div className="flex items-center justify-between text-[10px] leading-none">
                            <span className="font-semibold text-blue-200 truncate flex items-center gap-1">
                              <span className="text-[9px] text-blue-400 font-mono">[{String(index + 1).padStart(2, '0')}]</span>
                              {scene.title || `Corte ${index + 1}`}
                            </span>
                            <span className="text-[9px] text-blue-300 font-mono pl-1 flex-shrink-0">
                              {scene.duration.toFixed(1)}s
                            </span>
                          </div>

                          {/* Resumen del clip o layout */}
                          <div className="flex items-center gap-1 text-[9px] text-slate-400 truncate opacity-80">
                            <Film className="w-2.5 h-2.5 text-blue-400 flex-shrink-0" />
                            <span className="truncate">{scene.text || scene.visual || 'Composición 3D'}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* PISTA A1: Locución Principal / Voz Fairlight */}
                  <div className="h-12 border-b border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-base relative flex items-center px-0.5">
                    <div 
                      className="absolute inset-x-0.5 top-1 bottom-1 rounded bg-emerald-950/40 border border-emerald-800/50 overflow-hidden flex flex-col justify-between p-1.5"
                    >
                      <div className="flex items-center justify-between text-[10px] text-emerald-300">
                        <span className="font-semibold flex items-center gap-1.5">
                          <Mic className="w-3 h-3 text-emerald-400" /> Locución Principal (Audio Masterizado)
                        </span>
                        <span className="font-mono text-[9px] text-emerald-400">{total.toFixed(1)} s</span>
                      </div>

                      {/* Simulación visual de waveform Fairlight */}
                      <div className="h-3 flex items-center gap-0.5 w-full opacity-60 overflow-hidden">
                        {waveformBars.map((h, idx) => (
                          <div 
                            key={idx} 
                            className="flex-1 bg-emerald-400/80 rounded-full" 
                            style={{ height: `${Math.max(15, h * 100)}%` }} 
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* PISTA A2: Música de Fondo */}
                  <div className="h-10 border-b border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-base relative flex items-center px-0.5">
                    {draft?.music?.path ? (
                      <div className="absolute inset-x-0.5 top-1 bottom-1 rounded bg-cyan-950/40 border border-cyan-800/50 px-2 flex items-center justify-between text-cyan-200">
                        <span className="text-[10px] font-medium flex items-center gap-1.5 truncate">
                          <Music className="w-3 h-3 text-cyan-400 flex-shrink-0" />
                          <span className="truncate">{draft.music.path.split(/[\\/]/).pop()}</span>
                        </span>
                        <span className="text-[9px] font-mono text-cyan-400 flex-shrink-0">
                          Vol: {Math.round((draft.music.volume ?? 0.15) * 100)}%
                        </span>
                      </div>
                    ) : (
                      <div className="w-full text-center text-[10px] text-slate-600 italic">
                        Sin pista de música de fondo
                      </div>
                    )}
                  </div>

                  {/* AGUJA PLAYHEAD INTERACTIVA DAVINCI (Cursor rojo/ámbar) */}
                  <div 
                    className="absolute top-0 bottom-0 pointer-events-none z-30 transition-all duration-75 ease-linear flex flex-col items-center"
                    style={{ left: `${playheadPercent}%` }}
                  >
                    {/* Cabeza del playhead (Cabezal DaVinci) */}
                    <div className="w-3.5 h-3.5 -mt-0.5 bg-amber-500 rounded-b-sm rotate-45 transform origin-center shadow-lg shadow-amber-500/50" />
                    {/* Línea láser vertical que cruza todas las pistas */}
                    <div className="w-px flex-1 bg-gradient-to-b from-amber-400 via-amber-500 to-amber-600 shadow-[0_0_6px_rgba(245,158,11,0.8)]" />
                  </div>

                </div>
              </div>

            </div>
          </div>

        </div>
      )}

    </div>
  );
}
