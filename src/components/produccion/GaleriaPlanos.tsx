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
  /** Directions from the technical script row (guion.md) and the shooting list (tomas.md); each is absent when the file or column is missing. */
  escena?: string; t?: string; dur?: string; fuente?: string; escala?: string; angulo?: string; movimiento?: string; lente?: string; luz?: string;
  accion?: string; narracion?: string; texto?: string;
  toma?: string; posicion?: string; encuadreAltura?: string; queHago?: string; queDigo?: string; grabarS?: string; locacion?: string;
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

const Dato: React.FC<{ etiqueta: string; children: React.ReactNode }> = ({ etiqueta, children }) => (
  <div className="flex flex-col gap-1 min-w-0">
    <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{etiqueta}</dt>
    <dd className="m-0 text-[13.5px] leading-relaxed text-slate-200 break-words">{children}</dd>
  </div>
);

const unir = (...partes: (string | undefined)[]) => partes.filter(Boolean).join(' · ');

/** «Qué hacer» / «Qué decir» / camera / light / on-screen text of one shot, only the parts the project carries. */
const Indicaciones: React.FC<{ plano: PlanoGaleria }> = ({ plano }) => {
  const hacer = plano.queHago || plano.accion;
  const enEscena = plano.audio === 'escena';
  const decir = plano.queDigo || plano.narracion || plano.frase;
  const camara = unir(plano.posicion, plano.escala, plano.angulo, plano.movimiento, plano.lente, plano.encuadreAltura);
  const duracion = plano.grabarS ? `grabar ${plano.grabarS} s` : plano.dur ? `${plano.dur} s` : '';
  const cabecera = unir(plano.escena, plano.toma && `toma ${plano.toma}`, plano.locacion, duracion, plano.fuente);
  if (!hacer && !decir && !camara && !plano.luz && !plano.texto && !cabecera) return null;
  return (
    <div className="flex flex-col gap-3 rounded-control bg-slate-900/60 p-4">
      {cabecera && <p className="m-0 text-[12px] text-slate-400">{cabecera}</p>}
      <dl className="m-0 grid gap-x-6 gap-y-3 grid-cols-1 sm:grid-cols-2">
        {hacer && <div className="sm:col-span-2"><Dato etiqueta="Qué hacer">{hacer}</Dato></div>}
        {decir && (
          <div className="sm:col-span-2">
            <Dato etiqueta="Qué decir">
              {decir}
              {enEscena && <span className="block mt-1 text-[12px] text-amber-300/90">Se graba en cámara, con sonido de escena: no lo lee la voz en off.</span>}
            </Dato>
          </div>
        )}
        {!decir && enEscena && <div className="sm:col-span-2"><Dato etiqueta="Qué decir"><span className="text-amber-300/90">Se graba en cámara, con sonido de escena.</span></Dato></div>}
        {camara && <Dato etiqueta="Cámara">{camara}</Dato>}
        {plano.luz && <Dato etiqueta="Luz">{plano.luz}</Dato>}
        {plano.texto && <Dato etiqueta="Texto en pantalla">{plano.texto}</Dato>}
      </dl>
    </div>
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
    <article className="flex flex-col gap-4 min-w-0 p-4 rounded-control border border-slate-800/80 bg-slate-950/40">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="text-[16px] font-semibold text-slate-100 tabular-nums">{plano.plano}</h3>
        <span className={`inline-flex items-center gap-1.5 px-1.5 h-5 rounded-[4px] text-[11px] ${hecho ? 'bg-emerald-400/10 text-emerald-400' : 'bg-slate-800/80 text-slate-400'}`}>
          {hecho ? 'rodado ✓' : 'sin material'}
        </span>
        {plano.audio && ETIQUETA_AUDIO[plano.audio] && <BotonAudio projectId={projectId} plano={plano} />}
      </header>
      <Indicaciones plano={plano} />
      {refs.length > 0 && (
        <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
          {refs.map((r) => (
            <Miniatura key={r.clave} etiqueta={r.etiqueta}>
              <VistaArchivo projectId={projectId} ruta={plano.referencias[r.clave] as string} nombre={`${r.etiqueta} del plano ${plano.numero}`} tipo="imagen" version={version} entera />
            </Miniatura>
          ))}
        </div>
      )}
      {plano.material.length > 0 && (
        <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(160px,1fr))]">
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
    <div className="flex flex-col gap-4 min-w-0 w-full">
      <div className="grid gap-4 grid-cols-1 2xl:grid-cols-2 items-start">
        {galeria.map((p) => <TarjetaPlano key={p.plano} projectId={projectId} plano={p} version={version} />)}
      </div>
      {sueltos.length > 0 && (
        <section className="flex flex-col gap-3 pt-4 border-t border-slate-800/80">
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
