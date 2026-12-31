export type VideoStyleId = 'explicativo-3d' | 'tutorial-web' | 'motion-flujo' | 'cartoon-3d' | 'cine-secuencia' | 'video-propio' | 'libre';

export interface GrabacionUsuario {
  id?: string;
  nombre: string;
  path: string;
  kind: 'video' | 'audio';
  duration?: number;
  width?: number;
  height?: number;
  fps?: number;
  hasVideo?: boolean;
  hasAudio?: boolean;
  sizeBytes?: number;
  thumbPath?: string | null;
  thumbUrl?: string | null;
  mediaUrl?: string;
  subidoEn?: string;
}

export interface CroquisEscena {
  numero: number;
  nombre: string;
  plano?: string;
  duracionSeg?: number;
  movimientoCamara?: string;
  emocion?: string;
  queDecir?: string;
  queHacer?: string;
  enEdicion?: string;
  pngPath?: string | null;
  svgPath?: string | null;
  croquisUrl?: string;
  audioEjemploPath?: string | null;
  audioEjemploUrl?: string;
  audioEjemploDuracionSeg?: number;
}

export interface VideoPropioEstado {
  fase: 'inicio' | 'esperando_grabacion' | 'editando' | 'entregado';
  titulo?: string;
  storyboardUrl?: string;
  storyboardPath?: string | null;
  audioEjemploCompletoUrl?: string;
  audioEjemploCompletoPath?: string | null;
  audioEjemploMeta?: {
    voz?: string;
    proveedor?: string;
    duracionTotal?: number;
    metodoAlineacion?: string;
  } | null;
  croquis?: CroquisEscena[];
  grabaciones?: GrabacionUsuario[];
  referenciaViral?: { url?: string; cortesPorMinuto?: number; notas?: string } | null;
}

export interface CreadorNichoConfig {
  nombre: string;
  descripcion: string;
  audiencia: string;
  pais: string;
  idioma: string;
  keywords: string[];
  hashtags: string[];
  watchlist: string[];
  umbralOutlier: number;
  cadenciaPulso: 'diario' | 'manual';
  /** What the creator says about the account, in their own words. */
  relato: string;
  /** Rules learned from the results of the account. */
  estrategia: string[];
  /** Lets new results adjust the niche on their own. */
  evolucionAuto: boolean;
}

export interface CreadorCuenta {
  id: string;
  activa: boolean;
  principal: boolean;
  conectado: boolean;
  handle: string;
  nombrePerfil: string;
  seguidores: number;
  nicho: string;
}

export interface CreadorAnalisisEstado {
  activo: boolean;
  tipo: string;
  pasos: { clave: string; texto: string; estado: 'pendiente' | 'activo' | 'listo' | 'error'; detalle?: string }[];
  resumen: string;
  aviso: string;
  conIA: boolean;
  /** No AI was connected: the interface offers to connect one. */
  sinIA?: boolean;
  terminado: string | null;
}

export interface CreadorAprendizaje {
  creados: number;
  medidos: number;
  videos: {
    proyectoId: string;
    titulo: string;
    formula: string;
    fecha: string;
    resultado: { url: string; vistas: number; ratio: number; guardadosPct: number; nivel: 'funciono' | 'normal' | 'flojo' } | null;
  }[];
  ajustes: { id: string; fecha: string; motivo: string; resumen: string; despues: Record<string, unknown> }[];
}

export interface CreadorTikTokCuenta {
  conectado: boolean;
  metodo: 'chrome' | 'handle' | 'api' | 'importado' | null;
  handle: string;
  nombrePerfil: string;
  seguidores: number;
  ultimaSincronizacion: string | null;
  conectadoDesde: string | null;
  error?: string | null;
}

export interface CreadorProveedorEstado {
  id: string;
  nombre: string;
  para: string;
  donde: string;
  campo: string;
  configurada: boolean;
  muestra: string;
}

