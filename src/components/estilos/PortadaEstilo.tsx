import React, { useState } from 'react';
import type { EstiloCatalogo } from '../../types';
import { API_ESTUDIO } from '../../useCatalogoEstilos';

/** The picture of a style: a frame of a real video made with it, or a cover with its own colours and type. */
export const PortadaEstilo: React.FC<{ estilo: EstiloCatalogo; mover?: boolean; grande?: boolean; indice?: number }> = ({ estilo, mover, grande, indice = 0 }) => {
  const [falla, setFalla] = useState('');
  const muestra = estilo.muestras[indice] || estilo.muestras[0];
  if (muestra && falla !== muestra.foto) {
    return (
      <>
        <img src={API_ESTUDIO + muestra.foto} alt="" loading="lazy" onError={() => setFalla(muestra.foto)} className="absolute inset-0 w-full h-full object-cover" />
        {mover && <video src={API_ESTUDIO + muestra.url} muted loop autoPlay playsInline className="absolute inset-0 w-full h-full object-cover" />}
      </>
    );
  }
  const { fondo = '#202026', texto = '#F4F1EC', acento = '#DC2E38', tipografia } = estilo.identidad || {};
  return (
    <span className="absolute inset-0 flex items-end" style={{ background: fondo, color: texto, borderBottom: `${grande ? 48 : 10}px solid ${acento}`, fontFamily: `${tipografia ? `'${tipografia}', ` : ''}Inter, system-ui, sans-serif` }}>
      <span className={`font-extrabold leading-none tracking-tight ${grande ? 'text-4xl p-6' : 'text-3xl p-2.5'}`}>{grande ? estilo.nombre : 'Aa'}</span>
    </span>
  );
};
