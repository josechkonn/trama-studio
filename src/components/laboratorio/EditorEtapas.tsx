import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from 'lucide-react';

export interface SeccionEtapa { nombre: string; tipo: string; archivo?: string; instrucciones?: string; listo?: string }
export interface EtapaEstilo {
  nombre: string; listo: string; fase: string; espera?: string; copiar?: boolean; muestra?: string; secciones?: SeccionEtapa[];
}

const FASES = ['idea', 'guion', 'sonido', 'video', 'entrega'];
const TIPOS_SUGERIDOS = ['reglas', 'recursos', 'croquis', 'check', 'checklist', 'referencia', 'nota'];

const mover = <T,>(lista: T[], i: number, d: number) => {
  const j = i + d;
  if (j < 0 || j >= lista.length) return lista;
  const copia = [...lista];
  [copia[i], copia[j]] = [copia[j], copia[i]];
  return copia;
};

const campo = 'w-full px-2 py-1 rounded bg-slate-950/70 border border-slate-800 text-[12px] text-slate-200 focus:outline-none focus:border-amber-400';
const boton = 'p-1 rounded text-slate-500 hover:text-slate-200 hover:bg-slate-800 disabled:opacity-30';

/** Presentational editor of a style's pipeline: stages and the sections (containers) inside each stage. */
export function EditorEtapas({ etapas, archivos, ocupado, onGuardar }: {
  etapas: EtapaEstilo[];
  archivos: string[];
  ocupado: boolean;
  onGuardar: (etapas: EtapaEstilo[]) => void;
}) {
  const [local, setLocal] = useState<EtapaEstilo[]>(etapas);
  useEffect(() => setLocal(etapas), [etapas]);
  const cambiado = JSON.stringify(local) !== JSON.stringify(etapas);

  const setEtapa = (i: number, parche: Partial<EtapaEstilo>) => setLocal((l) => l.map((e, k) => (k === i ? { ...e, ...parche } : e)));
  const setSeccion = (i: number, j: number, parche: Partial<SeccionEtapa>) =>
    setEtapa(i, { secciones: (local[i].secciones || []).map((s, k) => (k === j ? { ...s, ...parche } : s)) });

  return (
    <div className="space-y-2">
      <datalist id="tipos-seccion">{TIPOS_SUGERIDOS.map((t) => <option key={t} value={t} />)}</datalist>
      <datalist id="archivos-paquete">{archivos.map((a) => <option key={a} value={a} />)}</datalist>
      {local.map((et, i) => (
        <div key={i} className="rounded-lg bg-slate-950/60 p-2 space-y-1.5">
          <div className="flex items-center gap-1">
            <span className="text-[11px] text-slate-500 w-4">{i + 1}</span>
            <input aria-label="Nombre de la etapa" className={campo} value={et.nombre} onChange={(e) => setEtapa(i, { nombre: e.target.value })} />
            <select aria-label="Fase" className={`${campo} w-24`} value={et.fase} onChange={(e) => setEtapa(i, { fase: e.target.value })}>
              {FASES.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
            <button type="button" aria-label="Subir etapa" className={boton} disabled={i === 0} onClick={() => setLocal((l) => mover(l, i, -1))}><ArrowUp className="w-3.5 h-3.5" /></button>
            <button type="button" aria-label="Bajar etapa" className={boton} disabled={i === local.length - 1} onClick={() => setLocal((l) => mover(l, i, 1))}><ArrowDown className="w-3.5 h-3.5" /></button>
            <button type="button" aria-label="Quitar etapa" className={boton} disabled={local.length === 1} onClick={() => setLocal((l) => l.filter((_, k) => k !== i))}><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
          <input aria-label="Lista cuando exista" placeholder="Lista cuando exista (ej. guiones/*.md)" className={campo} value={et.listo} onChange={(e) => setEtapa(i, { listo: e.target.value })} />
          <div className="pl-3 space-y-1 border-l border-slate-800">
            {(et.secciones || []).map((s, j) => (
              <div key={j} className="space-y-1">
                <div className="flex items-center gap-1">
                  <input aria-label="Nombre de la sección" placeholder="Sección" className={campo} value={s.nombre} onChange={(e) => setSeccion(i, j, { nombre: e.target.value })} />
                  <input aria-label="Tipo de sección" list="tipos-seccion" className={`${campo} w-24`} value={s.tipo} onChange={(e) => setSeccion(i, j, { tipo: e.target.value })} />
                  <button type="button" aria-label="Quitar sección" className={boton} onClick={() => setEtapa(i, { secciones: (et.secciones || []).filter((_, k) => k !== j) })}><Trash2 className="w-3 h-3" /></button>
                </div>
                <input aria-label="Archivo de la sección" list="archivos-paquete" placeholder="Archivo del paquete (opcional)" className={campo} value={s.archivo || ''} onChange={(e) => setSeccion(i, j, { archivo: e.target.value || undefined })} />
                <textarea aria-label="Instrucciones de la sección" placeholder="Instrucciones (opcional)" rows={2} className={campo} value={s.instrucciones || ''} onChange={(e) => setSeccion(i, j, { instrucciones: e.target.value || undefined })} />
              </div>
            ))}
            <button type="button" className="text-[11px] text-amber-300 hover:text-amber-200 inline-flex items-center gap-1"
              onClick={() => setEtapa(i, { secciones: [...(et.secciones || []), { nombre: '', tipo: 'reglas' }] })}>
              <Plus className="w-3 h-3" /> Sección
            </button>
          </div>
        </div>
      ))}
      <div className="flex gap-2">
        <button type="button" className="flex-1 py-1.5 rounded border border-slate-700 text-[12px] text-slate-300 hover:bg-slate-800 inline-flex items-center justify-center gap-1"
          onClick={() => setLocal((l) => [...l, { nombre: 'Nueva etapa', listo: '', fase: 'video', secciones: [] }])}>
          <Plus className="w-3.5 h-3.5" /> Etapa
        </button>
        <button type="button" disabled={!cambiado || ocupado} onClick={() => onGuardar(local)}
          className="flex-1 py-1.5 rounded bg-amber-500/20 text-amber-200 text-[12px] font-semibold hover:bg-amber-500/30 disabled:opacity-40 inline-flex items-center justify-center gap-1">
          <Save className="w-3.5 h-3.5" /> Guardar etapas
        </button>
      </div>
    </div>
  );
}

/** Read-only tree of the package files, grouped by folder. */
export function ArbolPaquete({ archivos }: { archivos: string[] }) {
  const grupos = new Map<string, string[]>();
  for (const a of archivos) {
    const corte = a.lastIndexOf('/');
    const carpeta = corte === -1 ? '' : a.slice(0, corte);
    grupos.set(carpeta, [...(grupos.get(carpeta) || []), a.slice(corte + 1)]);
  }
  return (
    <div className="font-mono text-[11px] space-y-1 max-h-64 overflow-y-auto">
      {[...grupos.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([carpeta, nombres]) => (
        <div key={carpeta}>
          {carpeta ? <p className="text-amber-300/80">{carpeta}/</p> : null}
          {nombres.map((n) => <p key={n} className={`text-slate-400 ${carpeta ? 'pl-3' : ''}`}>{n}</p>)}
        </div>
      ))}
    </div>
  );
}
