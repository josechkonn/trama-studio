import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ProgresoProceso } from '../../etapasEstilo';
import type { Capacidades, PanelProceso } from '../../../resources/motor/interfaz/capacidades.mjs';
import type { StageFase } from '../../types';
import { CroquisEncuadre, CroquisMontaje } from './Croquis';
import { Markdown } from './Markdown';
import { VistaArchivo, VistaMaterial, VistaMesa, type ArchivoProyecto, type TarjetaMesa } from './MaterialMesa';
import { VistaReferencias, type IndiceReferencias } from './Referencias';

// What the studio shows of a style's process: the documents its director writes, read from the project folder.
// Which viewers appear is declared by the style (interfaz.json → paneles); a style that declares none changes nothing.

interface Encuadre {
  escala: 'detalle' | 'primer' | 'medio' | 'general' | null;
  altura: 'ojos' | 'pecho' | 'baja' | 'alta' | null;
  luz: { lado: 'izquierda' | 'derecha' | 'contraluz' | 'frontal' | 'arriba' | null; dureza: 'suave' | 'dura' | null; kelvin: number | null };
  lente: string | null;
  movimiento: string | null;
}
interface Tabla { titulo: string; columnas: string[]; filas: Record<string, string>[]; encuadres?: Encuadre[]; dichos?: string[][] }
type EstadoDoc = 'listo' | 'pendiente' | 'bloqueado' | 'adelantado';
interface Documento { fase: string; etapa: string; nombre: string; archivo: string; existe: boolean; estado: EstadoDoc; bloqueadoPor?: string; actualizado: number | null; texto?: string; tablas?: Tabla[] }
interface Material { toma: string; variante: string; archivo: string }
interface Proceso { documentos: Documento[]; material: Material[]; etapas: { nombre: string; fase: string; hecho: boolean }[]; archivos: ArchivoProyecto[]; mesa: TarjetaMesa[]; referencias: IndiceReferencias }

const API = 'http://localhost:4949';
const REFRESCO_MS = 6000;

// The studio's phase "voz" is the style's "sonido".
const faseDelDoc = (f: string): StageFase => (f === 'sonido' ? 'voz' : (['idea', 'guion', 'voz', 'video', 'entrega'].includes(f) ? f as StageFase : 'video'));

function useProceso(projectId: string | undefined, estiloId: string | undefined, activo: boolean): Proceso | null {
  const [proceso, setProceso] = useState<Proceso | null>(null);
  useEffect(() => {
    if (!activo || !projectId || !estiloId) { setProceso(null); return; }
    let vivo = true;
    const leer = () => {
      fetch(`${API}/api/ai/proceso-estilo?projectId=${encodeURIComponent(projectId)}&estiloId=${encodeURIComponent(estiloId)}`)
        .then((r) => r.json())
        .then((d) => { if (vivo && d?.success) setProceso({ documentos: d.documentos || [], material: d.material || [], etapas: d.etapas || [], archivos: d.archivos || [], mesa: d.mesa || [], referencias: d.referencias?.planos ? d.referencias : { planos: [] } }); })
        .catch(() => {});
    };
    leer();
    const t = window.setInterval(() => { if (!document.hidden) leer(); }, REFRESCO_MS);
    return () => { vivo = false; window.clearInterval(t); };
  }, [projectId, estiloId, activo]);
  return proceso;
}

const col = (fila: Record<string, string>, ...claves: string[]) => {
  const k = Object.keys(fila).find((c) => claves.some((x) => c.toLowerCase().includes(x)));
  return k ? fila[k] : '';
};

const ESTADO: Record<EstadoDoc, { texto: string; punto: string }> = {
  listo: { texto: 'Listo', punto: 'bg-emerald-400' },
  pendiente: { texto: 'Pendiente', punto: 'bg-slate-500' },
  bloqueado: { texto: 'Bloqueado', punto: 'bg-slate-600' },
  adelantado: { texto: 'Escrito antes de tiempo', punto: 'bg-amber-400' }
};

