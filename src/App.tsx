import { AvisoActualizacion } from './components/Actualizaciones';
import { AvisoPublicar } from './components/AvisoPublicar';
import { ConectarIA } from './components/ConectarIA';
import React, { useState, useEffect, useCallback } from 'react';
import {
  extraerAvances,
  quitarAvances,
  partirHerramientasParaAvance
} from './chatDirector';
import { loadProjects, saveProjects } from './projectStorage';
import { TitleBar } from './components/TitleBar';
import { NavigationRail, TabId } from './components/NavigationRail';
import { StudioDirector } from './components/StudioDirector';
import { capacidadesDeProyecto, type EstiloUsuarioConCapacidades } from './useCapacidades';
import { etapasNativasSegunCapacidades, type ProgresoProceso } from './etapasEstilo';
import type { SettingsSection } from './components/SettingsModal';
import { PrimerArranque } from './components/PrimerArranque';

// Sections other than the Director load on demand (smaller first paint) and are prefetched once the app is idle,
// so opening them later is still instant.
const cargas = {
  galeria: () => import('./components/GalleryView'),
  modelos3d: () => import('./components/Models3DView'),
  memoria: () => import('./components/memoria/MemoriaUniverse'),
  laboratorio: () => import('./components/laboratorio/Laboratorio'),
  opciones: () => import('./components/SettingsModal'),
  configuracion: () => import('./components/ConfiguracionInicial')
};
const GalleryView = React.lazy(() => cargas.galeria().then((m) => ({ default: m.GalleryView })));
const Models3DView = React.lazy(() => cargas.modelos3d().then((m) => ({ default: m.Models3DView })));
const MemoriaUniverse = React.lazy(() => cargas.memoria().then((m) => ({ default: m.MemoriaUniverse })));
const Laboratorio = React.lazy(() => cargas.laboratorio().then((m) => ({ default: m.Laboratorio })));
const SettingsModal = React.lazy(() => cargas.opciones().then((m) => ({ default: m.SettingsModal })));
const ConfiguracionInicial = React.lazy(() => cargas.configuracion().then((m) => ({ default: m.ConfiguracionInicial })));
function precargarSecciones() {
  const lanzar = () => { for (const cargar of Object.values(cargas)) void cargar().catch(() => {}); };
  const w = window as any;
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(lanzar, { timeout: 4000 });
  else window.setTimeout(lanzar, 1500);
}
import { CLAVE_CONFIG_INICIAL, CLAVE_DEPENDENCIAS_OMITIDAS } from './primerArranque';
import { esModoGrabacion } from './modoGrabacion';
import { actualizacionDeRender } from './renderReciente';
import { VideoProject, ChatMessage, Stage, RenderedVideo, GalleryImage, Model3DItem, ToolCall, WorkTimeEntry, CreadorCuenta, CreadorRecomendacion, ProjectScene, ProjectGuion, EleccionEstilos, EstiloCatalogo } from './types';
import { estilosDe } from '../resources/motor/estilos/proyecto.mjs';
import { debeElegirEstilos, pideProducir } from '../resources/motor/estilos/conversacion.mjs';
import { esAprobacionFase, esModoDirecto } from '../resources/motor/director-ordenes.mjs';
import { aplicarEstilos } from './estilosProyecto';
import { pideSintetizarVoz, pideGrabarVozPropia, proveedorPedido, opcionesFalloVoz } from '../resources/motor/director-voz.mjs';


/** Voces de Google AI Studio (clásicas y del panel extendido). */
const VOCES_AI_STUDIO = new Set(['achird','kore','orus','zephyr','puck','charon','fenrir','aoede','sulafat','sadaltager','sadachbia','vindemiatrix','leda','callirrhoe','autonoe','enceladus','iapetus','umbriel','algieba','despina','erinome','algenib','rasalgethi','laomedeia','achernar','alnilam','schedar','gacrux','pulcherrima','zubenelgenubi','fola','bodi','lumi','sola','koda','nika','tavi','kira','ludo','mako','brio','jori','rami','enzo','riko','sami','gero','neno','olin','daro','hali','arlo','cleo','finn','enya','jett','knox','cruz','elio','tova']);

