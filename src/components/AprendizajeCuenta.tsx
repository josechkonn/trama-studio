import React from 'react';
import { Undo2 } from 'lucide-react';
import { CreadorAprendizaje } from '../types';

const NIVEL = {
  funciono: ['Funcionó', 'text-emerald-500'],
  normal: ['Normal', ''],
  flojo: ['Flojo', 'text-amber-500']
} as const;

const CAMPO: Record<string, string> = {
  nombre: 'nicho', descripcion: 'enfoque', audiencia: 'audiencia', pais: 'país', idioma: 'idioma', keywords: 'búsquedas', hashtags: 'hashtags', estrategia: 'estrategia'
};
const fecha = (iso: string) => new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short' });

interface Props {
  t: { muted: string; faint: string };
  btnGhost: string;
  aprendizaje: CreadorAprendizaje;
  estrategia: string[];
  ocupado: boolean;
  onDeshacer: () => void;
}

/** What the account learned from its videos and how that changed its niche. Rendered inside a settings group. */
export const AprendizajeCuenta: React.FC<Props> = ({ t, btnGhost, aprendizaje, estrategia, ocupado, onDeshacer }) => (
  <>
    <div className="px-4 py-3">
      <h4 className="text-[13px] font-medium">Estrategia vigente</h4>
      {estrategia.length
        ? <ul className="list-disc pl-4 mt-1 space-y-1 text-[13px]">{estrategia.map((e) => <li key={e}>{e}</li>)}</ul>
        : <p className={`text-xs mt-0.5 ${t.muted}`}>Aparecerá cuando analices la cuenta con IA.</p>}
    </div>

    <div className="px-4 py-3">
      <h4 className="text-[13px] font-medium">Videos hechos con esta cuenta</h4>
      {aprendizaje.videos.length ? (
        <ul className="mt-1.5 space-y-1.5">
          {aprendizaje.videos.map((v) => (
            <li key={v.proyectoId} className="flex items-baseline justify-between gap-3 text-xs">
              <span className="min-w-0 truncate" title={v.titulo}>{v.titulo} <span className={t.faint}>· {v.formula}</span></span>
              <span className={`flex-shrink-0 tabular-nums ${v.resultado ? NIVEL[v.resultado.nivel][1] : t.faint}`}>
                {v.resultado ? `${NIVEL[v.resultado.nivel][0]} · ${v.resultado.ratio}x tu mediana` : 'Sin resultado todavía'}
              </span>
            </li>
          ))}
        </ul>
      ) : <p className={`text-xs mt-0.5 ${t.muted}`}>Cada video que hagas en Modo Creador se guarda aquí. Su resultado se mide 48 horas después de publicarlo.</p>}
    </div>

    {aprendizaje.ajustes.length > 0 && (
      <div className="px-4 py-3">
        <h4 className="text-[13px] font-medium">Cambios en el nicho</h4>
        <ul className="mt-1.5 space-y-2.5">
          {aprendizaje.ajustes.map((a, i) => (
            <li key={a.id} className="flex items-start justify-between gap-3 text-xs">
              <span className="min-w-0">
                <span className="block">{fecha(a.fecha)} · {a.motivo}: {Object.keys(a.despues).map((c) => CAMPO[c] || c).join(', ')}</span>
                {a.resumen && <span className={`block mt-0.5 ${t.muted}`}>{a.resumen}</span>}
              </span>
              {i === 0 && (
                <button type="button" onClick={onDeshacer} disabled={ocupado} className={`${btnGhost} flex-shrink-0`}>
                  <Undo2 className="w-3.5 h-3.5" />Deshacer
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    )}
  </>
);