const Etiqueta: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="px-1.5 h-5 inline-flex items-center rounded-[4px] bg-slate-800/80 text-[11px] text-slate-300 whitespace-nowrap">{children}</span>
);

const ESCALAS: Record<string, string> = { detalle: 'Detalle', primer: 'Primer plano', medio: 'Plano medio', general: 'Plano general' };

const ALTURAS: Record<string, string> = { ojos: 'Cámara a los ojos', pecho: 'Cámara al pecho', baja: 'Cámara baja', alta: 'Cámara alta' };

const resumenEncuadre = (e?: Encuadre) => [
  e?.escala && ESCALAS[e.escala],
  e?.altura && ALTURAS[e.altura],
  e?.luz.lado && `Luz ${e.luz.lado}${e.luz.dureza ? ` ${e.luz.dureza}` : ''}${e.luz.kelvin ? ` · ${e.luz.kelvin} K` : ''}`,
  e?.lente
].filter(Boolean) as string[];

// The words of a row, shown large: they are what the creator reads or what the voice-over says.
const Dicho: React.FC<{ palabras: string[]; etiqueta: string }> = ({ palabras, etiqueta }) => {
  if (!palabras.length) return null;
  return (
    <div className="rounded-control bg-slate-900 px-3 py-2 flex flex-col gap-1">
      <span className="text-[11px] text-slate-500">{etiqueta}</span>
      {palabras.map((t, i) => <p key={i} className="text-[14px] leading-snug text-slate-50">«{t}»</p>)}
    </div>
  );
};

// What is left of a "qué digo o dónde miro" cell once the quoted words are taken out: where to look.
const mirada = (celda: string) => celda.replace(/\(?\s*voz en off:\s*«[^»]+»\s*\)?/gi, '').replace(/«[^»]+»/g, '').replace(/[;,\s]+$/g, '').replace(/^[;,\s]+/g, '').trim();

const Intro: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="text-[12px] text-slate-500 -mt-1">{children}</p>;

// Shot reference sheets (paneles.referencias), when the director drew them: they replace the simple sketch of a shot.
const ContextoReferencias = createContext<{ projectId: string; indice: IndiceReferencias } | null>(null);
const numeroPlano = (texto: string) => { const n = Number(String(texto).match(/\d+/)?.[0]); return Number.isFinite(n) ? n : null; };

/** The shot's reference sheet when it exists; otherwise the sketch it falls back to. */
const ImagenPlano: React.FC<{ numero: number | null; children: React.ReactNode }> = ({ numero, children }) => {
  const refs = useContext(ContextoReferencias);
  const ref = numero === null ? undefined : refs?.indice.planos.find((p) => p.numero === numero);
  if (!refs || !ref) return <>{children}</>;
  const lamina = <VistaArchivo projectId={refs.projectId} ruta={ref.lamina} nombre={`Lámina técnica del plano ${numero}`} tipo="imagen" version={refs.indice.generado} entera />;
  if (!ref.ilustracion) return lamina;
  // The illustration shows how the shot should look; the sheet beside it gives the measures (click to enlarge).
  return (
    <div className="flex flex-col gap-1">
      <VistaArchivo projectId={refs.projectId} ruta={ref.ilustracion} nombre={`Ilustración del plano ${numero}`} tipo="imagen" version={refs.indice.generado} entera />
      <div className="grid grid-cols-[1fr_auto] items-center gap-2">
        {lamina}
        <span className="text-[11px] text-slate-500 whitespace-nowrap">Lámina técnica</span>
      </div>
    </div>
  );
};