export interface CreadorAnalisisPropio {
  tieneDatos: boolean;
  totalVideos: number;
  medianaVistas: number;
  tasaGuardadosMediaPct: number;
  tasaCompartidosMediaPct: number;
  outliersPropios: {
    titulo: string;
    url: string;
    vistas: number;
    ratioVsMediana: number;
    tasaGuardadosPct: number;
    tasaCompartidosPct: number;
    duracionSeg: number;
    formula: string;
  }[];
  mejoresFormulas: {
    formula: string;
    cantidad: number;
    medianaVistas: number;
    ratioVsMediana: number;
    engagementMedio: number;
  }[];
  peoresFormulas: {
    formula: string;
    cantidad: number;
    medianaVistas: number;
    ratioVsMediana: number;
    engagementMedio: number;
  }[];
  alertasFatiga: {
    formula: string;
    repeticionesRecientes: number;
    caidaPct: number;
    bajandoEnCadena: boolean;
    mensaje: string;
  }[];
  duracionOptimaSeg: number | null;
  resumenEjecutivo: string;
}

export interface CreadorTendenciaCluster {
  id: string;
  tema: string;
  categoria: 'tendencia_confirmada' | 'cisne_negro';
  palabrasClave: string[];
  formulaDominante: string;
  creadoresDistintos: number;
  totalVideos: number;
  cicloVida: 'naciente' | 'acelerando' | 'saturada' | 'en_caida';
  scoreMedio: number;
  outlierMax: number;
  engagementMedio: number;
  videosTop: {
    id: string;
    url: string;
    autor: string;
    titulo: string;
    vistas: number;
    outlierScore: number;
    duracionSeg: number;
    formula: string;
  }[];
}

export interface CreadorRecomendacion {
  veredicto: 'cambiar_formula' | 'ajustar_tema' | 'potenciar_angulo' | 'luz_verde' | string;
  titular?: string;
  conceptoOriginal?: string;
  temaRecomendado?: string;
  formulaRecomendada?: string;
  formulasAEvitar?: string[];
  hookPropuesto?: string;
  duracionRecomendadaSeg?: number;
  ritmoRecomendado?: string;
  referencias?: { titulo?: string; url?: string; motivo?: string }[];
}

export interface CreadorGrafoNodoVisual {
  id: string;
  tipo: 'video' | 'tema' | 'entidad' | 'formula' | 'gancho' | 'referencia';
  etiqueta: string;
  grado: number;
  origen?: string | null;
  vistas?: number | null;
  fecha?: string | null;
}

export interface CreadorGrafoResumen {
  actualizadoEn: string;
  estadisticas: {
    videos: number;
    temas: number;
    entidades: number;
    formulas: number;
    referencias: number;
    aristas: number;
  };
  temasEnEnfriamiento: { tema: string; diasAtras: number; veces: number }[];
  territoriosVirgenes: string[];
  referenciasUsadas: { id: string; url: string; fecha: string }[];
  ultimosVideos: {
    id: string;
    titulo: string;
    origen: string;
    fecha: string;
    diasAtras: number;
    formula: string | null;
    gancho: string | null;
    vistas: number | null;
    temas: string[];
    entidades: string[];
  }[];
  nodosVisuales: CreadorGrafoNodoVisual[];
  aristasVisuales: { origen: string; destino: string; relacion: string }[];
}

export interface CreadorGrafoComprobacion {
  totalVideosMemorizados: number;
  riesgoRepeticion: 'critico' | 'alto' | 'medio' | 'bajo';
  bloqueaRepeticion: boolean;
  similitudMaxPct: number;
  coincidencias: {
    videoId: string;
    titulo: string;
    origen: string;
    diasAtras: number;
    similitudPct: number;
    temasComunes: string[];
    entidadesComunes: string[];
    referenciaRepetida: boolean;
    formula: string | null;
    vistas: number | null;
  }[];
  territoriosVirgenes: string[];
  resumen: string;
}

export interface CreadorEstadoPublico {
  listo: boolean;
  cuentaId: string;
  cuentas: CreadorCuenta[];
  analisis?: CreadorAnalisisEstado;
  aprendizaje?: CreadorAprendizaje;
  conectandoChrome?: boolean;
  conectandoStudio?: boolean;
  studioSync?: { activo: boolean; fase: string; error: string; aviso: string; terminado: string | null };
  studioAnalytics?: { actualizadoEn: string; videos: number; paneles: string[] } | null;
  activoPorDefecto: boolean;
  recomendarAntesDeGenerar: boolean;
  deconstruirRitmo: boolean;
  cruzarSenalesExternas: boolean;
  nicho: CreadorNichoConfig;
  tiktok: CreadorTikTokCuenta;
  proveedores: CreadorProveedorEstado[];
  binarios: {
    ffmpeg: string | null;
    ffprobe: string | null;
    ytDlp: string | null;
    npx: string | null;
  };
  rutaDatos: string;
  cuentaPropiaResumen: {
    totalVideos: number;
    actualizadoEn: string | null;
    analisis: CreadorAnalisisPropio | null;
  } | null;
  ultimoPulsoResumen: {
    fecha: string;
    totalAnalizados: number;
    fuentesUsadas: string[];
    tendenciasConfirmadas: number;
    cisnesNegros: number;
    topClusters: CreadorTendenciaCluster[];
    topCisnes: CreadorTendenciaCluster[];
    senalesExternas: { fuente: string; titulo: string; url: string; fecha?: string | null }[];
  } | null;
  totalFormulasGuardadas: number;
}

