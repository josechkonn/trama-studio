import type { StageFase } from './types';
import type { Capacidades } from '../resources/motor/interfaz/capacidades.mjs';

export interface EtapaEstiloProyecto { nombre: string; fase: string; secciones?: { nombre: string; tipo?: string }[] }
export interface EtapaBarra { key: string; label: string; fase: StageFase; completada: boolean; actual: boolean; detalle?: string }

/** Real progress read from the style's process (GET /api/ai/proceso-estilo): stages and their documents. */
export interface ProgresoProceso {
  etapas: { nombre: string; fase?: string; hecho: boolean }[];
  documentos: { etapa: string; estado: string }[];
}

type CapEtapas = Pick<Capacidades, 'etapas'> & { voz?: Pick<Capacidades['voz'], 'requerida'> };

const FASES: StageFase[] = ['idea', 'guion', 'voz', 'video', 'entrega'];
const NATIVAS: EtapaEstiloProyecto[] = [
  { nombre: 'Idea', fase: 'idea' }, { nombre: 'Guion', fase: 'guion' }, { nombre: 'Voz', fase: 'voz' },
  { nombre: 'Video', fase: 'video' }, { nombre: 'Entrega', fase: 'entrega' }
];

// A style's "sonido" phase is the studio's voice panel; unknown phases fall back to video.
const aFase = (fase: string): StageFase => (fase === 'sonido' ? 'voz' : (FASES as string[]).includes(fase) ? fase as StageFase : 'video');

/** The native stages a style leaves enabled: Idea and Guion drop out when its capabilities turn them off. */
const nativasSegun = (cap?: CapEtapas): EtapaEstiloProyecto[] =>
  cap ? NATIVAS.filter((e) => !(e.fase === 'voz' && cap.voz?.requerida === 'no') && !(e.fase === 'idea' && !cap.etapas.idea) && !(e.fase === 'guion' && !cap.etapas.guion)) : NATIVAS;

/** Native stage list for a style with Idea/Guion turned off; `undefined` when nothing is dropped (the bar then shows the 5 native phases). */
export function etapasNativasSegunCapacidades(cap: CapEtapas): EtapaEstiloProyecto[] | undefined {
  return cap.etapas.idea && cap.etapas.guion && cap.voz?.requerida !== 'no' ? undefined : nativasSegun(cap);
}

/** Done state of a stage from process data; `undefined` when the process does not know the stage. */
export function etapaHecha(proceso: ProgresoProceso, nombre: string): boolean | undefined {
  const etapa = proceso.etapas.find((x) => x.nombre === nombre);
  const docs = proceso.documentos.filter((d) => d.etapa === nombre);
  if (!etapa && !docs.length) return undefined;
  return Boolean(etapa?.hecho) || (docs.length > 0 && docs.every((d) => d.estado === 'listo'));
}

/**
 * Title-bar stages: the Laboratorio style's own pipeline when the project uses one (left as declared),
 * else the native phases, minus Idea/Guion when `cap` turns them off. With `proceso` data a stage is done when its
 * process stage is `hecho` or all its documents are `listo`; stages the process does not know keep the phase-index logic.
 */
export function barraEtapas(etapasEstilo: EtapaEstiloProyecto[] | undefined, etapaActual: StageFase, cap?: CapEtapas, proceso?: ProgresoProceso | null): EtapaBarra[] {
  const lista = etapasEstilo?.length ? etapasEstilo : nativasSegun(cap);
  const actual = FASES.indexOf(etapaActual);
  let marcada = false;
  return lista.map((e, i) => {
    const fase = aFase(e.fase);
    const esActual = !marcada && fase === etapaActual;
    if (esActual) marcada = true;
    const detalle = e.secciones?.length ? e.secciones.map((s) => `${s.nombre}${s.tipo ? ` (${s.tipo})` : ''}`).join(' · ') : undefined;
    const real = proceso ? etapaHecha(proceso, e.nombre) : undefined;
    return { key: `${i}-${e.nombre}`, label: e.nombre, fase, completada: real ?? FASES.indexOf(fase) < actual, actual: esActual, ...(detalle ? { detalle } : {}) };
  });
}
