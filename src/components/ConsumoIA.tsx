import React, { useEffect, useState } from 'react';
import { nombreCortoModelo } from '../hooks/useOtrasIA';

interface Consumo {
  turnos: number; ms: number; entrada: number | null; salida: number | null; costoUsd: number | null;
  parcial: { tokens: boolean; costo: boolean }; modelos: { modelo: string }[];
}
const tiempo = (ms: number) => { const min = Math.round(ms / 60000); return min < 1 ? 'Menos de 1 min' : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`; };
const compacto = new Intl.NumberFormat('es', { notation: 'compact', maximumFractionDigits: 1 });

/** What the AI spent on this video. */
export const ConsumoIA: React.FC<{ projectId: string; darkMode: boolean }> = ({ projectId, darkMode }) => {
  const [c, setC] = useState<Consumo | null>(null);
  useEffect(() => {
    let vigente = true;
    setC(null);
    fetch(`http://localhost:4949/api/consumo/${encodeURIComponent(projectId)}`).then((r) => r.json()).then((d) => { if (vigente && d.success) setC(d.consumo); }).catch(() => {});
    return () => { vigente = false; };
  }, [projectId]);
  if (!c?.turnos) return null;
  const suave = darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]', fuerte = darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]';
  const alMenos = (parcial: boolean, texto: string) => (parcial ? `Al menos ${texto}` : texto);
  const filas = [
    ['Tiempo de IA', tiempo(c.ms)],
    ['Tokens', c.entrada === null || c.salida === null ? 'Sin datos' : alMenos(c.parcial.tokens, compacto.format(c.entrada + c.salida))],
    ['Costo a precio de API', c.costoUsd === null ? 'Sin datos' : alMenos(c.parcial.costo, `$${c.costoUsd.toFixed(2)}`)],
    ['Modelos', c.modelos.map((m) => nombreCortoModelo(m.modelo)).join(', ')]
  ];
  return (
    <section aria-label="Consumo de IA" className={`space-y-2 pt-3 border-t ${darkMode ? 'border-dark-border-subtle' : 'border-light-border-subtle'}`}>
      <h4 className={`text-xs font-semibold ${fuerte}`}>Consumo de IA</h4>
      <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-3">
        {filas.map(([k, v]) => (
          <div key={k}><dt className={`text-[12px] ${suave}`}>{k}</dt><dd className={`text-[13px] font-medium font-mono tabular-nums mt-0.5 break-words ${fuerte}`}>{v}</dd></div>
        ))}
      </dl>
      {c.costoUsd !== null && <p className={`text-xs ${suave}`}>Si usas una suscripción, esto no se te cobra aparte: sirve para comparar.</p>}
    </section>
  );
};
