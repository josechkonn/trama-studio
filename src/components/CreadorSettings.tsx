import React, { useState, useEffect } from 'react';
import {
  Flame,
  TrendingUp,
  RefreshCw,
  Key,
  Eye,
  EyeOff,
  Trash2,
  ExternalLink,
  Check,
  AlertTriangle,
  Loader2,
  Upload,
  Globe,
  Sparkles,
  UserCheck,
  BarChart3,
  Activity,
  Network,
  ShieldAlert,
  Search,
  Orbit
} from 'lucide-react';
import { CreadorEstadoPublico, CreadorGrafoResumen, CreadorGrafoComprobacion } from '../types';

const API = 'http://localhost:4949';

interface Theme {
  shell: string;
  side: string;
  card: string;
  divide: string;
  line: string;
  muted: string;
  faint: string;
  input: string;
  ghost: string;
  navOn: string;
  navOff: string;
  track: string;
}

interface CreadorSettingsProps {
  t: Theme;
  btnPrimary: string;
  btnGhost: string;
  inputCls: string;
  onEstado?: (listo: boolean) => void;
  onOpenMemoria?: (fullscreen?: boolean) => void;
}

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

const fechaCorta = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Nunca';

const PAISES = [
  ['ES', 'España (ES)'],
  ['MX', 'México (MX)'],
  ['CO', 'Colombia (CO)'],
  ['AR', 'Argentina (AR)'],
  ['CL', 'Chile (CL)'],
  ['PE', 'Perú (PE)'],
  ['VE', 'Venezuela (VE)'],
  ['US', 'Estados Unidos (US)'],
  ['GLOBAL', 'Global']
];

type CreadorTab = 'cuenta' | 'nicho' | 'tendencias' | 'memoria';

