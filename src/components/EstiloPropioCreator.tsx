// «Crea tu propio estilo visual»: el usuario cuenta cómo quiere sus videos, la IA (directora de arte) lo convierte en
// un estilo con identidad y lo va ajustando con cada pedido. Se guarda en el espacio de trabajo; el usuario decide si
// lo deja o lo elimina. La vista previa enseña el estilo con sus colores, tipografías, superficies y acabado.
import React, { useEffect, useRef, useState } from 'react';
import { X, Send, Trash2, Check, Palette, Loader2 } from 'lucide-react';
import type { EstiloPropio } from '../types';

const API = 'http://localhost:4949/api/estilos-propios';

interface Props {
  estilo: EstiloPropio | null;
  model?: string;
  onClose: () => void;
  onChange: (estilo: EstiloPropio) => void;
  onDelete: (id: string) => void;
  onUse: (estilo: EstiloPropio) => void;
}

type Mensaje = { de: 'usuario' | 'ia'; texto: string };

const IDEAS = [
  'Como un fanzine fotocopiado: papel, tinta negra y un rojo fuerte',
  'Elegante y caro, como una revista de moda en blanco y negro',
  'Retro de los 80, como un manual técnico de una computadora',
  'Cálido y cercano, como un cuaderno a mano'
];

/** Vista previa del estilo: una «escena» vertical con titular, dato, tarjeta y el acabado del estilo. */
export function MuestraEstilo({ estilo, alto = 300 }: { estilo: EstiloPropio; alto?: number }) {
  const { paleta, identidad: id } = estilo;
  const ancho = Math.round(alto * 9 / 16);
  const escala = alto / 1920;
  const familia = (f?: string) => `${f ? `'${f}', ` : ''}Inter, -apple-system, 'Helvetica Neue', Arial, sans-serif`;
  const radio = (id.esquinas ?? 28) * escala * 2.2;
  const borde = id.borde ? `${Math.max(1, id.borde * escala * 2.2)}px solid ${paleta.texto}` : undefined;
  const sombra = id.sombra === 'dura' ? `${6 * escala * 2.2}px ${6 * escala * 2.2}px 0 ${paleta.texto}`
    : id.sombra === 'brillo' ? `0 0 ${30 * escala * 2.2}px ${paleta.acento}88`
    : id.sombra === 'ninguna' ? undefined : '0 10px 26px rgba(0,0,0,0.28)';
  const superficie = id.superficie === 'tinta' ? paleta.acento : id.superficie === 'oscura' ? '#14151a' : id.superficie === 'vidrio' ? 'rgba(255,255,255,0.10)' : (paleta.suave || '#ffffff');
  const textoTarjeta = id.superficie === 'oscura' || id.superficie === 'vidrio' ? '#f4f4f6' : '#111216';
  const alinear = id.alinear === 'izquierda' ? 'left' : id.alinear === 'derecha' ? 'right' : 'center';
  const acabado = id.acabado === 'escaneo'
    ? 'repeating-linear-gradient(0deg, rgba(0,0,0,0.10) 0 1px, transparent 1px 3px)'
    : id.acabado === 'vineta' ? 'radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.38) 100%)' : undefined;
  return (
    <div style={{ width: ancho, height: alto, background: paleta.fondo, borderRadius: 12, overflow: 'hidden', position: 'relative', flexShrink: 0, fontFamily: familia(id.tipografia) }}>
      <div style={{ position: 'absolute', left: '9%', right: '9%', top: '12%', textAlign: alinear as any }}>
        <div style={{ fontFamily: familia(id.tipografiaTitulos || id.tipografia), fontWeight: id.peso ?? 800, fontSize: alto * 0.07, lineHeight: 1.02, color: paleta.texto, textTransform: id.mayusculas ? 'uppercase' : undefined, letterSpacing: id.espaciado !== undefined ? `${id.espaciado}em` : '-0.02em' }}>
          Tu idea, <span style={{ color: paleta.acento }}>con tu estilo</span>
        </div>
        <div style={{ marginTop: alto * 0.03, fontSize: alto * 0.032, color: paleta.texto, opacity: 0.75 }}>Así se verán tus videos</div>
      </div>
      <div style={{ position: 'absolute', left: '12%', right: '12%', top: '44%', height: '20%', background: superficie, borderRadius: radio, border: borde, boxShadow: sombra, padding: alto * 0.025, color: textoTarjeta }}>
        <div style={{ fontFamily: familia(id.tipografiaTitulos || id.tipografia), fontWeight: 700, fontSize: alto * 0.03, textTransform: id.mayusculas ? 'uppercase' : undefined }}>Dato clave</div>
        <div style={{ fontFamily: familia(id.tipografiaTitulos || id.tipografia), fontWeight: 900, fontSize: alto * 0.075, color: id.superficie === 'tinta' ? textoTarjeta : paleta.acento, lineHeight: 1.1 }}>87%</div>
      </div>
      <div style={{ position: 'absolute', left: '12%', top: '72%', width: '30%', height: 3, background: paleta.secundario || paleta.acento, borderRadius: 2 }} />
      {acabado ? <div style={{ position: 'absolute', inset: 0, background: acabado, pointerEvents: 'none' }} /> : null}
      {id.acabado === 'grano' || id.acabado === 'papel' ? (
        <svg width={ancho} height={alto} style={{ position: 'absolute', inset: 0, opacity: id.acabado === 'papel' ? 0.25 : 0.18, mixBlendMode: id.acabado === 'papel' ? 'multiply' : 'overlay', pointerEvents: 'none' }}>
          <filter id={`muestra-${estilo.id}`}><feTurbulence type="fractalNoise" baseFrequency={id.acabado === 'papel' ? 0.04 : 0.9} numOctaves={3} seed={4} /><feColorMatrix type="saturate" values="0" /></filter>
          <rect width="100%" height="100%" filter={`url(#muestra-${estilo.id})`} />
        </svg>
      ) : null}
    </div>
  );
}