export type StageFase = 'idea' | 'guion' | 'voz' | 'video' | 'entrega';

export type StudioPanelId = 'chat' | 'idea' | 'guion' | 'voz' | 'video' | 'entrega';

export type VoiceMode = 'ai-studio' | 'elevenlabs' | 'voicestudio' | 'custom-upload';

export type AISpeed = 'fast' | 'medium' | 'deep';

export interface ProjectIdea {
  titulo?: string;
  tema: string;
  resumen?: string;
  premisa: string;
  hook: string;
  enfoque: string;
  comoHacerlo?: string;
  audiencia: string;
  hallazgos?: string[];
  puntosClave: string[];
  estructura?: string[];
  duracionSugeridaSeg?: number;
  cifrasClave?: { dato: string; valor: string; fuente?: string; fonetica?: string }[];
}

export interface CapturaInvestigacion {
  url: string;
  frase: string;
  png: string;
  urlImg: string;
  dominio: string;
  px?: [number, number];
  letra_1080?: number;
}

export interface FuenteInvestigacion {
  url: string;
  titulo: string;
  dominio: string;
  fecha?: string | null;
  palabras?: number | null;
  archivo?: string;
  citas?: string[];
}

export interface LogoInvestigacion {
  nombre: string;
  archivo: string;
  urlImg: string;
  esSvg: boolean;
}

export interface RecorteInvestigacion {
  nombre: string;
  archivo: string;
  urlImg: string;
}

export interface CifraInvestigacion {
  dato: string;
  valor: string;
  fuente?: string;
  fonetica?: string;
  cuadra?: boolean;
}

export interface RecursosInvestigacion {
  capturas: CapturaInvestigacion[];
  hojaCapturas?: string | null;
  fuentes: FuenteInvestigacion[];
  logos: LogoInvestigacion[];
  recortes: RecorteInvestigacion[];
  cifras: CifraInvestigacion[];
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
  pose?: string;
  poseChanges?: { at: number; pose: string }[];
  characterSpeaking?: boolean;
  speakingStyle?: 'calm' | 'conversational' | 'emphatic';
  protectedAreas?: { x: number; y: number; w: number; h: number; importance: 'high' | 'medium' | 'low' }[];
  captionStyle?: 'editorial' | 'impacto' | 'susurro' | 'dato';
  fondo?: { descripcion?: string; luminancia?: 'claro' | 'oscuro'; paleta?: string[]; movimiento?: number; sombra?: boolean; foco?: { x: number; y: number }; motivo?: string; tipo?: string; variante?: string };
  captionHighlights?: { text: string; effect: 'etiqueta' | 'subrayado' | 'brillo' | 'temblor' }[];
  croquisUrl?: string;
  audioEjemploUrl?: string;
  audioEjemploPath?: string | null;
  audioEjemploDuracionSeg?: number;
  emocion?: string;
  plano?: string;
  queHacer?: string;
  enEdicion?: string;
  palabras: number;
  /** Reference of the style the director proposes for the scene, and why. */
  estilo?: string;
  motivoEstilo?: string;
  estiloPedido?: boolean;
  tomas?: { locucion: string; direccionVisual?: string; estilo?: string; motivoEstilo?: string }[];
}

export interface ProjectGuion {
  titulo: string;
  duracionEstimada: number;
  palabrasTotales: number;
  ppm: number;
  escenas: ProjectScene[];
  textoCompletoMd: string;
  /** Several styles: captions over the whole video, only when the user asks. */
  subtitulos?: boolean;
  character?: {
    name?: string;
    sourcePath?: string;
    poseNames?: string[];
    poses?: Record<string, any>;
    poseAssets?: Record<string, { mode: 'reuse' | 'sticker' | 'auto' }>;
  } | null;
}

