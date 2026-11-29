import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Palette, Plus, Send, Loader2, Trash2, Landmark, Download, Upload, ShieldAlert, CheckCircle2,
  AlertTriangle, Save, FileCode2, Sparkles, RotateCcw, Film, ExternalLink
} from 'lucide-react';
import { FormattedChatMessage } from '../FormattedChatMessage';
import { CouncilVista, pedir } from './Laboratorio';
import { MotorIA, type Intensidad } from './MotorIA';

const SERVER = 'http://localhost:4949';
const API_ESTILOS = `${SERVER}/api/laboratorio/estilos`;
const API_PAQUETES = `${SERVER}/api/estilos-usuario`;

interface EtapaEstilo { nombre: string; listo: string; fase: string; espera?: string; copiar?: boolean; muestra?: string }
interface ManifestEstilo {
  schemaVersion: number;
  id: string;
  nombre: string;
  descripcion: string;
  motorBase: string;
  version?: string;
  icono?: string;
  containsCode?: boolean;
  etapas: EtapaEstilo[];
  actualizado?: string;
}
interface VerificacionCheck { nombre: string; ok: boolean; detalle: string }
interface VerificacionEstilo { valido: boolean; errores: string[]; avisos: string[]; containsCode: boolean; checks: VerificacionCheck[] }
interface BorradorEstilo { manifest: ManifestEstilo; skillMd: string; verificacion?: VerificacionEstilo }
interface MensajeEstilo {
  id: string; rol: 'usuario' | 'ia' | 'council'; texto: string; fecha: string; modelo?: string; effort?: string;
  sugerirCouncil?: boolean; preguntaCouncil?: string; error?: boolean; reintento?: { tipo: 'mensaje' | 'council'; texto: string };
  council?: any;
}
interface ReferenciaVideo {
  videoPath: string; hash: string; outDir: string; reportHtmlPath: string; videoMdResumen: string; creada: string;
}
interface SesionEstilo {
  id: string; titulo: string; creada: string; actualizada: string; mensajes: MensajeEstilo[];
  borrador: BorradorEstilo;
  referenciaVideo?: ReferenciaVideo;
  trabajo?: { tipo: string; fase: string; mensaje?: string; listos: string[] } | null;
}
interface ResumenSesion { id: string; titulo: string; actualizada: string; mensajes: number; nombreEstilo?: string; motorBase?: string; trabajando?: boolean }
interface InspeccionImport { manifest: ManifestEstilo; archivos: string[]; containsCode: boolean; verificacion: VerificacionEstilo }

const IDEAS_ESTILO = [
  'Quiero un estilo documental tech oscuro con cortes cada 1.2 s y texto grande',
  'Crea un estilo de motion graphics minimalista editorial con fondo crema',
  'Diseña un estilo tipo explicativo 3D educativo para videos de 60 segundos'
];