// Builds a ProjectGuion from the plain-text script saved by the autonomous "libre" style.
const formatoMinSeg = (seg: number): string => {
  const t = Math.max(0, Math.round(seg));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

const construirGuionLibre = (texto: string, titulo: string, duracion: number): ProjectGuion | null => {
  const limpio = (texto || '').trim();
  if (!limpio) return null;
  let partes = limpio.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (partes.length === 1) {
    partes = (limpio.match(/[^.!?¡¿]+[.!?]+["')\]]*|[^.!?]+$/g) || [limpio]).map((p) => p.trim()).filter(Boolean);
  }
  const conteos = partes.map((p) => p.split(/\s+/).filter(Boolean).length);
  const palabrasTotales = conteos.reduce((a, b) => a + b, 0) || 1;
  const total = duracion > 0 ? duracion : 0;
  let acumulado = 0;
  const escenas: ProjectScene[] = partes.map((p, i) => {
    const dur = total * (conteos[i] / palabrasTotales);
    const inicio = acumulado;
    acumulado += dur;
    return {
      numero: i + 1,
      nombre: `Escena ${i + 1}`,
      tiempoInicio: formatoMinSeg(inicio),
      tiempoFin: formatoMinSeg(acumulado),
      duracionSegundos: Math.round(dur * 10) / 10,
      locucion: p,
      direccionVisual: '',
      palabras: conteos[i]
    };
  });
  return {
    titulo,
    duracionEstimada: Math.round(total),
    palabrasTotales,
    ppm: total > 0 ? Math.round(palabrasTotales / (total / 60)) : 0,
    escenas,
    textoCompletoMd: limpio
  };
};

export const App: React.FC = () => {
  const [darkMode, setDarkMode] = useState(() => {
    try {
      const saved = localStorage.getItem('trama_theme');
      return saved ? saved === 'dark' : true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('trama_theme', darkMode ? 'dark' : 'light');
    } catch {}
  }, [darkMode]);
  const [storageReady, setStorageReady] = useState(false);
  // First run: download ffmpeg / render Chrome / core Python if this PC lacks them (skipped when all are ready).
  // Skipped in the setup wizard: don't force the essentials again (they stay installable from Opciones).
  const [piezasListas, setPiezasListas] = useState(() => {
    try { return esModoGrabacion() || localStorage.getItem(CLAVE_DEPENDENCIAS_OMITIDAS) === '1'; } catch { return false; }
  });
  // Setup wizard shown once after install (dependencies, VoiceStudio, AI accounts).
  const [configInicialHecha, setConfigInicialHecha] = useState(() => {
    try { return esModoGrabacion() || localStorage.getItem(CLAVE_CONFIG_INICIAL) === '1'; } catch { return true; }
  });
  const [storageError, setStorageError] = useState('');
  const [activeTab, setActiveTab] = useState<TabId>('director');
  // Menú principal: en todas las secciones se pliega a un riel de iconos con el mismo botón.
  // Laboratorio y Memoria entran plegados para dar espacio a su propio sidebar.
  const [menuPlegado, setMenuPlegado] = useState(false);
  useEffect(() => { setMenuPlegado(activeTab === 'laboratorio' || activeTab === 'memoria'); }, [activeTab]);
  const [labInitialTab, setLabInitialTab] = useState<'evaluacion' | 'estilos'>('evaluacion');
  const [labInitialSessionId, setLabInitialSessionId] = useState<string | null>(null);
  const [isDirectorMonitorOpen, setIsDirectorMonitorOpen] = useState(false);
  const [generatingProjectIds, setGeneratingProjectIds] = useState<Record<string, boolean>>({});
  const [liveToolsByProject, setLiveToolsByProject] = useState<Record<string, ToolCall[]>>({});
  const [liveThinkingByProject, setLiveThinkingByProject] = useState<Record<string, string>>({});
  const [activeWorkByProject, setActiveWorkByProject] = useState<Record<string, { id: string; label: string; startedAt: number }>>({});
  const activeWorkRef = React.useRef<Record<string, { id: string; label: string; startedAt: number }>>({});

  const setLiveToolsFor = (projId: string, tools: ToolCall[]) => {
    setLiveToolsByProject(prev => ({ ...prev, [projId]: tools }));
  };
  const setLiveThinkingFor = (projId: string, thinking: string) => {
    setLiveThinkingByProject(prev => ({ ...prev, [projId]: thinking }));
  };
  const setIsGeneratingFor = (projId: string, gen: boolean) => {
    setGeneratingProjectIds(prev => ({ ...prev, [projId]: gen }));
  };
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  // Opciones mounts the first time it opens (its status requests no longer run at every start) and then stays.
  const [opcionesMontadas, setOpcionesMontadas] = useState(false);
  useEffect(() => { if (isSettingsOpen) setOpcionesMontadas(true); }, [isSettingsOpen]);
  /** Counts the requests, so asking for the same section again also goes to it. */
  const [pedidoAjustes, setPedidoAjustes] = useState(0);
  const [settingsInitialSection, setSettingsInitialSection] = useState<SettingsSection | undefined>(undefined);
  const [creadorPorDefecto, setCreadorPorDefecto] = useState(false);
  const [cuentasCreador, setCuentasCreador] = useState<CreadorCuenta[]>([]);
  const [memoriaCount, setMemoriaCount] = useState<number>(0);

  const syncMemoriaCount = useCallback(() => {
    fetch('http://localhost:4949/api/memoria/total')
      .then(r => r.json())
      .then(d => { if (d?.success && typeof d.totalNotas === 'number') setMemoriaCount(d.totalNotas); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    syncMemoriaCount();
  }, [syncMemoriaCount]);

  useEffect(() => { precargarSecciones(); }, []);

  // A file dropped outside a drop zone would make the window open it and leave the app: ignore those drops.
  useEffect(() => {
    const ignorar = (e: DragEvent) => { if (Array.from(e.dataTransfer?.types || []).includes('Files')) e.preventDefault(); };
    window.addEventListener('dragover', ignorar);
    window.addEventListener('drop', ignorar);
    return () => { window.removeEventListener('dragover', ignorar); window.removeEventListener('drop', ignorar); };
  }, []);

  useEffect(() => {
    const syncCreadorDefault = () => {
      fetch('http://localhost:4949/api/creador/config')
        .then(r => r.json())
        .then(d => { if (d?.success) { setCreadorPorDefecto(Boolean(d.activoPorDefecto)); setCuentasCreador(d.cuentas || []); } })
        .catch(() => {});
    };
    syncCreadorDefault();
    const onUpdated = (e: any) => {
      if (e?.detail && typeof e.detail.activoPorDefecto === 'boolean') {
        setCreadorPorDefecto(e.detail.activoPorDefecto);
        if (Array.isArray(e.detail.cuentas)) setCuentasCreador(e.detail.cuentas);
      } else syncCreadorDefault();
    };
    window.addEventListener('trama_creador_updated', onUpdated);
    return () => window.removeEventListener('trama_creador_updated', onUpdated);
  }, []);

  const openSettingsAt = (sec?: SettingsSection) => {
    setSettingsInitialSection(sec);
    setPedidoAjustes((n) => n + 1);
    setIsSettingsOpen(true);
  };
  // Control por proyecto para permitir múltiples chats/generaciones simultáneas y navegar libremente por la app.
  const abortControllersRef = React.useRef<Map<string, AbortController>>(new Map());
  const stoppedProjectsRef = React.useRef<Set<string>>(new Set());
  const startProjectController = (projectId: string) => {
    abortControllersRef.current.get(projectId)?.abort();
    const controller = new AbortController();
    abortControllersRef.current.set(projectId, controller);
    stoppedProjectsRef.current.delete(projectId);
    return controller;
  };
  const clearProjectController = (projectId: string, controller: AbortController) => {
    if (abortControllersRef.current.get(projectId) === controller) {
      abortControllersRef.current.delete(projectId);
    }
  };
  const isProjectStopped = (projectId: string) => stoppedProjectsRef.current.has(projectId);
  const [selectedModel, setSelectedModel] = useState(() => {
    try {
      return localStorage.getItem('trama_selected_model') || 'gemini-3.8-flash';
    } catch {
      return 'gemini-3.8-flash';
    }
  });

  const handleSetSelectedModel = (m: string) => {
    setSelectedModel(m);
    try { localStorage.setItem('trama_selected_model', m); } catch {}
  };

  // Estados reales de recursos generados por la IA (SIN contenido falso/inventado)
  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  const [models3D, setModels3D] = useState<Model3DItem[]>([]);

  // Sincronización con el almacén de modelos 3D del workspace
  const syncWorkspace3DModels = useCallback(async () => {
    try {
      const res = await fetch('http://localhost:4949/api/workspace/modelos-3d');
      const data = await res.json();
      if (data.success && Array.isArray(data.models)) {
        // The workspace is authoritative. Old localStorage entries included scene-name
        // placeholders with invented geometries and previews; never merge them back in.
        setModels3D(data.models);
        try { localStorage.setItem('trama_models3d_v1', JSON.stringify(data.models)); } catch {}
      }
    } catch (e) {
      console.warn('Error sincronizando modelos 3D del workspace:', e);
    }
  }, []);

  useEffect(() => {
    syncWorkspace3DModels();
  }, [syncWorkspace3DModels]);

  const handleAdd3DModel = useCallback((newModel: Model3DItem) => {
    setModels3D(prev => {
      const updated = [newModel, ...prev.filter(m => m.id !== newModel.id)];
      try { localStorage.setItem('trama_models3d_v1', JSON.stringify(updated)); } catch {}
      return updated;
    });
    fetch('http://localhost:4949/api/workspace/modelos-3d/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: newModel })
    }).catch(() => {});
  }, []);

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
      const saved = JSON.parse(localStorage.getItem('trama_projects_v1') || 'null');
      if (Array.isArray(saved) && saved.length && saved.every(p => typeof p.id === 'string' && Array.isArray(p.messages) && Array.isArray(p.etapas))) return saved;
    } catch { /* A corrupt cache must not prevent opening the app. */ }
    return [
    {
      id: 'proj_default',
      titulo: 'Nuevo Proyecto de Video',
      estilo: 'libre',
      estilos: [],
      formato: 'vertical',
      duracionSegundos: 60,
      palabras: 150,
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

  const [progresoProceso, setProgresoProceso] = useState<{ projectId: string; datos: ProgresoProceso | null } | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<string>(() => localStorage.getItem('trama_active_project') || projects[0].id);

  const projectsRef = React.useRef(projects);
  projectsRef.current = projects;

  const activeProject = projects.find(p => p.id === activeProjectId) || projects[0];

  // Capabilities of each project's style (native table, or the published style's resolved interface).
  const [estilosUsuarioCap, setEstilosUsuarioCap] = useState<EstiloUsuarioConCapacidades[]>([]);
  React.useEffect(() => {
    fetch('http://localhost:4949/api/estilos-usuario').then((r) => r.json()).then((d) => { if (d?.success) setEstilosUsuarioCap(d.estilos || []); }).catch(() => {});
  }, [activeProject.estiloUsuarioId]);
  const capDe = (p: VideoProject) => capacidadesDeProyecto(p, estilosUsuarioCap);

  React.useEffect(() => {
    let cancelled = false;
    loadProjects().then(saved => {
      if (!cancelled && saved && saved.length > 0) {
        const restored = saved.map(project => {
          const messages = (project.messages || []).map(message => {
            if (!message.id.startsWith('msg_voz_ready_') || !message.turnEnd?.tokens) return message;
            const turnEnd = { ...message.turnEnd };
            delete turnEnd.tokens;
            delete turnEnd.costUsd;
            return { ...message, turnEnd };
          });
          if (project.workTimeEntries?.length) return { ...project, messages };
          const recorded = messages.flatMap(message => {
            const durationMs = message.sender === 'agent' ? message.turnEnd?.durationMs : undefined;
            if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs <= 0) return [];
            return [{
              id: `legacy_${message.id}`,
              label: 'Trabajo anterior',
              durationMs,
              ok: message.turnEnd?.ok === true
            }];
          });
          return { ...project, messages, workTimeEntries: recorded };
        });
        projectsRef.current = restored;
        setProjects(restored);
        setActiveProjectId(prev => (restored.some(p => p.id === prev) ? prev : restored[0].id));
      }
    })
      .catch(error => { if (!cancelled) setStorageError(`No se pudo abrir el archivo local de proyectos: ${error.message}`); })
      .finally(() => { if (!cancelled) setStorageReady(true); });
    return () => { cancelled = true; };
  }, []);
  React.useEffect(() => {
    // The recording-mode page never saves: it shows the creator's projects to be filmed, nothing more.
    if (!storageReady || esModoGrabacion()) return;
    let saved = false;
    const persist = () => {
      if (saved) return;
      saved = true;
      void saveProjects(projects).then(() => setStorageError('')).catch(error => setStorageError(`No se pudo guardar el proyecto: ${error.message}`));
    };
    const timer = window.setTimeout(persist, 400);
    window.addEventListener('pagehide', persist);
    return () => { window.clearTimeout(timer); window.removeEventListener('pagehide', persist); };
  }, [projects, storageReady]);
  React.useEffect(() => {
    localStorage.setItem('trama_active_project', activeProjectId);
  }, [activeProjectId]);

  // Si la IA dejó el guion escrito en la carpeta del proyecto pero la app no lo tiene (el turno se cortó
  // por red, tiempo o cuota), se carga desde disco al abrir el proyecto o al terminar cada turno.
  const generandoActivo = Boolean(generatingProjectIds[activeProjectId]);
  const tieneGuionActivo = Boolean(projects.find(p => p.id === activeProjectId)?.guionData?.escenas?.length);
  React.useEffect(() => {
    if (!storageReady || generandoActivo) return;
    const proyecto = projectsRef.current.find(p => p.id === activeProjectId);
    if (!proyecto || proyecto.guionData?.escenas?.length) return;
    let cancelled = false;
    fetch(`http://localhost:4949/api/ai/guion-en-disco?projectId=${encodeURIComponent(activeProjectId)}&voz=${encodeURIComponent(proyecto.vozSeleccionada || 'Achird')}`)
      .then(r => r.json())
      .then(({ success, data }) => {
        if (cancelled || !success || !data?.guion?.escenas?.length) return;
        updateProjectById(activeProjectId, prev => {
          if (prev.guionData?.escenas?.length) return prev;
          // Una voz hecha sin guion no locuta el guion: se descarta para generarla de nuevo.
          const vozSinGuion = Boolean(prev.vozGenerada);
          return {
            ...prev,
            ideaData: data.idea,
            guionData: data.guion,
            researchPath: data.researchPath,
            guionMd: data.guion.textoCompletoMd,
            duracionSegundos: data.guion.duracionEstimada || prev.duracionSegundos,
            palabras: data.guion.palabrasTotales || prev.palabras,
            titulo: data.guion.titulo || prev.titulo,
            ...(vozSinGuion ? { vozGenerada: false, archivoVozPropio: undefined, audioLocucionUrl: undefined, vozDuracion: undefined, vozData: data.voz } : {}),
            etapaActual: vozSinGuion || ['idea', 'guion'].includes(prev.etapaActual) ? 'guion' : prev.etapaActual,
            seccionActiva: vozSinGuion || ['idea', 'guion'].includes(prev.etapaActual) ? 'guion' : prev.seccionActiva,
            etapas: prev.etapas.map(e => (e.fase === 'idea' || e.fase === 'guion') ? { ...e, completada: true } : vozSinGuion ? { ...e, completada: false } : e),
            messages: [...(prev.messages || []), {
              id: `msg_guion_disco_${Date.now()}`,
              sender: 'agent',
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
              opciones: [`Aprobar guion y generar locución con ${prev.vozSeleccionada || 'Achird'}`],
              text: `📥 **Guion cargado desde la carpeta del proyecto.** La IA lo había escrito pero el turno se cortó antes de pasarlo a la app.\n\n**${data.guion.titulo}** · ${data.guion.escenas.length} escenas (~${data.guion.duracionEstimada} s).` +
                (vozSinGuion ? `\n\n⚠️ La locución anterior se hizo sin guion y no lo decía: genera la voz de nuevo.` : '')
            }]
          };
        });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [storageReady, activeProjectId, generandoActivo, tieneGuionActivo]);

  // Si el director dejó la voz o el video final en la carpeta sin pasar por los botones de la app, el proyecto
  // avanza de etapa por lo que hay en disco (nunca retrocede ni pisa una voz o un video ya registrados).
  React.useEffect(() => {
    if (!storageReady || generandoActivo) return;
    const proyecto = projectsRef.current.find(p => p.id === activeProjectId);
    if (!proyecto?.guionData?.escenas?.length || (proyecto.vozGenerada && proyecto.videoGenerado)) return;
    let cancelled = false;
    const aUrl = (ruta: string) => `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(ruta)}`;
    fetch(`http://localhost:4949/api/ai/avance-en-disco?projectId=${encodeURIComponent(activeProjectId)}`)
      .then(r => r.json())
      .then(({ success, voz, video }) => {
        if (cancelled || !success || (!voz && !video)) return;
        updateProjectById(activeProjectId, prev => {
          const conVoz = Boolean(prev.vozGenerada) || Boolean(voz);
          const conVideo = Boolean(prev.videoGenerado) || Boolean(video);
          const fase = conVideo ? 'entrega' : conVoz ? 'video' : prev.etapaActual;
          const hechas = new Set<string>(['idea', 'guion', ...(conVoz ? ['voz'] : []), ...(conVideo ? ['video', 'entrega'] : [])]);
          return {
            ...prev,
            ...(voz && !prev.vozGenerada ? { vozGenerada: true, audioLocucionUrl: aUrl(voz.ruta), vozDuracion: voz.duracion } : {}),
            ...(video && !prev.videoGenerado ? {
              videoGenerado: true, renderPath: video.ruta, videoUrl: aUrl(video.ruta), videoRevision: prev.videoRevision || 1, videoFase: 'renderizado' as const,
              videoMetadata: { width: video.width, height: video.height, fps: video.fps, duration: video.duration, sizeBytes: video.sizeBytes, revision: prev.videoRevision || 1, videoPath: video.ruta, videoUrl: aUrl(video.ruta), exportedAt: new Date().toISOString() }
            } : {}),
            etapaActual: fase,
            seccionActiva: fase,
            etapas: prev.etapas.map(e => (hechas.has(e.fase) ? { ...e, completada: true } : e))
          };
        });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [storageReady, activeProjectId, generandoActivo, tieneGuionActivo]);

  // A delivered project shows its latest final render, even one made outside the produce button.
  React.useEffect(() => {
    if (!storageReady || generandoActivo) return;
    const proyecto = projectsRef.current.find(p => p.id === activeProjectId);
    if (!proyecto?.videoGenerado) return;
    let cancelled = false;
    fetch(`http://localhost:4949/api/video/projects/${encodeURIComponent(activeProjectId)}`)
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (cancelled || !data?.manifest?.render) return;
        updateProjectById(activeProjectId, prev => {
          const cambio = actualizacionDeRender(prev, data.manifest.render);
          return cambio ? { ...prev, ...cambio } : prev;
        });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [storageReady, activeProjectId, generandoActivo]);

  const galleryVideos: RenderedVideo[] = projects.filter(p => p.videoGenerado && p.videoMetadata && p.videoUrl).map(p => {
    const m = p.videoMetadata!;
    return {id:`${p.id}_${m.revision}`,projectId:p.id,videoUrl:p.videoUrl,renderPath:p.renderPath,titulo:p.titulo,
      estilo:p.estilo,formato:p.formato === 'horizontal' ? '16:9' : '9:16',
      duracion:`${Math.floor(m.duration/60)}:${String(Math.round(m.duration%60)).padStart(2,'0')}`,
      duracionSegundos:m.duration,fecha:m.exportedAt ? new Date(m.exportedAt).toLocaleDateString() : '',
      resolucion:`${m.width} × ${m.height}`,thumbnail:p.portadaPath ? `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(p.portadaPath)}`
        : p.renderPath ? `http://localhost:4949/api/video/portada?path=${encodeURIComponent(p.renderPath)}` : '',
      fps:m.fps,tamanoMb:Math.round(m.sizeBytes/1048576*10)/10};
  });

  // Crear un nuevo proyecto / chat independiente
  const handleNewProject = () => {
    const newId = `proj_${Date.now()}`;
    const newProj: VideoProject = {
      id: newId,
      titulo: `Proyecto ${projects.length + 1}`,
      estilo: 'libre',
      estilos: [],
      formato: 'vertical',
      duracionSegundos: 60,
      palabras: 150,
      etapaActual: 'idea',
      vozModo: 'ai-studio',
      vozSeleccionada: 'Achird',
      vozEstilo: 'Lee en español neutro con tono cálido, natural, cercano y dicción clara',
      vozVelocidad: 1.0,
      imagenesAdjuntas: [],
      messages: [], // Chat limpio
      etapas: createInitialStages(),
      modoCreador: creadorPorDefecto,
      creadorCuentaId: cuentasCreador.find((c) => c.activa)?.id
    };

    setProjects(prev => [newProj, ...prev]);
    setActiveProjectId(newId);
    setActiveTab('director');
  };

  const handleDeleteProject = (id: string) => {
    if (projects.length <= 1) return;
    const ctrl = abortControllersRef.current.get(id);
    if (ctrl) {
      stoppedProjectsRef.current.add(id);
      ctrl.abort();
      abortControllersRef.current.delete(id);
      setIsGeneratingFor(id, false);
      fetch('http://localhost:4949/api/ai/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: id, id })
      }).catch(() => {});
    }
    setProjects(prev => prev.filter(p => p.id !== id));
    if (activeProjectId === id) {
      const remaining = projects.filter(p => p.id !== id);
      setActiveProjectId(remaining[0].id);
    }
  };

  const updateProjectById = (id: string, updater: (prev: VideoProject) => VideoProject) => {
    projectsRef.current = projectsRef.current.map(p => p.id === id ? updater(p) : p);
    setProjects(projectsRef.current);
  };

  // Every finished video, of any style, gets its YouTube thumbnail: a new export is the only signal needed.
  const [miniaturasEnCurso, setMiniaturasEnCurso] = useState<Record<string, boolean>>({});
  const exportacionesVistas = React.useRef(new Map<string, string | undefined>());
  const crearMiniatura = async (id: string, cambios = '') => {
    const p = projectsRef.current.find(x => x.id === id);
    if (!p?.renderPath) return;
    const video = p.renderPath;
    setMiniaturasEnCurso(prev => ({ ...prev, [id]: true }));
    const decir = (text: string) => updateProjectById(id, prev => ({ ...prev, messages: [...prev.messages, { id: `miniatura_${Date.now()}`, sender: 'agent', timestamp: new Date().toLocaleTimeString(), text }] }));
    try {
      const guion = (p.guionData?.escenas || []).map(e => [e.locucion, e.direccionVisual].filter(Boolean).join(' — ')).join('\n');
      const res = await fetch('http://localhost:4949/api/miniatura', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoPath: video, titulo: p.titulo, guion, cambios, researchPath: p.researchPath })
      });
      const r = await res.json();
      if (!r.success) throw new Error(r.error);
      // Another export may have finished meanwhile: its own thumbnail is on the way.
      if (projectsRef.current.find(x => x.id === id)?.renderPath !== video) return;
      updateProjectById(id, prev => ({ ...prev, miniatura: { video, horizontal: r.archivos.horizontal, vertical: r.archivos.vertical, titular: r.titular, aviso: r.avisos?.[0], creada: Date.now() } }));
      decir(`🖼️ **Miniatura de YouTube lista:** «${r.titular}». Está en Entrega; ahí puedes pedir otra.${r.avisos?.length ? `\n\n⚠️ ${r.avisos[0]}` : ''}`);
    } catch (e) {
      decir(`⚠️ La miniatura de YouTube no salió: ${e instanceof Error ? e.message : String(e)}. El video está bien; puedes crearla en Entrega.`);
    } finally {
      setMiniaturasEnCurso(prev => ({ ...prev, [id]: false }));
    }
  };
  useEffect(() => {
    for (const p of projects) {
      const vistas = exportacionesVistas.current, nueva = vistas.has(p.id) && p.renderPath && vistas.get(p.id) !== p.renderPath;
      vistas.set(p.id, p.renderPath);
      if (nueva && p.miniatura?.video !== p.renderPath) void crearMiniatura(p.id);
    }
  }, [projects]);

  const updateActiveProject = (updater: (prev: VideoProject) => VideoProject) => {
    updateProjectById(activeProjectId, updater);
  };

  const beginProjectWork = (projectId: string, label: string) => {
    const work = { id: `work_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, label, startedAt: Date.now() };
    activeWorkRef.current[projectId] = work;
    setActiveWorkByProject(prev => ({ ...prev, [projectId]: work }));
    return work;
  };

  const finishProjectWork = (projectId: string, work: { id: string; label: string; startedAt: number }, ok: boolean) => {
    const durationMs = Math.max(0, Date.now() - work.startedAt);
    const entry: WorkTimeEntry = { ...work, durationMs, ok };
    updateProjectById(projectId, prev => ({ ...prev, workTimeEntries: [...(prev.workTimeEntries || []), entry] }));
    if (activeWorkRef.current[projectId]?.id === work.id) {
      delete activeWorkRef.current[projectId];
      setActiveWorkByProject(prev => {
        const next = { ...prev };
        delete next[projectId];
        return next;
      });
    }
    return durationMs;
  };

  const activeWork = activeWorkByProject[activeProject.id];
  const totalWorkMs = (activeProject.workTimeEntries || []).reduce((sum, item) => sum + item.durationMs, 0);

  // Sintetizar la voz del guion actual (Google AI Studio o ElevenLabs) y mostrar el reproductor en la sección Voz (Etapa 3)
  const handleSynthesizeVoice = async (
    voiceName?: string,
    skipUserNotice: boolean = false,
    styleInstructions?: string,
    speed?: number,
    autoChainToVideo: boolean = false,
    forceRegen: boolean = false,
    voiceOpts?: {
      provider?: 'ai-studio' | 'elevenlabs' | 'voicestudio';
      voiceId?: string;
      modelId?: string;
      autoEmociones?: boolean;
      customText?: string;
      stability?: number;
      similarityBoost?: number;
      style?: number;
      projectId?: string;
    }
  ): Promise<{ ok: boolean; error?: string }> => {
    const requestedProjId = voiceOpts?.projectId || activeProject.id;
    const targetProject = projectsRef.current.find((p) => p.id === requestedProjId) || activeProject;
    const targetProjectId = targetProject.id;
    const effectiveProvider: 'ai-studio' | 'elevenlabs' | 'voicestudio' =
      voiceOpts?.provider ||
      (targetProject.vozModo === 'voicestudio' || targetProject.vozOrigen === 'voicestudio'
        ? 'voicestudio'
        : targetProject.vozModo === 'elevenlabs' || targetProject.vozOrigen === 'elevenlabs'
          ? 'elevenlabs'
          : 'ai-studio');
    const isElevenLabs = effectiveProvider === 'elevenlabs';
    const isVoiceStudio = effectiveProvider === 'voicestudio';
    const voice = voiceName || targetProject.vozSeleccionada || 'Achird';
    const effectiveVoiceId = isElevenLabs
      ? (voiceOpts?.voiceId || targetProject.elevenLabsVoiceId || '')
      : isVoiceStudio
        ? (voiceOpts?.voiceId || targetProject.voiceStudioVoiceId || '')
        : '';
    const effectiveModelId = isElevenLabs ? (voiceOpts?.modelId || targetProject.elevenLabsModel || 'eleven_v4') : undefined;
    const effectiveStyle =
      styleInstructions ??
      targetProject.vozEstilo ??
      'Lee en español neutro con tono cálido, natural, cercano y dicción clara';
    const effectiveSpeed = speed ?? targetProject.vozVelocidad ?? 1.0;

    const controller = startProjectController(targetProjectId);

    setLiveToolsFor(targetProjectId, []);
    setLiveThinkingFor(targetProjectId, '');
    setIsGeneratingFor(targetProjectId, true);
    const work = beginProjectWork(
      targetProjectId,
      isVoiceStudio ? 'Locución VoiceStudio' : isElevenLabs ? 'Locución ElevenLabs' : 'Generación de locución'
    );
    let workOk = false;

    updateProjectById(targetProjectId, (prev) => ({
      ...prev,
      vozSeleccionada: voice,
      vozEstilo: effectiveStyle,
      vozVelocidad: effectiveSpeed,
      vozModo: effectiveProvider,
      vozOrigen: effectiveProvider,
      ...(isElevenLabs ? { elevenLabsVoiceId: effectiveVoiceId || prev.elevenLabsVoiceId, elevenLabsModel: effectiveModelId || prev.elevenLabsModel } : {}),
      ...(isVoiceStudio ? { voiceStudioVoiceId: effectiveVoiceId || prev.voiceStudioVoiceId } : {}),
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
              text: isVoiceStudio
                ? `Generar locución local en VoiceStudio con la voz ${voice} (${effectiveSpeed}x)`
                : isElevenLabs
                  ? `Generar locución en ElevenLabs con la voz ${voice} (${effectiveSpeed}x)`
                  : `Generar locución real en Google AI Studio con la voz ${voice} (${effectiveSpeed}x)`
            }
          ]
    }));

    try {
      const res = await fetch('http://localhost:4949/api/voice/synthesize-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          projectId: targetProjectId,
          provider: effectiveProvider,
          voice,
          voiceId: effectiveVoiceId || undefined,
          modelId: effectiveModelId,
          autoEmociones: voiceOpts?.autoEmociones,
          customText: voiceOpts?.customText,
          stability: voiceOpts?.stability,
          similarityBoost: voiceOpts?.similarityBoost,
          style: voiceOpts?.style,
          styleInstructions: effectiveStyle,
          speed: effectiveSpeed,
          title: activeProject.guionData?.titulo || activeProject.titulo,
          escenas: activeProject.guionData?.escenas || [],
          guionMd: activeProject.guionMd || activeProject.guionData?.textoCompletoMd || '',
          forceRegen
        })
      });

      if (!res.ok || !res.body) {
        // The gateway explains some refusals (e.g. a script with no voice-over); show that instead of the bare status.
        const detalle = await res.json().then((j) => (typeof j?.error === 'string' ? j.error : ''), () => '');
        throw new Error(detalle || `Error al sintetizar voz (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulatedTools: ToolCall[] = [];
      let accumulatedThinking = '';
      let avanceBuf = '';
      let ultimoAvance = '';
      let finalTurnEnd: any = undefined;

      while (!isProjectStopped(targetProjectId)) {
        const { done, value } = await reader.read();
        if (done || isProjectStopped(targetProjectId)) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (isProjectStopped(targetProjectId)) break;
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr) continue;

          let ev: any;
          try {
            ev = JSON.parse(jsonStr);
          } catch {
            continue;
          }

          if (ev.type === 'stopped') {
            stoppedProjectsRef.current.add(targetProjectId);
            break;
          } else if (ev.type === 'estilo_ajustes' && ev.camposEstilo) {
            updateProjectById(targetProjectId, (p) => ({ ...p, camposEstilo: ev.camposEstilo }));
          } else if (ev.type === 'thinking_delta' && ev.delta) {
            accumulatedThinking += ev.delta;
            setLiveThinkingFor(targetProjectId, accumulatedThinking);
          } else if (ev.type === 'text_delta' && ev.delta) {
            avanceBuf += ev.delta;
            const { avances, resto } = extraerAvances(avanceBuf);
            avanceBuf = resto;
            for (const texto of avances) {
              if (texto === ultimoAvance) continue;
              ultimoAvance = texto;
              const { cerradas, activas } = partirHerramientasParaAvance(accumulatedTools);
              accumulatedTools = activas;
              setLiveToolsFor(targetProjectId, [...accumulatedTools]);
              const avanceMsg: ChatMessage = {
                id: `msg_avance_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                sender: 'agent',
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                tools: cerradas.length > 0 ? cerradas : undefined,
                text: texto,
                avance: true
              };
              updateProjectById(targetProjectId, (prev) => ({
                ...prev,
                messages: [...(prev.messages || []), avanceMsg]
              }));
            }
          } else if (ev.type === 'trama_event' && ev.event) {
            const se = ev.event;
            if (se.t === 'context') {
              updateProjectById(targetProjectId, (prev) => ({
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
            setLiveToolsFor(targetProjectId, [...accumulatedTools]);
          } else if (ev.type === 'tool_progress') {
            accumulatedTools = accumulatedTools.map((t) =>
              t.id === ev.toolId ? { ...t, progressText: ev.message, avance: ev.avance } : t
            );
            setLiveToolsFor(targetProjectId, [...accumulatedTools]);
          } else if (ev.type === 'tool_complete') {
            accumulatedTools = accumulatedTools.map((t) =>
              t.id === ev.toolId ? { ...t, status: 'completed' as const, output: ev.output } : t
            );
            setLiveToolsFor(targetProjectId, [...accumulatedTools]);
          } else if (ev.type === 'needs_google_auth' || ev.type === 'needs_elevenlabs_auth') {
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
            updateProjectById(targetProjectId, (prev) => ({
              ...prev,
              etapaActual: 'voz',
              seccionActiva: 'voz',
              messages: [...(prev.messages || []), authMsg]
            }));
            return { ok: false, error: ev.type === 'needs_elevenlabs_auth' ? 'Conecta ElevenLabs en Opciones → Voz.' : 'Conecta tu cuenta de Google AI Studio.' };
          } else if (ev.type === 'error') {
            throw new Error(ev.message || (isVoiceStudio ? 'Error en VoiceStudio' : isElevenLabs ? 'Error en ElevenLabs' : 'Error en Google AI Studio'));
          } else if (ev.type === 'done') {
            const finalVoice = ev.voice || voice;
            const finalOrigin: 'ai-studio' | 'elevenlabs' | 'voicestudio' =
              ev.origen === 'voicestudio'
                ? 'voicestudio'
                : ev.origen === 'elevenlabs'
                  ? 'elevenlabs'
                  : 'ai-studio';
            const vozReadyMsg: ChatMessage = {
              id: `msg_voz_ready_${Date.now()}`,
              sender: 'agent',
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
              thinking: accumulatedThinking || undefined,
              tools: accumulatedTools,
              opciones: ev.opciones || [
                'Aprobar voz y pasar al montaje del video',
                'Subir mi propio archivo de audio en Voz',
                finalOrigin === 'voicestudio'
                  ? 'Regenerar locución en VoiceStudio'
                  : finalOrigin === 'elevenlabs'
                    ? 'Regenerar locución en ElevenLabs'
                    : 'Regenerar locución con otra voz de AI Studio'
              ],
              turnEnd: { ...(finalTurnEnd || {}), ok: true, durationMs: Date.now() - work.startedAt },
              text: ev.chatText || `🎙️ **Locución generada con éxito (${finalVoice}).** Escúchala en el reproductor de la sección **Voz**.`
            };

            updateProjectById(targetProjectId, (prev) => ({
              ...prev,
              vozSeleccionada: finalVoice,
              vozModo: finalOrigin,
              vozOrigen: finalOrigin,
              ...(finalOrigin === 'elevenlabs'
                ? { elevenLabsVoiceId: ev.voiceId || effectiveVoiceId || prev.elevenLabsVoiceId, elevenLabsModel: ev.modelId || effectiveModelId || prev.elevenLabsModel }
                : finalOrigin === 'voicestudio'
                  ? { voiceStudioVoiceId: ev.voiceId || effectiveVoiceId || prev.voiceStudioVoiceId }
                  : {}),
              vozGenerada: true,
              archivoVozPropio: ev.audioPath,
              videoFase: undefined, // voz nueva: el próximo montaje se prepara de cero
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
            workOk = true;
            if (finalOrigin === 'elevenlabs') {
              window.dispatchEvent(new CustomEvent('trama_elevenlabs_updated'));
            } else {
              window.dispatchEvent(new CustomEvent('trama_voz_updated'));
            }

            if (autoChainToVideo && ev.audioPath) {
              setTimeout(() => {
                handleStartPipeline(finalVoice, { projectId: targetProjectId });
              }, 500);
            }
          }
        }
      }
      return { ok: workOk };
    } catch (err: any) {
      if (err?.name === 'AbortError' || isProjectStopped(targetProjectId)) {
        return { ok: false, error: 'Síntesis cancelada.' };
      }
      console.error('Error en síntesis de voz:', err);
      const errMsg: ChatMessage = {
        id: `msg_voz_err_${Date.now()}`,
        sender: 'agent',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        text: `⚠️ **No se pudo sintetizar la voz**: ${err.message}`,
        turnEnd: {
          ok: false,
          error: err.message || 'Error en síntesis de voz',
          durationMs: Date.now() - work.startedAt
        },
        // Retry, the other providers, or recording the voice-over oneself: one failing provider never leaves a dead end.
        opciones: opcionesFalloVoz({ proveedor: isElevenLabs ? 'elevenlabs' : isVoiceStudio ? 'voicestudio' : 'ai-studio', voz: voice })
      };
      updateProjectById(targetProjectId, (prev) => ({
        ...prev,
        messages: [...(prev.messages || []), errMsg]
      }));
      return { ok: false, error: err.message || 'Error al sintetizar la voz' };
    } finally {
      finishProjectWork(targetProjectId, work, workOk);
      if (abortControllersRef.current.get(targetProjectId) === controller) {
        clearProjectController(targetProjectId, controller);
        setLiveToolsFor(targetProjectId, []);
        setLiveThinkingFor(targetProjectId, '');
        setIsGeneratingFor(targetProjectId, false);
      }
    }
  };

  // Enviar mensaje al director IA en el proyecto activo (CONEXIÓN REAL CON ANTIGRAVITY - REA STREAMING)
  const handleSendMessage = async (
    text: string, 
    options?: { model?: string; capacity?: string; attachments?: string[] }
  ) => {
    const targetProjectId = activeProject.id;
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
        await handleStartPipeline(activeProject.vozSeleccionada, { resume: true });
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
        .then(() => window.dispatchEvent(new CustomEvent('trama_voz_updated')))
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
      updateProjectById(targetProjectId, (prev) => ({
        ...prev,
        etapaActual: 'voz',
        seccionActiva: 'voz',
        imagenesAdjuntas: [],
        messages: [...(prev.messages || []), userMsg, connectMsg]
      }));
      return;
    }

    // 0. Si el usuario pide abrir ajustes o configurar API Key, ElevenLabs o Modo Creador:
    if (/configurar modo creador|abrir ajustes de modo creador/i.test(cleanText)) {
      openSettingsAt('creador');
      return;
    }
    if (/conectar elevenlabs|opciones.*voz.*elevenlabs|configurar elevenlabs/i.test(cleanText)) {
      openSettingsAt('voz');
      return;
    }
    if (/abrir ajustes|ingresar api key|configurar api key/i.test(cleanText)) {
      openSettingsAt(undefined);
      return;
    }

    // 1. Si ya hay guion y el usuario aprueba el guion o pide sintetizar la voz (AI Studio o ElevenLabs):
    //    NO regenerar otro guion -> pasar a la fase de VOZ y sintetizar la locución real
    if (
      hasExistingGuion &&
      attachmentsToSave.length === 0 &&
      pideSintetizarVoz(cleanText)
    ) {
      const pedido = proveedorPedido(cleanText);
      const pideAiStudio = pedido === 'ai-studio';
      const pideEleven = pedido === 'elevenlabs';
      const pideVoiceStudio = pedido === 'voicestudio' || (!pedido && activeProject.vozModo === 'voicestudio');
      const useEleven = pideEleven || (!pedido && activeProject.vozModo === 'elevenlabs');

      const voiceMatch = cleanText.split(/[^A-Za-zÁÉÍÓÚáéíóúñÑ]+/).find(word => VOCES_AI_STUDIO.has(word.toLowerCase()));
      const actualAi = VOCES_AI_STUDIO.has(String(activeProject.vozSeleccionada || '').toLowerCase()) ? activeProject.vozSeleccionada : 'Achird';
      const matchedVoice = useEleven
        ? (activeProject.vozSeleccionada || 'Bity')
        : (voiceMatch ? voiceMatch.charAt(0).toUpperCase() + voiceMatch.slice(1).toLowerCase() : actualAi);

      updateProjectById(targetProjectId, (prev) => ({
        ...prev,
        imagenesAdjuntas: [],
        messages: [...(prev.messages || []), userMsg]
      }));
      // forceRegen solo si el usuario pide explícitamente "regenerar" o "nueva toma"
      const isExplicitRegen = /regenerar locuci[oó]n|volver a generar|nueva toma/i.test(cleanText);

      await handleSynthesizeVoice(matchedVoice, true, undefined, undefined, false, isExplicitRegen, {
        provider: useEleven ? 'elevenlabs' : pideVoiceStudio ? 'voicestudio' : 'ai-studio'
      });
      return;
    }

    // 2. Si el usuario elige subir su propio archivo de audio / voz propia:
    //    Pasar a la etapa de VOZ en modo subida sin regenerar el guion
    if (
      hasExistingGuion &&
      attachmentsToSave.length === 0 &&
      pideGrabarVozPropia(cleanText)
    ) {
      const guideMsg: ChatMessage = {
        id: `msg_guide_upload_${Date.now() + 1}`,
        sender: 'agent',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        text: `🎙️ **Etapa 3 · Subir tu propio audio de voz:**\nHe abierto la sección **Voz** a la izquierda. Arrastra o selecciona ahí tu archivo de audio (\`.wav\`, \`.mp3\`, \`.m4a\`, \`.ogg\`) y aparecerá inmediatamente el reproductor para escucharlo y continuar al video.`
      };
      updateProjectById(targetProjectId, (prev) => ({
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

    const effectiveAudioPathForCheck = activeProject.archivoVozPropio ||
      (activeProject.audioLocucionUrl?.includes('path=') ? decodeURIComponent(new URL(activeProject.audioLocucionUrl, 'http://localhost').searchParams.get('path') || '') : undefined);
    const sinVoz = capDe(activeProject).voz.requerida === 'no';
    const hasExistingVoz = sinVoz || Boolean(activeProject.vozGenerada || effectiveAudioPathForCheck);
    const hasExistingVideo = Boolean(activeProject.videoGenerado || activeProject.renderPath);
    const isVideoPrepared = Boolean(activeProject.videoProjectPath || activeProject.videoFase === 'preparado' || activeProject.videoFase === 'renderizado' || hasExistingVideo);

    // 3. Si el usuario aprueba la voz o pide pasar al montaje y render de Video 3D (SOLO si ya existe Voz aprobada/generada):
    if (
      hasExistingGuion &&
      hasExistingVoz &&
      attachmentsToSave.length === 0 &&
      /aprobar voz|pasar al montaje|montaje de video|montaje de escenas|continuar a video/i.test(cleanText)
    ) {
      updateProjectById(targetProjectId, (prev) => ({
        ...prev,
        vozGenerada: true,
        etapaActual: 'video',
        seccionActiva: 'video',
        imagenesAdjuntas: [],
        messages: [...(prev.messages || []), userMsg]
      }));
      // Only the button that names the figure approves spending it.
      const aprobados = Number(/^continuar a video y gastar (\d+) cr[eé]ditos$/i.exec(cleanText.trim())?.[1] || 0);
      await handleStartPipeline(activeProject.vozSeleccionada, aprobados ? { creditosAprobados: aprobados } : undefined);
      return;
    }

    // 3.1 Si el usuario pide exportar o renderizar el video final y YA hay composición preparada:
    if (
      hasExistingGuion &&
      hasExistingVoz &&
      isVideoPrepared &&
      /exportar video|exportar el video|iniciar exportaci[oó]n|renderizar video/i.test(cleanText) &&
      !/\b(?:a[ñn]ad\w*|agreg\w*|suma\w*|sumar|pon|ponle|mete\w*|incluy\w*|quit\w*|saca\w*|elimin\w*|cambi\w*|modific\w*|ajust\w*|reajust\w*|rehaz\w*|rehac\w*|mueve\w*|corrig\w*|arregl\w*|mejora\w*|integr\w*|coloca\w*)\b/i.test(cleanText)
    ) {
      updateProjectById(targetProjectId, (prev) => ({
        ...prev,
        seccionActiva: 'video',
        etapaActual: 'video',
        messages: [
          ...(prev.messages || []),
          userMsg,
          {
            id: `msg_exporting_${Date.now()}`,
            sender: 'agent',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            text: '🚀 **Iniciando exportación de alta fidelidad:**\n- Renderizado 3D por aceleración de hardware ANGLE (GPU).\n- Masterización de audio estéreo EBU R128 (-14 LUFS / -1.5 dBTP).\n- Generación de hoja de contactos para auditoría visual.\n\nPuedes seguir el progreso en el monitor superior.'
          }
        ]
      }));
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('trama_trigger_export'));
      }, 300);
      return;
    }

    // 3.2 Opciones rápidas de la etapa Entrega (ver video, abrir carpeta, descargar MP4):
    if (hasExistingVideo && /^ver video final en el reproductor de entrega$/i.test(cleanText)) {
      updateProjectById(targetProjectId, (prev) => ({
        ...prev,
        seccionActiva: 'entrega',
        etapaActual: 'entrega'
      }));
      return;
    }
    if (/^abrir carpeta del proyecto en el finder$/i.test(cleanText)) {
      const folder = activeProject.renderPath?.replace(/[\\/][^\\/]+$/, '') || activeProject.videoProjectPath || activeProject.researchPath;
      if (folder && (window as any).tramaNative?.openPath) {
        (window as any).tramaNative.openPath(folder).catch(() => {});
      }
      return;
    }
    if (hasExistingVideo && /^descargar video mp4$/i.test(cleanText)) {
      updateProjectById(targetProjectId, (prev) => ({
        ...prev,
        seccionActiva: 'entrega',
        etapaActual: 'entrega'
      }));
      return;
    }

    // Detectar si el usuario pide explícitamente modificar el GUION vs conversar / pedir acciones de otra etapa
    const pideEditarVideo = /\b(?:cambia\w*|modifica\w*|ajusta\w*|rehace\w*|rehacer|arregla\w*|mejora\w*|corrige\w*|actualiza\w*|edita\w*|ponle|quita\w*)\b[\s\S]{0,45}\b(?:el\s+video|del\s+video|al\s+video|la\s+animaci[oó]n|las\s+animaciones|el\s+montaje|el\s+render|la\s+composici[oó]n|los\s+efectos\s+visuales|el\s+fondo\s+del\s+video|la\s+c[aá]mara\s+del\s+video)\b/i.test(cleanText);
    const pideCambiarVoz = /\b(?:cambia\w*|modifica\w*|ajusta\w*|repite\w*|regenera\w*|pon|usa\w*)\b[\s\S]{0,40}\b(?:la\s+voz|otra\s+voz|el\s+tono\s+de\s+(?:la\s+)?voz|la\s+velocidad\s+de\s+(?:la\s+)?voz|locutor|narrador)\b/i.test(cleanText);
    const pideCopyOPregunta = /\b(?:descripci[oó]n|descripciones|tiktok|reels?|shorts?|youtube|instagram|linkedin|twitter|x\.com|redes sociales|post|carrusel|copys?|caption|hashtags?|etiquetas|tags|t[ií]tulos? para|miniatura|thumbnail|resumen|explica|expl[ií]came|qu[eé] opinas|qu[eé] te parece|c[oó]mo subo|c[oó]mo publico|dame ideas de|me podr[ií]as dar|puedes darme|ay[uú]dame con)\b/i.test(cleanText)
      || /^[¿?]|(?:\?\s*$)/i.test(cleanText);
    const pideModificarGuion = !pideCopyOPregunta && !pideEditarVideo && !pideCambiarVoz && (
      /\b(?:rehacer|rehace|reescrib\w*|modifica\w*|cambia\w*|ajusta\w*|ampl[ií]a\w*|acorta\w*|agrega\w*|a[ñn]ade\w*|quita\w*|elimina\w*|corrige\w*|mejora\w*|edita\w*|actualiza\w*)\b[\s\S]{0,50}\b(?:el\s+guion|del\s+guion|en\s+el\s+guion|la\s+escena|las\s+escenas|el\s+gancho|el\s+hook|el\s+texto|lo\s+que\s+dice|la\s+frase|el\s+cierre|la\s+introducci[oó]n|la\s+premisa|la\s+partitura|la\s+paleta|el\s+ritmo|la\s+duraci[oó]n|el\s+personaje|la\s+historia|la\s+direcci[oó]n\s+visual|las\s+cifras|los\s+datos|desde\s+cero)\b/i.test(cleanText)
      || /^(?:m[aá]s ritmo|cambiar la paleta|hacer el gancho|ampliar el guion|ajustar el ritmo|modificar la direcci[oó]n visual)/i.test(cleanText)
      || /\b(?:haz(?:lo)?\s+m[aá]s\s+(?:corto|largo|directo|din[aá]mico)|que\s+dure\s+\d+\s*(?:segundos|s|minutos|min))\b/i.test(cleanText)
    );
    const hasNewMediaAttachment = attachmentsToSave.some((a) => a.startsWith('video-path:') || a.startsWith('audio-path:') || a.startsWith('data:audio'));
    const pideIterarVideoLibre = hasNewMediaAttachment || pideEditarVideo || (
      !pideCopyOPregunta && (
        /\b(?:renderiz\w*|rehacer|rehace|regenera\w*|genera\w*|crea\w*|haz|vuelve\s+a\s+hacer|volver\s+a\s+hacer)\b[\s\S]{0,40}\b(?:el\s+video|otro\s+video|un\s+video|el\s+mp4|libre-salida|propio-salida)\b/i.test(cleanText)
        // Una corrección directa («quita eso de…», «cambia la parte de…») sobre un video ya entregado es iterar ese video.
        || /^\s*(?:(?:ok|vale|bueno|mira|oye|pero|y|porfa(?:vor)?)[\s,.:!]+)*(?:quita\w*|saca\w*|elimina\w*|borra\w*|cambia\w*|corrige\w*|arregla\w*|reemplaza\w*|sustituye\w*|agrega\w*|a[ñn]ade\w*|pon(?:le|lo|la)?|modifica\w*|ajusta\w*|acorta\w*|alarga\w*)\b/i.test(cleanText)
        || /\b(?:haz\s+el\s+gancho|hacer\s+el\s+gancho|darle\s+m[aá]s\s+dinamismo|m[aá]s\s+dinamismo|ajusta(?:r)?\s+(?:los\s+)?subt[ií]tulos|cambia\w*\s+(?:la\s+escena|las\s+escenas|el\s+estilo|la\s+m[uú]sica|los\s+subt[ií]tulos|el\s+ritmo|la\s+voz|el\s+audio)|sube\s+el\s+ritmo|reintentar\s+(?:generaci[oó]n\s+libre|edici[oó]n|y\s+corregir)|ya\s+sub[ií]\s+mi\s+grabaci[oó]n|edita(?:r)?\s+el\s+video|fase\s*4)\b/i.test(cleanText)
      )
    );
    const cap = capDe(activeProject);
    const isLibreStyle = cap.modo === 'autonomo';
    const isVideoPropioStyle = cap.modo === 'edicion';
    const isChatOnlyFollowUp = (isLibreStyle || isVideoPropioStyle)
      ? (hasExistingVideo && !pideIterarVideoLibre)
      : (hasExistingGuion && !pideModificarGuion);
    const videoPropioAccion = (isVideoPropioStyle && !isChatOnlyFollowUp && (hasNewMediaAttachment || hasExistingVideo || activeProject.videoPropio?.fase === 'editando' || Boolean(activeProject.videoPropio?.grabaciones?.length)) && !/\b(?:nuevo\s+croquis|otra\s+referencia|otro\s+video\s+viral|ajustar\s+algunas\s+frases)\b/i.test(cleanText))
      ? 'editar'
      : undefined;

    // Determinar si en Modo Creador el usuario aprobó EXPLÍCITAMENTE pasar a producción.
    // Cualquier negación, pregunta, objeción o pedido de revisar/ajustar mantiene la fase de estrategia sin generar video.
    const pideSaltarRec = /\b(?:sin\s+recomendaci[oó]n|genera(?:lo)?\s+directo|ignora(?:r)?\s+(?:la\s+)?recomendaci[oó]n)\b/i.test(cleanText);
    const esObjecionOConsultaCreador = (
      /^(?:no\b|nop\b|nel\b|nah\b|espera\b|aguanta\b|para\b|alto\b|det[eé]n\w*\b|todav[ií]a\s+no\b|a[uú]n\s+no\b)/i.test(cleanText)
      || /\b(?:no\s+(?:generes|hagas|produzcas|crees|empieces|arranques|lances|lo\s+hagas|me\s+gusta|me\s+convence|quiero|apruebo|sigas)|todav[ií]a\s+no|a[uú]n\s+no|antes\s+de\s+(?:decidir|generar|producir|empezar|hacer))\b/i.test(cleanText)
      || /[?¿]/.test(cleanText)
      || /\b(?:por\s*qu[eé]|qu[eé]\s+pas[oó]|no\s+pudiste|expl[ií]ca(?:me)?|dime\s+(?:por\s*qu[eé]|qu[eé]|c[oó]mo)|tienes\s+que\s+revisar|revisa(?:r)?\s+(?:tiktok|mi\s+cuenta|el\s+[uú]ltimo|las\s+m[eé]tricas|tendencias)|verifica(?:r)?|comprueba|sincroniza(?:r)?)\b/i.test(cleanText)
      || /\b(?:otros?\s+(?:\d+|dos|tres|cuatro)?\s*(?:temas?|[aá]ngulos?|ideas?|enfoques?|opciones?)|m[aá]s\s+ideas|otra\s+opci[oó]n|dame\s+otras?|explorar\s+otros|ver\s+otros?|(?:cambia(?:r)?|ajusta(?:r)?)\s+(?:el\s+tema|la\s+idea|el\s+enfoque|el\s+gancho)|prefiero\s+otr[oa]|mejor\s+(?:otro|hazlo\s+sobre|cambia))\b/i.test(cleanText)
    );
    const apruebaCreadorExplicitamente = !esObjecionOConsultaCreador && (
      /\b(?:aplicar|aplica|aprobar|aprueba|apruebo|aceptar|acepta|acepto)\b[\s\S]{0,45}\b(?:recomendaci[oó]n|estrategia|enfoque|propuesta|demo|plan|idea|video|guion|gu[ií]a|ahora|generar|producir)\b/i.test(cleanText)
      || /\b(?:mantener\s+mi\s+tema(?:\s+original)?\s+(?:pero|con)|producir\s+mi\s+idea\s+original)\b/i.test(cleanText)
      || /\b(?:genera(?:r|lo|la)?|hazlo|haz\s+el\s+video|hacer\s+el\s+video|prod[uú]ce(?:lo|la)?|producir|crea(?:r|lo)?\s+(?:el\s+video|ahora)|vamos\s+con\s+(?:es[ea]|est[ea]|(?:tu|la)\s+recomendaci[oó]n)|usa(?:r)?\s+(?:es[ea]|(?:tu|la)\s+recomendaci[oó]n)|adelante|procede|aprobado|apruebo|aprobar|luz\s+verde)\b/i.test(cleanText)
      || /^(?:s[ií]\b|dale\b|va\b|vale\b|ok\b|okay\b|okey\b|listo\b|perfecto\b|genial\b|de\s+acuerdo\b|me\s+parece\s+bien\b|me\s+gusta\b|empieza\b|empezar\b|arranca\b|arrancar\b)/i.test(cleanText)
    );
    const creadorAprobado = Boolean(
      activeProject.modoCreador && (
        activeProject.creadorRecomendacionAprobada ||
        pideSaltarRec ||
        (activeProject.creadorRecomendacion && apruebaCreadorExplicitamente)
      )
    );

    // Un estilo que exige las grabaciones del usuario no produce sin ellas: se pide antes de llamar al servidor.
    if (cap.entradas.grabacionesVideo === 'obligatoria' && !isChatOnlyFollowUp
      && !activeProject.videoPropio?.grabaciones?.length
      && !attachmentsToSave.some((a) => a.startsWith('video-path:'))) {
      updateProjectById(targetProjectId, prev => ({
        ...prev,
        imagenesAdjuntas: [],
        messages: [...(prev.messages || []), userMsg, {
          id: `msg_sin_grabaciones_${Date.now()}`,
          sender: 'agent',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          text: 'Este estilo necesita tus grabaciones de video antes de producir. Súbelas con el clip o arrastrándolas al chat.'
        }]
      }));
      return;
    }

    // Si es el primer mensaje (o un nuevo tema/ajuste de guion), actualizar estado y llamar a /api/ai/generate-stream
    updateProjectById(targetProjectId, prev => {
      const isFirst = !prev.messages || prev.messages.length === 0;
      return {
        ...prev,
        titulo: isFirst ? (text.length > 36 ? text.substring(0, 36) + '...' : text) : prev.titulo,
        etapaActual: isFirst ? (cap.etapas.idea ? 'idea' : 'guion') : prev.etapaActual,
        creadorRecomendacionAprobada: creadorAprobado ? true : prev.creadorRecomendacionAprobada,
        imagenesAdjuntas: [],
        messages: [...(prev.messages || []), userMsg]
      };
    });

    const controller = startProjectController(targetProjectId);

    setLiveToolsFor(targetProjectId, []);
    setLiveThinkingFor(targetProjectId, '');
    setIsGeneratingFor(targetProjectId, true);

    const hayIdea = Boolean(activeProject.ideaData?.titulo || activeProject.ideaData?.tema || activeProject.ideaData?.resumen || activeProject.ideaData?.premisa);
    const elegirEstilosIA = !(activeProject.modoCreador && !creadorAprobado) && debeElegirEstilos({
      texto: text, activos: estilosDe(activeProject), hayIdea, hayGuion: hasExistingGuion, hayVideo: hasExistingVideo, eleccion: activeProject.eleccionEstilos,
      aprobado: creadorAprobado || esModoDirecto(text) || (hayIdea && esAprobacionFase(text, 'idea'))
    });
    const workLabel = (activeProject.modoCreador && !creadorAprobado && !hasExistingGuion && !hasExistingVideo && !(isVideoPropioStyle && activeProject.videoPropio?.croquis?.length))
      ? 'Modo Creador · Análisis de tendencias y recomendación'
      : isVideoPropioStyle && !isChatOnlyFollowUp
        ? (activeProject.videoPropio?.grabaciones?.length || attachmentsToSave.some((a) => a.startsWith('video-path:') || a.startsWith('audio-path:'))
            ? 'Video Propio · Sincronización + Voz Estudio + Edición Dinámica'
            : 'Video Propio · Croquis B/N y Guía de Rodaje')
        : estilosDe(activeProject).length === 0 && !hasExistingGuion && !hasExistingVideo && !pideProducir(text)
          ? 'Conversación'
        : elegirEstilosIA
          ? 'Elección de estilos, idea y guion'
        : isLibreStyle && !isChatOnlyFollowUp
          ? (hasExistingVideo ? 'Modo Libre · Iteración de video por IA' : 'Modo Libre · Generación autónoma de video')
          : isChatOnlyFollowUp
            ? 'Asistente Director en el chat'
            : (hasExistingGuion ? 'Actualización del guion' : 'Generación de idea y guion');
    const work = beginProjectWork(targetProjectId, workLabel);
    let workOk = false;

    try {
      const modelToUse = options?.model || selectedModel;
      const effortToUse = options?.capacity || 'medium';
      updateProjectById(targetProjectId, prev => ({ ...prev, aiModel: modelToUse, aiReasoningEffort: effortToUse }));

      // No style was chosen and a video is wanted: the selected AI picks one, several to mix by scene, or creates a new one.
      let proyecto = activeProject, paquetesCap = estilosUsuarioCap;
      if (elegirEstilosIA) {
        const eligiendo: ToolCall = { id: 't_estilos', name: 'Estilos', target: 'Elegir cómo se verá cada escena', input: {}, status: 'running' };
        setLiveToolsFor(targetProjectId, [eligiendo]);
        const [r, paquetes] = await Promise.all([
          fetch('http://localhost:4949/api/estilos/elegir', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
            body: JSON.stringify({
              projectId: targetProjectId, texto: text, model: modelToUse, effort: effortToUse, formato: activeProject.formato, duracion: activeProject.duracionObjetivo || activeProject.duracionSegundos,
              historial: (activeProject.messages || []).slice(-12).map((m) => ({ sender: m.sender, text: String(m.text || '').slice(0, 900) })),
              hayGrabacion: Boolean(activeProject.videoPropio?.grabaciones?.length) || attachmentsToSave.some((x) => x.startsWith('video-path:'))
            })
          }).then((x) => x.json()),
          fetch('http://localhost:4949/api/estilos-usuario').then((x) => x.json()).then((d) => d.estilos || []).catch(() => estilosUsuarioCap)
        ]);
        if (!r?.success) throw new Error(r?.error || 'La IA no pudo elegir los estilos.');
        const elegidos: (Pick<EstiloCatalogo, 'ref' | 'motor' | 'nombre' | 'version'> & { motivo: string })[] = r.estilos;
        const eleccionEstilos: EleccionEstilos = { origen: 'ia', refs: elegidos.map((e) => e.ref), motivo: r.motivo, ...(r.nuevo ? { nuevo: r.nuevo } : {}) };
        const conEstilos = (p: VideoProject): VideoProject => ({ ...aplicarEstilos(p, elegidos.map((e) => ({ id: e.ref, version: e.version })), elegidos, paquetes), eleccionEstilos });
        const titulo = elegidos.length ? `Usaré ${elegidos.map((e) => `**${e.nombre}**`).join(elegidos.length === 2 ? ' y ' : ', ')}.` : r.nuevo ? `Crearé un estilo nuevo para este video: **${r.nuevo.nombre || 'sin nombre'}**.` : 'Lo haré en creación libre.';
        const detalle = elegidos.length > 1 ? elegidos.map((e) => `- **${e.nombre}:** ${e.motivo}`).join('\n') : r.nuevo?.direccion || '';
        proyecto = conEstilos(activeProject);
        paquetesCap = paquetes;
        setEstilosUsuarioCap(paquetes);
        updateProjectById(targetProjectId, (prev) => {
          const sig = conEstilos(prev);
          return { ...sig, messages: [...(sig.messages || []), {
            id: `msg_estilos_${Date.now()}`, sender: 'agent' as const, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            text: [`${titulo} ${r.motivo || ''}`.trim(), detalle].filter(Boolean).join('\n\n')
          }] };
        });
        setLiveToolsFor(targetProjectId, []);
      }
      const capEnvio = capacidadesDeProyecto(proyecto, paquetesCap);
      const esLibreEnvio = capEnvio.modo === 'autonomo', esPropioEnvio = capEnvio.modo === 'edicion';

      const response = await fetch('http://localhost:4949/api/ai/generate-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          projectId: targetProjectId,
          topic: text,
          attachments: attachmentsToSave,
          model: modelToUse,
          effort: effortToUse,
          style: proyecto.estilo,
          estilos: estilosDe(proyecto),
          estiloPropioId: proyecto.estilo === 'motion-flujo' ? proyecto.estiloPropioId : undefined,
          estiloUsuarioId: proyecto.estiloUsuarioId ?? null,
          camposEstilo: proyecto.estiloUsuarioId ? proyecto.camposEstilo : undefined,
          googleFlow: proyecto.estilo === 'libre' ? Boolean(proyecto.googleFlow) : undefined,
          format: proyecto.formato,
          durationSeconds: proyecto.duracionObjetivo || proyecto.duracionSegundos,
          selectedVoice: proyecto.vozSeleccionada,
          voiceProvider: proyecto.vozModo || 'ai-studio',
          elevenLabsVoiceId: proyecto.elevenLabsVoiceId,
          elevenLabsModel: proyecto.elevenLabsModel,
          voiceStudioVoiceId: proyecto.voiceStudioVoiceId,
          hasExistingGuion,
          historial: (proyecto.messages || []).slice(-12).map((m) => ({ sender: m.sender, text: String(m.text || '').slice(0, 900) })),
          chatOnly: (esLibreEnvio || esPropioEnvio) ? isChatOnlyFollowUp : (isChatOnlyFollowUp && pideCopyOPregunta),
          modoCreador: Boolean(proyecto.modoCreador),
          // Without any connected account there is nothing to choose: Modo Creador works with the niche alone.
          creadorCuentaId: cuentasCreador.length && !cuentasCreador.some((c) => c.conectado)
            ? undefined
            : proyecto.creadorCuentaId || cuentasCreador.find((c) => c.principal)?.id,
          creadorAprobado,
          creadorRecomendacion: proyecto.creadorRecomendacion || undefined,
          grabacionesUsuario: esPropioEnvio ? (proyecto.videoPropio?.grabaciones || []) : undefined,
          grabacionesExplicitas: esPropioEnvio ? Array.isArray(proyecto.videoPropio?.grabaciones) : undefined,
          videoPropioAccion: elegirEstilosIA && esPropioEnvio ? 'editar' : videoPropioAccion,
          estiloNuevo: proyecto.estilo === 'libre' ? proyecto.eleccionEstilos?.nuevo : undefined,
          videoPropioEjemploVoz: esPropioEnvio ? Boolean(proyecto.videoPropioEjemploVoz) : undefined,
          projectContext: {
            etapaActual: proyecto.etapaActual,
            seccionActiva: proyecto.seccionActiva,
            estilo: proyecto.estilo,
            hasIdea: hayIdea,
            hasGuion: hasExistingGuion,
            hasVoz: hasExistingVoz,
            hasVideo: hasExistingVideo,
            videoPreparado: isVideoPrepared,
            vozSeleccionada: proyecto.vozSeleccionada,
            archivoVozPropio: proyecto.archivoVozPropio,
            vozOrigen: proyecto.vozOrigen,
            vozEstudio: proyecto.vozEstudio,
            renderPath: proyecto.renderPath,
            videoRevision: proyecto.videoRevision,
            titulo: proyecto.titulo,
            ideaData: proyecto.ideaData,
            guionData: proyecto.guionData,
            creadorRecomendacion: proyecto.creadorRecomendacion
          }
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
      let finalChatOnly = false;
      let finalDirectorAction: any = null;
      let finalReparto: VideoProject['repartoEstilos'];
      let finalFaseParada: string | undefined;
      let finalCreadorRecomendacion: CreadorRecomendacion | null = null;
      let finalLibreVideo: any = null;
      let finalVideoPropioEntrega: any = null;
      let finalVideoPropioCroquis: any = null;
      let finalVideoPropioFase: string | undefined;
      let finalPedirGrabacion = false;
      let finalResearchPath: string | undefined;
      let finalChatText: string | undefined;
      let avanceBuf = '';
      let ultimoAvance = '';
      let finalOpciones: string[] | undefined;
      let finalTurnEnd: any = undefined;
      let finalContext: { used: number; max: number } | undefined;
      let wasStopped = false;
      let streamError: string | undefined;

      while (!wasStopped && !isProjectStopped(targetProjectId)) {
        const { value, done } = await reader.read();
        if (done || wasStopped || isProjectStopped(targetProjectId)) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (wasStopped || isProjectStopped(targetProjectId)) break;
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr) continue;

          try {
            const ev = JSON.parse(jsonStr);

            if (ev.type === 'error') {
              streamError = ev.message || ev.error || 'El agente no pudo completar el guion';
            } else if (ev.type === 'estilo_ajustes' && ev.camposEstilo) {
              updateProjectById(targetProjectId, (p) => ({ ...p, camposEstilo: ev.camposEstilo }));
            } else if (ev.type === 'thinking_delta' && ev.delta) {
              accumulatedThinking += ev.delta;
              setLiveThinkingFor(targetProjectId, accumulatedThinking);
            } else if (ev.type === 'text_delta' && ev.delta) {
              avanceBuf += ev.delta;
              const { avances, resto } = extraerAvances(avanceBuf);
              avanceBuf = resto;
              for (const texto of avances) {
                if (texto === ultimoAvance) continue;
                ultimoAvance = texto;
                const { cerradas, activas } = partirHerramientasParaAvance(accumulatedTools);
                accumulatedTools = activas;
                setLiveToolsFor(targetProjectId, [...accumulatedTools]);
                const avanceMsg: ChatMessage = {
                  id: `msg_avance_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  sender: 'agent',
                  timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                  tools: cerradas.length > 0 ? cerradas : undefined,
                  text: texto,
                  avance: true
                };
                updateProjectById(targetProjectId, (prev) => ({
                  ...prev,
                  messages: [...(prev.messages || []), avanceMsg]
                }));
              }
            } else if (ev.type === 'draft' && ev.draft) {
              updateProjectById(targetProjectId, prev => ({
                ...prev,
                drafts: {
                  ...(prev.drafts || {}),
                  [ev.draft.path]: ev.draft
                }
              }));
            } else if (ev.type === 'trama_event' && ev.event) {
              const se = ev.event;
              if (se.t === 'context') {
                finalContext = { used: se.used, max: se.max };
                updateProjectById(targetProjectId, prev => ({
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
            } else if (ev.type === 'reparto') {
              finalReparto = ev.reparto;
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
              setLiveToolsFor(targetProjectId, [...accumulatedTools]);
            } else if (ev.type === 'tool_progress') {
              accumulatedTools = accumulatedTools.map(t =>
                t.id === ev.toolId ? { ...t, progressText: ev.message } : t
              );
              setLiveToolsFor(targetProjectId, [...accumulatedTools]);
            } else if (ev.type === 'tool_complete') {
              accumulatedTools = accumulatedTools.map(t =>
                t.id === ev.toolId ? { ...t, status: 'completed' as const, output: ev.output, progressText: undefined } : t
              );
              setLiveToolsFor(targetProjectId, [...accumulatedTools]);
            } else if (ev.type === 'done') {
              finalData = ev.data;
              finalReparto = ev.repartoEstilos || ev.data?.repartoEstilos || finalReparto;
              if (ev.chatOnly) finalChatOnly = true;
              if (ev.faseParada) finalFaseParada = ev.faseParada;
              if (ev.directorAction) finalDirectorAction = ev.directorAction;
              if (ev.creadorRecomendacion) finalCreadorRecomendacion = ev.creadorRecomendacion;
              if (ev.libreVideo) finalLibreVideo = ev.libreVideo;
              if (ev.videoPropioEntrega) finalVideoPropioEntrega = ev.videoPropioEntrega;
              if (ev.videoPropioCroquis) finalVideoPropioCroquis = ev.videoPropioCroquis;
              if (ev.videoPropioFase) finalVideoPropioFase = ev.videoPropioFase;
              if (ev.pedirGrabacion) finalPedirGrabacion = true;
              if (ev.researchPath) finalResearchPath = ev.researchPath;
              if (ev.chatText) finalChatText = ev.chatText;
              if (Array.isArray(ev.opciones)) finalOpciones = ev.opciones;
              if (ev.context) finalContext = ev.context;
              const reportedTokens = ev.tokens && Number.isFinite(ev.tokens.in) && Number.isFinite(ev.tokens.out)
                ? { in: ev.tokens.in, out: ev.tokens.out }
                : undefined;
              if (reportedTokens && (ev.source === 'antigravity-acp' || ev.source === 'gemini-api-direct' || ev.source === 'codex-chatgpt' || ev.source === 'claude-code')) {
                finalTurnEnd = { ...(finalTurnEnd || {}), tokens: reportedTokens, usageSource: ev.source };
              }
              if (!finalTurnEnd) {
                finalTurnEnd = {
                  ok: true,
                  costUsd: ev.costUsd,
                  durationMs: Date.now() - work.startedAt
                };
              }
            }
          } catch (pErr) {
            console.warn('SSE Parse error:', pErr);
          }
        }
      }

      // Procesar cualquier línea restante en el buffer al cerrarse el stream
      if (buffer.trim()) {
        const remainingLines = buffer.split('\n');
        buffer = '';
        for (const line of remainingLines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr) continue;
          try {
            const ev = JSON.parse(jsonStr);
            if (ev.type === 'error') {
              streamError = ev.message || ev.error || 'El agente no pudo completar el guion';
            } else if (ev.type === 'done') {
              finalData = ev.data;
              finalReparto = ev.repartoEstilos || ev.data?.repartoEstilos || finalReparto;
              if (ev.chatOnly) finalChatOnly = true;
              if (ev.faseParada) finalFaseParada = ev.faseParada;
              if (ev.directorAction) finalDirectorAction = ev.directorAction;
              if (ev.creadorRecomendacion) finalCreadorRecomendacion = ev.creadorRecomendacion;
              if (ev.libreVideo) finalLibreVideo = ev.libreVideo;
              if (ev.videoPropioEntrega) finalVideoPropioEntrega = ev.videoPropioEntrega;
              if (ev.videoPropioCroquis) finalVideoPropioCroquis = ev.videoPropioCroquis;
              if (ev.videoPropioFase) finalVideoPropioFase = ev.videoPropioFase;
              if (ev.pedirGrabacion) finalPedirGrabacion = true;
              if (ev.researchPath) finalResearchPath = ev.researchPath;
              if (ev.chatText) finalChatText = ev.chatText;
              if (Array.isArray(ev.opciones)) finalOpciones = ev.opciones;
              if (ev.context) finalContext = ev.context;
            }
          } catch {}
        }
      }

      if (wasStopped || isProjectStopped(targetProjectId)) {
        return;
      }

      if (finalChatText) finalChatText = quitarAvances(finalChatText) || undefined;

      if (streamError) throw new Error(streamError);

      if (finalFaseParada === 'idea') {
        const ideaProp = finalData?.idea;
        const ideaMsg: ChatMessage = {
          id: `msg_${Date.now() + 1}`,
          sender: 'agent',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          thinking: accumulatedThinking || undefined,
          tools: accumulatedTools.length > 0 ? accumulatedTools : undefined,
          opciones: Array.from(new Set<string>(
            (finalOpciones || [
              'Aprobar idea y escribir guion',
              'Ajustar el enfoque o ángulo',
              'Hacerlo directo hasta el video'
            ])
              .map((o: unknown) => String(o || '').replace(/^[-*•\d.)\s]+/, '').trim())
              .filter((o: string) => Boolean(o) && !o.toLowerCase().includes('opciones') && !o.startsWith('<') && !o.endsWith('>'))
          )).slice(0, 4),
          turnEnd: { ...(finalTurnEnd || {}), ok: true, durationMs: Date.now() - work.startedAt },
          text: finalChatText || 'Investigación e idea listas. Revisa el enfoque propuesto y dime si pasamos al guion.'
        };
        updateProjectById(targetProjectId, prev => ({
          ...prev,
          ...(ideaProp ? {
            ideaData: ideaProp,
            titulo: ideaProp.titulo || ideaProp.tema || prev.titulo
          } : {}),
          researchPath: finalResearchPath || prev.researchPath,
          etapaActual: 'idea',
          seccionActiva: 'idea',
          drafts: {},
          contextUsage: finalContext || prev.contextUsage,
          messages: [...(prev.messages || []), ideaMsg]
        }));
        workOk = true;
        setLiveToolsFor(targetProjectId, []);
        setLiveThinkingFor(targetProjectId, '');
        return;
      }

      if (finalChatOnly || (!finalData && isChatOnlyFollowUp)) {
        const chatReplyMsg: ChatMessage = {
          id: `msg_${Date.now() + 1}`,
          sender: 'agent',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          thinking: accumulatedThinking || undefined,
          tools: accumulatedTools.length > 0 ? accumulatedTools : undefined,
          opciones: Array.from(new Set<string>(
            (finalOpciones || [])
              .map((o: unknown) => String(o || '').replace(/^[-*•\d.)\s]+/, '').trim())
              .filter((o: string) => Boolean(o) && !o.toLowerCase().includes('opciones') && !o.startsWith('<') && !o.endsWith('>'))
          )).slice(0, 4),
          turnEnd: { ...(finalTurnEnd || {}), ok: true, durationMs: Date.now() - work.startedAt },
          text: finalChatText || 'Listo.',
          ...(finalVideoPropioCroquis?.escenas?.length ? { croquisImages: finalVideoPropioCroquis.escenas } : {}),
          ...(finalVideoPropioCroquis?.storyboardUrl ? { storyboardUrl: finalVideoPropioCroquis.storyboardUrl } : {}),
          ...(finalVideoPropioCroquis?.audioEjemploCompletoUrl ? { audioEjemploCompletoUrl: finalVideoPropioCroquis.audioEjemploCompletoUrl } : {}),
          ...(finalVideoPropioCroquis?.audioEjemploMeta ? { audioEjemploMeta: finalVideoPropioCroquis.audioEjemploMeta } : {}),
          ...(finalPedirGrabacion ? { pedirGrabacion: true } : {})
        };
        updateProjectById(targetProjectId, prev => {
          const navStage = finalDirectorAction?.type === 'navigate_stage' ? finalDirectorAction.targetStage : undefined;
          const uploadVoice = finalDirectorAction?.type === 'upload_voice';

          // Entrega directa de video generado autónomamente (Estilo LIBRE o VIDEO PROPIO):
          const entregaAutonoma = finalVideoPropioEntrega || finalLibreVideo;
          if (entregaAutonoma?.videoPath && entregaAutonoma?.videoUrl) {
            const API = 'http://localhost:4949';
            const videoUrl = new URL(entregaAutonoma.videoUrl, API).toString();
            const hojaUrl = entregaAutonoma.hojaUrl ? new URL(entregaAutonoma.hojaUrl, API).toString() : undefined;
            // Libre style only: surface idea/script so the Idea and Guion panels are not empty.
            const libreIdea = finalLibreVideo && !finalVideoPropioEntrega ? {
              tema: entregaAutonoma.titulo || prev.ideaData?.tema || '',
              premisa: entregaAutonoma.resumen || prev.ideaData?.premisa || '',
              hook: prev.ideaData?.hook || '',
              enfoque: entregaAutonoma.motorUsado || prev.ideaData?.enfoque || '',
              audiencia: prev.ideaData?.audiencia || '',
              puntosClave: entregaAutonoma.decisionesCreativas?.length
                ? entregaAutonoma.decisionesCreativas
                : (prev.ideaData?.puntosClave || [])
            } : undefined;
            const libreGuion = finalLibreVideo && !finalVideoPropioEntrega
              ? construirGuionLibre(entregaAutonoma.guionTexto || '', entregaAutonoma.titulo || prev.titulo, Number(entregaAutonoma.duration) || 0)
              : null;
            return {
              ...prev,
              ...(libreIdea ? { ideaData: libreIdea } : {}),
              ...(libreGuion ? { guionData: libreGuion } : {}),
              titulo: entregaAutonoma.titulo || prev.titulo,
              researchPath: finalResearchPath || prev.researchPath,
              videoUrl,
              renderPath: entregaAutonoma.videoPath,
              portadaPath: entregaAutonoma.portadaPath,
              hojaPath: entregaAutonoma.hojaPath,
              hojaUrl,
              videoGenerado: true,
              videoRevision: entregaAutonoma.revision,
              videoFase: 'renderizado',
              duracionSegundos: Math.round(entregaAutonoma.duration || prev.duracionSegundos),
              videoMetadata: { ...entregaAutonoma, videoUrl, hojaUrl },
              ...(finalVideoPropioEntrega ? {
                videoPropio: {
                  ...(prev.videoPropio || { fase: 'entregado' }),
                  fase: 'entregado' as const
                }
              } : {}),
              etapaActual: 'entrega',
              seccionActiva: 'entrega',
              etapas: prev.etapas.map(s => ({ ...s, completada: true })),
              drafts: {},
              contextUsage: finalContext || prev.contextUsage,
              messages: [...(prev.messages || []), chatReplyMsg]
            };
          }

          const nextVideoPropio = (finalVideoPropioCroquis || finalVideoPropioFase)
            ? {
                ...(prev.videoPropio || { fase: 'esperando_grabacion' as const }),
                fase: (finalVideoPropioFase as any) || prev.videoPropio?.fase || 'esperando_grabacion',
                ...(finalVideoPropioCroquis ? {
                  titulo: finalVideoPropioCroquis.titulo,
                  storyboardUrl: finalVideoPropioCroquis.storyboardUrl,
                  storyboardPath: finalVideoPropioCroquis.storyboardPath,
                  audioEjemploCompletoUrl: finalVideoPropioCroquis.audioEjemploCompletoUrl,
                  audioEjemploCompletoPath: finalVideoPropioCroquis.audioEjemploCompletoPath,
                  audioEjemploMeta: finalVideoPropioCroquis.audioEjemploMeta || null,
                  croquis: finalVideoPropioCroquis.escenas,
                  referenciaViral: finalVideoPropioCroquis.referenciaViral
                } : {})
              }
            : prev.videoPropio;

          return {
            ...prev,
            ...(finalResearchPath ? { researchPath: finalResearchPath } : {}),
            ...(finalReparto ? { repartoEstilos: finalReparto } : {}),
            ...(finalCreadorRecomendacion ? { creadorRecomendacion: finalCreadorRecomendacion, creadorRecomendacionAprobada: false } : {}),
            ...(nextVideoPropio ? { videoPropio: nextVideoPropio } : {}),
            ...(finalData?.guion ? {
              ...(finalData.idea ? { ideaData: prev.ideaData?.tema ? prev.ideaData : finalData.idea } : {}),
              guionData: finalData.guion,
              guionMd: finalData.guion.textoCompletoMd,
              ...(finalData.voz ? { vozData: finalData.voz } : {}),
              duracionSegundos: finalData.guion.duracionEstimada || prev.duracionSegundos,
              palabras: finalData.guion.palabrasTotales || prev.palabras,
              titulo: finalData.guion.titulo || prev.titulo,
              ...(!finalDirectorAction ? { etapaActual: 'guion' as const, seccionActiva: 'guion' as const } : {})
            } : {}),
            ...(navStage ? { etapaActual: navStage, seccionActiva: navStage } : {}),
            ...(uploadVoice ? { vozModo: 'custom-upload', vozOrigen: 'custom-upload', etapaActual: 'voz', seccionActiva: 'voz' } : {}),
            drafts: {},
            contextUsage: finalContext || prev.contextUsage,
            messages: [...(prev.messages || []), chatReplyMsg]
          };
        });
        workOk = true;
        setLiveToolsFor(targetProjectId, []);
        setLiveThinkingFor(targetProjectId, '');

        // Ejecutar acción del Director si la secuencia y la intención lo solicitaron:
        if (!finalDirectorAction && finalData?.guion && !cap.etapas.guion) {
          // Un estilo sin etapa de guion no se detiene a aprobarlo: continúa solo hacia la voz.
          setTimeout(() => handleTriggerRender({ projectId: targetProjectId }), 150);
        } else if (finalDirectorAction?.type === 'synthesize_voice') {
          setTimeout(() => {
            const proyectoActual = projectsRef.current.find((p) => p.id === targetProjectId) || activeProject;
            handleSynthesizeVoice(
              finalDirectorAction.voice || proyectoActual.vozSeleccionada,
              true,
              finalDirectorAction.styleInstructions,
              finalDirectorAction.speed,
              false,
              Boolean(finalDirectorAction.forceRegen || finalData?.guion),
              {
                projectId: targetProjectId,
                ...(finalData?.voz?.textoFonetico ? { customText: finalData.voz.textoFonetico } : {})
              }
            );
          }, 150);
        } else if (finalDirectorAction?.type === 'prepare_video') {
          setTimeout(() => {
            const proyectoActual = projectsRef.current.find((p) => p.id === targetProjectId) || activeProject;
            handleStartPipeline(proyectoActual.vozSeleccionada, {
              regenerate: Boolean(finalDirectorAction.regenerate),
              visualNote: finalDirectorAction.visualNote,
              mejorarVoz: finalDirectorAction.mejorarVoz,
              soloVoz: Boolean(finalDirectorAction.soloVoz),
              projectId: targetProjectId
            });
          }, 150);
        } else if (finalDirectorAction?.type === 'enhance_voice') {
          setTimeout(() => handleMejorarVoz(targetProjectId, finalDirectorAction.mejorarVoz), 150);
        } else if (finalDirectorAction?.type === 'export_video') {
          updateProjectById(targetProjectId, prev => ({ ...prev, etapaActual: 'video', seccionActiva: 'video' }));
          setTimeout(() => {
            window.dispatchEvent(new CustomEvent('trama_trigger_export'));
          }, 250);
        }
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
        thinking: accumulatedThinking || thinking || undefined,
        tools: accumulatedTools,
        opciones: Array.from(new Set<string>(
          (finalOpciones || finalData.opciones || [
            `Aprobar guion y generar locución con ${activeProject.vozSeleccionada}`,
            'Subir mi propio archivo de audio en Voz',
            'Hacer el gancho de los primeros 3 segundos más directo',
            'Ajustar el ritmo o añadir más métricas verificadas'
          ])
            .map((o: unknown) => String(o || '').replace(/^[-*•\d.)\s]+/, '').trim())
            .filter((o: string) => Boolean(o) && !o.toLowerCase().includes('opciones') && !o.startsWith('<') && !o.endsWith('>'))
        )).slice(0, 4),
        turnEnd: { ...(finalTurnEnd || {}), ok: true, durationMs: Date.now() - work.startedAt },
        text: finalChatText || `Guion listo: ${guion.escenas.length} escenas. Revísalo y dime si lo apruebas o qué cambio.`
      };

      updateProjectById(targetProjectId, prev => {
        // Como se ha creado o modificado explícitamente el guion (Etapa 2), la secuencia vuelve a situarse en 'guion'
        // para que el usuario apruebe el nuevo texto y regenere la voz antes del montaje de video.
        const hadDownstreamStages = Boolean(prev.vozGenerada || prev.videoGenerado);
        return {
          ...prev,
          ideaData: idea,
          guionData: guion,
          ...(finalReparto ? { repartoEstilos: finalReparto } : {}),
          researchPath: finalData.researchPath,
          vozData: voz,
          guionMd: guion.textoCompletoMd,
          duracionSegundos: guion.duracionEstimada || prev.duracionSegundos,
          palabras: guion.palabrasTotales || prev.palabras,
          titulo: guion.titulo || prev.titulo,
          vozGenerada: hadDownstreamStages ? false : prev.vozGenerada,
          videoGenerado: hadDownstreamStages ? false : prev.videoGenerado,
          videoFase: hadDownstreamStages ? undefined : prev.videoFase,
          etapaActual: 'guion',
          seccionActiva: 'guion',
          drafts: {},
          contextUsage: finalContext || prev.contextUsage,
          messages: [...(prev.messages || []), agentMsg]
        };
      });
      workOk = true;

      setLiveToolsFor(targetProjectId, []);
      setLiveThinkingFor(targetProjectId, '');

      // Detección de Intención de Renderizado Continuo (solo si el usuario pide explícitamente ejecutar todo de corrido sin pausar):
      const isContinuousPipeline = /\b(?:de\s+corrido|sin\s+pausa\w*|autom[aá]ticamente\s+todo|guion\s+voz\s+y\s+video|hazlo\s+todo\s+completo)\b/i.test(text);
      if (isContinuousPipeline) {
        setTimeout(() => {
          handleSynthesizeVoice(activeProject.vozSeleccionada, false, undefined, undefined, true, false, { projectId: targetProjectId });
        }, 600);
      } else if (!cap.etapas.guion) {
        // Un estilo sin etapa de guion no se detiene a aprobarlo: continúa solo hacia la voz.
        setTimeout(() => handleTriggerRender({ projectId: targetProjectId }), 600);
      }

    } catch (err: any) {
      if (err?.name === 'AbortError' || isProjectStopped(targetProjectId)) {
        return;
      }
      console.error('Error al generar:', err);
      const isQuota = /cuota|quota|limit reached|429|resource_exhausted/i.test(err.message || '');
      const errMsg: ChatMessage = {
        id: `msg_err_${Date.now()}`,
        sender: 'agent',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        text: isQuota
          ? `⚠️ **Límite de Cuota de Antigravity Alcanzado (Error 429)**\n\n${err.message}\n\n💡 **Solución rápida sin esperar los 2 días:**\n1. Consigue una API Key gratuita en [Google AI Studio](https://aistudio.google.com/apikey).\n2. Haz clic en **⚙️ Abrir Ajustes para ingresar API Key** (o ve a Ajustes → Google AI Studio).\n3. Pega tu API Key y haz clic en **Guardar Key**. TRAMA Studio la usará inmediatamente para generar tus videos sin límite de Antigravity.`
          : `⚠️ **Aviso de Generación**: No se pudo completar la petición con el backend (${err.message}). Se mantendrá el borrador local.`,
        turnEnd: {
          ok: false,
          error: err.message || 'Error de generación',
          durationMs: Date.now() - work.startedAt
        },
        opciones: isQuota ? ['⚙️ Abrir Ajustes para ingresar API Key'] : []
      };
      updateProjectById(targetProjectId, prev => ({
        ...prev,
        drafts: {},
        messages: [...(prev.messages || []), errMsg]
      }));
      setLiveToolsFor(targetProjectId, []);
      setLiveThinkingFor(targetProjectId, '');
    } finally {
      finishProjectWork(targetProjectId, work, workOk);
      if (abortControllersRef.current.get(targetProjectId) === controller) {
        clearProjectController(targetProjectId, controller);
        setIsGeneratingFor(targetProjectId, false);
      }
    }
  };

  // Steer: Enviar instrucción en mitad del turno activo ("Enter le llega ya, en mitad del turno")
  const handleSteerMessage = async (text: string) => {
    const targetProjectId = activeProject.id;
    const steerUserMsg: ChatMessage = {
      id: `msg_steer_${Date.now()}`,
      sender: 'user',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      text
    };
    updateProjectById(targetProjectId, prev => ({
      ...prev,
      messages: [...(prev.messages || []), steerUserMsg]
    }));
    try {
      await fetch('http://localhost:4949/api/ai/steer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: targetProjectId, text })
      });
    } catch (err) {
      console.warn('Error enviando steer:', err);
    }
  };

  // Stop: Detener respuesta en curso solo en el proyecto activo (sin afectar otros chats simultáneos)
  const handleStopGeneration = async () => {
    const targetProjectId = activeProject.id;
    stoppedProjectsRef.current.add(targetProjectId);
    const activeController = abortControllersRef.current.get(targetProjectId);
    if (activeController) {
      activeController.abort();
      abortControllersRef.current.delete(targetProjectId);
    }

    const currentLiveTools = liveToolsByProject[targetProjectId] || [];
    const currentLiveThinking = liveThinkingByProject[targetProjectId] || '';
    const activeWork = activeWorkRef.current[targetProjectId];

    const toolsSnapshot = currentLiveTools.map(t =>
      t.status === 'running' ? { ...t, status: 'failed' as const, output: 'Detenido por el usuario' } : t
    );
    const thinkingSnapshot = currentLiveThinking;

    setIsGeneratingFor(targetProjectId, false);
    setLiveToolsFor(targetProjectId, []);
    setLiveThinkingFor(targetProjectId, '');

    const stoppedMsg: ChatMessage = {
      id: `msg_stop_${Date.now()}`,
      sender: 'agent',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      thinking: thinkingSnapshot || undefined,
      tools: toolsSnapshot.length > 0 ? toolsSnapshot : undefined,
      text: '⏹ **Turno detenido por el usuario.** Puedes enviar una nueva instrucción o ajustar el enfoque cuando quieras.',
      turnEnd: {
        ok: false,
        error: 'Turno detenido por el usuario.',
        durationMs: activeWork ? Date.now() - activeWork.startedAt : undefined
      }
    };

    updateProjectById(targetProjectId, prev => ({
      ...prev,
      drafts: {},
      messages: [...(prev.messages || []), stoppedMsg]
    }));

    try {
      await fetch('http://localhost:4949/api/ai/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: targetProjectId, id: targetProjectId })
      });
    } catch (err) {
      console.warn('Error deteniendo generación:', err);
    }
  };

  /** Studio voice before there is a video: the project's recording is replaced by its improved take. */
  const handleMejorarVoz = async (projectId: string, modo?: string | boolean) => {
    const proyecto = projectsRef.current.find((p) => p.id === projectId);
    if (!proyecto?.archivoVozPropio) return;
    setIsGeneratingFor(projectId, true);
    const decir = (text: string, opciones?: string[]) => ({
      id: `msg_voz_estudio_${Date.now()}`, sender: 'agent' as const, timestamp: new Date().toLocaleTimeString(), text, ...(opciones ? { opciones } : {})
    });
    try {
      const res = await fetch('http://localhost:4949/api/voice/estudio', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, audioPath: proyecto.archivoVozPropio, modo: typeof modo === 'string' ? modo : undefined })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Error al mejorar la voz.');
      updateProjectById(projectId, (p) => ({
        ...p, archivoVozPropio: data.audioPath, audioLocucionUrl: data.audioUrl, vozDuracion: data.duration, vozEstudio: true, videoFase: undefined,
        etapaActual: 'voz', seccionActiva: 'voz',
        messages: [...p.messages, decir(`🎙️ **${data.resumenVoz}**\n\nEscúchala en la etapa **Voz**; tu grabación original se conserva.`, ['Aprobar voz y pasar al montaje del video'])]
      }));
    } catch (err) {
      updateProjectById(projectId, (p) => ({ ...p, messages: [...p.messages, decir(`No pude mejorar tu voz: ${err instanceof Error ? err.message : String(err)}`)] }));
    } finally {
      setIsGeneratingFor(projectId, false);
    }
  };

  const handleStartPipeline = async (_voiceName?: string, opts?: { resume?: boolean; auto?: boolean; regenerate?: boolean; visualNote?: string; mejorarVoz?: string | boolean; soloVoz?: boolean; projectId?: string; creditosAprobados?: number }) => {
    const currentProjects = projectsRef.current;
    const requestedId = opts?.projectId || activeProjectId;
    const project = currentProjects.find(p => p.id === requestedId) || activeProject;
    const targetProjectId = project.id;
    const update = (fn: (p: VideoProject) => VideoProject) => updateProjectById(targetProjectId, fn);

    const effectiveAudioPath = project.archivoVozPropio || 
      (project.audioLocucionUrl?.includes('path=') ? decodeURIComponent(new URL(project.audioLocucionUrl, 'http://localhost').searchParams.get('path') || '') : undefined);

    const sinVoz = capDe(project).voz.requerida === 'no';
    if (!effectiveAudioPath && !sinVoz) {
      const vozObligatoria = capDe(project).voz.requerida === 'obligatoria';
      update(p => ({...p, etapaActual: 'voz', seccionActiva: 'voz', messages: [...p.messages, {
        id: `video_voice_${Date.now()}`, sender: 'agent', timestamp: new Date().toLocaleTimeString(),
        text: vozObligatoria
          ? 'Este estilo necesita una voz antes de producir el video.'
          : 'Primero genera o sube la voz del guion y apruébala. El montaje utiliza ese archivo sin volver a sintetizarlo.'
      }]}));
      return;
    }
    const controller = startProjectController(targetProjectId);
    setIsGeneratingFor(targetProjectId, true);
    const work = beginProjectWork(targetProjectId, 'Preparación y render del video');
    let workOk = false;
    let composicionLista = false;
    let reintentoAuto = false;
    let accumulatedVideoTools: ToolCall[] = [];
    const toolStickersId = `t_stickers_${Date.now()}`;
    const toolAlignId = `t_align_${Date.now()}`;
    const initialTools: ToolCall[] = [{
      id: toolAlignId,
      name: sinVoz ? 'Preparación' : 'Alineación de voz',
      target: 'Guion aprobado → recursos → autoría de escenarios',
      status: 'running',
      input: {projectId:project.id,voice:effectiveAudioPath}
    }];
    accumulatedVideoTools = [...initialTools];
    setLiveToolsFor(targetProjectId, accumulatedVideoTools);
    setLiveThinkingFor(targetProjectId, project.estilo === 'cine-secuencia' ? 'Revisando tomas, uniones y créditos...' : project.estilo === 'tutorial-web' ? 'Recortando silencios de la voz y anclando cada acción del cursor a su palabra...' : project.estilo === 'motion-flujo' ? 'Recortando silencios y anclando cada movimiento de la partitura a su palabra...' : project.estilo === 'cartoon-3d' ? 'Midiendo la voz palabra por palabra y auditando la historia con la voz real...' : 'Construyendo y auditando escenas 3D; el render comenzará después...');
    update(p => ({
      ...p,
      ...(sinVoz ? {} : { archivoVozPropio: effectiveAudioPath, vozGenerada: true }),
      etapaActual:'video',
      seccionActiva:'video'
    }));
    try {
      // 1. Preparar Composición 3D
      const preparar = async () => {
      update(p => ({ ...p, videoFase: 'preparando' }));
      const response = await fetch('http://localhost:4949/api/video/projects/prepare-stream', {
        method: 'POST', headers: {'Content-Type':'application/json'}, signal: controller.signal,
        body: JSON.stringify({
          projectId: project.id,
          model: selectedModel,
          effort: project.aiModel === selectedModel ? project.aiReasoningEffort : undefined,
          title: project.titulo,
          format: project.formato,
          style: project.estilo,
          estilos: estilosDe(project),
          repartoEstilos: project.repartoEstilos,
          estiloUsuarioId: project.estiloUsuarioId ?? null,
          camposEstilo: project.estiloUsuarioId ? project.camposEstilo : undefined,
          regenerate: Boolean(opts?.regenerate),
          reauthorVisuals: Boolean(opts?.regenerate) && !opts?.soloVoz,
          mejorarVoz: opts?.mejorarVoz || undefined,
          soloVoz: opts?.soloVoz || undefined,
          creditosAprobados: opts?.creditosAprobados,
          vozCine: project.estilo === 'cine-secuencia' ? {
            voiceProvider: project.vozModo, selectedVoice: project.vozSeleccionada, elevenLabsVoiceId: project.elevenLabsVoiceId, elevenLabsModel: project.elevenLabsModel,
            voiceStudioVoiceId: project.voiceStudioVoiceId, estiloInstruccion: project.vozEstilo, speed: project.vozVelocidad
          } : undefined,
          vozEstudio: project.vozEstudio,
          steeredNotes: opts?.visualNote ? [opts.visualNote] : undefined,
          historial: opts?.visualNote ? project.messages.filter(m => m.sender === 'user').slice(-6).map(m => String(m.text || '').slice(0, 500)) : undefined,
          character: project.guionData?.character || (project as any).character,
          characterQuery: (project as any).character?.name || project.guionData?.character?.name || undefined,
          ...(() => {
            const nombre = String((project as any).character?.name || project.guionData?.character?.name || '').trim();
            const textos = project.messages.filter(m => m.sender === 'user').map(m => m.text || '');
            const pedido = !!nombre && textos.some(t => new RegExp(`\\b${nombre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(t));
            // «las imágenes están en gifrey cat mascot, para que…» → carpeta que el usuario señaló
            let carpeta: string | undefined;
            for (const t of textos) {
              const m = /(?:est[aá]n?|encuentran?|carpeta|folder)\s+(?:en|llamada|:)?\s*(?:la carpeta\s+)?["“«]?([^,.\n"”»]{3,60}?)["”»]?\s*(?:,|\.|\n|\s+para\b|\s+y\b|$)/i.exec(t);
              if (m) carpeta = m[1].trim();
            }
            const msgPedido = textos.filter(t => nombre && new RegExp(nombre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(t)).slice(-1)[0] || '';
            return { characterPedido: pedido, characterCarpeta: carpeta, characterDescripcion: msgPedido.slice(0, 700) };
          })(),
          characterPath: (project as any).character?.sourcePath,
          audioPath: effectiveAudioPath,
          researchPath: project.researchPath,
          ideaData: project.ideaData,
          recursosInvestigacion: project.recursosInvestigacion,
          guionEscenas: project.guionData?.escenas,
          subtitulos: project.guionData?.subtitulos,
          guionMd: project.guionMd || project.guionData?.textoCompletoMd,
          workspace: undefined
        })
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || 'No se pudo crear la composición.');
      }
      if (!response.body) throw new Error('El servidor no devolvió el avance de preparación.');
      const prepareReader = response.body.getReader();
      const prepareDecoder = new TextDecoder();
      let prepareBuffer = '';
      let prepareThinking = '';
      let result: any = null;
      while (true) {
        const {value, done} = await prepareReader.read();
        if (done) break;
        prepareBuffer += prepareDecoder.decode(value, {stream:true}).replace(/\r\n/g, '\n');
        let boundary;
        while ((boundary = prepareBuffer.indexOf('\n\n')) >= 0) {
          const block = prepareBuffer.slice(0,boundary);
          prepareBuffer = prepareBuffer.slice(boundary+2);
          const line = block.split('\n').find(item=>item.startsWith('data:'));
          if (!line) continue;
          let event: any;
          try { event=JSON.parse(line.slice(5).trim()); } catch { continue; }
          if (event.type==='error') throw new Error(event.message || 'Falló la preparación visual.');
          if (event.type==='done') result=event.data;
          if (event.type==='thinking_delta' && event.delta) {
            prepareThinking+=event.delta;
            setLiveThinkingFor(targetProjectId,prepareThinking);
          }
          if (event.type==='tool_start') {
            accumulatedVideoTools=[...accumulatedVideoTools.filter(tool=>tool.id!==event.tool.id),{...event.tool,status:'running'}];
            setLiveToolsFor(targetProjectId,[...accumulatedVideoTools]);
          }
          if (event.type==='tool_progress') {
            accumulatedVideoTools=accumulatedVideoTools.map(tool=>tool.id===event.toolId?{...tool,progressText:event.message}:tool);
            setLiveToolsFor(targetProjectId,[...accumulatedVideoTools]);
          }
          if (event.type==='tool_complete') {
            accumulatedVideoTools=accumulatedVideoTools.map(tool=>tool.id===event.toolId?{...tool,status:'completed' as const,output:event.output,images:event.images||tool.images,progressText:undefined}:tool);
            setLiveToolsFor(targetProjectId,[...accumulatedVideoTools]);
          }
          if (event.type==='imagen_generada' && event.url) {
            // Imagen generada durante la producción (p. ej. una pose nueva con Nano Banana): se muestra en el chat al momento.
            update(p => ({
              ...p,
              messages: [...p.messages, {
                id: `imagen_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                sender: 'agent' as const,
                timestamp: new Date().toLocaleTimeString(),
                attachments: [event.url],
                text: `🎨 **${event.titulo || 'Imagen generada'}**${event.detalle ? `\n${event.detalle}` : ''}`
              }]
            }));
          }
        }
      }
      if (!result) throw new Error('La conexión terminó antes de completar la preparación visual.');
      if (result.necesitaAprobacion) {
        const { creditos, clips } = result.necesitaAprobacion;
        update(p => ({ ...p, videoFase: undefined, messages: [...p.messages, {
          id: `video_creditos_${Date.now()}`, sender: 'agent', timestamp: new Date().toLocaleTimeString(), tools: [...accumulatedVideoTools],
          opciones: [`Continuar a video y gastar ${creditos} créditos`, 'Cambiar la secuencia'],
          text: `Hay ${clips} ${clips === 1 ? 'clip' : 'clips'} por generar en Google Flow: **${creditos} créditos**. No he gastado nada; dime si sigo.`
        }] }));
        return false;
      }
      
      accumulatedVideoTools = [...accumulatedVideoTools.filter(tool=>tool.id!==toolAlignId),
        ...(project.estilo === 'tutorial-web' || project.estilo === 'motion-flujo' || project.estilo === 'cartoon-3d' || sinVoz ? [] : [{
          id: toolStickersId,
          name: 'Bash',
          target: 'python3 -B scripts/sticker.py <poses> --lado 840',
          status: 'completed',
          input: { script: 'scripts/sticker.py', poses: result.manifest.character?.poses || {} },
          output: result.manifest.character
            ? `Poses de ${result.manifest.character.name || 'personaje'} recortadas con Pillow (borde de sticker irregular blanco en lienzo 960x960 en public/character/).`
            : 'Video sin personaje configurado.'
        } as ToolCall]),
        {
          id: toolAlignId,
          name: sinVoz ? 'Preparación' : 'Alineación de voz',
          target: sinVoz ? 'Tomas, uniones y créditos' : 'Locución aprobada y cortes de escena',
          status: 'completed',
          input: { timing: result.manifest.timing },
          output: sinVoz ? 'Secuencia revisada.' : result.manifest.timing === 'phonetic-alignment' ? 'Cortes fonéticos alineados palabra por palabra con la voz aprobada.' : `Duraciones estimadas: ${result.manifest.production?.alignmentWarning || 'sin alineación medida'}`
        }
      ];
      setLiveToolsFor(targetProjectId, [...accumulatedVideoTools]);

      update(p => ({
        ...p,
        videoProjectPath: result.projectDir,
        videoRevision: result.manifest.revision,
        videoFase: 'preparado',
        ...(result.vozEstudio ? {
          archivoVozPropio: result.vozEstudio.audioPath,
          audioLocucionUrl: new URL(result.vozEstudio.audioUrl, 'http://localhost:4949').toString(),
          vozEstudio: true
        } : {}),
        messages: [
          ...p.messages,
          {
            id: `video_rendering_${Date.now()}`,
            sender: 'agent',
            timestamp: new Date().toLocaleTimeString(),
            tools: [...accumulatedVideoTools],
            text: estilosDe(project).length > 1
              ? 'Las tomas de cada estilo están escritas. Las renderizo y las uno sobre la voz.'
              : sinVoz
              ? 'La secuencia está lista. Genero los clips que falten, uno a continuación del otro, y los monto con color y sonido.'
              : project.estilo === 'cartoon-3d'
              ? `🎞️ **Historia cuadrada con la voz.** Renderizando el corto con three.js (tinta, lente, bloom, grade) y luego el sonido: efectos sintetizados y la banda bajo la voz…`
              : project.estilo === 'motion-flujo'
              ? `🌊 **Partitura anclada a la voz.** Renderizando el motion graphics: cada entrada, acción y transición cae en su palabra…`
              : project.estilo === 'tutorial-web'
              ? `🖱️ **Voz recortada y anclada.** Abriendo Chrome para grabar cada escena: el cursor llega antes y cada clic cae en la palabra que lo nombra…`
              : `🎬 **Composición 3D preparada.** Iniciando renderizado de alta fidelidad con Remotion y WebGL (ANGLE) y codificación multi-hilo en CPU…`
          }
        ]
      }));

      };

      // 2. Ejecutar inmediatamente el renderizado real
      const renderizar = () => {
        setLiveThinkingFor(targetProjectId, project.estilo === 'cine-secuencia' ? 'Generando los clips que falten y montando la escena...' : project.estilo === 'tutorial-web' ? 'Grabando la web en Chrome...' : project.estilo === 'motion-flujo' ? 'Renderizando el motion graphics y midiendo su movimiento cuadro a cuadro...' : project.estilo === 'cartoon-3d' ? 'Renderizando el corto cartoon 3D y comprobándolo cuadro a cuadro...' : 'Renderizando video 3D (GPU ANGLE + CPU multi-core)...');
        return fetch(`http://localhost:4949/api/video/projects/${encodeURIComponent(project.id)}/render`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({})
        });
      };

      // Reintento: si la composición ya quedó preparada, se retoma desde el render (sin guion, voz ni autoría).
      // Si el servidor dice que hay que preparar de nuevo (audio cambiado, composición incompleta), se prepara.
      let renderRes: Response | null = null;
      if (opts?.resume && project.videoFase === 'preparado' && project.videoProjectPath) {
        accumulatedVideoTools = accumulatedVideoTools.filter(tool => tool.id !== toolAlignId);
        setLiveToolsFor(targetProjectId, [...accumulatedVideoTools]);
        update(p => ({ ...p, messages: [...p.messages, {
          id: `video_rendering_${Date.now()}`, sender: 'agent', timestamp: new Date().toLocaleTimeString(),
          text: '🔁 **Retomando desde el render.** La composición ya estaba preparada; no rehago guion, voz ni escenas.'
        }]}));
        renderRes = await renderizar();
        if (renderRes.status === 409) {
          const err = await renderRes.clone().json().catch(() => ({} as any));
          if (!/en curso|ocupado|renderizando|grabando/i.test(String(err.error || ''))) renderRes = null;
        }
      }
      if (!renderRes) {
        if (await preparar() === false) { workOk = true; return; }
        renderRes = await renderizar();
      }
      composicionLista = true;

      if (!renderRes.ok) {
        const errData = await renderRes.json().catch(() => ({}));
        throw new Error(errData.error || `Error ${renderRes.status} al renderizar el video.`);
      }

      if (!renderRes.body) throw new Error('El servidor no devolvió el stream de renderizado.');

      const reader = renderRes.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let renderCompletedData: any = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
        let boundary;
        while ((boundary = buffer.indexOf('\n\n')) >= 0) {
          const block = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const dataLine = block.split('\n').find(l => l.startsWith('data:'));
          if (dataLine) {
            try {
              const data = JSON.parse(dataLine.slice(5).trim());
              if (data.type === 'tool_start') {
                const existing = accumulatedVideoTools.find(t => t.id === data.tool.id);
                if (existing) {
                  accumulatedVideoTools = accumulatedVideoTools.map(t => t.id === data.tool.id ? { ...t, ...data.tool } : t);
                } else {
                  accumulatedVideoTools.push(data.tool);
                }
                setLiveToolsFor(targetProjectId, [...accumulatedVideoTools]);
              } else if (data.type === 'tool_progress') {
                accumulatedVideoTools = accumulatedVideoTools.map(t =>
                  t.id === data.toolId ? { ...t, progressText: data.message } : t
                );
                setLiveToolsFor(targetProjectId, [...accumulatedVideoTools]);
              } else if (data.type === 'tool_complete') {
                accumulatedVideoTools = accumulatedVideoTools.map(t =>
                  t.id === data.toolId ? { ...t, status: 'completed' as const, output: data.output, progressText: undefined } : t
                );
                setLiveToolsFor(targetProjectId, [...accumulatedVideoTools]);
              } else if (data.type === 'progress') {
                if (data.stage === 'cola' && data.message) {
                  setLiveThinkingFor(targetProjectId, data.message);
                } else {
                  const stageNames: Record<string, string> = {
                    cola: 'En cola de render (esperando su turno automáticamente)',
                    grabar: 'Grabando la web en Chrome con el cursor sincronizado a la voz',
                    montar: 'Uniendo escenas, voz y clics',
                    bundle: 'Empaquetando composición 3D',
                    render: 'Renderizando fotogramas con Remotion y WebGL (ANGLE)',
                    master: 'Masterizando sonoridad estéreo EBU R128 (-16 LUFS)',
                    cover: 'Inyectando fotograma de apertura en MP4',
                    audit: 'Generando hoja de contactos para auditoría visual'
                  };
                  const pct = Math.round((Number(data.progress) || 0) * 100);
                  const desc = stageNames[data.stage] || 'Procesando video';
                  setLiveThinkingFor(targetProjectId, `${desc} (${pct}%)`);
                }
              } else if (data.type === 'done') {
                renderCompletedData = data;
              } else if (data.type === 'error') {
                throw new Error(data.message || 'Error en render');
              }
            } catch (e) {
              if (!(e instanceof SyntaxError)) throw e;
            }
          }
        }
      }

      if (!renderCompletedData) throw new Error('La conexión terminó antes de confirmar el render. No se publicó un video nuevo.');
      if (renderCompletedData) {
        setLiveToolsByProject(prev => ({
          ...prev,
          [targetProjectId]: [...accumulatedVideoTools]
        }));
        const API = 'http://localhost:4949';
        const videoUrl = new URL(renderCompletedData.videoUrl, API).toString();
        const hojaUrl = renderCompletedData.hojaUrl ? new URL(renderCompletedData.hojaUrl, API).toString() : undefined;

        update(p => ({
          ...p,
          videoUrl,
          renderPath: renderCompletedData.videoPath,
          portadaPath: renderCompletedData.portadaPath,
          hojaPath: renderCompletedData.hojaPath,
          hojaUrl,
          videoGenerado: true,
          videoFase: 'renderizado',
          duracionSegundos: renderCompletedData.duration,
          videoMetadata: { ...renderCompletedData, videoUrl, hojaUrl },
          etapaActual: 'entrega',
          seccionActiva: 'entrega',
          etapas: p.etapas.map(s => s.fase === 'video' || s.fase === 'entrega' ? { ...s, completada: true } : s),
          messages: [
            ...p.messages,
            {
              id: `video_done_${Date.now()}`,
              sender: 'agent',
              timestamp: new Date().toLocaleTimeString(),
              tools: [...accumulatedVideoTools],
              opciones: [
                'Ver video final en el reproductor de Entrega',
                'Abrir la carpeta del proyecto',
                'Descargar video MP4'
              ],
              turnEnd: { ok: true, durationMs: Date.now() - work.startedAt },
              text: project.estilo === 'cine-secuencia'
                ? `🎬 **Escena lista**\n` +
                  `- **Duración:** ${Number(renderCompletedData.duration).toFixed(1)} s, ${renderCompletedData.width}×${renderCompletedData.height}\n` +
                  `- **Sonoridad:** ${renderCompletedData.loudness?.lufs} LUFS\n` +
                  (renderCompletedData.avisos?.length ? `- ⚠️ ${renderCompletedData.avisos.slice(0, 3).join(' · ')}\n` : '') +
                  `\nPídeme otro color, otra música, más o menos efectos o cámara más quieta: eso no gasta créditos.`
                : project.estilo === 'cartoon-3d'
                ? `🎞️ **¡Corto cartoon listo!**\n` +
                  `- **Resolución:** ${renderCompletedData.width}×${renderCompletedData.height} (${Number(renderCompletedData.fps || 30).toFixed(0)} FPS)\n` +
                  `- **Duración:** ${Number(renderCompletedData.duration).toFixed(1)} s\n` +
                  `- **Sonoridad:** ${renderCompletedData.loudness ? `${renderCompletedData.loudness.lufs} LUFS (pico ${renderCompletedData.loudness.truePeak} dBTP)` : '-15 LUFS'}\n` +
                  (renderCompletedData.avisos?.length ? `- ⚠️ **Comprobaciones:** ${renderCompletedData.avisos.slice(0, 3).join(' · ')}\n` : `- ✔ **QA cuadro a cuadro:** sin cuadros negros, congelados ni saltos sin planear\n`) +
                  `\nHe abierto la etapa **Entrega** para reproducirlo y descargarlo.`
                : project.estilo === 'motion-flujo'
                ? `🌊 **¡Motion graphics listo!**\n` +
                  `- **Resolución:** ${renderCompletedData.width}×${renderCompletedData.height} (${Number(renderCompletedData.fps || 30).toFixed(0)} FPS)\n` +
                  `- **Duración:** ${Number(renderCompletedData.duration).toFixed(1)} s\n` +
                  `- **Sonoridad:** ${renderCompletedData.loudness ? `${renderCompletedData.loudness.lufs} LUFS (pico ${renderCompletedData.loudness.truePeak} dBTP)` : '-16 LUFS'}\n` +
                  (renderCompletedData.movimiento ? `- **Movimiento:** tramo quieto máximo ${renderCompletedData.movimiento.tramoQuietoMax} s · ${renderCompletedData.movimiento.cortesNoDeclarados} cortes secos sin declarar\n` : '') +
                  (renderCompletedData.avisos?.length ? `- ⚠️ **Auditoría de movimiento:** ${renderCompletedData.avisos.slice(0, 3).join(' · ')}\n` : '') +
                  `\nHe abierto la etapa **Entrega** para reproducirlo y descargarlo.`
                : project.estilo === 'tutorial-web'
                ? `🖱️ **¡Tutorial grabado y montado!**\n` +
                  `- **Resolución:** ${renderCompletedData.width}×${renderCompletedData.height} (${Number(renderCompletedData.fps || 30).toFixed(0)} FPS)\n` +
                  `- **Duración:** ${Math.floor(Number(renderCompletedData.duration) / 60)} min ${Math.round(Number(renderCompletedData.duration) % 60)} s\n` +
                  `- **Sonoridad:** ${renderCompletedData.loudness ? `${renderCompletedData.loudness.lufs} LUFS (pico ${renderCompletedData.loudness.truePeak} dBTP)` : '-16 LUFS'}\n` +
                  (renderCompletedData.capitulos?.length ? `- **Capítulos para YouTube:**\n\`\`\`\n${renderCompletedData.capitulos.join('\n')}\n\`\`\`\n` : '') +
                  (renderCompletedData.avisos?.length ? `- ⚠️ **Acciones que fallaron al grabar:** ${renderCompletedData.avisos.length}\n` : '') +
                  `\nHe abierto la etapa **Entrega** para reproducirlo y descargarlo; la miniatura está junto al video.`
                : `🎬 **¡Video 3D renderizado y masterizado con éxito!**\n` +
                `- **Resolución:** ${renderCompletedData.width}×${renderCompletedData.height} (${Number(renderCompletedData.fps || 30).toFixed(0)} FPS)\n` +
                `- **Duración:** ${Number(renderCompletedData.duration).toFixed(1)} segundos\n` +
                `- **Sonoridad EBU R128:** ${renderCompletedData.loudness ? `${renderCompletedData.loudness.lufs} LUFS (Pico ${renderCompletedData.loudness.truePeak} dBTP)` : '-14.0 LUFS'}\n` +
                `- **Aceleración:** ANGLE Metal GPU + CPU multi-core\n` +
                `- **Auditoría Visual:** Hoja de contactos generada con 8 fotogramas secuenciales.\n\n` +
                `He abierto la etapa **Entrega** para reproducirlo y descargarlo.`
            }
          ]
        }));
        workOk = true;
      }
    } catch(error) {
      if (controller.signal.aborted) return;
      const mensaje = error instanceof Error ? error.message : String(error);
      // Un corte de conexión durante el render no es un fallo del video: se retoma solo, una vez, desde el render.
      if (!opts?.auto && composicionLista && /conexi[oó]n termin|failed to fetch|network|terminated|socket|ECONNRESET/i.test(mensaje)) {
        reintentoAuto = true;
        update(p => ({...p,messages:[...p.messages,{id:`video_rendering_${Date.now()}`,sender:'agent',timestamp:new Date().toLocaleTimeString(),
          text:`🔁 Se cortó la conexión durante el render (${mensaje}). Lo retomo solo desde el render…`}]}));
        return;
      }
      update(p => ({...p,messages:[...p.messages,{id:`video_error_${Date.now()}`,sender:'agent',timestamp:new Date().toLocaleTimeString(),
        tools: accumulatedVideoTools.length > 0 ? [...accumulatedVideoTools] : undefined,
        turnEnd: { ok: false, error: error instanceof Error ? error.message : String(error), durationMs: Date.now() - work.startedAt },
        text:`No se pudo completar la producción del video: ${error instanceof Error ? error.message : String(error)}`}]}));
    } finally {
      finishProjectWork(targetProjectId, work, workOk);
      if (abortControllersRef.current.get(targetProjectId) === controller) {
        clearProjectController(targetProjectId, controller);
        setIsGeneratingFor(targetProjectId, false);
        setLiveThinkingFor(targetProjectId, '');
        setLiveToolsFor(targetProjectId, []);
      }
    }
    if (reintentoAuto) {
      // projectsRef se actualiza tras el render de React: se espera un ciclo para leer videoFase = 'preparado'.
      await new Promise(r => setTimeout(r, 300));
      if (!isProjectStopped(targetProjectId)) await handleStartPipeline(_voiceName, { resume: true, auto: true, projectId: targetProjectId });
    }
  };

  const handleTriggerRender = (opts?: { projectId?: string }) => {
    const proyecto = projectsRef.current.find(p => p.id === opts?.projectId) || activeProject;
    const capProyecto = capDe(proyecto);
    const soloAudioPropio = capProyecto.voz.modos.length === 1 && capProyecto.voz.modos[0] === 'custom-upload';
    // Si estamos en idea o guion, aprobar guion y pasar a la etapa de VOZ (un estilo sin locución va directo al video)
    if (capProyecto.voz.requerida !== 'no' && (proyecto.etapaActual === 'idea' || proyecto.etapaActual === 'guion')) {
      if (proyecto.vozModo === 'custom-upload' || soloAudioPropio) {
        updateProjectById(proyecto.id, prev => ({
          ...prev,
          ...(soloAudioPropio ? { vozModo: 'custom-upload' as const, vozOrigen: 'custom-upload' as const } : {}),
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
              text: soloAudioPropio
                ? 'Este estilo usa tu propio audio: súbelo en la etapa de Voz.'
                : `🎙️ **Etapa 3 — Voz**: El guion ha sido aprobado. Selecciona o arrastra tu archivo de audio grabado (`.concat('`.wav`, `.mp3`, `.m4a`', `) en la sección **Voz** para escucharlo en el reproductor integrado.`)
            }
          ]
        }));
      } else {
        if (opts?.projectId) handleSynthesizeVoice(proyecto.vozSeleccionada || 'Fola', false, undefined, undefined, false, false, { projectId: proyecto.id });
        else handleSynthesizeVoice(activeProject.vozSeleccionada || 'Fola');
      }
      return;
    }

    // Si ya estamos en la etapa de voz y confirmamos, lanzar la producción de VIDEO real
    handleStartPipeline(proyecto.vozSeleccionada, opts?.projectId ? { projectId: proyecto.id } : undefined);
  };

  const handleSelectTopicFromRadar = (topic: string, source: string) => {
    handleNewProject();
    setTimeout(() => {
      handleSendMessage(`Quiero producir un video con este tema del Radar (${source}): "${topic}". Investiga y prepara el guion.`);
    }, 100);
  };

  if (!configInicialHecha) {
    return (
      <React.Suspense fallback={<div className="h-screen w-screen" />}>
      <ConfiguracionInicial
        darkMode={darkMode}
        onTerminar={() => {
          // The wizard already installed or skipped the dependencies: go straight to the studio.
          setConfigInicialHecha(true);
          setPiezasListas(true);
        }}
      />
      </React.Suspense>
    );
  }
  if (!piezasListas) return <PrimerArranque darkMode={darkMode} onListo={() => setPiezasListas(true)} />;

  if (!storageReady) return <div className="h-screen bg-light-base dark:bg-dark-base text-[#575760] dark:text-[#A1A1AA] flex items-center justify-center text-sm">Abriendo proyectos…</div>;

  return (
    <div className={`h-screen w-screen flex flex-col font-sans transition-colors duration-200 overflow-hidden ${
      darkMode ? 'bg-dark-base text-[#F4F1EC]' : 'bg-light-base text-[#141417]'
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
        hasStarted={activeTab === 'director' && Boolean(activeProject.messages && activeProject.messages.length > 0)}
        onOpenSettings={() => openSettingsAt(undefined)}
        onNewProject={handleNewProject}
        totalWorkMs={totalWorkMs}
        activeWork={activeWork ? { label: activeWork.label, startedAt: activeWork.startedAt } : undefined}
        etapasEstilo={(activeProject.estiloUsuarioId ? activeProject.etapasEstilo : undefined) || etapasNativasSegunCapacidades(capDe(activeProject))}
        progresoProceso={progresoProceso?.projectId === activeProject.id ? progresoProceso.datos : null}
      />

      {/* Cuerpo Principal: Navigation Rail + Vistas */}
      <div className="flex-1 flex overflow-hidden">
        {/* Navigation Rail con Proyectos, Galería y Modelos 3D */}
        <NavigationRail
          darkMode={darkMode}
          activeTab={activeTab}
          setActiveTab={(tab) => {
            if (tab === 'models3d') syncWorkspace3DModels();
            if (tab === 'memoria') syncMemoriaCount();
            setActiveTab(tab);
          }}
          galleryCount={galleryVideos.length + galleryImages.length}
          modelsCount={models3D.length}
          memoriaCount={memoriaCount}
          projects={projects}
          activeProjectId={activeProjectId}
          generatingProjectIds={generatingProjectIds}
          onSelectProject={(id) => {
            setActiveProjectId(id);
            setActiveTab('director');
          }}
          onNewProject={handleNewProject}
          onDeleteProject={handleDeleteProject}
          onOpenSettings={() => openSettingsAt(undefined)}
          onOpenOmni={() => openSettingsAt('omni')}
          collapsed={menuPlegado}
          onToggleCollapsed={() => setMenuPlegado((v) => !v)}
        />

        {/* Vista Dinámica Activa */}
        <main className="flex-1 flex flex-col overflow-hidden bg-transparent relative">
          {activeTab === 'director' && (
            <StudioDirector
              key={activeProject.id}
              darkMode={darkMode}
              project={activeProject}
              onProgresoProceso={(datos) => setProgresoProceso({ projectId: activeProject.id, datos })}
              setProject={(val) => {
                if (typeof val === 'function') {
                  updateProjectById(activeProject.id, val);
                } else {
                  updateProjectById(activeProject.id, () => val);
                }
              }}
              onCrearMiniatura={(cambios) => crearMiniatura(activeProject.id, cambios)}
              creandoMiniatura={Boolean(miniaturasEnCurso[activeProject.id])}
              onSendMessage={handleSendMessage}
              onSteerMessage={handleSteerMessage}
              onStopGeneration={handleStopGeneration}
              onTriggerRender={handleTriggerRender}
              onStartPipeline={handleStartPipeline}
              onSynthesizeVoice={(v, skip, style, speed, forceRegen, voiceOpts) => handleSynthesizeVoice(v, skip, style, speed, false, forceRegen, voiceOpts)}
              isGenerating={Boolean(generatingProjectIds[activeProject.id])}
              liveTools={liveToolsByProject[activeProject.id] || []}
              liveThinking={liveThinkingByProject[activeProject.id] || ''}
              selectedModel={selectedModel}
              setSelectedModel={handleSetSelectedModel}
              isMonitorOpen={isDirectorMonitorOpen}
              setIsMonitorOpen={setIsDirectorMonitorOpen}
              onAdd3DModel={handleAdd3DModel}
              onNavigateTo3D={() => {
                syncWorkspace3DModels();
                setActiveTab('models3d');
              }}
              onOpenCreadorSettings={() => openSettingsAt('creador')}
              onOpenVozSettings={() => openSettingsAt('voz')}
              onOpenTallerEstilos={() => { setLabInitialTab('estilos'); setLabInitialSessionId(null); setActiveTab('laboratorio'); }}
              onOpenTallerEstilosConSesion={(sessionId) => { setLabInitialTab('estilos'); setLabInitialSessionId(sessionId); setActiveTab('laboratorio'); }}
            />
          )}

          <React.Suspense fallback={<div className="flex-1" />}>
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

          {activeTab === 'laboratorio' && (
            <Laboratorio
              selectedModel={selectedModel}
              initialTab={labInitialTab}
              initialSessionId={labInitialSessionId}
              onOpenMemoria={() => { syncMemoriaCount(); setActiveTab('memoria'); }}
            />
          )}

          {activeTab === 'memoria' && (
            <MemoriaUniverse darkMode={darkMode} />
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
          </React.Suspense>
        </main>
      </div>

      <AvisoActualizacion />
      <AvisoPublicar />
      <ConectarIA onAbrir={openSettingsAt} />

      {/* Modal Completo de Opciones & Configuración de Conexiones (se monta al abrirlo la primera vez) */}
      {opcionesMontadas && (
      <React.Suspense fallback={null}>
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        darkMode={darkMode}
        selectedModel={selectedModel}
        setSelectedModel={handleSetSelectedModel}
        initialSection={settingsInitialSection}
        pedido={pedidoAjustes}
        onOpenMemoria={() => {
          setIsSettingsOpen(false);
          setActiveTab('memoria');
          syncMemoriaCount();
        }}
      />
      </React.Suspense>
      )}
    </div>
  );
};