export interface AIStudioVoiceItem {
  nombre: string;
  descripcion: string;
  grupo: string;
}

/** Una cuenta del grupo de voz: de Google (con su perfil de Chrome) o una API key de Gemini. */
export interface AIStudioCuenta {
  id: string;
  tipo: 'google' | 'apikey';
  nombre: string;
  activa: boolean;
  estado: 'disponible' | 'agotada';
  agotadaHasta: number | null;
  motivo: string | null;
  hoy: { audios: number; segundos: number };
  ultimoUso: number | null;
}

export interface AIStudioStatus {
  cuentas?: AIStudioCuenta[];
  cuenta: string | null;
  conectando: boolean;
  tieneApiKey?: boolean;
  navegadorDetectado?: string | null;
  puertoCDP?: number;
  voces: AIStudioVoiceItem[];
  enFila: number;
  error?: string;
}

export interface ElevenLabsVoiceItem {
  voiceId: string;
  nombre: string;
  categoria: string;
  esPersonalizada: boolean;
  esGuardada: boolean;
  grupo: string;
  descripcion: string;
  idioma: string;
  acento: string;
  genero: string;
  previewUrl: string;
}

export interface ElevenLabsSubscription {
  tier: string;
  status: string;
  usados: number;
  limite: number;
  disponibles: number;
  porcentajeUsado: number;
  renuevaEn: number | null;
  limiteVoces: number;
  vocesUsadas: number;
}

export interface ElevenLabsModelOption {
  id: string;
  nombre: string;
  descripcion: string;
  factorCosto: number;
  soportaEmociones?: boolean;
  badge?: string;
}

export interface ElevenLabsStatus {
  conectado: boolean;
  origenClave: 'voz' | 'apis-recursos' | 'env' | null;
  muestraClave: string;
  hayClaveEnRecursos?: boolean;
  suscripcion: ElevenLabsSubscription | null;
  voces: ElevenLabsVoiceItem[];
  vocesPersonalizadas: number;
  modelos: ElevenLabsModelOption[];
  etiquetasEmocion?: { tag: string; label: string }[];
  modeloPorDefecto: string;
  autoEmociones?: boolean;
  estabilidad?: number;
  similitud?: number;
  estiloExpresivo?: number;
  error?: string | null;
}

export interface VoiceStudioVoiceItem {
  id: string;
  nombre: string;
  idioma: string;
  tipo: string;
  esClonada: boolean;
  esDemo: boolean;
  descripcion: string;
  refText?: string;
  audioUrl: string;
}

export interface VoiceStudioEngineOption {
  id: string;
  nombre: string;
  clona: boolean;
  emociones: boolean;
  modoEmocion?: string;
  acelerado?: boolean;
  dispositivo?: string;
  maxRefSeg: number;
}

export interface VoiceStudioStatus {
  instalado: boolean;
  /** The app folder exists but its executable is missing (interrupted install or removed by an antivirus). */
  incompleta?: boolean;
  exeEsperado?: string | null;
  appPath?: string | null;
  cliPath?: string | null;
  exePath?: string | null;
  /** The location was picked with «Buscar ubicación…» instead of being found automatically. */
  ubicacionManual?: boolean;
  /** VoiceStudio releases page (Descargar VoiceStudio). */
  urlDescarga?: string;
  ejecutando: boolean;
  listo: boolean;
  modeloListo: boolean;
  etapa?: string;
  url: string;
  urlPersonalizada?: string;
  respaldoAutomaticoElevenLabs: boolean;
  idiomaPorDefecto: string;
  vozPorDefectoId?: string;
  vozPorDefectoNombre?: string;
  motorActivo?: string | null;
  modeloActivo?: string | null;
  motores: VoiceStudioEngineOption[];
  voces: VoiceStudioVoiceItem[];
  vocesClonadas: number;
  modelosFaltantes?: { repo_id?: string; label?: string }[];
  error?: string | null;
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

export interface WorkTimeEntry {
  id: string;
  label: string;
  startedAt?: number;
  durationMs: number;
  ok: boolean;
}

export interface TurnEndMeta {
  ok: boolean;
  error?: string;
  costUsd?: number;
  tokens?: { in: number; out: number };
  usageSource?: 'antigravity-acp' | 'gemini-api-direct' | 'codex-chatgpt' | 'claude-code';
  durationMs?: number;
  caida?: boolean;
}

export type TramaAgentEvent =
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
  hojaPath?: string;
  hojaUrl?: string;
  loudness?: { lufs: number; truePeak: number; target: number; peakCeiling: number };
  exportedAt?: string;
}

