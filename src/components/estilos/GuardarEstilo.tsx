import React, { useEffect, useRef, useState } from 'react';
import { pedirEstilos, type TrabajoEstilo } from '../../useTrabajosEstilo';

const CATEGORIAS: Record<string, string> = { motion: 'Motion graphics', animacion: 'Animación', '3d': '3D', camara: 'Con cámara', tutorial: 'Tutorial', documental: 'Documental', mixto: 'Mixto' };
const ACTIVIDAD: Record<string, string> = { separando: 'Separando el estilo del tema de este video', revisando: 'Revisando que funcione en otros videos', corrigiendo: 'Corrigiendo lo que faltaba' };

interface Props {
  trabajo?: TrabajoEstilo;
  videoUrl?: string;
  darkMode: boolean;
  /** Starts the work again after an error. */
  onEmpezar: () => void;
  onCambio: () => void;
  onGuardado: (estilo: { ref: string; nombre: string; version?: string }) => void;
  onProbar: (ref: string) => void;
  onCerrar: () => void;
}

/** «Guardar como estilo»: what the AI prepared, for the user to name and accept. */
export const GuardarEstilo: React.FC<Props> = ({ trabajo, videoUrl, darkMode, onEmpezar, onCambio, onGuardado, onProbar, onCerrar }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const p = trabajo?.propuesta;
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('mixto');
  const [portada, setPortada] = useState(0);
  const [duracion, setDuracion] = useState(0);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  useEffect(() => { if (p) { setNombre(p.nombre); setCategoria(p.categoria in CATEGORIAS ? p.categoria : 'mixto'); } }, [trabajo?.id, Boolean(p)]);

  const tenue = darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]';
  const campo = `w-full h-9 px-3 rounded-control border bg-transparent ${darkMode ? 'border-dark-border' : 'border-light-border'}`;
  const primario = 'h-9 px-4 rounded-control font-medium bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] disabled:opacity-50';
  const secundario = 'h-9 px-4 rounded-control';

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trabajo) return;
    setGuardando(true); setError('');
    try { onGuardado((await pedirEstilos(`/guardar/${trabajo.id}/confirmar`, 'POST', { nombre, categoria, portada })).estilo); }
    catch (err) { setError((err as Error).message); }
    finally { setGuardando(false); onCambio(); }
  };
  const cancelar = async () => { if (trabajo) await pedirEstilos(`/trabajos/${trabajo.id}`, 'DELETE').catch(() => {}); onCambio(); onCerrar(); };
  const piezas: [string, string[]][] = p ? [
    ['Código', p.scripts], ['Reglas', p.reglas], ['Recursos', p.recursos], ['Skills', p.skills], ['Herramientas', p.mcps.map((m) => (m.externo ? `${m.id} (externa)` : m.id))]
  ] : [];

  return (
    <dialog ref={ref} aria-labelledby="guardar-estilo" onClose={onCerrar} className={`!m-auto w-[min(640px,calc(100vw-32px))] max-h-[calc(100vh-48px)] overflow-y-auto rounded-xl p-6 text-[13px] backdrop:bg-black/60 ${darkMode ? 'bg-dark-card text-[#F4F1EC]' : 'bg-white text-[#141417]'}`}>
      {trabajo?.fase === 'listo' && trabajo.resultado ? (
        <div className="space-y-4">
          <h2 id="guardar-estilo" className="text-base font-semibold">{trabajo.resultado.nombre} está en tus estilos</h2>
          <p className={tenue}>Ya puedes usarlo. Con una muestra, la IA hace un video corto de otro tema para comprobar que el estilo se repite bien. Tarda varios minutos.</p>
          <div className="flex justify-end gap-2">
            <button type="button" className={secundario} onClick={() => ref.current?.close()}>Listo</button>
            <button type="button" className={primario} onClick={() => { onProbar(trabajo.resultado!.ref); ref.current?.close(); }}>Crear muestra</button>
          </div>
        </div>
      ) : trabajo?.fase === 'error' ? (
        <div className="space-y-4">
          <h2 id="guardar-estilo" className="text-base font-semibold">No se pudo guardar el estilo</h2>
          <p role="alert">{trabajo.error}</p>
          <div className="flex justify-end gap-2">
            <button type="button" className={secundario} onClick={() => ref.current?.close()}>Cerrar</button>
            <button type="button" className={primario} onClick={onEmpezar}>Reintentar</button>
          </div>
        </div>
      ) : p ? (
        <form onSubmit={guardar} className="space-y-5">
          <h2 id="guardar-estilo" className="text-base font-semibold">Guardar como estilo</h2>
          <div className="grid sm:grid-cols-[180px_1fr] gap-5 items-start">
            {videoUrl && (
              <div className="space-y-2">
                <video ref={video} src={videoUrl} muted playsInline preload="metadata" onLoadedMetadata={(e) => setDuracion(e.currentTarget.duration || 0)} className="w-full max-h-72 object-contain rounded-lg bg-black" />
                <input type="range" aria-label="Fragmento de portada" min={0} max={Math.max(0, duracion - 5)} step={0.1} value={portada}
                  onChange={(e) => { const t = Number(e.target.value); setPortada(t); if (video.current) video.current.currentTime = t; }} className="w-full accent-trama-500" />
              </div>
            )}
            <div className="space-y-4 min-w-0">
              <label className="block space-y-1"><span className={tenue}>Nombre</span><input required maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} className={campo} /></label>
              <label className="block space-y-1"><span className={tenue}>Categoría</span>
                <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className={campo}>{Object.entries(CATEGORIAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              </label>
              <p>{p.descripcion}</p>
              <div className="flex items-center gap-1.5">
                {[p.identidad.fondo, p.identidad.texto, p.identidad.acento].filter(Boolean).map((c, i) => <i key={i} title={c} className="w-5 h-5 rounded border border-black/20" style={{ background: c }} />)}
                {p.identidad.tipografia && <span className={`ml-1 ${tenue}`}>{p.identidad.tipografia}</span>}
              </div>
            </div>
          </div>
          <dl className="space-y-1.5">
            {piezas.filter(([, l]) => l.length).map(([titulo, l]) => (
              <div key={titulo} className="grid grid-cols-[96px_1fr] gap-2"><dt className={tenue}>{titulo}</dt><dd className="break-words">{l.slice(0, 6).join(', ')}{l.length > 6 && ` y ${l.length - 6} más`}</dd></div>
            ))}
          </dl>
          {Boolean(trabajo?.avisos?.length) && <ul className="space-y-1 text-amber-500">{trabajo!.avisos!.slice(0, 4).map((a) => <li key={a}>{a}</li>)}</ul>}
          {error && <p role="alert" className="text-amber-500">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className={secundario} onClick={cancelar}>Descartar</button>
            <button type="submit" disabled={guardando || !nombre.trim()} className={primario}>{guardando ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <h2 id="guardar-estilo" className="text-base font-semibold">Guardar como estilo</h2>
          <p role="status">{ACTIVIDAD[trabajo?.actividad || ''] || 'Preparando'}…</p>
          <p className={tenue}>Tarda unos minutos. Puedes cerrar esta ventana y seguir.</p>
          <div className="flex justify-end gap-2">
            <button type="button" className={secundario} onClick={cancelar}>Cancelar</button>
            <button type="button" className={primario} onClick={() => ref.current?.close()}>Seguir trabajando</button>
          </div>
        </div>
      )}
    </dialog>
  );
};
