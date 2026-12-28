// Laboratorio: chat para evaluar y mejorar lo que ya publicas (voz, gancho, ritmo, personaje…) con tus métricas.
// No genera videos: opina con razones, propone demos (voz, imagen, video de muestra) que se guardan en el vault,
// convoca un council de 5 asesores para las dudas grandes y guarda lo que decidan en el grafo de conocimiento,
// de donde lo leen los próximos videos.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlaskConical, Plus, Send, Loader2, Trash2, Landmark, Mic, Image as ImageIcon, Film, Star, Paperclip, X,
  BookmarkCheck, ChevronDown, ChevronRight, Sparkles, Orbit, Undo2, FileText, Check, Cpu, RotateCcw, RefreshCw, BarChart3,
} from 'lucide-react';
import { ActividadIA, type EntradaActividad } from './ActividadIA';
import { FormattedChatMessage } from '../FormattedChatMessage';
import { BarraYouTube } from '../YouTubePanel';
import { FEATURE_FLAGS } from '../../featureFlags';
import { MotorIA, useModelosCuenta, type Intensidad } from './MotorIA';
import { TallerEstilos } from './TallerEstilos';
import { pedirCreador } from '../AsistenteCuentaTikTok';
import { SelectorCuentaTikTok } from '../produccion/SelectorCuentaTikTok';
import type { CreadorCuenta } from '../../types';

const SERVER = 'http://localhost:4949';
const API = `${SERVER}/api/laboratorio`;
const archivoUrl = (ruta: string) => `${SERVER}/api/workspace/file?path=${encodeURIComponent(ruta)}`;

type TipoDemo = 'voz' | 'imagen' | 'video';
interface Demo { tipo: TipoDemo; titulo: string; texto?: string; voz?: string; proveedor?: string; estilo?: string; velocidad?: number; prompt?: string; personaje?: string; aspecto?: string; escenas?: { prompt: string }[] }
interface Decision { titulo: string; regla: string; porque?: string; ambito: string; estilos?: string[]; evidencia?: string[] }
interface DecisionGuardada extends Decision { archivo: string; ruta: string; estado: 'vigente' | 'retirada'; fecha: string; actualizado: string }
interface Asesor { id: string; nombre: string; texto: string }
interface Veredicto { coinciden?: string; chocan?: string; puntos_ciegos?: string; recomendacion?: string; primer_paso?: string; posturas?: Record<string, string> }
interface Mensaje {
  id: string; rol: 'usuario' | 'ia' | 'council'; texto: string; fecha: string; confianza?: string;
  demos?: Demo[]; demosGeneradas?: Record<string, string>; sugerirCouncil?: boolean; preguntaCouncil?: string;
  decision?: Decision | null; vaultIds?: string[]; modelo?: string;
  error?: boolean; reintento?: { tipo: 'mensaje' | 'council'; texto: string };
  council?: { asesores: Asesor[]; revisiones: string[]; mapaAnonimo: { letra: string; nombre: string }[]; fallidos?: string[]; veredicto: Veredicto; vaultId?: string };
}
interface Trabajo { tipo: 'mensaje' | 'council'; fase: string; mensaje?: string; listos: string[]; modelo?: string; desde: string; actividad?: EntradaActividad[] }
interface Conversacion { id: string; titulo: string; creada: string; actualizada: string; mensajes: Mensaje[]; trabajo?: Trabajo | null; demosEnCurso?: string[] }
interface ResumenConv { id: string; titulo: string; actualizada: string; mensajes: number; trabajando?: boolean }
interface ItemVault { id: string; tipo: TipoDemo | 'council'; titulo: string; descripcion?: string; archivo: string; creado: string; favorito?: boolean; parametros?: Record<string, any>; analisis?: string; resumen?: string; conversacionId?: string; demo?: Demo }

const IDEAS = [
  '¿La voz de Bity sirve para hacerse viral o suena mal?',
  '¿Por qué mis últimos videos no pasan de mi mediana de vistas?',
  '¿Mis ganchos de los primeros 2 segundos están funcionando?',
  '¿Debería cambiar el diseño de mi personaje?'
];

const AMBITOS: Record<string, string> = {
  voz: 'Voz y locución', guion: 'Guion y gancho', visual: 'Diseño visual', personaje: 'Personaje',
  edicion: 'Edición y ritmo', audio: 'Música y sonido', formato: 'Formato y duración', publicacion: 'Publicación'
};
const POSTURA: Record<string, string> = { a_favor: 'text-emerald-300', en_contra: 'text-red-300', matiza: 'text-slate-300' };
const ICONO: Record<string, React.ComponentType<{ className?: string }>> = { voz: Mic, imagen: ImageIcon, video: Film, council: Landmark };

export async function pedir<T = any>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) throw new Error(data.error || `Error ${res.status}`);
  return data;
}

/** Requests of one TikTok account, so a change of the active account elsewhere never mixes its evaluations. */
const pedirDeCuenta = (cuentaId: string) => <T = any,>(url: string, init?: RequestInit) =>
  pedir<T>(cuentaId ? `${url}?creadorCuentaId=${encodeURIComponent(cuentaId)}` : url, init);

interface EstadoTikTok {
  conectado: boolean; handle: string; metodo: string | null; ultimaSincronizacion: string | null; totalVideos: number;
  analytics: { actualizadoEn: string; videos: number; paneles: string[] } | null; conectandoStudio: boolean;
  sync: { activo: boolean; fase: string; error: string; aviso: string; terminado: string | null };
}
const hace = (iso?: string | null) => {
  if (!iso) return 'nunca';
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return min < 1 ? 'ahora' : min < 60 ? `hace ${min} min` : min < 1440 ? `hace ${Math.round(min / 60)} h` : `hace ${Math.round(min / 1440)} d`;
};