export const EstiloPropioCreator: React.FC<Props> = ({ estilo: inicial, model, onClose, onChange, onDelete, onUse }) => {
  const [estilo, setEstilo] = useState<EstiloPropio | null>(inicial);
  const [mensajes, setMensajes] = useState<Mensaje[]>(() => inicial
    ? [{ de: 'ia', texto: `Este es «${inicial.nombre}». Dime qué quieres cambiar o afinar y lo ajusto.` }]
    : [{ de: 'ia', texto: 'Cuéntame cómo quieres que se vean tus videos: una época, una revista, una marca, unos colores, una sensación. Con eso armo tu estilo y lo vamos afinando.' }]);
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  const finRef = useRef<HTMLDivElement>(null);
  useEffect(() => { finRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [mensajes.length, pensando]);

  const enviar = async (contenido?: string) => {
    const mensaje = (contenido ?? texto).trim();
    if (!mensaje || pensando) return;
    setTexto('');
    setMensajes((m) => [...m, { de: 'usuario', texto: mensaje }]);
    setPensando(true);
    try {
      const res = await fetch(`${API}/disenar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: estilo?.id, mensaje, model }) });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'No se pudo crear el estilo.');
      setEstilo(data.estilo);
      onChange(data.estilo);
      setMensajes((m) => [...m, { de: 'ia', texto: data.respuesta || `Listo: «${data.estilo.nombre}». ¿Qué más ajustamos?` }]);
    } catch (e: any) {
      setMensajes((m) => [...m, { de: 'ia', texto: `No pude terminarlo: ${e.message}` }]);
    } finally {
      setPensando(false);
    }
  };

  const guardar = async () => {
    if (!estilo) return;
    const res = await fetch(`${API}/${encodeURIComponent(estilo.id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado: 'guardado' }) });
    const data = await res.json();
    if (data.success) { setEstilo(data.estilo); onChange(data.estilo); onUse(data.estilo); }
  };

  const borrar = async () => {
    if (!estilo) return onClose();
    await fetch(`${API}/${encodeURIComponent(estilo.id)}`, { method: 'DELETE' });
    onDelete(estilo.id);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-6" onClick={onClose}>
      <div className="w-full max-w-4xl h-[min(640px,90vh)] flex rounded-2xl border border-slate-700 bg-light-surface dark:bg-dark-base shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        {/* Conversación con la directora de arte */}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-800">
            <Palette className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-extrabold text-slate-100">{estilo ? estilo.nombre : 'Crea tu propio estilo visual'}</h3>
            {estilo ? <span className={`text-[9.5px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${estilo.estado === 'guardado' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-700/60 text-slate-300'}`}>{estilo.estado === 'guardado' ? 'Guardado' : 'Borrador'} · v{estilo.version}</span> : null}
            <button type="button" onClick={onClose} className="ml-auto p-1 rounded text-slate-400 hover:text-white" aria-label="Cerrar"><X className="w-4 h-4" /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {mensajes.map((m, i) => (
              <div key={i} className={`max-w-[85%] rounded-xl px-3 py-2 text-[12.5px] leading-snug ${m.de === 'usuario' ? 'ml-auto bg-amber-500/15 text-amber-50 border border-amber-500/30' : 'bg-slate-800/70 text-slate-200 border border-slate-700'}`}>{m.texto}</div>
            ))}
            {pensando ? <div className="flex items-center gap-2 text-[12px] text-slate-400"><Loader2 className="w-3.5 h-3.5 animate-spin" /> La IA está diseñando tu estilo y revisando su calidad…</div> : null}
            {!estilo && !pensando ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {IDEAS.map((idea) => (
                  <button key={idea} type="button" onClick={() => enviar(idea)} className="px-2.5 py-1 rounded-full text-[11px] border border-slate-700 text-slate-300 hover:border-amber-400/70 hover:text-white">{idea}</button>
                ))}
              </div>
            ) : null}
            <div ref={finRef} />
          </div>
          <form className="p-3 border-t border-slate-800 flex gap-2" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
            <input value={texto} onChange={(e) => setTexto(e.target.value)} disabled={pensando}
              placeholder={estilo ? 'Pide un cambio: más oscuro, otra tipografía, más sobrio…' : 'Describe tu estilo…'}
              className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-[12.5px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70" />
            <button type="submit" disabled={pensando || !texto.trim()} className="px-3 rounded-lg bg-trama-500 text-[#F4F1EC] disabled:opacity-40" aria-label="Enviar"><Send className="w-4 h-4" /></button>
          </form>
        </div>

        {/* Vista previa y decisiones */}
        <div className="w-[300px] flex-shrink-0 border-l border-slate-800 p-4 flex flex-col gap-3 bg-light-surface dark:bg-dark-base overflow-y-auto">
          {estilo ? (
            <>
              <div className="flex justify-center"><MuestraEstilo estilo={estilo} alto={320} /></div>
              <p className="text-[11.5px] text-slate-300 leading-snug">{estilo.descripcion}</p>
              <dl className="text-[10.5px] text-slate-400 space-y-0.5">
                <div><dt className="inline text-slate-500">Referente: </dt><dd className="inline">{estilo.direccion.referente}</dd></div>
                <div><dt className="inline text-slate-500">Letra: </dt><dd className="inline">{estilo.identidad.tipografiaTitulos || estilo.identidad.tipografia} / {estilo.identidad.tipografia}</dd></div>
                {estilo.direccion.evitar.length ? <div><dt className="inline text-slate-500">Nunca: </dt><dd className="inline">{estilo.direccion.evitar.slice(0, 3).join(', ')}</dd></div> : null}
              </dl>
              <div className="mt-auto flex flex-col gap-2">
                <button type="button" onClick={guardar} className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-trama-500 text-[#F4F1EC] text-[12px] font-extrabold hover:bg-amber-400">
                  <Check className="w-3.5 h-3.5" /> {estilo.estado === 'guardado' ? 'Usar en este video' : 'Guardar y usar'}
                </button>
                {confirmarBorrar ? (
                  <div className="flex gap-2">
                    <button type="button" onClick={borrar} className="flex-1 py-2 rounded-lg bg-red-500/90 text-white text-[11.5px] font-bold">Sí, eliminar</button>
                    <button type="button" onClick={() => setConfirmarBorrar(false)} className="flex-1 py-2 rounded-lg border border-slate-700 text-slate-300 text-[11.5px]">Cancelar</button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setConfirmarBorrar(true)} className="flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-700 text-slate-400 text-[11.5px] hover:text-red-300 hover:border-red-400/60">
                    <Trash2 className="w-3.5 h-3.5" /> Eliminar estilo
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-center text-[11.5px] text-slate-500 px-4">Aquí verás tu estilo en cuanto la IA lo arme.</div>
          )}
        </div>
      </div>
    </div>
  );
};