/** The take's own shooting sheet (where the phone goes, light, background); falls back to the sketch. */
const ImagenToma: React.FC<{ id: string; children: React.ReactNode }> = ({ id, children }) => {
  const refs = useContext(ContextoReferencias);
  const toma = refs?.indice.tomas?.find((t) => t.id.toUpperCase() === id.toUpperCase());
  if (!refs || !toma) return <>{children}</>;
  return <VistaArchivo projectId={refs.projectId} ruta={toma.lamina} nombre={`Lámina de rodaje ${toma.id}`} tipo="imagen" version={refs.indice.generado} entera />;
};

/** «Posición P2 · con T16»: takes that share the camera position are shot one after another without moving the phone. */
const posicionDe = (tabla: Tabla, i: number) => {
  const texto = (f: Record<string, string>) => col(f, 'posición', 'posicion').trim().toLowerCase().replace(/\s+/g, ' ');
  const propia = (col(tabla.filas[i], 'posición', 'posicion').match(/^P\d{1,2}/i)?.[0] || '').toUpperCase();
  if (!propia) return '';
  // Only takes with exactly the same position description share it (a handheld «P4» at another distance does not).
  const otras = tabla.filas.filter((f, k) => k !== i && texto(f) === texto(tabla.filas[i])).map((f) => col(f, 'toma')).filter(Boolean);
  return otras.length ? `Posición ${propia} · con ${otras.join(', ')}` : `Posición ${propia}`;
};

/** Row indexes sorted by take number (T01, T02…); the table itself stays in shooting order. */
const porNumeroDeToma = (tabla: Tabla) => tabla.filas
  .map((f, i) => ({ i, n: Number((col(f, 'toma').match(/\d+/) || [])[0]) }))
  .sort((a, b) => (Number.isFinite(a.n) ? a.n : 1e9) - (Number.isFinite(b.n) ? b.n : 1e9) || a.i - b.i)
  .map((x) => x.i);

const TableroTomas: React.FC<{ tabla: Tabla; material: Material[]; verMaterial: boolean }> = ({ tabla, material, verMaterial }) => (
  <div className="flex flex-col gap-3">
  <Intro>Para rodar: lo que grabas tú, toma por toma, ordenadas por número (T08 = plano 8). Cada toma es un plano y una sola acción, en su propio archivo. «Se graba N.º» es el orden de rodaje: agrupa las tomas por lugar y luz para no mover el móvil ni las luces de un lado a otro.</Intro>
  <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(250px,1fr))]">
    {porNumeroDeToma(tabla).map((i) => {
      const f = tabla.filas[i];
      const toma = col(f, 'toma') || col(f, '#') || `T${i + 1}`;
      const grabadas = material.filter((m) => m.toma === toma.toUpperCase());
      const hecha = /\[x\]/i.test(col(f, 'hecha'));
      return (
        <article key={`${toma}-${i}`} className="flex flex-col gap-2 min-w-0">
          <ImagenToma id={toma}><CroquisMontaje e={tabla.encuadres?.[i]} etiqueta={toma} /></ImagenToma>
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-[13px] font-medium text-slate-100 tabular-nums">{toma}</h4>
            <span className="text-[11px] text-slate-400 tabular-nums">{col(f, 'grabar') ? `grabar ${col(f, 'grabar')} s` : ''}</span>
          </div>
          <div className="flex flex-wrap gap-1">{[col(f, 'planos') && `Plano ${col(f, 'planos')}`, tabla.filas.length > 1 && `Se graba ${i + 1}.º de ${tabla.filas.length}`, posicionDe(tabla, i), ...resumenEncuadre(tabla.encuadres?.[i])].filter(Boolean).map((t) => <Etiqueta key={String(t)}>{t}</Etiqueta>)}</div>
          {col(f, 'qué hago', 'que hago', 'accion', 'acción') && <p className="text-[12px] text-slate-300 leading-snug">{col(f, 'qué hago', 'que hago', 'accion', 'acción')}</p>}
          <Dicho palabras={tabla.dichos?.[i] || []} etiqueta={/voz en off|locuci/i.test(col(f, 'qué digo', 'que digo')) ? 'Voz en off (no la dices tú)' : 'Lo que digo'} />
          {mirada(col(f, 'qué digo', 'que digo')) && <p className="text-[12px] text-slate-500 leading-snug">{mirada(col(f, 'qué digo', 'que digo'))}</p>}
          {verMaterial && (
            <div className="flex items-center gap-1.5 text-[11px]">
              <span className={`w-1.5 h-1.5 rounded-full ${grabadas.length || hecha ? 'bg-emerald-400' : 'bg-slate-600'}`} />
              <span className="text-slate-400">{grabadas.length ? `Grabada: ${grabadas.map((g) => g.variante).join(', ')}` : hecha ? 'Hecha' : 'Sin grabar'}</span>
            </div>
          )}
        </article>
      );
    })}
  </div>
  </div>
);

