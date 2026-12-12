// Shot references drawn by the style's director (MCP referencias-plano): one sheet per shot with the frame at real
// scale, the top-down plan and the side view, plus an optional AI illustration that follows the same frame.

export interface PlanoReferencia {
  numero: number;
  nombre?: string;
  escalaNombre: string;
  angulo: string;
  lenteMm: number;
  distanciaM: number;
  alturaCamaraM: number;
  movimiento: string;
  lamina: string;
  ilustracion?: string;
}
export interface TomaReferencia { id: string; planos: number[]; posicion?: string; lamina: string }
export interface IndiceReferencias { titulo?: string; formato?: string; generado?: string; planos: PlanoReferencia[]; tomas?: TomaReferencia[]; avisos?: string[] }
