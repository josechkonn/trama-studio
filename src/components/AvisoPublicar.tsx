import React, { useEffect, useRef, useState } from 'react';
import { NOMBRES_RED, pedirPublicar, usePublicaciones, type ResultadoPreparar } from '../hooks/usePublicar';

/** Says that the time to publish has come, also when the app was closed at that time. */
export const AvisoPublicar: React.FC = () => {
  const lista = usePublicaciones();
  const [despues, setDespues] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const avisadas = useRef(new Set<string>());
  const toca = lista.find((p) => p.estado === 'toca' && !despues.includes(p.id));

  useEffect(() => {
    const reloj = window.setInterval(() => { pedirPublicar().catch(() => {}); }, 30000);
    return () => window.clearInterval(reloj);
  }, []);
  useEffect(() => {
    setMensaje('');
    if (!toca || avisadas.current.has(toca.id)) return;
    avisadas.current.add(toca.id);
    try { new Notification(`Toca publicar en ${NOMBRES_RED[toca.red]}`, { body: toca.titulo }); } catch { /* the notice on screen is enough */ }
  }, [toca?.id]);

  if (!toca) return null;
  const hacer = async (fn: () => Promise<unknown>) => {
    setOcupado(true);
    try { await fn(); } catch (e) { setMensaje((e as Error).message); } finally { setOcupado(false); }
  };
  const btn = 'h-8 px-3 rounded-control text-[12px] font-medium bg-trama-500 text-[#F4F1EC] hover:bg-trama-400 transition-colors disabled:opacity-50';
  const btnSec = 'h-8 px-3 rounded-control text-[12px] text-[#575760] dark:text-[#A1A1AA] hover:text-[#141417] dark:hover:text-[#F4F1EC] transition-colors disabled:opacity-50';
  return (
    <div role="status" aria-live="polite" className="fixed bottom-4 left-4 z-[200] w-[340px] rounded-xl border border-[#E2DDD6] dark:border-[#2A2A32] bg-[#FFFFFF] dark:bg-[#151519] text-[#141417] dark:text-[#F4F1EC] shadow-lg p-4">
      <p className="text-[13px] font-semibold">Toca publicar en {NOMBRES_RED[toca.red]}</p>
      <p className="mt-1 text-[12px] text-[#575760] dark:text-[#A1A1AA] line-clamp-2">{mensaje || toca.titulo}</p>
      <div className="mt-3 flex flex-wrap gap-2 justify-end">
        <button type="button" onClick={() => setDespues((d) => [...d, toca.id])} className={btnSec}>Después</button>
        <button type="button" disabled={ocupado} onClick={() => hacer(() => pedirPublicar(`/${toca.id}/publicada`, 'POST'))} className={btnSec}>Ya la publiqué</button>
        <button type="button" disabled={ocupado} className={btn}
          onClick={() => hacer(async () => setMensaje((await pedirPublicar<{ resultado: ResultadoPreparar }>('/preparar', 'POST', { id: toca.id })).resultado.mensaje))}>
          {ocupado ? 'Preparando…' : 'Preparar'}
        </button>
      </div>
    </div>
  );
};
