export type ProveedorVoz = 'ai-studio' | 'elevenlabs' | 'voicestudio';
export function pideSintetizarVoz(texto?: string): boolean;
export function nombraOtroPaso(texto?: string): boolean;
export function pideGrabarVozPropia(texto?: string): boolean;
export function proveedorPedido(texto?: string): ProveedorVoz | null;
export function opcionesFalloVoz(opts?: { proveedor?: ProveedorVoz; voz?: string }): string[];
