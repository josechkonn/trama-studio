import React, { useState } from 'react';
import type { VideoProject } from '../types';
import { NOMBRES_RED, fechaCorta, pedirPublicar, usePublicaciones, type Red, type ResultadoPreparar } from '../hooks/usePublicar';

const REDES = Object.keys(NOMBRES_RED) as Red[];
const MAXIMO = 2200;
/** Tomorrow at 18:00, in the format of the date field. */
const manana = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T18:00`;
};

/** TikTok and Instagram: TRAMA leaves everything ready in the user's browser, and the user publishes. */
export const PublicarCard: React.FC<{ project: VideoProject; darkMode: boolean }> = ({ project, darkMode }) => {
  const publicaciones = usePublicaciones().filter((p) => p.proyecto === project.id);
  const [red, setRed] = useState<Red>('tiktok');
  const [textos, setTextos] = useState<Record<Red, string>>({ tiktok: project.titulo || '', instagram: project.titulo || '' });
  const [cuando, setCuando] = useState(manana);
  const [ocupado, setOcupado] = useState<'texto' | 'preparar' | 'agenda' | null>(null);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  const hacer = async (que: typeof ocupado, fn: () => Promise<string | void>) => {
    setOcupado(que); setAviso(null);
    try { const texto = await fn(); if (texto) setAviso({ ok: true, texto }); }
    catch (e) { setAviso({ ok: false, texto: (e as Error).message }); }
    finally { setOcupado(null); }
  };
  const datos = () => ({ red, video: project.renderPath, texto: textos[red], titulo: project.titulo, proyecto: project.id });
  const escribir = () => hacer('texto', async () => {
    const r = await pedirPublicar<{ textos: Record<Red, string> }>('/texto', 'POST', {
      titulo: project.titulo, idea: project.ideaData?.premisa, guion: project.guionData?.textoCompletoMd || project.guionMd
    });
    setTextos((t) => ({ tiktok: r.textos.tiktok || t.tiktok, instagram: r.textos.instagram || t.instagram }));
  });
  const preparar = (cuerpo: object) => hacer('preparar', async () => {
    const { resultado } = await pedirPublicar<{ resultado: ResultadoPreparar }>('/preparar', 'POST', cuerpo);
    if (resultado.estado === 'sesion' || resultado.estado === 'tarde') throw new Error(resultado.mensaje);
    return resultado.mensaje;
  });
  const agendar = () => hacer('agenda', async () => {
    const fecha = new Date(cuando);
    if (Number.isNaN(fecha.getTime())) throw new Error('Elige la fecha y la hora.');
    // The browser only allows notices after asking, and asks when the user has just pressed something.
    if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission().catch(() => {});
    await pedirPublicar('/agenda', 'POST', { ...datos(), cuando: fecha.toISOString() });
    return `Agendado. TRAMA te avisará el ${fechaCorta(fecha.toISOString())} para publicarlo.`;
  });

  const titulo = darkMode ? 'text-[#F4F1EC]' : 'text-[#141417]';
  const suave = darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]';
  const campo = `rounded-control text-[13px] border bg-transparent ${darkMode ? 'border-dark-border text-[#F4F1EC] [color-scheme:dark]' : 'border-light-border text-[#141417]'}`;
  const principal = darkMode ? 'bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] border border-white/10' : 'bg-trama-600 hover:bg-trama-700 text-white border border-black/10';
  const segundo = darkMode ? 'bg-dark-elevated border border-dark-border text-[#F4F1EC]' : 'bg-light-elevated border border-light-border text-[#141417]';
  const boton = 'h-[34px] px-3.5 rounded-control text-[13px] font-medium transition-colors disabled:opacity-50';

  return (
    <section aria-label="Publicar en TikTok e Instagram" className={`space-y-3 pt-3 border-t ${darkMode ? 'border-dark-border-subtle' : 'border-light-border-subtle'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className={`text-xs font-semibold ${titulo}`}>Publicar en TikTok e Instagram</h4>
        <div className="flex gap-1">
          {REDES.map((r) => (
            <button key={r} type="button" aria-pressed={red === r} onClick={() => { setRed(r); setAviso(null); }}
              className={`h-7 px-2.5 rounded-control text-[12px] font-medium transition-colors ${red === r ? segundo : suave}`}>{NOMBRES_RED[r]}</button>
          ))}
        </div>
      </div>
      <p className={`text-xs leading-relaxed ${suave}`}>TRAMA abre {NOMBRES_RED[red]} con tu sesión, carga el video y escribe el texto. Tú lo revisas y lo publicas.</p>
      <textarea value={textos[red]} onChange={(e) => setTextos((t) => ({ ...t, [red]: e.target.value }))} maxLength={MAXIMO} rows={4}
        aria-label={`Texto para ${NOMBRES_RED[red]}`} className={`w-full p-3 leading-relaxed resize-y ${campo}`} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={!!ocupado} onClick={() => preparar(datos())} className={`${boton} ${principal}`}>{ocupado === 'preparar' ? 'Preparando…' : `Preparar en ${NOMBRES_RED[red]}`}</button>
        <button type="button" disabled={!!ocupado} onClick={escribir} className={`${boton} ${segundo}`}>{ocupado === 'texto' ? 'Escribiendo…' : 'Escribir con IA'}</button>
        <span className="flex-1" />
        <input type="datetime-local" value={cuando} onChange={(e) => setCuando(e.target.value)} aria-label="Fecha y hora para publicar" className={`h-[34px] px-2.5 ${campo}`} />
        <button type="button" disabled={!!ocupado} onClick={agendar} className={`${boton} ${segundo}`}>Agendar</button>
      </div>
      {aviso && <p role={aviso.ok ? 'status' : 'alert'} className={`text-xs ${aviso.ok ? suave : 'text-trama-400'}`}>{aviso.texto}</p>}
      {publicaciones.length > 0 && (
        <ul className="space-y-1">
          {publicaciones.map((p) => (
            <li key={p.id} className={`flex flex-wrap items-center gap-x-3 text-xs ${suave}`}>
              <span className={`font-medium ${titulo}`}>{NOMBRES_RED[p.red]}</span>
              <span className="flex-1">{p.publicada ? `Publicado el ${fechaCorta(p.publicada)}` : p.estado === 'toca' ? 'Toca publicarlo' : fechaCorta(p.cuando)}</span>
              {!p.publicada && <button type="button" disabled={!!ocupado} onClick={() => preparar({ id: p.id })} className="h-7 hover:underline">Preparar</button>}
              {!p.publicada && <button type="button" disabled={!!ocupado} onClick={() => hacer(null, async () => { await pedirPublicar(`/${p.id}/publicada`, 'POST'); })} className="h-7 hover:underline">Ya la publiqué</button>}
              <button type="button" disabled={!!ocupado} onClick={() => hacer(null, async () => { await pedirPublicar(`/${p.id}`, 'DELETE'); })} className="h-7 hover:underline">Quitar</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
