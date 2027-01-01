import React, { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { pedirOtrasIA, useOtrasIA, type ProveedorIA } from '../hooks/useOtrasIA';

interface Estilos { t: Record<string, string>; btnPrimary: string; btnGhost: string; inputCls: string }

const Proveedor: React.FC<Estilos & { p: ProveedorIA }> = ({ p, t, btnPrimary, btnGhost, inputCls }) => {
  const [clave, setClave] = useState('');
  const [buscar, setBuscar] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const hacer = async (ruta: string, init: RequestInit) => {
    setOcupado(true); setError('');
    try { await pedirOtrasIA(`/${p.id}${ruta}`, init); setClave(''); } catch (e) { setError((e as Error).message); } finally { setOcupado(false); }
  };
  const elegidos = p.modelos.filter((m) => m.elegido).map((m) => m.id);
  const elegir = (id: string) => hacer('/modelos', { method: 'POST', body: JSON.stringify({ elegidos: elegidos.includes(id) ? elegidos.filter((x) => x !== id) : [...elegidos, id] }) });
  const filtro = buscar.trim().toLowerCase();
  const vistos = p.modelos.filter((m) => (filtro ? `${m.nombre} ${m.id}`.toLowerCase().includes(filtro) : m.elegido || p.modelos.length <= 12)).slice(0, 30);

  return (
    <section className={`rounded-xl border p-4 space-y-3 ${t.card}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[13px] font-semibold">{p.nombre}</h3>
          <p className={`text-[12px] ${t.muted}`}>{p.conectado ? `Conectado · ${elegidos.length} de ${p.modelos.length} modelos en el selector` : p.descripcion}</p>
        </div>
        {p.conectado ? (
          <div className="flex gap-1">
            <button type="button" disabled={ocupado} onClick={() => hacer('/conectar', { method: 'POST', body: '{}' })} className={btnGhost}>Actualizar modelos</button>
            <button type="button" disabled={ocupado} onClick={() => hacer('', { method: 'DELETE' })} className={btnGhost}>Desconectar</button>
          </div>
        ) : p.local ? (
          <button type="button" disabled={ocupado} onClick={() => hacer('/conectar', { method: 'POST', body: '{}' })} className={btnPrimary}>{ocupado ? 'Conectando…' : 'Conectar'}</button>
        ) : null}
      </div>
      {!p.conectado && !p.local && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void hacer('/conectar', { method: 'POST', body: JSON.stringify({ clave }) }); }}>
          <input type="password" autoComplete="off" value={clave} onChange={(e) => setClave(e.target.value)} placeholder="Pega tu clave" aria-label={`Clave de ${p.nombre}`} className={inputCls} />
          <button type="submit" disabled={ocupado || !clave.trim()} className={`${btnPrimary} shrink-0`}>{ocupado ? 'Conectando…' : 'Conectar'}</button>
        </form>
      )}
      {!p.conectado && (
        <a href={p.web} target="_blank" rel="noreferrer" className={`text-[12px] inline-flex items-center gap-1 hover:underline ${t.muted}`}>{p.local ? `Descargar ${p.nombre}` : 'Conseguir una clave'} <ExternalLink className="w-3 h-3" /></a>
      )}
      {p.conectado && (
        <div className="space-y-2">
          {p.modelos.length > 12 && <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Busca un modelo para añadirlo" aria-label={`Buscar modelos de ${p.nombre}`} className={inputCls} />}
          <ul className="max-h-56 overflow-y-auto">
            {vistos.map((m) => (
              <li key={m.id}><label className="flex items-center gap-2 min-h-8 text-[13px]"><input type="checkbox" checked={m.elegido} disabled={ocupado} onChange={() => elegir(m.id)} className="accent-trama-500" />{m.nombre}</label></li>
            ))}
          </ul>
          {filtro && !vistos.length && <p className={`text-[12px] ${t.muted}`}>Ningún modelo coincide.</p>}
        </div>
      )}
      {error && <p role="alert" className="text-[12px] text-trama-400">{error}</p>}
    </section>
  );
};

export const OtrasIASettings: React.FC<Estilos> = (estilos) => {
  const { proveedores } = useOtrasIA();
  return (
    <div className="space-y-4">
      <p className={`text-[13px] leading-relaxed ${estilos.t.muted}`}>Usa otras IA con tu propia clave o modelos instalados en tu computadora. La clave se guarda solo en este equipo, y cada proveedor cobra su uso aparte.</p>
      {proveedores.map((p) => <Proveedor key={p.id} p={p} {...estilos} />)}
      <p className={`text-[12px] ${estilos.t.muted}`}>Para hacer videos, el modelo debe saber usar herramientas. Los modelos pequeños suelen quedarse cortos.</p>
    </div>
  );
};
