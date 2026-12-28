import type { EstiloCatalogo, RepartoEstilo } from '../../../src/types';
export interface TomaGuion { id: string; escenaId: string; nombre: string; texto: string; visual: string; propuesta: string | null; motivo: string; pedido: boolean }
export function idEscena(escena: { numero?: number } | undefined, i: number): string;
export function tomasDeGuion(escenas?: unknown[]): TomaGuion[];
export function repartoDeGuion(opts: { escenas: unknown[]; estilos: Partial<EstiloCatalogo>[]; previo?: RepartoEstilo[]; formato?: string }): { tomas: TomaGuion[]; reparto: RepartoEstilo[]; avisos: { tomaId: string; estiloId: string; mensaje: string }[] };
export function porEscena(reparto?: RepartoEstilo[]): Map<string, RepartoEstilo[]>;
export function ordenDeReparto(texto: string, opts: { estilos: Partial<EstiloCatalogo>[]; escenas: unknown[] }): { escenaId: string; estiloId: string }[];