/** Métricas de TikTok que ve el Laboratorio: sincroniza como el Modo Creador y lee TikTok Studio Analytics. */
function BarraTikTok({ cuentaId, respondiendo }: { cuentaId: string; respondiendo: boolean }) {
  const pedir = useMemo(() => pedirDeCuenta(cuentaId), [cuentaId]);
  const [t, setT] = useState<EstadoTikTok | null>(null);
  const [aviso, setAviso] = useState('');
  const cargar = useCallback(async () => {
    try { const r = await pedir<{ tiktok: EstadoTikTok }>(`${API}/tiktok`); setT(r.tiktok); return r.tiktok; } catch { return null; }
  }, [pedir]);
  const sincronizar = useCallback(async () => {
    try { const r = await pedir<{ tiktok: EstadoTikTok }>(`${API}/tiktok/sincronizar`, { method: 'POST', body: '{}' }); setT({ ...r.tiktok, sync: { ...r.tiktok.sync, activo: true } }); }
    catch (e: any) { setAviso(e.message); }
  }, [pedir]);
  const conectarStudio = async () => {
    try { const r = await pedir<{ tiktok: EstadoTikTok; mensaje: string }>(`${API}/tiktok/conectar-studio`, { method: 'POST', body: '{}' }); setT({ ...r.tiktok, conectandoStudio: true }); setAviso(r.mensaje); }
    catch (e: any) { setAviso(e.message); }
  };
  // Al abrir: si los datos tienen más de 6 h, se refrescan solos en segundo plano.
  useEffect(() => {
    cargar().then((x) => {
      if (x?.conectado && !x.sync.activo && (!x.ultimaSincronizacion || Date.now() - new Date(x.ultimaSincronizacion).getTime() > 6 * 3600e3)) sincronizar();
    });
    const onCreadorUpdated = () => { void cargar(); };
    window.addEventListener('trama_creador_updated', onCreadorUpdated);
    return () => window.removeEventListener('trama_creador_updated', onCreadorUpdated);
  }, [cargar, sincronizar]);
  // Asking a question may read TikTok again: show it when it starts and when the answer arrives.
  useEffect(() => { void cargar(); }, [respondiendo, cargar]);
  const trabajando = Boolean(t?.sync.activo || t?.conectandoStudio);
  useEffect(() => {
    if (!trabajando) return;
    const id = window.setInterval(async () => { const x = await cargar(); if (x && !x.sync.activo && !x.conectandoStudio) setAviso(''); }, 2000);
    return () => window.clearInterval(id);
  }, [trabajando, cargar]);
  if (!t) return null;
  const nota = t.sync.error || t.sync.aviso || aviso;
  return (
    <div className="flex items-center gap-1.5 min-w-0 text-[11px]">
      <span className="text-slate-400 truncate" title={`Métricas públicas: ${t.totalVideos} videos (${t.metodo || 'sin método'}). Analytics: ${t.analytics ? `${t.analytics.videos} videos, ${hace(t.analytics.actualizadoEn)}` : 'sin leer'}`}>
        <span className="font-bold text-slate-200">TikTok</span> {t.conectado ? `${t.handle} · ${t.totalVideos} videos · ${hace(t.ultimaSincronizacion)}` : 'sin conectar'}
        {t.analytics ? <span className="text-emerald-300"> · Analytics ✓</span> : null}
      </span>
      <button type="button" onClick={sincronizar} disabled={trabajando} title="Sincronizar videos y TikTok Studio Analytics"
        className="flex items-center gap-1 px-2 py-1 rounded-md border border-slate-700 text-slate-300 hover:border-amber-400/70 disabled:opacity-50 flex-shrink-0">
        <RefreshCw className={`w-3 h-3 ${t.sync.activo ? 'animate-spin' : ''}`} /> {t.sync.activo ? (t.sync.fase || 'Sincronizando…') : 'Sincronizar'}
      </button>
      {!t.analytics || t.conectandoStudio || t.sync.aviso?.includes('Conectar TikTok Studio') ? (
        <button type="button" onClick={conectarStudio} disabled={trabajando} title="Abre Chrome para iniciar sesión en TikTok Studio una vez; luego Analytics se lee solo"
          className="flex items-center gap-1 px-2 py-1 rounded-md border border-slate-700 text-slate-200 hover:border-slate-500 disabled:opacity-50 flex-shrink-0">
          {t.conectandoStudio ? <Loader2 className="w-3 h-3 animate-spin" /> : <BarChart3 className="w-3 h-3" />} {t.conectandoStudio ? 'Esperando tu inicio de sesión…' : 'Conectar TikTok Studio'}
        </button>
      ) : null}
      {nota ? <span className={`truncate max-w-[280px] ${t.sync.error ? 'text-red-300' : 'text-amber-200/80'}`} title={nota}>{nota}</span> : null}
    </div>
  );
}

/** Reproduce o muestra un elemento del vault. */
function Medio({ item, compacto = false }: { item: ItemVault; compacto?: boolean }) {
  if (item.tipo === 'voz') return <audio controls src={archivoUrl(item.archivo)} className="w-full h-9" />;
  if (item.tipo === 'imagen') return <img src={archivoUrl(item.archivo)} alt={item.titulo} className={`w-full rounded-lg object-cover ${compacto ? 'max-h-40' : 'max-h-80'}`} />;
  if (item.tipo === 'video') return <video controls src={archivoUrl(item.archivo)} className={`rounded-lg bg-black ${compacto ? 'max-h-56' : 'max-h-96'} mx-auto`} />;
  return null;
}

