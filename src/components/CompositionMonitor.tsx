import React, { useEffect, useRef, useState } from 'react';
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
  setProject: React.Dispatch<React.SetStateAction<VideoProject>>;
  onNavigateToChat?: () => void; onNavigateToPanel?: (panel: StudioPanelId) => void;
}
const button = 'rounded-lg bg-slate-800 px-3 py-2 text-xs hover:bg-slate-700 disabled:opacity-40 disabled:cursor-default';
const input = 'w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-xs text-slate-200';
const workspace = () => localStorage.getItem('focal_workspace_path') || undefined;
const apiPath = (id: string) => `${API}/api/video/projects/${encodeURIComponent(id)}`;
const snapshot = (manifest: Manifest): Draft => structuredClone({scenes: manifest.scenes, theme: manifest.theme,music:manifest.music});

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
  const [mediaKind, setMediaKind] = useState<'image' | 'video'>('image');
  const draftKey = () => `focal_video_draft:${workspace() || ''}:${latestProps.current.project.id}`;
  const nativeMedia = (window as any).focalNative?.selectMedia as undefined | ((kind:'image'|'video'|'audio')=>Promise<string|null>);
  const frame = useRef<HTMLIFrameElement>(null);
  const request = useRef<AbortController | null>(null);
  const renderRequest = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const state = useRef({manifest, dirty, busy, rendering, playing, url});
  state.current = {manifest, dirty, busy, rendering, playing, url};
  const latestProps = useRef(props); latestProps.current = props;
  const send = (message: object) => frame.current?.contentWindow?.postMessage(message, API);
  const selected = draft?.scenes.find(scene => scene.id === selectedId);
  const total = draft?.scenes.reduce((sum, scene) => sum + scene.duration, 0) || 0;
  const startOf = (id: string) => {
    let start = 0;
    for (const scene of draft?.scenes || []) { if (scene.id === id) return start; start += scene.duration; }
    return 0;
  };
  const report = (value: unknown) => setError(value instanceof Error ? value.message : String(value));
  const readResponse = async (response: Response) => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Error ${response.status}`);
    return data;
  };
  const withRender = (project: VideoProject, render?: RenderResult): VideoProject => {
    if (!render?.videoPath || !render.videoUrl) return project;
    const videoUrl = new URL(render.videoUrl, API).toString();
    const current = project.videoRevision == null || render.revision === project.videoRevision;
    return {...project, videoUrl, renderPath:render.videoPath, portadaPath:render.portadaPath,
      videoGenerado:true, duracionSegundos:render.duration,
      videoMetadata:{...render,videoUrl}, etapaActual:current?'entrega':'video',seccionActiva:'video',
      etapas:project.etapas.map(stage=>stage.fase==='video' || stage.fase==='entrega'?{...stage,completada:current}:stage)};
  };
  const persistDraft = (next: Draft) => {
    try { localStorage.setItem(draftKey(),JSON.stringify({revision:manifest?.revision,draft:next})); }
    catch { setError('No se pudo guardar la copia local del borrador. Guarda los cambios antes de salir.'); }
  };
  const clearDraft = () => { localStorage.removeItem(draftKey()); };
  const accept = (data: {manifest: Manifest; projectDir: string}, restoreDraft = false) => {
    let restored: {revision:number;draft:Draft} | null = null;
    if (restoreDraft) {
      try {
        const value=JSON.parse(localStorage.getItem(draftKey()) || 'null');
        if (value?.draft?.theme && Array.isArray(value.draft.scenes) && value.draft.scenes.length) restored=value;
      } catch { /* Ignore an invalid local snapshot; preserve the actual project. */ }
    }
    setManifest(data.manifest); setDraft(restored?.draft || snapshot(data.manifest)); setDirty(Boolean(restored));
    setHistory([]); setFuture([]); setExternalChange(Boolean(restored && restored.revision !== data.manifest.revision));
    const currentScenes=restored?.draft.scenes || data.manifest.scenes;
    setSelectedId(id => currentScenes.some(s => s.id === id) ? id : currentScenes[0]?.id || '');
    latestProps.current.setProject(p => withRender({...p, videoProjectPath: data.projectDir || data.manifest.projectDir,videoRevision:data.manifest.revision},data.manifest.render));
  };
  const openPreview = async (folder: string, signal: AbortSignal, token: number) => {
    const data = await readResponse(await fetch(`${API}/api/video/preview`, {
      method:'POST', headers:{'Content-Type':'application/json'}, signal,
      body:JSON.stringify({folder, projectId:latestProps.current.project.id}),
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
      const response = await fetch(apiPath(latestProps.current.project.id) + suffix, {signal:controller.signal});
      if (response.status === 404 && !state.current.manifest) return;
      const data = await readResponse(response);
      if (token !== generation.current || controller.signal.aborted) return;
      if (refresh && state.current.manifest?.revision === data.manifest.revision) {
        if (data.manifest.render?.videoPath && latestProps.current.project.renderPath !== data.manifest.render.videoPath) {
          latestProps.current.setProject(p=>withRender(p,data.manifest.render));
        }
        return;
      }
      if (refresh && state.current.dirty) { setExternalChange(true); return; }
      accept(data,true);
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
    const visibility = () => { if (document.hidden) send({vivo:'pausa'}); else poll(); };
    document.addEventListener('visibilitychange', visibility);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', visibility); };
  }, [props.project.id]);

  useEffect(() => {
    let stopped = false;
    let checking = false;
    const check = async () => {
      const current = state.current;
      if (checking || document.hidden || !current.url || current.busy || current.rendering || current.playing) return;
      checking=true;
      try {
        const response = await fetch(new URL('status', current.url));
        if (stopped) return;
        if (response.status === 404) { if (!current.dirty) void load(); return; }
        const data = await readResponse(response);
        if (data.changed) {
          if (state.current.dirty) setExternalChange(true);
          else void load();
        }
      } catch { /* The normal project refresh reports a persistent server failure. */ }
      finally { checking=false; }
    };
    const timer = window.setInterval(check,4000);
    return () => { stopped=true; clearInterval(timer); };
  }, [props.project.id]);

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== API || event.source !== frame.current?.contentWindow) return;
      const m = event.data;
      if (m?.vivo === 'listo') {
        setDuration(m.duracion); send({vivo:'silencio', si:muted}); send({vivo:'velocidad', x:rate});
      }
      if (m?.vivo === 'tiempo') { setTime(m.t); setPlaying(m.playing); }
      if (m?.vivo === 'error') { setError(String(m.mensaje)); setPlaying(false); }
      if (m?.vivo === 'tecla') {
        if (m.code === 'Space') send({vivo:playing?'pausa':'play'});
        if (m.code === 'ArrowLeft' || m.code === 'ArrowRight') send({vivo:'ir',t:Math.max(0,time + (m.code === 'ArrowLeft'?-1:1))});
      }
    };
    window.addEventListener('message',receive);
    return () => window.removeEventListener('message',receive);
  }, [playing, time, muted, rate]);

  useEffect(() => {
    if (!selected) { send({vivo:'bucle',si:false}); return; }
    send({vivo:'bucle',si:loop && !dirty,desde:startOf(selected.id),hasta:startOf(selected.id)+selected.duration});
  }, [selectedId, loop, dirty, total, url]);

  const change = (next: Draft) => {
    if (!draft) return;
    setHistory(items => [...items.slice(-49), structuredClone(draft)]);
    setFuture([]); setDraft(next); setDirty(true); persistDraft(next);
    send({vivo:'props', props:{scenes:next.scenes, theme:next.theme, music:next.music}});
  };
  const patchScene = (patch: Partial<Scene>) => {
    if (draft && selected) change({...draft, scenes:draft.scenes.map(s => s.id === selected.id ? {...s,...patch} : s)});
  };
  const undo = () => {
    if (!draft || !history.length) return;
    setFuture(items=>[structuredClone(draft),...items]); setDraft(history[history.length-1]); persistDraft(history[history.length-1]);
    setHistory(items=>items.slice(0,-1)); setDirty(true);
  };
  const redo = () => {
    if (!draft || !future.length) return;
    setHistory(items=>[...items,structuredClone(draft)]); setDraft(future[0]); persistDraft(future[0]); setFuture(items=>items.slice(1)); setDirty(true);
  };
  const prepare = async (regenerate = false) => {
    if (regenerate && !window.confirm('Se reemplazarán las escenas y sus ediciones por el guion y la voz actuales. Los videos ya exportados se conservan. ¿Actualizar la composición?')) return;
    const token = generation.current;
    request.current?.abort(); const controller = new AbortController(); request.current = controller;
    setBusy('Generando composición desde el guion y la voz…'); setError('');
    try {
      const p = latestProps.current.project;
      const data = await readResponse(await fetch(`${API}/api/video/projects/prepare`, {
        method:'POST', headers:{'Content-Type':'application/json'}, signal:controller.signal,
        body:JSON.stringify({projectId:p.id,title:p.titulo,format:p.formato,guionEscenas:p.guionData?.escenas,
          guionMd:p.guionMd || p.guionData?.textoCompletoMd,audioPath:p.archivoVozPropio,style:p.estilo,workspace:workspace(),regenerate}),
      }));
      if (token !== generation.current || controller.signal.aborted) return;
      clearDraft(); accept(data); await openPreview(data.projectDir || data.manifest.projectDir,controller.signal,token);
    } catch (e) { if (!controller.signal.aborted && token === generation.current) report(e); }
    finally { if (!controller.signal.aborted && token === generation.current) setBusy(''); }
  };
  const save = async () => {
    if (!manifest || !draft) return;
    const token = generation.current;
    request.current?.abort(); const controller = new AbortController(); request.current=controller;
    setBusy('Guardando y actualizando la composición…'); setError('');
    try {
      const data = await readResponse(await fetch(apiPath(props.project.id), {
        method:'PUT', headers:{'Content-Type':'application/json'}, signal:controller.signal,
        body:JSON.stringify({workspace:workspace(), revision:manifest.revision, scenes:draft.scenes, theme:draft.theme,music:draft.music || null}),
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
    const controller = new AbortController(); renderRequest.current=controller;
    setRendering(true); setError(''); setProgress({stage:'Preparando exportación',progress:0}); send({vivo:'pausa'});
    let completed = false;
    try {
      const response = await fetch(`${apiPath(props.project.id)}/render`, {
        method:'POST', headers:{'Content-Type':'application/json'}, signal:controller.signal, body:JSON.stringify({workspace:workspace()}),
      });
      if (!response.ok) { await readResponse(response); return; }
      if (!response.body) throw new Error('El servidor no envió el progreso de exportación.');
      const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer='';
      const event = (block: string) => {
        const text = block.split('\n').filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trimStart()).join('\n');
        if (!text || token !== generation.current) return;
        const data = JSON.parse(text);
        const type = data.type || block.split('\n').find(line=>line.startsWith('event:'))?.slice(6).trim();
        if (type === 'progress') setProgress({stage:({bundle:'Preparando composición',render:'Renderizando video',master:'Masterizando sonoridad (-14 LUFS)',cover:'Generando portada'} as Record<string,string>)[data.stage] || 'Exportando video',progress:Math.min(100,Math.max(0,(Number(data.progress)||0)*100))});
        if (type === 'error') throw new Error(data.error || data.message || 'La exportación falló.');
        if (type === 'cancelled') throw new Error('Exportación cancelada.');
        if (type === 'done') {
          if (!data.videoPath || !data.videoUrl) throw new Error('La exportación no devolvió un archivo de video.');
          completed=true;
          latestProps.current.setProject(p=>withRender({...p,videoRevision:data.revision},data));
          setProgress({stage:'Video exportado',progress:100});
        }
      };
      while (true) {
        const chunk = await reader.read(); if (chunk.done) break;
        buffer += decoder.decode(chunk.value,{stream:true}).replace(/\r\n/g,'\n');
        let boundary;
        while ((boundary=buffer.indexOf('\n\n'))>=0) {event(buffer.slice(0,boundary));buffer=buffer.slice(boundary+2);}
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
      const result = await readResponse(await fetch(`${apiPath(props.project.id)}/cancel`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({workspace:workspace()})}));
      if (token !== generation.current || controller !== renderRequest.current) return;
      if (result.cancelled === true) {
        controller?.abort(); setRendering(false); setProgress({stage:'Exportación cancelada',progress:0});
      } else if (state.current.rendering) {
        // Publication may already be in progress. Keep the stream open for its confirmed result.
        setProgress(previous=>({...previous,stage:'Confirmando archivo exportado'}));
      }
    } catch(e) { if (token === generation.current) report(e); }
  };
  const move = (offset: number) => {
    if (!draft || !selected) return;
    const scenes=[...draft.scenes], index=scenes.findIndex(s=>s.id===selected.id), next=index+offset;
    if (next<0 || next>=scenes.length) return;
    [scenes[index],scenes[next]]=[scenes[next],scenes[index]]; change({...draft,scenes});
  };

  const chooseFile = async (kind: 'image'|'video'|'audio') => {
    if (!nativeMedia || !draft) return;
    const token = generation.current;
    try {
      const path = await nativeMedia(kind);
      if (!path || token !== generation.current) return;
      if (kind === 'audio') change({...draft,music:{path,volume:draft.music?.volume ?? 0.15}});
      else patchScene({media:{path,type:kind}});
    } catch (e) { if(token===generation.current) report(e); }
  };
  useEffect(() => { setMediaKind(selected?.media?.type || 'image'); }, [selectedId, selected?.media?.type]);
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const key=event.key.toLowerCase();
      if (key === 's') {
        event.preventDefault();
        if (dirty && !busy && !rendering && !externalChange) void save();
      } else if (key === 'z') {
        const target=event.target;
        if (target instanceof HTMLElement && target.closest('input, textarea, [contenteditable="true"]')) return;
        event.preventDefault();
        if (!busy && !rendering) event.shiftKey ? redo() : undo();
      }
    };
    const leaving = (event: BeforeUnloadEvent) => {
      if (!state.current.dirty) return;
      event.preventDefault(); event.returnValue='';
    };
    window.addEventListener('keydown',keydown); window.addEventListener('beforeunload',leaving);
    return () => {window.removeEventListener('keydown',keydown);window.removeEventListener('beforeunload',leaving);};
  }, [dirty,busy,rendering,externalChange,draft,history,future]);

  return <div className="flex flex-col h-full min-h-0 bg-[#070A12] text-slate-200">
    <div className="p-3 border-b border-slate-800 space-y-2">
      <div className="flex items-center flex-wrap gap-2">
        <span className="font-semibold text-sm mr-auto">Editor de video</span>
        {manifest && <><button className={button} disabled={!!busy || rendering || !props.project.archivoVozPropio} onClick={()=>void prepare(true)}>Actualizar desde guion y voz</button><button className={button} disabled={!!busy || rendering || !history.length} onClick={undo}>Deshacer</button><button className={button} disabled={!!busy || rendering || !future.length} onClick={redo}>Rehacer</button>
          <button className={button} disabled={!!busy || rendering || !dirty || externalChange} onClick={save}>Guardar cambios</button>
          <button className="rounded-lg bg-amber-500 text-black px-3 py-2 text-xs disabled:opacity-40" disabled={!!busy || rendering || dirty} onClick={exportVideo}>Exportar video</button></>}
      </div>
      {busy && <p role="status" className="text-xs text-amber-300">{busy}</p>}
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
      {dirty && <p className="text-xs text-amber-300">Hay cambios sin guardar. Se conserva un borrador local. Guarda para actualizar la previsualización y exportar.</p>}
      {externalChange && <div className="text-xs text-amber-300 flex items-center gap-2">La composición cambió en disco. Tus cambios locales siguen aquí.<button className={button} disabled={!!busy} onClick={()=>{clearDraft();void load();}}>Descartar cambios locales y recargar</button></div>}
      {rendering || progress.stage ? <div className="space-y-1"><div className="flex items-center gap-2 text-xs"><span className="mr-auto">{progress.stage} · {progress.progress.toFixed(0)}%</span>{rendering && <button className={button} onClick={cancelRender}>Cancelar exportación</button>}</div><progress value={progress.progress} max={100} className="w-full h-1 accent-amber-500" /></div>:null}
    </div>

    {!manifest ? <div className="flex-1 min-h-0 flex flex-col"><div className="p-4 border-b border-slate-800 space-y-3"><p className="text-sm">Crea el montaje a partir del guion y la locución de este proyecto.</p><p className="text-xs text-slate-400">Podrás editar escenas, textos, duración, colores y medios antes de exportar.</p><button className="rounded-xl bg-amber-500 text-black px-4 py-2 text-sm disabled:opacity-40" disabled={!!busy || !props.project.archivoVozPropio || !(props.project.guionData?.escenas.length || props.project.guionMd || props.project.guionData?.textoCompletoMd)} onClick={()=>void prepare()}>Crear composición del proyecto</button>{!props.project.archivoVozPropio && <p className="text-xs text-slate-400">Primero genera o sube la locución en Voz.</p>}</div><LiveMonitor {...props}/></div>:
      <div className="flex-1 min-h-0 flex flex-col overflow-auto">
        <div className="flex-1 min-h-[260px] relative bg-black">
          {showFile ? <LiveMonitor {...props}/> : url ? <iframe key={url} ref={frame} title="Composición real de video" src={url} className="w-full h-full min-h-[260px] border-0" allow="autoplay"/> : <div className="p-6 text-sm text-slate-400">{busy || 'La previsualización no está disponible.'}<button className={button+' ml-3'} disabled={!!busy} onClick={()=>void load()}>Recargar</button></div>}
        </div>
        <div className="p-3 border-t border-slate-800 space-y-3">
          {!showFile && <div className="flex items-center gap-2 text-xs flex-wrap"><button className={button} disabled={!url || duration<=0 || !!busy || rendering} onClick={()=>send({vivo:playing?'pausa':'play'})}>{playing?'Pausar':'Reproducir'}</button><input aria-label="Posición de la composición" className="flex-1 min-w-16 accent-amber-500" type="range" min="0" max={duration || 0} step="0.033" value={Math.min(time,duration)} onChange={e=>send({vivo:'ir',t:Number(e.target.value)})}/><span>{time.toFixed(1)} / {duration.toFixed(1)} s</span><button className={button} onClick={()=>{setMuted(!muted);send({vivo:'silencio',si:!muted});}}>{muted?'Activar audio':'Silenciar'}</button><select aria-label="Velocidad de reproducción" className={button} value={rate} onChange={e=>{setRate(Number(e.target.value));send({vivo:'velocidad',x:Number(e.target.value)});}}>{[0.5,1,1.5,2].map(n=><option key={n} value={n}>{n}×</option>)}</select></div>}
          {props.project.videoUrl && props.project.videoMetadata?.revision !== manifest.revision && <p className="text-xs text-amber-300">El video exportado corresponde a una revisión anterior. Exporta de nuevo para incluir los cambios.</p>}
          {props.project.videoUrl && <button className={button} onClick={()=>{send({vivo:'pausa'});setShowFile(!showFile);}}>{showFile?'Volver a composición':'Ver video exportado'}</button>}
          <div className="flex items-center gap-2 text-xs text-slate-400"><span>{draft?.scenes.length} escenas · {total.toFixed(1)} s · Revisión {manifest.revision}</span><span className="ml-auto">{manifest.width} × {manifest.height} · {manifest.fps} fps</span></div>
          {manifest.timing === 'proportional-estimate' && <p className="text-[11px] text-slate-500">Tiempos de escena estimados a partir de la duración de la voz; ajusta los cortes escuchando la composición.</p>}
          {manifest.timing === 'measured-alignment' && <p className="text-[11px] text-emerald-400">✓ Sincronización exacta: tiempos de escena medidos con precisión sobre la voz real.</p>}
          <div className="flex gap-1 overflow-x-auto pb-1">{draft?.scenes.map((scene,index)=><button key={scene.id} style={{flexBasis:`${Math.max(70,scene.duration/total*600)}px`}} className={`flex-shrink-0 min-w-20 rounded-lg border px-2 py-2 text-left text-xs ${selectedId===scene.id?'border-amber-500 bg-amber-500/10':'border-slate-700 bg-slate-900'}`} onClick={()=>{setSelectedId(scene.id);if (!dirty) send({vivo:'ir',t:startOf(scene.id)});}}><span className="block truncate max-w-40">{index+1}. {scene.title}</span><span className="text-slate-500">{scene.duration.toFixed(1)} s</span></button>)}</div>
          <div className="flex gap-2"><button className={button} disabled={!!busy || rendering} onClick={()=>{if (!draft)return; const scene:Scene={id:crypto.randomUUID(),title:'Nueva escena',text:'',visual:'',duration:3};change({...draft,scenes:[...draft.scenes,scene]});setSelectedId(scene.id);}}>Añadir escena</button><button className={button} disabled={!selected || !!busy || rendering || draft!.scenes.length<=1} onClick={()=>{if (!draft || !selected)return;const scenes=draft.scenes.filter(s=>s.id!==selected.id);change({...draft,scenes});setSelectedId(scenes[0]?.id || '');}}>Eliminar escena</button><button className={button} disabled={!selected || !!busy || rendering} onClick={()=>move(-1)} aria-label="Mover escena antes">←</button><button className={button} disabled={!selected || !!busy || rendering} onClick={()=>move(1)} aria-label="Mover escena después">→</button></div>
        </div>
        {selected && draft && <fieldset disabled={!!busy || rendering} className="p-4 border-t border-slate-800 space-y-3 disabled:opacity-60">
          <div className="grid grid-cols-2 gap-3"><label className="text-xs space-y-1"><span>Título de escena</span><input className={input} value={selected.title} onChange={e=>patchScene({title:e.target.value})}/></label><label className="text-xs space-y-1"><span>Duración (segundos)</span><input type="number" min={0.1} max={3600} step={0.1} className={input} value={selected.duration} onChange={e=>{const value=Number(e.target.value);if(value>=0.1&&value<=3600)patchScene({duration:value});}}/></label></div>
          <label className="block text-xs space-y-1"><span>Texto de escena</span><textarea className={input} rows={2} value={selected.text} onChange={e=>patchScene({text:e.target.value})}/><span className="text-slate-500 block">Este texto aparece en la composición. Editarlo no vuelve a grabar la locución.</span></label>
          <label className="block text-xs space-y-1"><span>Notas de dirección visual</span><textarea className={input} rows={2} value={selected.visual} onChange={e=>patchScene({visual:e.target.value})}/></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs space-y-1"><span>Maqueta visual</span>
              <select className={input} value={selected.layout || 'titular'} onChange={e=>patchScene({layout: e.target.value as Scene['layout']})}>
                <option value="titular">Titular (título + texto)</option>
                <option value="portada">Portada (título grande de apertura)</option>
                <option value="cifra">Cifra destacada (contador animado)</option>
                <option value="lista">Lista de puntos numerados</option>
                <option value="cita">Cita textual destacada</option>
                <option value="palabras">Palabras clave cinéticas</option>
                <option value="diagrama">Diagrama 3D abstracto</option>
                <option value="medio">Fondo multimedia completo</option>
              </select>
            </label>
            {(selected.layout === 'palabras' || selected.layout === 'diagrama') && (
              <label className="text-xs space-y-1"><span>Palabras clave (separadas por comas)</span>
                <input className={input} placeholder="Energía, Paneles, Luz" value={(selected.emphasis || []).join(', ')} onChange={e=>patchScene({emphasis: e.target.value.split(/,\s*/).map(s=>s.trim()).filter(Boolean)})}/>
              </label>
            )}
            {selected.layout === 'cita' && (
              <label className="text-xs space-y-1"><span>Frase de cita</span>
                <input className={input} placeholder="Frase textual" value={selected.quote || ''} onChange={e=>patchScene({quote: e.target.value})}/>
              </label>
            )}
          </div>
          {selected.layout === 'cifra' && (
            <div className="grid grid-cols-2 gap-3 p-2 bg-slate-900/60 rounded-lg border border-slate-800">
              <label className="text-xs space-y-1"><span>Número o cifra destacada</span><input className={input} placeholder="ej: 99.2%, 10.000, 3×" value={selected.stat?.value || ''} onChange={e=>patchScene({stat: {...selected.stat, value: e.target.value}})}/></label>
              <label className="text-xs space-y-1"><span>Etiqueta descriptiva</span><input className={input} placeholder="Eficiencia energética" value={selected.stat?.label || ''} onChange={e=>patchScene({stat: {...selected.stat, value: selected.stat?.value || '', label: e.target.value}})}/></label>
            </div>
          )}
          {selected.layout === 'lista' && (
            <label className="block text-xs space-y-1 p-2 bg-slate-900/60 rounded-lg border border-slate-800">
              <span>Elementos de lista (uno por línea o separados por comas)</span>
              <textarea className={input} rows={2} placeholder="Punto 1&#10;Punto 2&#10;Punto 3" value={(selected.items || []).join('\n')} onChange={e=>patchScene({items: e.target.value.split(/[\n,]+/).map(s=>s.trim()).filter(Boolean)})}/>
            </label>
          )}
          <label className="block text-xs space-y-1"><span>Imagen o video local (opcional)</span><div className="flex gap-2"><input className={input} placeholder="Ruta absoluta del archivo que quieras usar" value={selected.media?.path || ''} onChange={e=>patchScene({media:e.target.value?{path:e.target.value,type:mediaKind}:undefined})}/><select className={button} aria-label="Tipo de medio" value={mediaKind} onChange={e=>{setMediaKind(e.target.value as 'image'|'video');if(selected.media)patchScene({media:{...selected.media,type:e.target.value as 'image'|'video'}});}}><option value="image">Imagen</option><option value="video">Video</option></select>{nativeMedia && <button type="button" className={button+' whitespace-nowrap'} onClick={()=>void chooseFile(mediaKind)}>Elegir archivo</button>}</div>{selected.media?.path && <span className="block text-slate-400">{selected.media.path.split(/[\\/]/).pop()}</span>}</label>
          <div className="grid grid-cols-2 gap-3"><label className="text-xs space-y-1"><span>Música local (opcional)</span><input className={input} placeholder="Ruta absoluta del archivo de música" value={draft.music?.path || ''} onChange={e=>change({...draft,music:e.target.value?{path:e.target.value,volume:draft.music?.volume ?? 0.15}:undefined})}/>{nativeMedia && <button type="button" className={button} onClick={()=>void chooseFile('audio')}>Elegir archivo</button>}{draft.music?.path && <span className="block text-slate-400">{draft.music.path.split(/[\\/]/).pop()}</span>}</label><label className="text-xs space-y-1"><span>Volumen de música ({Math.round((draft.music?.volume ?? 0.15)*100)}%)</span><input type="range" min="0" max="1" step="0.01" disabled={!draft.music} value={draft.music?.volume ?? 0.15} onChange={e=>{if(draft.music)change({...draft,music:{...draft.music,volume:Number(e.target.value)}});}} className="w-full accent-amber-500"/></label></div>
          <div className="grid grid-cols-3 gap-3">{([
            ['x','Posición X',-1920,1920,1], ['y','Posición Y',-1920,1920,1],
            ['scale','Escala',0.1,4,0.1], ['textSize','Tamaño de texto',16,120,1],
          ] as const).map(([key,label,min,max,step])=><label key={key} className="text-xs space-y-1"><span>{label}</span><input type="number" className={input} min={min} max={max} step={step} value={selected[key] ?? (key==='scale'?1:key==='textSize'?48:0)} onChange={e=>{const value=Number(e.target.value);if(value>=min&&value<=max)patchScene({[key]:value});}}/></label>)}<label className="text-xs space-y-1"><span>Transición</span><select className={input} value={selected.transition || 'fade'} onChange={e=>patchScene({transition:e.target.value as Scene['transition']})}><option value="fade">Fundido</option><option value="slide">Desplazamiento</option><option value="none">Sin transición</option></select></label></div>
          <div className="flex gap-4 flex-wrap">{(['background','foreground','accent'] as const).map(key=><label key={key} className="flex items-center gap-2 text-xs"><span>{key==='background'?'Fondo':key==='foreground'?'Texto':'Acento'}</span><input type="color" value={draft.theme[key]} onChange={e=>change({...draft,theme:{...draft.theme,[key]:e.target.value}})} className="w-8 h-7 bg-transparent"/></label>)}<label className="flex items-center gap-2 text-xs"><span>Color de escena</span><input type="color" value={selected.color || draft.theme.accent} onChange={e=>patchScene({color:e.target.value})} className="w-8 h-7 bg-transparent"/></label><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={loop} onChange={e=>{setLoop(e.target.checked);send({vivo:'bucle',si:e.target.checked,desde:startOf(selected.id),hasta:startOf(selected.id)+selected.duration});}} disabled={dirty}/>Repetir escena</label></div>
        </fieldset>}
      </div>}
  </div>;
}
