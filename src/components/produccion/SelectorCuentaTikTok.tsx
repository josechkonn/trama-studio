import React from 'react';
import { CreadorCuenta } from '../../types';
import { PastillaSelect } from './Pastilla';

interface Props {
  cuentas: CreadorCuenta[];
  valor: string;
  onChange: (id: string) => void;
  etiqueta?: string;
  ayuda?: string;
}

/** TikTok account a video is made for (or an evaluation is about). Hidden while there is nothing to choose. */
export const SelectorCuentaTikTok: React.FC<Props> = ({
  cuentas, valor, onChange,
  etiqueta = 'Cuenta de TikTok de este video',
  ayuda = 'Cuenta de TikTok para la que se hace este video. Cada una tiene su nicho, sus referencias y su memoria.'
}) => {
  const conectadas = cuentas.filter((c) => c.conectado);
  const falta = !cuentas.some((c) => c.id === valor);
  if (!conectadas.length || (conectadas.length === 1 && !falta && valor === conectadas[0].id)) return null;
  const elegida = conectadas.find((c) => c.id === valor);
  return (
    <PastillaSelect
      etiqueta={etiqueta} ayuda={ayuda} valor={elegida ? valor : ''} texto={elegida ? elegida.handle || elegida.nombrePerfil : 'Elige la cuenta'}
      opciones={[...(elegida ? [] : [{ valor: '', texto: 'Elige la cuenta', inactiva: true }]), ...conectadas.map((c) => ({ valor: c.id, texto: c.handle || c.nombrePerfil || c.id }))]}
      onChange={onChange}
    />
  );
};
