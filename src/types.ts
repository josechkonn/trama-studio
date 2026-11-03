export type VideoStyleId = 'el-diff' | 'explicativo-3d' | 'reel-collage' | 'documental-ev1';

export type StageFase = 'idea' | 'guion' | 'voz' | 'video' | 'entrega';

export type StudioPanelId = 'chat' | 'idea' | 'guion' | 'voz' | 'video' | 'entrega';

export type VoiceMode = 'ai-studio' | 'custom-upload';

export type AISpeed = 'fast' | 'medium' | 'deep';

export interface ProjectIdea {
  tema: string;
  premisa: string;
  hook: string;
  enfoque: string;
  audiencia: string;
  puntosClave: string[];
  cifrasClave?: { dato: string; valor: string; fuente?: string }[];
}

export interface ProjectScene {
  numero: number;
  nombre: string;
  tiempoInicio: string;
  tiempoFin: string;
  duracionSegundos: number;
  locucion: string;
  direccionVisual: string;
  elemento3D?: string;
  palabras: number;
}

export interface ProjectGuion {
  titulo: string;
  duracionEstimada: number;
  palabrasTotales: number;
  ppm: number;
  escenas: ProjectScene[];
  textoCompletoMd: string;
}

export interface AIStudioVoiceItem {
  nombre: string;
  descripcion: string;
  grupo: string;
}

export interface AIStudioStatus {
  cuenta: string | null;
  conectando: boolean;
  tieneApiKey?: boolean;
  navegadorDetectado?: string | null;
  puertoCDP?: number;
  voces: AIStudioVoiceItem[];
  enFila: number;
  error?: string;
}

export interface ProjectVozInfo {
  textoFonetico: string;
  vozRecomendada: string;
  lufsObjetivo: number;
  ppm: number;
  estilo?: string;
  velocidad?: number;
}

export interface Stage {
  id: string;
  nombre: string;
  fase: StageFase;
  completada: boolean;
  archivo?: string;
  tiempo?: string;
  listo?: string;
  muestra?: string;
  espera?: string;
  copiar?: string;
  archivos?: { path: string; text?: string; url?: string }[];
}

export interface DraftFile {
  id: string;
  path: string;
  text: string;
  at: number;
}

export interface ContextUsage {
  used: number;
  max: number;
}

export interface TurnEndMeta {
  ok: boolean;
  error?: string;
  costUsd?: number;
  tokens?: { in: number; out: number };
  durationMs?: number;
  caida?: boolean;
}

export type SlothAgentEvent =
  | { t: 'user'; text: string; at: number; images?: string[] }
  | { t: 'turn_start'; at: number }
  | { t: 'arranque'; fase: 'ancestro' | 'proceso' | 'listo'; segs?: number }
  | { t: 'text'; id: string; delta: string; parent?: string }
  | { t: 'thinking'; id: string; delta: string; parent?: string; at?: number }
  | { t: 'tool'; id: string; name: string; input: Record<string, any>; parent?: string }
  | { t: 'tool_update'; id: string; output?: string; delta?: boolean; done?: boolean; error?: boolean }
  | { t: 'subagent'; id: string; status: 'done' | 'error' | 'stopped'; at: number }
  | { t: 'background'; tasks: string[] }
  | { t: 'context'; used: number; max: number }
  | { t: 'turn_end'; at: number; ok: boolean; error?: string; costUsd?: number; tokens?: { in: number; out: number }; caida?: boolean; durationMs?: number }
  | { t: 'info'; text: string };

export interface VideoMetadata {
  width: number;
  height: number;
  fps: number;
  duration: number;
  sizeBytes: number;
  revision: number;
  videoPath?: string;
  videoUrl?: string;
  portadaPath?: string;
  exportedAt?: string;
}

export interface VideoProject {
  id: string;
  titulo: string;
  estilo: VideoStyleId;
  formato: 'horizontal' | 'vertical'; // 16:9 vs 9:16
  duracionSegundos: number;
  palabras: number;
  etapaActual: StageFase;
  seccionActiva?: StageFase;
  panelActivo?: StudioPanelId;
  etapas: Stage[];
  ideaData?: ProjectIdea;
  guionData?: ProjectGuion;
  vozData?: ProjectVozInfo;
  guionMd?: string;
  vozModo: VoiceMode; // 'ai-studio' | 'custom-upload'
  vozSeleccionada: string;
  vozEstilo?: string;
  vozVelocidad?: number;
  archivoVozPropio?: string;
  imagenesAdjuntas: string[];
  renderPath?: string;
  portadaPath?: string;
  videoProjectPath?: string;
  videoRevision?: number;
  videoMetadata?: VideoMetadata;
  videoUrl?: string;
  videoGenerado?: boolean;
  objeto3dNombre?: string;
  audioLocucionUrl?: string;
  vozGenerada?: boolean;
  vozOrigen?: 'ai-studio' | 'custom-upload';
  vozDuracion?: number;
  tokensContext?: number;
  tokensConsumed?: number;
  messages: ChatMessage[];
  aiModel?: string;
  aiSpeed?: AISpeed;
  tripo3dActive?: boolean;
  tripo3dPrompt?: string;
  tripoModelVersion?: string;
  drafts?: Record<string, DraftFile>;
  contextUsage?: ContextUsage;
  sessionId?: string;
  waveformPeaks?: number[];
}

