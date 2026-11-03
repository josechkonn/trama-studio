export type VideoStyleId = 'el-diff' | 'explicativo-3d' | 'reel-collage' | 'documental-ev1';

export type StageFase = 'idea' | 'guion' | 'voz' | 'video' | 'entrega';

export type VoiceMode = 'ai-studio' | 'custom-upload';

export type AISpeed = 'fast' | 'medium' | 'deep';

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
  etapas: Stage[];
  guionMd?: string;
  vozModo: VoiceMode; // 'ai-studio' | 'custom-upload'
  vozSeleccionada: string;
  archivoVozPropio?: string;
  imagenesAdjuntas: string[];
  renderPath?: string;
  portadaPath?: string;
  messages: ChatMessage[];
  aiModel?: string;
  aiSpeed?: AISpeed;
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

export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, any>;
  output?: string;
  status: 'running' | 'completed' | 'failed';
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'agent' | 'system';
  timestamp: string;
  text: string;
  thinking?: string; // Extended Thinking / Thought Chunk
  isThinkingExpanded?: boolean;
  tools?: ToolCall[];
  opciones?: string[]; // Interactive quick answers (<opciones>)
}

export interface VoiceOption {
  nombre: string;
  descripcion: string;
  grupo: 'Podcast' | 'Storyteller' | 'News' | 'Casual' | 'Deep';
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
