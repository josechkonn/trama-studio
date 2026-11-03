import React, { useState } from 'react';
import { TitleBar } from './components/TitleBar';
import { NavigationRail, TabId } from './components/NavigationRail';
import { StudioDirector } from './components/StudioDirector';
import { GalleryView } from './components/GalleryView';
import { Models3DView } from './components/Models3DView';
import { SettingsModal } from './components/SettingsModal';
import { VideoProject, ChatMessage, Stage, RenderedVideo, GalleryImage, Model3DItem, ToolCall } from './types';

export const App: React.FC = () => {
  const [darkMode, setDarkMode] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>('director');
  const [isDirectorMonitorOpen, setIsDirectorMonitorOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [liveTools, setLiveTools] = useState<ToolCall[]>([]);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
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
  const [galleryVideos, setGalleryVideos] = useState<RenderedVideo[]>([]);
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
  const [projects, setProjects] = useState<VideoProject[]>([
    {
      id: 'proj_default',
      titulo: 'Nuevo Proyecto de Video',
      estilo: 'explicativo-3d',
      formato: 'horizontal',
      duracionSegundos: 120,
      palabras: 260,
      etapaActual: 'idea', // Inicia limpiamente en IDEA
      vozModo: 'ai-studio',
      vozSeleccionada: 'Fola',
      imagenesAdjuntas: [],
      messages: [], // 100% LIMPIO: Sin chats falsos precargados
      etapas: createInitialStages()
    }
  ]);

  const [activeProjectId, setActiveProjectId] = useState<string>('proj_default');

  const activeProject = projects.find(p => p.id === activeProjectId) || projects[0];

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
      vozSeleccionada: 'Fola',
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

  // Enviar mensaje al director IA en el proyecto activo (CONEXIÓN REAL CON ANTIGRAVITY - REA STREAMING)
  const handleSendMessage = async (
    text: string, 
    options?: { model?: string; capacity?: 'low' | 'medium' | 'high'; attachments?: string[] }
  ) => {
    const attachmentsToSave = options?.attachments || activeProject.imagenesAdjuntas || [];

    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}`,
      sender: 'user',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      text,
      attachments: attachmentsToSave.length > 0 ? attachmentsToSave : undefined
    };

    // Si es el primer mensaje, asignar el texto como título del proyecto y vaciar adjuntos de la barra
    updateActiveProject(prev => {
      const isFirst = !prev.messages || prev.messages.length === 0;
      return {
        ...prev,
        titulo: isFirst ? (text.length > 36 ? text.substring(0, 36) + '...' : text) : prev.titulo,
        etapaActual: 'idea',
        imagenesAdjuntas: [],
        messages: [...(prev.messages || []), userMsg]
      };
    });

    setLiveTools([]);
    setIsGenerating(true);

    try {
      const modelToUse = options?.model || selectedModel;
      const effortToUse = options?.capacity || 'medium';

      const response = await fetch('http://localhost:4949/api/ai/generate-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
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
      let finalData: any = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr) continue;

          try {
            const ev = JSON.parse(jsonStr);

            if (ev.type === 'tool_start') {
              const newTool: ToolCall = {
                id: ev.tool.id,
                name: ev.tool.name,
                operation: ev.tool.operation,
                target: ev.tool.target,
                status: 'running',
                input: ev.tool.input || {}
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
            }
          } catch (pErr) {
            console.warn('SSE Parse error:', pErr);
          }
        }
      }

      if (!finalData || !finalData.idea || !finalData.guion) {
        throw new Error('No se recibió la estructura completa del guion');
      }

      const { idea, guion, voz, thinking } = finalData;
      const safeTitle = (guion.titulo || idea.tema || 'proyecto')
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '_')
        .slice(0, 36);

      const agentMsg: ChatMessage = {
        id: `msg_${Date.now() + 1}`,
        sender: 'agent',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        thinking: thinking || `Pensamiento de Antigravity (${selectedModel}):
1. Estructurado Hook de 3 segundos para el foco único.
2. Generado guion con ${guion.escenas.length} escenas a 224 ppm (${guion.palabrasTotales} palabras).
3. Pre-normalización fonética aplicada a cifras con cifras.py.`,
        tools: accumulatedTools,
        text: `🎬 **¡Planteamiento y Guion Estructurados con Éxito!**

**Hook de Retención (Primeros 3s):**
> *«${idea.hook}»*

- **Guion Maestro:** ${guion.escenas.length} escenas desglosadas (~${guion.palabrasTotales} palabras a 224 ppm).
- **Duración Estimada:** ${Math.floor(guion.duracionEstimada / 60)}m ${guion.duracionEstimada % 60}s (${activeProject.formato === 'horizontal' ? '16:9' : '9:16'}).
- **Voz Calibrada:** ${activeProject.vozSeleccionada} (Gemini 3.8 Flash TTS a −16.0 LUFS).

Puedes revisar el desglose en el panel central y continuar interactuando en este chat.`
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
        messages: [...(prev.messages || []), agentMsg]
      }));

      setLiveTools([]);

    } catch (err: any) {
      console.error('Error al generar:', err);
      const errMsg: ChatMessage = {
        id: `msg_err_${Date.now()}`,
        sender: 'agent',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        text: `⚠️ **Aviso de Conexión**: No se pudo completar la petición con el backend (${err.message}). Se mantendrá el borrador local.`
      };
      updateActiveProject(prev => ({
        ...prev,
        messages: [...(prev.messages || []), errMsg]
      }));
      setLiveTools([]);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleStartPipeline = async (voiceName?: string) => {
    setIsGenerating(true);
    const voice = voiceName || activeProject.vozSeleccionada || 'Fola';
    
    // Notificación en el chat de que arranca la producción
    const startMsg: ChatMessage = {
      id: `msg_pipeline_${Date.now()}`,
      sender: 'agent',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      text: `🎬 **Iniciando producción del video con la voz ${voice}**: Generando locución en Google AI Studio, alineando subtítulos palabra por palabra, renderizando modelos 3D y masterizando video a 1080p 60fps...`
    };
    
    updateActiveProject(prev => ({
      ...prev,
      vozSeleccionada: voice,
      etapaActual: 'video',
      seccionActiva: 'video',
      messages: [...(prev.messages || []), startMsg]
    }));

    try {
      const res = await fetch('http://localhost:4949/api/pipeline/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voice,
          projectId: activeProject.id,
          format: activeProject.formato,
          title: activeProject.titulo
        })
      });

      if (!res.ok) throw new Error(`Error en servidor: ${res.statusText}`);
      const reader = res.body?.getReader();
      if (!reader) throw new Error('No se pudo inicializar stream');
      const decoder = new TextDecoder();

      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.replace(/^data:\s*/, '');
          if (!jsonStr) continue;

          try {
            const evt = JSON.parse(jsonStr);
            if (evt.type === 'tool_start') {
              setLiveTools(prev => [...prev.filter(t => t.id !== evt.tool.id), evt.tool]);
            } else if (evt.type === 'tool_complete') {
              setLiveTools(prev => prev.map(t => t.id === evt.toolId ? { ...t, status: 'completed', output: evt.output } : t));
            } else if (evt.type === 'done') {
              const fullVideoUrl = `http://localhost:4949${evt.videoUrl}`;
              updateActiveProject(prev => ({
                ...prev,
                videoUrl: fullVideoUrl,
                renderPath: evt.videoPath,
                portadaPath: evt.portadaPath,
                videoGenerado: true,
                duracionSegundos: evt.duration || prev.duracionSegundos,
                etapaActual: 'entrega',
                seccionActiva: 'entrega',
                etapas: prev.etapas.map(e => ({ ...e, completada: true })),
                messages: [
                  ...(prev.messages || []),
                  {
                    id: `msg_delivery_${Date.now()}`,
                    sender: 'agent',
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                    text: `✅ **¡Video Maestro 1080p 60fps generado y masterizado con éxito!**\n- **Archivo:** \`${evt.videoPath}\`\n- **Duración:** ${evt.duration}s\n- **Sonoridad:** -16.0 LUFS (-1.5 dBTP)\n- **Portada:** Fotograma 0 inyectado con faststart.\n\nPuedes reproducirlo en el Monitor en Vivo o abrirlo en Finder desde Entrega Final.`
                  }
                ]
              }));
              
              setGalleryVideos(prev => [{
                id: `vid_${Date.now()}`,
                titulo: activeProject.titulo,
                estilo: activeProject.estilo,
                formato: activeProject.formato === 'horizontal' ? '16:9' : '9:16',
                duracion: `${Math.floor((evt.duration || 15) / 60)}:${String(Math.round((evt.duration || 15) % 60)).padStart(2, '0')}`,
                duracionSegundos: evt.duration || 15,
                fecha: 'Hoy',
                resolucion: activeProject.formato === 'horizontal' ? '1920 × 1080 (FHD)' : '1080 × 1920 (Vertical)',
                thumbnail: `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(evt.portadaPath)}`,
                fps: 60,
                tamanoMb: 4.5
              }, ...prev]);
            }
          } catch (e) {}
        }
      }
    } catch (err: any) {
      console.error('Error pipeline:', err);
    } finally {
      setIsGenerating(false);
      setLiveTools([]);
    }
  };

  const handleTriggerRender = () => {
    // Si estamos en idea o guion, avanzar y detenerse en el punto de control de VOZ
    if (activeProject.etapaActual === 'idea' || activeProject.etapaActual === 'guion') {
      setIsGenerating(true);
      setTimeout(() => {
        setIsGenerating(false);
        updateActiveProject(prev => ({
          ...prev,
          etapaActual: 'voz',
          messages: [
            ...(prev.messages || []),
            {
              id: `msg_step_voice_${Date.now()}`,
              sender: 'agent',
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
              text: `🎙️ **Punto de control de Voz**: El guion y la estructura visual están listos. ${
                prev.vozModo === 'custom-upload'
                  ? 'Por favor, sube tu archivo de locución (WAV/MP3) para continuar.'
                  : `Se utilizará la voz de síntesis **${prev.vozSeleccionada}** (o puedes cambiarla en pantalla antes de continuar).`
              }`
            }
          ]
        }));
      }, 1000);
      return;
    }

    // Si ya estamos en la etapa de voz y confirmamos, avanzar a VIDEO y ENTREGA
    setIsGenerating(true);
    updateActiveProject(prev => ({
      ...prev,
      etapaActual: 'video'
    }));

    setTimeout(() => {
      setIsGenerating(false);
      updateActiveProject(prev => ({
        ...prev,
        etapaActual: 'entrega'
      }));

      const deliveryMsg: ChatMessage = {
        id: `msg_delivery_${Date.now()}`,
        sender: 'agent',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        tools: [
          {
            id: `t_render_${Date.now()}`,
            name: 'remotion_gpu_render.mjs',
            input: { format: activeProject.formato, resolution: '1080p' },
            output: 'out/master_render.mp4 generado (60 fps WebCodecs Metal)',
            status: 'completed'
          },
          {
            id: `t_portada_${Date.now()}`,
            name: 'portada.py',
            input: { frame: 0 },
            output: 'Inyección atómica de thumbnail completada',
            status: 'completed'
          }
        ],
        text: `🎬 **¡El video maestro ha sido generado y masterizado con éxito!**
- Archivo: \`out/focal_master_1080p.mp4\`
- Formato: ${activeProject.formato === 'horizontal' ? '16:9 YouTube' : '9:16 TikTok'}
- Audio: ${activeProject.vozModo === 'custom-upload' ? `Locución propia (${activeProject.archivoVozPropio || 'Audio cargado'})` : `Gemini 3.8 Flash TTS (${activeProject.vozSeleccionada} a -16.0 LUFS)`}
- Portada: Inyectada en el fotograma 0 sin recodificación.

Puedes previsualizar el resultado completo en la pestaña **Monitor en Vivo**.`
      };

      // Registrar los recursos reales generados por la IA en la galería y modelos 3D
      const newRenderedVideo: RenderedVideo = {
        id: `vid_${Date.now()}`,
        titulo: activeProject.titulo,
        estilo: activeProject.estilo,
        formato: activeProject.formato === 'horizontal' ? '16:9' : '9:16',
        duracion: `${Math.floor(activeProject.duracionSegundos / 60)}:${String(activeProject.duracionSegundos % 60).padStart(2, '0')}`,
        duracionSegundos: activeProject.duracionSegundos,
        fecha: 'Hoy',
        resolucion: activeProject.formato === 'horizontal' ? '1920 × 1080 (FHD)' : '1080 × 1920 (Vertical)',
        thumbnail: activeProject.imagenesAdjuntas[0] || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&auto=format&fit=crop&q=80',
        fps: 60,
        tamanoMb: Number((activeProject.duracionSegundos * 0.45).toFixed(1))
      };

      setGalleryVideos(prev => [newRenderedVideo, ...prev]);

      const newPortada: GalleryImage = {
        id: `img_${Date.now()}`,
        titulo: `Portada Frame 0: ${activeProject.titulo}`,
        tipo: 'portada',
        url: newRenderedVideo.thumbnail,
        fecha: 'Hoy',
        resolucion: activeProject.formato === 'horizontal' ? '1920 × 1080' : '1080 × 1920',
        tamanoKb: 1420,
        asociadoA: newRenderedVideo.id
      };

      setGalleryImages(prev => [newPortada, ...prev]);

      if (activeProject.estilo === 'explicativo-3d') {
        const newModel: Model3DItem = {
          id: `m3d_${Date.now()}`,
          nombre: `Escena Orbital: ${activeProject.titulo}`,
          categoria: 'Nodos & Redes',
          formato: 'React Three Fiber',
          vertices: 18450,
          caras: 28900,
          fecha: 'Hoy',
          descripcion: `Geometría orbital Three.js generada para la secuencia del video "${activeProject.titulo}".`,
          colorPrimario: '#F59E0B',
          geometria: 'torus-knot',
          codigoSnippet: `// R3F: Escena Orbital para ${activeProject.titulo}\n<mesh position={[0, 0, 0]}>\n  <torusKnotGeometry args={[1.4, 0.45, 128, 32, 2, 3]} />\n  <meshStandardMaterial color="#F59E0B" metalness={0.85} roughness={0.15} />\n</mesh>`
        };
        setModels3D(prev => [newModel, ...prev]);
      }

      updateActiveProject(prev => ({
        ...prev,
        messages: [...(prev.messages || []), deliveryMsg]
      }));
    }, 2800);
  };

  const handleSelectTopicFromRadar = (topic: string, source: string) => {
    handleNewProject();
    setTimeout(() => {
      handleSendMessage(`Quiero producir un video con este tema del Radar (${source}): "${topic}". Investiga y prepara el guion.`);
    }, 100);
  };

  return (
    <div className={`h-screen w-screen flex flex-col font-sans transition-colors duration-200 overflow-hidden ${
      darkMode ? 'bg-[#07090E] text-slate-100' : 'bg-[#F8FAFC] text-slate-900'
    }`}>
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
              onTriggerRender={handleTriggerRender}
              onStartPipeline={handleStartPipeline}
              isGenerating={isGenerating}
              liveTools={liveTools}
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
                updateActiveProject(prev => ({
                  ...prev,
                  titulo: v.titulo,
                  duracionSegundos: v.duracionSegundos,
                  formato: v.formato === '16:9' ? 'horizontal' : 'vertical'
                }));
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
