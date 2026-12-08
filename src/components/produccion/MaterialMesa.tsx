import React, { useEffect, useMemo, useState } from 'react';
import type { StageFase } from '../../types';
import { Markdown } from './Markdown';

// Material: every file the director creates in the project, with a preview. Mesa: the cards the director publishes (MCP mesa-trama).

export interface ArchivoProyecto { ruta: string; nombre: string; ext: string; tipo: 'imagen' | 'video' | 'audio' | 'documento' | 'datos' | 'otro'; tam: number; actualizado: number; grupo: string }
export interface TarjetaMesa {
  id: string; titulo: string; tipo: 'nota' | 'checklist' | 'progreso' | 'tabla' | 'archivo' | 'enlace';
  estado: 'en-curso' | 'listo' | 'aviso'; etapa?: StageFase; contenido?: string; items?: { texto: string; hecho: boolean }[];
  porcentaje?: number; ruta?: string; url?: string; actualizado: string;
}

const API = 'http://localhost:4949';
const urlArchivo = (projectId: string, ruta: string) => `${API}/api/ai/proyecto-archivo?projectId=${encodeURIComponent(projectId)}&ruta=${encodeURIComponent(ruta)}`;
const RECIENTE_MS = 10 * 60 * 1000;

const peso = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
export function hace(ms: number): string {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return 'ahora';
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return `hace ${Math.round(s / 86400)} d`;
}

const TIPO_ETIQUETA: Record<string, string> = { todo: 'Todo', imagen: 'Imágenes', video: 'Videos', audio: 'Audio', documento: 'Documentos' };

const Ampliada: React.FC<{ src: string; nombre: string; onClose: () => void }> = ({ src, nombre, onClose }) => {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-6 cursor-zoom-out" onClick={onClose} role="dialog" aria-label={nombre}>
      <img src={src} alt={nombre} className="max-w-full max-h-full object-contain" />
    </div>
  );
};

/** Preview of one file by type: image (click to enlarge), video and audio with controls, anything else as a link. */
/** `version` busts the cache when a file is regenerated; `entera` shows an image at its own aspect instead of cropping it to 16:9. */
export const VistaArchivo: React.FC<{ projectId: string; ruta: string; nombre?: string; tipo: ArchivoProyecto['tipo']; version?: string; entera?: boolean }> = ({ projectId, ruta, nombre, tipo, version, entera }) => {
  const [ampliar, setAmpliar] = useState(false);
  const src = `${urlArchivo(projectId, ruta)}${version ? `&v=${encodeURIComponent(version)}` : ''}`;
  if (tipo === 'imagen') {
    return (
      <>
        <button type="button" onClick={() => setAmpliar(true)} className="block w-full cursor-zoom-in rounded-[4px] overflow-hidden bg-[#0B0B0D]" aria-label={`Ampliar ${nombre || ruta}`}>
          <img src={src} alt={nombre || ruta} loading="lazy" decoding="async" className={entera ? 'w-full h-auto' : 'w-full aspect-video object-cover'} />
        </button>
        {ampliar && <Ampliada src={src} nombre={nombre || ruta} onClose={() => setAmpliar(false)} />}
      </>
    );
  }
  if (tipo === 'video') return <video src={src} controls preload="metadata" className="w-full aspect-video rounded-[4px] bg-[#0B0B0D]" />;
  if (tipo === 'audio') return <audio src={src} controls preload="none" className="w-full" />;
  return <a href={src} target="_blank" rel="noreferrer" className="text-[12px] text-slate-300 underline underline-offset-2 decoration-slate-600 hover:decoration-slate-300">Abrir {nombre || ruta}</a>;
};

