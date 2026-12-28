import { ajustarDuracion, capacidadesNativas, valoresCamposPorDefecto, type Capacidades } from '../resources/motor/interfaz/capacidades.mjs';
import { derivarLegado, estilosDe } from '../resources/motor/estilos/proyecto.mjs';
import type { EstiloActivo, EstiloCatalogo, VideoProject } from './types';

interface PaqueteConInterfaz { id: string; capacidades?: Capacidades; etapas?: VideoProject['etapasEstilo'] }

/** Changes the active styles of a project and everything that hangs from the main one: format, voice, controls and length. */
export function aplicarEstilos(prev: VideoProject, estilos: EstiloActivo[], catalogo: Pick<EstiloCatalogo, 'ref' | 'motor'>[], paquetes: PaqueteConInterfaz[]): VideoProject {
  const antes = estilosDe(prev);
  const base = { ...prev, estilos, repartoEstilos: prev.repartoEstilos?.filter((r) => estilos.some((e) => e.id === r.estiloId)) };
  if (estilos[0]?.id === antes[0]?.id && prev.estilos) return base;
  const legado = derivarLegado(estilos, (ref) => catalogo.find((e) => e.ref === ref)?.motor);
  const paquete = legado.estiloUsuarioId ? paquetes.find((e) => e.id === legado.estiloUsuarioId) : undefined;
  const cap = paquete?.capacidades || capacidadesNativas(legado.estilo);
  const duracion = ajustarDuracion(prev.duracionObjetivo || prev.duracionSegundos, cap);
  return {
    ...base, ...legado, etapasEstilo: paquete?.etapas,
    formato: cap.formatos.includes(prev.formato) ? prev.formato : cap.formatos[0],
    ...(cap.voz.modos.includes(prev.vozModo || 'ai-studio') ? {} : { vozModo: cap.voz.modos[0], vozOrigen: cap.voz.modos[0] }),
    camposEstilo: paquete ? valoresCamposPorDefecto(cap) : undefined,
    duracionObjetivo: duracion, duracionSegundos: duracion, palabras: Math.round(duracion * cap.palabrasPorSegundo)
  };
}