const FichasPlano: React.FC<{ tabla: Tabla }> = ({ tabla }) => (
  <div className="flex flex-col gap-3">
  <Intro>Para el montaje: cómo se ve y suena el video final, plano por plano; el dibujo es lo que muestra el visor.</Intro>
  <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(250px,1fr))]">
    {tabla.filas.map((f, i) => (
      <article key={i} className="flex flex-col gap-2 min-w-0">
        <ImagenPlano numero={numeroPlano(col(f, '#')) ?? i + 1}><CroquisEncuadre e={tabla.encuadres?.[i]} etiqueta={`Plano ${col(f, '#') || i + 1}`} /></ImagenPlano>
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-[13px] font-medium text-slate-100 tabular-nums">Plano {col(f, '#') || i + 1}</h4>
          <span className="text-[11px] text-slate-400 tabular-nums">{col(f, 't (s)') ? `${col(f, 't (s)')} s · ` : ''}{col(f, 'dur') ? `dura ${col(f, 'dur')} s` : ''}</span>
        </div>
        <div className="flex flex-wrap gap-1">{[...resumenEncuadre(tabla.encuadres?.[i]), col(f, 'siente') && `Siente: ${col(f, 'siente')}`, col(f, 'transici') && `Transición: ${col(f, 'transici')}`].filter(Boolean).map((t) => <Etiqueta key={String(t)}>{t}</Etiqueta>)}</div>
        {col(f, 'acción', 'accion') && <p className="text-[12px] text-slate-300 leading-snug">{col(f, 'acción', 'accion')}</p>}
        <Dicho palabras={tabla.dichos?.[i] || []} etiqueta="Narración" />
      </article>
    ))}
  </div>
  </div>
);

const aSegundos = (t: string) => { const n = Number(String(t).replace(',', '.')); return Number.isFinite(n) ? n : null; };
const reloj = (seg: number | null) => (seg === null ? '' : `${Math.floor(seg / 60)}:${String(Math.floor(seg % 60)).padStart(2, '0')}`);

/** The whole spoken text in order, with the time each line starts, ready to read or copy. */
const NarracionCompleta: React.FC<{ tabla: Tabla }> = ({ tabla }) => {
  const [copiado, setCopiado] = useState(false);
  const lineas = tabla.filas.map((f, i) => ({ t: aSegundos(col(f, 't (s)', 'inicio')), texto: (tabla.dichos?.[i] || []).join(' ') })).filter((l) => l.texto);
  const completo = lineas.map((l) => l.texto).join(' ');
  const palabras = completo.split(/\s+/).filter(Boolean).length;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <Intro>Lo que se dice en el video, en orden. {palabras} palabras.</Intro>
        <button
          type="button"
          onClick={() => { navigator.clipboard.writeText(completo); setCopiado(true); window.setTimeout(() => setCopiado(false), 1800); }}
          className="text-[12px] text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
        >{copiado ? 'Copiado' : 'Copiar texto'}</button>
      </div>
      <ol className="flex flex-col gap-2">
        {lineas.map((l, i) => (
          <li key={i} className="grid grid-cols-[3rem_1fr] gap-3 items-baseline">
            <span className="text-[12px] font-mono tabular-nums text-slate-500">{reloj(l.t)}</span>
            <p className="text-[14px] leading-relaxed text-slate-50">{l.texto}</p>
          </li>
        ))}
      </ol>
    </div>
  );
};

