// Types for capacidades.mjs, consumed by the studio (TypeScript strict).
export type ModoProduccion = 'guionado' | 'edicion' | 'autonomo';
export type ModoVozCap = 'ai-studio' | 'elevenlabs' | 'voicestudio' | 'custom-upload';
export type Requisito = 'no' | 'opcional' | 'obligatoria';
export type GrabacionesWeb = 'no' | 'ia-decide' | 'siempre';
export type TipoAdjunto = 'imagen' | 'video' | 'audio' | 'documento';
export type FormatoCap = 'vertical' | 'horizontal';
export type ValorCampo = string | number | boolean;

export interface CampoPropio {
  id: string;
  tipo: 'select' | 'toggle' | 'texto' | 'numero';
  etiqueta: string;
  ayuda?: string;
  opciones?: { valor: string; etiqueta: string }[];
  min?: number;
  max?: number;
  paso?: number;
  defecto: ValorCampo;
  destino: 'director' | 'render' | 'ambos';
}

export type PanelProceso = 'progreso' | 'documentos' | 'guionTecnico' | 'narracion' | 'tomas' | 'fondos' | 'color' | 'material' | 'archivos' | 'mesa' | 'referencias';
export const PANELES: PanelProceso[];

export interface Capacidades {
  modo: ModoProduccion;
  etapas: { idea: boolean; guion: boolean };
  voz: { origen: 'sintetica' | 'grabacion'; modos: ModoVozCap[]; requerida: Requisito; edicionGrabacion?: 'tal-cual' | 'limpiar' | 'editar-y-alinear'; transcripcion?: 'automatica' | 'whisper' };
  entradas: { grabacionesVideo: Requisito; grabacionesWeb: GrabacionesWeb; adjuntos: TipoAdjunto[] };
  formatos: FormatoCap[];
  duracion: { opciones: number[]; min: number; max: number; defecto: number };
  palabrasPorSegundo: number;
  controles: { modoCreador: boolean; personaje: boolean; tripo3d: boolean };
  paneles: Record<PanelProceso, boolean>;
  placeholder: string | null;
  camposPropios: CampoPropio[];
}

export function estiloDeMotor(motorBase: string): string | null;
export function capacidadesNativas(estiloId: string | null | undefined): Capacidades;
export function validarInterfaz(obj: unknown, opts?: { motorBase?: string }): { valido: boolean; problemas: string[]; interfaz: Partial<Capacidades> };
export function resolverCapacidades(args: { motorBase?: string; interfaz?: unknown }): Capacidades;
export function ajustarDuracion(actual: number, cap: Capacidades): number;
export function valoresCamposPorDefecto(cap: Capacidades): Record<string, ValorCampo>;
export function normalizarValoresCampos(cap: Capacidades, valores?: Record<string, unknown>): Record<string, ValorCampo>;
export function resumenCatalogoParaIA(): string;
export const EJEMPLO_INTERFAZ: Record<string, unknown>;