export interface RenderedVideo {
  projectId?: string;
  videoUrl?: string;
  renderPath?: string;
  id: string;
  titulo: string;
  estilo: string;
  formato: '16:9' | '9:16';
  duracion: string;
  duracionSegundos: number;
  fecha: string;
  resolucion: string;
  thumbnail: string;
  fps: number;
  tamanoMb: number;
}

export interface GalleryImage {
  id: string;
  titulo: string;
  tipo: 'portada' | 'recorte' | 'referencia' | 'fotograma';
  url: string;
  fecha: string;
  resolucion: string;
  tamanoKb: number;
  asociadoA?: string;
}

export interface Model3DItem {
  id: string;
  nombre: string;
  categoria: 'Shaders Metal' | 'Nodos & Redes' | 'Hardware' | 'Logos & Procedural' | 'Tripo AI 3D';
  formato: 'GLTF / GLB' | 'React Three Fiber' | 'Shader Metal';
  vertices: number;
  caras: number;
  fecha: string;
  descripcion: string;
  codigoSnippet?: string;
  colorPrimario: string;
  geometria: 'torus-knot' | 'sphere-cluster' | 'cube-quantum' | 'cylinder-server' | 'neural-network' | 'glb-model';
  glbPath?: string;
  thumbnailUrl?: string;
  source?: 'tripo' | 'procedural' | 'import';
}

export interface TripoConfig {
  enabled: boolean;
  apiKey: string;
  modelVersion: 'v3.1-20260211' | 'v3.0-20250812' | 'tripo-p2';
  format: 'glb' | 'fbx' | 'obj' | 'usdz';
  pbr: boolean;
  textureResolution: 1024 | 2048 | 4096;
  faceLimit?: number;
}

export interface TripoTaskData {
  taskId: string;
  prompt: string;
  type?: 'text-to-model' | 'image-to-model' | string;
  status: 'queued' | 'running' | 'success' | 'failed';
  progress?: number;
  modelUrl?: string;
  localPath?: string;
  thumbnailUrl?: string;
  renderedVertices?: number;
  renderedFaces?: number;
}

export interface SubagentMeta {
  id: string;
  titulo: string;
  encargo?: string;
  modelo?: string;
  esfuerzo?: string;
  estado: 'corriendo' | 'listo' | 'error' | 'detenido';
  desde: number;
  hasta?: number;
  childTools?: ToolCall[];
  childThinking?: string;
  childText?: string;
}

export interface ToolCall {
  id: string;
  name: string;
  operation?: 'read' | 'write' | 'exec' | 'ai' | 'search';
  target?: string;
  progressText?: string;
  input: Record<string, any>;
  output?: string;
  status: 'running' | 'completed' | 'failed';
  parent?: string;
  startedAt?: number;
  endedAt?: number;
  subagent?: SubagentMeta;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'agent' | 'system';
  timestamp: string;
  text: string;
  attachments?: string[];
  thinking?: string; // Extended Thinking / Thought Chunk
  thinkingStartedAt?: number;
  thinkingDurationSec?: number;
  isThinkingExpanded?: boolean;
  tools?: ToolCall[];
  opciones?: string[]; // Interactive quick answers (<opciones>)
  tripoTask?: TripoTaskData;
  turnEnd?: TurnEndMeta;
  backgroundTasks?: string[];
  infoAlerts?: string[];
  arranqueFase?: 'ancestro' | 'proceso' | 'listo';
  arranqueSegs?: number;
  isStreaming?: boolean;
}

export interface VoiceOption {
  nombre: string;
  descripcion: string;
  grupo: 'Podcast' | 'Storyteller' | 'News' | 'Casual' | 'Deep' | string;
  genero: 'M' | 'F';
  idioma: string;
}

export interface NewsRadarItem {
  id: string;
  fuente: 'X / Twitter' | 'Hacker News' | 'GitHub' | 'Google AI' | 'Anthropic';
  cuenta: string;
  titulo: string;
  resumen: string;
  fecha: string;
  relevancia: number; // 0 - 100
  url: string;
}