/** Un estilo visual creado por el usuario con la IA (se guarda en <espacio de trabajo>/estilos-propios/). */
export interface EstiloPropio {
  id: string;
  nombre: string;
  descripcion: string;
  paleta: { fondo: string; texto: string; acento: string; secundario?: string; suave?: string };
  identidad: {
    tipografia?: string; tipografiaTitulos?: string; mayusculas?: boolean; espaciado?: number; peso?: number;
    alinear?: 'izquierda' | 'centro' | 'derecha'; esquinas?: number; sombra?: 'suave' | 'dura' | 'ninguna' | 'brillo'; borde?: number;
    superficie?: 'blanca' | 'vidrio' | 'tinta' | 'oscura'; movimiento?: string; acabado?: string; porque?: string;
  };
  direccion: { referente: string; composicion: string; recursos: string[]; fondos: string[]; transiciones: string[]; evitar: string[]; notas: string[] };
  pedidos: string[];
  estado: 'borrador' | 'guardado';
  version: number;
  creado?: string;
  actualizado?: string;
}

/** A style active in a project. The first one of the list is the main style. */
export interface EstiloActivo { id: string; version?: string }
/** What was decided when a video was asked for with no active style. `nuevo` is the look the AI created for it. */
export interface EleccionEstilos { origen: 'ia' | 'usuario'; refs: string[]; motivo?: string; nuevo?: { nombre: string; direccion: string } }
/** Which style makes a take, who decided it and why. */
export interface RepartoEstilo { tomaId: string; escenaId?: string; estiloId: string; origen: 'usuario' | 'ia'; motivo?: string }
/** A style as the catalogue lists it (GET /api/estilos/catalogo). */
export interface EstiloCatalogo {
  ref: string;
  id: string;
  clase: 'fabrica' | 'paquete' | 'visual';
  motor: VideoStyleId;
  motorBase: string;
  nombre: string;
  descripcion: string;
  version: string;
  categoria: string;
  palabrasClave: string[];
  estado: 'borrador' | 'verificado';
  identidad: { fondo?: string; texto?: string; acento?: string; tipografia?: string };
  ficha: { paraQue: string; domina: string[]; evita: string };
  capacidades: string[];
  skills: string[];
  mcps: { id: string; tipo: 'trama' | 'externo'; obligatorio: boolean; comando?: string; args?: string[]; secretos?: string[]; herramientas?: string[]; paraQue?: string }[];
  /** Clips to preview it: samples of the style first, then videos made with it. */
  muestras: { url: string; foto: string; titulo?: string }[];
  /** False while its engine cannot make single takes for a video with several styles. */
  combinable: boolean;
  verificacion?: { fecha: string; tema: string; pasa: boolean; motivo?: string };
}

