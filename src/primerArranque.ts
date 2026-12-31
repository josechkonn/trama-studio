// First-run setup: turns GET /api/piezas into the items the setup screen shows.
// Pure functions (no React, no fetch) so they can be tested with node:test.

export type EstadoPieza = 'listo' | 'falta' | 'instalando' | 'error' | 'comprobando';
export type IdPieza = 'motorVideo' | 'ffmpeg' | 'navegador' | 'python' | 'transcripcion' | 'reaVideo' | 'voiceStudio';

export interface ItemPieza {
  id: IdPieza;
  titulo: string;
  descripcion: string;
  estado: EstadoPieza;
  porcentaje: number | null;
  detalle: string;
  opcional: boolean;
  pesoEstimadoMb?: number;
  seleccionadoPorDefecto?: boolean;
}

interface Instalacion {
  activa?: boolean;
  progreso?: { bajados?: number; total?: number; pieza?: number; piezas?: number; fase?: string; grupo?: string; detalle?: string; porcentaje?: number } | null;
  error?: string | null;
}

interface RespuestaPieza {
  estado?: any;
  instalacion?: Instalacion;
  /** The server has not finished its first check of this piece yet. */
  comprobando?: boolean;
}

export type RespuestaPiezas = Partial<Record<IdPieza, RespuestaPieza>>;
export type SeleccionOpcionales = Partial<Record<IdPieza, boolean>>;

/** Install order: ffmpeg first (everything uses it), then the render browser, Python, transcription, and optional tools. */
const ORDEN: {
  id: IdPieza;
  titulo: string;
  descripcion: string;
  opcional: boolean;
  pesoEstimadoMb?: number;
  seleccionadoPorDefecto?: boolean;
  lista: (estado: any) => boolean;
  noDisponible?: (estado: any) => boolean;
}[] = [
  {
    id: 'motorVideo',
    titulo: 'Motor de animación',
    descripcion: 'Remotion y three.js para componer cada escena. Se prepara solo al instalar o actualizar.',
    opcional: false,
    pesoEstimadoMb: 95,
    lista: (e) => Boolean(e?.listo)
  },
  { id: 'ffmpeg', titulo: 'Motor de video', descripcion: 'FFmpeg completo para editar, mezclar y exportar.', opcional: false, pesoEstimadoMb: 120, lista: (e) => Boolean(e?.completo) },
  { id: 'navegador', titulo: 'Navegador de render', descripcion: 'Chrome para dibujar cada cuadro del video.', opcional: false, pesoEstimadoMb: 160, lista: (e) => e?.necesitaDescarga === false },
  { id: 'python', titulo: 'Análisis de audio e imagen', descripcion: 'Python con los paquetes básicos de sonido y revisión.', opcional: false, pesoEstimadoMb: 180, lista: (e) => Boolean(e?.grupos?.nucleo?.instalado) },
  {
    id: 'transcripcion',
    titulo: 'Transcripción de voz',
    descripcion: 'Solo Parakeet, para sincronizar la voz. Whisper se instala si un estilo lo pide.',
    opcional: false,
    pesoEstimadoMb: 640,
    lista: (e) => Boolean(e?.listo),
    noDisponible: (e) => e?.disponible === false
  },
  {
    id: 'reaVideo',
    titulo: 'Analizar videos de referencia (rea-video)',
    descripcion: 'Deconstruye cualquier video plano a plano (VIDEO.md + reporte) para IA Libre o crear estilos .trama-style.',
    opcional: true,
    pesoEstimadoMb: 420,
    seleccionadoPorDefecto: true,
    lista: (e) => Boolean(e?.listo),
    noDisponible: (e) => e?.disponible === false
  },
  {
    id: 'voiceStudio',
    titulo: 'Clonación de voz local (VoiceStudio)',
    descripcion: 'Descarga y abre el instalador oficial de VoiceStudio para clonar y sintetizar voces en tu equipo.',
    opcional: true,
    pesoEstimadoMb: 650,
    seleccionadoPorDefecto: false,
    lista: (e) => Boolean(e?.instalado),
    noDisponible: (e) => e?.disponible === false
  }
];

export function formatoBytes(bytes: number): string {
  return `${(bytes / 1048576).toFixed(1).replace('.', ',')} MB`;
}

