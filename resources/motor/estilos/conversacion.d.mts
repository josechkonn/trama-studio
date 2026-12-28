export function pideProducir(texto?: string): boolean;
export function debeElegirEstilos(o: { texto?: string; activos?: { id: string }[]; hayIdea?: boolean; hayGuion?: boolean; hayVideo?: boolean; eleccion?: { origen: 'ia' | 'usuario' } | null; aprobado?: boolean }): boolean;
export function eleccionTrasCambio<T extends { origen: 'ia' | 'usuario'; refs: string[] }>(previa: T | undefined, estilos: { id: string }[]): T | undefined;
