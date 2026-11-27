import React, { useCallback, useEffect, useState } from 'react';
import {
  PlaySquare as Youtube, RefreshCw, Loader2, Calendar, Upload, CheckCircle2, ExternalLink, KeyRound, Lock, Globe, EyeOff, AlertCircle
} from 'lucide-react';
import { VideoProject } from '../types';

const SERVER = 'http://localhost:4949';

export interface EstadoYouTube {
  tieneCredenciales: boolean;
  clientIdMask: string;
  conectado: boolean;
  conectando: boolean;
  authUrl: string | null;
  canal: {
    id: string;
    titulo: string;
    handle: string;
    suscriptores: number;
    vistasTotales: number;
    videosTotales: number;
    thumbnail?: string;
  } | null;
  ultimaSincronizacion: string | null;
  totalVideos: number;
  analyticsDisponible: boolean;
  resumen28d: {
    vistas: number;
    porcentajeMedioVisto: number;
    duracionMediaSeg: number;
    suscriptoresGanados: number;
  } | null;
  proximoHorarioSugerido: {
    isoUtc: string;
    localInput: string;
    motivo: string;
  } | null;
  sync: { activo: boolean; fase: string; error: string; aviso: string; terminado: string | null };
  upload: { activo: boolean; progreso: number; fase: string; error: string; ultimo: any };
}

const hace = (iso?: string | null) => {
  if (!iso) return 'nunca';
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return min < 1 ? 'ahora' : min < 60 ? `hace ${min} min` : min < 1440 ? `hace ${Math.round(min / 60)} h` : `hace ${Math.round(min / 1440)} d`;
};

async function pedirYt<T = any>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${SERVER}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) throw new Error(data.error || `Error ${res.status}`);
  return data;
}

