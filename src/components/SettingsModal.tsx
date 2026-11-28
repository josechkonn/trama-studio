import { CodexSettings } from './CodexSettings';
import { ClaudeCodeSettings } from './ClaudeCodeSettings';
import { CreadorSettings } from './CreadorSettings';
import { YouTubeSettings } from './YouTubePanel';
import { effortLabel, type CodexModel } from '../hooks/useCodex';
import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Cpu,
  Mic,
  Box,
  HardDrive,
  FolderOpen,
  Folder,
  ExternalLink,
  Check,
  RefreshCw,
  Eye,
  EyeOff,
  AlertTriangle,
  Plus,
  Trash2,
  Zap,
  Key,
  ArrowRight,
  Bot,
  Loader2,
  Music,
  Layers,
  Flame,
  Play,
  Pause,
  Power,
  ShieldCheck,
  Upload,
  PlaySquare,
  FolderSearch,
  Download
} from 'lucide-react';
import { TripoConfig, AIStudioStatus, ElevenLabsStatus, VoiceStudioStatus } from '../types';
import { FEATURE_FLAGS } from '../featureFlags';

const API = 'http://localhost:4949';

export type SettingsSection = 'almacenamiento' | 'creador' | 'youtube' | 'codex' | 'claude' | 'antigravity' | 'voz' | 'sonido' | 'apis' | 'tripo3d';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  darkMode: boolean;
  selectedModel: string;
  setSelectedModel: (m: string) => void;
  initialSection?: SettingsSection;
  onOpenMemoria?: (fullscreen?: boolean) => void;
}

export interface AntigravityCuenta {
  id: string;
  email: string;
  nombre: string;
  picture: string | null;
  origen: string;
  esActiva: boolean;
  estadoCuota: {
    disponible: boolean;
    mensaje: string;
    resetsIn: string | null;
    agotadaHasta?: number;
    verificadoAt?: number;
  };
}

const horaCorta = (ms: number) => new Date(ms).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
const duracionCorta = (s: number) => s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.round(s)} s`;

interface WorkspaceState {
  rootPath: string;
  volumen?: string;
  disponible?: boolean;
  espacio?: { libre: number; total: number } | null;
  subfolders?: { id: string; path: string; desc: string }[];
  moviendo?: { desde: string; hacia: string; archivos: number } | null;
  error?: string;
}

type Section = SettingsSection;

const DEFAULT_TRIPO: TripoConfig = {
  enabled: false,
  apiKey: '',
  modelVersion: 'v3.1-20260211',
  format: 'glb',
  pbr: true,
  textureResolution: 2048,
  faceLimit: 30000
};

const ANTIGRAVITY_MODELS = [
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', description: 'Dirección del video y razonamiento largo.' },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', description: 'Guiones y ediciones rápidas.' },
  { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', description: 'Respuestas rápidas y multimodales.' },
  { id: 'gemini-4-argon', name: 'Gemini 4 Argon', description: 'Investigación y documentación extensa.' },
  { id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen', description: 'Razonamiento avanzado del plan activo.' },
  { id: 'gpt-oss-120b', name: 'GPT-OSS 120B', description: 'Código Three.js y escenas 3D.' }
];

const formatBytes = (n: number) => {
  if (!Number.isFinite(n)) return '—';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(i >= 3 ? 1 : 0)} ${u[i]}`;
};

const prettyPath = (p: string) => p.replace(/^\/Users\/[^/]+/, '~');

// Paleta del panel: superficies neutras y un solo acento.
const palette = (darkMode: boolean) => darkMode
  ? {
      shell: 'bg-dark-surface border-dark-border text-[#F4F1EC] shadow-trama-modal',
      side: 'bg-dark-base border-dark-border-subtle',
      card: 'bg-dark-card border-dark-border-subtle',
      divide: 'divide-white/[0.06]',
      line: 'border-dark-border-subtle',
      muted: 'text-[#A1A1AA]',
      faint: 'text-[#63636E]',
      input: 'bg-dark-base border-dark-border text-[#F4F1EC] placeholder:text-[#63636E] focus:border-trama-400',
      ghost: 'bg-dark-elevated hover:border-dark-border-strong border border-dark-border text-[#F4F1EC]',
      navOn: 'bg-trama-500/15 text-[#F4F1EC] border border-trama-500/35',
      navOff: 'text-[#A1A1AA] hover:text-[#F4F1EC] hover:bg-dark-elevated/70 border border-transparent',
      track: 'bg-white/10'
    }
  : {
      shell: 'bg-light-card border-light-border text-[#141417] shadow-trama-light-float',
      side: 'bg-light-surface border-light-border-subtle',
      card: 'bg-light-card border-light-border',
      divide: 'divide-black/[0.07]',
      line: 'border-light-border-subtle',
      muted: 'text-[#575760]',
      faint: 'text-[#8A8A94]',
      input: 'bg-light-card border-light-border text-[#141417] placeholder:text-[#8A8A94] focus:border-trama-600',
      ghost: 'bg-light-elevated hover:border-light-border-strong border border-light-border text-[#141417]',
      navOn: 'bg-trama-600/10 text-[#141417] border border-trama-600/25',
      navOff: 'text-[#575760] hover:text-[#141417] hover:bg-light-elevated border border-transparent',
      track: 'bg-black/10'
    };

type Theme = ReturnType<typeof palette>;

const Switch = ({ t, on, onChange, label }: { t: Theme; on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    onClick={() => onChange(!on)}
    className={`relative w-9 h-5 rounded-full transition-colors flex-shrink-0 ${on ? 'bg-amber-500' : t.track}`}
  >
    <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-4' : ''}`} />
  </button>
);

const Row = ({ t, title, hint, children }: { t: Theme; title: React.ReactNode; hint?: React.ReactNode; children?: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-4 px-4 py-3">
    <div className="min-w-0">
      <div className="text-[13px] font-medium">{title}</div>
      {hint && <div className={`text-xs mt-0.5 ${t.muted}`}>{hint}</div>}
    </div>
    {children && <div className="flex items-center gap-2 flex-shrink-0">{children}</div>}
  </div>
);

const Group = ({ t, title, children, footer }: { t: Theme; title?: string; children: React.ReactNode; footer?: React.ReactNode }) => (
  <section className="space-y-2">
    {title && <h3 className={`text-xs font-medium px-1 ${t.muted}`}>{title}</h3>}
    <div className={`rounded-xl border divide-y ${t.card} ${t.divide}`}>{children}</div>
    {footer && <p className={`text-xs px-1 ${t.faint}`}>{footer}</p>}
  </section>
);

const Status = ({ t, ok, children }: { t: Theme; ok: boolean; children: React.ReactNode }) => (
  <span className={`inline-flex items-center gap-1.5 text-xs ${ok ? 'text-emerald-500' : t.muted}`}>
    <span className={`w-1.5 h-1.5 rounded-full ${ok ? 'bg-emerald-500' : 'bg-zinc-500'}`} />
    {children}
  </span>
);

interface SonidoLibreCuenta {
  conectada: boolean;
  activa: boolean;
  proveedor?: string;
  licencia?: 'comercial' | 'cc0';
  verificada?: number | null;
  herramientas?: string[];
  error?: string | null;
}
interface PerfilSonoro { id: string; nombre: string; musica: string; bajoVoz: number; hueco: number; efectos: string[]; montaje: string }

const POLITICA: Record<string, string> = { recomendada: 'Música casi siempre', opcional: 'Música según el video', rara: 'Música solo en el clímax' };
const MONTAJE: Record<string, string> = { motor: 'Mezcla y comprobación automáticas', remotion: 'Mezcla en la composición', skill: 'Mezcla en su skill' };

const SonidoSettings = ({ t, btnGhost, onEstado }: { t: Theme; btnGhost: string; onEstado: (v: boolean) => void }) => {
  const [cuenta, setCuenta] = useState<SonidoLibreCuenta | null>(null);
  const [perfiles, setPerfiles] = useState<PerfilSonoro[]>([]);
  const [catalogoUrl, setCatalogoUrl] = useState('https://openverse.org/search/audio');
  const [ocupado, setOcupado] = useState('');
  const [error, setError] = useState('');

  const aplicar = (d: any) => {
    if (d?.cuenta) { setCuenta(d.cuenta); onEstado(!!d.cuenta.activa); }
    if (d?.perfiles) setPerfiles(d.perfiles);
    if (d?.catalogoUrl) setCatalogoUrl(d.catalogoUrl);
  };
  useEffect(() => { fetch(`${API}/api/sonido/cuenta`).then(r => r.json()).then(aplicar).catch(() => setError('No se pudo leer la configuración de sonido.')); }, []);

  const pedir = async (accion: string, url: string, init: RequestInit = { method: 'POST' }) => {
    setOcupado(accion); setError('');
    try {
      const r = await fetch(`${API}${url}`, { headers: { 'Content-Type': 'application/json' }, ...init });
      const d = await r.json();
      aplicar(d);
      if (!r.ok || !d.success) throw new Error(d.error || 'No se pudo completar.');
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); return false; }
    finally { setOcupado(''); }
  };
  const fecha = (ms?: number | null) => ms ? new Date(ms).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Sin probar aún';

  return (
    <>
      <p className={`text-[13px] ${t.muted}`}>
        Biblioteca abierta de música y efectos de sonido sin copyright mediante{' '}
        <a href={catalogoUrl} target="_blank" rel="noreferrer" className="text-amber-500 underline inline-flex items-center gap-0.5">Openverse<ExternalLink className="w-3 h-3" /></a>
        {' '}(Freesound CC0, Jamendo y Wikimedia Commons). Es 100% gratuita, abierta y no requiere cuenta ni suscripción: la IA busca, descarga al proyecto y el motor sonoro mezcla y comprueba niveles automáticamente.
      </p>

      <Group t={t} title="Biblioteca abierta (Sin copyright)" footer={<>Los efectos de sonido (SFX) siempre priorizan licencias CC0 / Dominio Público sin atribución. Si desactivas la biblioteca, cada estilo usa solo su kit local.</>}>
        <Row
          t={t}
          title={
            <span className="inline-flex items-center gap-2">
              Openverse Audio
              <Status t={t} ok={!cuenta?.error && (cuenta?.activa ?? true)}>
                {cuenta?.error ? 'Con error' : (cuenta?.activa ?? true) ? 'Activa · Gratis' : 'En pausa'}
              </Status>
            </span>
          }
          hint={cuenta?.proveedor || 'Freesound CC0 + Jamendo + Wikimedia Commons · Sin API key'}
        >
          <Switch
            t={t}
            on={cuenta?.activa ?? true}
            label="Usar biblioteca libre sin copyright en los videos"
            onChange={v => pedir('activar', '/api/sonido/activar', { method: 'POST', body: JSON.stringify({ activa: v }) })}
          />
        </Row>

        <Row
          t={t}
          title="Filtro de licencia para música"
          hint={cuenta?.licencia === 'cc0'
            ? 'Solo CC0 / Dominio Público: cero copyright y cero atribución requerida.'
            : 'Uso comercial (CC0 + CC-BY): incluye música instrumental de Jamendo y Freesound.'}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!!ocupado}
              onClick={() => pedir('licencia', '/api/sonido/licencia', { method: 'POST', body: JSON.stringify({ licencia: 'comercial' }) })}
              className={`px-2.5 h-7 rounded-md text-xs font-medium transition-colors ${(cuenta?.licencia || 'comercial') === 'comercial' ? 'bg-amber-500 text-white' : t.ghost}`}
            >
              Comercial (CC0 + CC-BY)
            </button>
            <button
              type="button"
              disabled={!!ocupado}
              onClick={() => pedir('licencia', '/api/sonido/licencia', { method: 'POST', body: JSON.stringify({ licencia: 'cc0' }) })}
              className={`px-2.5 h-7 rounded-md text-xs font-medium transition-colors ${cuenta?.licencia === 'cc0' ? 'bg-amber-500 text-white' : t.ghost}`}
            >
              Solo CC0
            </button>
          </div>
        </Row>

        <Row
          t={t}
          title="Herramientas MCP disponibles"
          hint={`buscar_musica · buscar_efectos · descargar_sonido · última prueba: ${fecha(cuenta?.verificada)}`}
        >
          <button type="button" className={btnGhost} disabled={!!ocupado} onClick={() => pedir('verificar', '/api/sonido/verificar')}>
            {ocupado === 'verificar' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}Probar conexión
          </button>
        </Row>
      </Group>
      {error && <p role="alert" className="text-[13px] text-amber-500">{error}</p>}

      <Group t={t} title="Motor sonoro de cada estilo" footer="La música se mide contra la voz: baja mientras se habla y sube en los silencios largos. Al montar, el motor comprueba que cada efecto suene en su cuadro y que la música no tape la voz.">
        {perfiles.map(p => (
          <Row key={p.id} t={t} title={p.nombre} hint={<>{POLITICA[p.musica] || p.musica} · {p.bajoVoz} dB bajo la voz, {p.hueco} dB en silencios · efectos: {p.efectos.join(', ')}</>}>
            <span className={`text-xs ${t.faint}`}>{MONTAJE[p.montaje] || p.montaje}</span>
          </Row>
        ))}
      </Group>
    </>
  );
};