export const CreadorSettings: React.FC<CreadorSettingsProps> = ({ t, btnPrimary, btnGhost, inputCls, onEstado, onOpenMemoria }) => {
  const [tab, setTab] = useState<CreadorTab>('cuenta');
  const [estado, setEstado] = useState<CreadorEstadoPublico | null>(null);
  const [ocupado, setOcupado] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; texto: string } | null>(null);

  // Campos editables del nicho
  const [nichoNombre, setNichoNombre] = useState('');
  const [nichoDesc, setNichoDesc] = useState('');
  const [nichoAudiencia, setNichoAudiencia] = useState('');
  const [nichoPais, setNichoPais] = useState('ES');
  const [nichoIdioma, setNichoIdioma] = useState('es');
  const [nichoKeywords, setNichoKeywords] = useState('');
  const [nichoHashtags, setNichoHashtags] = useState('');
  const [nichoWatchlist, setNichoWatchlist] = useState('');
  const [umbralOutlier, setUmbralOutlier] = useState(3.0);
  const [cadenciaPulso, setCadenciaPulso] = useState<'diario' | 'manual'>('diario');

  // Cuenta de TikTok propia
  const [tiktokHandleInput, setTiktokHandleInput] = useState('');
  const [mostrarImportador, setMostrarImportador] = useState(false);
  const [importTexto, setImportTexto] = useState('');

  // Claves de proveedores
  const [valoresClaves, setValoresClaves] = useState<Record<string, string>>({});
  const [verClaves, setVerClaves] = useState<Record<string, boolean>>({});
  const [estadoProveedores, setEstadoProveedores] = useState<Record<string, { ok: boolean; texto: string }>>({});

  // Grafo de Memoria Anti-Repetición
  const [grafo, setGrafo] = useState<CreadorGrafoResumen | null>(null);
  const [pruebaConcepto, setPruebaConcepto] = useState('');
  const [resultadoPrueba, setResultadoPrueba] = useState<CreadorGrafoComprobacion | null>(null);
  const [nodoHover, setNodoHover] = useState<string | null>(null);

  const cargarGrafo = (sincronizar = false) => {
    const url = sincronizar ? `${API}/api/creador/grafo/sincronizar` : `${API}/api/creador/grafo`;
    return fetch(url, sincronizar ? { method: 'POST' } : undefined)
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && d.grafo) setGrafo(d.grafo);
        return d;
      })
      .catch(() => null);
  };

  useEffect(() => {
    void cargarGrafo(false);
  }, []);

  const comprobarConceptoEnGrafo = async () => {
    if (!pruebaConcepto.trim()) return;
    setOcupado('grafo:test');
    try {
      const r = await fetch(`${API}/api/creador/grafo/comprobar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ concepto: pruebaConcepto.trim() })
      });
      const d = await r.json();
      if (d?.success && d.resultado) setResultadoPrueba(d.resultado);
    } finally {
      setOcupado('');
    }
  };

  const olvidarVideoGrafo = async (id: string, titulo: string) => {
    if (!window.confirm(`¿Olvidar «${titulo}» del grafo de memoria? (TRAMA volvería a permitir ese tema).`)) return;
    setOcupado(`grafo:del:${id}`);
    try {
      const r = await fetch(`${API}/api/creador/grafo/nodo/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const d = await r.json();
      if (d?.success && d.grafo) setGrafo(d.grafo);
    } finally {
      setOcupado('');
    }
  };

  const aplicarEstado = (d: any, sincronizarInputs = false) => {
    if (!d || typeof d !== 'object') return;
    setEstado(d as CreadorEstadoPublico);
    onEstado?.(Boolean(d.listo));
    window.dispatchEvent(new CustomEvent('trama_creador_updated', { detail: d }));
    if (sincronizarInputs && d.nicho) {
      setNichoNombre(d.nicho.nombre || '');
      setNichoDesc(d.nicho.descripcion || '');
      setNichoAudiencia(d.nicho.audiencia || '');
      setNichoPais(d.nicho.pais || 'ES');
      setNichoIdioma(d.nicho.idioma || 'es');
      setNichoKeywords((d.nicho.keywords || []).join(', '));
      setNichoHashtags((d.nicho.hashtags || []).join(', '));
      setNichoWatchlist((d.nicho.watchlist || []).join(', '));
      setUmbralOutlier(Number(d.nicho.umbralOutlier) || 3.0);
      setCadenciaPulso(d.nicho.cadenciaPulso === 'manual' ? 'manual' : 'diario');
    }
    if (sincronizarInputs && d.tiktok) {
      setTiktokHandleInput(d.tiktok.handle || '');
    }
  };

  const cargar = async (syncInputs = false) => {
    try {
      const r = await fetch(`${API}/api/creador/config`);
      const d = await r.json();
      if (d.success) aplicarEstado(d, syncInputs);
    } catch {
      setFeedback({ ok: false, texto: 'No se pudo leer la configuración del Modo Creador.' });
    }
  };

  useEffect(() => {
    cargar(true);
  }, []);

  // Polling mientras se conecta Chrome, TikTok Studio o sincroniza
  const esperandoChrome = Boolean(estado?.conectandoChrome || estado?.conectandoStudio || estado?.studioSync?.activo);
  useEffect(() => {
    if (!esperandoChrome) return;
    const timer = window.setInterval(() => cargar(false), 2000);
    return () => window.clearInterval(timer);
  }, [esperandoChrome]);

  const guardarConfigParcial = async (parcial: Record<string, any>, msgOk = 'Configuración guardada.') => {
    setOcupado('config');
    setFeedback(null);
    try {
      const r = await fetch(`${API}/api/creador/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parcial)
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.error || 'No se pudo guardar.');
      aplicarEstado(d, false);
      setFeedback({ ok: true, texto: msgOk });
    } catch (e: any) {
      setFeedback({ ok: false, texto: e.message });
    } finally {
      setOcupado('');
    }
  };

  const guardarNicho = () =>
    guardarConfigParcial(
      {
        nicho: {
          nombre: nichoNombre,
          descripcion: nichoDesc,
          audiencia: nichoAudiencia,
          pais: nichoPais,
          idioma: nichoIdioma,
          keywords: nichoKeywords,
          hashtags: nichoHashtags,
          watchlist: nichoWatchlist,
          umbralOutlier,
          cadenciaPulso
        }
      },
      'Perfil del nicho y radar guardados.'
    );

  const conectarTikTok = async (metodo: 'chrome' | 'handle') => {
    setOcupado(`tiktok:${metodo}`);
    setFeedback(null);
    try {
      const r = await fetch(`${API}/api/creador/tiktok/conectar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ metodo, handle: tiktokHandleInput })
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.error || 'No se pudo conectar TikTok.');
      aplicarEstado(d, false);
      setFeedback({
        ok: true,
        texto: d.mensaje || d.aviso || `Cuenta ${d.tiktok?.handle || tiktokHandleInput} conectada y analizada.`
      });
    } catch (e: any) {
      setFeedback({ ok: false, texto: e.message });
    } finally {
      setOcupado('');
    }
  };

  const sincronizarTikTok = async () => {
    setOcupado('tiktok:sync');
    setFeedback(null);
    try {
      const r = await fetch(`${API}/api/creador/tiktok/sincronizar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ analytics: true })
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.error || 'No se pudo sincronizar TikTok.');
      aplicarEstado(d, false);
      const avisoStudio = d.studioSync?.aviso ? ` · ${d.studioSync.aviso}` : d.studioAnalytics ? ' · Analytics actualizado.' : '';
      setFeedback({ ok: true, texto: `Sincronización lista: ${d.totalVideos || 0} videos propios analizados${avisoStudio}` });
    } catch (e: any) {
      setFeedback({ ok: false, texto: e.message });
    } finally {
      setOcupado('');
    }
  };

  const conectarStudio = async () => {
    setOcupado('tiktok:studio');
    setFeedback(null);
    try {
      const r = await fetch(`${API}/api/creador/tiktok/conectar-studio`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.error || 'No se pudo abrir TikTok Studio.');
      aplicarEstado(d, false);
      setFeedback({ ok: true, texto: d.mensaje || 'Se abrió Chrome para iniciar sesión en TikTok Studio.' });
    } catch (e: any) {
      setFeedback({ ok: false, texto: e.message });
    } finally {
      setOcupado('');
    }
  };

  const importarMetricas = async () => {
    if (!importTexto.trim()) return;
    setOcupado('tiktok:import');
    setFeedback(null);
    try {
      const r = await fetch(`${API}/api/creador/tiktok/importar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contenido: importTexto, handle: tiktokHandleInput })
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.error || 'No se pudo importar.');
      aplicarEstado(d, false);
      setImportTexto('');
      setMostrarImportador(false);
      setFeedback({ ok: true, texto: `Importados ${d.importados} videos propios y analítica recalculada.` });
    } catch (e: any) {
      setFeedback({ ok: false, texto: e.message });
    } finally {
      setOcupado('');
    }
  };

  const desconectarTikTok = async () => {
    if (!window.confirm('¿Desconectar tu cuenta de TikTok y borrar sus métricas guardadas en este Mac?')) return;
    setOcupado('tiktok:delete');
    try {
      const r = await fetch(`${API}/api/creador/tiktok/cuenta`, { method: 'DELETE' });
      const d = await r.json();
      if (d.success) {
        aplicarEstado(d, false);
        setTiktokHandleInput('');
        setFeedback({ ok: true, texto: 'Cuenta de TikTok desconectada.' });
      }
    } finally {
      setOcupado('');
    }
  };

  const accionarProveedor = async (id: string, accion: 'guardar' | 'probar' | 'borrar') => {
    setOcupado(`${accion}:${id}`);
    try {
      const url = accion === 'probar' ? `/api/creador/api/${id}/probar` : `/api/creador/api/${id}`;
      const init: RequestInit = accion === 'borrar'
        ? { method: 'DELETE' }
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: accion === 'guardar' ? JSON.stringify({ clave: (valoresClaves[id] || '').trim() }) : undefined
          };
      const r = await fetch(`${API}${url}`, init);
      const d = await r.json();
      aplicarEstado(d, false);
      setEstadoProveedores((prev) => ({
        ...prev,
        [id]: d.success
          ? { ok: true, texto: accion === 'borrar' ? 'Clave eliminada.' : (d.detalle || 'Conexión verificada.') }
          : { ok: false, texto: d.error || 'No se pudo verificar.' }
      }));
      if (d.success && accion === 'guardar') {
        setValoresClaves((prev) => ({ ...prev, [id]: '' }));
      }
    } catch {
      setEstadoProveedores((prev) => ({ ...prev, [id]: { ok: false, texto: 'El servidor de TRAMA no respondió.' } }));
    } finally {
      setOcupado('');
    }
  };

  const ejecutarPulso = async () => {
    setOcupado('pulso');
    setFeedback(null);
    try {
      const r = await fetch(`${API}/api/creador/pulso`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.error || 'No se pudo ejecutar el pulso.');
      aplicarEstado(d, false);
      const p = d.pulso;
      setFeedback({
        ok: true,
        texto: `Pulso completado (${p.totalAnalizados} videos · ${p.tendencias?.confirmadas?.length || 0} tendencias confirmadas · ${p.tendencias?.cisnesNegros?.length || 0} cisnes negros · ${p.senalesExternas?.length || 0} señales web).`
      });
    } catch (e: any) {
      setFeedback({ ok: false, texto: e.message });
    } finally {
      setOcupado('');
    }
  };

  const analisis = estado?.cuentaPropiaResumen?.analisis || null;
  const pulso = estado?.ultimoPulsoResumen || null;
  const studio = estado?.studioAnalytics || null;
  const studioSync = estado?.studioSync;
  const textareaCls = `w-full rounded-lg border px-2.5 py-2 text-[12px] outline-none transition-colors resize-none ${t.input}`;

  const TABS: { id: CreadorTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: string; ok?: boolean }[] = [
    {
      id: 'cuenta',
      label: 'Cuenta',
      icon: UserCheck,
      badge: estado?.tiktok?.conectado ? (studio ? '✓' : 'ON') : undefined,
      ok: Boolean(estado?.tiktok?.conectado && studio)
    },
    {
      id: 'nicho',
      label: 'Nicho',
      icon: TrendingUp,
      badge: estado?.nicho?.nombre ? '✓' : undefined,
      ok: Boolean(estado?.nicho?.nombre)
    },
    {
      id: 'tendencias',
      label: 'Tendencias',
      icon: Flame,
      badge: pulso ? `${pulso.tendenciasConfirmadas}` : undefined
    },
    {
      id: 'memoria',
      label: 'Memoria',
      icon: Network,
      badge: grafo ? `${grafo.estadisticas.videos}` : undefined
    }
  ];

  return (
    <div className="space-y-4">
      <p className={`text-[13px] ${t.muted}`}>
        Configura tu cuenta de TikTok, tu nicho y la memoria anti-repetición. Todo lo que conectes aquí se comparte automáticamente entre el <strong>Modo Creador</strong> y el <strong>Laboratorio</strong>.
      </p>

      {/* Sub-navegación limpia en una sola línea */}
      <div className={`grid grid-cols-4 gap-1 p-1 rounded-xl border ${t.card}`}>
        {TABS.map((tb) => {
          const Icon = tb.icon;
          const activo = tab === tb.id;
          return (
            <button
              key={tb.id}
              type="button"
              onClick={() => setTab(tb.id)}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                activo ? t.navOn : t.navOff
              }`}
            >
              <Icon className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="whitespace-nowrap">{tb.label}</span>
              {tb.badge && (
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono whitespace-nowrap flex-shrink-0 leading-none ${
                  tb.ok
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : activo
                      ? 'bg-amber-500/20 text-amber-400'
                      : 'bg-white/5 text-zinc-400'
                }`}>
                  {tb.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div className={`rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2 ${feedback.ok ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25' : 'bg-amber-500/10 text-amber-400 border border-amber-500/25'}`}>
          {feedback.ok ? <Check className="w-4 h-4 flex-shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />}
          <span>{feedback.texto}</span>
        </div>
      )}

      {studioSync?.error && (
        <div className="rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2 bg-amber-500/10 text-amber-300 border border-amber-500/25">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{studioSync.error}</span>
        </div>
      )}

      {/* TAB 1: CUENTA Y TIKTOK */}
      {tab === 'cuenta' && (
        <div className="space-y-5">
          <Group
            t={t}
            title="Cuenta de TikTok y TikTok Studio Analytics"
            footer="Conectar TikTok sincroniza tus videos públicos y lee la retención y tiempo de visualización de TikTok Studio para Modo Creador y Laboratorio."
          >
            <Row
              t={t}
              title={
                <span className="inline-flex items-center gap-2 flex-wrap">
                  <UserCheck className="w-4 h-4 text-amber-500" />
                  <span>{estado?.tiktok?.conectado ? (estado.tiktok.handle || 'Cuenta conectada') : 'Sin cuenta conectada'}</span>
                  <Status t={t} ok={Boolean(estado?.tiktok?.conectado)}>
                    {estado?.conectandoChrome
                      ? 'Esperando inicio de sesión en Chrome…'
                      : estado?.tiktok?.conectado
                        ? `Conectada (${estado.tiktok.metodo || 'local'})`
                        : 'Desconectada'}
                  </Status>
                </span>
              }
              hint={
                estado?.tiktok?.conectado
                  ? `${estado.tiktok.seguidores ? `${estado.tiktok.seguidores.toLocaleString('es')} seguidores · ` : ''}${estado.cuentaPropiaResumen?.totalVideos || 0} videos · Última sync: ${fechaCorta(estado.tiktok.ultimaSincronizacion)}`
                  : 'Conecta por Chrome, guarda tu @usuario o importa el CSV/JSON de TikTok Studio.'
              }
            >
              {estado?.tiktok?.conectado && (
                <>
                  <button type="button" onClick={sincronizarTikTok} disabled={!!ocupado || esperandoChrome} className={btnGhost}>
                    {ocupado === 'tiktok:sync' || studioSync?.activo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                    {studioSync?.activo ? (studioSync.fase || 'Sincronizando…') : 'Sincronizar todo'}
                  </button>
                  <button type="button" onClick={desconectarTikTok} disabled={!!ocupado || esperandoChrome} className={btnGhost} aria-label="Desconectar TikTok">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </Row>

            <Row
              t={t}
              title={
                <span className="inline-flex items-center gap-2 flex-wrap">
                  <BarChart3 className="w-4 h-4 text-emerald-400" />
                  <span>TikTok Studio Analytics</span>
                  <Status t={t} ok={Boolean(studio)}>
                    {estado?.conectandoStudio
                      ? 'Esperando tu inicio de sesión…'
                      : studio
                        ? `Activo (${studio.videos} videos · ${fechaCorta(studio.actualizadoEn)})`
                        : 'Sin conectar'}
                  </Status>
                </span>
              }
              hint={
                studio
                  ? `Paneles leídos: ${studio.paneles.join(', ') || 'general'}. Se actualiza automáticamente al sincronizar.`
                  : 'Abre Chrome en modo guiado para iniciar sesión una vez; TRAMA leerá retención, tiempo visto y paneles privados.'
              }
            >
              <button
                type="button"
                onClick={conectarStudio}
                disabled={!!ocupado || esperandoChrome}
                className={studio ? btnGhost : btnPrimary}
              >
                {ocupado === 'tiktok:studio' || estado?.conectandoStudio ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BarChart3 className="w-3.5 h-3.5" />}
                {estado?.conectandoStudio ? 'Esperando login…' : studio ? 'Reconectar Studio' : 'Conectar TikTok Studio'}
              </button>
            </Row>

            <div className="px-4 py-3 space-y-3">
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={tiktokHandleInput}
                  onChange={(e) => setTiktokHandleInput(e.target.value)}
                  placeholder="@tu_usuario_tiktok"
                  className={`${inputCls} flex-1 min-w-[160px]`}
                />
                <button type="button" onClick={() => conectarTikTok('chrome')} disabled={!!ocupado || esperandoChrome} className={btnPrimary}>
                  {ocupado === 'tiktok:chrome' || estado?.conectandoChrome ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
                  Conectar con Chrome
                </button>
                <button type="button" onClick={() => conectarTikTok('handle')} disabled={!!ocupado || !tiktokHandleInput.trim()} className={btnGhost}>
                  Guardar @usuario
                </button>
                <button type="button" onClick={() => setMostrarImportador((v) => !v)} className={btnGhost}>
                  <Upload className="w-3.5 h-3.5" />
                  Importar CSV / JSON
                </button>
              </div>

              {mostrarImportador && (
                <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                  <p className={`text-xs ${t.muted}`}>
                    Pega un CSV (columnas: <span className="font-mono">titulo,vistas,likes,comentarios,compartidos,guardados,duracion,fecha,formula</span>) o JSON con tus videos de TikTok Studio:
                  </p>
                  <textarea
                    rows={4}
                    value={importTexto}
                    onChange={(e) => setImportTexto(e.target.value)}
                    placeholder={'titulo,vistas,likes,comentarios,compartidos,guardados,duracion,formula\n"Probé automatizar mi negocio con 1 agente",92000,6400,310,1240,2800,52,experimento-en-vivo'}
                    className={`${textareaCls} font-mono text-[11px]`}
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setMostrarImportador(false)} className={btnGhost}>Cancelar</button>
                    <button type="button" onClick={importarMetricas} disabled={!importTexto.trim() || ocupado === 'tiktok:import'} className={btnPrimary}>
                      {ocupado === 'tiktok:import' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      Analizar videos importados
                    </button>
                  </div>
                </div>
              )}

              {analisis?.tieneDatos && (
                <div className="pt-2 space-y-2.5 border-t border-white/[0.06]">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      ['Mediana vistas', analisis.medianaVistas.toLocaleString('es')],
                      ['Guardados', `${analisis.tasaGuardadosMediaPct}%`],
                      ['Compartidos', `${analisis.tasaCompartidosMediaPct}%`],
                      ['Duración óptima', analisis.duracionOptimaSeg ? `${analisis.duracionOptimaSeg} s` : '—']
                    ].map(([label, val]) => (
                      <div key={label} className={`rounded-lg border px-2.5 py-2 ${t.card}`}>
                        <div className={`text-[10px] ${t.faint}`}>{label}</div>
                        <div className="text-sm font-bold font-mono mt-0.5">{val}</div>
                      </div>
                    ))}
                  </div>

                  {analisis.alertasFatiga?.length > 0 && (
                    <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 space-y-1">
                      <div className="text-xs font-semibold text-amber-400 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Alertas de fatiga detectadas
                      </div>
                      {analisis.alertasFatiga.map((a, idx) => (
                        <p key={idx} className="text-xs text-amber-200/90 leading-snug">{a.mensaje}</p>
                      ))}
                    </div>
                  )}

                  {analisis.outliersPropios?.length > 0 && (
                    <div className="space-y-1">
                      <div className={`text-[11px] font-medium flex items-center gap-1.5 ${t.muted}`}>
                        <BarChart3 className="w-3.5 h-3.5 text-emerald-500" />
                        Tus videos propios más efectivos (Outliers propios)
                      </div>
                      <div className="space-y-1">
                        {analisis.outliersPropios.slice(0, 3).map((v, idx) => (
                          <div key={idx} className={`flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg border ${t.card}`}>
                            <span className="truncate font-medium">{v.titulo}</span>
                            <span className="flex-shrink-0 font-mono text-[11px] text-emerald-400">
                              {v.vistas.toLocaleString('es')} · {v.ratioVsMediana}x · {v.formula}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </Group>

          <Group t={t} title="Comportamiento al crear un video">
            <Row
              t={t}
              title="Activar Modo Creador por defecto"
              hint="Los proyectos nuevos arrancan con el botón de Modo Creador encendido (puedes apagarlo en cualquier momento)."
            >
              <Switch
                t={t}
                on={Boolean(estado?.activoPorDefecto)}
                label="Activar Modo Creador por defecto"
                onChange={(v) => guardarConfigParcial({ activoPorDefecto: v }, v ? 'Modo Creador activo por defecto.' : 'Modo Creador manual por proyecto.')}
              />
            </Row>
            <Row
              t={t}
              title="Dar recomendación estratégica antes de generar"
              hint="Evalúa tu idea contra tendencias y tu propia cuenta antes de producir."
            >
              <Switch
                t={t}
                on={estado?.recomendarAntesDeGenerar !== false}
                label="Recomendar antes de generar"
                onChange={(v) => guardarConfigParcial({ recomendarAntesDeGenerar: v })}
              />
            </Row>
            <Row
              t={t}
              title="Diseccionar ritmo y cortes de videos virales"
              hint="Descarga selectivamente outliers de referencia sin marca de agua y mide cortes/minuto y silencios con ffmpeg."
            >
              <Switch
                t={t}
                on={estado?.deconstruirRitmo !== false}
                label="Diseccionar ritmo de referencias"
                onChange={(v) => guardarConfigParcial({ deconstruirRitmo: v })}
              />
            </Row>
            <Row
              t={t}
              title="Cruzar con señales externas (Reddit y Noticias)"
              hint="Señales tempranas gratis fuera de TikTok para detectar temas antes de que se saturen."
            >
              <Switch
                t={t}
                on={estado?.cruzarSenalesExternas !== false}
                label="Cruzar con señales externas"
                onChange={(v) => guardarConfigParcial({ cruzarSenalesExternas: v })}
              />
            </Row>
          </Group>
        </div>
      )}

      {/* TAB 2: NICHO Y RADAR */}
      {tab === 'nicho' && (
        <Group t={t} title="Perfil del Nicho y Radar" footer="Estas semillas guían los pulsos de tendencias y permiten calcular la línea base de cada referente de tu sector.">
          <div className="p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className={`text-xs ${t.muted}`}>Nombre del nicho</span>
                <input
                  type="text"
                  value={nichoNombre}
                  onChange={(e) => setNichoNombre(e.target.value)}
                  placeholder="Ej. IA y automatización para negocios"
                  className={`${inputCls} !font-sans`}
                />
              </label>
              <label className="space-y-1">
                <span className={`text-xs ${t.muted}`}>Audiencia objetivo</span>
                <input
                  type="text"
                  value={nichoAudiencia}
                  onChange={(e) => setNichoAudiencia(e.target.value)}
                  placeholder="Ej. Emprendedores y creadores hispanohablantes"
                  className={`${inputCls} !font-sans`}
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className={`text-xs ${t.muted}`}>Enfoque / propuesta de tu canal</span>
              <input
                type="text"
                value={nichoDesc}
                onChange={(e) => setNichoDesc(e.target.value)}
                placeholder="Ej. Explicaciones directas con pruebas reales, sin humo, en tono ágil"
                className={`${inputCls} !font-sans`}
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className={`text-xs ${t.muted}`}>País / Región</span>
                <select value={nichoPais} onChange={(e) => setNichoPais(e.target.value)} className={`${inputCls} !font-sans`}>
                  {PAISES.map(([code, label]) => (
                    <option key={code} value={code}>{label}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className={`text-xs ${t.muted}`}>Umbral Outlier</span>
                <select value={umbralOutlier} onChange={(e) => setUmbralOutlier(Number(e.target.value))} className={`${inputCls} !font-sans`}>
                  <option value={2}>2x sobre mediana (sensible)</option>
                  <option value={3}>3x sobre mediana (recomendado)</option>
                  <option value={5}>5x sobre mediana (solo explosivos)</option>
                  <option value={8}>8x sobre mediana (extremo)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className={`text-xs ${t.muted}`}>Cadencia del pulso</span>
                <select value={cadenciaPulso} onChange={(e) => setCadenciaPulso(e.target.value as any)} className={`${inputCls} !font-sans`}>
                  <option value="diario">Pulso diario</option>
                  <option value="manual">Solo manual</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className={`text-xs ${t.muted}`}>Palabras clave semilla (separadas por coma)</span>
              <textarea
                rows={2}
                value={nichoKeywords}
                onChange={(e) => setNichoKeywords(e.target.value)}
                placeholder="agentes de ia, claude code, automatizacion n8n, herramientas ia gratis"
                className={textareaCls}
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className={`text-xs ${t.muted}`}>Hashtags núcleo</span>
                <textarea
                  rows={2}
                  value={nichoHashtags}
                  onChange={(e) => setNichoHashtags(e.target.value)}
                  placeholder="#inteligenciaartificial, #emprendimiento, #productividad"
                  className={textareaCls}
                />
              </label>
              <label className="space-y-1">
                <span className={`text-xs ${t.muted}`}>Watchlist de referentes / competidores</span>
                <textarea
                  rows={2}
                  value={nichoWatchlist}
                  onChange={(e) => setNichoWatchlist(e.target.value)}
                  placeholder="@referente1, @referente2, @referente3"
                  className={textareaCls}
                />
              </label>
            </div>

            <div className="flex justify-end">
              <button type="button" onClick={guardarNicho} disabled={ocupado === 'config'} className={btnPrimary}>
                {ocupado === 'config' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                Guardar perfil del nicho
              </button>
            </div>
          </div>
        </Group>
      )}

      {/* TAB 3: TENDENCIAS Y APIS */}
      {tab === 'tendencias' && (
        <div className="space-y-5">
          <Group t={t} title="Pulso de Tendencias">
            <Row
              t={t}
              title={<span className="inline-flex items-center gap-2"><Activity className="w-4 h-4 text-amber-500" />Último pulso de tendencias</span>}
              hint={
                pulso
                  ? `${fechaCorta(pulso.fecha)} · ${pulso.totalAnalizados} videos · ${pulso.tendenciasConfirmadas} confirmadas · ${pulso.cisnesNegros} cisnes negros`
                  : 'Aún no se ha ejecutado ningún pulso. Puedes correr uno ahora o dejar que la IA lo haga al crear un video.'
              }
            >
              <button type="button" onClick={ejecutarPulso} disabled={ocupado === 'pulso'} className={btnPrimary}>
                {ocupado === 'pulso' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Flame className="w-3.5 h-3.5" />}
                Ejecutar pulso ahora
              </button>
            </Row>

            {pulso && (pulso.topClusters.length > 0 || pulso.topCisnes.length > 0 || pulso.senalesExternas.length > 0) && (
              <div className="px-4 py-3 space-y-2.5">
                {pulso.topClusters.length > 0 && (
                  <div className="space-y-1">
                    <div className={`text-[11px] font-medium flex items-center gap-1.5 ${t.muted}`}>
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
                      Tendencias confirmadas en tu nicho
                    </div>
                    {pulso.topClusters.map((c) => (
                      <div key={c.id} className={`flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg border ${t.card}`}>
                        <span className="truncate font-medium">{c.tema}</span>
                        <span className="flex-shrink-0 font-mono text-[11px] text-amber-400">
                          {c.outlierMax}x · {c.creadoresDistintos} creadores · {c.cicloVida}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {pulso.topCisnes.length > 0 && (
                  <div className="space-y-1">
                    <div className={`text-[11px] font-medium flex items-center gap-1.5 ${t.muted}`}>
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      Formatos ocultos (Cisnes negros)
                    </div>
                    {pulso.topCisnes.map((c) => (
                      <div key={c.id} className={`flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg border ${t.card}`}>
                        <span className="truncate font-medium">{c.tema}</span>
                        <span className="flex-shrink-0 font-mono text-[11px] text-emerald-400">
                          {c.outlierMax}x · {c.formulaDominante}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {pulso.senalesExternas.length > 0 && (
                  <div className="space-y-1">
                    <div className={`text-[11px] font-medium ${t.muted}`}>Señales tempranas (Web / Reddit / Noticias)</div>
                    {pulso.senalesExternas.slice(0, 4).map((s, idx) => (
                      <div key={idx} className={`flex items-center justify-between gap-2 text-xs px-2.5 py-1 rounded-lg border ${t.card}`}>
                        <span className="truncate">{s.titulo}</span>
                        <span className={`flex-shrink-0 text-[10px] ${t.faint}`}>{s.fuente}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <Row
              t={t}
              title="Herramientas locales de disección de video"
              hint={
                <span className="font-mono">
                  ffmpeg: {estado?.binarios?.ffmpeg ? 'OK' : 'Falta'} · ffprobe: {estado?.binarios?.ffprobe ? 'OK' : 'Falta'} · yt-dlp: {estado?.binarios?.ytDlp ? 'OK' : 'Opcional (usa respaldo TikTok HD)'}
                </span>
              }
            />
          </Group>

          <Group
            t={t}
            title="Motores opcionales de scraping de tendencias"
            footer="Ninguna clave es obligatoria para empezar (sin ellas usa búsqueda web, Reddit, Noticias y Chrome). Con Apify o Scrape Creators los pulsos de TikTok son 100% automáticos sin CAPTCHAs."
          >
            {(estado?.proveedores || []).map((p) => (
              <div key={p.id} className="px-4 py-3 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium inline-flex items-center gap-2">
                      {p.nombre}
                      <Status t={t} ok={p.configurada}>{p.configurada ? 'Conectada' : 'Sin conectar'}</Status>
                    </div>
                    <div className={`text-xs mt-0.5 ${t.muted}`}>{p.para}</div>
                    {p.configurada && <div className={`text-xs mt-0.5 font-mono ${t.faint}`}>{p.muestra}</div>}
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <a href={p.donde} target="_blank" rel="noreferrer" className="text-xs text-amber-500 underline inline-flex items-center gap-0.5">
                      Sacar clave<ExternalLink className="w-3 h-3" />
                    </a>
                    {p.configurada && (
                      <>
                        <button type="button" className={btnGhost} disabled={!!ocupado} onClick={() => accionarProveedor(p.id, 'probar')}>
                          {ocupado === `probar:${p.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                          Probar
                        </button>
                        <button
                          type="button"
                          className={btnGhost}
                          disabled={!!ocupado}
                          aria-label={`Borrar clave de ${p.nombre}`}
                          onClick={() => { if (window.confirm(`¿Borrar la clave de ${p.nombre}?`)) accionarProveedor(p.id, 'borrar'); }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type={verClaves[p.id] ? 'text' : 'password'}
                      value={valoresClaves[p.id] || ''}
                      onChange={(e) => setValoresClaves((v) => ({ ...v, [p.id]: e.target.value }))}
                      placeholder={p.configurada ? `Cambiar ${p.campo}` : p.campo}
                      className={`${inputCls} pr-8`}
                      autoComplete="off"
                      spellCheck={false}
                    />
                    <button
                      type="button"
                      onClick={() => setVerClaves((v) => ({ ...v, [p.id]: !v[p.id] }))}
                      className={`absolute right-2 top-1/2 -translate-y-1/2 ${t.faint}`}
                    >
                      {verClaves[p.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    className={btnPrimary}
                    disabled={!(valoresClaves[p.id] || '').trim() || !!ocupado}
                    onClick={() => accionarProveedor(p.id, 'guardar')}
                  >
                    {ocupado === `guardar:${p.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Key className="w-3.5 h-3.5" />}
                    Probar y guardar
                  </button>
                </div>
                {estadoProveedores[p.id] && (
                  <p className={`text-xs ${estadoProveedores[p.id].ok ? 'text-emerald-500' : 'text-amber-500'}`}>
                    {estadoProveedores[p.id].texto}
                  </p>
                )}
              </div>
            ))}
          </Group>
        </div>
      )}

      {/* TAB 4: MEMORIA Y GRAFO */}
      {tab === 'memoria' && (
        <Group
          t={t}
          title="Grafo de Memoria Anti-Repetición (Videos · Temas · Entidades · Referencias)"
          footer="Cada video que produces en TRAMA o publicas en TikTok se enlaza en un grafo con sus temas, marcas, fórmula, gancho y referencia viral para bloquear repeticiones y proponer territorios vírgenes."
        >
          <Row
            t={t}
            title={
              <span className="inline-flex items-center gap-2">
                <Network className="w-4 h-4 text-emerald-500" />
                Memoria viva del creador
                {grafo && (
                  <Status t={t} ok={grafo.estadisticas.videos > 0}>
                    {grafo.estadisticas.videos} videos · {grafo.estadisticas.temas} temas · {grafo.estadisticas.entidades} entidades
                  </Status>
                )}
              </span>
            }
            hint={
              grafo
                ? `${grafo.estadisticas.aristas} conexiones · ${grafo.estadisticas.referencias} referencias virales registradas · actualizado ${fechaCorta(grafo.actualizadoEn)}`
                : 'Cargando grafo de memoria…'
            }
          >
            <div className="flex items-center gap-2">
              {onOpenMemoria && (
                <button type="button" onClick={() => onOpenMemoria(true)} className={btnPrimary}>
                  <Orbit className="w-3.5 h-3.5" />
                  Agujero Negro 3D
                </button>
              )}
              <button
                type="button"
                disabled={ocupado === 'grafo:sync'}
                onClick={async () => {
                  setOcupado('grafo:sync');
                  try {
                    const d = await cargarGrafo(true);
                    if (d?.success) {
                      setFeedback({
                        ok: true,
                        texto: `Grafo sincronizado: ${d.grafo?.estadisticas?.videos || 0} videos (${d.importadosTikTok || 0} de TikTok, ${d.importadosTrama || 0} de TRAMA) y ${d.grafo?.estadisticas?.aristas || 0} conexiones.`
                      });
                    }
                  } finally {
                    setOcupado('');
                  }
                }}
                className={btnGhost}
              >
                {ocupado === 'grafo:sync' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                Sincronizar grafo
              </button>
            </div>
          </Row>

          {grafo && grafo.nodosVisuales.length > 0 && (() => {
            const W = 560;
            const H = 220;
            const cx = W / 2;
            const cy = H / 2;
            const vids = grafo.nodosVisuales.filter((n) => n.tipo === 'video');
            const otros = grafo.nodosVisuales.filter((n) => n.tipo !== 'video');
            const pos = new Map<string, { x: number; y: number }>();
            vids.forEach((n, i) => {
              const ang = (i / Math.max(1, vids.length)) * Math.PI * 2 - Math.PI / 2;
              pos.set(n.id, { x: cx + Math.cos(ang) * 72, y: cy + Math.sin(ang) * 52 });
            });
            otros.forEach((n, i) => {
              const ang = (i / Math.max(1, otros.length)) * Math.PI * 2 - Math.PI / 2;
              pos.set(n.id, { x: cx + Math.cos(ang) * 215, y: cy + Math.sin(ang) * 88 });
            });
            const colorTipo = (tipo: string) =>
              tipo === 'video' ? '#f59e0b' : tipo === 'entidad' ? '#38bdf8' : tipo === 'formula' ? '#c084fc' : '#10b981';

            return (
              <div className="px-4 py-3 space-y-2">
                <div className="rounded-xl bg-black/30 border border-white/[0.06] overflow-hidden relative">
                  <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-48 block select-none">
                    {grafo.aristasVisuales.map((a, idx) => {
                      const p1 = pos.get(a.origen);
                      const p2 = pos.get(a.destino);
                      if (!p1 || !p2) return null;
                      const resalta = nodoHover && (a.origen === nodoHover || a.destino === nodoHover);
                      return (
                        <line
                          key={idx}
                          x1={p1.x}
                          y1={p1.y}
                          x2={p2.x}
                          y2={p2.y}
                          stroke={resalta ? '#fbbf24' : '#64748b'}
                          strokeOpacity={resalta ? 0.85 : 0.25}
                          strokeWidth={resalta ? 1.5 : 0.8}
                        />
                      );
                    })}
                    {grafo.nodosVisuales.map((n) => {
                      const p = pos.get(n.id);
                      if (!p) return null;
                      const r = n.tipo === 'video' ? 6.5 : Math.min(7, 3.5 + n.grado * 0.6);
                      const activo = nodoHover === n.id;
                      return (
                        <g
                          key={n.id}
                          transform={`translate(${p.x}, ${p.y})`}
                          onMouseEnter={() => setNodoHover(n.id)}
                          onMouseLeave={() => setNodoHover(null)}
                          className="cursor-pointer"
                        >
                          <circle
                            r={activo ? r + 2 : r}
                            fill={colorTipo(n.tipo)}
                            fillOpacity={activo ? 1 : 0.88}
                            stroke="#0f172a"
                            strokeWidth={1.2}
                          />
                          {(n.tipo !== 'video' || activo) && (
                            <text
                              y={n.tipo === 'video' ? -10 : 13}
                              textAnchor="middle"
                              fill={activo ? '#ffffff' : '#94a3b8'}
                              fontSize={activo ? 9.5 : 8}
                              fontWeight={activo ? 700 : 500}
                            >
                              {n.etiqueta.length > 22 ? `${n.etiqueta.slice(0, 21)}…` : n.etiqueta}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                  <div className="px-3 py-1.5 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[10px] text-zinc-400">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500" />Videos</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" />Temas</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-sky-400" />Entidades</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-purple-400" />Fórmulas</span>
                    </div>
                    <span className="truncate max-w-[230px] text-zinc-300 font-medium">
                      {nodoHover
                        ? grafo.nodosVisuales.find((x) => x.id === nodoHover)?.etiqueta || ''
                        : 'Pasa el cursor por un nodo para ver sus conexiones'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div className={`p-2.5 rounded-lg border space-y-1.5 ${t.card}`}>
                    <div className="text-[11px] font-semibold text-emerald-400">
                      Territorios vírgenes de tu nicho (0 videos)
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {grafo.territoriosVirgenes.length > 0 ? (
                        grafo.territoriosVirgenes.map((tv) => (
                          <span key={tv} className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            {tv}
                          </span>
                        ))
                      ) : (
                        <span className={`text-[11px] ${t.faint}`}>Ya cubriste todas las palabras clave de tu nicho.</span>
                      )}
                    </div>
                  </div>
                  <div className={`p-2.5 rounded-lg border space-y-1.5 ${t.card}`}>
                    <div className="text-[11px] font-semibold text-amber-400">
                      Temas en enfriamiento (últimos 30 días)
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {grafo.temasEnEnfriamiento.length > 0 ? (
                        grafo.temasEnEnfriamiento.slice(0, 8).map((te) => (
                          <span key={te.tema} className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                            {te.tema} · {te.veces}x
                          </span>
                        ))
                      ) : (
                        <span className={`text-[11px] ${t.faint}`}>Sin temas saturados recientes.</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="px-4 py-3 space-y-2">
            <div className="text-[12px] font-medium flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
              Probar si una idea repite algo de tu memoria
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={pruebaConcepto}
                onChange={(e) => setPruebaConcepto(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') void comprobarConceptoEnGrafo(); }}
                placeholder="Ej. Skill gratis de Google para prompts, o novedades de NVIDIA en la nube…"
                className={inputCls}
              />
              <button
                type="button"
                disabled={!pruebaConcepto.trim() || ocupado === 'grafo:test'}
                onClick={comprobarConceptoEnGrafo}
                className={btnPrimary}
              >
                {ocupado === 'grafo:test' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                Comprobar
              </button>
            </div>
            {resultadoPrueba && (
              <div
                className={`p-2.5 rounded-lg border text-xs space-y-1 ${
                  resultadoPrueba.bloqueaRepeticion
                    ? 'bg-rose-500/10 border-rose-500/35 text-rose-200'
                    : resultadoPrueba.riesgoRepeticion === 'medio'
                      ? 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                      : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                }`}
              >
                <div className="font-semibold">
                  Riesgo {resultadoPrueba.riesgoRepeticion.toUpperCase()} ({resultadoPrueba.similitudMaxPct}% solapamiento)
                </div>
                <p className="text-[11px] opacity-90">{resultadoPrueba.resumen}</p>
              </div>
            )}
          </div>

          {grafo && grafo.ultimosVideos.length > 0 && (
            <div className="px-4 py-3 space-y-1.5">
              <div className={`text-[11px] font-medium ${t.muted}`}>Últimos videos memorizados ({grafo.estadisticas.videos})</div>
              <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                {grafo.ultimosVideos.slice(0, 10).map((v) => (
                  <div key={v.id} className={`flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg border ${t.card}`}>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{v.titulo}</div>
                      <div className={`text-[10px] truncate ${t.faint}`}>
                        {v.origen} · hace {v.diasAtras} d{v.formula ? ` · ${v.formula}` : ''}{v.temas.length ? ` · ${v.temas.slice(0, 3).join(', ')}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={ocupado === `grafo:del:${v.id}`}
                      onClick={() => olvidarVideoGrafo(v.id, v.titulo)}
                      title="Olvidar este video del grafo"
                      className={`p-1 rounded hover:text-rose-400 flex-shrink-0 ${t.faint}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Group>
      )}
    </div>
  );
};
