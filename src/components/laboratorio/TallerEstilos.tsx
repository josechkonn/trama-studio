import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Palette, Plus, Send, Loader2, Trash2, Landmark, Download, Upload, ShieldAlert, CheckCircle2,
  AlertTriangle, Save, FileCode2, Sparkles, RotateCcw, Film, ExternalLink, X, Clapperboard
} from 'lucide-react';
import { FormattedChatMessage } from '../FormattedChatMessage';
import { CouncilVista, pedir } from './Laboratorio';
import { ActividadIA, type EntradaActividad } from './ActividadIA';
import { MotorIA, type Intensidad } from './MotorIA';
import { ArbolPaquete, EditorEtapas, type EtapaEstilo } from './EditorEtapas';
import { PanelInterfazEstudio, PanelPlanificacionEscenas, type PlanificacionEstilo } from './PanelInterfazEstudio';
import { ResumenEstiloModal, type DatosResumenEstilo } from './ResumenEstiloModal';
import type { Capacidades } from '../../../resources/motor/interfaz/capacidades.mjs';

const SERVER = 'http://localhost:4949';
const API_ESTILOS = `${SERVER}/api/laboratorio/estilos`;
const API_PAQUETES = `${SERVER}/api/estilos-usuario`;
const archivoUrl = (ruta: string) => `${SERVER}/api/workspace/file?path=${encodeURIComponent(ruta)}`;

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
  activo?: boolean;
}
interface VerificacionCheck { nombre: string; ok: boolean; detalle: string }
interface VerificacionEstilo { valido: boolean; errores: string[]; avisos: string[]; containsCode: boolean; checks: VerificacionCheck[] }
interface BorradorEstilo { manifest: ManifestEstilo; skillMd: string; archivos?: string[]; verificacion?: VerificacionEstilo; capacidades?: Capacidades; planificacion?: PlanificacionEstilo | null }
interface MensajeEstilo {
  id: string; rol: 'usuario' | 'ia' | 'council'; texto: string; fecha: string; modelo?: string; effort?: string;
  sugerirCouncil?: boolean; preguntaCouncil?: string; error?: boolean; reintento?: { tipo: 'mensaje' | 'council' | 'prueba-real'; texto: string };
  adjuntosVideo?: { nombre: string }[];
  council?: any;
}
interface FalloCritico { t?: number; criterio: string; severidad: 'grave' | 'media' | 'leve'; problema: string; arreglo?: string }
interface RondaPrueba { ronda: number; aprobado: boolean; puntaje: number; fallos: FalloCritico[]; resumen: string; video?: string; hoja?: string; onda?: string | null; fecha?: string }
interface PruebaReal extends RondaPrueba { rondas: RondaPrueba[] }
interface ReferenciaVideo {
  nombre?: string;
  videoPath: string; hash: string; outDir: string; reportHtmlPath: string; videoMdResumen: string; creada: string;
  desdeCache?: boolean;
  subagente?: string;
}
interface SubagenteEstado {
  id: string;
  nombre: string;
  estado: 'pendiente' | 'analizando' | 'listo' | 'error';
  desdeCache?: boolean;
  error?: string;
}
interface VideoPendiente {
  id: string;
  file: File;
  nombre: string;
  tamano: number;
  rutaLocal?: string;
}
interface SesionEstilo {
  id: string; titulo: string; creada: string; actualizada: string; mensajes: MensajeEstilo[];
  borrador: BorradorEstilo;
  /** The creator's answer about Google Flow; absent = the AI decides. */
  googleFlow?: boolean;
  pruebaReal?: PruebaReal;
  referenciaVideo?: ReferenciaVideo;
  referenciasVideo?: ReferenciaVideo[];
  trabajo?: { tipo: string; fase: string; mensaje?: string; desde?: string; listos: string[]; subagentes?: SubagenteEstado[]; actividad?: EntradaActividad[] } | null;
}
interface ResumenSesion { id: string; titulo: string; actualizada: string; mensajes: number; nombreEstilo?: string; motorBase?: string; trabajando?: boolean }
interface InspeccionImport { manifest: ManifestEstilo; archivos: string[]; containsCode: boolean; verificacion: VerificacionEstilo }

const IDEAS_ESTILO = [
  'Quiero un estilo documental tech oscuro con cortes cada 1.2 s y texto grande',
  'Crea un estilo de motion graphics minimalista editorial con fondo crema',
  'Diseña un estilo tipo explicativo 3D educativo para videos de 60 segundos'
];

