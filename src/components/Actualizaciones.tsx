import React, { useEffect, useState } from 'react';

type Estado =
  | { fase: 'disponible'; version: string; notas?: string; manual: boolean }
  | { fase: 'descargando'; version: string; porcentaje: number }
  | { fase: 'lista'; version: string }
  | { fase: 'al-dia'; version: string }
  | { fase: 'error'; mensaje: string };

const native = () => (window as any).tramaNative;

export function useActualizacion() {
  const [estado, setEstado] = useState<Estado | null>(null);
  useEffect(() => native()?.onUpdateState?.((e: Estado) => setEstado(e)), []);
  return {
    estado,
    descartar: () => setEstado(null),
    buscar: () => native()?.checkUpdate?.(),
    descargar: () => native()?.downloadUpdate?.(),
    instalar: () => native()?.installUpdate?.()
  };
}

// Aviso flotante: solo aparece cuando hay una versión nueva (o mientras se descarga / está lista).
export const AvisoActualizacion: React.FC = () => {
  const { estado, descartar, descargar, instalar } = useActualizacion();
  if (!estado || estado.fase === 'al-dia' || estado.fase === 'error') return null;
  const btn = 'h-8 px-3 rounded-md text-xs font-medium bg-[#3a86ff] text-white hover:opacity-90';
  return (
    <div className="fixed bottom-4 right-4 z-[200] w-[320px] rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1c1c20] text-[#1d1d1f] dark:text-[#f5f5f7] shadow-xl p-4 text-sm">
      {estado.fase === 'disponible' && (<>
        <div className="font-semibold">Hay una versión nueva: {estado.version}</div>
        {estado.notas && <p className="mt-1 text-xs opacity-70 line-clamp-4 whitespace-pre-line">{estado.notas.replace(/<[^>]+>/g, '')}</p>}
        <p className="mt-1 text-xs opacity-60">{estado.manual ? 'Se abrirá la página de descarga.' : 'Solo se descarga lo que cambió, no la app completa.'}</p>
        <div className="mt-3 flex gap-2 justify-end">
          <button onClick={descartar} className="h-8 px-3 rounded-md text-xs opacity-70 hover:opacity-100">Después</button>
          <button onClick={descargar} className={btn}>{estado.manual ? 'Ir a la descarga' : 'Descargar actualización'}</button>
        </div>
      </>)}
      {estado.fase === 'descargando' && (<>
        <div className="font-semibold">Descargando {estado.version}… {estado.porcentaje}%</div>
        <div className="mt-2 h-1.5 rounded bg-black/10 dark:bg-white/10 overflow-hidden"><div className="h-full bg-[#3a86ff]" style={{ width: `${estado.porcentaje}%` }} /></div>
      </>)}
      {estado.fase === 'lista' && (<>
        <div className="font-semibold">Versión {estado.version} lista</div>
        <p className="mt-1 text-xs opacity-60">Se reinicia TRAMA Studio para aplicarla. Tus proyectos no se tocan.</p>
        <div className="mt-3 flex gap-2 justify-end">
          <button onClick={descartar} className="h-8 px-3 rounded-md text-xs opacity-70 hover:opacity-100">Al cerrar</button>
          <button onClick={instalar} className={btn}>Reiniciar y actualizar</button>
        </div>
      </>)}
    </div>
  );
};

// Tarjeta para Opciones: versión actual y búsqueda manual.
export const ActualizacionesCard: React.FC<{ btnGhost: string; mutedClass: string }> = ({ btnGhost, mutedClass }) => {
  const { estado, buscar } = useActualizacion();
  const version = native()?.version;
  if (!native()?.checkUpdate) return null;
  const texto = estado?.fase === 'al-dia' ? 'Estás en la última versión.'
    : estado?.fase === 'error' ? 'No se pudo comprobar (¿sin conexión?).'
    : estado?.fase === 'disponible' ? `Disponible: ${estado.version}.`
    : '';
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div>
        <div className="text-sm font-medium">TRAMA Studio {version}</div>
        <div className={`text-xs ${mutedClass}`}>{texto || 'Busca versiones nuevas cuando quieras.'}</div>
      </div>
      <button onClick={buscar} className={`h-8 px-3 rounded-md text-xs ${btnGhost}`}>Buscar actualizaciones</button>
    </div>
  );
};
