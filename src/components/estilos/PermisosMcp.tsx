import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { EstiloActivo } from '../../types';
import { API_ESTUDIO } from '../../useCatalogoEstilos';

interface Pendiente { ref: string; estilo: string; version: string; id: string; programa: string; herramientas: string[]; paraQue: string; obligatorio: boolean; permitido: boolean; faltanClaves: string[] }

/** Notice above the message when an active style wants to run an external program, and the dialog to accept it. */
export const PermisosMcp: React.FC<{ activos: EstiloActivo[]; darkMode: boolean }> = ({ activos, darkMode }) => {
  const [pendientes, setPendientes] = useState<Pendiente[]>([]);
  const [viendo, setViendo] = useState<Pendiente | null>(null);
  const [claves, setClaves] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const ref = useRef<HTMLDialogElement>(null);
  const refs = activos.map((a) => a.id).join(',');

  const consultar = useCallback(() => {
    if (!refs) { setPendientes([]); return; }
    fetch(`${API_ESTUDIO}/api/estilos/permisos?refs=${encodeURIComponent(refs)}`).then((r) => r.json()).then((d) => setPendientes(d.pendientes || [])).catch(() => {});
  }, [refs]);
  useEffect(consultar, [consultar]);
  useEffect(() => { if (viendo && !ref.current?.open) ref.current?.showModal(); }, [viendo]);

  const p = pendientes[0];
  if (!p && !viendo) return null;
  const tenue = darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]';
  const permitir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viendo) return;
    const d = await fetch(`${API_ESTUDIO}/api/estilos/permisos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: viendo.ref, id: viendo.id, version: viendo.version, programa: viendo.programa, claves }) }).then((r) => r.json()).catch(() => ({ error: 'No se pudo guardar el permiso.' }));
    if (!d.success) { setError(d.error || 'No se pudo guardar el permiso.'); return; }
    ref.current?.close();
    consultar();
  };

  return (
    <>
      {p && (
        <div className={`flex items-center gap-2 pb-1 text-xs ${tenue}`}>
          <span className="truncate">{p.estilo} {p.obligatorio ? 'necesita' : 'puede usar'} {p.id}, un programa externo.</span>
          <button type="button" onClick={() => { setClaves({}); setError(''); setViendo(p); }} className={`h-7 px-2 flex-shrink-0 font-medium ${darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]'}`}>Revisar</button>
        </div>
      )}
      <dialog ref={ref} aria-label="Permiso para un programa externo" onClose={() => setViendo(null)} className={`m-auto w-[min(480px,calc(100vw-32px))] rounded-xl p-6 backdrop:bg-black/60 ${darkMode ? 'bg-dark-panel text-[#F4F1EC]' : 'bg-white text-[#141417]'}`}>
        {viendo && (
          <form onSubmit={permitir} className="space-y-4 text-[13px]">
            <h2 className="text-base font-semibold">¿Permitir que {viendo.estilo} use {viendo.id}?</h2>
            {viendo.paraQue && <p>{viendo.paraQue}</p>}
            <dl className="space-y-3">
              <div><dt className={tenue}>Programa</dt><dd className="font-mono break-all">{viendo.programa}</dd></div>
              <div><dt className={tenue}>Puede hacer</dt><dd>{viendo.herramientas.join(', ')}</dd></div>
            </dl>
            {viendo.faltanClaves.map((k) => (
              <label key={k} className="block space-y-1"><span className={tenue}>{k}</span>
                <input type="password" autoComplete="off" required value={claves[k] || ''} onChange={(e) => setClaves((c) => ({ ...c, [k]: e.target.value }))} className={`w-full h-9 px-3 rounded-control ${darkMode ? 'bg-dark-elevated' : 'bg-light-elevated'}`} />
              </label>
            ))}
            <p className={tenue}>No lo hace TRAMA y se ejecuta con tus permisos en este equipo. Acepta solo si confías en quien creó el estilo.{viendo.faltanClaves.length > 0 && ' La clave se guarda en este equipo y no viaja con el estilo.'}</p>
            {error && <p role="alert" className="text-amber-400">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => ref.current?.close()} className="h-9 px-4 rounded-control">Ahora no</button>
              <button type="submit" className="h-9 px-4 rounded-control font-medium bg-trama-500 hover:bg-trama-400 text-[#F4F1EC]">Permitir</button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
};