export const VistaMaterial: React.FC<{ projectId: string; archivos: ArchivoProyecto[] }> = ({ projectId, archivos }) => {
  const [filtro, setFiltro] = useState<'todo' | 'imagen' | 'video' | 'audio' | 'documento'>('todo');
  const cuenta = (t: string) => archivos.filter((a) => t === 'todo' || a.tipo === t || (t === 'documento' && (a.tipo === 'datos' || a.tipo === 'otro'))).length;
  const visibles = archivos.filter((a) => filtro === 'todo' || a.tipo === filtro || (filtro === 'documento' && (a.tipo === 'datos' || a.tipo === 'otro')));
  const grupos = useMemo(() => {
    const m = new Map<string, ArchivoProyecto[]>();
    for (const a of visibles) m.set(a.grupo, [...(m.get(a.grupo) || []), a]);
    return [...m.entries()].map(([nombre, items]) => ({ nombre, items, reciente: Math.max(...items.map((i) => i.actualizado)) })).sort((a, b) => b.reciente - a.reciente);
  }, [visibles]);
  if (!archivos.length) return <p className="text-[13px] text-slate-500">Todavía no hay archivos en este proyecto. Todo lo que el director cree (fondos, tomas, pruebas, audio) aparecerá aquí solo.</p>;
  return (
    <div className="flex flex-col gap-5">
      <div className="inline-flex self-start p-0.5 gap-0.5 rounded-control bg-slate-900" role="group" aria-label="Filtrar por tipo">
        {(['todo', 'imagen', 'video', 'audio', 'documento'] as const).filter((t) => t === 'todo' || cuenta(t) > 0).map((t) => (
          <button key={t} type="button" onClick={() => setFiltro(t)} aria-pressed={filtro === t}
            className={`h-7 px-3 rounded-[5px] text-[13px] transition-colors cursor-pointer ${filtro === t ? 'bg-slate-700 text-slate-100' : 'text-slate-400 hover:text-slate-200'}`}>
            {TIPO_ETIQUETA[t]} <span className="tabular-nums text-slate-500">{cuenta(t)}</span>
          </button>
        ))}
      </div>
      {grupos.map((g) => (
        <section key={g.nombre} className="flex flex-col gap-3">
          <h3 className="text-[14px] font-semibold text-slate-100">{g.nombre} <span className="text-[12px] font-normal tabular-nums text-slate-500">{g.items.length}</span></h3>
          <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
            {g.items.map((a) => (
              <figure key={a.ruta} className="flex flex-col gap-1.5 min-w-0 m-0">
                {a.tipo === 'imagen' || a.tipo === 'video' || a.tipo === 'audio'
                  ? <VistaArchivo projectId={projectId} ruta={a.ruta} nombre={a.nombre} tipo={a.tipo} />
                  : <div className="aspect-video rounded-[4px] bg-slate-900 flex items-center justify-center"><VistaArchivo projectId={projectId} ruta={a.ruta} nombre={a.nombre} tipo={a.tipo} /></div>}
                <figcaption className="flex items-baseline justify-between gap-2 text-[12px]">
                  <span className="text-slate-300 truncate" title={a.ruta}>{a.nombre}</span>
                  <span className="text-slate-500 tabular-nums whitespace-nowrap">
                    {Date.now() - a.actualizado < RECIENTE_MS && <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 mr-1.5 align-middle" title="Nuevo" />}
                    {peso(a.tam)} · {hace(a.actualizado)}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
};

const ESTADO_MESA = { 'en-curso': { t: 'En curso', p: 'bg-slate-400' }, listo: { t: 'Listo', p: 'bg-emerald-400' }, aviso: { t: 'Aviso', p: 'bg-amber-400' } } as const;
const TIPO_POR_EXT: Record<string, ArchivoProyecto['tipo']> = { png: 'imagen', jpg: 'imagen', jpeg: 'imagen', webp: 'imagen', gif: 'imagen', svg: 'imagen', mp4: 'video', mov: 'video', webm: 'video', m4v: 'video', wav: 'audio', mp3: 'audio', m4a: 'audio', aac: 'audio', ogg: 'audio' };

const Tarjeta: React.FC<{ t: TarjetaMesa; projectId: string }> = ({ t, projectId }) => {
  const e = ESTADO_MESA[t.estado] || ESTADO_MESA.listo;
  const ext = (t.ruta || '').split('.').pop()?.toLowerCase() || '';
  return (
    <section className="py-4 border-t border-slate-800/80 first:border-t-0 first:pt-0">
      <header className="flex items-baseline justify-between gap-3 mb-2 flex-wrap">
        <h3 className="text-[14px] font-semibold text-slate-100">{t.titulo}</h3>
        <span className="inline-flex items-center gap-2 text-[12px] text-slate-400">
          <span className="inline-flex items-center gap-1.5"><span className={`w-1.5 h-1.5 rounded-full ${e.p}`} />{e.t}</span>
          <span className="tabular-nums text-slate-500">{hace(Date.parse(t.actualizado))}</span>
        </span>
      </header>
      {t.tipo === 'progreso' && (
        <div className="flex items-center gap-3 mb-2">
          <div className="flex-1 h-1 rounded-full bg-slate-800 overflow-hidden"><div className="h-full bg-emerald-400/80 transition-[width] duration-200" style={{ width: `${t.porcentaje ?? 0}%` }} /></div>
          <span className="text-[12px] tabular-nums text-slate-400">{t.porcentaje ?? 0}%</span>
        </div>
      )}
      {t.tipo === 'checklist' && <Markdown texto={(t.items || []).map((i) => `- [${i.hecho ? 'x' : ' '}] ${i.texto}`).join('\n')} />}
      {t.tipo === 'archivo' && t.ruta && <div className="max-w-md"><VistaArchivo projectId={projectId} ruta={t.ruta} nombre={t.ruta.split('/').pop()} tipo={TIPO_POR_EXT[ext] || 'documento'} /></div>}
      {t.tipo === 'enlace' && t.url && <a href={t.url} target="_blank" rel="noreferrer" className="text-[13px] text-slate-300 underline underline-offset-2 decoration-slate-600 hover:decoration-slate-300 break-all">{t.url}</a>}
      {t.contenido && <Markdown texto={t.contenido} />}
    </section>
  );
};

export const VistaMesa: React.FC<{ projectId: string; tarjetas: TarjetaMesa[]; fase: StageFase }> = ({ projectId, tarjetas, fase }) => {
  const [todas, setTodas] = useState(false);
  const propias = tarjetas.filter((t) => !t.etapa || t.etapa === fase);
  const visibles = (todas ? tarjetas : propias).slice().sort((a, b) => Date.parse(b.actualizado) - Date.parse(a.actualizado));
  if (!tarjetas.length) return <p className="text-[13px] text-slate-500">La Mesa está vacía. Aquí aparece, al instante, lo que el director publique: avances, pruebas, listas y archivos.</p>;
  return (
    <div className="flex flex-col gap-3">
      {tarjetas.length > propias.length && (
        <button type="button" onClick={() => setTodas((v) => !v)} className="self-start text-[12px] text-slate-400 hover:text-slate-200 transition-colors cursor-pointer">
          {todas ? 'Ver solo esta etapa' : `Ver también las de otras etapas (${tarjetas.length - propias.length})`}
        </button>
      )}
      {visibles.length ? visibles.map((t) => <Tarjeta key={t.id} t={t} projectId={projectId} />) : <p className="text-[13px] text-slate-500">No hay tarjetas para esta etapa.</p>}
    </div>
  );
};
