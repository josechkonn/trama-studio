import React from 'react';
import type { Capacidades } from '../../../resources/motor/interfaz/capacidades.mjs';

export interface PlanificacionEstilo {
  activa: boolean; dimensiones: string[]; propias: { id: string; descripcion: string }[]; tomas: { min: number; max: number }; reglas: string[];
  prompts: { cuando: 'necesario' | 'siempre' | 'nunca'; guia?: string }; variacion: { modo: 'fija' | 'por-video'; variantes?: { id: string; nombre: string; descripcion?: string }[] }
}
const REQUISITO_TXT = { no: 'no', opcional: 'opcional', obligatoria: 'obligatoria' } as const;
const MODO_VOZ_TXT: Record<string, string> = { 'ai-studio': 'AI Studio', elevenlabs: 'ElevenLabs', voicestudio: 'Voice Studio', 'custom-upload': 'audio propio' };
const TIPO_CAMPO_TXT: Record<string, string> = { select: 'selector', toggle: 'interruptor', texto: 'texto', numero: 'número' };

// Read-only summary of what the studio shows when producing with this style (resolved from interfaz.json + the base engine).
export function PanelInterfazEstudio({ cap }: { cap: Capacidades }) {
  const etapas = [cap.etapas.idea ? 'Idea' : null, cap.etapas.guion ? 'Guion' : null].filter(Boolean);
  const filas: [string, string][] = [
    ['Etapas previas', etapas.length ? etapas.join(' y ') : 'ninguna (va directo a producir)'],
    ['Voz', `${cap.voz.origen === 'grabacion' ? 'grabada por ti' : 'sintética'} · ${cap.voz.modos.map((m) => MODO_VOZ_TXT[m] || m).join(', ')} · ${REQUISITO_TXT[cap.voz.requerida]}`],
    ['Grabaciones de video', REQUISITO_TXT[cap.entradas.grabacionesVideo]],
    ['Adjuntos', cap.entradas.adjuntos.length ? cap.entradas.adjuntos.join(', ') : 'ninguno'],
    ['Formatos', cap.formatos.map((f) => (f === 'vertical' ? 'vertical' : 'horizontal')).join(' y ')],
    ['Duración', `${cap.duracion.min}–${cap.duracion.max} s (por defecto ${cap.duracion.defecto} s)`],
    ['Controles', [`modo creador ${cap.controles.modoCreador ? 'sí' : 'no'}`, `personaje ${cap.controles.personaje ? 'sí' : 'no'}`, `modelos 3D ${cap.controles.tripo3d ? 'sí' : 'no'}`].join(' · ')]
  ];
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-1.5">
      <h5 className="text-[11px] font-semibold text-slate-400">Interfaz en el estudio</h5>
      <dl className="space-y-1">
        {filas.map(([k, v]) => (
          <div key={k} className="text-[11px] leading-snug"><dt className="inline text-slate-500">{k}: </dt><dd className="inline text-slate-300">{v}</dd></div>
        ))}
      </dl>
      {cap.camposPropios.length ? (
        <div className="pt-1 space-y-0.5">
          <p className="text-[11px] text-slate-500">Campos propios ({cap.camposPropios.length})</p>
          {cap.camposPropios.map((c) => (
            <p key={c.id} className="text-[11px] text-slate-300">
              {c.etiqueta} <span className="text-slate-500">· {TIPO_CAMPO_TXT[c.tipo] || c.tipo} · por defecto {String(c.defecto)}</span>
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const DIMENSION_TXT: Record<string, string> = { encuadre: 'encuadre', camara: 'cámara', luz: 'luz', imagen: 'imagen', recursos: 'recursos', tecnicaCine: 'técnica de cine', tecnicaEdicion: 'técnica de edición' };
const PROMPTS_TXT = { necesario: 'solo en las tomas que lo necesitan', siempre: 'en todas las tomas', nunca: 'ninguno' } as const;

// Read-only summary of how each scene and take is planned for this style (planificacion.json with defaults filled).
export function PanelPlanificacionEscenas({ plan }: { plan: PlanificacionEstilo }) {
  const variantes = plan.variacion.variantes || [];
  const filas: [string, string][] = [
    ['Planificación', plan.activa ? 'activa' : 'desactivada'],
    ['Dimensiones', [...plan.dimensiones.map((d) => DIMENSION_TXT[d] || d), ...plan.propias.map((p) => `${p.id} (propia)`)].join(', ') || 'ninguna'],
    ['Tomas por escena', `${plan.tomas.min}–${plan.tomas.max}`],
    ['Prompts de generación', PROMPTS_TXT[plan.prompts.cuando] || plan.prompts.cuando],
    ['Archivos de reglas', String(plan.reglas.length)],
    ['Variación', plan.variacion.modo === 'por-video' ? 'cambia en cada video' : 'fija']
  ];
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-1.5">
      <h5 className="text-[11px] font-semibold text-slate-400">Planificación de escenas</h5>
      <dl className="space-y-1">
        {filas.map(([k, v]) => (
          <div key={k} className="text-[11px] leading-snug"><dt className="inline text-slate-500">{k}: </dt><dd className="inline text-slate-300">{v}</dd></div>
        ))}
      </dl>
      {variantes.length ? (
        <div className="pt-1 space-y-0.5">
          <p className="text-[11px] text-slate-500">Variantes ({variantes.length})</p>
          {variantes.map((v) => <p key={v.id} className="text-[11px] text-slate-300">{v.nombre}</p>)}
        </div>
      ) : null}
    </div>
  );
}

