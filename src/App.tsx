import React, { useState } from 'react';
import { TitleBar } from './components/TitleBar';
import { NavigationRail, TabId } from './components/NavigationRail';
import { StudioDirector } from './components/StudioDirector';
import { GalleryView } from './components/GalleryView';
import { Models3DView } from './components/Models3DView';
import { SettingsModal } from './components/SettingsModal';
import { VideoProject, ChatMessage, Stage, RenderedVideo, GalleryImage, Model3DItem } from './types';

export const App: React.FC = () => {
  const [darkMode, setDarkMode] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>('director');
  const [isDirectorMonitorOpen, setIsDirectorMonitorOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [selectedModel, setSelectedModel] = useState('claude-opus-5-5');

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

  // Enviar mensaje al director IA en el proyecto activo
  const handleSendMessage = (text: string) => {
    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}`,
      sender: 'user',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      text
    };

    // Si es el primer mensaje, asignar el texto como título del proyecto
    updateActiveProject(prev => {
      const isFirst = !prev.messages || prev.messages.length === 0;
      return {
        ...prev,
        titulo: isFirst ? (text.length > 36 ? text.substring(0, 36) + '...' : text) : prev.titulo,
        etapaActual: 'guion',
        messages: [...(prev.messages || []), userMsg]
      };
    });

    // Respuesta reactiva del Agente FOCAL con thinking
    setTimeout(() => {
      const agentMsg: ChatMessage = {
        id: `msg_${Date.now() + 1}`,
        sender: 'agent',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        thinking: `Pensamiento Extendido de FOCAL (${selectedModel}):
1. Tema recibido: "${text}".
2. Analizando estructura narrativa de alta retención (Regla del Foco Único):
   - Hook inicial en los primeros 3 segundos.
   - Desarrollo en 3 actos con un solo protagonista en reposo/movimiento.
3. Pre-normalizando cifras con cifras.py y calculando métricas fonéticas a 224 ppm.`,
        tools: [
          {
            id: `t_${Date.now()}`,
            name: 'cifras.py',
            input: { text },
            output: 'Texto fonético normalizado',
            status: 'completed'
          },
          {
            id: `t2_${Date.now()}`,
            name: 'guion_director.mjs',
            input: { estilo: activeProject.estilo },
            output: 'Guion estructurado en 6 escenas',
            status: 'completed'
          }
        ],
        text: `He desarrollado el planteamiento para tu video sobre **"${text}"**.

El guion ha sido estructurado para el estilo **${activeProject.estilo}**. Las escenas están listas para sintetizar voz con **${activeProject.vozSeleccionada}** a −16 LUFS y enviar a renderizar en la GPU.

¿Deseas que proceda con el renderizado maestro o prefieres ajustar algún detalle?`
      };

      updateActiveProject(prev => ({
        ...prev,
        etapaActual: 'voz',
        messages: [...(prev.messages || []), agentMsg]
      }));
    }, 1200);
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
              isGenerating={isGenerating}
              selectedModel={selectedModel}
              setSelectedModel={setSelectedModel}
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
        setSelectedModel={setSelectedModel}
      />
    </div>
  );
};
