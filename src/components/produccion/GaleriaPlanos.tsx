import React, { useState } from 'react';
import { VistaArchivo, type ArchivoProyecto } from './MaterialMesa';

// One gallery per shot: its reference sheet, clean framing, AI illustration and the real material assigned to it,
// with the shot's state. Files that belong to no shot go in a «Sin asignar» row so nothing is lost.

export interface MaterialPlano { archivo: string; tipo: 'video' | 'imagen' | 'audio' | 'otro'; id: string }
export interface PlanoGaleria {
  plano: string;
  numero: number;
  referencias: { ficha: string | null; encuadre: string | null; ia: string | null; toma: string | null };
  material: MaterialPlano[];
  estado: 'sin-material' | 'con-material';
  /** Where the shot's sound comes from; the badge shows only when the data carries it. */
  audio?: 'off' | 'escena';
  /** Narration or scene dialogue of the shot, from the script. */
  frase?: string;
}

const API = 'http://localhost:4949';

const ETIQUETA_AUDIO = { off: '🎙 Voz en off', escena: '🎬 Sonido de escena' } as const;
const REFERENCIAS: { clave: keyof PlanoGaleria['referencias']; etiqueta: string }[] = [
  { clave: 'ficha', etiqueta: 'Lámina técnica' },
  { clave: 'encuadre', etiqueta: 'Encuadre' },
  { clave: 'ia', etiqueta: 'Imagen IA' },
  { clave: 'toma', etiqueta: 'Lámina de rodaje' }
];

/** Files of the project that no shot shows: not a reference image and not material assigned to a shot. */
export function archivosSinAsignar(archivos: ArchivoProyecto[], galeria: PlanoGaleria[]): ArchivoProyecto[] {
  const usados = new Set<string>();
  for (const p of galeria) {
    Object.values(p.referencias).forEach((r) => { if (r) usados.add(r); });
    p.material.forEach((m) => usados.add(m.archivo));
  }
  // Engine outputs are not loose material: renders, mixed audio, frame strips and the cover.
  const generado = (r: string) => /^(referencias|out|audio|sonido|material\/tiras)\//.test(r) || r === 'portada.png';
  return archivos.filter((a) => !usados.has(a.ruta) && !generado(a.ruta));
}

const AYUDA_AUDIO = 'Voz en off: la voz narradora lee la frase del plano. Sonido de escena: se oye el audio grabado en la propia toma o clip; su frase no la lee la voz en off. Pulsa para cambiar.';

const BotonAudio: React.FC<{ projectId: string; plano: PlanoGaleria }> = ({ projectId, plano }) => {
  const [audio, setAudio] = useState<'off' | 'escena'>(plano.audio as 'off' | 'escena');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const alternar = async () => {
    const previo = audio;
    const nuevo = previo === 'off' ? 'escena' : 'off';
    setAudio(nuevo); setError(''); setGuardando(true);
    try {
      const r = await fetch(`${API}/api/ai/plano-audio`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projectId, plano: plano.numero, audio: nuevo }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d?.success === false) throw new Error(d?.error || 'No se pudo guardar.');
    } catch (e) {
      setAudio(previo);
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally { setGuardando(false); }
  };
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" onClick={alternar} disabled={guardando} title={AYUDA_AUDIO} aria-label={`Fuente de audio del plano ${plano.numero}: ${ETIQUETA_AUDIO[audio]}. Pulsa para cambiar.`} className="inline-flex items-center px-1.5 h-5 rounded-[4px] bg-slate-800/80 hover:bg-slate-700/80 text-[11px] text-slate-300 disabled:opacity-60 cursor-pointer">{ETIQUETA_AUDIO[audio]}</button>
      {error && <span role="alert" className="text-[11px] text-red-400">{error}</span>}
    </span>
  );
};

const Miniatura: React.FC<{ etiqueta: string; children: React.ReactNode }> = ({ etiqueta, children }) => (
  <figure className="flex flex-col gap-1 min-w-0 m-0">
    {children}
    <figcaption className="text-[11px] text-slate-500 truncate">{etiqueta}</figcaption>
  </figure>
);

const TarjetaPlano: React.FC<{ projectId: string; plano: PlanoGaleria; version?: string }> = ({ projectId, plano, version }) => {
  const hecho = plano.estado === 'con-material';
  const refs = REFERENCIAS.filter((r) => plano.referencias[r.clave]);
  return (
    <article className="flex flex-col gap-3 min-w-0 py-4 border-t border-slate-800/80 first:border-t-0 first:pt-0">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="text-[14px] font-semibold text-slate-100 tabular-nums">{plano.plano}</h3>
        <span className={`inline-flex items-center gap-1.5 px-1.5 h-5 rounded-[4px] text-[11px] ${hecho ? 'bg-emerald-400/10 text-emerald-400' : 'bg-slate-800/80 text-slate-400'}`}>
          {hecho ? 'rodado ✓' : 'sin material'}
        </span>
        {plano.audio && ETIQUETA_AUDIO[plano.audio] && <BotonAudio projectId={projectId} plano={plano} />}
      </header>
      {plano.frase && <p className="text-[12px] text-slate-400 line-clamp-2 m-0" title={plano.frase}>«{plano.frase}»</p>}
      {refs.length > 0 && (
        <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
          {refs.map((r) => (
            <Miniatura key={r.clave} etiqueta={r.etiqueta}>
              <VistaArchivo projectId={projectId} ruta={plano.referencias[r.clave] as string} nombre={`${r.etiqueta} del plano ${plano.numero}`} tipo="imagen" version={version} entera />
            </Miniatura>
          ))}
        </div>
      )}
      {plano.material.length > 0 && (
        <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
          {plano.material.map((m) => (
            <Miniatura key={m.archivo} etiqueta={`${m.id ? `${m.id} · ` : ''}${m.archivo.split('/').pop()}`}>
              <VistaArchivo projectId={projectId} ruta={m.archivo} nombre={m.archivo.split('/').pop()} tipo={m.tipo === 'otro' ? 'documento' : m.tipo} />
            </Miniatura>
          ))}
        </div>
      )}
    </article>
  );
};

export const VistaGaleria: React.FC<{ projectId: string; galeria: PlanoGaleria[]; archivos: ArchivoProyecto[]; version?: string }> = ({ projectId, galeria, archivos, version }) => {
  const sueltos = archivosSinAsignar(archivos, galeria);
  if (!galeria.length && !sueltos.length) {
    return <p className="text-[13px] text-slate-500">Todavía no hay planos. Aquí aparecen, plano por plano, las referencias del director y el material que grabas o generas.</p>;
  }
  return (
    <div className="flex flex-col min-w-0">
      {galeria.map((p) => <TarjetaPlano key={p.plano} projectId={projectId} plano={p} version={version} />)}
      {sueltos.length > 0 && (
        <section className="flex flex-col gap-3 pt-4 mt-1 border-t border-slate-800/80">
          <h3 className="text-[13px] font-semibold text-slate-300">Sin asignar <span className="font-normal tabular-nums text-slate-500">{sueltos.length}</span></h3>
          <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(140px,1fr))]">
            {sueltos.map((a) => (
              <Miniatura key={a.ruta} etiqueta={a.nombre}>
                <VistaArchivo projectId={projectId} ruta={a.ruta} nombre={a.nombre} tipo={a.tipo} />
              </Miniatura>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