/** Barra compacta de YouTube para la cabecera del Laboratorio (hermana de BarraTikTok). */
export const BarraYouTube: React.FC = () => {
  const [yt, setYt] = useState<EstadoYouTube | null>(null);
  const [aviso, setAviso] = useState('');
  const [editCreds, setEditCreds] = useState(false);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');

  const cargar = useCallback(async () => {
    try {
      const r = await pedirYt<{ youtube: EstadoYouTube }>('/api/youtube/estado');
      setYt(r.youtube);
      return r.youtube;
    } catch {
      return null;
    }
  }, []);

  const sincronizar = useCallback(async () => {
    setAviso('');
    try {
      const r = await pedirYt<{ youtube: EstadoYouTube }>('/api/youtube/sincronizar', { method: 'POST', body: '{}' });
      setYt({ ...r.youtube, sync: { ...r.youtube.sync, activo: true } });
    } catch (e: any) {
      setAviso(e.message);
    }
  }, []);

  const conectar = async () => {
    setAviso('');
    try {
      const r = await pedirYt<{ youtube: EstadoYouTube; mensaje: string }>('/api/youtube/conectar', { method: 'POST', body: '{}' });
      setYt({ ...r.youtube, conectando: true });
      setAviso(r.mensaje || 'Autoriza tu canal en el navegador…');
    } catch (e: any) {
      setAviso(e.message);
    }
  };

  const guardarCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    setAviso('');
    try {
      const r = await pedirYt<{ youtube: EstadoYouTube }>('/api/youtube/credenciales', {
        method: 'POST',
        body: JSON.stringify({ clientId, clientSecret })
      });
      setYt(r.youtube);
      setClientId('');
      setClientSecret('');
      setEditCreds(false);
      setAviso('Credenciales guardadas. Pulsa «Conectar YouTube».');
    } catch (err: any) {
      setAviso(err.message);
    }
  };

  useEffect(() => {
    cargar().then((x) => {
      if (x?.conectado && !x.sync.activo && (!x.ultimaSincronizacion || Date.now() - new Date(x.ultimaSincronizacion).getTime() > 6 * 3600e3)) {
        sincronizar();
      }
    });
  }, [cargar, sincronizar]);

  const trabajando = Boolean(yt?.sync.activo || yt?.conectando);
  useEffect(() => {
    if (!trabajando) return;
    const id = window.setInterval(async () => {
      const x = await cargar();
      if (x && !x.sync.activo && !x.conectando) setAviso('');
    }, 2000);
    return () => window.clearInterval(id);
  }, [trabajando, cargar]);

  if (!yt) return null;
  const nota = yt.sync.error || yt.sync.aviso || aviso;

  return (
    <div className="relative flex items-center gap-1.5 min-w-0 text-[11px]">
      <Youtube className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
      <span
        className="text-slate-400 truncate"
        title={yt.canal ? `${yt.canal.titulo} (${yt.canal.suscriptores} subs) · ${yt.totalVideos} videos · ${hace(yt.ultimaSincronizacion)}` : 'YouTube Data API v3 + Analytics'}
      >
        <span className="font-bold text-slate-200">YouTube</span>{' '}
        {yt.conectado
          ? `${yt.canal?.handle || yt.canal?.titulo || 'Conectado'} · ${yt.totalVideos} videos · ${hace(yt.ultimaSincronizacion)}`
          : yt.tieneCredenciales ? 'listo para conectar' : 'sin credenciales'}
        {yt.conectado && yt.analyticsDisponible ? <span className="text-emerald-300"> · Analytics ✓</span> : null}
      </span>

      {yt.conectado ? (
        <button
          type="button"
          onClick={sincronizar}
          disabled={trabajando}
          title="Sincronizar videos, retención y YouTube Analytics"
          className="flex items-center gap-1 px-2 py-1 rounded-md border border-slate-700 text-slate-300 hover:border-red-400/70 disabled:opacity-50 flex-shrink-0"
        >
          <RefreshCw className={`w-3 h-3 ${yt.sync.activo ? 'animate-spin' : ''}`} />
          {yt.sync.activo ? (yt.sync.fase || 'Sincronizando…') : 'Sincronizar'}
        </button>
      ) : null}

      {yt.tieneCredenciales && (!yt.conectado || yt.sync.error?.includes('caducó')) ? (
        <button
          type="button"
          onClick={conectar}
          disabled={trabajando}
          title="Abre Google para autorizar tu canal de YouTube (puede ser otra cuenta distinta a Google Cloud)"
          className="flex items-center gap-1 px-2 py-1 rounded-md border border-red-500/50 text-red-200 hover:bg-red-500/10 disabled:opacity-50 flex-shrink-0"
        >
          {yt.conectando ? <Loader2 className="w-3 h-3 animate-spin" /> : <Youtube className="w-3 h-3" />}
          {yt.conectando ? 'Esperando Google…' : 'Conectar YouTube'}
        </button>
      ) : null}

      <button
        type="button"
        onClick={() => setEditCreds((v) => !v)}
        title={yt.tieneCredenciales ? `Credenciales OAuth (${yt.clientIdMask})` : 'Configurar Client ID / Client Secret de Google Cloud'}
        className="p-1 rounded-md border border-slate-700/80 text-slate-400 hover:text-slate-200 flex-shrink-0"
      >
        <KeyRound className="w-3 h-3" />
      </button>

      {nota ? (
        <span className={`truncate max-w-[240px] ${yt.sync.error ? 'text-red-300' : 'text-amber-200/80'}`} title={nota}>
          {nota}
        </span>
      ) : null}

      {editCreds ? (
        <form
          onSubmit={guardarCreds}
          className="absolute right-0 top-8 z-40 w-80 p-3 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl space-y-2"
        >
          <div className="text-[11px] font-bold text-slate-200 flex items-center justify-between">
            <span>Credenciales OAuth Google Cloud</span>
            <button type="button" onClick={() => setEditCreds(false)} className="text-slate-500 hover:text-slate-300">✕</button>
          </div>
          {yt.tieneCredenciales ? (
            <p className="text-[10.5px] text-emerald-300/90 font-mono">Actual: {yt.clientIdMask}</p>
          ) : null}
          <input
            type="text"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            placeholder="Client ID (…apps.googleusercontent.com)"
            className="w-full px-2 py-1.5 rounded-md bg-slate-950 border border-slate-700 text-[11px] text-slate-100"
            required
          />
          <input
            type="password"
            value={clientSecret}
            onChange={(e) => setClientSecret(e.target.value)}
            placeholder="Client Secret (GOCSPX-…)"
            className="w-full px-2 py-1.5 rounded-md bg-slate-950 border border-slate-700 text-[11px] text-slate-100"
            required
          />
          <button
            type="submit"
            className="w-full py-1.5 rounded-md bg-red-500 hover:bg-red-400 text-white font-bold text-[11px]"
          >
            Guardar en credenciales seguras
          </button>
        </form>
      ) : null}
    </div>
  );
};

