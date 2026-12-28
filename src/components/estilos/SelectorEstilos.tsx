import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, Search, Upload, X } from 'lucide-react';
import type { EstiloActivo, EstiloCatalogo } from '../../types';
import { buscarEstilos, sugerirEstilos } from '../../../resources/motor/estilos/proyecto.mjs';
import { API_ESTUDIO } from '../../useCatalogoEstilos';
import { PortadaEstilo } from './PortadaEstilo';

interface Props {
  catalogo: EstiloCatalogo[];
  activos: EstiloActivo[];
  /** What the user is writing, to suggest styles that fit. */
  texto: string;
  darkMode: boolean;
  onAlternar: (estilo: EstiloCatalogo) => void;
  onCerrar: () => void;
  onNuevo?: () => void;
  onImportar?: (archivo: File) => Promise<string | null>;
  onEditar?: (estilo: EstiloCatalogo) => void;
  onProbar?: (estilo: EstiloCatalogo) => void;
  probando?: string | null;
}

const movimiento = typeof matchMedia === 'undefined' || !matchMedia('(prefers-reduced-motion: reduce)').matches;

export const SelectorEstilos: React.FC<Props> = ({ catalogo, activos, texto, darkMode, onAlternar, onCerrar, onNuevo, onImportar, onEditar, onProbar, probando }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const [consulta, setConsulta] = useState('');
  const [foco, setFoco] = useState<string | null>(null);
  const [encima, setEncima] = useState<string | null>(null);
  const [clip, setClip] = useState(0);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);

  const grupos = useMemo(() => {
    if (consulta.trim()) return [{ titulo: '', estilos: buscarEstilos(catalogo, consulta) }];
    const sugeridos = sugerirEstilos(catalogo, texto);
    const resto = catalogo.filter((e) => !sugeridos.includes(e));
    return [
      { titulo: 'Sugeridos', estilos: sugeridos },
      { titulo: 'Tuyos', estilos: resto.filter((e) => e.clase !== 'fabrica') },
      { titulo: 'Todos', estilos: resto.filter((e) => e.clase === 'fabrica') }
    ].filter((g) => g.estilos.length);
  }, [catalogo, consulta, texto]);
  const visibles = grupos.flatMap((g) => g.estilos);
  const actual = visibles.find((e) => e.ref === foco) || visibles[0];
  const enUso = (e: EstiloCatalogo) => activos.some((a) => a.id === e.ref);

  const ver = (e?: EstiloCatalogo) => {
    if (!e) return;
    setFoco(e.ref);
    setClip(0);
    lista.current?.querySelector(`[data-ref="${CSS.escape(e.ref)}"]`)?.scrollIntoView({ block: 'nearest' });
  };
  // Up and down go to the nearest card of the next row, whatever the group.
  const vecino = (sentido: 1 | -1) => {
    const cartas = [...(lista.current?.querySelectorAll<HTMLElement>('[data-ref]') || [])];
    const a = cartas.find((c) => c.dataset.ref === actual?.ref)?.getBoundingClientRect();
    if (!a) return;
    let mejor: string | undefined, menor = Infinity;
    for (const c of cartas) {
      const b = c.getBoundingClientRect(), dy = (b.top - a.top) * sentido;
      if (dy < 8) continue;
      const d = dy * 10 + Math.abs(b.left - a.left);
      if (d < menor) { menor = d; mejor = c.dataset.ref; }
    }
    ver(visibles.find((e) => e.ref === mejor));
  };
  const alTeclear = (ev: React.KeyboardEvent) => {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); vecino(ev.key === 'ArrowDown' ? 1 : -1); }
    else if ((ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') && !consulta && actual) {
      ev.preventDefault();
      ver(visibles[(visibles.indexOf(actual) + (ev.key === 'ArrowRight' ? 1 : -1) + visibles.length) % visibles.length]);
    } else if (ev.key === 'Enter' && actual) { ev.preventDefault(); onAlternar(actual); }
  };

  const solo = actual && !enUso(actual) && activos.length > 0
    && (!actual.combinable || activos.some((a) => catalogo.find((e) => e.ref === a.id)?.combinable === false));
  const tinta = darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]';
  const suave = darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]';
  const boton = `h-8 px-2.5 rounded-control inline-flex items-center gap-1.5 text-[13px] transition-colors ${suave} ${darkMode ? 'hover:bg-dark-elevated hover:text-[#F4F1EC]' : 'hover:bg-light-elevated hover:text-[#141417]'}`;

  return (
    <dialog
      ref={ref}
      aria-label="Estilos"
      onClose={onCerrar}
      onClick={(ev) => { if (ev.target === ref.current) ref.current?.close(); }}
      className={`p-0 m-auto w-[min(960px,calc(100vw-32px))] h-[min(640px,calc(100vh-32px))] max-w-none max-h-none rounded-xl border overflow-hidden backdrop:bg-black/65 ${tinta} ${darkMode ? 'bg-dark-card border-dark-border' : 'bg-light-card border-light-border'}`}
    >
      <div className="grid h-full grid-cols-[minmax(0,408px)_minmax(0,1fr)] max-[700px]:grid-cols-1 max-[700px]:grid-rows-2">
        <div className="flex flex-col min-h-0">
          <label className={`h-12 px-4 flex items-center gap-2 flex-shrink-0 border-b transition-colors ${darkMode ? 'border-dark-border focus-within:border-slate-500' : 'border-light-border focus-within:border-slate-500'} ${suave}`}>
            <Search className="w-4 h-4 flex-shrink-0" aria-hidden />
            <input autoFocus value={consulta} onChange={(e) => { setConsulta(e.target.value); setFoco(null); setClip(0); }} onKeyDown={alTeclear} placeholder="Buscar" aria-label="Buscar estilo" className={`flex-1 min-w-0 h-full bg-transparent border-0 outline-none focus-visible:outline-none text-sm ${tinta}`} />
          </label>
          <div ref={lista} className="flex-1 overflow-y-auto px-3 pb-3" onMouseLeave={() => setEncima(null)}>
            {grupos.map((g) => (
              <section key={g.titulo || 'resultados'}>
                {g.titulo && <h3 className={`mx-1 mt-4 mb-2 text-xs font-medium ${suave}`}>{g.titulo}</h3>}
                <div className="grid grid-cols-3 gap-x-2 gap-y-3 items-start">
                  {g.estilos.map((e) => (
                    <button
                      key={e.ref}
                      type="button"
                      data-ref={e.ref}
                      tabIndex={-1}
                      aria-pressed={enUso(e)}
                      onClick={() => ver(e)}
                      onDoubleClick={() => onAlternar(e)}
                      onMouseEnter={() => setEncima(e.ref)}
                      className={`text-left p-1 rounded-[10px] transition-colors ${actual?.ref === e.ref ? `${darkMode ? 'bg-dark-elevated' : 'bg-light-elevated'} ${tinta}` : `${suave} ${darkMode ? 'hover:text-[#F4F1EC]' : 'hover:text-[#141417]'}`}`}
                    >
                      <span className="block relative aspect-square rounded-md overflow-hidden bg-black/40">
                        <PortadaEstilo estilo={e} mover={movimiento && encima === e.ref} />
                        {enUso(e) && <Check aria-hidden className="absolute right-1.5 top-1.5 w-5 h-5 p-1 rounded bg-[#F4F1EC] text-[#0B0B0D]" strokeWidth={3.5} />}
                      </span>
                      <span className={`block px-1 pt-1.5 pb-0.5 text-[13px] leading-tight ${actual?.ref === e.ref ? 'font-semibold' : ''}`}>{e.nombre}</span>
                    </button>
                  ))}
                </div>
              </section>
            ))}
            {!visibles.length && <p className={`m-2 text-[13px] ${suave}`}>Sin resultados</p>}
          </div>
          <div className={`flex-shrink-0 flex items-center gap-1 px-2 py-1.5 border-t ${darkMode ? 'border-dark-border-subtle' : 'border-light-border-subtle'}`}>
            {onNuevo && <button type="button" onClick={onNuevo} className={boton}><Plus className="w-3.5 h-3.5" />Crear</button>}
            {onImportar && <button type="button" onClick={() => archivo.current?.click()} className={boton}><Upload className="w-3.5 h-3.5" />Importar</button>}
            {aviso && <span role="alert" className="text-xs text-red-400 truncate">{aviso}</span>}
            <input ref={archivo} type="file" accept=".trama-style,.zip" className="hidden" onChange={async (ev) => { const f = ev.target.files?.[0]; ev.target.value = ''; if (f && onImportar) setAviso(await onImportar(f)); }} />
          </div>
        </div>

        <div className={`relative flex flex-col min-h-0 min-w-0 ${darkMode ? 'bg-[#0B0B0D]' : 'bg-light-elevated'}`}>
          <button type="button" onClick={() => ref.current?.close()} aria-label="Cerrar" className={`absolute right-2 top-2 z-10 w-8 h-8 grid place-items-center rounded-control ${suave} ${darkMode ? 'hover:bg-dark-elevated' : 'hover:bg-light-card'}`}><X className="w-4 h-4" /></button>
          {actual && (
            <>
              <div className="flex-1 min-h-0 grid place-items-center p-4">
                {actual.muestras.length ? (
                  <video
                    key={actual.ref + clip}
                    src={API_ESTUDIO + (actual.muestras[clip] || actual.muestras[0]).url}
                    poster={API_ESTUDIO + (actual.muestras[clip] || actual.muestras[0]).foto}
                    muted playsInline autoPlay={movimiento} controls={!movimiento} loop={actual.muestras.length < 2}
                    onEnded={() => setClip((c) => (c + 1) % actual.muestras.length)}
                    aria-label={`Video hecho con ${actual.nombre}`}
                    className="max-w-full max-h-full min-h-0 rounded-lg"
                  />
                ) : (
                  <div className="relative h-full max-w-full aspect-[9/16] rounded-lg overflow-hidden"><PortadaEstilo estilo={actual} grande /></div>
                )}
              </div>
              <div className="flex-shrink-0 px-4 pb-4">
                <p className={`text-[13px] leading-snug mb-3 line-clamp-2 ${suave}`}>{actual.ficha?.paraQue || actual.descripcion}</p>
                {actual.verificacion && !actual.verificacion.pasa && actual.verificacion.motivo && <p className="text-xs text-amber-500 mb-3 line-clamp-2" title={actual.verificacion.motivo}>La muestra no pasó: {actual.verificacion.motivo}</p>}
                <div className="flex items-center gap-1">
                  {actual.muestras.length > 1 && (
                    <div className="flex gap-1 w-24 mr-2">
                      {actual.muestras.map((m, i) => (
                        <button key={m.url} type="button" onClick={() => setClip(i)} aria-label={`Video ${i + 1} de ${actual.muestras.length}`} className="flex-1 h-6 grid items-center"><i className={`block h-0.5 rounded-full ${i === clip ? (darkMode ? 'bg-[#F4F1EC]' : 'bg-[#141417]') : (darkMode ? 'bg-white/20' : 'bg-black/20')}`} /></button>
                      ))}
                    </div>
                  )}
                  {onProbar && actual.clase === 'paquete' && (actual.estado === 'borrador' || !actual.muestras.length) && (
                    <button type="button" className={boton} disabled={Boolean(probando)} onClick={() => onProbar(actual)}>{probando === actual.ref ? 'Creando muestra…' : 'Crear muestra'}</button>
                  )}
                  {onEditar && actual.clase === 'visual' && <button type="button" className={boton} onClick={() => onEditar(actual)}>Editar</button>}
                  {actual.clase === 'paquete' && <a className={boton} href={`${API_ESTUDIO}/api/estilos-usuario/${encodeURIComponent(actual.id)}/exportar`} target="_blank" rel="noreferrer">Exportar</a>}
                  <button
                    type="button"
                    onClick={() => onAlternar(actual)}
                    aria-label={`${enUso(actual) ? 'Quitar' : 'Usar'} ${actual.nombre}`}
                    title={solo ? 'Este estilo no se combina con los que tienes: los reemplaza.' : undefined}
                    className={`ml-auto h-[34px] min-w-24 px-4 rounded-control text-[13px] font-semibold transition-colors ${enUso(actual) ? (darkMode ? 'bg-dark-elevated hover:bg-dark-border' : 'bg-light-card hover:bg-light-surface') : 'bg-trama-500 hover:bg-trama-600 text-[#F4F1EC]'}`}
                  >
                    {enUso(actual) ? 'Quitar' : solo ? 'Usar solo este' : 'Usar'}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
};
