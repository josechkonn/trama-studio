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

export interface ProjectVozInfo {
  textoFonetico: string;
  vozRecomendada: string;
  lufsObjetivo: number;
  ppm: number;
}

export interface Stage {
  id: string;
  nombre: string;
  fase: StageFase;
  completada: boolean;
  archivo?: string;
  tiempo?: string;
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
  archivoVozPropio?: string;
  imagenesAdjuntas: string[];
  renderPath?: string;
  portadaPath?: string;
  videoUrl?: string;
  videoGenerado?: boolean;
  objeto3dNombre?: string;
  audioLocucionUrl?: string;
  tokensContext?: number;
  tokensConsumed?: number;
  messages: ChatMessage[];
  aiModel?: string;
  aiSpeed?: AISpeed;
  tripo3dActive?: boolean;
  tripo3dPrompt?: string;
  tripoModelVersion?: string;
}

export interface RenderedVideo {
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

export interface ToolCall {
  id: string;
  name: string;
  operation?: 'read' | 'write' | 'exec' | 'ai' | 'search';
  target?: string;
  progressText?: string;
  input: Record<string, any>;
  output?: string;
  status: 'running' | 'completed' | 'failed';
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'agent' | 'system';
  timestamp: string;
  text: string;
  attachments?: string[];
  thinking?: string; // Extended Thinking / Thought Chunk
  isThinkingExpanded?: boolean;
  tools?: ToolCall[];
  opciones?: string[]; // Interactive quick answers (<opciones>)
  tripoTask?: TripoTaskData;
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