const TablaGenerica: React.FC<{ tabla: Tabla }> = ({ tabla }) => (
  <div className="overflow-x-auto">
    {tabla.titulo && <p className="text-[12px] text-slate-400 mb-1.5">{tabla.titulo}</p>}
    <table className="text-[12px] text-slate-300 border-collapse min-w-full">
      <thead><tr>{tabla.columnas.map((c) => <th key={c} className="text-left font-medium text-slate-400 pr-4 py-1 border-b border-slate-800 whitespace-nowrap">{c}</th>)}</tr></thead>
      <tbody>{tabla.filas.map((f, i) => <tr key={i}>{tabla.columnas.map((c) => <td key={c} className="pr-4 py-1.5 align-top border-b border-slate-800/60 min-w-[6rem]">{f[c]}</td>)}</tr>)}</tbody>
    </table>
  </div>
);

const MUESTRAS_HEX = /#[0-9a-f]{6}\b/gi;
const Paleta: React.FC<{ texto: string }> = ({ texto }) => {
  const colores = Array.from(new Set((texto.match(MUESTRAS_HEX) || []).map((c) => c.toUpperCase()))).slice(0, 16);
  if (!colores.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {colores.map((c) => (
        <div key={c} className="flex items-center gap-1.5">
          <span className="w-5 h-5 rounded-[4px] border border-slate-700" style={{ backgroundColor: c }} />
          <span className="text-[11px] font-mono tabular-nums text-slate-400">{c}</span>
        </div>
      ))}
    </div>
  );
};