function detalleProgreso(progreso: Instalacion['progreso']): { porcentaje: number | null; detalle: string } {
  if (progreso?.total && progreso.bajados !== undefined) {
    return {
      porcentaje: Math.min(100, Math.round((100 * progreso.bajados) / progreso.total)),
      detalle: `${formatoBytes(progreso.bajados)} de ${formatoBytes(progreso.total)}${progreso.piezas && progreso.piezas > 1 ? ` · parte ${progreso.pieza} de ${progreso.piezas}` : ''}`
    };
  }
  if (progreso?.fase === 'extrayendo' && typeof progreso.porcentaje === 'number') {
    return { porcentaje: progreso.porcentaje, detalle: `Descomprimiendo… ${progreso.porcentaje}%` };
  }
  if (progreso?.detalle) return { porcentaje: null, detalle: progreso.detalle };
  if (progreso?.fase === 'pip') return { porcentaje: null, detalle: 'Instalando paquetes…' };
  return { porcentaje: null, detalle: 'Preparando…' };
}

/** The video runtime only exists in the packaged app; in development (or with an older server) it is not listed. */
const aplica = (id: IdPieza, respuesta: RespuestaPiezas | null | undefined) =>
  id !== 'motorVideo' || Boolean(respuesta?.motorVideo && respuesta.motorVideo.estado?.necesario !== false);

export function resumirPiezas(respuesta: RespuestaPiezas | null | undefined): ItemPieza[] {
  return ORDEN.filter(({ id }) => aplica(id, respuesta)).map(({ id, titulo, descripcion, opcional, pesoEstimadoMb, seleccionadoPorDefecto, lista, noDisponible }) => {
    const pieza = respuesta?.[id];
    const inst = pieza?.instalacion;
    const peso = typeof pieza?.estado?.pesoEstimadoMb === 'number' ? pieza.estado.pesoEstimadoMb : pesoEstimadoMb;
    const base = {
      id,
      titulo,
      descripcion,
      opcional,
      pesoEstimadoMb: peso,
      seleccionadoPorDefecto,
      porcentaje: null as number | null
    };
    if (inst?.activa) return { ...base, estado: 'instalando' as const, ...detalleProgreso(inst.progreso) };
    if (pieza?.comprobando) return { ...base, estado: 'comprobando' as const, detalle: 'Comprobando…' };
    if (noDisponible?.(pieza?.estado)) return { ...base, estado: 'listo' as const, detalle: 'No disponible en este equipo' };
    if (lista(pieza?.estado)) return { ...base, estado: 'listo' as const, detalle: 'Listo' };
    if (inst?.error) return { ...base, estado: 'error' as const, detalle: `No se pudo instalar: ${inst.error}` };
    return { ...base, estado: 'falta' as const, detalle: opcional ? 'Opcional · bajo demanda' : 'Se descargará ahora' };
  });
}

function aplicaEnSetup(item: ItemPieza, seleccionados?: SeleccionOpcionales): boolean {
  if (!item.opcional) return true;
  return Boolean(seleccionados?.[item.id]);
}

export function necesitaPreparar(items: ItemPieza[], seleccionados?: SeleccionOpcionales): boolean {
  return items.some((i) => aplicaEnSetup(i, seleccionados) && i.estado !== 'listo');
}

/** Next piece to install automatically: none while one is installing or after an error (the user retries). */
export function siguientePorInstalar(items: ItemPieza[], seleccionados?: SeleccionOpcionales): IdPieza | null {
  if (items.some((i) => i.estado === 'instalando' || i.estado === 'error')) return null;
  return items.find((i) => aplicaEnSetup(i, seleccionados) && i.estado === 'falta')?.id ?? null;
}

/** Next piece to install in the setup wizard: only pieces the user explicitly chose (essentials included). */
export function siguienteElegido(items: ItemPieza[], elegidos: SeleccionOpcionales): IdPieza | null {
  if (items.some((i) => i.estado === 'instalando' || i.estado === 'error')) return null;
  return items.find((i) => Boolean(elegidos[i.id]) && i.estado === 'falta')?.id ?? null;
}

/** localStorage flag: the first-run setup wizard was completed. */
export const CLAVE_CONFIG_INICIAL = 'trama_config_inicial_v1';
/** localStorage flag: the user skipped essential dependencies in the wizard, so PrimerArranque must not force them. */
export const CLAVE_DEPENDENCIAS_OMITIDAS = 'trama_dependencias_omitidas';