export const TallerEstilos: React.FC<{
  modelo: string;
  onCambiarModelo: (m: string) => void;
  intensidad: Intensidad;
  onCambiarIntensidad: (e: Intensidad) => void;
  initialSessionId?: string | null;
}> = ({ modelo, onCambiarModelo, intensidad, onCambiarIntensidad, initialSessionId = null }) => {
  const [sesiones, setSesiones] = useState<ResumenSesion[]>([]);
  const [sesion, setSesion] = useState<SesionEstilo | null>(null);
  const [estilos, setEstilos] = useState<ManifestEstilo[]>([]);
  const [panelTab, setPanelTab] = useState<'borrador' | 'guardados'>('borrador');
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [reaVideoEstado, setReaVideoEstado] = useState<{ listo: boolean; instalando: boolean; detalle?: string }>({ listo: false, instalando: false });
  const [importModal, setImportModal] = useState<{ archivoBase64: string; nombreArchivo: string; info: InspeccionImport; aceptarCodigo: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const finRef = useRef<HTMLDivElement>(null);

  const cargarListas = useCallback(async () => {
    const [s, e] = await Promise.all([
      pedir<{ sesiones: ResumenSesion[] }>(`${API_ESTILOS}/sesiones`).catch(() => ({ sesiones: [] })),
      pedir<{ estilos: ManifestEstilo[] }>(API_PAQUETES).catch(() => ({ estilos: [] }))
    ]);
    setSesiones(s.sesiones);
    setEstilos(e.estilos);
    return s.sesiones;
  }, []);

  const abrir = useCallback(async (id: string) => {
    try {
      const { sesion: data } = await pedir<{ sesion: SesionEstilo }>(`${API_ESTILOS}/sesiones/${id}`);
      setSesion(data);
      setError('');
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    cargarListas().then((lista) => {
      if (initialSessionId) abrir(initialSessionId);
      else if (lista[0]) abrir(lista[0].id);
    });
  }, [cargarListas, abrir, initialSessionId]);

  const consultarReaVideo = useCallback(async () => {
    try {
      const r = await pedir<{ estado: any; instalacion: any }>(`${SERVER}/api/piezas/reaVideo`);
      setReaVideoEstado({
        listo: Boolean(r.estado?.listo),
        instalando: Boolean(r.instalacion?.activa),
        detalle: r.instalacion?.progreso?.detalle || r.instalacion?.error || ''
      });
    } catch {}
  }, []);

  useEffect(() => {
    consultarReaVideo();
  }, [consultarReaVideo]);

  useEffect(() => {
    if (!reaVideoEstado.instalando) return;
    const id = window.setInterval(consultarReaVideo, 1500);
    return () => window.clearInterval(id);
  }, [reaVideoEstado.instalando, consultarReaVideo]);

  const instalarReaVideo = async () => {
    setError('');
    await fetch(`${SERVER}/api/piezas/reaVideo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    await consultarReaVideo();
  };

  const onSeleccionarVideoReferencia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setAviso('');
    setEnviando(true);
    try {
      let sesionId = sesion?.id;
      if (!sesionId) {
        const { sesion: nuevaS } = await pedir<{ sesion: SesionEstilo }>(`${API_ESTILOS}/sesiones`, {
          method: 'POST',
          body: JSON.stringify({ titulo: `Ref: ${file.name.slice(0, 50)}` })
        });
        sesionId = nuevaS.id;
        setSesion(nuevaS);
        cargarListas();
      }
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const dataBase64 = btoa(bin);
      const { sesion: s } = await pedir<{ sesion: SesionEstilo }>(`${API_ESTILOS}/sesiones/${sesionId}/referencia`, {
        method: 'POST',
        body: JSON.stringify({ filename: file.name, dataBase64 })
      });
      setSesion(s);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  };

  const trabajo = sesion?.trabajo || null;
  useEffect(() => {
    if (!sesion?.id || !trabajo) return;
    const id = sesion.id;
    const t = window.setInterval(async () => {
      try {
        const { sesion: actual } = await pedir<{ sesion: SesionEstilo }>(`${API_ESTILOS}/sesiones/${id}`);
        setSesion((prev) => (prev?.id === id ? actual : prev));
        if (!actual.trabajo) cargarListas();
      } catch {}
    }, 1500);
    return () => window.clearInterval(t);
  }, [sesion?.id, Boolean(trabajo), cargarListas]);

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [sesion?.mensajes.length, trabajo?.fase]);

  const nueva = async () => {
    const { sesion: creada } = await pedir<{ sesion: SesionEstilo }>(`${API_ESTILOS}/sesiones`, { method: 'POST', body: '{}' });
    setSesion(creada);
    cargarListas();
  };

  const asegurarSesion = async () => sesion || (await pedir<{ sesion: SesionEstilo }>(`${API_ESTILOS}/sesiones`, { method: 'POST', body: '{}' })).sesion;

  const lanzar = async (tipo: 'mensaje' | 'council', contenido: string, reintento = false) => {
    if (!contenido || enviando || trabajo) return;
    setError('');
    setAviso('');
    setEnviando(true);
    if (!reintento) setTexto('');
    try {
      const actual = await asegurarSesion();
      const ruta = tipo === 'mensaje' ? 'mensaje' : 'council';
      const cuerpo = tipo === 'mensaje'
        ? { texto: contenido, model: modelo, effort: intensidad, reintento }
        : { pregunta: contenido, model: modelo, effort: intensidad, reintento };
      const { sesion: actualizada } = await pedir<{ sesion: SesionEstilo }>(`${API_ESTILOS}/sesiones/${actual.id}/${ruta}`, {
        method: 'POST',
        body: JSON.stringify(cuerpo)
      });
      setSesion(actualizada);
      cargarListas();
    } catch (e: any) {
      setError(e.message);
      if (!reintento) setTexto(contenido);
      if (sesion) abrir(sesion.id);
    } finally {
      setEnviando(false);
    }
  };

  const enviar = (contenido?: string) => lanzar('mensaje', (contenido ?? texto).trim());
  const convocarCouncil = (pregunta?: string) => lanzar('council', (pregunta ?? texto).trim());

  const publicarEstilo = async () => {
    if (!sesion || guardando) return;
    setGuardando(true);
    setError('');
    setAviso('');
    try {
      const r = await pedir<{ estilo: ManifestEstilo; estilos: ManifestEstilo[] }>(`${API_ESTILOS}/sesiones/${sesion.id}/publicar`, {
        method: 'POST',
        body: '{}'
      });
      setEstilos(r.estilos);
      setPanelTab('guardados');
      setAviso(`Estilo «${r.estilo.nombre}» guardado en tu espacio de usuario.`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  };

  const borrarSesion = async (id: string) => {
    await pedir(`${API_ESTILOS}/sesiones/${id}`, { method: 'DELETE' });
    if (sesion?.id === id) setSesion(null);
    cargarListas();
  };

  const borrarEstilo = async (id: string) => {
    const r = await pedir<{ estilos: ManifestEstilo[] }>(`${API_PAQUETES}/${id}`, { method: 'DELETE' });
    setEstilos(r.estilos);
  };

  const exportarEstilo = (id: string) => {
    window.open(`${API_PAQUETES}/${encodeURIComponent(id)}/exportar`, '_blank');
  };

  const onSeleccionarArchivo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setAviso('');
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const archivoBase64 = btoa(bin);
      const info = await pedir<InspeccionImport>(`${API_PAQUETES}/inspeccionar`, {
        method: 'POST',
        body: JSON.stringify({ archivoBase64 })
      });
      setImportModal({ archivoBase64, nombreArchivo: file.name, info, aceptarCodigo: false });
    } catch (err: any) {
      setError(err.message);
    }
  };

  const confirmarImportacion = async () => {
    if (!importModal) return;
    if (importModal.info.containsCode && !importModal.aceptarCodigo) return;
    setError('');
    try {
      const r = await pedir<{ estilo: ManifestEstilo; estilos: ManifestEstilo[] }>(`${API_PAQUETES}/importar`, {
        method: 'POST',
        body: JSON.stringify({
          archivoBase64: importModal.archivoBase64,
          aceptarCodigo: importModal.aceptarCodigo,
          sobrescribir: true
        })
      });
      setEstilos(r.estilos);
      setImportModal(null);
      setPanelTab('guardados');
      setAviso(`Estilo «${r.estilo.nombre}» importado correctamente.`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const ocupado = enviando || Boolean(trabajo);
  const borrador = sesion?.borrador;

  return (
    <div className="flex-1 flex min-h-0 relative bg-light-surface dark:bg-dark-base text-slate-200">
      {/* Sesiones */}
      <div className="w-[220px] flex-shrink-0 border-r border-slate-800 hidden xl:flex flex-col">
        <div className="p-3 flex items-center gap-2 border-b border-slate-800">
          <Palette className="w-4 h-4 text-amber-400" />
          <h2 className="text-[13px] font-extrabold">Sesiones de estilo</h2>
          <button type="button" onClick={nueva} className="ml-auto p-1.5 rounded-md bg-trama-500 text-[#F4F1EC] hover:bg-amber-400" title="Nuevo diseño de estilo">
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {sesiones.length === 0 ? <p className="text-[11.5px] text-slate-500 p-2">Aquí quedan tus diseños de estilos.</p> : null}
          {sesiones.map((s) => (
            <div key={s.id} className={`group flex items-center rounded-lg border ${sesion?.id === s.id ? 'bg-amber-500/10 border-amber-500/30' : 'border-transparent hover:bg-slate-800/60'}`}>
              <button type="button" onClick={() => abrir(s.id)} className="flex-1 min-w-0 text-left px-2.5 py-2">
                <p className="text-[12px] font-semibold truncate">{s.nombreEstilo || s.titulo}</p>
                <p className="text-[10.5px] text-slate-500 flex items-center gap-1">
                  {s.trabajando ? <Loader2 className="w-3 h-3 animate-spin text-amber-400" /> : null}
                  {s.motorBase || 'flujo'} · {s.mensajes} msgs
                </p>
              </button>
              <button type="button" onClick={() => borrarSesion(s.id)} className="p-1.5 mr-1 text-slate-600 opacity-0 group-hover:opacity-100 hover:text-red-300" title="Borrar">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Chat del taller */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="flex items-center gap-2 px-3 py-2.5 border-b border-slate-800">
          <MotorIA modelo={modelo} intensidad={intensidad} onCambiarModelo={onCambiarModelo} onCambiarIntensidad={onCambiarIntensidad} deshabilitado={ocupado} />
          <div className="ml-auto flex items-center gap-1.5">
            <input ref={fileInputRef} type="file" accept=".trama-style,.zip" className="hidden" onChange={onSeleccionarArchivo} />
            <button type="button" onClick={() => fileInputRef.current?.click()} title="Importar un estilo .trama-style"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-700 hover:border-slate-500 hover:bg-slate-800/70 text-[12px] text-slate-200 transition-colors">
              <Upload className="w-3.5 h-3.5 text-amber-400" /> <span className="hidden sm:inline">Importar</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 lg:px-6 py-5 space-y-4">
          {sesion?.referenciaVideo ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 px-4 py-3 flex flex-wrap items-center gap-3 text-[12px]">
              <Film className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-bold text-emerald-200">Referencia VIDEO.md cargada ({sesion.referenciaVideo.hash})</p>
                <p className="text-[11px] text-slate-400 truncate">El Arquitecto de Estilos abstraerá ritmo, cortes, empaque visual y sonido.</p>
              </div>
              {sesion.referenciaVideo.reportHtmlPath ? (
                <a
                  href={`${SERVER}/api/analisis-video/reporte?outDir=${encodeURIComponent(sesion.referenciaVideo.outDir)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-700 text-slate-200 hover:border-emerald-400 text-[11px]"
                >
                  <ExternalLink className="w-3 h-3" /> Ver report.html
                </a>
              ) : null}
              <button
                type="button"
                disabled={ocupado}
                onClick={() => enviar('Analiza el VIDEO.md de referencia y genera el borrador completo .trama-style abstrayendo su ritmo, formato visual, tipografía y sonido.')}
                className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] disabled:opacity-40"
              >
                Generar borrador desde referencia
              </button>
            </div>
          ) : null}

          {!sesion?.mensajes.length && !ocupado ? (
            <div className="max-w-xl mx-auto pt-8 text-center space-y-4">
              <Palette className="w-10 h-10 text-amber-400 mx-auto" />
              <h3 className="text-lg font-extrabold">Diseña tu propio estilo audiovisual</h3>
              <p className="text-[12.5px] text-slate-400">
                Describe el estilo que quieres crear (ritmo, estética, formato, voz). Puedes ajustar la intensidad de la IA, convocar al <b>Council</b> si tienes dudas de diseño, verificarlo con las reglas nativas de TRAMA y exportarlo en <code>.trama-style</code>.
              </p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {IDEAS_ESTILO.map((idea) => (
                  <button key={idea} type="button" onClick={() => enviar(idea)}
                    className="px-2.5 py-1 rounded-full text-[11.5px] border border-slate-700 text-slate-300 hover:border-amber-400/70 hover:text-white">
                    {idea}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {sesion?.mensajes.map((m) => (
            <div key={m.id} className={m.rol === 'usuario' ? 'flex justify-end' : ''}>
              {m.rol === 'usuario' ? (
                <div className="max-w-xl rounded-2xl rounded-tr-sm bg-trama-500/20 border border-trama-500/30 px-4 py-2.5 text-[13px] text-slate-100 whitespace-pre-wrap">{m.texto}</div>
              ) : (
                <div className={`rounded-2xl border p-4 space-y-3 ${m.error ? 'bg-red-950/30 border-red-500/30' : 'bg-slate-900/70 border-slate-800'}`}>
                  <div className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
                    {m.rol === 'council' ? <><Landmark className="w-3.5 h-3.5 text-amber-400" /> Veredicto del council</> : <><Sparkles className="w-3.5 h-3.5 text-amber-400" /> Arquitecto de Estilos</>}
                    {m.effort ? <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] uppercase">{m.effort}</span> : null}
                  </div>
                  {m.council ? <CouncilVista council={m.council} /> : <FormattedChatMessage text={m.texto} darkMode />}
                  {m.error && m.reintento ? (
                    <button type="button" onClick={() => lanzar(m.reintento!.tipo, m.reintento!.texto, true)} disabled={ocupado}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-trama-500 text-[#F4F1EC] text-[12px] font-bold hover:bg-amber-400 disabled:opacity-40">
                      <RotateCcw className="w-3.5 h-3.5" /> Reintentar
                    </button>
                  ) : null}
                  {m.sugerirCouncil && m.preguntaCouncil ? (
                    <button type="button" onClick={() => convocarCouncil(m.preguntaCouncil)} disabled={ocupado}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 text-[12px] font-semibold hover:bg-amber-500/25 disabled:opacity-40">
                      <Landmark className="w-3.5 h-3.5" /> Llevar al council: «{m.preguntaCouncil}»
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          ))}

          {trabajo ? (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-3.5 flex items-center gap-2.5 text-[12.5px] text-amber-200">
              <Loader2 className="w-4 h-4 animate-spin text-amber-400 flex-shrink-0" />
              <span>{trabajo.mensaje || 'Trabajando…'}</span>
            </div>
          ) : null}
          <div ref={finRef} />
        </div>

        {error ? <div className="mx-4 mb-2 px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-500/30 text-[12px] text-red-200">{error}</div> : null}
        {aviso ? <div className="mx-4 mb-2 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-[12px] text-emerald-200">{aviso}</div> : null}

        <div className="p-3 border-t border-slate-800 space-y-2">
          <div className="flex gap-2">
            <textarea
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } }}
              placeholder="Describe el estilo, ritmo, formato, voz o pide un ajuste…"
              rows={2}
              className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-[13px] text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-400 resize-none"
            />
            <div className="flex flex-col gap-1.5">
              <button type="button" onClick={() => enviar()} disabled={ocupado || !texto.trim()}
                className="px-3.5 py-2 rounded-xl bg-trama-500 text-[#F4F1EC] font-bold text-[12px] hover:bg-amber-400 disabled:opacity-40 inline-flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5" /> Enviar
              </button>
              <button type="button" onClick={() => convocarCouncil()} disabled={ocupado || !texto.trim()}
                title="Convocar al Council de 5 asesores para decidir sobre este estilo"
                className="px-3 py-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-200 font-semibold text-[11px] hover:bg-amber-500/20 disabled:opacity-40 inline-flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5" /> Council
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <input ref={videoInputRef} type="file" accept="video/*,.mp4,.mov,.webm,.mkv" className="hidden" onChange={onSeleccionarVideoReferencia} />
            {reaVideoEstado.listo ? (
              <button type="button" onClick={() => videoInputRef.current?.click()} disabled={ocupado} title="Analizar un video de referencia con rea-video"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-slate-700 hover:border-amber-400/70 hover:bg-slate-800/70 text-[11.5px] text-slate-300 disabled:opacity-40 transition-colors">
                <Film className="w-3.5 h-3.5 text-amber-400" /> Analizar video de referencia
              </button>
            ) : (
              <>
                <button type="button" onClick={instalarReaVideo} disabled={reaVideoEstado.instalando} title="Instala rea-video (~420 MB) para analizar videos de referencia"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-dashed border-amber-500/50 hover:bg-amber-500/10 text-[11.5px] text-amber-200 disabled:opacity-60 transition-colors flex-shrink-0">
                  {reaVideoEstado.instalando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
                  {reaVideoEstado.instalando ? 'Instalando rea-video…' : 'Activar análisis de video'}
                </button>
                <span className="text-[10.5px] text-slate-500 truncate" title={reaVideoEstado.detalle}>
                  {reaVideoEstado.instalando ? reaVideoEstado.detalle : '~420 MB · para usar un video como referencia'}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Panel derecho: Borrador + Verificación nativa + Mis estilos */}
      <div className="w-[330px] flex-shrink-0 border-l border-slate-800 hidden lg:flex flex-col">
        <div className="flex border-b border-slate-800">
          <button type="button" onClick={() => setPanelTab('borrador')}
            className={`flex-1 py-2.5 text-[11.5px] font-bold border-b-2 ${panelTab === 'borrador' ? 'border-amber-400 text-amber-300' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>
            Borrador y Verificación
          </button>
          <button type="button" onClick={() => setPanelTab('guardados')}
            className={`flex-1 py-2.5 text-[11.5px] font-bold border-b-2 ${panelTab === 'guardados' ? 'border-amber-400 text-amber-300' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>
            Mis estilos ({estilos.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {panelTab === 'borrador' ? (
            borrador ? (
              <>
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-[13px] font-extrabold text-white truncate">{borrador.manifest.nombre}</h4>
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-amber-300 font-semibold">{borrador.manifest.motorBase}</span>
                  </div>
                  <p className="text-[11.5px] text-slate-400">{borrador.manifest.descripcion}</p>
                  <p className="text-[10.5px] text-slate-500 font-mono">id: {borrador.manifest.id}</p>
                  <div className="pt-1 flex items-center gap-1.5 text-[11px]">
                    {borrador.manifest.containsCode ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                        <FileCode2 className="w-3 h-3" /> Incluye código propio
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        <CheckCircle2 className="w-3 h-3" /> Declarativo seguro
                      </span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-1.5">
                  <h5 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Etapas ({borrador.manifest.etapas.length})</h5>
                  <div className="space-y-1">
                    {borrador.manifest.etapas.map((et, i) => (
                      <div key={i} className="flex items-center justify-between text-[11.5px] px-2 py-1 rounded bg-slate-950/60">
                        <span className="font-medium text-slate-200">{et.nombre}</span>
                        <span className="text-[10px] text-slate-500 uppercase">{et.fase}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {borrador.verificacion ? (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <h5 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Verificador nativo TRAMA</h5>
                      <span className={`text-[10.5px] font-bold ${borrador.verificacion.valido ? 'text-emerald-400' : 'text-red-400'}`}>
                        {borrador.verificacion.valido ? 'APROBADO' : 'REVISAR'}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {borrador.verificacion.checks.map((c, i) => (
                        <div key={i} className="flex items-start gap-1.5 text-[11px]">
                          {c.ok ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 flex-shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 text-red-400 mt-0.5 flex-shrink-0" />}
                          <div>
                            <p className="text-slate-200 font-medium">{c.nombre}</p>
                            <p className="text-slate-500 text-[10.5px]">{c.detalle}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                <button type="button" onClick={publicarEstilo} disabled={guardando || !borrador.verificacion?.valido}
                  className="w-full py-2 rounded-xl bg-trama-500 text-[#F4F1EC] font-bold text-[12px] hover:bg-amber-400 disabled:opacity-40 inline-flex items-center justify-center gap-1.5">
                  {guardando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Guardar en Mis estilos
                </button>
              </>
            ) : (
              <p className="text-[12px] text-slate-500">Envía un mensaje para comenzar a diseñar el borrador del estilo.</p>
            )
          ) : (
            <div className="space-y-2">
              {estilos.length === 0 ? (
                <p className="text-[12px] text-slate-500">Todavía no has guardado ni importado estilos propios.</p>
              ) : estilos.map((est) => (
                <div key={est.id} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-bold text-white truncate">{est.nombre}</p>
                      <p className="text-[11px] text-slate-400 line-clamp-2">{est.descripcion}</p>
                      <p className="text-[10px] text-slate-500 mt-1">{est.motorBase} · {est.containsCode ? 'Con código' : 'Declarativo'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => exportarEstilo(est.id)}
                      className="flex-1 py-1 px-2 rounded-lg border border-slate-700 hover:border-amber-400/70 text-[11px] text-slate-200 inline-flex items-center justify-center gap-1">
                      <Download className="w-3 h-3 text-amber-400" /> Exportar
                    </button>
                    <button type="button" onClick={() => borrarEstilo(est.id)}
                      className="p-1.5 rounded-lg border border-slate-800 hover:border-red-500/40 text-slate-400 hover:text-red-300" title="Mover a papelera">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal de importación segura .trama-style */}
      {importModal ? (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4">
            <h3 className="text-[15px] font-extrabold text-white">Importar paquete de estilo</h3>
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 space-y-1 text-[12px]">
              <p className="font-bold text-amber-300">{importModal.info.manifest.nombre}</p>
              <p className="text-slate-400">{importModal.info.manifest.descripcion}</p>
              <p className="text-[11px] text-slate-500">Archivo: {importModal.nombreArchivo} · Motor base: {importModal.info.manifest.motorBase}</p>
              <p className="text-[11px] text-slate-500">Archivos: {importModal.info.archivos.join(', ')}</p>
            </div>
            {importModal.info.containsCode ? (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/40 p-3 space-y-2 text-[12px] text-amber-100">
                <div className="flex items-center gap-2 font-bold text-amber-300">
                  <ShieldAlert className="w-4 h-4 flex-shrink-0" /> Este paquete incluye código o plantillas ejecutables
                </div>
                <p className="text-[11.5px] text-amber-200/90">Impórtalo únicamente si confías en quien creó este archivo <code>.trama-style</code>.</p>
                <label className="flex items-center gap-2 text-[11.5px] cursor-pointer">
                  <input type="checkbox" checked={importModal.aceptarCodigo}
                    onChange={(e) => setImportModal({ ...importModal, aceptarCodigo: e.target.checked })} />
                  Confío en el origen de este estilo y acepto importarlo.
                </label>
              </div>
            ) : null}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setImportModal(null)} className="px-3 py-1.5 rounded-lg border border-slate-700 text-[12px] text-slate-300">Cancelar</button>
              <button type="button" onClick={confirmarImportacion}
                disabled={importModal.info.containsCode && !importModal.aceptarCodigo}
                className="px-3.5 py-1.5 rounded-lg bg-trama-500 text-[#F4F1EC] font-bold text-[12px] hover:bg-amber-400 disabled:opacity-40">
                Importar estilo
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
