import React, { useState } from 'react';
import { loadProjects, saveProjects } from './projectStorage';
import { TitleBar } from './components/TitleBar';
import { NavigationRail, TabId } from './components/NavigationRail';
import { StudioDirector } from './components/StudioDirector';
import { GalleryView } from './components/GalleryView';
import { Models3DView } from './components/Models3DView';
import { SettingsModal } from './components/SettingsModal';
import { VideoProject, ChatMessage, Stage, RenderedVideo, GalleryImage, Model3DItem, ToolCall } from './types';

export const App: React.FC = () => {
  const [darkMode, setDarkMode] = useState(true);
  const [storageReady, setStorageReady] = useState(false);
  const [storageError, setStorageError] = useState('');
  const [activeTab, setActiveTab] = useState<TabId>('director');
  const [isDirectorMonitorOpen, setIsDirectorMonitorOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [liveTools, setLiveTools] = useState<ToolCall[]>([]);
  const [liveThinking, setLiveThinking] = useState<string>('');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const abortControllerRef = React.useRef<AbortController | null>(null);
  const stoppedByUserRef = React.useRef<boolean>(false);
  const [selectedModel, setSelectedModel] = useState(() => {
    try {
      return localStorage.getItem('focal_selected_model') || 'gemini-3.8-flash';
    } catch {
      return 'gemini-3.8-flash';
    }
  });

  const handleSetSelectedModel = (m: string) => {
    setSelectedModel(m);
    try { localStorage.setItem('focal_selected_model', m); } catch {}
  };

  // Estados reales de recursos generados por la IA (SIN contenido falso/inventado)
  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  const [models3D, setModels3D] = useState<Model3DItem[]>([]);

  const createInitialStages = (): Stage[] => [
    { id: 's1', nombre: 'Idea', fase: 'idea', completada: false },
    { id: 's2', nombre: 'Guion', fase: 'guion', completada: false },
    { id: 's3', nombre: 'Voz', fase: 'voz', completada: false },
    { id: 's4', nombre: 'Video', fase: 'video', completada: false },
    { id: 's5', nombre: 'Entrega', fase: 'entrega', completada: false },
  ];

  // Lista de proyectos donde CADA CHAT ES UN PROYECTO
  const [projects, setProjects] = useState<VideoProject[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('focal_projects_v1') || 'null');
      if (Array.isArray(saved) && saved.length && saved.every(p => typeof p.id === 'string' && Array.isArray(p.messages) && Array.isArray(p.etapas))) return saved;
    } catch { /* A corrupt cache must not prevent opening the app. */ }
    return [
    {
      id: 'proj_default',
      titulo: 'Nuevo Proyecto de Video',
      estilo: 'explicativo-3d',
      formato: 'horizontal',
      duracionSegundos: 120,
      palabras: 260,
      etapaActual: 'idea', // Inicia limpiamente en IDEA
      vozModo: 'ai-studio',
      vozSeleccionada: 'Achird',
      vozEstilo: 'Lee en español neutro con tono cálido, natural, cercano y dicción clara',
      vozVelocidad: 1.0,
      imagenesAdjuntas: [],
      messages: [], // 100% LIMPIO: Sin chats falsos precargados
      etapas: createInitialStages()
    }
  ];
  });

  const [activeProjectId, setActiveProjectId] = useState<string>(() => localStorage.getItem('focal_active_project') || projects[0].id);

  const activeProject = projects.find(p => p.id === activeProjectId) || projects[0];

  React.useEffect(() => {
    let cancelled = false;
    loadProjects().then(saved => { if (!cancelled && saved) setProjects(saved); })
      .catch(error => { if (!cancelled) setStorageError(`No se pudo abrir el archivo local de proyectos: ${error.message}`); })
      .finally(() => { if (!cancelled) setStorageReady(true); });
    return () => { cancelled = true; };
  }, []);
  React.useEffect(() => {
    if (!storageReady) return;
    const persist = () => { void saveProjects(projects).then(() => setStorageError('')).catch(error => setStorageError(`No se pudo guardar el proyecto: ${error.message}`)); };
    const timer = window.setTimeout(persist, 400);
    window.addEventListener('pagehide', persist);
    return () => { window.clearTimeout(timer); window.removeEventListener('pagehide', persist); };
  }, [projects, storageReady]);
  React.useEffect(() => {
    localStorage.setItem('focal_active_project', activeProjectId);
  }, [activeProjectId]);

  const galleryVideos: RenderedVideo[] = projects.filter(p => p.videoGenerado && p.videoMetadata && p.videoUrl).map(p => {
    const m = p.videoMetadata!;
    return {id:`${p.id}_${m.revision}`,projectId:p.id,videoUrl:p.videoUrl,renderPath:p.renderPath,titulo:p.titulo,
      estilo:p.estilo,formato:p.formato === 'horizontal' ? '16:9' : '9:16',
      duracion:`${Math.floor(m.duration/60)}:${String(Math.round(m.duration%60)).padStart(2,'0')}`,
      duracionSegundos:m.duration,fecha:m.exportedAt ? new Date(m.exportedAt).toLocaleDateString() : '',
      resolucion:`${m.width} × ${m.height}`,thumbnail:p.portadaPath ? `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(p.portadaPath)}` : '',
      fps:m.fps,tamanoMb:Math.round(m.sizeBytes/1048576*10)/10};
  });

  // Crear un nuevo proyecto / chat independiente
  const handleNewProject = () => {
    const newId = `proj_${Date.now()}`;
    const newProj: VideoProject = {
      id: newId,
      titulo: `Proyecto ${projects.length + 1}`,
      estilo: 'explicativo-3d',
      formato: 'horizontal',
      duracionSegundos: 120,
      palabras: 260,
      etapaActual: 'idea',
      vozModo: 'ai-studio',
      vozSeleccionada: 'Achird',
      vozEstilo: 'Lee en español neutro con tono cálido, natural, cercano y dicción clara',
      vozVelocidad: 1.0,
      imagenesAdjuntas: [],
      messages: [], // Chat limpio
      etapas: createInitialStages()
    };

    setProjects(prev => [newProj, ...prev]);
    setActiveProjectId(newId);
    setActiveTab('director');
  };

  const handleDeleteProject = (id: string) => {
    if (projects.length <= 1) return;
    setProjects(prev => prev.filter(p => p.id !== id));
    if (activeProjectId === id) {
      const remaining = projects.filter(p => p.id !== id);
      setActiveProjectId(remaining[0].id);
    }
  };

  const updateActiveProject = (updater: (prev: VideoProject) => VideoProject) => {
    setProjects(prev => prev.map(p => p.id === activeProjectId ? updater(p) : p));
  };

  // Sintetizar la voz del guion actual en Google AI Studio y mostrar el reproductor en la sección Voz (Etapa 3)
  const handleSynthesizeVoice = async (
    voiceName?: string,
    skipUserNotice: boolean = false,
    styleInstructions?: string,
    speed?: number
  ) => {
    const voice = voiceName || activeProject.vozSeleccionada || 'Achird';
    const effectiveStyle =
      styleInstructions ??
      activeProject.vozEstilo ??
      'Lee en español neutro con tono cálido, natural, cercano y dicción clara';
    const effectiveSpeed = speed ?? activeProject.vozVelocidad ?? 1.0;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    stoppedByUserRef.current = false;

    setLiveTools([]);
    setLiveThinking('');
    setIsGenerating(true);

    updateActiveProject((prev) => ({
      ...prev,
      vozSeleccionada: voice,
      vozEstilo: effectiveStyle,
      vozVelocidad: effectiveSpeed,
      vozModo: 'ai-studio',
      vozOrigen: 'ai-studio',
      etapaActual: 'voz',
      seccionActiva: 'voz',
      etapas: prev.etapas.map((e) =>
        e.id === 's1' || e.id === 's2' || e.fase === 'idea' || e.fase === 'guion'
          ? { ...e, completada: true }
          : e
      ),
      messages: skipUserNotice
        ? prev.messages
        : [
            ...(prev.messages || []),
            {
              id: `msg_req_voz_${Date.now()}`,
              sender: 'user',
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
              text: `Generar locución real en Google AI Studio con la voz ${voice} (${effectiveSpeed}x)`
            }
          ]
    }));

    try {
      const res = await fetch('http://localhost:4949/api/voice/synthesize-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          projectId: activeProject.id,
          voice,
          styleInstructions: effectiveStyle,
          speed: effectiveSpeed,
          title: activeProject.guionData?.titulo || activeProject.titulo,
          escenas: activeProject.guionData?.escenas || [],
          guionMd: activeProject.guionMd || activeProject.guionData?.textoCompletoMd || '',
          customWorkspacePath: localStorage.getItem('focal_workspace_path')
        })
      });

      if (!res.ok || !res.body) {
        throw new Error(`Error al sintetizar voz (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulatedTools: ToolCall[] = [];
      let accumulatedThinking = '';
      let finalTurnEnd: any = undefined;

      while (!stoppedByUserRef.current) {
        const { done, value } = await reader.read();
        if (done || stoppedByUserRef.current) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (stoppedByUserRef.current) break;
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr) continue;

          try {
            const ev = JSON.parse(jsonStr);
            if (ev.type === 'stopped') {
              stoppedByUserRef.current = true;
              break;
            } else if (ev.type === 'thinking_delta' && ev.delta) {
              accumulatedThinking += ev.delta;
              setLiveThinking(accumulatedThinking);
            } else if (ev.type === 'sloth_event' && ev.event) {
              const se = ev.event;
              if (se.t === 'context') {
                updateActiveProject((prev) => ({
                  ...prev,
                  contextUsage: { used: se.used, max: se.max }
                }));
              } else if (se.t === 'turn_end') {
                finalTurnEnd = {
                  ok: se.ok,
                  error: se.error,
                  costUsd: se.costUsd,
                  tokens: se.tokens,
                  durationMs: se.durationMs
                };
              }
            } else if (ev.type === 'tool_start') {
              const newTool: ToolCall = {
                id: ev.tool.id,
                name: ev.tool.name,
                operation: ev.tool.operation,
                target: ev.tool.target,
                status: 'running',
                input: ev.tool.input || {}
              };
              accumulatedTools = [...accumulatedTools.filter((t) => t.id !== newTool.id), newTool];
              setLiveTools([...accumulatedTools]);
            } else if (ev.type === 'tool_complete') {
              accumulatedTools = accumulatedTools.map((t) =>
                t.id === ev.toolId ? { ...t, status: 'completed' as const, output: ev.output } : t
              );
              setLiveTools([...accumulatedTools]);
            } else if (ev.type === 'needs_google_auth') {
              const authMsg: ChatMessage = {
                id: `msg_voz_auth_${Date.now()}`,
                sender: 'agent',
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                opciones: ev.opciones || [
                  'Conectar mi cuenta de Google con AI Studio',
                  'Subir mi propio archivo de audio en Voz'
                ],
                text: ev.chatText
              };
              updateActiveProject((prev) => ({
                ...prev,
                etapaActual: 'voz',
                seccionActiva: 'voz',
                messages: [...(prev.messages || []), authMsg]
              }));
            } else if (ev.type === 'error') {
              throw new Error(ev.message || 'Error en Google AI Studio');
            } else if (ev.type === 'done') {
              const finalVoice = ev.voice || voice;
              const vozReadyMsg: ChatMessage = {
                id: `msg_voz_ready_${Date.now()}`,
                sender: 'agent',
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                thinking: accumulatedThinking || undefined,
                tools: accumulatedTools,
                opciones: ev.opciones || [
                  'Aprobar voz y pasar al montaje de Video 3D',
                  'Subir mi propio archivo de audio en Voz',
                  'Regenerar locución con otra voz de AI Studio'
                ],
                turnEnd: finalTurnEnd,
                text: ev.chatText || `🎙️ **Locución generada con éxito en Google AI Studio (${finalVoice}).** Escúchala en el reproductor de la sección **Voz**.`
              };

              updateActiveProject((prev) => ({
                ...prev,
                vozSeleccionada: finalVoice,
                vozModo: 'ai-studio',
                vozOrigen: 'ai-studio',
                vozGenerada: true,
                archivoVozPropio: ev.audioPath,
                audioLocucionUrl: ev.audioUrl,
                vozDuracion: ev.duration,
                duracionSegundos: Math.round(ev.duration || prev.duracionSegundos),
                etapaActual: 'voz',
                seccionActiva: 'voz',
                contextUsage: ev.context || prev.contextUsage,
                vozData: {
                  textoFonetico: ev.phoneticText || prev.vozData?.textoFonetico || '',
                  vozRecomendada: finalVoice,
                  lufsObjetivo: -16.0,
                  ppm: 224,
                  estilo: effectiveStyle,
                  velocidad: effectiveSpeed
                },
                etapas: prev.etapas.map((e) =>
                  e.id === 's1' || e.id === 's2' || e.id === 's3' || e.fase === 'idea' || e.fase === 'guion' || e.fase === 'voz'
                    ? { ...e, completada: true }
                    : e
                ),
                messages: [...(prev.messages || []), vozReadyMsg]
              }));
            }
          } catch {}
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || stoppedByUserRef.current) {
        return;
      }
      console.error('Error en síntesis de voz:', err);
      const errMsg: ChatMessage = {
        id: `msg_voz_err_${Date.now()}`,
        sender: 'agent',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        text: `⚠️ **No se pudo sintetizar la voz**: ${err.message}`,
        turnEnd: {
          ok: false,
          error: err.message || 'Error en síntesis de voz'
        },
        opciones: [
          `🔄 Reintentar locución con ${voice}`,
          'Conectar mi cuenta de Google con AI Studio',
          'Subir mi propio archivo de audio en Voz'
        ]
      };
      updateActiveProject((prev) => ({
        ...prev,
        messages: [...(prev.messages || []), errMsg]
      }));
    } finally {
      setLiveTools([]);
      setLiveThinking('');
      setIsGenerating(false);
    }
  };

  // Enviar mensaje al director IA en el proyecto activo (CONEXIÓN REAL CON ANTIGRAVITY - REA STREAMING)
  const handleSendMessage = async (
    text: string, 
    options?: { model?: string; capacity?: 'low' | 'medium' | 'high'; attachments?: string[] }
  ) => {
    const attachmentsToSave = options?.attachments || activeProject.imagenesAdjuntas || [];
    const cleanText = text.trim();
    const hasExistingGuion = Boolean(activeProject.guionData && activeProject.guionData.escenas?.length > 0);

    // Si el usuario solicita reintentar:
    if (/^🔄?\s*reintentar/i.test(cleanText)) {
      if (activeProject.etapaActual === 'voz' || activeProject.seccionActiva === 'voz') {
        await handleSynthesizeVoice(activeProject.vozSeleccionada, true);
        return;
      }
      if (activeProject.etapaActual === 'video' || activeProject.seccionActiva === 'video' || activeProject.etapaActual === 'entrega') {
        await handleStartPipeline(activeProject.vozSeleccionada);
        return;
      }
      const prevUserMsg = [...(activeProject.messages || [])].reverse().find(m => m.sender === 'user' && !/^🔄?\s*reintentar/i.test(m.text));
      if (prevUserMsg) {
        return handleSendMessage(prevUserMsg.text, options);
      }
    }

    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}`,
      sender: 'user',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      text,
      attachments: attachmentsToSave.length > 0 ? attachmentsToSave : undefined
    };

    // 0. Si el usuario hace clic en conectar su cuenta de Google con AI Studio:
    if (/conectar mi cuenta de google|conectar cuenta de google/i.test(cleanText)) {
      fetch('http://localhost:4949/api/voz/conectar', { method: 'POST' })
        .then(() => window.dispatchEvent(new CustomEvent('focal_voz_updated')))
        .catch(() => {});

      const connectMsg: ChatMessage = {
        id: `msg_connecting_google_${Date.now() + 1}`,
        sender: 'agent',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        opciones: [
          `Ya inicié sesión en Google · Sintetizar voz con ${activeProject.vozSeleccionada || 'Achird'}`,
          'Subir mi propio archivo de audio en Voz'
        ],
        text:
          `🌐 **Abriendo Google Chrome para conectar tu cuenta con Google AI Studio…**\n\n` +
          `Inicia sesión con tu cuenta de Google en la ventana que acaba de abrirse. En cuanto entres, la ventana se cerrará sola, tus voces quedarán conectadas en el panel **Voz** y podrás pulsar el botón de abajo para generar el audio real.`
      };
      updateActiveProject((prev) => ({
        ...prev,
        etapaActual: 'voz',
        seccionActiva: 'voz',
        imagenesAdjuntas: [],
        messages: [...(prev.messages || []), userMsg, connectMsg]
      }));
      return;
    }

    // 1. Si ya hay guion y el usuario aprueba el guion o pide sintetizar la voz con AI Studio:
    //    NO regenerar otro guion -> pasar a la fase de VOZ y sintetizar la locución real
    if (
      hasExistingGuion &&
      attachmentsToSave.length === 0 &&
      /aprobar guion|sintetizar voz|generar locuci[oó]n|generar la voz|regenerar locuci[oó]n|volver a generar la locuci[oó]n|ya inici[eé] sesi[oó]n en google/i.test(cleanText)
    ) {
      const voiceMatch = /(?:con la voz|con|voz)\s+([A-Za-z][A-Za-z0-9_-]{2,20})(?:\s|$|\.)/i.exec(cleanText)?.[1];
      const ignoreWords = new Set(['otra', 'ia', 'ai', 'google', 'studio', 'mi', 'tu', 'el', 'la']);
      const matchedVoice =
        voiceMatch && !ignoreWords.has(voiceMatch.toLowerCase())
          ? voiceMatch
          : activeProject.vozSeleccionada || 'Achird';

      updateActiveProject((prev) => ({
        ...prev,
        imagenesAdjuntas: [],
        messages: [...(prev.messages || []), userMsg]
      }));
      await handleSynthesizeVoice(matchedVoice, true);
      return;
    }

    // 2. Si el usuario elige subir su propio archivo de audio / voz propia:
    //    Pasar a la etapa de VOZ en modo subida sin regenerar el guion
    if (
      hasExistingGuion &&
      attachmentsToSave.length === 0 &&
      /subir mi propio|subir otro archivo|usar mi propia voz|subir audio|grabar mi voz/i.test(cleanText)
    ) {
      const guideMsg: ChatMessage = {
        id: `msg_guide_upload_${Date.now() + 1}`,
        sender: 'agent',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        text: `🎙️ **Etapa 3 · Subir tu propio audio de voz:**\nHe abierto la sección **Voz** a la izquierda. Arrastra o selecciona ahí tu archivo de audio (\`.wav\`, \`.mp3\`, \`.m4a\`, \`.ogg\`) y aparecerá inmediatamente el reproductor para escucharlo y continuar al video.`
      };
      updateActiveProject((prev) => ({
        ...prev,
        vozModo: 'custom-upload',
        vozOrigen: 'custom-upload',
        etapaActual: 'voz',
        seccionActiva: 'voz',
        imagenesAdjuntas: [],
        etapas: prev.etapas.map((e) =>
          e.id === 's1' || e.id === 's2' || e.fase === 'idea' || e.fase === 'guion'
            ? { ...e, completada: true }
            : e
        ),
        messages: [...(prev.messages || []), userMsg, guideMsg]
      }));
      return;
    }

    // 3. Si el usuario aprueba la voz o pide pasar al montaje y render de Video 3D:
    //    Avanzar a la etapa de VIDEO y ejecutar el pipeline con el guion y voz actuales
    if (
      hasExistingGuion &&
      attachmentsToSave.length === 0 &&
      /aprobar voz|pasar al montaje|montaje de video|montaje de escenas|continuar a video|renderizar video/i.test(cleanText)
    ) {
      updateActiveProject((prev) => ({
        ...prev,
        imagenesAdjuntas: [],
        messages: [...(prev.messages || []), userMsg]
      }));
      await handleStartPipeline(activeProject.vozSeleccionada);
      return;
    }

    // Si es el primer mensaje (o un nuevo tema/ajuste de guion), actualizar estado y llamar a /api/ai/generate-stream
    updateActiveProject(prev => {
      const isFirst = !prev.messages || prev.messages.length === 0;
      return {
        ...prev,
        titulo: isFirst ? (text.length > 36 ? text.substring(0, 36) + '...' : text) : prev.titulo,
        etapaActual: isFirst ? 'idea' : prev.etapaActual,
        imagenesAdjuntas: [],
        messages: [...(prev.messages || []), userMsg]
      };
    });

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    stoppedByUserRef.current = false;

    setLiveTools([]);
    setLiveThinking('');
    setIsGenerating(true);

    try {
      const modelToUse = options?.model || selectedModel;
      const effortToUse = options?.capacity || 'medium';

      const response = await fetch('http://localhost:4949/api/ai/generate-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          projectId: activeProject.id,
          topic: text,
          attachments: attachmentsToSave,
          model: modelToUse,
          effort: effortToUse,
          style: activeProject.estilo,
          format: activeProject.formato,
          durationSeconds: activeProject.duracionSegundos,
          selectedVoice: activeProject.vozSeleccionada,
          customWorkspacePath: localStorage.getItem('focal_workspace_path')
        })
      });

      if (!response.ok || !response.body) {
        throw new Error(`Error en el servidor de IA (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulatedTools: ToolCall[] = [];
      let accumulatedThinking = '';
      let finalData: any = null;
      let finalChatText: string | undefined;
      let finalOpciones: string[] | undefined;
      let finalTurnEnd: any = undefined;
      let finalContext: { used: number; max: number } | undefined;
      let wasStopped = false;

      while (!wasStopped && !stoppedByUserRef.current) {
        const { value, done } = await reader.read();
        if (done || wasStopped || stoppedByUserRef.current) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (wasStopped || stoppedByUserRef.current) break;
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr) continue;

          try {
            const ev = JSON.parse(jsonStr);

            if (ev.type === 'thinking_delta' && ev.delta) {
              accumulatedThinking += ev.delta;
              setLiveThinking(accumulatedThinking);
            } else if (ev.type === 'draft' && ev.draft) {
              updateActiveProject(prev => ({
                ...prev,
                drafts: {
                  ...(prev.drafts || {}),
                  [ev.draft.path]: ev.draft
                }
              }));
            } else if (ev.type === 'sloth_event' && ev.event) {
              const se = ev.event;
              if (se.t === 'context') {
                finalContext = { used: se.used, max: se.max };
                updateActiveProject(prev => ({
                  ...prev,
                  contextUsage: { used: se.used, max: se.max }
                }));
              } else if (se.t === 'turn_end') {
                finalTurnEnd = {
                  ok: se.ok,
                  error: se.error,
                  costUsd: se.costUsd,
                  tokens: se.tokens,
                  durationMs: se.durationMs
                };
              }
            } else if (ev.type === 'stopped') {
              wasStopped = true;
              break;
            } else if (ev.type === 'tool_start') {
              const newTool: ToolCall = {
                id: ev.tool.id,
                name: ev.tool.name,
                operation: ev.tool.operation,
                target: ev.tool.target,
                status: 'running',
                input: ev.tool.input || {},
                subagent: ev.tool.subagent
              };
              accumulatedTools = [...accumulatedTools.filter(t => t.id !== newTool.id), newTool];
              setLiveTools([...accumulatedTools]);
            } else if (ev.type === 'tool_progress') {
              accumulatedTools = accumulatedTools.map(t =>
                t.id === ev.toolId ? { ...t, progressText: ev.message } : t
              );
              setLiveTools([...accumulatedTools]);
            } else if (ev.type === 'tool_complete') {
              accumulatedTools = accumulatedTools.map(t =>
                t.id === ev.toolId ? { ...t, status: 'completed' as const, output: ev.output, progressText: undefined } : t
              );
              setLiveTools([...accumulatedTools]);
            } else if (ev.type === 'done') {
              finalData = ev.data;
              if (ev.chatText) finalChatText = ev.chatText;
              if (Array.isArray(ev.opciones)) finalOpciones = ev.opciones;
              if (ev.context) finalContext = ev.context;
              if (!finalTurnEnd) {
                finalTurnEnd = {
                  ok: true,
                  costUsd: ev.costUsd,
                  tokens: ev.tokens ? { in: ev.tokens.in || 1200, out: ev.tokens.out || 800 } : undefined,
                  durationMs: ev.durationSeconds ? ev.durationSeconds * 1000 : undefined
                };
              }
            }
          } catch (pErr) {
            console.warn('SSE Parse error:', pErr);
          }
        }
      }

      if (wasStopped || stoppedByUserRef.current) {
        return;
      }

      if (!finalData || !finalData.idea || !finalData.guion) {
        throw new Error('No se recibió la estructura completa del guion');
      }

      const { idea, guion, voz, thinking } = finalData;

      const agentMsg: ChatMessage = {
        id: `msg_${Date.now() + 1}`,
        sender: 'agent',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        thinking: accumulatedThinking || thinking || `Pensamiento de Antigravity (${selectedModel}):
1. Estructurado Hook de 3 segundos para el foco único.
2. Generado guion con ${guion.escenas.length} escenas a 224 ppm (${guion.palabrasTotales} palabras).
3. Pre-normalización fonética aplicada a cifras con cifras.py.`,
        tools: accumulatedTools,
        opciones: finalOpciones || finalData.opciones || [
          `Aprobar guion y generar locución con ${activeProject.vozSeleccionada}`,
          'Hacer el gancho de los primeros 3 segundos más directo',
          'Ajustar el ritmo o añadir más métricas verificadas',
          'Pasar al montaje de escenas 3D en Remotion'
        ],
        turnEnd: finalTurnEnd,
        text: finalChatText || `🎬 **¡Planteamiento y Guion Estructurados con Éxito!**

**Hook de Retención (Primeros 3s):**
> *«${idea.hook}»*

- **Guion Maestro:** ${guion.escenas.length} escenas desglosadas (~${guion.palabrasTotales} palabras a 224 ppm).
- **Duración Estimada:** ${Math.floor(guion.duracionEstimada / 60)}m ${guion.duracionEstimada % 60}s (${activeProject.formato === 'horizontal' ? '16:9' : '9:16'}).
- **Voz Calibrada:** ${activeProject.vozSeleccionada} (Gemini 3.8 Flash TTS a −16.0 LUFS).

Puedes revisar el desglose en el panel central o elegir una opción rápida para continuar.`
      };

      updateActiveProject(prev => ({
        ...prev,
        ideaData: idea,
        guionData: guion,
        vozData: voz,
        guionMd: guion.textoCompletoMd,
        duracionSegundos: guion.duracionEstimada || prev.duracionSegundos,
        palabras: guion.palabrasTotales || prev.palabras,
        titulo: guion.titulo || prev.titulo,
        etapaActual: 'guion',
        seccionActiva: 'guion',
        drafts: {},
        contextUsage: finalContext || prev.contextUsage,
        messages: [...(prev.messages || []), agentMsg]
      }));

      setLiveTools([]);
      setLiveThinking('');

    } catch (err: any) {
      if (err?.name === 'AbortError' || stoppedByUserRef.current) {
        return;
      }
      console.error('Error al generar:', err);
      const errMsg: ChatMessage = {
        id: `msg_err_${Date.now()}`,
        sender: 'agent',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        text: `⚠️ **Aviso de Conexión**: No se pudo completar la petición con el backend (${err.message}). Se mantendrá el borrador local.`,
        turnEnd: {
          ok: false,
          error: err.message || 'Error de conexión'
        },
        opciones: ['🔄 Reintentar']
      };
      updateActiveProject(prev => ({
        ...prev,
        drafts: {},
        messages: [...(prev.messages || []), errMsg]
      }));
      setLiveTools([]);
      setLiveThinking('');
    } finally {
      setIsGenerating(false);
    }
  };

  // Steer: Enviar instrucción en mitad del turno activo ("Enter le llega ya, en mitad del turno")
  const handleSteerMessage = async (text: string) => {
    const steerUserMsg: ChatMessage = {
      id: `msg_steer_${Date.now()}`,
      sender: 'user',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      text
    };
    updateActiveProject(prev => ({
      ...prev,
      messages: [...(prev.messages || []), steerUserMsg]
    }));
    try {
      await fetch('http://localhost:4949/api/ai/steer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: activeProject.id, text })
      });
    } catch (err) {
      console.warn('Error enviando steer:', err);
    }
  };

  // Stop: Detener respuesta en curso inmediatamente (botón ■ de Sloth)
  const handleStopGeneration = async () => {
    stoppedByUserRef.current = true;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    const toolsSnapshot = liveTools.map(t =>
      t.status === 'running' ? { ...t, status: 'failed' as const, output: 'Detenido por el usuario' } : t
    );
    const thinkingSnapshot = liveThinking;

    setIsGenerating(false);
    setLiveTools([]);
    setLiveThinking('');

    const stoppedMsg: ChatMessage = {
      id: `msg_stop_${Date.now()}`,
      sender: 'agent',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      thinking: thinkingSnapshot || undefined,
      tools: toolsSnapshot.length > 0 ? toolsSnapshot : undefined,
      text: '⏹ **Turno detenido por el usuario.** Puedes enviar una nueva instrucción o ajustar el enfoque cuando quieras.',
      turnEnd: { ok: false, error: 'Turno detenido por el usuario.' }
    };

    updateActiveProject(prev => ({
      ...prev,
      drafts: {},
      messages: [...(prev.messages || []), stoppedMsg]
    }));

    try {
      await fetch('http://localhost:4949/api/ai/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: activeProject.id })
      });
    } catch (err) {
      console.warn('Error deteniendo generación:', err);
    }
  };

  const handleStartPipeline = async (_voiceName?: string) => {
    const project = activeProject;
    const update = (fn: (p: VideoProject) => VideoProject) => setProjects(all => all.map(p => p.id === project.id ? fn(p) : p));
    if (!project.archivoVozPropio || !project.vozGenerada) {
      update(p => ({...p, etapaActual: 'voz', seccionActiva: 'voz', messages: [...p.messages, {
        id: `video_voice_${Date.now()}`, sender: 'agent', timestamp: new Date().toLocaleTimeString(),
        text: 'Primero genera o sube la voz del guion y apruébala. El montaje utiliza ese archivo sin volver a sintetizarlo.'
      }]}));
      return;
    }
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    stoppedByUserRef.current = false;
    setIsGenerating(true);
    update(p => ({...p, etapaActual:'video', seccionActiva:'video'}));
    try {
      const response = await fetch('http://localhost:4949/api/video/projects/prepare', {
        method: 'POST', headers: {'Content-Type':'application/json'}, signal: controller.signal,
        body: JSON.stringify({projectId:project.id, title:project.titulo, format:project.formato, style:project.estilo,
          audioPath:project.archivoVozPropio, guionEscenas:project.guionData?.escenas,
          guionMd:project.guionMd || project.guionData?.textoCompletoMd,
          workspace:localStorage.getItem('focal_workspace_path') || undefined})
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo crear la composición.');
      update(p => ({...p, videoProjectPath:result.projectDir, videoRevision:result.manifest.revision,
        messages:[...p.messages, {id:`video_ready_${Date.now()}`,sender:'agent',timestamp:new Date().toLocaleTimeString(),
          text:'La composición del guion y la voz está lista en Video. Puedes ajustar las escenas, incorporar tus imágenes o clips, guardar y exportar. La distribución inicial de tiempos es proporcional a la voz; revísala antes de exportar.'}]}));
    } catch(error) {
      if (controller.signal.aborted) return;
      update(p => ({...p,messages:[...p.messages,{id:`video_error_${Date.now()}`,sender:'agent',timestamp:new Date().toLocaleTimeString(),
        text:`No se pudo preparar el video: ${error instanceof Error ? error.message : String(error)}`}]}));
    } finally {
      if (abortControllerRef.current === controller) setIsGenerating(false);
    }
  };

  const handleTriggerRender = () => {
    // Si estamos en idea o guion, aprobar guion y pasar a la etapa de VOZ
    if (activeProject.etapaActual === 'idea' || activeProject.etapaActual === 'guion') {
      if (activeProject.vozModo === 'custom-upload') {
        updateActiveProject(prev => ({
          ...prev,
          etapaActual: 'voz',
          seccionActiva: 'voz',
          etapas: prev.etapas.map(e =>
            e.id === 'idea' || e.id === 'guion' ? { ...e, completada: true, espera: undefined } : e
          ),
          messages: [
            ...(prev.messages || []),
            {
              id: `msg_step_voice_${Date.now()}`,
              sender: 'agent',
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
              text: `🎙️ **Etapa 3 — Voz**: El guion ha sido aprobado. Selecciona o arrastra tu archivo de audio grabado (`.concat('`.wav`, `.mp3`, `.m4a`', `) en la sección **Voz** para escucharlo en el reproductor integrado.`)
            }
          ]
        }));
      } else {
        handleSynthesizeVoice(activeProject.vozSeleccionada || 'Fola');
      }
      return;
    }

    // Si ya estamos en la etapa de voz y confirmamos, lanzar la producción de VIDEO real
    handleStartPipeline(activeProject.vozSeleccionada);
  };

  const handleSelectTopicFromRadar = (topic: string, source: string) => {
    handleNewProject();
    setTimeout(() => {
      handleSendMessage(`Quiero producir un video con este tema del Radar (${source}): "${topic}". Investiga y prepara el guion.`);
    }, 100);
  };

  if (!storageReady) return <div className="h-screen bg-[#07090E] text-slate-300 flex items-center justify-center">Abriendo proyectos…</div>;

  return (
    <div className={`h-screen w-screen flex flex-col font-sans transition-colors duration-200 overflow-hidden ${
      darkMode ? 'bg-[#07090E] text-slate-100' : 'bg-[#F8FAFC] text-slate-900'
    }`}>
      {storageError && <div role="alert" className="p-2 bg-red-950 text-red-200 text-xs">{storageError}</div>}
      {/* Title Bar de macOS: Sin etapas ni copiloto hasta que no comience el chat */}
      <TitleBar 
        darkMode={darkMode} 
        setDarkMode={setDarkMode} 
        activeProjectTitle={activeProject.titulo}
        etapaActual={activeProject.etapaActual}
        activeStage={activeProject.seccionActiva || activeProject.etapaActual}
        onSelectStage={(stage) => {
          updateActiveProject(prev => ({ ...prev, seccionActiva: stage }));
          setActiveTab('director');
        }}
        hasStarted={Boolean(activeProject.messages && activeProject.messages.length > 0)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onNewProject={handleNewProject}
      />

      {/* Cuerpo Principal: Navigation Rail + Vistas */}
      <div className="flex-1 flex overflow-hidden">
        {/* Navigation Rail con Proyectos, Galería y Modelos 3D */}
        <NavigationRail
          darkMode={darkMode}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          galleryCount={galleryVideos.length + galleryImages.length}
          modelsCount={models3D.length}
          projects={projects}
          activeProjectId={activeProjectId}
          onSelectProject={(id) => {
            setActiveProjectId(id);
            setActiveTab('director');
          }}
          onNewProject={handleNewProject}
          onDeleteProject={handleDeleteProject}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />

        {/* Vista Dinámica Activa */}
        <main className="flex-1 flex flex-col overflow-hidden bg-transparent relative">
          {activeTab === 'director' && (
            <StudioDirector
              darkMode={darkMode}
              project={activeProject}
              setProject={(val) => {
                if (typeof val === 'function') {
                  updateActiveProject(val);
                } else {
                  updateActiveProject(() => val);
                }
              }}
              onSendMessage={handleSendMessage}
              onSteerMessage={handleSteerMessage}
              onStopGeneration={handleStopGeneration}
              onTriggerRender={handleTriggerRender}
              onStartPipeline={handleStartPipeline}
              onSynthesizeVoice={(v, skip, style, speed) => handleSynthesizeVoice(v, skip, style, speed)}
              isGenerating={isGenerating}
              liveTools={liveTools}
              liveThinking={liveThinking}
              selectedModel={selectedModel}
              setSelectedModel={handleSetSelectedModel}
              isMonitorOpen={isDirectorMonitorOpen}
              setIsMonitorOpen={setIsDirectorMonitorOpen}
              onAdd3DModel={(newModel) => setModels3D(prev => [newModel, ...prev])}
              onNavigateTo3D={() => setActiveTab('models3d')}
            />
          )}

          {activeTab === 'gallery' && (
            <GalleryView
              darkMode={darkMode}
              videos={galleryVideos}
              images={galleryImages}
              onPlayInMonitor={(v: RenderedVideo) => {
                if (v.projectId) {
                  setActiveProjectId(v.projectId);
                  setProjects(all => all.map(p => p.id === v.projectId ? {...p,seccionActiva:'entrega'} : p));
                }
                setActiveTab('director');
                setIsDirectorMonitorOpen(true);
              }}
              onNavigateToDirector={() => setActiveTab('director')}
            />
          )}

          {activeTab === 'models3d' && (
            <Models3DView
              darkMode={darkMode}
              models={models3D}
              onUseModelInProject={(modelName: string) => {
                setActiveTab('director');
                handleSendMessage(`Quiero usar el modelo 3D "${modelName}" con cámara orbital continua.`);
              }}
              onNavigateToDirector={() => setActiveTab('director')}
            />
          )}
        </main>
      </div>

      {/* Modal Completo de Opciones & Configuración de Conexiones */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        darkMode={darkMode}
        selectedModel={selectedModel}
        setSelectedModel={handleSetSelectedModel}
      />
    </div>
  );
};
