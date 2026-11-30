import { ActualizacionesCard } from './Actualizaciones';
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
  Download,
  ChevronDown,
  ChevronRight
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
const formatearResetsIn = (s?: string | null) =>
  String(s || '')
    .replace(/\bdays\b/gi, 'días')
    .replace(/\bday\b/gi, 'día')
    .replace(/\bhours\b/gi, 'horas')
    .replace(/\bhour\b/gi, 'hora')
    .replace(/\bminutes\b/gi, 'minutos')
    .replace(/\bminute\b/gi, 'minuto');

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
      navOn: 'bg-dark-elevated text-[#F4F1EC] ',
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
      navOn: 'bg-light-elevated text-[#141417] ',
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
    className={`relative w-9 h-5 rounded-full transition-colors flex-shrink-0 ${on ? 'bg-trama-500' : t.track}`}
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
  <span className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap flex-shrink-0 ${ok ? 'text-emerald-500' : t.muted}`}>
    <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${ok ? 'bg-emerald-500' : 'bg-zinc-500'}`} />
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
      <Group t={t} title="Biblioteca sin copyright">
        <Row
          t={t}
          title={
            <span className="inline-flex items-center gap-2 flex-wrap">
              <a href={catalogoUrl} target="_blank" rel="noreferrer" className="hover:underline inline-flex items-center gap-1">
                Openverse Audio<ExternalLink className={`w-3 h-3 ${t.faint}`} />
              </a>
              <Status t={t} ok={!cuenta?.error && (cuenta?.activa ?? true)}>
                {cuenta?.error ? 'Con error' : (cuenta?.activa ?? true) ? 'Activa · Gratis' : 'En pausa'}
              </Status>
            </span>
          }
          hint="Música y efectos libres. Sin cuenta ni API key."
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
          title="Licencia de música"
          hint={cuenta?.licencia === 'cc0'
            ? 'Solo dominio público (CC0).'
            : 'Uso comercial (CC0 + CC-BY).'}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!!ocupado}
              onClick={() => pedir('licencia', '/api/sonido/licencia', { method: 'POST', body: JSON.stringify({ licencia: 'comercial' }) })}
              className={`px-2.5 h-7 rounded-md text-xs font-medium transition-colors ${(cuenta?.licencia || 'comercial') === 'comercial' ? 'bg-trama-500 text-white' : t.ghost}`}
            >
              Comercial
            </button>
            <button
              type="button"
              disabled={!!ocupado}
              onClick={() => pedir('licencia', '/api/sonido/licencia', { method: 'POST', body: JSON.stringify({ licencia: 'cc0' }) })}
              className={`px-2.5 h-7 rounded-md text-xs font-medium transition-colors ${cuenta?.licencia === 'cc0' ? 'bg-trama-500 text-white' : t.ghost}`}
            >
              Solo CC0
            </button>
          </div>
        </Row>

        <Row
          t={t}
          title="Conexión"
          hint={`Última prueba: ${fecha(cuenta?.verificada)}`}
        >
          <button type="button" className={btnGhost} disabled={!!ocupado} onClick={() => pedir('verificar', '/api/sonido/verificar')}>
            {ocupado === 'verificar' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}Probar
          </button>
        </Row>
      </Group>
      {error && <p role="alert" className="text-[13px] text-rose-400">{error}</p>}

      {perfiles.length > 0 && (
        <Group t={t} title="Mezcla por estilo">
          {perfiles.map(p => (
            <Row
              key={p.id}
              t={t}
              title={p.nombre}
              hint={
                <span className="tabular-nums">
                  {POLITICA[p.musica] || p.musica} · {p.bajoVoz} dB voz / {p.hueco} dB silencios · {p.efectos.join(', ')}
                </span>
              }
            >
              <span className={`text-xs whitespace-nowrap ${t.faint}`}>{MONTAJE[p.montaje] || p.montaje}</span>
            </Row>
          ))}
        </Group>
      )}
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
        Opcionales. Sin claves, TRAMA usa bibliotecas gratuitas (LottieFiles, Iconify, Openverse y Wikimedia).
      </p>
      <Group t={t} title="Claves opcionales">
        {apis.map(a => (
          <div key={a.id} className="px-4 py-3 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[13px] font-medium inline-flex items-center gap-2 flex-wrap">
                  {a.nombre}
                  <Status t={t} ok={a.configurada}>{a.configurada ? 'Conectada' : 'Opcional'}</Status>
                </div>
                <div className={`text-xs mt-0.5 ${t.muted}`}>{a.para}</div>
                {a.configurada && <div className={`text-xs mt-0.5 font-mono ${t.faint}`}>{a.muestra}</div>}
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <a href={a.donde} target="_blank" rel="noreferrer" className="text-xs text-trama-400 underline inline-flex items-center gap-0.5">Sacar clave<ExternalLink className="w-3 h-3" /></a>
                {a.configurada && (
                  <>
                    <button type="button" className={btnGhost} disabled={!!ocupado} onClick={() => pedir(a.id, 'probar', `/api/apis-recursos/${a.id}/probar`, { method: 'POST' })}>
                      {ocupado === `probar:${a.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}Probar
                    </button>
                    <button type="button" className={btnGhost} disabled={!!ocupado} aria-label={`Borrar la clave de ${a.nombre}`} onClick={() => { if (window.confirm(`¿Borrar la clave de ${a.nombre} de este equipo?`)) pedir(a.id, 'borrar', `/api/apis-recursos/${a.id}`, { method: 'DELETE' }); }}>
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
              <button type="button" className={(valores[a.id] || '').trim() ? btnPrimary : btnGhost} disabled={!(valores[a.id] || '').trim() || !!ocupado} onClick={async () => { if (await pedir(a.id, 'guardar', `/api/apis-recursos/${a.id}`, { method: 'POST', body: JSON.stringify({ clave: valores[a.id].trim() }) })) setValores(v => ({ ...v, [a.id]: '' })); }}>
                {ocupado === `guardar:${a.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Key className="w-3.5 h-3.5" />}Guardar
              </button>
            </div>
            {estado[a.id] && <p role="status" className={`text-xs ${estado[a.id].ok ? 'text-emerald-500' : 'text-rose-400'}`}>{estado[a.id].texto}</p>}
          </div>
        ))}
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
  const [codexConectado, setCodexConectado] = useState(false);
  const [claudeConectado, setClaudeConectado] = useState(false);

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
  const [oauthFeedback, setOauthFeedback] = useState<{ ok: boolean; text: string; url?: string } | null>(null);
  const [conectandoOAuth, setConectandoOAuth] = useState(false);
  const [acpInstalacion, setAcpInstalacion] = useState<{
    fase: 'preparando' | 'descargando' | 'extrayendo' | 'listo';
    porcentaje: number;
    bytes?: number;
    total?: number;
    mensaje?: string;
  } | null>(null);
  const agyRef = useRef({ cuentas: agyCuentas, activa: agyCuentaActiva });
  agyRef.current = { cuentas: agyCuentas, activa: agyCuentaActiva };

  const flash = (text: string, ok = true, ms = 4000) => {
    setOauthFeedback({ ok, text });
    window.setTimeout(() => setOauthFeedback(prev => (prev?.text === text ? null : prev)), ms);
  };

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
        setAcpInstalacion(data.instalacionAcp || null);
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

  const abrirUrlOAuth = (url: string) => {
    const nat = (window as any).tramaNative;
    if (nat?.openExternal) {
      void nat.openExternal(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleIniciarOAuth = async () => {
    setConectandoOAuth(true);
    setOauthFeedback(null);
    let progresoTimer: number | null = null;
    let urlAbierta: string | null = null;
    const abrirSiNueva = (url?: string | null) => {
      if (!url || url === urlAbierta) return;
      urlAbierta = url;
      abrirUrlOAuth(url);
      setOauthFeedback({
        ok: true,
        text: 'Se abrió el navegador para iniciar sesión con Google.',
        url
      });
    };
    const consultarProgreso = async () => {
      try {
        const res = await fetch(`${API}/api/antigravity/estado-instalacion`);
        const d = await res.json();
        if (d.success) {
          setAcpInstalacion(d.estado || null);
          if (d.authUrl) abrirSiNueva(d.authUrl);
        }
      } catch {}
    };
    try {
      const abrirEnCliente = Boolean((window as any).tramaNative?.openExternal);
      setOauthFeedback({ ok: true, text: 'Iniciando Antigravity y preparando el enlace de Google…' });
      progresoTimer = window.setInterval(consultarProgreso, 400);
      void consultarProgreso();
      const data = await postJson('/api/antigravity/iniciar-oauth', { abrirEnCliente });
      if (progresoTimer !== null) {
        window.clearInterval(progresoTimer);
        progresoTimer = null;
      }
      setAcpInstalacion(null);
      if (!data.success) {
        setOauthFeedback({ ok: false, text: data.error || 'No se pudo iniciar sesión.' });
        return;
      }
      if (data.authUrl) {
        abrirSiNueva(data.authUrl);
      } else if (!urlAbierta) {
        setOauthFeedback({ ok: true, text: 'Antigravity está arrancando… esperando el enlace de Google.' });
      }
      const poll = window.setInterval(async () => {
        if (!urlAbierta) {
          try {
            const st = await (await fetch(`${API}/api/antigravity/estado-instalacion`)).json();
            if (st.success && st.authUrl) abrirSiNueva(st.authUrl);
          } catch {}
        }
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
            if (Array.isArray(d.models)) setAgyModels(d.models);
            if (d.tier !== undefined) setAgyTier(d.tier);
            window.dispatchEvent(new Event('trama-antigravity-updated'));
            flash('Cuenta de Google conectada.', true);
          }
        }
      }, 2000);
      window.setTimeout(() => window.clearInterval(poll), 180000);
    } catch (e: any) {
      setOauthFeedback({ ok: false, text: e.message || 'No se pudo iniciar sesión.' });
    } finally {
      if (progresoTimer !== null) window.clearInterval(progresoTimer);
      setAcpInstalacion(null);
      setConectandoOAuth(false);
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
        flash('Credenciales guardadas.', true);
      }
    } catch (e: any) {
      setOauthFeedback({ ok: false, text: e.message });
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
  const [mostrarCambiarElevenKey, setMostrarCambiarElevenKey] = useState(false);
  const [mostrarVsClonar, setMostrarVsClonar] = useState(false);
  const [mostrarVsUrl, setMostrarVsUrl] = useState(false);
  const [mostrarGeminiKeyForm, setMostrarGeminiKeyForm] = useState(false);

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
    fetch(`${API}/api/codex/status`).then(r => r.json()).then(d => setCodexConectado(Boolean(d.account))).catch(() => {});
    fetch(`${API}/api/claude-code/status`).then(r => r.json()).then(d => setClaudeConectado(Boolean(d.account))).catch(() => {});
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

  const navGroups: { title: string; items: { id: Section; label: string; icon: React.ElementType; badge?: boolean }[] }[] = [
    {
      title: 'IA · elige una',
      items: [
        { id: 'antigravity', label: 'Antigravity', icon: Cpu },
        { id: 'codex', label: 'ChatGPT · Codex', icon: Bot },
        { id: 'claude', label: 'Claude Code', icon: Bot }
      ]
    },
    {
      title: 'Audio',
      items: [
        { id: 'voz', label: 'Voz', icon: Mic },
        { id: 'sonido', label: 'Sonido', icon: Music }
      ]
    },
    {
      title: 'Creador',
      items: [
        { id: 'creador', label: 'Modo Creador', icon: Flame },
        ...(FEATURE_FLAGS.youtube ? [{ id: 'youtube' as Section, label: 'YouTube', icon: PlaySquare }] : [])
      ]
    },
    {
      title: 'Sistema',
      items: [
        { id: 'almacenamiento', label: 'Almacenamiento', icon: HardDrive, badge: ws?.disponible === false },
        { id: 'apis', label: 'APIs de recursos', icon: Layers },
        ...(FEATURE_FLAGS.tripoAi ? [{ id: 'tripo3d' as Section, label: 'Modelos 3D', icon: Box }] : [])
      ]
    }
  ];
  const nav = navGroups.flatMap(g => g.items);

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
      <div className={`w-full max-w-4xl h-[min(680px,88vh)] rounded-modal border overflow-hidden flex ${t.shell}`}>
        {/* Barra lateral */}
        <aside className={`w-56 flex-shrink-0 border-r flex flex-col ${t.side}`}>
          <div className="px-4 pt-5 pb-3">
            <h2 className="text-[14px] font-semibold tracking-tight">Opciones</h2>
          </div>
          <nav className="px-2 space-y-4 flex-1 overflow-y-auto pb-2">
            {navGroups.map((group) => (
              <div key={group.title} className="space-y-0.5">
                <div className={`px-2.5 pb-1 text-[11px] font-semibold ${t.faint}`}>
                  {group.title}
                </div>
                {group.items.map(({ id, label, icon: Icon, badge }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSection(id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 h-8 rounded-lg text-[13px] transition-colors ${section === id ? t.navOn : t.navOff}`}
                  >
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    <span className="flex-1 text-left truncate">{label}</span>
                    {badge && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
                    {id === 'antigravity' && agyCuentas.length > 0 && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                    {id === 'codex' && codexConectado && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                    {id === 'claude' && claudeConectado && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                    {id === 'tripo3d' && tripoConfig.enabled && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                    {id === 'creador' && creadorListo && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                    {id === 'youtube' && youtubeConectado && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                    {id === 'voz' && (Boolean(aiStudioStatus.cuenta || aiStudioStatus.tieneApiKey) || Boolean(elevenStatus?.conectado) || Boolean(vsStatus?.ejecutando)) && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                    {id === 'sonido' && sonidoLibreActivo && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                    {id === 'apis' && apisConectadas > 0 && <span className={`text-[11px] tabular-nums ${t.faint}`}>{apisConectadas}</span>}
                  </button>
                ))}
              </div>
            ))}
          </nav>
          {ws && (
            <button
              type="button"
              onClick={() => setSection('almacenamiento')}
              className={`m-2 p-2.5 rounded-lg text-left text-[11px] leading-snug ${t.navOff}`}
              title={ws.rootPath}
            >
              <div className={t.faint}>Carpeta</div>
              <div className="truncate font-medium">{ws.volumen}</div>
            </button>
          )}
        </aside>

        {/* Contenido */}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className={`h-14 px-6 flex items-center justify-between border-b flex-shrink-0 ${t.line}`}>
            <h1 className="text-[14px] font-semibold">{nav.find(n => n.id === section)?.label}</h1>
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
                {/* Carpeta actual */}
                <div className={`rounded-xl border p-4 ${t.card}`}>
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-slate-800 text-slate-300 flex items-center justify-center flex-shrink-0">
                      <HardDrive className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13px] font-semibold">{ws?.volumen || 'Cargando…'}</span>
                        {ws && (ws.disponible === false
                          ? <span className="inline-flex items-center gap-1 text-xs text-amber-500"><AlertTriangle className="w-3.5 h-3.5" />Disco desconectado</span>
                          : <Status t={t} ok>Conectado</Status>)}
                      </div>
                      <div className={`text-xs font-mono mt-1 truncate ${t.muted}`} title={ws?.rootPath}>{ws ? prettyPath(ws.rootPath) : ''}</div>
                      {ws?.espacio && (
                        <div className="mt-3">
                          <div className={`h-1.5 rounded-full overflow-hidden ${t.track}`}>
                            <div className="h-full bg-trama-500 rounded-full" style={{ width: `${usedPct}%` }} />
                          </div>
                          <div className={`text-xs mt-1.5 tabular-nums ${t.faint}`}>
                            {formatBytes(ws.espacio.libre)} libres de {formatBytes(ws.espacio.total)}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-4">
                    <button type="button" onClick={pickFolder} disabled={applying} className={btnPrimary}>
                      <FolderOpen className="w-4 h-4" />Cambiar carpeta…
                    </button>
                    {ws && (
                      <button type="button" onClick={() => openInFinder(ws.rootPath)} disabled={ws.disponible === false} className={btnGhost}>
                        <ExternalLink className="w-3.5 h-3.5" />Abrir carpeta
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
                  <Group t={t} title="Carpetas">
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

                <ActualizacionesCard btnGhost={btnGhost} mutedClass={t.muted} />
                <ComponentesOpcionalesCard t={t} btnGhost={btnGhost} darkMode={darkMode} />
              </>
            )}

            {/* ============ MODO CREADOR ============ */}
            {section === 'creador' && <CreadorSettings t={t} btnPrimary={btnPrimary} btnGhost={btnGhost} inputCls={inputCls} onEstado={setCreadorListo} onOpenMemoria={onOpenMemoria} />}
            {FEATURE_FLAGS.youtube && section === 'youtube' && <YouTubeSettings t={t} btnPrimary={btnPrimary} btnGhost={btnGhost} inputCls={inputCls} onEstado={setYoutubeConectado} />}

            {/* ============ CODEX ============ */}
            {section === 'apis' && <ApisRecursosSettings t={t} btnPrimary={btnPrimary} btnGhost={btnGhost} inputCls={inputCls} onEstado={setApisConectadas} />}
            {section === 'sonido' && <SonidoSettings t={t} btnGhost={btnGhost} onEstado={setSonidoLibreActivo} />}

            {section === 'codex' && <CodexSettings selectedModel={selectedModel} setSelectedModel={setSelectedModel} darkMode={darkMode} />}

            {/* ============ CLAUDE CODE ============ */}
            {section === 'claude' && <ClaudeCodeSettings selectedModel={selectedModel} setSelectedModel={setSelectedModel} darkMode={darkMode} />}

            {/* ============ ANTIGRAVITY ============ */}
            {section === 'antigravity' && (
              <>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <p className={`text-[13px] ${t.muted}`}>
                    Conecta tu cuenta de Google. Solo necesitas una IA conectada para usar TRAMA.
                  </p>
                  {agyCuentas.length > 0 && (
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button type="button" onClick={handleVincularIde} disabled={cargandoAgyCuentas} className={btnGhost}>
                        <Zap className="w-3.5 h-3.5" />
                        Detectar sesión
                      </button>
                      <button type="button" onClick={handleIniciarOAuth} disabled={conectandoOAuth} className={btnPrimary}>
                        {conectandoOAuth ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                        Añadir cuenta
                      </button>
                    </div>
                  )}
                </div>

                {acpInstalacion && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`rounded-xl px-4 py-3 space-y-2 border ${t.card}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[13px] font-medium truncate">
                        {acpInstalacion.fase === 'extrayendo'
                          ? 'Instalando servidor de Antigravity…'
                          : acpInstalacion.fase === 'descargando'
                            ? 'Descargando servidor oficial de Antigravity…'
                            : 'Preparando servidor de Antigravity…'}
                      </span>
                      <span className={`font-mono text-[12px] tabular-nums flex-shrink-0 ${t.muted}`}>
                        {acpInstalacion.total && acpInstalacion.total > 0
                          ? `${Math.round((acpInstalacion.bytes || 0) / 1048576)} / ${Math.round(acpInstalacion.total / 1048576)} MB · ${acpInstalacion.porcentaje}%`
                          : acpInstalacion.fase === 'extrayendo'
                            ? '100%'
                            : `${acpInstalacion.porcentaje}%`}
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label="Descarga del servidor de Antigravity"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={acpInstalacion.porcentaje}
                      className={`h-1.5 w-full rounded-full overflow-hidden ${t.track}`}
                    >
                      <div
                        className={`h-full rounded-full bg-trama-500 transition-[width] duration-200 ease-out ${
                          acpInstalacion.fase === 'preparando' || acpInstalacion.fase === 'extrayendo' ? 'animate-pulse' : ''
                        }`}
                        style={{
                          width: `${
                            acpInstalacion.fase === 'preparando'
                              ? 12
                              : acpInstalacion.fase === 'extrayendo'
                                ? 100
                                : Math.max(4, Math.min(100, acpInstalacion.porcentaje))
                          }%`
                        }}
                      />
                    </div>
                  </div>
                )}

                {oauthFeedback && !acpInstalacion && (
                  <div
                    role={oauthFeedback.ok ? 'status' : 'alert'}
                    className={`rounded-lg px-3 py-2 text-[13px] flex items-start gap-2 ${
                      oauthFeedback.ok
                        ? 'bg-emerald-500/10 text-emerald-400 '
                        : 'bg-rose-500/10 text-rose-400 '
                    }`}
                  >
                    {oauthFeedback.ok ? <Check className="w-4 h-4 mt-0.5 flex-shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />}
                    <div className="space-y-1">
                      <span>{oauthFeedback.text}</span>
                      {oauthFeedback.url && (
                        <div>
                          <button
                            type="button"
                            onClick={() => abrirUrlOAuth(oauthFeedback.url!)}
                            className="text-[12px] underline underline-offset-2 text-emerald-300 hover:text-emerald-200 cursor-pointer"
                          >
                            Si no se abrió, haz clic aquí para abrir Google en el navegador
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <Group t={t} title={`Cuentas (${agyCuentas.length})`}>
                  {agyCuentas.length === 0 && (
                    <div className="px-4 py-6 text-center space-y-3">
                      <p className={`text-[13px] ${t.muted}`}>
                        {cargandoAgyCuentas ? 'Buscando cuentas…' : 'Sin cuenta conectada.'}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button type="button" onClick={handleIniciarOAuth} disabled={conectandoOAuth || cargandoAgyCuentas} className={btnPrimary}>
                          {conectandoOAuth ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                          Conectar cuenta de Google
                        </button>
                        <button type="button" onClick={handleVincularIde} disabled={cargandoAgyCuentas || conectandoOAuth} className={btnGhost}>
                          <Zap className="w-3.5 h-3.5" />
                          Detectar sesión local
                        </button>
                      </div>
                    </div>
                  )}
                  {agyCuentas.length > 0 && (
                    <div className={`max-h-64 overflow-y-auto divide-y ${t.divide}`}>
                      {agyCuentas.map(c => {
                        const esActiva = c.email.toLowerCase() === (agyCuentaActiva || '').toLowerCase();
                        const agotada = c.estadoCuota?.disponible === false;
                        const comprobando = comprobandoEmail?.toLowerCase() === c.email.toLowerCase();
                        const resetTxt = formatearResetsIn(c.estadoCuota?.resetsIn);
                        return (
                          <div key={c.id || c.email} className="flex items-center gap-3 px-4 py-2.5">
                            <div className={`relative w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-semibold flex-shrink-0 overflow-hidden ${t.ghost}`}>
                              {(c.nombre || c.email || 'G').charAt(0).toUpperCase()}
                              {c.picture && <img src={c.picture} alt="" referrerPolicy="no-referrer" onError={e => { e.currentTarget.style.display = 'none'; }} className="absolute inset-0 w-full h-full object-cover" />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[13px] font-medium truncate">{c.nombre || c.email || 'Cuenta Google'}</span>
                                {esActiva && <span className="text-[11px] text-trama-400 font-medium">En uso</span>}
                              </div>
                              <div className={`text-xs truncate ${t.muted}`}>
                                {c.email ? `${c.email} · ` : ''}
                                {agotada
                                  ? <span className="text-rose-400">Sin cuota{c.estadoCuota?.agotadaHasta ? `, vuelve ${horaCorta(c.estadoCuota.agotadaHasta)}` : resetTxt ? `, vuelve en ${resetTxt}` : ''}</span>
                                  : <span>{c.estadoCuota?.mensaje || 'Disponible'}</span>}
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
                    </div>
                  )}
                </Group>

                {agyCuentas.length > 0 && (
                  <Group t={t} title={agyTier?.name ? `Modelo · ${agyTier.name}` : 'Modelo'}>
                    {(agyModels.length ? agyModels.map(m => ({
                      id: m.id,
                      name: m.name,
                      description: ANTIGRAVITY_MODELS.find(f => f.id === m.id)?.description || (m.efforts?.length ? `Razonamiento: ${m.efforts.map(e => effortLabel(e.id)).join(' · ')}` : m.description)
                    })) : ANTIGRAVITY_MODELS).map(m => (
                      <label key={m.id} className={`flex items-center gap-3 px-4 py-2.5 cursor-pointer ${darkMode ? 'hover:bg-white/[0.03]' : 'hover:bg-black/[0.02]'}`}>
                        <input type="radio" name="agyModel" className="accent-trama-500" checked={selectedModel === m.id} onChange={() => setSelectedModel(m.id)} />
                        <span className="text-[13px] font-medium w-44 flex-shrink-0 truncate">{m.name}</span>
                        <span className={`text-xs truncate ${t.muted}`}>{m.description}</span>
                      </label>
                    ))}
                  </Group>
                )}

                {/* Opciones avanzadas colapsables */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setMostrarConfigOAuth(v => !v)}
                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${t.faint} hover:${t.muted} transition-colors`}
                  >
                    {mostrarConfigOAuth ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    Opciones avanzadas · Credenciales OAuth propias
                  </button>
                  {mostrarConfigOAuth && (
                    <div className="mt-2">
                      <Group t={t} footer="Opcional. Solo si prefieres usar tu propio proyecto de Google Cloud.">
                        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="space-y-1">
                            <span className={`text-xs ${t.muted}`}>Client ID</span>
                            <input type="text" value={customClientId} onChange={e => setCustomClientId(e.target.value)} placeholder="123456789-xyz.apps.googleusercontent.com" className={inputCls} />
                          </label>
                          <label className="space-y-1">
                            <span className={`text-xs ${t.muted}`}>Client Secret</span>
                            <input type="password" value={customClientSecret} onChange={e => setCustomClientSecret(e.target.value)} placeholder={configOAuth.tieneClientSecret ? 'Guardado' : 'GOCSPX-…'} className={inputCls} />
                          </label>
                          <div className="sm:col-span-2 flex justify-end">
                            <button type="button" onClick={handleGuardarConfigOAuth} disabled={guardandoConfigOAuth} className={btnGhost}>{guardandoConfigOAuth ? 'Guardando…' : 'Guardar'}</button>
                          </div>
                        </div>
                      </Group>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* ============ VOZ ============ */}
            {section === 'voz' && (
              <>
                <p className={`text-[13px] ${t.muted}`}>
                  Conecta al menos un motor de voz. Los demás funcionan como respaldo opcional.
                </p>

                {/* --- ELEVENLABS CONECTOR --- */}
                <Group t={t} title="ElevenLabs · Voces de estudio">
                  {elevenStatus?.conectado ? (
                    <>
                      <div className="px-4 py-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                            <span className="text-[13px] font-semibold">ElevenLabs</span>
                            <Status t={t} ok>Conectada</Status>
                            {elevenStatus.suscripcion?.tier && (
                              <span className="text-[11px] text-trama-400 font-semibold whitespace-nowrap">
                                Plan {elevenStatus.suscripcion.tier}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <button
                              type="button"
                              disabled={!!elevenBusy}
                              title="Actualizar cuota y voces"
                              aria-label="Actualizar ElevenLabs"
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
                              className={`w-8 h-8 rounded-lg flex items-center justify-center ${t.ghost}`}
                            >
                              {elevenBusy === 'refresh' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              disabled={!!elevenBusy}
                              title="Desconectar"
                              aria-label="Desconectar ElevenLabs"
                              onClick={async () => {
                                if (!window.confirm('¿Desconectar ElevenLabs?')) return;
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
                              className={`w-8 h-8 rounded-lg flex items-center justify-center ${t.ghost} hover:!text-rose-400`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className={`text-xs font-mono tabular-nums ${t.muted}`}>
                          {elevenStatus.muestraClave} · {elevenStatus.voces.length} voces ({elevenStatus.vocesPersonalizadas} {elevenStatus.vocesPersonalizadas === 1 ? 'propia' : 'propias'})
                        </div>
                      </div>

                      {/* Barra de tokens / caracteres disponibles */}
                      {elevenStatus.suscripcion && (
                        <div className="px-4 py-3 space-y-1.5">
                          <div className="flex items-center justify-between text-xs tabular-nums">
                            <span>
                              <strong className={elevenStatus.suscripcion.disponibles < 500 ? 'text-amber-500' : 'text-emerald-500'}>
                                {elevenStatus.suscripcion.disponibles.toLocaleString('es')}
                              </strong>{' '}
                              <span className={t.muted}>de {elevenStatus.suscripcion.limite.toLocaleString('es')} tokens</span>
                            </span>
                            <span className={`font-mono ${t.faint}`}>
                              {elevenStatus.suscripcion.porcentajeUsado}% usado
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
                          {elevenStatus.suscripcion.renuevaEn && (
                            <div className={`text-[11px] tabular-nums ${t.faint}`}>
                              Renueva el {new Date(elevenStatus.suscripcion.renuevaEn).toLocaleDateString('es', { day: 'numeric', month: 'short' })}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Resumen de voces personalizadas / guardadas */}
                      {elevenStatus.voces.some(v => v.esGuardada) && (
                        <div className="px-4 py-3 space-y-1.5">
                          <div className={`text-xs font-medium ${t.muted}`}>Tus voces</div>
                          <div className="flex flex-wrap gap-1.5">
                            {elevenStatus.voces.filter(v => v.esGuardada).slice(0, 10).map(v => (
                              <span
                                key={v.voiceId}
                                className={`text-[11px] px-2 py-0.5 rounded-full border ${
                                  v.esPersonalizada
                                    ? 'bg-trama-500/15 text-trama-400 font-semibold'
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
                      <Row t={t} title="Modelo por defecto">
                        <select
                          value={elevenStatus.modeloPorDefecto || 'eleven_v4'}
                          onChange={async (e) => {
                            const nextModel = e.target.value;
                            setElevenStatus(prev => prev ? { ...prev, modeloPorDefecto: nextModel } : prev);
                            await postJson('/api/elevenlabs/config', { modeloPorDefecto: nextModel }).catch(() => {});
                            window.dispatchEvent(new CustomEvent('trama_elevenlabs_updated'));
                          }}
                          className={`${inputCls} !w-56 !font-sans`}
                        >
                          {(elevenStatus.modelos || []).map(m => (
                            <option key={m.id} value={m.id}>
                              {m.nombre}{m.soportaEmociones ? ' · Emociones' : ''}
                            </option>
                          ))}
                        </select>
                      </Row>

                      {/* Emociones automáticas v4 */}
                      <Row t={t} title="Emociones automáticas" hint="Añade matices vocales al guion en Eleven v4.">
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

                      {/* Cambiar clave colapsable cuando ya está conectada */}
                      <div className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => setMostrarCambiarElevenKey(v => !v)}
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${t.muted} hover:underline`}
                        >
                          {mostrarCambiarElevenKey ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                          Cambiar API Key
                        </button>
                      </div>
                    </>
                  ) : (
                    <Row
                      t={t}
                      title={
                        <span className="inline-flex items-center gap-2.5 flex-wrap">
                          <span>ElevenLabs</span>
                          <Status t={t} ok={false}>Opcional</Status>
                        </span>
                      }
                      hint={elevenStatus?.error || 'Voces de alta fidelidad y clonadas con tu API Key.'}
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
                              setElevenMsg({ ok: !!d.conectado, text: d.conectado ? 'Conectada con tu clave guardada.' : (d.error || 'No se pudo conectar.') });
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

                  {/* Input para conectar o cambiar API Key */}
                  {(!elevenStatus?.conectado || mostrarCambiarElevenKey) && (
                    <div className="px-4 py-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className={`text-xs font-medium ${t.muted}`}>API Key de ElevenLabs</span>
                        <a
                          href="https://elevenlabs.io/app/settings/api-keys"
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-trama-400 underline inline-flex items-center gap-0.5"
                        >
                          Obtener clave<ExternalLink className="w-3 h-3" />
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
                                setMostrarCambiarElevenKey(false);
                                setElevenMsg({ ok: true, text: `Conectada · ${d.voces?.length ?? 0} voces cargadas.` });
                                window.dispatchEvent(new CustomEvent('trama_elevenlabs_updated', { detail: d }));
                              }
                            } finally {
                              setElevenBusy('');
                            }
                          }}
                          className={btnPrimary}
                        >
                          {elevenBusy === 'save' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Key className="w-3.5 h-3.5" />}
                          Conectar
                        </button>
                      </div>
                    </div>
                  )}
                  {elevenMsg && (
                    <div className="px-4 py-2">
                      <p role="status" className={`text-xs ${elevenMsg.ok ? 'text-emerald-500' : 'text-rose-400'}`}>
                        {elevenMsg.text}
                      </p>
                    </div>
                  )}
                </Group>

                {/* --- VOICESTUDIO LOCAL CONECTOR --- */}
                <Group t={t} title="VoiceStudio · Clonación local (Gratis)">
                  {/* Cabecera aireada en dos filas para evitar colisiones de texto */}
                  <div className="px-4 py-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="text-[13px] font-semibold">VoiceStudio Local</span>
                          <Status t={t} ok={Boolean(vsStatus?.ejecutando && vsStatus?.modeloListo)}>
                            {vsStatus?.ejecutando
                              ? vsStatus.modeloListo ? 'Listo' : 'Descargando modelo…'
                              : vsStatus?.incompleta ? 'Instalación incompleta'
                              : vsStatus?.etapa === 'installing' || vsStatus?.etapa === 'setup_required' ? 'Configuración pendiente'
                              : vsStatus?.instalado ? 'En reposo' : 'No instalado'}
                          </Status>
                          {vsStatus?.motorActivo && (
                            <span className="text-[11px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-mono whitespace-nowrap">
                              {vsStatus.motorActivo}
                            </span>
                          )}
                        </div>
                        <p className={`text-xs ${t.muted}`}>
                          {vsStatus?.ejecutando
                            ? `${vsStatus.vocesClonadas} voz(ces) clonada(s) · 0 tokens · ${vsStatus.url}`
                            : vsStatus?.etapa === 'installing'
                              ? 'Instalando entorno local en VoiceStudio…'
                            : vsStatus?.etapa === 'setup_required'
                              ? 'Abre VoiceStudio y completa su instalación inicial.'
                            : vsStatus?.incompleta
                              ? 'Reinstala VoiceStudio o selecciona su carpeta.'
                            : vsStatus?.instalado
                              ? 'Se inicia automáticamente al generar, o pulsa Iniciar.'
                              : 'Clonación local sin límites ni suscripción.'}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 flex-shrink-0">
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
                                  setVsMsg({ ok: true, text: `VoiceStudio activo (${d.voces?.length || 0} voces).` });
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
                            Descargar
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!!vsBusy}
                          title="Actualizar estado"
                          aria-label="Actualizar estado de VoiceStudio"
                          onClick={async () => {
                            setVsBusy('refresh');
                            try { await refreshVoiceStudioStatus(true); } finally { setVsBusy(''); }
                          }}
                          className={`w-8 h-8 rounded-lg flex items-center justify-center ${t.ghost}`}
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${vsBusy === 'refresh' ? 'animate-spin' : ''}`} />
                        </button>
                      </div>
                    </div>

                    {/* Acciones secundarias compactas */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        disabled={!!vsBusy}
                        onClick={async () => {
                          const native = (window as any).tramaNative;
                          const ruta: string | null = native?.selectApp
                            ? await native.selectApp({ titulo: 'Buscar VoiceStudio', nombre: 'VoiceStudio' })
                            : prompt('Ruta completa de VoiceStudio:', vsStatus?.appPath || '');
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
                              setVsMsg({ ok: false, text: d?.error || 'No se encontró VoiceStudio en esa ubicación.' });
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
                        {vsStatus?.instalado ? 'Cambiar ubicación' : 'Buscar ubicación'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setMostrarVsClonar(v => !v)}
                        className={btnGhost}
                      >
                        <Mic className="w-3.5 h-3.5" />
                        Clonar voz
                      </button>
                      <button
                        type="button"
                        onClick={() => setMostrarVsUrl(v => !v)}
                        className={`ml-auto inline-flex items-center gap-1 text-xs ${t.faint} hover:${t.muted}`}
                      >
                        {mostrarVsUrl ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        URL remota
                      </button>
                    </div>
                  </div>

                  <Row
                    t={t}
                    title={
                      <span className="inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                        Respaldo automático de ElevenLabs
                      </span>
                    }
                    hint="Usa tu voz local si ElevenLabs se queda sin tokens."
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

                  {/* Selector de motor TTS local */}
                  {vsStatus?.ejecutando && vsStatus.motores && vsStatus.motores.length > 0 && (
                    <Row t={t} title="Motor TTS local">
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
                              setVsMsg({ ok: true, text: `Motor local activo: ${d.motorActivo}.` });
                              window.dispatchEvent(new CustomEvent('trama_voicestudio_updated', { detail: d }));
                            } else {
                              setVsMsg({ ok: false, text: d?.error || 'No se pudo cambiar de motor.' });
                            }
                          } finally {
                            setVsBusy('');
                          }
                        }}
                        className={`${inputCls} !w-60 !font-sans`}
                      >
                        {vsStatus.motores
                          .filter((m) => ['omnivoice', 'voxcpm2', 'mlx-audio'].includes(m.id) || m.clona)
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.id === 'voxcpm2'
                                ? 'VoxCPM2 · 48 kHz + Emociones'
                                : m.id === 'omnivoice'
                                  ? 'OmniVoice · 24 kHz + 600 idiomas'
                                  : `${m.nombre}${m.emociones ? ' · Emociones' : ''}`}
                            </option>
                          ))}
                      </select>
                    </Row>
                  )}

                  {/* Lista de voces clonadas locales */}
                  {vsStatus?.voces && vsStatus.voces.length > 0 && (
                    <div className="px-4 py-3 space-y-2">
                      <div className={`text-xs font-medium ${t.muted}`}>Voces en VoiceStudio</div>
                      <div className="flex flex-wrap gap-2">
                        {vsStatus.voces.map((v) => (
                          <div
                            key={v.id}
                            className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full border ${
                              v.esClonada
                                ? 'bg-emerald-500/15 text-emerald-300 font-semibold'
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

                  {/* Clonar nueva voz (colapsable) */}
                  {mostrarVsClonar && (
                    <div className="px-4 py-3 space-y-2">
                      <div className="text-xs font-medium">Clonar voz desde muestra de 10–15 s</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={vsCloneName}
                          onChange={(e) => setVsCloneName(e.target.value)}
                          placeholder="Nombre (ej. Bity, Narrador)"
                          className={`${inputCls} !font-sans`}
                        />
                        <label className={`${btnGhost} cursor-pointer justify-center truncate`}>
                          <Upload className="w-3.5 h-3.5 flex-shrink-0" />
                          <span className="truncate">{vsCloneFile ? vsCloneFile.name : 'Elegir audio (.wav / .mp3)'}</span>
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
                          placeholder="Transcripción del audio (opcional)"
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
                                setMostrarVsClonar(false);
                                setVsMsg({ ok: true, text: `Voz «${d.perfil?.nombre || 'nueva'}» clonada.` });
                                window.dispatchEvent(new CustomEvent('trama_voicestudio_updated', { detail: d }));
                              }
                            } finally {
                              setVsBusy('');
                            }
                          }}
                          className={btnPrimary}
                        >
                          {vsBusy === 'clone' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
                          Clonar
                        </button>
                      </div>
                    </div>
                  )}

                  {/* URL personalizada opcional (colapsable) */}
                  {mostrarVsUrl && (
                    <div className="px-4 py-3 flex items-center gap-2">
                      <input
                        type="text"
                        value={vsUrlInput}
                        onChange={(e) => setVsUrlInput(e.target.value)}
                        placeholder="http://127.0.0.1:3900"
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
                              setVsMsg({ ok: true, text: 'URL guardada.' });
                            }
                          } finally {
                            setVsBusy('');
                          }
                        }}
                        className={btnGhost}
                      >
                        Guardar
                      </button>
                    </div>
                  )}

                  {vsMsg && (
                    <div className="px-4 py-2">
                      <p role="status" className={`text-xs ${vsMsg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {vsMsg.text}
                      </p>
                    </div>
                  )}
                </Group>

                {/* --- GOOGLE AI STUDIO (GRATIS) --- */}
                <Group t={t} title="Google AI Studio · Gratis">
                  <Row
                    t={t}
                    title={
                      <span className="inline-flex items-center gap-2.5 flex-wrap">
                        <span>Cuentas conectadas</span>
                        <Status t={t} ok={(aiStudioStatus.cuentas || []).length > 0}>
                          {(aiStudioStatus.cuentas || []).length > 0 ? `${aiStudioStatus.cuentas?.length} activa(s)` : 'Sin conectar'}
                        </Status>
                      </span>
                    }
                    hint="Rota automáticamente si una cuenta llega al límite."
                  >
                    {!!aiStudioStatus.cuenta && (
                      <button type="button" onClick={() => vozAction('/api/voz/voces')} className={btnGhost}>
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={aiStudioStatus.conectando}
                      onClick={() => { setAiStudioStatus(prev => ({ ...prev, conectando: true, error: undefined })); postJson('/api/voz/conectar', { nueva: true }).then(d => setAiStudioStatus(prev => ({ ...prev, ...d, conectando: true }))); }}
                      className={btnPrimary}
                    >
                      <Plus className="w-4 h-4" />Añadir cuenta
                    </button>
                  </Row>

                  {(aiStudioStatus.cuentas || []).map(c => (
                    <div key={c.id} className="flex items-center gap-3 px-4 py-3">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-semibold flex-shrink-0 ${t.ghost}`}>
                        {c.tipo === 'apikey' ? <Key className="w-3.5 h-3.5" /> : c.nombre.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[13px] font-medium truncate">{c.nombre}</span>
                          {c.activa && <span className="text-[11px] text-trama-400 font-medium">En uso</span>}
                        </div>
                        <div className={`text-xs truncate tabular-nums ${t.muted}`}>
                          {c.estado === 'agotada'
                            ? <span className="text-rose-400">{c.motivo || 'Sin cuota'}{c.agotadaHasta ? ` · vuelve ${horaCorta(c.agotadaHasta)}` : ''}</span>
                            : <span className="text-emerald-500">Disponible</span>}
                          {' · '}hoy: {c.hoy.audios} {c.hoy.audios === 1 ? 'audio' : 'audios'}{c.hoy.segundos ? ` (${duracionCorta(c.hoy.segundos)})` : ''}
                        </div>
                      </div>
                      {c.estado === 'agotada' && (
                        <button type="button" onClick={() => vozAction(`/api/voz/cuentas/${c.id}/liberar`)} title="Reintentar" className={btnGhost}>Reintentar</button>
                      )}
                      {!c.activa && <button type="button" onClick={() => vozAction(`/api/voz/cuentas/${c.id}/activar`)} className={btnGhost}>Usar</button>}
                      <button type="button" onClick={() => postJson(`/api/voz/cuentas/${c.id}`, undefined, 'DELETE').then(d => { setAiStudioStatus(prev => ({ ...prev, ...d })); window.dispatchEvent(new CustomEvent('trama_voz_updated')); })} title="Quitar cuenta" aria-label="Quitar cuenta" className={`w-8 h-8 rounded-lg flex items-center justify-center ${t.navOff} hover:!text-rose-400`}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {aiStudioStatus.conectando && (
                    <div className={`flex items-center gap-2 px-4 py-3 text-xs ${t.muted}`}>
                      <Loader2 className="w-4 h-4 animate-spin text-trama-400" />Inicia sesión en la ventana de Chrome. Se cerrará sola.
                    </div>
                  )}
                  {aiStudioStatus.error && <div className="px-4 py-2.5 text-xs text-rose-400">{aiStudioStatus.error}</div>}

                  {/* Clave de API de Gemini colapsable */}
                  <div className="px-4 py-2.5 space-y-2">
                    <button
                      type="button"
                      onClick={() => setMostrarGeminiKeyForm(v => !v)}
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${t.muted} hover:underline`}
                    >
                      {mostrarGeminiKeyForm ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      Usar clave de API de Gemini (opcional)
                    </button>
                    {mostrarGeminiKeyForm && (
                      <div className="flex items-center gap-2 pt-1">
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
                              setMostrarGeminiKeyForm(false);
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
                    )}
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

const ComponentesOpcionalesCard: React.FC<{ t: Theme; btnGhost: string; darkMode: boolean }> = ({ t, btnGhost }) => {
  const [piezas, setPiezas] = useState<any>(null);
  const [cargando, setCargando] = useState(false);

  const cargar = async () => {
    try {
      const d = await (await fetch(`${API}/api/piezas`)).json();
      if (d?.success) setPiezas(d.piezas);
    } catch {}
  };

  useEffect(() => {
    cargar();
    const id = window.setInterval(cargar, 2000);
    return () => window.clearInterval(id);
  }, []);

  const instalar = async (id: 'reaVideo' | 'voiceStudio') => {
    setCargando(true);
    try {
      await fetch(`${API}/api/piezas/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      await cargar();
    } finally {
      setCargando(false);
    }
  };

  const rea = piezas?.reaVideo;
  const vs = piezas?.voiceStudio;

  return (
    <Group t={t} title="Componentes opcionales" footer="Se instalan bajo demanda fuera del instalador base para mantener la app ligera.">
      <Row
        t={t}
        title="Análisis de video (rea-video)"
        hint={
          rea?.instalacion?.activa
            ? rea.instalacion.progreso?.detalle || 'Instalando en entorno aislado…'
            : rea?.estado?.listo
              ? 'Listo en entorno Python aislado (~420 MB).'
              : rea?.instalacion?.error
                ? `Error: ${rea.instalacion.error}`
                : 'Deconstruye videos de referencia en VIDEO.md + report.html (~420 MB).'
        }
      >
        {rea?.instalacion?.activa ? (
          <span className={`inline-flex items-center gap-1.5 text-xs ${t.muted}`}>
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Instalando
          </span>
        ) : rea?.estado?.listo ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500">
            <Check className="w-3.5 h-3.5" /> Instalado
          </span>
        ) : (
          <button type="button" onClick={() => instalar('reaVideo')} disabled={cargando} className={btnGhost}>
            <Download className="w-3.5 h-3.5 inline mr-1" /> Instalar
          </button>
        )}
      </Row>
      <Row
        t={t}
        title="VoiceStudio (voz local)"
        hint={
          vs?.instalacion?.activa
            ? vs.instalacion.progreso?.detalle || 'Descargando instalador oficial…'
            : vs?.estado?.instalado
              ? 'Instalado en este equipo.'
              : vs?.instalacion?.error
                ? `Error: ${vs.instalacion.error}`
                : 'Descarga y abre el instalador oficial (~650 MB + modelos).'
        }
      >
        {vs?.instalacion?.activa ? (
          <span className={`inline-flex items-center gap-1.5 text-xs ${t.muted}`}>
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Descargando
          </span>
        ) : vs?.estado?.instalado ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500">
            <Check className="w-3.5 h-3.5" /> Instalado
          </span>
        ) : (
          <button type="button" onClick={() => instalar('voiceStudio')} disabled={cargando} className={btnGhost}>
            <Download className="w-3.5 h-3.5 inline mr-1" /> Instalar
          </button>
        )}
      </Row>
    </Group>
  );
};