const EXTENSIONES_VIDEO = /\.(mp4|mov|webm|mkv|m4v|avi)$/i;
const esArchivoVideo = (file: File) => Boolean(file && (file.type.startsWith('video/') || EXTENSIONES_VIDEO.test(file.name)));
const formatearTamano = (bytes: number) => {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};
const leerArchivoComoBase64 = (file: File): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error(`No se pudo leer ${file.name}.`));
  reader.onload = () => {
    const res = String(reader.result || '');
    const idx = res.indexOf(',');
    resolve(idx >= 0 ? res.slice(idx + 1) : res);
  };
  reader.readAsDataURL(file);
});
const obtenerRutaLocalElectron = (file: File): string => {
  try {
    const fn = (window as any)?.tramaNative?.getPathForFile;
    if (typeof fn === 'function') {
      const ruta = fn(file);
      if (typeof ruta === 'string' && ruta.trim()) return ruta.trim();
    }
    const legacyPath = (file as any)?.path;
    if (typeof legacyPath === 'string' && legacyPath.trim()) return legacyPath.trim();
  } catch {}
  return '';
};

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
  const [videosPendientes, setVideosPendientes] = useState<VideoPendiente[]>([]);
  const [arrastrandoVideos, setArrastrandoVideos] = useState(false);
  const [resumen, setResumen] = useState<DatosResumenEstilo | null>(null);
  const [pruebaVisual, setPruebaVisual] = useState<{ svg: string; alertas: string[]; resumen: string } | null>(null);
  const [probandoVisual, setProbandoVisual] = useState(false);
  const [encargoPrueba, setEncargoPrueba] = useState('');
  const [publicarBloqueado, setPublicarBloqueado] = useState('');
  const [importModal, setImportModal] = useState<{ archivoBase64: string; nombreArchivo: string; info: InspeccionImport; aceptarCodigo: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const profundidadArrastre = useRef(0);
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
      setPruebaVisual(null);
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

  const agregarVideosPendientes = useCallback((archivos: File[]) => {
    if (!archivos.length) return;
    const validos = archivos.filter(esArchivoVideo);
    const ignorados = archivos.length - validos.length;
    if (ignorados > 0 && validos.length === 0) {
      setError('Solo puedes adjuntar archivos de video (.mp4, .mov, .webm, .mkv).');
      return;
    }
    setError(ignorados > 0 ? `Se ignoraron ${ignorados} archivo(s) que no son de video.` : '');
    setAviso('');
    setVideosPendientes((prev) => {
      const nuevos: VideoPendiente[] = [];
      for (const file of validos) {
        const rutaLocal = obtenerRutaLocalElectron(file);
        const clave = rutaLocal || `${file.name}:${file.size}:${file.lastModified}`;
        const yaEsta = [...prev, ...nuevos].some((p) => (p.rutaLocal || `${p.file.name}:${p.file.size}:${p.file.lastModified}`) === clave);
        if (yaEsta) continue;
        nuevos.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          file,
          nombre: file.name,
          tamano: file.size,
          rutaLocal: rutaLocal || undefined
        });
      }
      return [...prev, ...nuevos];
    });
  }, []);

  const quitarVideoPendiente = (id: string) => {
    setVideosPendientes((prev) => prev.filter((v) => v.id !== id));
  };

  const onSeleccionarVideoReferencia = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    agregarVideosPendientes(files);
  };

  const traeArchivos = (e: React.DragEvent) => Array.from(e.dataTransfer?.types || []).includes('Files');
  const alEntrarArrastre = (e: React.DragEvent) => {
    if (!traeArchivos(e)) return;
    e.preventDefault();
    profundidadArrastre.current += 1;
    setArrastrandoVideos(true);
  };
  const alArrastrarEncima = (e: React.DragEvent) => {
    if (!traeArchivos(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };
  const alSalirArrastre = (e: React.DragEvent) => {
    if (!traeArchivos(e)) return;
    profundidadArrastre.current = Math.max(0, profundidadArrastre.current - 1);
    if (profundidadArrastre.current === 0) setArrastrandoVideos(false);
  };
  const alSoltarVideos = (e: React.DragEvent) => {
    if (!traeArchivos(e)) return;
    e.preventDefault();
    profundidadArrastre.current = 0;
    setArrastrandoVideos(false);
    const archivos = Array.from(e.dataTransfer.files || []);
    if (archivos.length) agregarVideosPendientes(archivos);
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
    }, 800);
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

  const resolverVideosParaEnvio = async (lista: VideoPendiente[]) => {
    const resueltos: { filename: string; videoPath: string }[] = [];
    for (const item of lista) {
      if (item.rutaLocal) {
        resueltos.push({ filename: item.nombre, videoPath: item.rutaLocal });
        continue;
      }
      const dataBase64 = await leerArchivoComoBase64(item.file);
      const subido = await pedir<{ filename: string; videoPath: string }>(`${API_ESTILOS}/subir-video`, {
        method: 'POST',
        body: JSON.stringify({ filename: item.nombre, dataBase64 })
      });
      resueltos.push({ filename: subido.filename || item.nombre, videoPath: subido.videoPath });
    }
    return resueltos;
  };

  const lanzar = async (tipo: 'mensaje' | 'council', contenido: string, reintento = false, adjuntos: VideoPendiente[] = []) => {
    const tieneVideos = tipo === 'mensaje' && adjuntos.length > 0;
    if ((!contenido && !tieneVideos) || enviando || trabajo) return;
    if (tieneVideos && !reaVideoEstado.listo) {
      setError('Activa primero el análisis de video (rea-video) antes de enviar videos de referencia.');
      return;
    }
    setError('');
    setAviso('');
    setEnviando(true);
    if (!reintento) {
      setTexto('');
      if (tieneVideos) setVideosPendientes([]);
    }
    try {
      const actual = await asegurarSesion();
      const ruta = tipo === 'mensaje' ? 'mensaje' : 'council';
      const videosResueltos = tieneVideos ? await resolverVideosParaEnvio(adjuntos) : [];
      const cuerpo = tipo === 'mensaje'
        ? { texto: contenido, videos: videosResueltos, model: modelo, effort: intensidad, reintento }
        : { pregunta: contenido, model: modelo, effort: intensidad, reintento };
      const { sesion: actualizada } = await pedir<{ sesion: SesionEstilo }>(`${API_ESTILOS}/sesiones/${actual.id}/${ruta}`, {
        method: 'POST',
        body: JSON.stringify(cuerpo)
      });
      setSesion(actualizada);
      cargarListas();
    } catch (e: any) {
      setError(e.message);
      if (!reintento) {
        setTexto(contenido);
        if (tieneVideos) setVideosPendientes(adjuntos);
      }
      if (sesion) abrir(sesion.id);
    } finally {
      setEnviando(false);
    }
  };

  const enviar = (contenido?: string) => lanzar('mensaje', (contenido ?? texto).trim(), false, contenido === undefined ? videosPendientes : []);
  const convocarCouncil = (pregunta?: string) => lanzar('council', (pregunta ?? texto).trim());

  const guardarEtapas = async (etapas: EtapaEstilo[]) => {
    if (!sesion) return;
    setError('');
    try {
      const r = await pedir<{ sesion: SesionEstilo }>(`${API_ESTILOS}/sesiones/${sesion.id}/etapas`, {
        method: 'PUT',
        body: JSON.stringify({ etapas })
      });
      setSesion(r.sesion);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const elegirGoogleFlow = async (valor: string) => {
    setError('');
    try {
      const actual = await asegurarSesion();
      const r = await pedir<{ sesion: SesionEstilo }>(`${API_ESTILOS}/sesiones/${actual.id}/google-flow`, {
        method: 'PUT',
        body: JSON.stringify({ valor })
      });
      setSesion(r.sesion);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const verPlanGuardado = async (id: string) => {
    try {
      const d = await pedir<BorradorEstilo>(`${API_PAQUETES}/${encodeURIComponent(id)}`);
      setResumen({ ...d, guardado: true });
    } catch (e: any) {
      setError(e.message);
    }
  };

  const cambiarActivo = async (id: string, activo: boolean) => {
    try {
      const r = await pedir<{ estilos: ManifestEstilo[] }>(`${API_PAQUETES}/${encodeURIComponent(id)}/activo`, { method: 'PUT', body: JSON.stringify({ activo }) });
      setEstilos(r.estilos);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const publicarEstilo = async (forzar = false) => {
    if (!sesion || guardando) return;
    setGuardando(true);
    setError('');
    setAviso('');
    setPublicarBloqueado('');
    try {
      const r = await pedir<{ estilo: ManifestEstilo; estilos: ManifestEstilo[]; capacidades?: Capacidades; planificacion?: PlanificacionEstilo | null }>(`${API_ESTILOS}/sesiones/${sesion.id}/publicar`, {
        method: 'POST',
        body: JSON.stringify({ forzar })
      });
      setEstilos(r.estilos);
      setPanelTab('guardados');
      setResumen({ manifest: r.estilo, capacidades: r.capacidades ?? sesion.borrador.capacidades, planificacion: r.planificacion ?? sesion.borrador.planificacion, verificacion: sesion.borrador.verificacion, guardado: true });
      setAviso(`Estilo «${r.estilo.nombre}» guardado en tu espacio de usuario.`);
    } catch (e: any) {
      if (/prueba real/i.test(e.message)) setPublicarBloqueado(e.message);
      else setError(e.message);
    } finally {
      setGuardando(false);
    }
  };

  const probarReal = async (encargo = encargoPrueba) => {
    if (!sesion || enviando || trabajo) return;
    setError('');
    setAviso('');
    setPublicarBloqueado('');
    setEnviando(true);
    try {
      const r = await pedir<{ sesion: SesionEstilo }>(`${API_ESTILOS}/sesiones/${sesion.id}/prueba-real`, {
        method: 'POST',
        body: JSON.stringify({ brief: encargo.trim(), model: modelo, effort: intensidad, formato: 'vertical' })
      });
      setSesion(r.sesion);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setEnviando(false);
    }
  };

  const ejecutarPruebaVisual = async () => {
    if (!sesion || probandoVisual) return;
    setProbandoVisual(true);
    setError('');
    try {
      const r = await pedir<{ prueba: { svg: string; alertas: string[]; resumen: string } }>(`${API_ESTILOS}/sesiones/${sesion.id}/prueba-visual`, {
        method: 'POST',
        body: JSON.stringify({ formato: 'vertical' })
      });
      setPruebaVisual(r.prueba);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setProbandoVisual(false);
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

  const mejorarEstilo = async (id: string) => {
    setError('');
    try {
      const r = await pedir<{ sesion: SesionEstilo }>(`${API_ESTILOS}/sesiones/desde-estilo`, { method: 'POST', body: JSON.stringify({ id }) });
      setSesion(r.sesion);
      setPanelTab('borrador');
      cargarListas();
    } catch (e: any) {
      setError(e.message);
    }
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
  const referenciasCargadas: ReferenciaVideo[] = (sesion?.referenciasVideo && sesion.referenciasVideo.length > 0)
    ? sesion.referenciasVideo
    : (sesion?.referenciaVideo ? [sesion.referenciaVideo] : []);

  return (
    <div className="flex-1 flex min-h-0 relative bg-light-surface dark:bg-dark-base text-slate-200">
      {/* Sesiones */}
      <div className="w-[220px] flex-shrink-0 border-r border-slate-800 hidden xl:flex flex-col">
        <div className="p-3 flex items-center gap-2 border-b border-slate-800">
          <Palette className="w-4 h-4 text-amber-400" />
          <h2 className="text-[13px] font-semibold">Sesiones de estilo</h2>
          <button type="button" onClick={nueva} className="ml-auto p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800" title="Nuevo diseño de estilo" aria-label="Nuevo diseño de estilo">
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {sesiones.length === 0 ? <p className="text-[12px] text-slate-500 p-2">Aquí quedan tus diseños de estilos.</p> : null}
          {sesiones.map((s) => (
            <div key={s.id} className={`group flex items-center rounded-md ${sesion?.id === s.id ? 'bg-slate-800 text-slate-100' : 'text-slate-300 hover:bg-slate-800/60'}`}>
              <button type="button" onClick={() => abrir(s.id)} className="flex-1 min-w-0 text-left px-2.5 py-2">
                <p className="text-[12px] font-semibold truncate">{s.nombreEstilo || s.titulo}</p>
                <p className="text-[11px] text-slate-500 flex items-center gap-1">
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
      <div
        className="flex-1 min-w-0 flex flex-col relative"
        onDragEnter={alEntrarArrastre}
        onDragOver={alArrastrarEncima}
        onDragLeave={alSalirArrastre}
        onDrop={alSoltarVideos}
      >
        {arrastrandoVideos ? (
          <div className="absolute inset-0 z-30 bg-slate-950/80 backdrop-blur-[2px] border-2 border-dashed border-amber-400/80 rounded-xl m-2 flex flex-col items-center justify-center gap-2 pointer-events-none">
            <Film className="w-8 h-8 text-amber-400" />
            <p className="text-[14px] font-semibold text-white">Suelta uno o varios videos de referencia</p>
            <p className="text-[12px] text-slate-300">Se adjuntarán a tu mensaje · si envías más de uno, se analizarán con subagentes rea-video en paralelo</p>
          </div>
        ) : null}

        <div className="flex items-center gap-2 px-3 py-2.5 border-b border-slate-800">
          <MotorIA modelo={modelo} intensidad={intensidad} onCambiarModelo={onCambiarModelo} onCambiarIntensidad={onCambiarIntensidad} deshabilitado={ocupado} />
          <label className="inline-flex items-center gap-1.5 text-[12px] text-slate-400" title="Si el estilo puede generar planos con Google Flow (gasta tus créditos)">
            Google Flow
            <select
              value={sesion?.googleFlow === undefined ? 'auto' : sesion.googleFlow ? 'si' : 'no'}
              onChange={(e) => elegirGoogleFlow(e.target.value)}
              disabled={ocupado}
              className="bg-slate-900 border border-slate-700 hover:border-slate-500 rounded-lg px-2 py-1.5 text-slate-200 disabled:opacity-50"
            >
              <option value="auto">Decide la IA</option>
              <option value="si">Sí, usarlo</option>
              <option value="no">No usarlo</option>
            </select>
          </label>
          <div className="ml-auto flex items-center gap-1.5">
            <input ref={fileInputRef} type="file" accept=".trama-style,.zip" className="hidden" onChange={onSeleccionarArchivo} />
            <button type="button" onClick={() => fileInputRef.current?.click()} title="Importar un estilo .trama-style"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-700 hover:border-slate-500 hover:bg-slate-800/70 text-[12px] text-slate-200 transition-colors">
              <Upload className="w-3.5 h-3.5 text-amber-400" /> <span className="hidden sm:inline">Importar</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 lg:px-6 py-5 space-y-4">
          {referenciasCargadas.length > 0 ? (
            <div className="rounded-xl bg-emerald-950/20 border border-emerald-900/40 px-4 py-3 space-y-2 text-[12px]">
              <div className="flex flex-wrap items-center gap-3">
                <Film className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-emerald-200">
                    {referenciasCargadas.length === 1
                      ? `Referencia VIDEO.md cargada (${referenciasCargadas[0].nombre || referenciasCargadas[0].hash})`
                      : `${referenciasCargadas.length} referencias VIDEO.md cargadas`}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">El Arquitecto de Estilos abstraerá ritmo, cortes, empaque visual y sonido.</p>
                </div>
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => enviar(
                    referenciasCargadas.length > 1
                      ? 'Analiza todos los VIDEO.md de referencia cargados y genera el borrador completo .trama-style sintetizando su ritmo, formato visual, tipografía y sonido.'
                      : 'Analiza el VIDEO.md de referencia y genera el borrador completo .trama-style abstrayendo su ritmo, formato visual, tipografía y sonido.'
                  )}
                  className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] disabled:opacity-40"
                >
                  {referenciasCargadas.length > 1 ? 'Generar borrador desde referencias' : 'Generar borrador desde referencia'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {referenciasCargadas.map((ref) => (
                  <div key={ref.hash || ref.videoPath} className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-900/70 border border-slate-800 text-[11px] text-slate-300">
                    <span className="truncate max-w-[180px]" title={ref.nombre || ref.hash}>{ref.nombre || ref.hash}</span>
                    {ref.reportHtmlPath ? (
                      <a
                        href={`${SERVER}/api/analisis-video/reporte?outDir=${encodeURIComponent(ref.outDir)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 text-emerald-300 hover:text-emerald-200"
                        title="Abrir report.html"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {!sesion?.mensajes.length && !ocupado ? (
            <div className="max-w-xl mx-auto pt-8 text-center space-y-4">
              <Palette className="w-10 h-10 text-amber-400 mx-auto" />
              <h3 className="text-lg font-semibold">Diseña tu propio estilo audiovisual</h3>
              <p className="text-[13px] text-slate-400">
                Describe el estilo que quieres crear (ritmo, estética, formato, voz) o arrastra uno o varios videos de referencia aquí. Puedes ajustar la intensidad de la IA, convocar al <b>Council</b> si tienes dudas de diseño, verificarlo con las reglas nativas de TRAMA y exportarlo en <code>.trama-style</code>.
              </p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {IDEAS_ESTILO.map((idea) => (
                  <button key={idea} type="button" onClick={() => enviar(idea)}
                    className="px-2.5 py-1 rounded text-[12px] border border-slate-700 text-slate-300 hover:border-amber-400/70 hover:text-white">
                    {idea}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {sesion?.mensajes.map((m) => (
            <div key={m.id} className={m.rol === 'usuario' ? 'flex justify-end' : ''}>
              {m.rol === 'usuario' ? (
                <div className="max-w-xl rounded-panel bg-slate-800 px-3.5 py-2 text-[13px] text-slate-100 whitespace-pre-wrap space-y-1.5">
                  {m.adjuntosVideo && m.adjuntosVideo.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {m.adjuntosVideo.map((v, i) => (
                        <span key={`${v.nombre}-${i}`} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900/80 border border-slate-700 text-[11px] text-amber-300">
                          <Film className="w-3 h-3" /> {v.nombre}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  <div>{m.texto}</div>
                </div>
              ) : (
                <div className={`rounded-2xl border p-4 space-y-3 ${m.error ? 'bg-red-950/30 ' : 'bg-slate-900/70 border-slate-800'}`}>
                  <div className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
                    {m.rol === 'council' ? <><Landmark className="w-3.5 h-3.5 text-amber-400" /> Veredicto del council</> : <><Sparkles className="w-3.5 h-3.5 text-amber-400" /> Arquitecto de Estilos</>}
                    {m.effort ? <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[11px] ">{m.effort}</span> : null}
                  </div>
                  {m.council ? <CouncilVista council={m.council} /> : <FormattedChatMessage text={m.texto} darkMode />}
                  {m.error && m.reintento ? (
                    <button type="button" onClick={() => (m.reintento!.tipo === 'prueba-real' ? probarReal(m.reintento!.texto) : lanzar(m.reintento!.tipo, m.reintento!.texto, true))} disabled={ocupado}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-trama-500 text-[#F4F1EC] text-[12px] font-semibold hover:bg-amber-400 disabled:opacity-40">
                      <RotateCcw className="w-3.5 h-3.5" /> Reintentar
                    </button>
                  ) : null}
                  {m.sugerirCouncil && m.preguntaCouncil ? (
                    <button type="button" onClick={() => convocarCouncil(m.preguntaCouncil)} disabled={ocupado}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 text-slate-200 text-[12px] font-medium hover:border-slate-500 disabled:opacity-40">
                      <Landmark className="w-3.5 h-3.5" /> Llevar al council: «{m.preguntaCouncil}»
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          ))}

          {trabajo ? (
            <div className="rounded-2xl bg-amber-500/5 border border-amber-500/20 p-3.5 space-y-2 text-[13px] text-amber-200">
              {trabajo.tipo === 'referencia' ? (
                <div className="flex items-center gap-2.5">
                  <Loader2 className="w-4 h-4 animate-spin text-amber-400 flex-shrink-0" />
                  <span>{trabajo.mensaje || 'Trabajando…'}</span>
                </div>
              ) : (
                <ActividadIA trabajo={{ ...trabajo, mensaje: trabajo.mensaje || 'Trabajando…' }} />
              )}
              {trabajo.subagentes && trabajo.subagentes.length > 1 ? (
                <div className="pl-6 space-y-1 text-[11px]">
                  {trabajo.subagentes.map((sub) => (
                    <div key={sub.id} className="flex items-center gap-2 text-slate-300">
                      {sub.estado === 'listo' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                      ) : sub.estado === 'error' ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
                      ) : sub.estado === 'analizando' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400 flex-shrink-0" />
                      ) : (
                        <span className="w-3.5 h-3.5 inline-block rounded-full border border-slate-600 flex-shrink-0" />
                      )}
                      <span className="font-mono text-slate-400">{sub.id}</span>
                      <span className="truncate">{sub.nombre}</span>
                      <span className="ml-auto text-slate-500">
                        {sub.estado === 'listo' ? (sub.desdeCache ? 'caché' : 'listo') : sub.estado === 'error' ? 'error' : sub.estado}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          <div ref={finRef} />
        </div>

        {error ? <div className="mx-4 mb-2 px-3 py-1.5 rounded-lg bg-red-500/15 text-[12px] text-red-200">{error}</div> : null}
        {aviso ? <div className="mx-4 mb-2 px-3 py-1.5 rounded-lg bg-emerald-500/15 text-[12px] text-emerald-200">{aviso}</div> : null}

        <div className="p-3 border-t border-slate-800 space-y-2">
          {videosPendientes.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {videosPendientes.map((v) => (
                <span key={v.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[12px] text-slate-200">
                  <Film className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                  <span className="truncate max-w-[180px]" title={v.nombre}>{v.nombre}</span>
                  <span className="text-[10px] text-slate-400">{formatearTamano(v.tamano)}</span>
                  <button
                    type="button"
                    onClick={() => quitarVideoPendiente(v.id)}
                    disabled={ocupado}
                    className="text-slate-400 hover:text-red-300 disabled:opacity-40"
                    title="Quitar video"
                    aria-label={`Quitar ${v.nombre}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
              {videosPendientes.length > 1 ? (
                <span className="text-[11px] text-amber-300/90 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">
                  {videosPendientes.length} subagentes rea-video en paralelo al enviar
                </span>
              ) : null}
            </div>
          ) : null}

          <div className="flex gap-2">
            <textarea
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } }}
              placeholder={videosPendientes.length > 0
                ? 'Escribe qué quieres tomar o combinar de estos videos y pulsa Enviar…'
                : 'Describe el estilo, ritmo, formato, voz o arrastra videos de referencia…'}
              rows={2}
              className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-[13px] text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-400 resize-none"
            />
            <div className="flex flex-col gap-1.5">
              <button type="button" onClick={() => enviar()} disabled={ocupado || (!texto.trim() && videosPendientes.length === 0)}
                className="px-3.5 py-2 rounded-md bg-trama-500 text-[#F4F1EC] font-semibold text-[12px] hover:bg-amber-400 disabled:opacity-40 inline-flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5" /> Enviar
              </button>
              <button type="button" onClick={() => convocarCouncil()} disabled={ocupado || !texto.trim()}
                title="Convocar al Council de 5 asesores para decidir sobre este estilo"
                className="px-3 py-1.5 rounded-md border border-slate-700 text-slate-300 font-medium text-[12px] hover:border-slate-500 disabled:opacity-40 inline-flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5" /> Council
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <input ref={videoInputRef} type="file" multiple accept="video/*,.mp4,.mov,.webm,.mkv,.m4v,.avi" className="hidden" onChange={onSeleccionarVideoReferencia} />
            {reaVideoEstado.listo ? (
              <button type="button" onClick={() => videoInputRef.current?.click()} disabled={ocupado} title="Adjuntar uno o varios videos de referencia (se analizan al enviar)"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-700 hover:border-amber-400/70 hover:bg-slate-800/70 text-[12px] text-slate-300 disabled:opacity-40 transition-colors">
                <Film className="w-3.5 h-3.5 text-amber-400" /> Adjuntar videos de referencia
              </button>
            ) : (
              <>
                <button type="button" onClick={instalarReaVideo} disabled={reaVideoEstado.instalando} title="Instala rea-video (~420 MB) para analizar videos de referencia"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border-dashed hover:bg-slate-800 text-[12px] text-slate-300 disabled:opacity-60 transition-colors flex-shrink-0">
                  {reaVideoEstado.instalando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
                  {reaVideoEstado.instalando ? 'Instalando rea-video…' : 'Activar análisis de video'}
                </button>
                <span className="text-[11px] text-slate-500 truncate" title={reaVideoEstado.detalle}>
                  {reaVideoEstado.instalando ? reaVideoEstado.detalle : '~420 MB · para usar videos como referencia'}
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
            className={`flex-1 py-2.5 text-[13px] border-b-2 ${panelTab === 'borrador' ? 'border-amber-400 text-slate-100 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-300'}`}>
            Borrador
          </button>
          <button type="button" onClick={() => setPanelTab('guardados')}
            className={`flex-1 py-2.5 text-[13px] border-b-2 ${panelTab === 'guardados' ? 'border-amber-400 text-slate-100 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-300'}`}>
            Mis estilos ({estilos.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {panelTab === 'borrador' ? (
            borrador ? (
              <>
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-[13px] font-semibold text-white truncate">{borrador.manifest.nombre}</h4>
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[11px] text-amber-300 font-semibold">{borrador.manifest.motorBase}</span>
                  </div>
                  <p className="text-[12px] text-slate-400">{borrador.manifest.descripcion}</p>
                  <p className="text-[11px] text-slate-500 font-mono">id: {borrador.manifest.id}</p>
                  <div className="pt-1 flex items-center gap-1.5 text-[11px]">
                    {borrador.manifest.containsCode ? (
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <FileCode2 className="w-3 h-3" /> Incluye código propio
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 ">
                        <CheckCircle2 className="w-3 h-3" /> Declarativo seguro
                      </span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h5 className="text-[11px] font-semibold text-slate-400">Fases activas ({borrador.manifest.etapas.length})</h5>
                    <span className="text-[10px] text-slate-500">Etapas custom desactivadas</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {borrador.manifest.etapas.map((et, i) => (
                      <span key={`${et.fase}-${i}`} className="px-2 py-0.5 rounded bg-slate-800/80 border border-slate-700/70 text-[11px] text-slate-300">
                        {et.nombre}
                      </span>
                    ))}
                  </div>
                </div>

                {borrador.capacidades ? <PanelInterfazEstudio cap={borrador.capacidades} /> : null}
                {borrador.planificacion ? <PanelPlanificacionEscenas plan={borrador.planificacion} /> : null}

                {borrador.archivos?.length ? (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-1.5">
                    <h5 className="text-[11px] font-semibold text-slate-400">Paquete ({borrador.archivos.length} archivos)</h5>
                    <ArbolPaquete archivos={borrador.archivos} />
                  </div>
                ) : null}

                {borrador.verificacion ? (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <h5 className="text-[11px] font-semibold text-slate-400">Verificador nativo TRAMA</h5>
                      <span className={`text-[11px] font-bold ${borrador.verificacion.valido ? 'text-emerald-400' : 'text-red-400'}`}>
                        {borrador.verificacion.valido ? 'APROBADO' : 'REVISAR'}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {borrador.verificacion.checks.map((c, i) => (
                        <div key={i} className="flex items-start gap-1.5 text-[11px]">
                          {c.ok ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 flex-shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 text-red-400 mt-0.5 flex-shrink-0" />}
                          <div>
                            <p className="text-slate-200 font-medium">{c.nombre}</p>
                            <p className="text-slate-500 text-[11px]">{c.detalle}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-1.5">
                  <button type="button" onClick={() => setResumen({ ...borrador, guardado: false })}
                    className="py-1.5 rounded-md border border-slate-700 hover:border-amber-400/70 text-[12px] text-slate-200">
                    Ver plan del estilo
                  </button>
                  <button type="button" onClick={ejecutarPruebaVisual} disabled={probandoVisual}
                    className="py-1.5 rounded-md border border-slate-700 hover:border-sky-400/70 text-[12px] text-slate-200 inline-flex items-center justify-center gap-1 disabled:opacity-40">
                    {probandoVisual ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-sky-400" />}
                    Prueba visual
                  </button>
                </div>
                {pruebaVisual ? (
                  <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2 space-y-1.5">
                    <img
                      src={`data:image/svg+xml;utf8,${encodeURIComponent(pruebaVisual.svg)}`}
                      alt="Prueba visual del estilo"
                      className="w-full rounded border border-slate-800"
                    />
                    <p className="text-[11px] font-mono text-slate-400">{pruebaVisual.resumen}</p>
                    {pruebaVisual.alertas.map((a, i) => (
                      <p key={i} className="text-[11px] text-amber-300">{a}</p>
                    ))}
                  </div>
                ) : null}
                <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2 space-y-2">
                  <p className="text-[11px] text-slate-400">
                    Prueba real: la IA produce un video corto con este borrador, un crítico lo mira cuadro por cuadro y, si lo reprueba, el estilo se corrige y se vuelve a probar.
                  </p>
                  <input value={encargoPrueba} onChange={(e) => setEncargoPrueba(e.target.value)} disabled={ocupado}
                    placeholder="Encargo de prueba (opcional): de qué trata el video"
                    className="w-full px-2 py-1.5 rounded-md bg-slate-950 border border-slate-800 text-[12px] text-slate-200 placeholder:text-slate-600" />
                  <button type="button" onClick={() => probarReal()} disabled={ocupado}
                    className="w-full py-1.5 rounded-md border border-slate-700 hover:border-emerald-400/70 text-[12px] text-slate-200 inline-flex items-center justify-center gap-1.5 disabled:opacity-40">
                    {trabajo?.tipo === 'prueba-real' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Clapperboard className="w-3.5 h-3.5 text-emerald-400" />}
                    {trabajo?.tipo === 'prueba-real' ? (trabajo.mensaje || 'Probando…') : 'Prueba real con crítico'}
                  </button>
                  {sesion?.pruebaReal ? <PanelPruebaReal prueba={sesion.pruebaReal} /> : null}
                </div>
                <button type="button" onClick={() => publicarEstilo(false)} disabled={guardando || !borrador.verificacion?.valido}
                  className="w-full py-2 rounded-md bg-trama-500 text-[#F4F1EC] font-semibold text-[12px] hover:bg-amber-400 disabled:opacity-40 inline-flex items-center justify-center gap-1.5">
                  {guardando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Guardar en Mis estilos
                </button>
                {publicarBloqueado ? (
                  <div className="rounded-md border border-amber-500/40 bg-amber-950/30 p-2 space-y-1.5">
                    <p className="text-[11px] text-amber-200">{publicarBloqueado}</p>
                    <button type="button" onClick={() => publicarEstilo(true)} disabled={guardando}
                      className="text-[11px] text-amber-300 underline underline-offset-2 disabled:opacity-40">
                      Publicar sin aprobar
                    </button>
                  </div>
                ) : null}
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
                      <p className="text-[13px] font-bold text-white truncate">{est.nombre}
                        {est.activo === false ? <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-semibold text-slate-400">Inactivo</span> : null}
                      </p>
                      <p className="text-[11px] text-slate-400 line-clamp-2">{est.descripcion}</p>
                      <p className="text-[11px] text-slate-500 mt-1">{est.motorBase} · {est.containsCode ? 'Con código' : 'Declarativo'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => verPlanGuardado(est.id)}
                      className="flex-1 py-1 px-2 rounded-lg border border-slate-700 hover:border-amber-400/70 text-[11px] text-slate-200">
                      Ver plan del estilo
                    </button>
                    <button type="button" onClick={() => cambiarActivo(est.id, est.activo === false)}
                      className="py-1 px-2 rounded-lg border border-slate-700 hover:border-amber-400/70 text-[11px] text-slate-200">
                      {est.activo === false ? 'Activar' : 'Desactivar'}
                    </button>
                    <button type="button" onClick={() => mejorarEstilo(est.id)}
                      className="flex-1 py-1 px-2 rounded-lg border border-slate-700 hover:border-emerald-400/70 text-[11px] text-slate-200 inline-flex items-center justify-center gap-1">
                      <Clapperboard className="w-3 h-3 text-emerald-400" /> Probar y mejorar
                    </button>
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

      {resumen ? (
        <ResumenEstiloModal datos={resumen} onCerrar={() => setResumen(null)} onEstilos={(lista) => setEstilos(lista)} />
      ) : null}

      {/* Modal de importación segura .trama-style */}
      {importModal ? (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4">
            <h3 className="text-[14px] font-semibold text-white">Importar paquete de estilo</h3>
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 space-y-1 text-[12px]">
              <p className="font-bold text-amber-300">{importModal.info.manifest.nombre}</p>
              <p className="text-slate-400">{importModal.info.manifest.descripcion}</p>
              <p className="text-[11px] text-slate-500">Archivo: {importModal.nombreArchivo} · Motor base: {importModal.info.manifest.motorBase}</p>
              <p className="text-[11px] text-slate-500">Archivos: {importModal.info.archivos.join(', ')}</p>
            </div>
            {importModal.info.containsCode ? (
              <div className="rounded-lg bg-slate-900 p-3 space-y-2 text-[12px] text-slate-200">
                <div className="flex items-center gap-2 font-bold text-amber-300">
                  <ShieldAlert className="w-4 h-4 flex-shrink-0" /> Este paquete incluye código o plantillas ejecutables
                </div>
                <p className="text-[12px] text-amber-200/90">Impórtalo únicamente si confías en quien creó este archivo <code>.trama-style</code>.</p>
                <label className="flex items-center gap-2 text-[12px] cursor-pointer">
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
                className="px-3.5 py-1.5 rounded-md bg-trama-500 text-[#F4F1EC] font-semibold text-[12px] hover:bg-amber-400 disabled:opacity-40">
                Importar estilo
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

const SEVERIDAD_COLOR: Record<FalloCritico['severidad'], string> = { grave: 'text-red-300', media: 'text-amber-300', leve: 'text-slate-400' };

const PanelPruebaReal: React.FC<{ prueba: PruebaReal }> = ({ prueba }) => (
  <div className="space-y-1.5">
    <p className={`text-[12px] font-semibold ${prueba.aprobado ? 'text-emerald-300' : 'text-red-300'}`}>
      {prueba.aprobado ? 'Aprobada' : 'Reprobada'} · ronda {prueba.ronda} · {prueba.puntaje}/10
      {prueba.rondas?.length > 1 ? <span className="text-slate-500 font-normal"> ({prueba.rondas.map((r) => `${r.puntaje}`).join(' → ')})</span> : null}
    </p>
    {prueba.resumen ? <p className="text-[11px] text-slate-400">{prueba.resumen}</p> : null}
    {prueba.video ? <video src={archivoUrl(prueba.video)} controls className="w-full rounded border border-slate-800 max-h-72 bg-black" /> : null}
    {prueba.hoja ? <img src={archivoUrl(prueba.hoja)} alt="Hoja de contacto de la prueba" className="w-full rounded border border-slate-800" /> : null}
    {prueba.fallos?.map((f, i) => (
      <p key={i} className="text-[11px] text-slate-300">
        <span className={`font-semibold ${SEVERIDAD_COLOR[f.severidad] || ''}`}>{f.severidad}</span> · [{f.criterio}]
        {typeof f.t === 'number' ? ` ${Math.round(f.t * 10) / 10} s` : ''}: {f.problema}
      </p>
    ))}
  </div>
);