const CuerpoDocumento: React.FC<{ doc: Documento; paneles: Partial<Record<PanelProceso, boolean>>; material: Material[] }> = ({ doc, paneles, material }) => {
  const [crudo, setCrudo] = useState(false);
  const tablas = doc.tablas || [];
  const tomas = paneles.tomas ? tablas.find((t) => t.columnas.some((c) => c.toLowerCase() === 'toma')) : undefined;
  const plano = paneles.guionTecnico ? tablas.find((t) => t.columnas.some((c) => /^(escena|#)$/i.test(c)) && t.columnas.some((c) => /escala|ángulo|angulo/i.test(c))) : undefined;
  const narracion = paneles.narracion ? tablas.find((t) => t.columnas.some((c) => /narraci[oó]n/i.test(c)) && t.dichos?.some((d) => d.length)) : undefined;
  const fondos = paneles.fondos ? tablas.find((t) => t.columnas.some((c) => c.toLowerCase() === 'fondo')) : undefined;
  const estructurado = tomas || plano || fondos || narracion;
  return (
    <div className="flex flex-col gap-4">
      {narracion && <NarracionCompleta tabla={narracion} />}
      {tomas && <TableroTomas tabla={tomas} material={material} verMaterial={Boolean(paneles.material)} />}
      {plano && <FichasPlano tabla={plano} />}
      {fondos && <TablaGenerica tabla={fondos} />}
      {paneles.color && doc.texto && <Paleta texto={doc.texto} />}
      {paneles.documentos && (
        <div className="flex flex-col gap-3">
          {estructurado && (
            <button type="button" onClick={() => setCrudo((v) => !v)} className="self-start text-[12px] text-slate-400 hover:text-slate-200 transition-colors cursor-pointer">
              {crudo ? 'Ocultar documento' : 'Ver documento completo'}
            </button>
          )}
          {(!estructurado || crudo) && <Markdown texto={doc.texto || ''} />}
        </div>
      )}
    </div>
  );
};

const SeccionDocumento: React.FC<{ doc: Documento; paneles: Partial<Record<PanelProceso, boolean>>; material: Material[] }> = ({ doc, paneles, material }) => {
  const e = ESTADO[doc.estado];
  const disponible = doc.estado === 'listo' || doc.estado === 'adelantado';
  return (
    <section className="py-4 border-t border-slate-800/80 first:border-t-0 first:pt-0">
      <header className="flex items-baseline justify-between gap-3 mb-3 flex-wrap">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h3 className="text-[14px] font-semibold text-slate-100">{doc.nombre}</h3>
          <span className="text-[11px] font-mono text-slate-500 truncate">{doc.archivo}</span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[12px] text-slate-400"><span className={`w-1.5 h-1.5 rounded-full ${e.punto}`} />{e.texto}</span>
      </header>
      {doc.estado === 'adelantado' && <p className="text-[12px] text-amber-300/90 mb-3">El director lo escribió antes de terminar «{doc.bloqueadoPor}». Revísalo cuando ese documento esté listo.</p>}
      {disponible
        ? <CuerpoDocumento doc={doc} paneles={paneles} material={material} />
        : <p className="text-[12px] text-slate-500">{doc.estado === 'bloqueado' ? `Se desbloquea cuando «${doc.bloqueadoPor}» esté listo.` : doc.existe ? 'El archivo existe pero sigue siendo un borrador pendiente de redacción.' : 'Todavía no se ha escrito.'}</p>}
    </section>
  );
};

/** Documents of the style that belong to one stage, with the viewers its interfaz.json enabled. */
export const VistaProceso: React.FC<{ proceso: Proceso; fase: StageFase; paneles: Partial<Record<PanelProceso, boolean>> }> = ({ proceso, fase, paneles }) => {
  const docs = proceso.documentos.filter((d) => faseDelDoc(d.fase) === fase);
  const listos = docs.filter((d) => d.estado === 'listo' || d.estado === 'adelantado').length;
  return (
    <div className="w-full max-w-5xl mx-auto p-4 sm:p-6 md:p-8 min-w-0">
      {paneles.progreso && (
        <div className="mb-5 flex items-center gap-3">
          <div className="flex-1 h-1 rounded-full bg-slate-800 overflow-hidden"><div className="h-full bg-emerald-400/80 transition-[width] duration-200" style={{ width: `${docs.length ? (listos / docs.length) * 100 : 0}%` }} /></div>
          <span className="text-[12px] tabular-nums text-slate-400 whitespace-nowrap">{listos} de {docs.length} documentos</span>
        </div>
      )}
      {docs.map((d) => <SeccionDocumento key={d.archivo} doc={d} paneles={paneles} material={proceso.material} />)}
    </div>
  );
};

const Plegable: React.FC<{ titulo: string; n?: number; children: React.ReactNode }> = ({ titulo, n, children }) => (
  <details className="group rounded-control bg-slate-900/60">
    <summary className="h-8 px-3 flex items-center gap-2 text-[13px] text-slate-300 cursor-pointer select-none hover:text-slate-100">
      <span className="text-slate-500 transition-transform group-open:rotate-90">›</span>{titulo}{n ? <span className="tabular-nums text-slate-500">{n}</span> : null}
    </summary>
    <div className="max-h-[50vh] overflow-y-auto min-w-0">{children}</div>
  </details>
);

/**
 * Wraps the studio's stage panels. When the style enables process viewers, one stacked view: the current stage's
 * real progress on top (documents ready/pending, collapsible style content) and the classic panel below, always mounted.
 * Otherwise the children render untouched. `onProgreso` reports the process data for the title bar's stage bar.
 */
export const PanelConProceso: React.FC<{
  fase: StageFase;
  projectId?: string;
  estiloId?: string;
  capacidades: Pick<Capacidades, 'paneles'>;
  onProgreso?: (datos: ProgresoProceso | null) => void;
  children: React.ReactNode;
}> = ({ fase, projectId, estiloId, capacidades, onProgreso, children }) => {
  const paneles = capacidades.paneles || ({} as Capacidades['paneles']);
  const activo = Boolean(estiloId) && Object.values(paneles).some(Boolean);
  const proceso = useProceso(projectId, estiloId, activo);
  const alProgreso = useRef(onProgreso);
  alProgreso.current = onProgreso;
  useEffect(() => {
    alProgreso.current?.(proceso ? { etapas: proceso.etapas, documentos: proceso.documentos } : null);
  }, [proceso]);
  // Same wrapper in every state so the classic panel never remounts when process data arrives.
  const envolver = (cabecera: React.ReactNode) => (
    <div className="flex-1 flex flex-col min-h-0 min-w-0">
      {cabecera}
      {children}
    </div>
  );
  if (!activo || !proceso) return envolver(null);
  const docs = proceso.documentos.filter((d) => faseDelDoc(d.fase) === fase);
  const etapasFase = proceso.etapas.filter((e) => faseDelDoc(e.fase) === fase);
  const etapa = etapasFase.find((e) => !e.hecho) || etapasFase[etapasFase.length - 1];
  const docsEtapa = etapa ? docs.filter((d) => d.etapa === etapa.nombre) : docs;
  const lista = docsEtapa.length || !etapa ? docsEtapa : docs;
  const listos = lista.filter((d) => d.estado === 'listo').length;
  const hayDocs = docs.length > 0;
  const pid = projectId || '';
  if (!hayDocs && !etapa && !paneles.archivos && !paneles.mesa && !paneles.referencias) return envolver(null);
  return envolver(
      <div className="px-4 sm:px-6 md:px-8 pt-3 pb-2 flex flex-col gap-2 max-h-[55vh] overflow-y-auto shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-[13px] font-medium text-slate-200 whitespace-nowrap">{etapa?.nombre || 'Etapa actual'}</span>
          <div className="flex-1 h-1 rounded-full bg-slate-800 overflow-hidden"><div className="h-full bg-emerald-400/80 transition-[width] duration-200" style={{ width: `${lista.length ? (listos / lista.length) * 100 : 0}%` }} /></div>
          <span className="text-[12px] tabular-nums text-slate-400 whitespace-nowrap">{listos} de {lista.length} listos</span>
        </div>
        {lista.length > 0 && (
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
            {lista.map((d) => (
              <li key={d.archivo} className={`flex items-center gap-1.5 ${d.estado === 'listo' ? 'text-emerald-400' : 'text-slate-500'}`}>
                <span aria-hidden>{d.estado === 'listo' ? '✓' : '○'}</span>{d.nombre}
              </li>
            ))}
          </ul>
        )}
        {hayDocs && (
          <Plegable titulo="Documentos del estilo" n={docs.length}>
            <ContextoReferencias.Provider value={paneles.referencias ? { projectId: pid, indice: proceso.referencias } : null}><VistaProceso proceso={proceso} fase={fase} paneles={paneles} /></ContextoReferencias.Provider>
          </Plegable>
        )}
        {paneles.archivos && <Plegable titulo="Material" n={proceso.archivos.length}><div className="w-full max-w-5xl mx-auto p-4 min-w-0"><VistaMaterial projectId={pid} archivos={proceso.archivos} /></div></Plegable>}
        {paneles.referencias && <Plegable titulo="Referencias" n={proceso.referencias.planos.length}><div className="w-full max-w-5xl mx-auto p-4 min-w-0"><VistaReferencias projectId={pid} indice={proceso.referencias} /></div></Plegable>}
        {paneles.mesa && <Plegable titulo="Mesa" n={proceso.mesa.length}><div className="w-full max-w-5xl mx-auto p-4 min-w-0"><VistaMesa projectId={pid} tarjetas={proceso.mesa} fase={fase} /></div></Plegable>}
      </div>
  );
};
