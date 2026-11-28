// First-run setup: turns GET /api/piezas into the items the setup screen shows.
// Pure functions (no React, no fetch) so they can be tested with node:test.

export type EstadoPieza = 'listo' | 'falta' | 'instalando' | 'error';
export type IdPieza = 'ffmpeg' | 'navegador' | 'python' | 'transcripcion';

export interface ItemPieza {
  id: IdPieza;
  titulo: string;
  descripcion: string;
  estado: EstadoPieza;
  porcentaje: number | null;
  detalle: string;
}

interface Instalacion {
  activa?: boolean;
  progreso?: { bajados?: number; total?: number; pieza?: number; piezas?: number; fase?: string; grupo?: string } | null;
  error?: string | null;
}

interface RespuestaPieza {
  estado?: any;
  instalacion?: Instalacion;
}

export type RespuestaPiezas = Partial<Record<IdPieza, RespuestaPieza>>;

/** Install order: ffmpeg first (everything uses it), then the render browser, Python, and transcription (needs Python). */
const ORDEN: { id: IdPieza; titulo: string; descripcion: string; lista: (estado: any) => boolean; noDisponible?: (estado: any) => boolean }[] = [
  { id: 'ffmpeg', titulo: 'Motor de video', descripcion: 'FFmpeg completo para editar, mezclar y exportar.', lista: (e) => Boolean(e?.completo) },
  { id: 'navegador', titulo: 'Navegador de render', descripcion: 'Chrome para dibujar cada cuadro del video.', lista: (e) => e?.necesitaDescarga === false },
  { id: 'python', titulo: 'Análisis de audio e imagen', descripcion: 'Python con los paquetes básicos de sonido y revisión.', lista: (e) => Boolean(e?.grupos?.nucleo?.instalado) },
  {
    id: 'transcripcion',
    titulo: 'Transcripción de voz',
    descripcion: 'Parakeet, para sincronizar la voz con las escenas y los subtítulos.',
    lista: (e) => Boolean(e?.listo),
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
  if (progreso?.fase === 'pip') return { porcentaje: null, detalle: 'Instalando paquetes…' };
  return { porcentaje: null, detalle: 'Preparando…' };
}

export function resumirPiezas(respuesta: RespuestaPiezas | null | undefined): ItemPieza[] {
  return ORDEN.map(({ id, titulo, descripcion, lista, noDisponible }) => {
    const pieza = respuesta?.[id];
    const inst = pieza?.instalacion;
    const base = { id, titulo, descripcion, porcentaje: null as number | null };
    if (inst?.activa) return { ...base, estado: 'instalando' as const, ...detalleProgreso(inst.progreso) };
    if (noDisponible?.(pieza?.estado)) return { ...base, estado: 'listo' as const, detalle: 'No disponible en este equipo' };
    if (lista(pieza?.estado)) return { ...base, estado: 'listo' as const, detalle: 'Listo' };
    if (inst?.error) return { ...base, estado: 'error' as const, detalle: `No se pudo instalar: ${inst.error}` };
    return { ...base, estado: 'falta' as const, detalle: 'Se descargará ahora' };
  });
}

export function necesitaPreparar(items: ItemPieza[]): boolean {
  return items.some((i) => i.estado !== 'listo');
}

/** Next piece to install automatically: none while one is installing or after an error (the user retries). */
export function siguientePorInstalar(items: ItemPieza[]): IdPieza | null {
  if (items.some((i) => i.estado === 'instalando' || i.estado === 'error')) return null;
  return items.find((i) => i.estado === 'falta')?.id ?? null;
}