/** Panel de publicación y programación oficial en YouTube dentro de Etapa 5 · Entrega. */
export const YouTubePublisherCard: React.FC<{ project: VideoProject; darkMode: boolean }> = ({ project, darkMode }) => {
  const [abierto, setAbierto] = useState(false);
  const [yt, setYt] = useState<EstadoYouTube | null>(null);
  const esVertical = (project.formato || 'vertical') === 'vertical';

  const [titulo, setTitulo] = useState(() => String(project.titulo || '').slice(0, 100));
  const [descripcion, setDescripcion] = useState(() => {
    const base = project.creadorRecomendacion?.temaRecomendado || project.titulo || '';
    return esVertical ? `${base}\n\n#Shorts #IA #Programacion` : `${base}\n\n#IA #Tecnologia`;
  });
  const [etiquetas, setEtiquetas] = useState(esVertical ? 'IA, programacion, herramientas gratis, shorts' : 'IA, programacion, tecnologia');
  const [modo, setModo] = useState<'programar' | 'private' | 'unlisted' | 'public'>('programar');
  const [fechaLocal, setFechaLocal] = useState('');
  const [subirMiniatura, setSubirMiniatura] = useState(!esVertical);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [resultado, setResultado] = useState<any>(null);

  const cargar = useCallback(async () => {
    try {
      const r = await pedirYt<{ youtube: EstadoYouTube }>('/api/youtube/estado');
      setYt(r.youtube);
      if (!fechaLocal && r.youtube.proximoHorarioSugerido?.localInput) {
        setFechaLocal(r.youtube.proximoHorarioSugerido.localInput);
      }
      return r.youtube;
    } catch {
      return null;
    }
  }, [fechaLocal]);

  useEffect(() => {
    if (abierto) void cargar();
  }, [abierto, cargar]);

  useEffect(() => {
    if (!yt?.conectando) return;
    const id = window.setInterval(async () => {
      const x = await cargar();
      if (x && !x.conectando) setAviso('');
    }, 2000);
    return () => window.clearInterval(id);
  }, [yt?.conectando, cargar]);

  const conectar = async () => {
    setError('');
    setAviso('');
    try {
      const r = await pedirYt<{ youtube: EstadoYouTube; mensaje: string }>('/api/youtube/conectar', { method: 'POST', body: '{}' });
      setYt({ ...r.youtube, conectando: true });
      setAviso(r.mensaje || 'Autoriza tu canal en el navegador…');
    } catch (e: any) {
      setError(e.message);
    }
  };

  const subir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project.renderPath) return;
    setError('');
    setResultado(null);
    setSubiendo(true);
    try {
      const publishAt = modo === 'programar' && fechaLocal ? new Date(fechaLocal).toISOString() : null;
      const privacidad = modo === 'programar' ? 'private' : modo;
      const r = await pedirYt<{ resultado: any; youtube: EstadoYouTube }>('/api/youtube/subir', {
        method: 'POST',
        body: JSON.stringify({
          videoPath: project.renderPath,
          titulo,
          descripcion,
          etiquetas,
          privacidad,
          publishAt,
          miniaturaPath: project.portadaPath || null,
          subirMiniatura: Boolean(subirMiniatura && project.portadaPath)
        })
      });
      setResultado(r.resultado);
      setYt(r.youtube);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubiendo(false);
    }
  };

  const boxCls = darkMode
    ? 'bg-slate-950/70 border-slate-800 text-slate-200'
    : 'bg-slate-50 border-slate-200 text-slate-800';
  const inputCls = darkMode
    ? 'w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:border-red-400 outline-none'
    : 'w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 focus:border-red-500 outline-none';

  return (
    <div className={`rounded-2xl border p-4 space-y-3 ${boxCls}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Youtube className="w-4 h-4 text-red-500" />
          <span className="text-xs font-extrabold tracking-tight">
            Publicar / Programar en YouTube {esVertical ? '(Short 9:16)' : '(Video 16:9)'}
          </span>
          {yt?.canal ? (
            <span className="text-[11px] text-slate-400">· {yt.canal.titulo} {yt.canal.handle}</span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => setAbierto((v) => !v)}
          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white flex items-center gap-1.5"
        >
          <Upload className="w-3.5 h-3.5" />
          {abierto ? 'Ocultar' : 'Programar en YouTube'}
        </button>
      </div>

      {abierto ? (
        <div className="pt-2 border-t border-slate-800/70 space-y-3">
          {!yt?.conectado ? (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-red-500/10 border border-red-500/30">
              <div className="text-xs text-slate-300 space-y-0.5">
                <p className="font-bold text-red-200">Conecta tu canal oficial de YouTube</p>
                <p className="text-[11px] text-slate-400">
                  {yt?.tieneCredenciales
                    ? 'Tus credenciales de Google Cloud ya están guardadas. Solo autoriza tu canal en el navegador.'
                    : 'Configura tu Client ID y Client Secret en el Laboratorio o en Modo Creador.'}
                </p>
              </div>
              <button
                type="button"
                onClick={conectar}
                disabled={Boolean(yt?.conectando || !yt?.tieneCredenciales)}
                className="px-3 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white disabled:opacity-50 flex items-center gap-1.5"
              >
                {yt?.conectando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Youtube className="w-3.5 h-3.5" />}
                {yt?.conectando ? 'Esperando autorización…' : 'Conectar YouTube'}
              </button>
            </div>
          ) : (
            <form onSubmit={subir} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Título ({titulo.length}/100)
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">Descripción</label>
                <textarea
                  rows={3}
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">Etiquetas (separadas por coma)</label>
                  <input
                    type="text"
                    value={etiquetas}
                    onChange={(e) => setEtiquetas(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">Visibilidad / Programación</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: 'programar', label: 'Programar', Icon: Calendar },
                      { id: 'private', label: 'Privado', Icon: Lock },
                      { id: 'unlisted', label: 'Oculto', Icon: EyeOff },
                      { id: 'public', label: 'Público ya', Icon: Globe }
                    ].map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setModo(id as any)}
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border flex items-center justify-center gap-1 ${
                          modo === id
                            ? 'bg-red-600/20 border-red-500 text-red-200'
                            : 'border-slate-700 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Icon className="w-3 h-3" /> {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {modo === 'programar' ? (
                <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-1.5">
                  <label className="block text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" /> Fecha y hora de publicación automática (tu hora local)
                  </label>
                  <input
                    type="datetime-local"
                    value={fechaLocal}
                    onChange={(e) => setFechaLocal(e.target.value)}
                    className={inputCls}
                    required
                  />
                  {yt.proximoHorarioSugerido?.motivo ? (
                    <p className="text-[10.5px] text-slate-400">{yt.proximoHorarioSugerido.motivo}</p>
                  ) : null}
                </div>
              ) : null}

              {project.portadaPath ? (
                <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={subirMiniatura}
                    onChange={(e) => setSubirMiniatura(e.target.checked)}
                    className="rounded border-slate-600"
                  />
                  Subir <span className="font-mono">portada.png</span> como miniatura personalizada
                  {esVertical ? <span className="text-slate-500">(en Shorts YouTube suele usar el 1.er fotograma)</span> : null}
                </label>
              ) : null}

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={subiendo}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold bg-red-600 hover:bg-red-500 text-white disabled:opacity-50 flex items-center gap-2"
                >
                  {subiendo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {subiendo
                    ? 'Subiendo MP4 a YouTube…'
                    : modo === 'programar' ? 'Subir y programar en YouTube' : 'Subir a YouTube ahora'}
                </button>
                <span className="text-[10.5px] text-slate-500">
                  API oficial YouTube Data v3 (se publica aunque apagues tu Mac).
                </span>
              </div>
            </form>
          )}

          {aviso ? <p className="text-xs text-amber-300">{aviso}</p> : null}
          {error ? (
            <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          ) : null}

          {resultado ? (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-emerald-300">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  ¡Subido a YouTube! {resultado.publishAt ? `Programado para ${new Date(resultado.publishAt).toLocaleString()}` : `Estado: ${resultado.privacidad}`}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href={resultado.url} target="_blank" rel="noreferrer" className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:border-emerald-400 flex items-center gap-1">
                  Ver en YouTube <ExternalLink className="w-3 h-3" />
                </a>
                <a href={resultado.studioUrl} target="_blank" rel="noreferrer" className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:border-amber-400 flex items-center gap-1">
                  Abrir en YouTube Studio <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              {resultado.avisoMiniatura ? <p className="text-[11px] text-amber-300">{resultado.avisoMiniatura}</p> : null}
              {resultado.notaAuditoria ? <p className="text-[10.5px] text-slate-400">{resultado.notaAuditoria}</p> : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

/** Sección completa de YouTube dentro de Opciones / Configuración (SettingsModal). */
export const YouTubeSettings: React.FC<{
  t: Record<string, string>;
  btnPrimary: string;
  btnGhost: string;
  inputCls: string;
  onEstado?: (conectado: boolean) => void;
}> = ({ t, btnPrimary, btnGhost, inputCls, onEstado }) => {
  const [yt, setYt] = useState<EstadoYouTube | null>(null);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const r = await pedirYt<{ youtube: EstadoYouTube }>('/api/youtube/estado');
      setYt(r.youtube);
      onEstado?.(Boolean(r.youtube.conectado));
      return r.youtube;
    } catch {
      return null;
    }
  }, [onEstado]);

  useEffect(() => { void cargar(); }, [cargar]);

  const trabajando = Boolean(yt?.sync.activo || yt?.conectando);
  useEffect(() => {
    if (!trabajando) return;
    const id = window.setInterval(() => { void cargar(); }, 2000);
    return () => window.clearInterval(id);
  }, [trabajando, cargar]);

  const guardarCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuardando(true);
    setAviso(null);
    try {
      const r = await pedirYt<{ youtube: EstadoYouTube }>('/api/youtube/credenciales', {
        method: 'POST',
        body: JSON.stringify({ clientId, clientSecret })
      });
      setYt(r.youtube);
      setClientId('');
      setClientSecret('');
      setAviso({ ok: true, texto: 'Credenciales OAuth guardadas en tu Mac (permisos 0600). Ahora pulsa «Conectar canal».' });
    } catch (err: any) {
      setAviso({ ok: false, texto: err.message });
    } finally {
      setGuardando(false);
    }
  };

  const conectar = async () => {
    setAviso(null);
    try {
      const r = await pedirYt<{ youtube: EstadoYouTube; mensaje: string }>('/api/youtube/conectar', { method: 'POST', body: '{}' });
      setYt({ ...r.youtube, conectando: true });
      setAviso({ ok: true, texto: r.mensaje });
    } catch (err: any) {
      setAviso({ ok: false, texto: err.message });
    }
  };

  const sincronizar = async () => {
    setAviso(null);
    try {
      const r = await pedirYt<{ youtube: EstadoYouTube }>('/api/youtube/sincronizar', { method: 'POST', body: '{}' });
      setYt({ ...r.youtube, sync: { ...r.youtube.sync, activo: true } });
    } catch (err: any) {
      setAviso({ ok: false, texto: err.message });
    }
  };

  const desconectar = async () => {
    if (!window.confirm('¿Desconectar tu sesión de YouTube? (Se conservarán tu Client ID y Client Secret)')) return;
    setAviso(null);
    try {
      const r = await pedirYt<{ youtube: EstadoYouTube }>('/api/youtube/desconectar', { method: 'POST', body: '{}' });
      setYt(r.youtube);
      onEstado?.(false);
      setAviso({ ok: true, texto: 'Sesión de YouTube desconectada.' });
    } catch (err: any) {
      setAviso({ ok: false, texto: err.message });
    }
  };

  const programados = (yt as any)?.analisis?.programados || [];
  const shorts = (yt as any)?.analisis?.shorts || null;
  const largos = (yt as any)?.analisis?.largos || null;

  return (
    <div className="space-y-5">
      <p className={`text-[13px] leading-relaxed ${t.muted}`}>
        Conecta tu canal oficial con <strong>YouTube Data API v3</strong> y <strong>YouTube Analytics API</strong> para analizar retención, % visto y suscriptores en el Laboratorio/Modo Creador (cruzado con TikTok en 9:16 y separado en 16:9) y programar subidas automáticas desde Entrega.
      </p>

      {aviso ? (
        <div className={`rounded-xl border px-3 py-2 text-[12px] ${aviso.ok ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-red-500/10 border-red-500/30 text-red-300'}`}>
          {aviso.texto}
        </div>
      ) : null}

      {yt?.sync.error ? (
        <div className="rounded-xl border px-3 py-2 text-[12px] bg-red-500/10 border-red-500/30 text-red-300">
          {yt.sync.error}
        </div>
      ) : null}
      {yt?.sync.aviso ? (
        <div className="rounded-xl border px-3 py-2 text-[12px] bg-amber-500/10 border-amber-500/30 text-amber-200">
          {yt.sync.aviso}
        </div>
      ) : null}

      {/* Estado del canal */}
      <section className="space-y-2">
        <h3 className={`text-[11px] font-semibold uppercase tracking-wider px-1 ${t.faint}`}>Canal conectado</h3>
        <div className={`rounded-xl border p-4 space-y-3 ${t.card}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {yt?.canal?.thumbnail ? (
                <img src={yt.canal.thumbnail} alt="" className="w-10 h-10 rounded-full border border-white/10" />
              ) : (
                <div className="w-10 h-10 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center">
                  <Youtube className="w-5 h-5 text-red-400" />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold truncate">
                  {yt?.conectado ? (yt.canal?.titulo || 'Canal conectado') : 'Canal sin conectar'}
                  {yt?.canal?.handle ? <span className={`ml-1.5 font-normal text-[12px] ${t.muted}`}>{yt.canal.handle}</span> : null}
                </div>
                <div className={`text-[12px] ${t.muted}`}>
                  {yt?.conectado
                    ? `${(yt.canal?.suscriptores || 0).toLocaleString('es')} suscriptores · ${yt.totalVideos} videos · sincronizado ${hace(yt.ultimaSincronizacion)}${yt.analyticsDisponible ? ' · Analytics ✓' : ''}`
                    : yt?.tieneCredenciales
                      ? 'Credenciales listas. Pulsa «Conectar canal» y elige la cuenta dueña de tu canal.'
                      : 'Primero guarda tu Client ID y Client Secret abajo.'}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {yt?.conectado ? (
                <>
                  <button type="button" onClick={sincronizar} disabled={trabajando} className={btnGhost}>
                    <RefreshCw className={`w-3.5 h-3.5 ${yt.sync.activo ? 'animate-spin' : ''}`} />
                    {yt.sync.activo ? (yt.sync.fase || 'Sincronizando…') : 'Sincronizar'}
                  </button>
                  <button type="button" onClick={conectar} disabled={trabajando} className={btnGhost}>
                    Reconectar
                  </button>
                  <button type="button" onClick={desconectar} disabled={trabajando} className={btnGhost}>
                    Desconectar
                  </button>
                </>
              ) : (
                <button type="button" onClick={conectar} disabled={trabajando || !yt?.tieneCredenciales} className={btnPrimary}>
                  {yt?.conectando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Youtube className="w-3.5 h-3.5" />}
                  {yt?.conectando ? 'Esperando Google…' : 'Conectar canal'}
                </button>
              )}
            </div>
          </div>

          {yt?.conectado && (yt.resumen28d || shorts || largos) ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-white/[0.06] text-[12px]">
              <div className="p-2.5 rounded-lg bg-black/20">
                <div className={`text-[10.5px] ${t.faint}`}>Vistas (28d)</div>
                <div className="font-bold font-mono mt-0.5">{(yt.resumen28d?.vistas || 0).toLocaleString('es')}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-black/20">
                <div className={`text-[10.5px] ${t.faint}`}>% promedio visto</div>
                <div className="font-bold font-mono mt-0.5">{yt.resumen28d?.porcentajeMedioVisto != null ? `${yt.resumen28d.porcentajeMedioVisto}%` : '—'}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-black/20">
                <div className={`text-[10.5px] ${t.faint}`}>Shorts · mediana</div>
                <div className="font-bold font-mono mt-0.5">{shorts ? `${shorts.medianaVistas.toLocaleString('es')} (${shorts.totalVideos})` : '—'}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-black/20">
                <div className={`text-[10.5px] ${t.faint}`}>Largos · mediana</div>
                <div className="font-bold font-mono mt-0.5">{largos ? `${largos.medianaVistas.toLocaleString('es')} (${largos.totalVideos})` : '—'}</div>
              </div>
            </div>
          ) : null}

          {programados.length > 0 ? (
            <div className="pt-2 border-t border-white/[0.06] space-y-1">
              <div className={`text-[11px] font-semibold ${t.faint}`}>Videos programados ({programados.length})</div>
              {programados.slice(0, 4).map((p: any) => (
                <div key={p.id} className="flex items-center justify-between text-[12px]">
                  <span className="truncate">{p.titulo}</span>
                  <span className={`font-mono text-[11px] flex-shrink-0 ml-2 ${t.muted}`}>{new Date(p.publishAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {/* Credenciales OAuth de Google Cloud */}
      <section className="space-y-2">
        <h3 className={`text-[11px] font-semibold uppercase tracking-wider px-1 ${t.faint}`}>Credenciales OAuth 2.0 (Google Cloud)</h3>
        <form onSubmit={guardarCreds} className={`rounded-xl border p-4 space-y-3 ${t.card}`}>
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <span className={t.muted}>
              El mismo Client ID y Client Secret sirven para <strong>Data API v3</strong> y <strong>Analytics API</strong> (incluso si Google Cloud está en otra cuenta).
            </span>
            {yt?.tieneCredenciales ? (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[11px] font-medium flex-shrink-0">
                Guardadas ({yt.clientIdMask})
              </span>
            ) : null}
          </div>
          <div className="space-y-2">
            <div>
              <label className={`block text-[11.5px] mb-1 ${t.muted}`}>Client ID (App de escritorio)</label>
              <input
                type="text"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder={yt?.tieneCredenciales ? `Actual: ${yt.clientIdMask} (pega uno nuevo para reemplazar)` : '123456-xxxx.apps.googleusercontent.com'}
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className={`block text-[11.5px] mb-1 ${t.muted}`}>Client Secret</label>
              <input
                type="password"
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                placeholder="GOCSPX-..."
                className={inputCls}
                required
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <button type="submit" disabled={guardando} className={btnPrimary}>
              <KeyRound className="w-3.5 h-3.5" />
              {guardando ? 'Guardando…' : yt?.tieneCredenciales ? 'Actualizar credenciales' : 'Guardar credenciales'}
            </button>
            <span className={`text-[11px] ${t.faint}`}>Se guarda solo en tu Mac (credenciales/youtube.json, modo 600).</span>
          </div>
        </form>
      </section>
    </div>
  );
};
