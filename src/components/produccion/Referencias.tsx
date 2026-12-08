import React from 'react';
import { VistaArchivo } from './MaterialMesa';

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

const metros = (n: number) => `${(Math.round(n * 10) / 10).toFixed(1).replace('.', ',')} m`;
const dos = (n: number) => String(n).padStart(2, '0');

export const VistaReferencias: React.FC<{ projectId: string; indice: IndiceReferencias }> = ({ projectId, indice }) => {
  if (!indice.planos.length) {
    return <p className="text-[13px] text-slate-400">El director todavía no dibujó las referencias de plano. Aparecen aquí cuando el guion técnico está listo.</p>;
  }
  return (
    <div className="flex flex-col gap-6 min-w-0">
      {indice.avisos?.length ? (
        <ul className="text-[12px] text-amber-300/90 list-disc pl-5 space-y-1">{indice.avisos.map((a) => <li key={a}>{a}</li>)}</ul>
      ) : null}
      {indice.planos.map((p) => (
        <section key={p.numero} className="min-w-0">
          <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-2">
            <h3 className="text-[14px] font-semibold text-slate-100">P{dos(p.numero)} · {p.escalaNombre}{p.nombre ? ` · ${p.nombre}` : ''}</h3>
            <span className="text-[12px] tabular-nums text-slate-400">cámara a {metros(p.distanciaM)} · altura {metros(p.alturaCamaraM)} · {p.lenteMm} mm · {p.angulo}{p.movimiento !== 'fijo' ? ` · ${p.movimiento}` : ''}</span>
          </header>
          <div className={p.ilustracion ? 'grid gap-3 md:grid-cols-[2fr_1fr] items-start' : ''}>
            <VistaArchivo projectId={projectId} ruta={p.lamina} nombre={`Referencia del plano ${p.numero}`} tipo="imagen" version={indice.generado} entera />
            {p.ilustracion && <VistaArchivo projectId={projectId} ruta={p.ilustracion} nombre={`Ilustración del plano ${p.numero}`} tipo="imagen" version={indice.generado} entera />}
          </div>
        </section>
      ))}
      {indice.tomas?.length ? (
        <>
          <h3 className="text-[13px] font-semibold text-slate-300 pt-2">Tomas · cómo se graba cada una</h3>
          {[...indice.tomas].sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1))).map((t) => (
            <section key={t.id} className="min-w-0">
              <header className="flex flex-wrap items-baseline gap-x-3 mb-2">
                <h4 className="text-[14px] font-semibold text-slate-100">{t.id}</h4>
                <span className="text-[12px] text-slate-400">cubre {t.planos.length === 1 ? `el plano ${t.planos[0]}` : `los planos ${t.planos.join(', ')}`}</span>
              </header>
              <VistaArchivo projectId={projectId} ruta={t.lamina} nombre={`Lámina de rodaje ${t.id}`} tipo="imagen" version={indice.generado} entera />
            </section>
          ))}
        </>
      ) : null}
    </div>
  );
};
