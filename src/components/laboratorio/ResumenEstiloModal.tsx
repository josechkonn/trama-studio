import React, { useState } from 'react';
import { CheckCircle2, AlertTriangle, Loader2, X } from 'lucide-react';
import { pedir } from './Laboratorio';
import { PanelInterfazEstudio, PanelPlanificacionEscenas, type PlanificacionEstilo } from './PanelInterfazEstudio';
import type { Capacidades } from '../../../resources/motor/interfaz/capacidades.mjs';

const API_PAQUETES = 'http://localhost:4949/api/estilos-usuario';

export interface DatosResumenEstilo {
  manifest: {
    id: string; nombre: string; descripcion: string; motorBase: string; activo?: boolean;
    etapas: { nombre: string; fase?: string; secciones?: { nombre: string }[] }[];
  };
  capacidades?: Capacidades;
  planificacion?: PlanificacionEstilo | null;
  verificacion?: { valido: boolean; checks: { nombre: string; ok: boolean; detalle: string }[] };
  /** false for an unsaved draft: it cannot be activated yet. */
  guardado: boolean;
}

const GRABACIONES_WEB_TXT: Record<string, string> = { no: 'No usa grabaciones de navegador', 'ia-decide': 'La IA decide cuándo grabar el navegador', siempre: 'Siempre graba el navegador' };

const Seccion: React.FC<{ titulo: string; children: React.ReactNode }> = ({ titulo, children }) => (
  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-1.5">
    <h5 className="text-[11px] font-semibold text-slate-400">{titulo}</h5>
    {children}
  </div>
);

export const ResumenEstiloModal: React.FC<{
  datos: DatosResumenEstilo;
  onCerrar: () => void;
  onEstilos: (estilos: any[]) => void;
}> = ({ datos, onCerrar, onEstilos }) => {
  const { manifest, capacidades, planificacion, verificacion } = datos;
  const [activo, setActivo] = useState(manifest.activo !== false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const web = (capacidades?.entradas as { grabacionesWeb?: string } | undefined)?.grabacionesWeb || 'no';

  const cambiar = async (valor: boolean) => {
    setGuardando(true);
    setError('');
    try {
      const r = await pedir<{ estilo: { activo?: boolean }; estilos: any[] }>(`${API_PAQUETES}/${encodeURIComponent(manifest.id)}/activo`, {
        method: 'PUT',
        body: JSON.stringify({ activo: valor })
      });
      setActivo(r.estilo?.activo !== false);
      onEstilos(r.estilos);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="max-w-2xl w-full max-h-[90vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700">
        <div className="flex items-center justify-between gap-2 p-4 border-b border-slate-800">
          <h3 className="text-[14px] font-semibold text-white">Plan del estilo: {manifest.nombre}</h3>
          <button type="button" onClick={onCerrar} className="p-1 rounded text-slate-400 hover:text-white" title="Cerrar"><X className="w-4 h-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <Seccion titulo="Identidad">
            <p className="text-[13px] font-bold text-amber-300">{manifest.nombre}</p>
            <p className="text-[12px] text-slate-300">{manifest.descripcion}</p>
            <p className="text-[11px] text-slate-500">Motor base: {manifest.motorBase}</p>
          </Seccion>

          <Seccion titulo={`Etapas (${manifest.etapas.length})`}>
            {manifest.etapas.map((e, i) => (
              <div key={i} className="text-[11px] leading-snug">
                <p className="text-slate-200 font-medium">{i + 1}. {e.nombre}{e.fase ? <span className="text-slate-500 font-normal"> · {e.fase}</span> : null}</p>
                {e.secciones?.length ? <p className="text-slate-500">{e.secciones.map((x) => x.nombre).join(' · ')}</p> : null}
              </div>
            ))}
          </Seccion>

          {capacidades ? <PanelInterfazEstudio cap={capacidades} /> : null}
          {planificacion ? <PanelPlanificacionEscenas plan={planificacion} /> : (
            <Seccion titulo="Planificación de escenas"><p className="text-[11px] text-slate-500">Este estilo no define planificación de escenas.</p></Seccion>
          )}

          <Seccion titulo="Grabaciones de navegador">
            <p className="text-[11px] text-slate-300">{GRABACIONES_WEB_TXT[web] || web}</p>
          </Seccion>

          {verificacion ? (
            <Seccion titulo="Verificación">
              <p className={`text-[11px] font-bold ${verificacion.valido ? 'text-emerald-400' : 'text-red-400'}`}>{verificacion.valido ? 'APROBADO' : 'REVISAR'}</p>
              {verificacion.checks.map((c, i) => (
                <div key={i} className="flex items-start gap-1.5 text-[11px]">
                  {c.ok ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 flex-shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 text-red-400 mt-0.5 flex-shrink-0" />}
                  <div><p className="text-slate-200 font-medium">{c.nombre}</p><p className="text-slate-500">{c.detalle}</p></div>
                </div>
              ))}
            </Seccion>
          ) : null}
        </div>

        <div className="p-4 border-t border-slate-800 space-y-2">
          {error ? <p className="text-[11px] text-red-400">{error}</p> : null}
          {datos.guardado ? (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-[12px] text-slate-200 cursor-pointer">
                <input type="checkbox" role="switch" checked={activo} disabled={guardando} onChange={(e) => cambiar(e.target.checked)} />
                Estilo activo
              </label>
              <span className={`text-[11px] ${activo ? 'text-emerald-400' : 'text-slate-500'}`}>{activo ? 'Activo: aparece en el estudio' : 'Desactivado: oculto en el estudio'}</span>
              <div className="ml-auto flex gap-2">
                <button type="button" onClick={() => cambiar(false)} disabled={guardando || !activo}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 text-[12px] text-slate-300 disabled:opacity-40">Dejar desactivado</button>
                <button type="button" onClick={() => cambiar(true)} disabled={guardando || activo}
                  className="px-3.5 py-1.5 rounded-md bg-trama-500 text-[#F4F1EC] font-semibold text-[12px] hover:bg-amber-400 disabled:opacity-40 inline-flex items-center gap-1.5">
                  {guardando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null} Activar estilo
                </button>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-slate-500">Guarda el estilo en Mis estilos para poder activarlo o desactivarlo.</p>
          )}
        </div>
      </div>
    </div>
  );
};