interface ApiRecurso { id: string; nombre: string; para: string; donde: string; campo: string; configurada: boolean; muestra: string }

const ApisRecursosSettings = ({ t, btnPrimary, btnGhost, inputCls, onEstado }: { t: Theme; btnPrimary: string; btnGhost: string; inputCls: string; onEstado: (n: number) => void }) => {
  const [apis, setApis] = useState<ApiRecurso[]>([]);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [ver, setVer] = useState<Record<string, boolean>>({});
  const [ocupado, setOcupado] = useState('');
  const [estado, setEstado] = useState<Record<string, { ok: boolean; texto: string }>>({});
  const aplicar = (d: any) => { if (d?.apis) { setApis(d.apis); onEstado(d.apis.filter((a: ApiRecurso) => a.configurada).length); } };
  useEffect(() => { fetch(`${API}/api/apis-recursos`).then(r => r.json()).then(aplicar).catch(() => {}); }, []);

  const pedir = async (id: string, accion: string, url: string, init: RequestInit) => {
    setOcupado(`${accion}:${id}`);
    try {
      const r = await fetch(`${API}${url}`, { headers: { 'Content-Type': 'application/json' }, ...init });
      const d = await r.json();
      aplicar(d);
      setEstado(e => ({ ...e, [id]: d.success ? { ok: true, texto: accion === 'borrar' ? 'Clave borrada.' : 'Funciona.' } : { ok: false, texto: d.error || 'No se pudo.' } }));
      return Boolean(d.success);
    } catch (e) {
      setEstado(s => ({ ...s, [id]: { ok: false, texto: 'El servidor de TRAMA no respondió.' } }));
      return false;
    } finally { setOcupado(''); }
  };

  return (
    <>
      <p className={`text-[13px] ${t.muted}`}>
        La dirección de motion graphics del estilo Flujo (skill <span className="font-mono">motion-video-director</span>) busca sola fotos y clips profesionales, efectos de sonido y fuentes para investigar. Ninguna clave es obligatoria: sin ellas usa LottieFiles, Iconify, Openverse y Wikimedia. Con ellas, el material sube de nivel.
      </p>
      <Group t={t} title="APIs" footer="Las claves se guardan solo en este Mac, fuera de los proyectos, y la IA nunca las ve: el buscador de recursos las usa por ella. TRAMA prueba cada clave antes de guardarla.">
        {apis.map(a => (
          <div key={a.id} className="px-4 py-3 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[13px] font-medium inline-flex items-center gap-2">{a.nombre} <Status t={t} ok={a.configurada}>{a.configurada ? 'Conectada' : 'Sin conectar'}</Status></div>
                <div className={`text-xs mt-0.5 ${t.muted}`}>{a.para}</div>
                {a.configurada && <div className={`text-xs mt-0.5 font-mono ${t.faint}`}>{a.muestra}</div>}
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <a href={a.donde} target="_blank" rel="noreferrer" className="text-xs text-amber-500 underline inline-flex items-center gap-0.5">Sacar clave<ExternalLink className="w-3 h-3" /></a>
                {a.configurada && (
                  <>
                    <button type="button" className={btnGhost} disabled={!!ocupado} onClick={() => pedir(a.id, 'probar', `/api/apis-recursos/${a.id}/probar`, { method: 'POST' })}>
                      {ocupado === `probar:${a.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}Probar
                    </button>
                    <button type="button" className={btnGhost} disabled={!!ocupado} aria-label={`Borrar la clave de ${a.nombre}`} onClick={() => { if (window.confirm(`¿Borrar la clave de ${a.nombre} de este Mac?`)) pedir(a.id, 'borrar', `/api/apis-recursos/${a.id}`, { method: 'DELETE' }); }}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input type={ver[a.id] ? 'text' : 'password'} value={valores[a.id] || ''} onChange={e => setValores(v => ({ ...v, [a.id]: e.target.value }))} placeholder={a.configurada ? `Cambiar ${a.campo}` : a.campo} className={`${inputCls} pr-8`} autoComplete="off" spellCheck={false} aria-label={`${a.campo} de ${a.nombre}`} />
                <button type="button" onClick={() => setVer(v => ({ ...v, [a.id]: !v[a.id] }))} aria-label={ver[a.id] ? 'Ocultar clave' : 'Mostrar clave'} className={`absolute right-2 top-1/2 -translate-y-1/2 ${t.faint}`}>{ver[a.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}</button>
              </div>
              <button type="button" className={btnPrimary} disabled={!(valores[a.id] || '').trim() || !!ocupado} onClick={async () => { if (await pedir(a.id, 'guardar', `/api/apis-recursos/${a.id}`, { method: 'POST', body: JSON.stringify({ clave: valores[a.id].trim() }) })) setValores(v => ({ ...v, [a.id]: '' })); }}>
                {ocupado === `guardar:${a.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Key className="w-3.5 h-3.5" />}Probar y guardar
              </button>
            </div>
            {estado[a.id] && <p role="status" className={`text-xs ${estado[a.id].ok ? 'text-emerald-500' : 'text-amber-500'}`}>{estado[a.id].texto}</p>}
          </div>
        ))}
      </Group>
      <Group t={t} title="Siempre disponibles, sin clave">
        <Row t={t} title="LottieFiles" hint="Animaciones Lottie (íconos y personajes animados) para el elemento «lottie» de Flujo." />
        <Row t={t} title="Iconify · Simple Icons · Openverse · Wikimedia" hint="Íconos, logos de marca, fotos y texturas con licencia." />
      </Group>
    </>
  );
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  darkMode,
  selectedModel,
  setSelectedModel,
  initialSection,
  onOpenMemoria
}) => {
  const safeInitialSection = (s?: Section): Section => {
    if (!s) return 'almacenamiento';
    if (s === 'tripo3d' && !FEATURE_FLAGS.tripoAi) return 'almacenamiento';
    if (s === 'youtube' && !FEATURE_FLAGS.youtube) return 'almacenamiento';
    return s;
  };
  const [section, setSection] = useState<Section>(safeInitialSection(initialSection));
  const [apisConectadas, setApisConectadas] = useState(0);
  useEffect(() => { fetch(`${API}/api/apis-recursos`).then(r => r.json()).then(d => setApisConectadas((d.apis || []).filter((a: { configurada: boolean }) => a.configurada).length)).catch(() => {}); }, []);
  const [sonidoLibreActivo, setSonidoLibreActivo] = useState(true);
  const [creadorListo, setCreadorListo] = useState(false);
  const [youtubeConectado, setYoutubeConectado] = useState(false);

  useEffect(() => {
    if (!isOpen || !FEATURE_FLAGS.youtube) return;
    fetch(`${API}/api/youtube/estado`)
      .then((r) => r.json())
      .then((d) => { if (d?.success) setYoutubeConectado(Boolean(d.youtube?.conectado)); })
      .catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && initialSection) setSection(safeInitialSection(initialSection));
  }, [isOpen, initialSection]);

  const t = palette(darkMode);

  // ---------- Almacenamiento ----------
  const [ws, setWs] = useState<WorkspaceState | null>(null);
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const [moveMode, setMoveMode] = useState<'mover' | 'nueva'>('mover');
  const [applying, setApplying] = useState(false);
  const [moveProgress, setMoveProgress] = useState(0);
  const [storageMsg, setStorageMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const loadWorkspace = () =>
    fetch(`${API}/api/workspace`)
      .then(r => r.json())
      .then((d: WorkspaceState) => { if (d.rootPath) setWs(d); return d; })
      .catch(() => null);

  const openInFinder = (path: string) => {
    const native = (window as any).tramaNative;
    if (native?.openPath) native.openPath(path);
    else fetch(`${API}/api/workspace/open`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path }) });
  };

  const pickFolder = async () => {
    setStorageMsg(null);
    const native = (window as any).tramaNative;
    const chosen = native?.selectDirectory
      ? await native.selectDirectory(ws?.rootPath)
      : prompt('Ruta completa de la carpeta:', ws?.rootPath || '');
    if (chosen && chosen !== ws?.rootPath) { setPendingPath(chosen); setMoveMode('mover'); }
  };

  const applyFolder = async () => {
    if (!pendingPath) return;
    setApplying(true);
    setMoveProgress(0);
    setStorageMsg(null);
    const poll = moveMode === 'mover'
      ? window.setInterval(() => { loadWorkspace().then(d => { if (d?.moviendo) setMoveProgress(d.moviendo.archivos); }); }, 1000)
      : 0;
    try {
      const res = await fetch(`${API}/api/workspace/set`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: pendingPath, mover: moveMode === 'mover' })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'No se pudo cambiar la carpeta.');
      setWs(data);
      setPendingPath(null);
      const m = data.movido;
      if (m) {
        const extra = [
          m.renombrados?.length ? `${m.renombrados.length} con nombre nuevo para no pisar archivos` : '',
          m.errores?.length ? `${m.errores.length} no se pudieron mover` : ''
        ].filter(Boolean).join(' · ');
        setStorageMsg({ ok: !m.errores?.length, text: `Listo: todo está en la nueva carpeta${extra ? ` (${extra})` : ''}. Recargando…` });
        window.setTimeout(() => window.location.reload(), 1600);
      } else {
        setStorageMsg({ ok: true, text: 'Desde ahora todo lo nuevo se guarda en esta carpeta.' });
      }
    } catch (e: any) {
      setStorageMsg({ ok: false, text: e.message });
    } finally {
      if (poll) window.clearInterval(poll);
      setApplying(false);
    }
  };

  // ---------- Antigravity ----------
  const [agyCuentas, setAgyCuentas] = useState<AntigravityCuenta[]>([]);
  const [agyCuentaActiva, setAgyCuentaActiva] = useState<string>('');
  const [agyModels, setAgyModels] = useState<CodexModel[]>([]);
  const [agyTier, setAgyTier] = useState<{ id: string; name: string } | null>(null);
  const [cargandoAgyCuentas, setCargandoAgyCuentas] = useState(false);
  const [comprobandoEmail, setComprobandoEmail] = useState<string | null>(null);
  const [configOAuth, setConfigOAuth] = useState<{ clientId: string; tieneClientSecret: boolean }>({ clientId: '', tieneClientSecret: false });
  const [customClientId, setCustomClientId] = useState('');
  const [customClientSecret, setCustomClientSecret] = useState('');
  const [mostrarConfigOAuth, setMostrarConfigOAuth] = useState(false);
  const [guardandoConfigOAuth, setGuardandoConfigOAuth] = useState(false);
  const [oauthFeedback, setOauthFeedback] = useState<string | null>(null);
  const agyRef = useRef({ cuentas: agyCuentas, activa: agyCuentaActiva });
  agyRef.current = { cuentas: agyCuentas, activa: agyCuentaActiva };

  const flash = (text: string, ms = 3500) => { setOauthFeedback(text); window.setTimeout(() => setOauthFeedback(null), ms); };

  const cargarAgyCuentas = async () => {
    try {
      setCargandoAgyCuentas(true);
      const data = await (await fetch(`${API}/api/antigravity/cuentas`)).json();
      if (data.success) {
        setAgyCuentas(data.cuentas || []);
        setAgyCuentaActiva(data.activa || '');
        if (Array.isArray(data.models)) setAgyModels(data.models);
        if (data.tier !== undefined) setAgyTier(data.tier);
        if (data.configOAuth) {
          setConfigOAuth(data.configOAuth);
          setCustomClientId(data.configOAuth.clientId || '');
        }
      }
    } catch (e) {
      console.warn('Error cargando cuentas de Antigravity:', e);
    } finally {
      setCargandoAgyCuentas(false);
    }
  };

  const postJson = (url: string, body?: unknown, method = 'POST') =>
    fetch(`${API}${url}`, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }).then(r => r.json());

  const handleSeleccionarAgyCuenta = async (email: string) => {
    const data = await postJson('/api/antigravity/seleccionar', { email }).catch(() => null);
    if (data?.success) {
      setAgyCuentaActiva(email);
      setAgyCuentas(prev => prev.map(c => ({ ...c, esActiva: c.email.toLowerCase() === email.toLowerCase() })));
      if (Array.isArray(data.models)) setAgyModels(data.models);
      if (data.tier !== undefined) setAgyTier(data.tier);
      window.dispatchEvent(new Event('trama-antigravity-updated'));
      flash(`Ahora se usa ${email}.`);
    }
  };

  const handleComprobarCuota = async (email: string) => {
    setComprobandoEmail(email);
    try {
      const data = await postJson('/api/antigravity/comprobar-cuota', { email });
      if (data.success && data.estado) {
        setAgyCuentas(prev => prev.map(c => (c.email.toLowerCase() === email.toLowerCase() ? { ...c, estadoCuota: data.estado } : c)));
      }
    } catch (e) {
      console.error('Error comprobando cuota:', e);
    } finally {
      setComprobandoEmail(null);
    }
  };

  const handleVincularIde = async () => {
    setCargandoAgyCuentas(true);
    try {
      const data = await postJson('/api/antigravity/vincular-ide');
      if (data.success) {
        setAgyCuentas(data.cuentas || []);
        setAgyCuentaActiva(data.activa || '');
        if (Array.isArray(data.models)) setAgyModels(data.models);
        if (data.tier !== undefined) setAgyTier(data.tier);
        window.dispatchEvent(new Event('trama-antigravity-updated'));
        flash('Sesión del IDE de Antigravity vinculada.');
      }
    } catch (e) {
      console.error('Error vinculando IDE:', e);
    } finally {
      setCargandoAgyCuentas(false);
    }
  };

  const handleIniciarOAuth = async () => {
    try {
      setOauthFeedback('Se abrió el navegador para iniciar sesión con Google…');
      const data = await postJson('/api/antigravity/iniciar-oauth');
      if (!data.success) { setOauthFeedback(`Error: ${data.error}`); return; }
      const poll = window.setInterval(async () => {
        const d = await (await fetch(`${API}/api/antigravity/cuentas`)).json();
        const { cuentas, activa } = agyRef.current;
        if (d.success && Array.isArray(d.cuentas)) {
          const hasNew = d.cuentas.length > cuentas.length ||
            d.cuentas.some((nc: any) => !cuentas.some(oc => oc.email.toLowerCase() === nc.email.toLowerCase())) ||
            (d.activa && d.activa !== activa);
          if (hasNew) {
            window.clearInterval(poll);
            setAgyCuentas(d.cuentas);
            setAgyCuentaActiva(d.activa);
            flash('Cuenta de Google conectada.');
          }
        }
      }, 2000);
      window.setTimeout(() => window.clearInterval(poll), 60000);
    } catch (e: any) {
      setOauthFeedback(`Error: ${e.message}`);
    }
  };

  const handleEliminarCuenta = async (email: string) => {
    if (!confirm(`¿Quitar la cuenta ${email} de TRAMA Studio?`)) return;
    const data = await postJson('/api/antigravity/cuenta', { email }, 'DELETE').catch(() => null);
    if (data?.success) {
      setAgyCuentas(prev => prev.filter(c => c.email.toLowerCase() !== email.toLowerCase()));
      if (data.activa) setAgyCuentaActiva(data.activa);
    }
  };

  const handleGuardarConfigOAuth = async () => {
    setGuardandoConfigOAuth(true);
    try {
      const data = await postJson('/api/antigravity/config-oauth', { clientId: customClientId, clientSecret: customClientSecret });
      if (data.success) {
        setConfigOAuth({ clientId: data.clientId, tieneClientSecret: data.tieneClientSecret });
        setCustomClientSecret('');
        flash('Credenciales guardadas.');
      }
    } catch (e: any) {
      setOauthFeedback(`Error: ${e.message}`);
    } finally {
      setGuardandoConfigOAuth(false);
    }
  };

  // ---------- Voz (Google AI Studio + ElevenLabs) ----------
  const [aiStudioStatus, setAiStudioStatus] = useState<AIStudioStatus>({ cuenta: null, conectando: false, tieneApiKey: false, voces: [], enFila: 0 });
  const [geminiApiKeyInput, setGeminiApiKeyInput] = useState('');
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [savingGeminiKey, setSavingGeminiKey] = useState(false);

  const [elevenStatus, setElevenStatus] = useState<ElevenLabsStatus | null>(null);
  const [elevenKeyInput, setElevenKeyInput] = useState('');
  const [showElevenKey, setShowElevenKey] = useState(false);
  const [elevenBusy, setElevenBusy] = useState('');
  const [elevenMsg, setElevenMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [vsStatus, setVsStatus] = useState<VoiceStudioStatus | null>(null);
  const [vsBusy, setVsBusy] = useState('');
  const [vsMsg, setVsMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [vsUrlInput, setVsUrlInput] = useState('');
  const [vsCloneName, setVsCloneName] = useState('');
  const [vsCloneRefText, setVsCloneRefText] = useState('');
  const [vsCloneFile, setVsCloneFile] = useState<File | null>(null);
  const [vsPlayingId, setVsPlayingId] = useState<string | null>(null);
  const vsAudioRef = useRef<HTMLAudioElement | null>(null);

  const refreshVozStatus = () => {
    fetch(`${API}/api/voz`).then(r => r.json()).then(data => { if (data) setAiStudioStatus(prev => ({ ...prev, ...data })); }).catch(() => {});
  };
  const refreshElevenStatus = (refrescar = false) => {
    return fetch(`${API}/api/elevenlabs/estado${refrescar ? '?refrescar=1' : ''}`)
      .then(r => r.json())
      .then(data => {
        if (data && typeof data === 'object') {
          setElevenStatus(data);
          window.dispatchEvent(new CustomEvent('trama_elevenlabs_updated', { detail: data }));
        }
        return data;
      })
      .catch(() => null);
  };
  const refreshVoiceStudioStatus = (refrescar = false) => {
    return fetch(`${API}/api/voicestudio/estado${refrescar ? '?refrescar=1' : ''}`)
      .then(r => r.json())
      .then(data => {
        if (data && typeof data === 'object') {
          setVsStatus(data);
          setVsUrlInput(data.urlPersonalizada || '');
          window.dispatchEvent(new CustomEvent('trama_voicestudio_updated', { detail: data }));
        }
        return data;
      })
      .catch(() => null);
  };
  const toggleVsPreview = (id: string, audioUrl: string) => {
    if (vsPlayingId === id) {
      vsAudioRef.current?.pause();
      setVsPlayingId(null);
      return;
    }
    vsAudioRef.current?.pause();
    const audio = new Audio(`${API}${audioUrl}`);
    vsAudioRef.current = audio;
    audio.onended = () => setVsPlayingId(null);
    audio.onerror = () => setVsPlayingId(null);
    setVsPlayingId(id);
    audio.play().catch(() => setVsPlayingId(null));
  };
  const vozAction = (url: string, extra: Partial<AIStudioStatus> = {}) =>
    postJson(url).then(d => { setAiStudioStatus(prev => ({ ...prev, ...d, ...extra })); window.dispatchEvent(new CustomEvent('trama_voz_updated')); });

  useEffect(() => {
    if (!aiStudioStatus.conectando) return;
    const timer = setInterval(refreshVozStatus, 1500);
    return () => clearInterval(timer);
  }, [aiStudioStatus.conectando]);

  // ---------- Tripo 3D ----------
  const [tripoConfig, setTripoConfig] = useState<TripoConfig>(() => {
    try { return { ...DEFAULT_TRIPO, ...JSON.parse(localStorage.getItem('trama_tripo_config') || '{}') }; } catch { return DEFAULT_TRIPO; }
  });
  const [showTripoKey, setShowTripoKey] = useState(false);
  const [testingTripo, setTestingTripo] = useState(false);
  const [tripoTestResult, setTripoTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [tripoWebStatus, setTripoWebStatus] = useState<{ conectado: boolean; tokens?: number }>({ conectado: false });
  const [connectingTripoWeb, setConnectingTripoWeb] = useState(false);
  const tripoSaveTimer = useRef<number | undefined>(undefined);

  // Los cambios de Tripo se guardan solos (sin botón «Guardar»).
  const updateTripo = (patch: Partial<TripoConfig>) => {
    setTripoConfig(prev => {
      const next = { ...prev, ...patch };
      try { localStorage.setItem('trama_tripo_config', JSON.stringify(next)); } catch {}
      window.dispatchEvent(new CustomEvent('trama_tripo_updated', { detail: next }));
      window.clearTimeout(tripoSaveTimer.current);
      tripoSaveTimer.current = window.setTimeout(() => { postJson('/api/tripo/config', next).catch(() => {}); }, 500);
      return next;
    });
  };

  const handleTestTripo = async () => {
    if (!tripoConfig.apiKey) return;
    setTestingTripo(true);
    setTripoTestResult(null);
    try {
      const data = await postJson('/api/tripo/test', { apiKey: tripoConfig.apiKey });
      setTripoTestResult({ success: !!data.success, message: data.message || (data.success ? 'La clave funciona.' : 'Tripo rechazó la clave.') });
    } catch {
      setTripoTestResult({ success: false, message: 'No se pudo contactar con Tripo. Revisa tu conexión.' });
    } finally {
      setTestingTripo(false);
    }
  };

  const handleConnectTripoWeb = async () => {
    setConnectingTripoWeb(true);
    try {
      const data = await postJson('/api/tripo-web/conectar');
      if (data.cuenta) setTripoWebStatus(data.cuenta);
    } catch (e) {
      console.warn('Error conectando Tripo Web:', e);
    } finally {
      setConnectingTripoWeb(false);
    }
  };

  // ---------- Carga al abrir ----------
  useEffect(() => {
    if (!isOpen) return;
    loadWorkspace();
    refreshVozStatus();
    refreshElevenStatus();
    refreshVoiceStudioStatus(true);
    cargarAgyCuentas();
    fetch(`${API}/api/sonido/cuenta`).then(r => r.json()).then(d => setSonidoLibreActivo(Boolean(d.cuenta?.activa))).catch(() => {});
    fetch(`${API}/api/creador/config`).then(r => r.json()).then(d => setCreadorListo(Boolean(d.listo))).catch(() => {});
    if (FEATURE_FLAGS.tripoAi) {
      fetch(`${API}/api/tripo-web/estado`).then(r => r.json()).then(d => { if (d.cuenta) setTripoWebStatus(d.cuenta); }).catch(() => {});
      fetch(`${API}/api/tripo/config`).then(r => r.json()).then(data => {
        if (data.success && data.config) setTripoConfig(prev => ({ ...prev, ...data.config, apiKey: data.config.apiKey || prev.apiKey }));
      }).catch(() => {});
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !applying) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, applying, onClose]);

  if (!isOpen) return null;

  const btnPrimary = darkMode
    ? 'px-3 h-8 rounded-control text-[13px] font-medium bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] border border-white/10 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors'
    : 'px-3 h-8 rounded-control text-[13px] font-medium bg-trama-600 hover:bg-trama-700 text-white border border-black/10 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors';
  const btnGhost = `px-3 h-8 rounded-control text-[13px] font-medium disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors ${t.ghost}`;
  const inputCls = `w-full h-8 rounded-control border px-2.5 text-[13px] font-mono outline-none transition-colors ${t.input}`;

  const nav: { id: Section; label: string; icon: React.ElementType; badge?: boolean }[] = [
    { id: 'almacenamiento', label: 'Almacenamiento', icon: HardDrive, badge: ws?.disponible === false },
    { id: 'creador', label: 'Modo Creador', icon: Flame },
    ...(FEATURE_FLAGS.youtube ? [{ id: 'youtube' as Section, label: 'YouTube', icon: PlaySquare }] : []),
    { id: 'codex', label: 'ChatGPT · Codex', icon: Bot },
    { id: 'claude', label: 'Claude Code', icon: Bot },
    { id: 'antigravity', label: 'Antigravity', icon: Cpu },
    { id: 'voz', label: 'Voz', icon: Mic },
    { id: 'sonido', label: 'Sonido · Libre (CC0)', icon: Music },
    { id: 'apis', label: 'APIs de recursos', icon: Layers },
    ...(FEATURE_FLAGS.tripoAi ? [{ id: 'tripo3d' as Section, label: 'Modelos 3D', icon: Box }] : [])
  ];

  const usedPct = ws?.espacio ? Math.round(((ws.espacio.total - ws.espacio.libre) / ws.espacio.total) * 100) : 0;
  const GROUPED: Record<string, string> = { videos: 'Videos terminados (16:9 y 9:16)', imagenes: 'Portadas, recortes y referencias', audio: 'Locuciones, efectos y música' };
  const mainFolders = Array.from(new Map((ws?.subfolders || []).map(f => {
    const top = f.path.split('/')[0];
    return [top, { id: top, path: top, desc: GROUPED[top] || f.desc }] as const;
  })).values());

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/50 backdrop-blur-sm select-none animate-fadeIn"
      onMouseDown={e => { if (e.target === e.currentTarget && !applying) onClose(); }}
    >
      <div className={`w-full max-w-4xl h-[min(640px,88vh)] rounded-modal border overflow-hidden flex ${t.shell}`}>
        {/* Barra lateral */}
        <aside className={`w-52 flex-shrink-0 border-r flex flex-col ${t.side}`}>
          <div className="px-4 pt-5 pb-4">
            <h2 className="text-[15px] font-semibold tracking-tight">Opciones</h2>
          </div>
          <nav className="px-2 space-y-0.5 flex-1">
            {nav.map(({ id, label, icon: Icon, badge }) => (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`w-full flex items-center gap-2.5 px-2.5 h-8 rounded-lg text-[13px] transition-colors ${section === id ? t.navOn : t.navOff}`}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="flex-1 text-left truncate">{label}</span>
                {badge && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
                {id === 'tripo3d' && tripoConfig.enabled && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                {id === 'creador' && creadorListo && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                {id === 'youtube' && youtubeConectado && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                {id === 'voz' && (Boolean(aiStudioStatus.cuenta || aiStudioStatus.tieneApiKey) || Boolean(elevenStatus?.conectado)) && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                {id === 'sonido' && sonidoLibreActivo && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                {id === 'apis' && apisConectadas > 0 && <span className={`text-[10px] ${t.faint}`}>{apisConectadas}</span>}
              </button>
            ))}
          </nav>
          {ws && (
            <button
              type="button"
              onClick={() => setSection('almacenamiento')}
              className={`m-2 p-2.5 rounded-lg text-left text-[11px] leading-snug ${t.navOff}`}
              title={ws.rootPath}
            >
              <div className={t.faint}>Guardando en</div>
              <div className="truncate font-medium">{ws.volumen}</div>
            </button>
          )}
        </aside>

        {/* Contenido */}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className={`h-14 px-6 flex items-center justify-between border-b flex-shrink-0 ${t.line}`}>
            <h1 className="text-[15px] font-semibold">{nav.find(n => n.id === section)?.label}</h1>
            <button
              type="button"
              onClick={onClose}
              disabled={applying}
              aria-label="Cerrar"
              className={`w-7 h-7 rounded-lg flex items-center justify-center ${t.navOff}`}
            >
              <X className="w-4 h-4" />
            </button>
          </header>

          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {/* ============ ALMACENAMIENTO ============ */}
            {section === 'almacenamiento' && (
              <>
                <p className={`text-[13px] ${t.muted}`}>
                  Proyectos, videos, imágenes, audio y modelos 3D se guardan en una sola carpeta. Puedes ponerla en un disco externo.
                </p>

                {/* Carpeta actual */}
                <div className={`rounded-xl border p-4 ${t.card}`}>
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-amber-500/15 text-amber-500 flex items-center justify-center flex-shrink-0">
                      <HardDrive className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-semibold">{ws?.volumen || 'Cargando…'}</span>
                        {ws && (ws.disponible === false
                          ? <span className="inline-flex items-center gap-1 text-xs text-amber-500"><AlertTriangle className="w-3.5 h-3.5" />Disco desconectado</span>
                          : <Status t={t} ok>Conectado</Status>)}
                      </div>
                      <div className={`text-xs font-mono mt-1 truncate ${t.muted}`} title={ws?.rootPath}>{ws ? prettyPath(ws.rootPath) : ''}</div>
                      {ws?.espacio && (
                        <div className="mt-3">
                          <div className={`h-1.5 rounded-full overflow-hidden ${t.track}`}>
                            <div className="h-full bg-amber-500 rounded-full" style={{ width: `${usedPct}%` }} />
                          </div>
                          <div className={`text-xs mt-1.5 ${t.faint}`}>
                            {formatBytes(ws.espacio.libre)} libres de {formatBytes(ws.espacio.total)}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2 mt-4">
                    <button type="button" onClick={pickFolder} disabled={applying} className={btnPrimary}>
                      <FolderOpen className="w-4 h-4" />Cambiar carpeta…
                    </button>
                    {ws && (
                      <button type="button" onClick={() => openInFinder(ws.rootPath)} disabled={ws.disponible === false} className={btnGhost}>
                        <ExternalLink className="w-3.5 h-3.5" />Mostrar en Finder
                      </button>
                    )}
                  </div>
                </div>

                {/* Confirmación de cambio */}
                {pendingPath && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/[0.06] p-4 space-y-3 animate-fadeIn">
                    <div className="flex items-center gap-2 text-[13px] min-w-0">
                      <span className={`font-mono truncate ${t.muted}`}>{prettyPath(ws?.rootPath || '')}</span>
                      <ArrowRight className="w-4 h-4 flex-shrink-0 text-amber-500" />
                      <span className="font-mono font-medium truncate" title={pendingPath}>{prettyPath(pendingPath)}</span>
                    </div>
                    <div className="space-y-2">
                      {([
                        ['mover', 'Mover todo a la nueva carpeta', 'Se llevan tus proyectos y archivos y se actualizan sus rutas. Si algo ya existe allí, no se sobrescribe: se guarda con otro nombre.'],
                        ['nueva', 'Usarla solo para lo nuevo', 'Lo que ya existe se queda donde está y sigue abriendo normalmente.']
                      ] as const).map(([value, label, hint]) => (
                        <label
                          key={value}
                          className={`flex gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${moveMode === value ? 'border-amber-500/60 bg-amber-500/[0.06]' : t.card}`}
                        >
                          <input type="radio" name="moveMode" className="mt-0.5 accent-amber-500" checked={moveMode === value} onChange={() => setMoveMode(value)} disabled={applying} />
                          <span>
                            <span className="block text-[13px] font-medium">{label}</span>
                            <span className={`block text-xs mt-0.5 ${t.muted}`}>{hint}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      {applying && moveMode === 'mover' && (
                        <span className={`mr-auto text-xs inline-flex items-center gap-1.5 ${t.muted}`}>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />Moviendo… {moveProgress > 0 ? `${moveProgress} archivos` : ''} No cierres la app.
                        </span>
                      )}
                      <button type="button" onClick={() => setPendingPath(null)} disabled={applying} className={btnGhost}>Cancelar</button>
                      <button type="button" onClick={applyFolder} disabled={applying} className={btnPrimary}>
                        {applying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                        {moveMode === 'mover' ? 'Mover y usar' : 'Usar esta carpeta'}
                      </button>
                    </div>
                  </div>
                )}

                {storageMsg && (
                  <div className={`rounded-lg px-3 py-2 text-[13px] flex items-start gap-2 ${storageMsg.ok ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-400'}`}>
                    {storageMsg.ok ? <Check className="w-4 h-4 mt-0.5 flex-shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />}
                    <span>{storageMsg.text}</span>
                  </div>
                )}

                {ws?.disponible === false && !pendingPath && (
                  <div className="rounded-lg px-3 py-2 text-[13px] bg-amber-500/10 text-amber-500 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                    <span>Conecta el disco «{ws.volumen}» para abrir y guardar proyectos. No se guardará nada en otro lugar mientras tanto.</span>
                  </div>
                )}

                {/* Qué hay dentro */}
                {ws && ws.disponible !== false && (
                  <Group t={t} title="Dentro de la carpeta" footer="TRAMA crea estas carpetas y las ordena por ti.">
                    {mainFolders.map(f => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => openInFinder(`${ws.rootPath}/${f.path}`)}
                        className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${darkMode ? 'hover:bg-white/[0.03]' : 'hover:bg-zinc-50'}`}
                      >
                        <Folder className={`w-4 h-4 flex-shrink-0 ${t.faint}`} />
                        <span className="text-[13px] font-mono w-40 truncate">{f.path}</span>
                        <span className={`text-xs truncate flex-1 ${t.muted}`}>{f.desc}</span>
                        <ExternalLink className={`w-3.5 h-3.5 flex-shrink-0 ${t.faint}`} />
                      </button>
                    ))}
                  </Group>
                )}
              </>
            )}

            {/* ============ MODO CREADOR ============ */}
            {section === 'creador' && <CreadorSettings t={t} btnPrimary={btnPrimary} btnGhost={btnGhost} inputCls={inputCls} onEstado={setCreadorListo} onOpenMemoria={onOpenMemoria} />}
            {FEATURE_FLAGS.youtube && section === 'youtube' && <YouTubeSettings t={t} btnPrimary={btnPrimary} btnGhost={btnGhost} inputCls={inputCls} onEstado={setYoutubeConectado} />}

            {/* ============ CODEX ============ */}
            {section === 'apis' && <ApisRecursosSettings t={t} btnPrimary={btnPrimary} btnGhost={btnGhost} inputCls={inputCls} onEstado={setApisConectadas} />}
            {section === 'sonido' && <SonidoSettings t={t} btnGhost={btnGhost} onEstado={setSonidoLibreActivo} />}

            {section === 'codex' && <CodexSettings selectedModel={selectedModel} setSelectedModel={setSelectedModel} />}

            {/* ============ CLAUDE CODE ============ */}
            {section === 'claude' && <ClaudeCodeSettings selectedModel={selectedModel} setSelectedModel={setSelectedModel} />}

            {/* ============ ANTIGRAVITY ============ */}
            {section === 'antigravity' && (
              <>
                <p className={`text-[13px] ${t.muted}`}>
                  La cuenta de Google con la que trabaja el agente. Si una se queda sin cuota, cambia a otra.
                </p>

                <Group t={t}
                  title={`Cuentas (${agyCuentas.length})`}
                >
                  {agyCuentas.length === 0 && (
                    <div className="px-4 py-6 text-center space-y-3">
                      <p className={`text-[13px] ${t.muted}`}>{cargandoAgyCuentas ? 'Buscando cuentas…' : 'Aún no hay ninguna cuenta.'}</p>
                      <button type="button" onClick={handleVincularIde} disabled={cargandoAgyCuentas} className={btnPrimary}>
                        <Zap className="w-4 h-4" />Usar la sesión de Antigravity
                      </button>
                    </div>
                  )}
                  {agyCuentas.map(c => {
                    const esActiva = c.email.toLowerCase() === (agyCuentaActiva || '').toLowerCase();
                    const agotada = c.estadoCuota?.disponible === false;
                    const comprobando = comprobandoEmail?.toLowerCase() === c.email.toLowerCase();
                    return (
                      <div key={c.id || c.email} className="flex items-center gap-3 px-4 py-3">
                        <div className={`relative w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-semibold flex-shrink-0 overflow-hidden ${t.ghost}`}>
                          {(c.nombre || c.email).charAt(0).toUpperCase()}
                          {c.picture && <img src={c.picture} alt="" referrerPolicy="no-referrer" onError={e => { e.currentTarget.style.display = 'none'; }} className="absolute inset-0 w-full h-full object-cover" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[13px] font-medium truncate">{c.nombre || c.email}</span>
                            {esActiva && <span className="text-[11px] px-1.5 rounded bg-amber-500/15 text-amber-500">En uso</span>}
                          </div>
                          <div className={`text-xs truncate ${t.muted}`}>
                            {c.email}
                            {' · '}
                            {agotada
                              ? <span className="text-rose-400">Sin cuota{c.estadoCuota?.agotadaHasta ? `, vuelve hacia las ${horaCorta(c.estadoCuota.agotadaHasta)}` : c.estadoCuota?.resetsIn ? `, vuelve en ${c.estadoCuota.resetsIn}` : ''}</span>
                              : <span>{c.estadoCuota?.mensaje || 'Cuota disponible'}</span>}
                          </div>
                        </div>
                        <button type="button" onClick={() => handleComprobarCuota(c.email)} disabled={comprobando} title="Comprobar cuota" aria-label="Comprobar cuota" className={`w-8 h-8 rounded-lg flex items-center justify-center ${t.navOff}`}>
                          <RefreshCw className={`w-3.5 h-3.5 ${comprobando ? 'animate-spin' : ''}`} />
                        </button>
                        {!esActiva && <button type="button" onClick={() => handleSeleccionarAgyCuenta(c.email)} className={btnGhost}>Usar</button>}
                        {agyCuentas.length > 1 && (
                          <button type="button" onClick={() => handleEliminarCuenta(c.email)} title="Quitar cuenta" aria-label="Quitar cuenta" className={`w-8 h-8 rounded-lg flex items-center justify-center ${t.navOff} hover:!text-rose-400`}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </Group>

                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={handleIniciarOAuth} className={btnGhost}><Plus className="w-4 h-4" />Añadir cuenta de Google</button>
                  <button type="button" onClick={handleVincularIde} disabled={cargandoAgyCuentas} className={btnGhost}><Zap className="w-3.5 h-3.5" />Importar sesión del IDE</button>
                  <button type="button" onClick={() => setMostrarConfigOAuth(v => !v)} className={`${btnGhost} ml-auto`}><Key className="w-3.5 h-3.5" />Credenciales propias</button>
                </div>

                {oauthFeedback && <div className="rounded-lg px-3 py-2 text-[13px] bg-emerald-500/10 text-emerald-500">{oauthFeedback}</div>}

                {mostrarConfigOAuth && (
                  <Group t={t} title="Proyecto propio de Google Cloud" footer="Opcional. Sin esto, TRAMA usa las credenciales que detecta en tu Mac.">
                    <div className="p-4 grid grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className={`text-xs ${t.muted}`}>Client ID</span>
                        <input type="text" value={customClientId} onChange={e => setCustomClientId(e.target.value)} placeholder="123456789-xyz.apps.googleusercontent.com" className={inputCls} />
                      </label>
                      <label className="space-y-1">
                        <span className={`text-xs ${t.muted}`}>Client Secret</span>
                        <input type="password" value={customClientSecret} onChange={e => setCustomClientSecret(e.target.value)} placeholder={configOAuth.tieneClientSecret ? 'Guardado' : 'GOCSPX-…'} className={inputCls} />
                      </label>
                      <div className="col-span-2 flex justify-end">
                        <button type="button" onClick={handleGuardarConfigOAuth} disabled={guardandoConfigOAuth} className={btnGhost}>{guardandoConfigOAuth ? 'Guardando…' : 'Guardar'}</button>
                      </div>
                    </div>
                  </Group>
                )}

                <Group t={t} title={agyTier?.name ? `Modelo · ${agyTier.name}` : 'Modelo'}>
                  {(agyModels.length ? agyModels.map(m => ({
                    id: m.id,
                    name: m.name,
                    description: ANTIGRAVITY_MODELS.find(f => f.id === m.id)?.description || (m.efforts?.length ? `Razonamiento: ${m.efforts.map(e => effortLabel(e.id)).join(' · ')}` : m.description)
                  })) : ANTIGRAVITY_MODELS).map(m => (
                    <label key={m.id} className={`flex items-center gap-3 px-4 py-2.5 cursor-pointer ${darkMode ? 'hover:bg-white/[0.03]' : 'hover:bg-zinc-50'}`}>
                      <input type="radio" name="agyModel" className="accent-amber-500" checked={selectedModel === m.id} onChange={() => setSelectedModel(m.id)} />
                      <span className="text-[13px] font-medium w-40">{m.name}</span>
                      <span className={`text-xs ${t.muted}`}>{m.description}</span>
                    </label>
                  ))}
                </Group>
              </>
            )}

            {/* ============ VOZ ============ */}
            {section === 'voz' && (
              <>
                <p className={`text-[13px] ${t.muted}`}>
                  Conecta ElevenLabs (v4 con emociones), usa VoiceStudio local en tu Mac como motor gratis sin tokens o respaldo automático, o genera gratis con Google AI Studio.
                </p>

                {/* --- ELEVENLABS CONECTOR --- */}
                <Group
                  t={t}
                  title="ElevenLabs · Voces y Voces Personalizadas"
                  footer="Tu API Key se guarda solo en este Mac (permisos 0600) y se sincroniza automáticamente con APIs de recursos. Antes de generar, TRAMA verifica tus tokens disponibles."
                >
                  {elevenStatus?.conectado ? (
                    <>
                      <Row
                        t={t}
                        title={
                          <span className="inline-flex items-center gap-2">
                            ElevenLabs
                            <Status t={t} ok>Conectada</Status>
                            {elevenStatus.suscripcion?.tier && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 uppercase font-semibold">
                                Plan {elevenStatus.suscripcion.tier}
                              </span>
                            )}
                          </span>
                        }
                        hint={
                          <span className="font-mono">
                            {elevenStatus.muestraClave}
                            {elevenStatus.origenClave === 'apis-recursos' ? ' · detectada desde APIs de recursos' : ''}
                            {' · '}
                            {elevenStatus.voces.length} voces ({elevenStatus.vocesPersonalizadas} {elevenStatus.vocesPersonalizadas === 1 ? 'personalizada' : 'personalizadas'})
                          </span>
                        }
                      >
                        <button
                          type="button"
                          disabled={!!elevenBusy}
                          onClick={async () => {
                            setElevenBusy('refresh');
                            setElevenMsg(null);
                            try {
                              const d = await postJson('/api/elevenlabs/refrescar');
                              setElevenStatus(d);
                              window.dispatchEvent(new CustomEvent('trama_elevenlabs_updated', { detail: d }));
                              setElevenMsg({ ok: !!d.conectado, text: d.conectado ? 'Cuota y voces actualizadas.' : (d.error || 'No se pudo actualizar.') });
                            } finally {
                              setElevenBusy('');
                            }
                          }}
                          className={btnGhost}
                        >
                          {elevenBusy === 'refresh' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                          Actualizar
                        </button>
                        <button
                          type="button"
                          disabled={!!elevenBusy}
                          onClick={async () => {
                            if (!window.confirm('¿Desconectar ElevenLabs de la sección Voz?')) return;
                            setElevenBusy('disconnect');
                            setElevenMsg(null);
                            try {
                              const d = await postJson('/api/elevenlabs/conectar', undefined, 'DELETE');
                              setElevenStatus(d);
                              window.dispatchEvent(new CustomEvent('trama_elevenlabs_updated', { detail: d }));
                              setElevenMsg({ ok: true, text: 'ElevenLabs desconectado.' });
                            } finally {
                              setElevenBusy('');
                            }
                          }}
                          className={btnGhost}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Desconectar
                        </button>
                      </Row>

                      {/* Barra de tokens / caracteres disponibles */}
                      {elevenStatus.suscripcion && (
                        <div className="px-4 py-3 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium">
                              Tokens disponibles:{' '}
                              <strong className={elevenStatus.suscripcion.disponibles < 500 ? 'text-amber-500' : 'text-emerald-500'}>
                                {elevenStatus.suscripcion.disponibles.toLocaleString('es')}
                              </strong>{' '}
                              <span className={t.muted}>de {elevenStatus.suscripcion.limite.toLocaleString('es')}</span>
                            </span>
                            <span className={`font-mono ${t.faint}`}>
                              {elevenStatus.suscripcion.usados.toLocaleString('es')} usados ({elevenStatus.suscripcion.porcentajeUsado}%)
                            </span>
                          </div>
                          <div className={`h-1.5 rounded-full overflow-hidden ${t.track}`}>
                            <div
                              className={`h-full rounded-full transition-all ${
                                elevenStatus.suscripcion.porcentajeUsado >= 90
                                  ? 'bg-rose-500'
                                  : elevenStatus.suscripcion.porcentajeUsado >= 75
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-500'
                              }`}
                              style={{ width: `${Math.min(100, elevenStatus.suscripcion.porcentajeUsado)}%` }}
                            />
                          </div>
                          <div className={`flex items-center justify-between text-[11px] ${t.faint}`}>
                            <span>
                              {elevenStatus.suscripcion.renuevaEn
                                ? `Renueva el ${new Date(elevenStatus.suscripcion.renuevaEn).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}`
                                : 'Suscripción activa'}
                            </span>
                            <span>
                              Ranuras de voz personalizada: {elevenStatus.suscripcion.vocesUsadas}/{elevenStatus.suscripcion.limiteVoces || '—'}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Resumen de voces personalizadas / guardadas */}
                      {elevenStatus.voces.some(v => v.esGuardada) && (
                        <div className="px-4 py-3 space-y-1.5">
                          <div className={`text-xs font-medium ${t.muted}`}>Tus voces personalizadas y biblioteca</div>
                          <div className="flex flex-wrap gap-1.5">
                            {elevenStatus.voces.filter(v => v.esGuardada).slice(0, 10).map(v => (
                              <span
                                key={v.voiceId}
                                className={`text-[11px] px-2 py-0.5 rounded-full border ${
                                  v.esPersonalizada
                                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-400 font-semibold'
                                    : `${t.card} ${t.muted}`
                                }`}
                              >
                                {v.nombre}{v.esPersonalizada ? ' ★' : ''}{v.idioma ? ` · ${v.idioma.toUpperCase()}` : ''}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Modelo por defecto */}
                      <Row
                        t={t}
                        title="Modelo por defecto"
                        hint="Eleven v4 y v4 Turbo son los más humanos y soportan emociones [tags] en +90 idiomas."
                      >
                        <select
                          value={elevenStatus.modeloPorDefecto || 'eleven_v4'}
                          onChange={async (e) => {
                            const nextModel = e.target.value;
                            setElevenStatus(prev => prev ? { ...prev, modeloPorDefecto: nextModel } : prev);
                            await postJson('/api/elevenlabs/config', { modeloPorDefecto: nextModel }).catch(() => {});
                            window.dispatchEvent(new CustomEvent('trama_elevenlabs_updated'));
                          }}
                          className={`${inputCls} !w-64 !font-sans`}
                        >
                          {(elevenStatus.modelos || []).map(m => (
                            <option key={m.id} value={m.id}>
                              {m.nombre}{m.soportaEmociones ? ' · Emociones [tags]' : ''}
                            </option>
                          ))}
                        </select>
                      </Row>

                      {/* Emociones automáticas v4 */}
                      <Row
                        t={t}
                        title="Inyectar emociones automáticamente (Eleven v4)"
                        hint="Añade etiquetas [urgent], [curious], [excited], [softly], [laughs warmly] al guion antes de sintetizar para que la voz suene humana."
                      >
                        <Switch
                          t={t}
                          on={elevenStatus.autoEmociones !== false}
                          label="Inyectar emociones automáticamente en ElevenLabs v4"
                          onChange={async (v) => {
                            setElevenStatus(prev => prev ? { ...prev, autoEmociones: v } : prev);
                            await postJson('/api/elevenlabs/config', { autoEmociones: v }).catch(() => {});
                            window.dispatchEvent(new CustomEvent('trama_elevenlabs_updated'));
                          }}
                        />
                      </Row>
                    </>
                  ) : (
                    <Row
                      t={t}
                      title="Sin conectar"
                      hint={elevenStatus?.error || 'Conecta tu API Key de ElevenLabs para usar tus voces clonadas/creadas y controlar tu saldo de tokens.'}
                    >
                      {elevenStatus?.hayClaveEnRecursos && (
                        <button
                          type="button"
                          disabled={!!elevenBusy}
                          onClick={async () => {
                            setElevenBusy('relink');
                            setElevenMsg(null);
                            try {
                              const d = await postJson('/api/elevenlabs/usar-clave-recursos');
                              setElevenStatus(d);
                              window.dispatchEvent(new CustomEvent('trama_elevenlabs_updated', { detail: d }));
                              setElevenMsg({ ok: !!d.conectado, text: d.conectado ? 'Conectada usando tu clave guardada.' : (d.error || 'No se pudo conectar.') });
                            } finally {
                              setElevenBusy('');
                            }
                          }}
                          className={btnPrimary}
                        >
                          {elevenBusy === 'relink' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                          Usar clave guardada
                        </button>
                      )}
                    </Row>
                  )}

                  {/* Input para conectar o cambiar API Key de ElevenLabs */}
                  <div className="px-4 py-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-medium">
                        {elevenStatus?.conectado ? 'Cambiar API Key de ElevenLabs' : 'Conectar con API Key de ElevenLabs'}
                      </span>
                      <a
                        href="https://elevenlabs.io/app/settings/api-keys"
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-amber-500 underline inline-flex items-center gap-0.5"
                      >
                        Sacar API Key<ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <input
                          type={showElevenKey ? 'text' : 'password'}
                          value={elevenKeyInput}
                          onChange={e => setElevenKeyInput(e.target.value)}
                          placeholder="sk_…"
                          autoComplete="off"
                          spellCheck={false}
                          className={`${inputCls} pr-9`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowElevenKey(v => !v)}
                          aria-label={showElevenKey ? 'Ocultar' : 'Mostrar'}
                          className={`absolute right-2 top-1/2 -translate-y-1/2 ${t.faint}`}
                        >
                          {showElevenKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={!elevenKeyInput.trim() || !!elevenBusy}
                        onClick={async () => {
                          setElevenBusy('save');
                          setElevenMsg(null);
                          try {
                            const d = await postJson('/api/elevenlabs/conectar', { apiKey: elevenKeyInput.trim() });
                            if (!d.success) {
                              setElevenMsg({ ok: false, text: d.error || 'ElevenLabs rechazó la clave.' });
                            } else {
                              setElevenStatus(d);
                              setElevenKeyInput('');
                              setElevenMsg({ ok: true, text: `Conectada · ${d.suscripcion?.disponibles?.toLocaleString('es') ?? 0} tokens disponibles y ${d.voces?.length ?? 0} voces cargadas.` });
                              window.dispatchEvent(new CustomEvent('trama_elevenlabs_updated', { detail: d }));
                            }
                          } finally {
                            setElevenBusy('');
                          }
                        }}
                        className={btnPrimary}
                      >
                        {elevenBusy === 'save' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Key className="w-3.5 h-3.5" />}
                        Probar y conectar
                      </button>
                    </div>
                    {elevenMsg && (
                      <p role="status" className={`text-xs ${elevenMsg.ok ? 'text-emerald-500' : 'text-amber-500'}`}>
                        {elevenMsg.text}
                      </p>
                    )}
                  </div>
                </Group>

                {/* --- VOICESTUDIO LOCAL CONECTOR --- */}
                <Group
                  t={t}
                  title="VoiceStudio · Clonación Local (0 tokens · Respaldo automático)"
                  footer="Corre 100% en tu Mac con Apple Silicon (OmniVoice / Metal). Si ElevenLabs no tiene tokens o falla, TRAMA cambia sola a la voz clonada equivalente (por ejemplo Bity → Bity) sin frenar tu video."
                >
                  <Row
                    t={t}
                    title={
                      <span className="inline-flex items-center gap-2">
                        VoiceStudio Local
                        <Status t={t} ok={Boolean(vsStatus?.ejecutando && vsStatus?.modeloListo)}>
                          {vsStatus?.ejecutando
                            ? vsStatus.modeloListo ? 'Listo' : 'Descargando modelo…'
                            : vsStatus?.incompleta ? 'Instalación incompleta'
                            : vsStatus?.etapa === 'installing' || vsStatus?.etapa === 'setup_required' ? 'Configuración pendiente'
                            : vsStatus?.instalado ? 'Instalado (en reposo)' : 'No instalado'}
                        </Status>
                        {vsStatus?.motorActivo && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-mono">
                            {vsStatus.motorActivo}
                          </span>
                        )}
                      </span>
                    }
                    hint={
                      vsStatus?.ejecutando
                        ? `${vsStatus.url} · ${vsStatus.vocesClonadas} voz(ces) clonada(s) · 0 tokens por generación`
                        : vsStatus?.etapa === 'installing'
                          ? 'VoiceStudio está instalando su entorno local (varios GB). Espera a que termine en su ventana.'
                        : vsStatus?.etapa === 'setup_required'
                          ? 'VoiceStudio necesita terminar su instalación: ábrelo y sigue sus pasos. En Windows puede pedir «Microsoft Visual C++ Redistributable (x64)».'
                        : vsStatus?.incompleta
                          ? `Falta ${vsStatus.exeEsperado || 'el ejecutable de VoiceStudio'}. Reinstálalo con «Descargar VoiceStudio» o elige dónde está.`
                        : vsStatus?.instalado
                          ? `${vsStatus.appPath || 'VoiceStudio'} · Se enciende en segundo plano al generar o con «Iniciar». La primera vez, ábrelo y pulsa «Instalar entorno local».`
                          : 'Instala VoiceStudio desde github.com/debpalash/VoiceStudio o indica una URL remota abajo.'
                    }
                  >
                    <div className="flex items-center gap-1.5">
                      {!vsStatus?.ejecutando && vsStatus?.instalado && !vsStatus?.incompleta && (
                        <button
                          type="button"
                          disabled={!!vsBusy}
                          onClick={async () => {
                            setVsBusy('start');
                            setVsMsg(null);
                            try {
                              const d = await postJson('/api/voicestudio/iniciar');
                              if (d?.success) {
                                setVsStatus(d);
                                setVsMsg({ ok: true, text: `VoiceStudio activo en ${d.url} (${d.voces?.length || 0} voces listas).` });
                                window.dispatchEvent(new CustomEvent('trama_voicestudio_updated', { detail: d }));
                              } else {
                                setVsMsg({ ok: false, text: d?.error || 'No se pudo iniciar VoiceStudio.' });
                              }
                            } finally {
                              setVsBusy('');
                            }
                          }}
                          className={btnPrimary}
                        >
                          {vsBusy === 'start' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Power className="w-3.5 h-3.5" />}
                          Iniciar
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!!vsBusy}
                        onClick={async () => {
                          setVsBusy('refresh');
                          try { await refreshVoiceStudioStatus(true); } finally { setVsBusy(''); }
                        }}
                        className={btnGhost}
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${vsBusy === 'refresh' ? 'animate-spin' : ''}`} />
                        Actualizar
                      </button>
                      {/* VoiceStudio installed somewhere TRAMA does not look: let the user point at it. */}
                      <button
                        type="button"
                        disabled={!!vsBusy}
                        title="Elige VoiceStudio.app (Mac), VoiceStudio.exe o su carpeta (Windows) o el AppImage (Linux)"
                        onClick={async () => {
                          const native = (window as any).tramaNative;
                          const ruta: string | null = native?.selectApp
                            ? await native.selectApp({ titulo: 'Buscar VoiceStudio', nombre: 'VoiceStudio' })
                            : prompt('Ruta completa de VoiceStudio (la app, el ejecutable o su carpeta):', vsStatus?.appPath || '');
                          if (!ruta) return;
                          setVsBusy('ubicacion');
                          setVsMsg(null);
                          try {
                            const d = await postJson('/api/voicestudio/config', { rutaManual: ruta });
                            if (d?.success) {
                              setVsStatus(d);
                              setVsMsg({ ok: true, text: `VoiceStudio encontrado en ${d.appPath || d.cliPath || ruta}.` });
                              window.dispatchEvent(new CustomEvent('trama_voicestudio_updated', { detail: d }));
                            } else {
                              setVsMsg({ ok: false, text: d?.error || 'No encontré VoiceStudio en esa ubicación.' });
                            }
                          } catch (e: any) {
                            setVsMsg({ ok: false, text: e.message });
                          } finally {
                            setVsBusy('');
                          }
                        }}
                        className={btnGhost}
                      >
                        <FolderSearch className="w-3.5 h-3.5" />
                        {vsStatus?.instalado ? 'Cambiar ubicación' : 'Buscar ubicación…'}
                      </button>
                      {(!vsStatus?.instalado || vsStatus?.incompleta) && (
                        <button
                          type="button"
                          onClick={() => {
                            const url = vsStatus?.urlDescarga || 'https://github.com/debpalash/VoiceStudio/releases/latest';
                            const native = (window as any).tramaNative;
                            if (native?.openExternal) native.openExternal(url);
                            else window.open(url, '_blank', 'noopener');
                          }}
                          className={btnPrimary}
                        >
                          <Download className="w-3.5 h-3.5" />
                          Descargar VoiceStudio
                        </button>
                      )}
                    </div>
                  </Row>

                  <Row
                    t={t}
                    title={
                      <span className="inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                        Respaldo automático si ElevenLabs no está disponible
                      </span>
                    }
                    hint="Cuando ElevenLabs no tenga tokens suficientes o falle la conexión, usa VoiceStudio local automáticamente con tu voz equivalente (ej. Bity)."
                  >
                    <Switch
                      t={t}
                      on={vsStatus?.respaldoAutomaticoElevenLabs !== false}
                      label="Respaldo automático con VoiceStudio cuando falla ElevenLabs"
                      onChange={async (v) => {
                        setVsStatus(prev => prev ? { ...prev, respaldoAutomaticoElevenLabs: v } : prev);
                        await postJson('/api/voicestudio/config', { respaldoAutomaticoElevenLabs: v }).catch(() => {});
                        window.dispatchEvent(new CustomEvent('trama_voicestudio_updated'));
                      }}
                    />
                  </Row>

                  {/* Selector de motor TTS local (OmniVoice 24 kHz vs VoxCPM2 48 kHz + Emociones MPS) */}
                  {vsStatus?.ejecutando && vsStatus.motores && vsStatus.motores.length > 0 && (
                    <Row
                      t={t}
                      title="Motor TTS local (Apple Silicon)"
                      hint="VoxCPM2 (48 kHz MPS) añade dirección emocional en español tipo ElevenLabs; OmniVoice (24 kHz) soporta 600+ idiomas y etiquetas [laughter]/[sigh]."
                    >
                      <select
                        value={vsStatus.motorActivo || 'omnivoice'}
                        disabled={!!vsBusy}
                        onChange={async (e) => {
                          const motor = e.target.value;
                          setVsBusy('motor');
                          setVsMsg(null);
                          try {
                            const d = await postJson('/api/voicestudio/motor', { motor });
                            if (d?.success) {
                              setVsStatus(d);
                              setVsMsg({ ok: true, text: `Motor local activo: ${d.motorActivo} (${motor === 'voxcpm2' ? '48 kHz + dirección emocional MPS' : 'listo'}).` });
                              window.dispatchEvent(new CustomEvent('trama_voicestudio_updated', { detail: d }));
                            } else {
                              setVsMsg({ ok: false, text: d?.error || 'No se pudo cambiar de motor.' });
                            }
                          } finally {
                            setVsBusy('');
                          }
                        }}
                        className={`${inputCls} !w-64 !font-sans`}
                      >
                        {vsStatus.motores
                          .filter((m) => ['omnivoice', 'voxcpm2', 'mlx-audio'].includes(m.id) || m.clona)
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.id === 'voxcpm2'
                                ? 'VoxCPM2 · 48 kHz + Emociones (MPS)'
                                : m.id === 'omnivoice'
                                  ? 'OmniVoice · 24 kHz + 600 idiomas (MPS)'
                                  : `${m.nombre}${m.emociones ? ' · Emociones' : ''}`}
                            </option>
                          ))}
                      </select>
                    </Row>
                  )}

                  {/* Lista de voces clonadas locales */}
                  {vsStatus?.voces && vsStatus.voces.length > 0 && (
                    <div className="px-4 py-3 space-y-2">
                      <div className={`text-xs font-medium ${t.muted}`}>Voces disponibles en VoiceStudio</div>
                      <div className="flex flex-wrap gap-2">
                        {vsStatus.voces.map((v) => (
                          <div
                            key={v.id}
                            className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full border ${
                              v.esClonada
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-semibold'
                                : `${t.card} ${t.muted}`
                            }`}
                          >
                            <span>{v.nombre}{v.esClonada ? ' ★' : ''} · {v.idioma}</span>
                            {v.audioUrl && (
                              <button
                                type="button"
                                onClick={() => toggleVsPreview(v.id, v.audioUrl)}
                                className="p-0.5 rounded-full hover:bg-white/10"
                                title="Escuchar muestra"
                              >
                                {vsPlayingId === v.id ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Clonar nueva voz desde audio en 1 paso */}
                  <div className="px-4 py-3 space-y-2">
                    <div className="text-[12px] font-semibold">Clonar nueva voz en VoiceStudio (muestra limpia de 10–15 s)</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={vsCloneName}
                        onChange={(e) => setVsCloneName(e.target.value)}
                        placeholder="Nombre de la voz (ej. Bity, Narrador…)"
                        className={`${inputCls} !font-sans`}
                      />
                      <label className={`${btnGhost} cursor-pointer justify-center truncate`}>
                        <Upload className="w-3.5 h-3.5 flex-shrink-0" />
                        <span className="truncate">{vsCloneFile ? vsCloneFile.name : 'Elegir audio (.wav / .mp3 / .m4a)'}</span>
                        <input
                          type="file"
                          accept="audio/*,video/*,.wav,.mp3,.m4a,.mp4"
                          className="hidden"
                          onChange={(e) => setVsCloneFile(e.target.files?.[0] || null)}
                        />
                      </label>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={vsCloneRefText}
                        onChange={(e) => setVsCloneRefText(e.target.value)}
                        placeholder="Transcripción exacta del audio (opcional, mejora mucho la clonación)"
                        className={`${inputCls} flex-1 !font-sans`}
                      />
                      <button
                        type="button"
                        disabled={!vsCloneName.trim() || !vsCloneFile || !!vsBusy}
                        onClick={async () => {
                          if (!vsCloneFile || !vsCloneName.trim()) return;
                          setVsBusy('clone');
                          setVsMsg(null);
                          try {
                            const b64 = await new Promise<string>((ok, mal) => {
                              const rd = new FileReader();
                              rd.onload = () => ok(String(rd.result || ''));
                              rd.onerror = () => mal(new Error('No se pudo leer el archivo'));
                              rd.readAsDataURL(vsCloneFile);
                            });
                            const d = await postJson('/api/voicestudio/clonar', {
                              nombre: vsCloneName.trim(),
                              audioBase64: b64,
                              audioFilename: vsCloneFile.name,
                              refText: vsCloneRefText.trim(),
                              idioma: 'Spanish'
                            });
                            if (!d?.success) {
                              setVsMsg({ ok: false, text: d?.error || 'No se pudo clonar la voz.' });
                            } else {
                              setVsStatus(d);
                              setVsCloneName('');
                              setVsCloneRefText('');
                              setVsCloneFile(null);
                              setVsMsg({ ok: true, text: `Voz «${d.perfil?.nombre || 'nueva'}» clonada y lista en VoiceStudio.` });
                              window.dispatchEvent(new CustomEvent('trama_voicestudio_updated', { detail: d }));
                            }
                          } finally {
                            setVsBusy('');
                          }
                        }}
                        className={btnPrimary}
                      >
                        {vsBusy === 'clone' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
                        Clonar voz
                      </button>
                    </div>
                    {vsMsg && (
                      <p role="status" className={`text-xs ${vsMsg.ok ? 'text-emerald-400' : 'text-amber-400'}`}>
                        {vsMsg.text}
                      </p>
                    )}
                  </div>

                  {/* URL personalizada opcional */}
                  <div className="px-4 py-3 flex items-center gap-2">
                    <input
                      type="text"
                      value={vsUrlInput}
                      onChange={(e) => setVsUrlInput(e.target.value)}
                      placeholder="URL local o remota (auto: http://127.0.0.1:3900)"
                      className={`${inputCls} flex-1`}
                    />
                    <button
                      type="button"
                      disabled={!!vsBusy}
                      onClick={async () => {
                        setVsBusy('url');
                        try {
                          const d = await postJson('/api/voicestudio/config', { urlPersonalizada: vsUrlInput.trim() });
                          if (d?.success) {
                            setVsStatus(d);
                            window.dispatchEvent(new CustomEvent('trama_voicestudio_updated', { detail: d }));
                            setVsMsg({ ok: true, text: 'URL de VoiceStudio guardada.' });
                          }
                        } finally {
                          setVsBusy('');
                        }
                      }}
                      className={btnGhost}
                    >
                      Guardar URL
                    </button>
                  </div>
                </Group>

                <Group t={t} title="Cuentas de Google AI Studio (Gratis)" footer="Se usa la cuenta «En uso»; cuando una llega a su límite de Google (429), pasa sola a la siguiente y vuelve a ella cuando se libera. Google no informa de los créditos que quedan: se muestra el estado de cada cuenta y lo que generó hoy.">
                  {!(aiStudioStatus.cuentas || []).length && !aiStudioStatus.conectando && (
                    <div className={`px-4 py-3 text-[13px] ${t.muted}`}>Aún no hay ninguna cuenta. Se abre Chrome una vez para iniciar sesión.</div>
                  )}
                  {(aiStudioStatus.cuentas || []).map(c => (
                    <div key={c.id} className="flex items-center gap-3 px-4 py-3">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-semibold flex-shrink-0 ${t.ghost}`}>
                        {c.tipo === 'apikey' ? <Key className="w-3.5 h-3.5" /> : c.nombre.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[13px] font-medium truncate">{c.nombre}</span>
                          {c.activa && <span className="text-[11px] px-1.5 rounded bg-amber-500/15 text-amber-500">En uso</span>}
                        </div>
                        <div className={`text-xs truncate ${t.muted}`}>
                          {c.estado === 'agotada'
                            ? <span className="text-rose-400">{c.motivo || 'Sin cuota'}{c.agotadaHasta ? ` · vuelve hacia las ${horaCorta(c.agotadaHasta)}` : ''}</span>
                            : <span className="text-emerald-500">Disponible</span>}
                          {' · '}hoy: {c.hoy.audios} {c.hoy.audios === 1 ? 'audio' : 'audios'}{c.hoy.segundos ? ` (${duracionCorta(c.hoy.segundos)})` : ''}
                        </div>
                      </div>
                      {c.estado === 'agotada' && (
                        <button type="button" onClick={() => vozAction(`/api/voz/cuentas/${c.id}/liberar`)} title="Volver a intentarla ya" className={btnGhost}>Reintentar</button>
                      )}
                      {!c.activa && <button type="button" onClick={() => vozAction(`/api/voz/cuentas/${c.id}/activar`)} className={btnGhost}>Usar</button>}
                      <button type="button" onClick={() => postJson(`/api/voz/cuentas/${c.id}`, undefined, 'DELETE').then(d => { setAiStudioStatus(prev => ({ ...prev, ...d })); window.dispatchEvent(new CustomEvent('trama_voz_updated')); })} title="Quitar cuenta" aria-label="Quitar cuenta" className={`w-8 h-8 rounded-lg flex items-center justify-center ${t.navOff} hover:!text-rose-400`}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {aiStudioStatus.conectando && (
                    <div className={`flex items-center gap-2 px-4 py-3 text-[13px] ${t.muted}`}>
                      <Loader2 className="w-4 h-4 animate-spin text-amber-500" />Inicia sesión con la otra cuenta en la ventana de Chrome que se abrió. Se cerrará sola.
                    </div>
                  )}
                  {aiStudioStatus.error && <div className="px-4 py-2.5 text-xs text-rose-400">{aiStudioStatus.error}</div>}
                </Group>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={aiStudioStatus.conectando}
                    onClick={() => { setAiStudioStatus(prev => ({ ...prev, conectando: true, error: undefined })); postJson('/api/voz/conectar', { nueva: true }).then(d => setAiStudioStatus(prev => ({ ...prev, ...d, conectando: true }))); }}
                    className={btnPrimary}
                  >
                    <Plus className="w-4 h-4" />Añadir cuenta de Google
                  </button>
                  {!!aiStudioStatus.cuenta && <button type="button" onClick={() => vozAction('/api/voz/voces')} className={btnGhost}>Actualizar voces</button>}
                </div>

                <Group t={t} title="Añadir una clave de API de Gemini" footer="Opcional. Cada clave entra al grupo de arriba como una cuenta más y también rota cuando se agota.">
                  <div className="p-4 flex items-center gap-2">
                    <div className="relative flex-1">
                      <input
                        type={showGeminiKey ? 'text' : 'password'}
                        value={geminiApiKeyInput}
                        onChange={e => setGeminiApiKeyInput(e.target.value)}
                        placeholder="AIzaSy…"
                        className={`${inputCls} pr-9`}
                      />
                      <button type="button" onClick={() => setShowGeminiKey(v => !v)} aria-label={showGeminiKey ? 'Ocultar' : 'Mostrar'} className={`absolute right-2 top-1/2 -translate-y-1/2 ${t.faint}`}>
                        {showGeminiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={savingGeminiKey || !geminiApiKeyInput.trim()}
                      onClick={async () => {
                        setSavingGeminiKey(true);
                        try {
                          const d = await postJson('/api/voz/apikey', { apiKey: geminiApiKeyInput });
                          setAiStudioStatus(prev => ({ ...prev, ...d }));
                          setGeminiApiKeyInput('');
                          window.dispatchEvent(new CustomEvent('trama_voz_updated'));
                        } finally {
                          setSavingGeminiKey(false);
                        }
                      }}
                      className={btnGhost}
                    >
                      Añadir
                    </button>
                  </div>
                </Group>
              </>
            )}

            {/* ============ TRIPO 3D ============ */}
            {FEATURE_FLAGS.tripoAi && section === 'tripo3d' && (
              <>
                <p className={`text-[13px] ${t.muted}`}>
                  Genera modelos 3D con Tripo para usarlos en tus escenas. Los cambios se guardan solos.
                </p>

                <Group t={t}>
                  <Row t={t} title="Generar modelos con Tripo" hint="Si está apagado, solo se usan modelos procedurales.">
                    <Switch t={t} on={tripoConfig.enabled} onChange={v => updateTripo({ enabled: v })} label="Generar modelos con Tripo" />
                  </Row>
                  <Row t={t}
                    title="Imagen de referencia primero"
                    hint="Crea una imagen del objeto con Nano Banana y luego la convierte en 3D. Suele dar mejores resultados."
                  >
                    <Switch t={t} on={tripoConfig.useNanoBanana !== false} onChange={v => updateTripo({ useNanoBanana: v })} label="Imagen de referencia primero" />
                  </Row>
                </Group>

                <Group t={t} title="Cuenta">
                  <Row t={t}
                    title="Tripo Studio (web)"
                    hint={tripoWebStatus.conectado
                      ? <Status t={t} ok>Conectada{tripoWebStatus.tokens ? ` · ${tripoWebStatus.tokens} créditos` : ''}</Status>
                      : 'Usa los créditos de tu cuenta web, sin pagar la API.'}
                  >
                    <button type="button" disabled={connectingTripoWeb} onClick={handleConnectTripoWeb} className={tripoWebStatus.conectado ? btnGhost : btnPrimary}>
                      {connectingTripoWeb ? <><Loader2 className="w-3.5 h-3.5 animate-spin" />Abriendo Chrome…</> : tripoWebStatus.conectado ? 'Reconectar' : 'Conectar'}
                    </button>
                  </Row>
                  <div className="px-4 py-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-medium">Clave de API</span>
                      <a href="https://platform.tripo3d.ai" target="_blank" rel="noopener noreferrer" className="text-xs text-amber-500 hover:underline inline-flex items-center gap-1">
                        Conseguir una<ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type={showTripoKey ? 'text' : 'password'}
                          value={tripoConfig.apiKey}
                          onChange={e => { setTripoTestResult(null); updateTripo({ apiKey: e.target.value }); }}
                          placeholder="tsk_…"
                          className={`${inputCls} pr-9`}
                        />
                        <button type="button" onClick={() => setShowTripoKey(v => !v)} aria-label={showTripoKey ? 'Ocultar' : 'Mostrar'} className={`absolute right-2 top-1/2 -translate-y-1/2 ${t.faint}`}>
                          {showTripoKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      <button type="button" disabled={testingTripo || !tripoConfig.apiKey} onClick={handleTestTripo} className={btnGhost}>
                        {testingTripo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}Probar
                      </button>
                    </div>
                    {tripoTestResult && (
                      <p className={`text-xs ${tripoTestResult.success ? 'text-emerald-500' : 'text-rose-400'}`}>{tripoTestResult.message}</p>
                    )}
                  </div>
                </Group>

                <Group t={t} title="Calidad" footer={ws ? `Los modelos se guardan en ${prettyPath(ws.rootPath)}/modelos-3d` : undefined}>
                  <Row t={t} title="Versión del modelo">
                    <select value={tripoConfig.modelVersion} onChange={e => updateTripo({ modelVersion: e.target.value as TripoConfig['modelVersion'] })} className={`${inputCls} !w-52 !font-sans`}>
                      <option value="v3.1-20260211">H3.1 · máxima calidad</option>
                      <option value="v3.0-20250812">v3.0 · estable</option>
                      <option value="tripo-p2">Turbo P2 · rápido</option>
                    </select>
                  </Row>
                  <Row t={t} title="Formato">
                    <select value={tripoConfig.format} onChange={e => updateTripo({ format: e.target.value as TripoConfig['format'] })} className={`${inputCls} !w-52 !font-sans`}>
                      <option value="glb">GLB (recomendado)</option>
                      <option value="fbx">FBX · Blender, DaVinci</option>
                      <option value="obj">OBJ</option>
                      <option value="usdz">USDZ · Apple</option>
                    </select>
                  </Row>
                  <Row t={t} title="Resolución de texturas">
                    <select value={tripoConfig.textureResolution} onChange={e => updateTripo({ textureResolution: Number(e.target.value) as TripoConfig['textureResolution'] })} className={`${inputCls} !w-52 !font-sans`}>
                      <option value={1024}>1024 px</option>
                      <option value={2048}>2048 px</option>
                      <option value={4096}>4096 px</option>
                    </select>
                  </Row>
                  <Row t={t} title="Materiales PBR" hint="Rugosidad, relieve y brillo realistas.">
                    <Switch t={t} on={tripoConfig.pbr} onChange={v => updateTripo({ pbr: v })} label="Materiales PBR" />
                  </Row>
                </Group>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
