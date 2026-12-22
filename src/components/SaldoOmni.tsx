import React from 'react';
import { Clapperboard } from 'lucide-react';
import { useOmni } from '../hooks/useOmni';

/** Always-visible balance of Gemini Omni in the navigation rail. Opens its options. */
export const SaldoOmni: React.FC<{ darkMode: boolean; collapsed: boolean; className: string; onClick: () => void }> = ({ darkMode, collapsed, className, onClick }) => {
  const { estado, trabajando } = useOmni();
  if (!estado) return null;
  const { total, cuentas, pausaFlow } = estado;
  const conectado = cuentas.length > 0;
  const hayFlow = cuentas.some(c => c.tipo === 'flow');
  const partes = [
    ...(hayFlow ? [`${total.creditos.toLocaleString('es')} cr`] : []),
    ...(cuentas.some(c => c.tipo === 'api') ? [`$${total.usd.toFixed(2)}`] : [])
  ];
  const saldo = conectado ? partes.join(' · ') : 'Conectar';
  const detalle = !conectado
    ? 'Gemini Omni: conecta tus cuentas para generar y retocar escenas'
    : `Gemini Omni: ${hayFlow ? `${total.creditos.toLocaleString('es')} créditos` : saldo}, unos ${total.segundos} s de video en 720p${total.sinLeer ? ` · ${total.sinLeer} ${total.sinLeer === 1 ? 'cuenta' : 'cuentas'} sin leer` : ''}${pausaFlow ? ' · Flow en pausa' : ''}${trabajando ? ' · generando un clip' : ''}`;
  const alerta = Boolean(pausaFlow) || (conectado && total.segundos < 3);
  const tono = alerta ? 'text-amber-500' : darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]';

  return (
    <button
      type="button"
      onClick={onClick}
      title={detalle}
      aria-label={detalle}
      className={`w-full rounded-control flex items-center transition-colors ${collapsed ? 'h-11 flex-col justify-center gap-0.5' : 'h-9 gap-2.5 px-2.5'} ${className}`}
    >
      <Clapperboard className={`w-4 h-4 flex-shrink-0 ${trabajando ? 'animate-pulse' : ''}`} />
      {collapsed
        ? conectado && <span className={`text-[10px] leading-none tabular-nums ${tono}`}>{hayFlow ? total.creditos.toLocaleString('es') : `$${Math.floor(total.usd)}`}</span>
        : (
          <>
            <span className="text-[13px] font-medium">Omni</span>
            <span className={`ml-auto text-xs tabular-nums truncate ${tono}`}>{saldo}</span>
          </>
        )}
    </button>
  );
};