function DemoCard({ demo, item, generando, onGenerar }: { demo: Demo; item?: ItemVault; generando: boolean; onGenerar: () => void }) {
  const Icono = ICONO[demo.tipo] || Sparkles;
  return (
    <div className="rounded-lg bg-slate-900/70 p-3 space-y-2">
      <div className="flex items-start gap-2">
        <Icono className="w-3.5 h-3.5 text-amber-400 mt-0.5 flex-shrink-0" />
        <div className="min-w-0">
          <p className="text-[12px] font-bold text-slate-100 leading-snug">{demo.titulo}</p>
          <p className="text-[11px] text-slate-500 truncate">{demo.tipo}{demo.voz ? ` · ${demo.voz}` : ''}{demo.personaje ? ` · ${demo.personaje}` : ''}</p>
        </div>
      </div>
      {demo.texto ? <p className="text-[12px] text-slate-400 italic">«{demo.texto}»</p> : null}
      {demo.prompt && demo.tipo === 'imagen' ? <p className="text-[12px] text-slate-400">{demo.prompt}</p> : null}
      {demo.escenas?.length ? <p className="text-[11px] text-slate-500">{demo.escenas.length} escena(s): {demo.escenas.map((e) => e.prompt).join(' / ').slice(0, 180)}</p> : null}
      {item ? <Medio item={item} compacto /> : (
        <button type="button" onClick={onGenerar} disabled={generando}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 text-slate-100 text-[12px] font-medium disabled:opacity-50 hover:border-slate-500 hover:bg-slate-800">
          {generando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          {generando ? 'Generando y guardando en el vault…' : 'Generar demo'}
        </button>
      )}
    </div>
  );
}

function DecisionCard({ propuesta, onGuardar, guardada }: { propuesta: Decision; onGuardar: (d: Decision) => Promise<void>; guardada: boolean }) {
  const [d, setD] = useState<Decision>(propuesta);
  const [estado, setEstado] = useState<'idle' | 'guardando' | 'ok' | string>(guardada ? 'ok' : 'idle');
  const guardar = async () => {
    setEstado('guardando');
    try { await onGuardar(d); setEstado('ok'); } catch (e: any) { setEstado(e.message); }
  };
  return (
    <div className="border-t border-light-border-subtle dark:border-slate-700/80 pt-3 space-y-2">
      <div className="flex items-center gap-1.5 text-[12px] font-medium text-slate-400"><BookmarkCheck className="w-3.5 h-3.5" /> Conclusión para el grafo</div>
      <input value={d.titulo} onChange={(e) => setD({ ...d, titulo: e.target.value })} disabled={estado === 'ok'}
        className="w-full bg-transparent text-[13px] font-bold text-slate-100 border-b border-slate-700 focus:outline-none focus:border-amber-400 pb-1" />
      <textarea value={d.regla} onChange={(e) => setD({ ...d, regla: e.target.value })} disabled={estado === 'ok'} rows={2}
        className="w-full bg-slate-900/70 rounded-lg border border-slate-700 p-2 text-[12px] text-slate-200 focus:outline-none focus:border-amber-400 resize-none" />
      {d.porque ? <p className="text-[11px] text-slate-400">Por qué: {d.porque}</p> : null}
      <div className="flex items-center gap-2 flex-wrap">
        <select value={d.ambito} onChange={(e) => setD({ ...d, ambito: e.target.value })} disabled={estado === 'ok'}
          className="bg-slate-900 border border-slate-700 rounded-md text-[11px] text-slate-200 px-2 py-1">
          {Object.entries(AMBITOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <span className="text-[11px] text-slate-500">{d.estilos?.length ? `Solo en: ${d.estilos.join(', ')}` : 'Aplica a todos los estilos'}</span>
        {estado === 'ok' ? (
          <span className="ml-auto flex items-center gap-1 text-[12px] text-slate-400"><Check className="w-3.5 h-3.5 text-emerald-400" /> Guardada en el grafo</span>
        ) : (
          <button type="button" onClick={guardar} disabled={estado === 'guardando' || !d.titulo.trim() || !d.regla.trim()}
            className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-trama-500 text-[#F4F1EC] text-[12px] font-semibold hover:bg-amber-400 disabled:opacity-50">
            {estado === 'guardando' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookmarkCheck className="w-3.5 h-3.5" />} Guardar decisión
          </button>
        )}
      </div>
      {estado !== 'idle' && estado !== 'ok' && estado !== 'guardando' ? <p className="text-[11px] text-red-300">{estado}</p> : null}
    </div>
  );
}

export function CouncilVista({ council }: { council: NonNullable<Mensaje['council']> }) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const v = council.veredicto || {};
  const bloque = (titulo: string, texto?: string, color = 'text-slate-300') => texto ? (
    <div><h4 className={`text-[13px] font-semibold mb-1 ${color}`}>{titulo}</h4><FormattedChatMessage text={texto} darkMode /></div>
  ) : null;
  return (
    <div className="space-y-3">
      <p className="text-[12px] text-slate-500">
        {council.asesores.map((a, i) => (
          <span key={a.id}>{i ? ' · ' : ''}{a.nombre}{v.posturas?.[a.id] ? <span className={POSTURA[v.posturas[a.id]] || ''}> ({v.posturas[a.id].replace('_', ' ')})</span> : null}</span>
        ))}
      </p>
      {bloque('La recomendación', v.recomendacion, 'text-slate-100')}
      {v.primer_paso ? <p className="text-[13px] text-slate-200"><b className="text-slate-100">Primer paso:</b> {v.primer_paso}</p> : null}
      {bloque('Dónde coinciden', v.coinciden)}
      {bloque('Dónde chocan', v.chocan)}
      {bloque('Puntos ciegos que salieron en la revisión', v.puntos_ciegos)}
      <div className="border-y border-light-border-subtle dark:border-slate-800 divide-y divide-light-border-subtle dark:divide-slate-800">
        {council.asesores.map((a) => (
          <div key={a.id}>
            <button type="button" onClick={() => setAbierto(abierto === a.id ? null : a.id)} className="w-full flex items-center gap-1.5 px-1 py-2 text-[12px] text-slate-300 hover:text-white">
              {abierto === a.id ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />} {a.nombre}
            </button>
            {abierto === a.id ? <div className="px-3 pb-3 text-[12px]"><FormattedChatMessage text={a.texto} darkMode /></div> : null}
          </div>
        ))}
        {council.revisiones?.length ? (
          <div>
            <button type="button" onClick={() => setAbierto(abierto === 'rev' ? null : 'rev')} className="w-full flex items-center gap-1.5 px-1 py-2 text-[12px] text-slate-300 hover:text-white">
              {abierto === 'rev' ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />} Revisión por pares ({council.revisiones.length})
            </button>
            {abierto === 'rev' ? (
              <div className="px-3 pb-3 space-y-2 text-[12px]">
                <p className="text-[11px] text-slate-500">Anónimas: {council.mapaAnonimo.map((m) => `${m.letra} = ${m.nombre}`).join(' · ')}</p>
                {council.revisiones.map((r, i) => <FormattedChatMessage key={i} text={r} darkMode />)}
              </div>
            ) : null}
          </div>
        ) : null}
        {council.fallidos?.length ? <p className="text-[11px] text-slate-500">No respondieron: {council.fallidos.join(' · ')}</p> : null}
      </div>
    </div>
  );
}

type VistaLab = 'evaluacion' | 'estilos';
interface PropsLaboratorio {
  selectedModel?: string;
  onOpenMemoria?: () => void;
  initialTab?: VistaLab;
  initialSessionId?: string | null;
}

/** Evaluates one TikTok account at a time: each one has its own evaluations, demos, metrics and decisions. */
export const Laboratorio: React.FC<PropsLaboratorio> = ({ initialTab = 'evaluacion', ...props }) => {
  const [labTab, setLabTab] = useState<VistaLab>(initialTab);
  useEffect(() => { setLabTab(initialTab); }, [initialTab]);
  const [cuentas, setCuentas] = useState<CreadorCuenta[]>([]);
  const [cuentaId, setCuentaId] = useState<string | null>(null);
  useEffect(() => {
    let vigente = true;
    const cargar = () => pedirCreador('/config').then((d) => {
      if (!vigente) return;
      setCuentas(d.cuentas);
      setCuentaId((id) => (d.cuentas.some((c: CreadorCuenta) => c.id === id) ? id : d.cuentaId));
    }).catch(() => { if (vigente) setCuentaId((id) => id ?? ''); });
    void cargar();
    window.addEventListener('trama_creador_updated', cargar);
    return () => { vigente = false; window.removeEventListener('trama_creador_updated', cargar); };
  }, []);
  // As in a video: the chosen account is also the one the rest of the studio starts with.
  const elegirCuenta = (id: string) => {
    setCuentaId(id);
    pedirCreador('/cuentas/activar', { method: 'POST', body: { id } })
      .then((d) => window.dispatchEvent(new CustomEvent('trama_creador_updated', { detail: d })))
      .catch(() => {});
  };
  if (cuentaId === null) return <div className="flex-1 bg-light-surface dark:bg-dark-base" />;
  return <LaboratorioDeCuenta key={cuentaId} {...props} labTab={labTab} setLabTab={setLabTab} cuentas={cuentas} cuentaId={cuentaId} onElegirCuenta={elegirCuenta} />;
};

const LaboratorioDeCuenta: React.FC<Omit<PropsLaboratorio, 'initialTab'> & {
  labTab: VistaLab;
  setLabTab: (v: VistaLab) => void;
  cuentas: CreadorCuenta[];
  cuentaId: string;
  onElegirCuenta: (id: string) => void;
}> = ({ selectedModel, onOpenMemoria, initialSessionId = null, labTab, setLabTab, cuentas, cuentaId, onElegirCuenta }) => {
  const pedir = useMemo(() => pedirDeCuenta(cuentaId), [cuentaId]);
  const handle = cuentas.find((c) => c.id === cuentaId)?.handle || '';
  const [convs, setConvs] = useState<ResumenConv[]>([]);
  const [conv, setConv] = useState<Conversacion | null>(null);
  const [vault, setVault] = useState<ItemVault[]>([]);
  const [decisiones, setDecisiones] = useState<DecisionGuardada[]>([]);
  const [panel, setPanel] = useState<'vault' | 'decisiones'>('vault');
  const [filtro, setFiltro] = useState<'todo' | ItemVault['tipo'] | 'favoritos'>('todo');
  const [texto, setTexto] = useState('');
  const [adjuntos, setAdjuntos] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [modelo, setModelo] = useState(() => { try { return localStorage.getItem('trama_lab_model') || selectedModel || ''; } catch { return selectedModel || ''; } });
  const cambiarModelo = (m: string) => { setModelo(m); try { localStorage.setItem('trama_lab_model', m); } catch {} };
  const [intensidad, setIntensidad] = useState<Intensidad>(() => { try { return localStorage.getItem('trama_lab_effort') || ''; } catch { return ''; } });
  const cambiarIntensidad = (e: Intensidad) => { setIntensidad(e); try { localStorage.setItem('trama_lab_effort', e); } catch {} };
  // Como en el chat: el modelo y su nivel salen de lo que la cuenta tiene hoy y de lo que soporta ese modelo.
  const { todos: modelosCuenta } = useModelosCuenta();
  useEffect(() => {
    if (!modelosCuenta.length) return;
    const actual = modelosCuenta.find((m) => m.id === modelo);
    const elegido = actual || modelosCuenta.find((m) => m.isDefault) || modelosCuenta[0];
    if (!actual) cambiarModelo(elegido.id);
    if (!elegido.efforts.some((n) => n.id === intensidad)) {
      const porDefecto = elegido.defaultEffort || (elegido.efforts.some((n) => n.id === 'medium') ? 'medium' : elegido.efforts[0]?.id) || '';
      if (porDefecto !== intensidad) cambiarIntensidad(porDefecto);
    }
  }, [modelosCuenta, modelo, intensidad]);
  const [generando, setGenerando] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const [transcript, setTranscript] = useState<string | null>(null);
  const [panelAbierto, setPanelAbierto] = useState(false);
  const finRef = useRef<HTMLDivElement>(null);

  const cargarListas = useCallback(async () => {
    const [c, v, d] = await Promise.all([
      pedir<{ conversaciones: ResumenConv[] }>(`${API}/conversaciones`).catch(() => ({ conversaciones: [] })),
      pedir<{ items: ItemVault[] }>(`${API}/vault`).catch(() => ({ items: [] })),
      pedir<{ decisiones: DecisionGuardada[] }>(`${API}/decisiones`).catch(() => ({ decisiones: [] }))
    ]);
    setConvs(c.conversaciones); setVault(v.items); setDecisiones(d.decisiones);
    return c.conversaciones;
  }, [pedir]);

  const abrir = useCallback(async (id: string) => {
    try { setConv((await pedir<{ conversacion: Conversacion }>(`${API}/conversaciones/${id}`)).conversacion); setError(''); }
    catch (e: any) { setError(e.message); }
  }, [pedir]);

  useEffect(() => { cargarListas().then((lista) => { if (lista[0]) abrir(lista[0].id); }); }, [cargarListas, abrir]);
  const trabajo = conv?.trabajo || null;
  const demosServidor = conv?.demosEnCurso?.length || 0;
  useEffect(() => {
    if (!conv?.id || (!trabajo && !demosServidor)) return;
    const id = conv.id;
    const t = window.setInterval(async () => {
      try {
        const { conversacion } = await pedir<{ conversacion: Conversacion }>(`${API}/conversaciones/${id}`);
        setConv((c) => (c?.id === id ? conversacion : c));
        if (!conversacion.trabajo && !conversacion.demosEnCurso?.length) cargarListas();
      } catch {}
    }, trabajo ? 800 : 1500);
    return () => window.clearInterval(t);
  }, [conv?.id, Boolean(trabajo), demosServidor, cargarListas]);
  useEffect(() => { finRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [conv?.mensajes.length, trabajo?.fase, trabajo?.listos.length, trabajo?.actividad?.length]);

  const nueva = async () => {
    const { conversacion } = await pedir<{ conversacion: Conversacion }>(`${API}/conversaciones`, { method: 'POST', body: '{}' });
    setConv(conversacion); setAdjuntos([]); cargarListas();
  };

  const asegurarConv = async () => conv || (await pedir<{ conversacion: Conversacion }>(`${API}/conversaciones`, { method: 'POST', body: '{}' })).conversacion;

  const lanzar = async (tipo: 'mensaje' | 'council', mensaje: string, reintento = false) => {
    if (!mensaje || enviando || trabajo) return;
    setError(''); setEnviando(true);
    if (!reintento) setTexto('');
    try {
      const actual = await asegurarConv();
      if (tipo === 'mensaje' && !reintento) {
        setConv({ ...actual, mensajes: [...actual.mensajes, { id: 'tmp', rol: 'usuario', texto: mensaje, fecha: new Date().toISOString(), vaultIds: adjuntos }], trabajo: { tipo, fase: 'pensando', listos: [], desde: '' } });
      }
      const ruta = tipo === 'mensaje' ? 'mensaje' : 'council';
      const cuerpo = tipo === 'mensaje' ? { texto: mensaje, vaultIds: adjuntos, model: modelo, effort: intensidad, reintento } : { pregunta: mensaje, model: modelo, effort: intensidad, reintento };
      const { conversacion } = await pedir<{ conversacion: Conversacion }>(`${API}/conversaciones/${actual.id}/${ruta}`, { method: 'POST', body: JSON.stringify(cuerpo) });
      setConv(conversacion); setAdjuntos([]); cargarListas();
    } catch (e: any) {
      setError(e.message); if (!reintento) setTexto(mensaje);
      if (conv) abrir(conv.id);
    } finally { setEnviando(false); }
  };
  const enviar = (contenido?: string) => lanzar('mensaje', (contenido ?? texto).trim());
  const convocar = (preguntaInicial?: string) => lanzar('council', (preguntaInicial ?? texto).trim());

  const generarDemo = async (m: Mensaje, i: number, demo: Demo) => {
    if (!conv) return;
    const k = `${m.id}:${i}`;
    setGenerando((g) => ({ ...g, [k]: true })); setError('');
    try {
      const { item } = await pedir<{ item: ItemVault }>(`${API}/demos`, { method: 'POST', body: JSON.stringify({ demo, conversacionId: conv.id, mensajeId: m.id, indice: i }) });
      setVault((v) => [item, ...v]);
      setConv((c) => c && ({ ...c, mensajes: c.mensajes.map((x) => x.id === m.id ? { ...x, demosGeneradas: { ...(x.demosGeneradas || {}), [String(i)]: item.id } } : x) }));
    } catch (e: any) { setError(`No se pudo generar «${demo.titulo}»: ${e.message}`); }
    finally { setGenerando((g) => ({ ...g, [k]: false })); }
  };

  const guardarDecision = async (d: Decision, m: Mensaje) => {
    const vaultIds = [...Object.values(m.demosGeneradas || {}), ...(m.council?.vaultId ? [m.council.vaultId] : [])];
    const r = await pedir<{ decisiones: DecisionGuardada[] }>(`${API}/decisiones`, { method: 'POST', body: JSON.stringify({ ...d, conversacionId: conv?.id, vaultIds }) });
    setDecisiones(r.decisiones);
  };

  const estadoDecision = async (archivo: string, estado: 'vigente' | 'retirada') => {
    const r = await pedir<{ decisiones: DecisionGuardada[] }>(`${API}/decisiones/${encodeURIComponent(archivo)}`, { method: 'PATCH', body: JSON.stringify({ estado }) });
    setDecisiones(r.decisiones);
  };

  const favorito = async (it: ItemVault) => {
    const { item } = await pedir<{ item: ItemVault }>(`${API}/vault/${it.id}`, { method: 'PATCH', body: JSON.stringify({ favorito: !it.favorito }) });
    setVault((v) => v.map((x) => (x.id === item.id ? item : x)));
  };
  const borrarItem = async (it: ItemVault) => {
    if (!window.confirm(`¿Borrar «${it.titulo}» del vault? Se elimina su archivo.`)) return;
    await pedir(`${API}/vault/${it.id}`, { method: 'DELETE' });
    setVault((v) => v.filter((x) => x.id !== it.id)); setAdjuntos((a) => a.filter((x) => x !== it.id));
  };
  const borrarConv = async (id: string) => {
    if (!window.confirm('¿Borrar esta conversación? Las demos y decisiones que guardaste se quedan.')) return;
    await pedir(`${API}/conversaciones/${id}`, { method: 'DELETE' });
    if (conv?.id === id) setConv(null);
    cargarListas();
  };
  const verTranscript = async (it: ItemVault) => {
    try { setTranscript((await pedir<{ texto: string }>(`${API}/vault/${it.id}/texto`)).texto); } catch (e: any) { setError(e.message); }
  };

  const decisionYaGuardada = (d: Decision) => decisiones.some((x) => x.titulo === d.titulo && x.regla === d.regla);
  const vaultFiltrado = vault.filter((x) => filtro === 'todo' || (filtro === 'favoritos' ? x.favorito : x.tipo === filtro));
  const ocupado = enviando || Boolean(trabajo);
  const demoEnCurso = (m: Mensaje, i: number) => Boolean(generando[`${m.id}:${i}`]) || Boolean(conv?.demosEnCurso?.includes(`${m.id}:${i}`));

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-light-surface dark:bg-dark-base text-slate-200">
      {/* Cabecera de sección: misma anatomía que la Bóveda (título · vistas) */}
      <header className="h-12 flex-shrink-0 px-4 flex items-center gap-4 border-b border-light-border-subtle dark:border-dark-border-subtle bg-light-surface dark:bg-dark-surface">
        <h1 className="text-[14px] font-semibold text-[#141417] dark:text-[#F4F1EC]">Laboratorio</h1>
        <div role="tablist" aria-label="Vistas del Laboratorio" className="inline-flex p-0.5 rounded-control bg-light-elevated dark:bg-dark-elevated">
          {([['evaluacion', 'Evaluación'], ['estilos', 'Estilos']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={labTab === id} onClick={() => setLabTab(id)}
              className={`h-7 px-3 rounded-[5px] text-[13px] transition-colors ${
                labTab === id
                  ? 'bg-light-card dark:bg-dark-border text-[#141417] dark:text-[#F4F1EC] font-medium'
                  : 'text-[#575760] dark:text-[#A1A1AA] hover:text-[#141417] dark:hover:text-[#F4F1EC]'
              }`}>
              {label}
            </button>
          ))}
        </div>
        {labTab === 'evaluacion' && (
          <SelectorCuentaTikTok cuentas={cuentas} valor={cuentaId} onChange={onElegirCuenta} etiqueta="Cuenta de TikTok que se evalúa"
            ayuda="Cuenta de TikTok que se evalúa. Cada una tiene sus conversaciones, sus demos, sus métricas y sus decisiones." />
        )}
      </header>
      {labTab === 'estilos' ? (
        <TallerEstilos
          modelo={modelo}
          onCambiarModelo={cambiarModelo}
          intensidad={intensidad}
          onCambiarIntensidad={cambiarIntensidad}
          initialSessionId={initialSessionId}
        />
      ) : (
    <div className="flex-1 flex min-h-0 relative bg-light-surface dark:bg-dark-base text-slate-200">
      {/* Conversaciones */}
      <div className="w-[220px] flex-shrink-0 border-r border-slate-800 hidden xl:flex flex-col">
        <div className="p-3 flex items-center gap-2 border-b border-slate-800">
          <h2 className="text-[13px] font-semibold">Evaluaciones</h2>
          <button type="button" onClick={nueva} className="ml-auto p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800" title="Nueva evaluación" aria-label="Nueva evaluación"><Plus className="w-3.5 h-3.5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {convs.length === 0 ? <p className="text-[12px] text-slate-500 p-2">Aquí quedan tus evaluaciones.</p> : null}
          {convs.map((c) => (
            <div key={c.id} className={`group flex items-center rounded-md ${conv?.id === c.id ? 'bg-slate-800 text-slate-100' : 'text-slate-300 hover:bg-slate-800/60'}`}>
              <button type="button" onClick={() => abrir(c.id)} className="flex-1 min-w-0 text-left px-2.5 py-2">
                <p className="text-[13px] truncate">{c.titulo}</p>
                <p className="text-[11px] text-slate-500 flex items-center gap-1">{c.trabajando ? <Loader2 className="w-3 h-3 animate-spin text-amber-400" /> : null}{new Date(c.actualizada).toLocaleDateString('es')} · {c.mensajes} mensajes</p>
              </button>
              <button type="button" onClick={() => borrarConv(c.id)} className="p-1.5 mr-1 text-slate-600 opacity-0 group-hover:opacity-100 hover:text-red-300" title="Borrar"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>

      {/* Chat */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-slate-800">
          <MotorIA modelo={modelo} intensidad={intensidad} onCambiarModelo={cambiarModelo} onCambiarIntensidad={cambiarIntensidad} deshabilitado={ocupado} />
          <div className="flex-1 min-w-0 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <BarraTikTok cuentaId={cuentaId} respondiendo={Boolean(trabajo)} />
            {FEATURE_FLAGS.youtube && <BarraYouTube />}
          </div>
          <select value={conv?.id || ''} onChange={(e) => e.target.value && abrir(e.target.value)}
            className="xl:hidden min-w-0 max-w-[240px] bg-slate-900 border border-slate-700 rounded-md text-[12px] text-slate-200 px-2 py-1">
            {!conv ? <option value="">Nueva evaluación</option> : null}
            {convs.map((c) => <option key={c.id} value={c.id}>{c.titulo}</option>)}
          </select>
          <button type="button" onClick={nueva} className="xl:hidden p-1.5 rounded-md bg-trama-500 text-[#F4F1EC]" title="Nueva evaluación"><Plus className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => setPanelAbierto((v) => !v)} className="lg:hidden px-2 py-1 rounded-md border border-slate-700 text-[11px] text-slate-300">
            {panelAbierto ? 'Cerrar vault' : `Vault · ${vault.length}`}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 lg:px-6 py-5 space-y-4">
          {!conv?.mensajes.length && !ocupado ? (
            <div className="max-w-xl mx-auto pt-10 text-center space-y-4">
              <h3 className="text-[18px] font-semibold">¿Qué quieres mejorar?</h3>
              <p className="text-[13px] text-slate-400">Pregúntame por tu voz, tus ganchos, el ritmo, el personaje o por qué un video no despegó. Te digo lo que pienso con tus métricas en la mano, te hago demos para que lo oigas o lo veas, y cuando lleguemos a algo lo guardo en tu grafo para los próximos videos. Si la duda es grande, la llevamos al council de 5 asesores.</p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {IDEAS.map((i) => <button key={i} type="button" onClick={() => enviar(i)} className="px-2.5 py-1 rounded-md text-[12px] border border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white">{i}</button>)}
              </div>
            </div>
          ) : null}

          {conv?.mensajes.map((m) => (
            <div key={m.id} className={m.rol === 'usuario' ? 'flex justify-end' : ''}>
              {m.rol === 'usuario' ? (
                <div className="max-w-[75%] rounded-panel px-3.5 py-2 text-[13px] bg-light-elevated dark:bg-dark-elevated text-[#141417] dark:text-[#F4F1EC]">
                  {m.texto}
                  {m.vaultIds?.length ? <div className="mt-1 text-[11px] text-trama-700 dark:text-trama-300 flex items-center gap-1"><Paperclip className="w-3 h-3" /> {m.vaultIds.map((id) => vault.find((x) => x.id === id)?.titulo || 'elemento borrado').join(', ')}</div> : null}
                </div>
              ) : (
                <div className={`max-w-[88%] rounded-panel px-4 py-3 border space-y-3 ${m.error ? 'bg-red-500/10 ' : m.rol === 'council' ? 'bg-light-card dark:bg-dark-card border-light-border dark:border-dark-border' : 'bg-light-elevated dark:bg-dark-elevated border-light-border dark:border-dark-border'}`}>
                  <div className="flex items-center gap-2 text-[12px] text-slate-500">
                    {m.rol === 'council' ? <><Landmark className="w-3.5 h-3.5" /> Veredicto del council</> : <><FlaskConical className="w-3.5 h-3.5" /> Laboratorio</>}
                    {m.modelo ? <span className="text-slate-600">· {m.modelo.replace(/^(claude-code|codex):/, '')}</span> : null}
                    {m.confianza ? <span className="ml-auto">confianza {m.confianza}</span> : null}
                  </div>
                  {m.council ? <CouncilVista council={m.council} /> : <div className="text-[13px]"><FormattedChatMessage text={m.texto} darkMode /></div>}
                  {m.demos?.length ? (
                    <div className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(230px,1fr))]">
                      {m.demos.map((d, i) => (
                        <DemoCard key={i} demo={d} generando={demoEnCurso(m, i)}
                          item={vault.find((x) => x.id === m.demosGeneradas?.[String(i)])} onGenerar={() => generarDemo(m, i, d)} />
                      ))}
                    </div>
                  ) : null}
                  {m.sugerirCouncil && m.rol === 'ia' ? (
                    <button type="button" disabled={ocupado} onClick={() => convocar(m.preguntaCouncil || conv.mensajes[conv.mensajes.indexOf(m) - 1]?.texto)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 text-slate-200 text-[12px] font-medium hover:border-slate-500 disabled:opacity-40">
                      <Landmark className="w-3.5 h-3.5" /> Llevarlo al council{m.preguntaCouncil ? `: «${m.preguntaCouncil.slice(0, 80)}»` : ''}
                    </button>
                  ) : null}
                  {m.error && m.reintento && m === conv.mensajes[conv.mensajes.length - 1] ? (
                    <button type="button" disabled={ocupado} onClick={() => lanzar(m.reintento!.tipo, m.reintento!.texto, true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-trama-500 text-[#F4F1EC] text-[12px] font-bold hover:bg-amber-400 disabled:opacity-40">
                      <RotateCcw className="w-3.5 h-3.5" /> Reintentar con {modelo.replace(/^(claude-code|codex):/, '')}
                    </button>
                  ) : null}
                  {m.decision ? <DecisionCard propuesta={m.decision} guardada={decisionYaGuardada(m.decision)} onGuardar={(d) => guardarDecision(d, m)} /> : null}
                </div>
              )}
            </div>
          ))}

          {(() => {
            // Pregunta sin respuesta y sin nada en curso (p. ej. se cerró la app mientras pensaba): se puede reintentar.
            const ultimo = conv?.mensajes[conv.mensajes.length - 1];
            if (!ultimo || ultimo.rol !== 'usuario' || ultimo.id === 'tmp' || ocupado) return null;
            const esCouncil = ultimo.texto.startsWith('🏛️ Al council: ');
            return (
              <div className="flex items-center gap-2 text-[12px] text-slate-400">
                Esta pregunta se quedó sin respuesta.
                <button type="button" onClick={() => lanzar(esCouncil ? 'council' : 'mensaje', esCouncil ? ultimo.texto.replace('🏛️ Al council: ', '') : ultimo.texto, true)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-trama-500 text-[#F4F1EC] text-[12px] font-bold hover:bg-amber-400">
                  <RotateCcw className="w-3.5 h-3.5" /> Reintentar
                </button>
              </div>
            );
          })()}
          {trabajo?.tipo === 'mensaje' ? (
            <div className="max-w-[88%] space-y-1">
              <ActividadIA trabajo={{ ...trabajo, mensaje: trabajo.mensaje || 'Revisando tus métricas y pensando…' }} />
              <p className="text-[11px] text-slate-600">Puedes cambiar de pestaña: sigue trabajando.</p>
            </div>
          ) : null}
          {trabajo?.tipo === 'council' ? (
            <div className="rounded-lg bg-slate-900/70 p-3 space-y-2 max-w-[88%]">
              <ActividadIA trabajo={trabajo} className="!p-0 !bg-transparent" />
              <p className="text-[12px] text-slate-500">
                {['El Contrario', 'Primeros Principios', 'El Expansionista', 'El Espectador', 'El Ejecutor'].map((n, i) => (
                  <span key={n} className={trabajo.listos.includes(n) ? 'text-slate-200' : ''}>{i ? ' · ' : ''}{trabajo.listos.includes(n) ? '✓ ' : ''}{n}</span>
                ))}
              </p>
              <p className="text-[11px] text-slate-500">5 opiniones independientes → revisión por pares anónima → veredicto. Tarda unos minutos y sigue aunque cambies de pestaña.</p>
            </div>
          ) : null}
          {error ? <div className="rounded-lg bg-red-500/10 text-red-200 text-[12px] px-3 py-2">{error}</div> : null}
          <div ref={finRef} />
        </div>

        <form className="border-t border-slate-800 p-3 space-y-2" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
          {adjuntos.length ? (
            <div className="flex flex-wrap gap-1.5">
              {adjuntos.map((id) => (
                <span key={id} className="flex items-center gap-1 text-[12px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-300">
                  <Paperclip className="w-3 h-3" /> {vault.find((x) => x.id === id)?.titulo || id}
                  <button type="button" onClick={() => setAdjuntos((a) => a.filter((x) => x !== id))}><X className="w-3 h-3" /></button>
                </span>
              ))}
            </div>
          ) : null}
          <div className="flex gap-2">
            <textarea value={texto} onChange={(e) => setTexto(e.target.value)} disabled={ocupado} rows={2}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } }}
              placeholder="Pregunta, discute o pide una demo… (Enter envía, Shift+Enter salto de línea)"
              className="flex-1 resize-none rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-[13px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70" />
            <div className="flex flex-col gap-1.5">
              <button type="submit" disabled={ocupado || !texto.trim()} className="flex-1 px-3 rounded-lg bg-trama-500 text-[#F4F1EC] disabled:opacity-40" title="Enviar"><Send className="w-4 h-4" /></button>
              <button type="button" onClick={() => convocar()} disabled={ocupado || !texto.trim()} className="flex-1 px-3 rounded-lg border border-slate-700 text-slate-300 hover:border-slate-500 disabled:opacity-40" title="Llevar esta pregunta al council de 5 asesores" aria-label="Llevar al council"><Landmark className="w-4 h-4" /></button>
            </div>
          </div>
        </form>
      </div>

      {/* Vault y decisiones */}
      <div className={`w-[300px] xl:w-[320px] flex-shrink-0 border-l border-slate-800 flex-col bg-light-surface dark:bg-dark-base ${panelAbierto ? 'flex absolute right-0 inset-y-0 z-20 shadow-2xl' : 'hidden lg:flex'}`}>
        <div className="flex border-b border-slate-800">
          {(['vault', 'decisiones'] as const).map((p) => (
            <button key={p} type="button" onClick={() => setPanel(p)} className={`flex-1 py-2.5 text-[13px] border-b-2 ${panel === p ? 'text-slate-100 font-semibold border-amber-400' : 'text-slate-500 border-transparent hover:text-slate-300'}`}>
              {p === 'vault' ? `Vault (${vault.length})` : `Decisiones (${decisiones.filter((d) => d.estado === 'vigente').length})`}
            </button>
          ))}
          <button type="button" onClick={() => setPanelAbierto(false)} className="lg:hidden px-3 text-slate-500 hover:text-white" aria-label="Cerrar panel"><X className="w-4 h-4" /></button>
        </div>

        {panel === 'vault' ? (
          <>
            <div className="flex flex-wrap gap-1 p-2 border-b border-slate-800">
              {(['todo', 'voz', 'imagen', 'video', 'council', 'favoritos'] as const).map((f) => (
                <button key={f} type="button" onClick={() => setFiltro(f)} className={`px-2 py-1 rounded-md text-[12px] capitalize ${filtro === f ? 'bg-slate-800 text-slate-100' : 'text-slate-500 hover:text-slate-300'}`}>{f}</button>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-2">
              {vaultFiltrado.length === 0 ? <p className="text-[12px] text-slate-500 p-2">Las demos y los councils que generes se guardan aquí.</p> : null}
              {vaultFiltrado.map((it) => {
                const Icono = ICONO[it.tipo] || Sparkles;
                return (
                  <div key={it.id} className="rounded-lg border border-slate-800 p-2.5 space-y-2">
                    <div className="flex items-start gap-1.5">
                      <Icono className="w-3.5 h-3.5 text-slate-500 mt-0.5 flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] font-bold text-slate-100 leading-snug">{it.titulo}</p>
                        <p className="text-[11px] text-slate-500">{new Date(it.creado).toLocaleString('es')}{it.parametros?.voz ? ` · ${it.parametros.voz}` : ''}{it.parametros?.proveedor ? ` (${it.parametros.proveedor})` : ''}</p>
                      </div>
                      <button type="button" onClick={() => favorito(it)} title="Favorito"><Star className={`w-3.5 h-3.5 ${it.favorito ? 'fill-amber-400 text-amber-400' : 'text-slate-600 hover:text-amber-300'}`} /></button>
                    </div>
                    {it.tipo === 'council' ? <p className="text-[11px] text-slate-400 line-clamp-4">{it.resumen}</p> : <Medio item={it} compacto />}
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => setAdjuntos((a) => (a.includes(it.id) ? a : [...a, it.id]))} className="flex items-center gap-1 px-1.5 py-1 rounded-md text-[12px] text-slate-400 hover:text-slate-100 hover:bg-slate-800"><Paperclip className="w-3 h-3" /> Comentar</button>
                      {it.tipo === 'council' ? <button type="button" onClick={() => verTranscript(it)} className="flex items-center gap-1 px-1.5 py-1 rounded-md text-[12px] text-slate-400 hover:text-slate-100 hover:bg-slate-800"><FileText className="w-3 h-3" /> Transcript</button> : null}
                      {it.conversacionId && it.conversacionId !== conv?.id ? <button type="button" onClick={() => abrir(it.conversacionId!)} className="px-1.5 py-1 rounded-md text-[12px] text-slate-400 hover:text-slate-100 hover:bg-slate-800">Ir a la charla</button> : null}
                      <button type="button" onClick={() => borrarItem(it)} className="ml-auto p-1 text-slate-600 hover:text-red-300" title="Borrar"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="flex-1 overflow-y-auto p-2 space-y-2">
            <p className="text-[11px] text-slate-500 px-1">Las decisiones vigentes se inyectan en el guion de cada video nuevo y aparecen en tu grafo de memoria.</p>
            {onOpenMemoria ? <button type="button" onClick={onOpenMemoria} className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-md text-[12px] text-slate-400 hover:text-slate-100 hover:bg-slate-800"><Orbit className="w-3.5 h-3.5" /> Ver en el grafo (Memoria 3D)</button> : null}
            {handle && cuentas.length > 1 ? <p className="text-[11px] text-slate-500 px-2">Se aplican a los videos de {handle}. Solo los aprendizajes de estilos valen para todas tus cuentas.</p> : null}
            {decisiones.length === 0 ? <p className="text-[12px] text-slate-500 p-2">Todavía no hay decisiones. Cuando lleguemos a una conclusión en el chat, guárdala desde su conclusión.</p> : null}
            {decisiones.map((d) => (
              <div key={d.archivo} className={`rounded-lg border border-slate-800 p-2.5 space-y-1 ${d.estado === 'vigente' ? '' : 'opacity-60'}`}>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-500">{AMBITOS[d.ambito] || d.ambito}</span>
                  <span className="ml-auto text-[11px] text-slate-500">{d.actualizado}</span>
                </div>
                <p className="text-[12px] font-bold text-slate-100">{d.titulo}</p>
                <p className="text-[12px] text-slate-300">{d.regla}</p>
                {d.estilos?.length ? <p className="text-[11px] text-slate-500">Solo en: {d.estilos.join(', ')}</p> : null}
                <button type="button" onClick={() => estadoDecision(d.archivo, d.estado === 'vigente' ? 'retirada' : 'vigente')}
                  className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-white pt-1">
                  {d.estado === 'vigente' ? <><Undo2 className="w-3 h-3" /> Retirar (dejar de aplicarla)</> : <><Check className="w-3 h-3" /> Volver a aplicarla</>}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {transcript !== null ? (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-6" onClick={() => setTranscript(null)}>
          <div className="w-full max-w-3xl max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-700 bg-light-surface dark:bg-dark-base p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-end"><button type="button" onClick={() => setTranscript(null)} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button></div>
            <div className="text-[13px]"><FormattedChatMessage text={transcript} darkMode /></div>
          </div>
        </div>
      ) : null}
    </div>
      )}
    </div>
  );
};
