import React, { useEffect, useState } from 'react';

type Estado =
  | { fase: 'disponible'; version: string; notas?: string; manual: boolean; urlDescarga?: string; etiquetaPlataforma?: string }
  | { fase: 'descargando'; version: string; porcentaje: number }
  | { fase: 'lista'; version: string; error?: string }
  | { fase: 'instalando'; version: string }
  | { fase: 'al-dia'; version: string }
  | { fase: 'error'; mensaje: string };

const native = () => (window as any).tramaNative;
const URL_RELEASES_FALLBACK = 'https://github.com/josechkonn/trama-studio/releases/latest';

function abrirEnlace(url?: string) {
  const destino = url || URL_RELEASES_FALLBACK;
  if (native()?.openExternal) {
    void native().openExternal(destino);
  } else {
    window.open(destino, '_blank', 'noopener,noreferrer');
  }
}

export function useActualizacion() {
  const [estado, setEstado] = useState<Estado | null>(null);
  useEffect(() => native()?.onUpdateState?.((e: Estado) => setEstado(e)), []);
  return {
    estado,
    descartar: () => setEstado(null),
    buscar: () => native()?.checkUpdate?.(),
    descargar: () => native()?.downloadUpdate?.(),
    instalar: () => native()?.installUpdate?.(),
    abrirEnlace
  };
}

// Aviso flotante: solo aparece cuando hay una versión nueva (o mientras se descarga / está lista).
export const AvisoActualizacion: React.FC = () => {
  const { estado, descartar, descargar, instalar } = useActualizacion();
  if (!estado || estado.fase === 'al-dia' || estado.fase === 'error') return null;
  const btn = 'h-8 px-3 rounded-control text-[12px] font-medium bg-trama-500 text-[#F4F1EC] hover:bg-trama-400 transition-colors cursor-pointer';
  const btnSec = 'h-8 px-3 rounded-control text-[12px] text-[#575760] dark:text-[#A1A1AA] hover:text-[#141417] dark:hover:text-[#F4F1EC] transition-colors cursor-pointer';
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[200] w-[340px] rounded-xl border border-[#E2DDD6] dark:border-[#2A2A32] bg-[#FFFFFF] dark:bg-[#151519] text-[#141417] dark:text-[#F4F1EC] shadow-[0_12px_32px_rgba(0,0,0,0.45)] p-4 text-[13px]"
    >
      {estado.fase === 'disponible' && (<>
        <div className="flex items-baseline justify-between gap-2">
          <button
            type="button"
            onClick={() => (estado.manual ? abrirEnlace(estado.urlDescarga) : descargar())}
            className="text-left text-[13px] font-semibold text-[#141417] dark:text-[#F4F1EC] hover:text-trama-400 underline underline-offset-2 decoration-trama-500/70 transition-colors cursor-pointer"
          >
            Nueva versión disponible: v{estado.version}
          </button>
        </div>
        {estado.notas && (
          <p className="mt-1.5 text-[12px] text-[#575760] dark:text-[#A1A1AA] line-clamp-3 whitespace-pre-line">
            {estado.notas.replace(/<[^>]+>/g, '')}
          </p>
        )}
        <p className="mt-1.5 text-[12px] text-[#575760] dark:text-[#A1A1AA]">
          {estado.manual ? (
            <button
              type="button"
              onClick={() => abrirEnlace(estado.urlDescarga)}
              className="text-left underline underline-offset-2 hover:text-[#141417] dark:hover:text-[#F4F1EC] transition-colors cursor-pointer"
            >
              Descargar instalador para {estado.etiquetaPlataforma || 'este equipo'}
            </button>
          ) : (
            'Solo se descarga lo que cambió, no la app completa.'
          )}
        </p>
        <div className="mt-3 flex gap-2 justify-end">
          <button type="button" onClick={descartar} className={btnSec}>Después</button>
          <button
            type="button"
            onClick={() => (estado.manual ? abrirEnlace(estado.urlDescarga) : descargar())}
            className={btn}
          >
            {estado.manual ? `Descargar para ${estado.etiquetaPlataforma || 'tu equipo'}` : 'Descargar actualización'}
          </button>
        </div>
      </>)}
      {estado.fase === 'descargando' && (<>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold">Descargando v{estado.version}…</span>
          <span className="font-mono text-[12px] tabular-nums text-[#575760] dark:text-[#A1A1AA]">{estado.porcentaje}%</span>
        </div>
        <div
          role="progressbar"
          aria-label="Descarga de actualización"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={estado.porcentaje}
          className="mt-2 h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden"
        >
          <div className="h-full rounded-full bg-trama-500 transition-[width] duration-200 ease-out" style={{ width: `${estado.porcentaje}%` }} />
        </div>
      </>)}
      {estado.fase === 'lista' && (<>
        <div className="text-[13px] font-semibold">Versión {estado.version} lista</div>
        {estado.error && <p role="alert" className="mt-1 text-[12px] text-trama-400">{estado.error}</p>}
        <p className="mt-1 text-[12px] text-[#575760] dark:text-[#A1A1AA]">
          TRAMA Studio se cierra, el instalador muestra su barra de progreso y la app se vuelve a abrir sola. Tus proyectos no se tocan.
        </p>
        <div className="mt-3 flex gap-2 justify-end">
          <button type="button" onClick={descartar} className={btnSec}>Al cerrar</button>
          <button type="button" onClick={instalar} className={btn}>Reiniciar y actualizar</button>
        </div>
      </>)}
      {estado.fase === 'instalando' && (<>
        <div className="flex items-center gap-2 text-[13px] font-semibold">
          <span className="h-3 w-3 rounded-full border-2 border-trama-500 border-t-transparent animate-spin" aria-hidden="true" />
          Abriendo el instalador de v{estado.version}…
        </div>
        <p className="mt-1 text-[12px] text-[#575760] dark:text-[#A1A1AA]">Sigue su barra de progreso; al terminar, TRAMA Studio se abre de nuevo.</p>
      </>)}
    </div>
  );
};

// Tarjeta para Opciones: versión actual y búsqueda manual.
export const ActualizacionesCard: React.FC<{ btnGhost: string; mutedClass: string }> = ({ btnGhost, mutedClass }) => {
  const { estado, buscar, descargar } = useActualizacion();
  const version = native()?.version;
  if (!native()?.checkUpdate) return null;
  const texto = estado?.fase === 'al-dia' ? 'Estás en la última versión.'
    : estado?.fase === 'error' ? 'No se pudo comprobar (¿sin conexión?).'
    : '';
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div>
        <div className="text-[13px] font-medium">TRAMA Studio {version}</div>
        {estado?.fase === 'disponible' ? (
          <button
            type="button"
            onClick={() => (estado.manual ? abrirEnlace(estado.urlDescarga) : descargar())}
            className="text-left text-[12px] text-trama-400 hover:text-trama-300 underline underline-offset-2 transition-colors cursor-pointer"
          >
            Nueva versión v{estado.version} — descargar para {estado.etiquetaPlataforma || 'tu equipo'}
          </button>
        ) : (
          <div className={`text-[12px] ${mutedClass}`}>{texto || 'Busca versiones nuevas cuando quieras.'}</div>
        )}
      </div>
      <button type="button" onClick={buscar} className={`h-8 px-3 rounded-control text-[12px] ${btnGhost}`}>Buscar actualizaciones</button>
    </div>
  );
};