export interface VideoProject {
  id: string;
  titulo: string;
  estilo: VideoStyleId;
  /** Active styles, main one first; empty = free creation. The three fields below are derived from it. */
  estilos?: EstiloActivo[];
  repartoEstilos?: RepartoEstilo[];
  eleccionEstilos?: EleccionEstilos;
  /** Estilo visual propio del usuario (solo con el motor Flujo): el video usa su look fijo. */
  estiloPropioId?: string;
  /** Laboratorio style package (estilos-usuario/<id>) that directs the production. */
  estiloUsuarioId?: string;
  /** Pipeline of that style, shown in the title bar instead of the 5 native phases. */
  etapasEstilo?: { nombre: string; fase: string; secciones?: { nombre: string; tipo?: string }[] }[];
  /** Values of the style's own controls (camposPropios), by campo id. */
  camposEstilo?: Record<string, string | number | boolean>;
  /** Libre only: the AI may generate shots in Google Flow (spends the creator's credits). Off unless turned on. */
  googleFlow?: boolean;
  formato: 'horizontal' | 'vertical'; // 16:9 vs 9:16
  duracionSegundos: number;
  /** La duración que eligió el usuario. duracionSegundos cambia con la estimación del guion, la voz y el render. */
  duracionObjetivo?: number;
  palabras: number;
  etapaActual: StageFase;
  seccionActiva?: StageFase;
  panelActivo?: StudioPanelId;
  etapas: Stage[];
  ideaData?: ProjectIdea;
  recursosInvestigacion?: RecursosInvestigacion;
  researchPath?: string;
  guionData?: ProjectGuion;
  vozData?: ProjectVozInfo;
  guionMd?: string;
  vozModo: VoiceMode; // 'ai-studio' | 'elevenlabs' | 'voicestudio' | 'custom-upload'
  vozSeleccionada: string;
  vozEstilo?: string;
  vozVelocidad?: number;
  elevenLabsVoiceId?: string;
  elevenLabsModel?: string;
  voiceStudioVoiceId?: string;
  archivoVozPropio?: string;
  /** false: the creator prefers their recording as it is, without the studio voice. */
  vozEstudio?: boolean;
  imagenesAdjuntas: string[];
  renderPath?: string;
  portadaPath?: string;
  /** Thumbnail painted for YouTube; `video` is the export it belongs to. */
  miniatura?: { video: string; horizontal: string; vertical?: string; titular: string; aviso?: string; creada: number };
  hojaPath?: string;
  hojaUrl?: string;
  videoProjectPath?: string;
  videoRevision?: number;
  /** Hasta dónde llegó el último montaje: permite reintentar desde el render sin volver a preparar. */
  videoFase?: 'preparando' | 'preparado' | 'renderizado';
  videoMetadata?: VideoMetadata;
  videoUrl?: string;
  videoGenerado?: boolean;
  objeto3dNombre?: string;
  audioLocucionUrl?: string;
  vozGenerada?: boolean;
  vozOrigen?: VoiceMode;
  vozDuracion?: number;
  tokensContext?: number;
  tokensConsumed?: number;
  messages: ChatMessage[];
  aiModel?: string;
  aiReasoningEffort?: string;
  aiSpeed?: AISpeed;
  tripo3dActive?: boolean;
  tripo3dPrompt?: string;
  tripoModelVersion?: string;
  drafts?: Record<string, DraftFile>;
  contextUsage?: ContextUsage;
  sessionId?: string;
  waveformPeaks?: number[];
  workTimeEntries?: WorkTimeEntry[];
  /** Modo Creador de Contenido: activa investigación de tendencias, análisis de cuenta TikTok propia y recomendaciones pre-video. */
  modoCreador?: boolean;
  /** TikTok account this video is made for; projects without it belong to the first account. */
  creadorCuentaId?: string;
  creadorRecomendacion?: CreadorRecomendacion | null;
  creadorRecomendacionAprobada?: boolean;
  /** Estado del flujo de 5 fases para Video Propio (croquis B/N, grabaciones subidas y fase actual). */
  videoPropio?: VideoPropioEstado;
  /** En estilo Video Propio: activa la generación de una locución guía con emoción e intensidad partida por escena en la fase de Idea/Croquis. */
  videoPropioEjemploVoz?: boolean;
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
  vertices?: number;
  caras?: number;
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
  useNanoBanana?: boolean;
}

export interface TripoTaskData {
  taskId: string;
  prompt: string;
  type?: 'text-to-model' | 'image-to-model' | string;
  status: 'queued' | 'running' | 'success' | 'failed';
  stage?: 'generating-image' | 'uploading-image' | 'generating-3d' | 'completed' | 'failed';
  progress?: number;
  modelUrl?: string;
  localPath?: string;
  thumbnailUrl?: string;
  nanoImageUrl?: string;
  nanoPrompt?: string;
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
  /** Measured progress of a long step (voice generation). */
  avance?: { porcentaje: number; texto: string };
  input: Record<string, any>;
  output?: string;
  /** Imágenes producidas por el paso (p. ej. poses generadas con Nano Banana). */
  images?: string[];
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
  avance?: boolean; // Línea corta de progreso del Director ("» ...")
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
  croquisImages?: CroquisEscena[];
  storyboardUrl?: string;
  audioEjemploCompletoUrl?: string;
  audioEjemploMeta?: { voz?: string; proveedor?: string; duracionTotal?: number; metodoAlineacion?: string } | null;
  pedirGrabacion?: boolean;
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
