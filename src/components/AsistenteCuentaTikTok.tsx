import React, { useEffect, useState } from 'react';
import { AlertTriangle, AtSign, Check, Circle, Globe, Loader2, Sparkles, X } from 'lucide-react';
import { CreadorAnalisisEstado, CreadorEstadoPublico } from '../types';
import { pedirConectarIA } from './ConectarIA';

const API = 'http://localhost:4949';

export const modeloElegido = () => {
  try { return localStorage.getItem('trama_selected_model') || ''; } catch { return ''; }
};

export async function pedirCreador(ruta: string, { cuentaId = '', method = 'GET', body }: { cuentaId?: string; method?: string; body?: unknown } = {}) {
  const r = await fetch(`${API}/api/creador${ruta}${cuentaId ? `?creadorCuentaId=${encodeURIComponent(cuentaId)}` : ''}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined
  }).catch(() => { throw new Error('El servidor de TRAMA no respondió.'); });
  const d = await r.json();
  if (!r.ok || !d.success) throw new Error(d.error || 'No se pudo completar la acción.');
  return d;
}

export const PasosAnalisis: React.FC<{ analisis: CreadorAnalisisEstado; muted: string }> = ({ analisis, muted }) => (
  <ul className="space-y-2" aria-live="polite">
    {analisis.pasos.map((p) => (
      <li key={p.clave} className="flex items-start gap-2 text-[13px]">
        {p.estado === 'activo' ? <Loader2 className="w-4 h-4 mt-0.5 flex-shrink-0 animate-spin text-trama-400" />
          : p.estado === 'listo' ? <Check className="w-4 h-4 mt-0.5 flex-shrink-0 text-emerald-500" />
          : p.estado === 'error' ? <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0 text-amber-500" />
          : <Circle className={`w-4 h-4 mt-0.5 flex-shrink-0 ${muted}`} />}
        <span className="min-w-0">
          <span className={p.estado === 'pendiente' ? muted : ''}>{p.texto}</span>
          {p.detalle && <span className={`block text-xs break-words ${p.estado === 'error' ? 'text-amber-500' : muted}`}>{p.detalle}</span>}
        </span>
      </li>
    ))}
  </ul>
);

interface Props {
  t: { card: string; muted: string; faint: string; input: string };
  btnPrimary: string;
  btnGhost: string;
  inputCls: string;
  /** Existing account to analyse again; without it the assistant connects a new one. */
  cuentaInicial?: string;
  /** Receives the account that keeps connecting or being analysed in the background, if any. */
  onCerrar: (pendiente: string) => void;
  onEstado: (estado: CreadorEstadoPublico) => void;
}

/** Connects a TikTok account, shows how it is analysed and lets the user correct the niche in their own words. */
export const AsistenteCuentaTikTok: React.FC<Props> = ({ t, btnPrimary, btnGhost, inputCls, cuentaInicial = '', onCerrar, onEstado }) => {
  const [cuentaId, setCuentaId] = useState(cuentaInicial);
  const [relato, setRelato] = useState('');
  const [handle, setHandle] = useState('');
  const [correccion, setCorreccion] = useState('');
  const [estado, setEstado] = useState<CreadorEstadoPublico | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [vuelta, setVuelta] = useState(0);

  const analisis = estado?.analisis;
  const terminado = Boolean(analisis?.terminado && !analisis.activo);

  useEffect(() => {
    if (!cuentaId || terminado) return;
    let vigente = true;
    let timer = 0;
    const mirar = async () => {
      try {
        const d = await pedirCreador(`/cuentas/${cuentaId}/progreso`);
        if (!vigente) return;
        if (d.conexion.estado === 'error') {
          setError(d.conexion.error);
          setCuentaId('');
          return;
        }
        setEstado(d.estado);
        if (d.conexion.estado === 'conectada') onEstado(d.estado);
      } catch { /* the next read tries again */ }
      if (vigente) timer = window.setTimeout(mirar, 1500);
    };
    void mirar();
    return () => { vigente = false; window.clearTimeout(timer); };
  }, [cuentaId, terminado, vuelta]);

  const cerrar = () => onCerrar(terminado ? '' : cuentaId);

  const enviar = async (accion: () => Promise<void>) => {
    setEnviando(true);
    setError('');
    try { await accion(); } catch (e: any) { setError(e.message); } finally { setEnviando(false); }
  };

  const conectar = (metodo: 'chrome' | 'handle') => enviar(async () => {
    const d = await pedirCreador('/cuentas/conectar', { method: 'POST', body: { metodo, handle, relato, model: modeloElegido() } });
    setEstado(null);
    setCuentaId(d.cuentaId);
  });

  const corregir = () => enviar(async () => {
    await pedirCreador('/analizar', { cuentaId, method: 'POST', body: { correccion, model: modeloElegido() } });
    setCorreccion('');
    setEstado(null);
    setVuelta((n) => n + 1);
  });

  const analizarDeNuevo = () => enviar(async () => {
    await pedirCreador('/analizar', { cuentaId, method: 'POST', body: { model: modeloElegido() } });
    setEstado(null);
    setVuelta((n) => n + 1);
  });

  const areaCls = `w-full rounded-lg border px-2.5 py-2 text-[13px] outline-none transition-colors resize-none ${t.input}`;
  const nicho = estado?.nicho;
  const dato = (titulo: string, valor?: string) => valor ? (
    <div>
      <dt className={`text-xs ${t.muted}`}>{titulo}</dt>
      <dd className="text-[13px] break-words">{valor}</dd>
    </div>
  ) : null;

  return (
    <section className={`rounded-xl border p-4 space-y-4 ${t.card}`} aria-label="Conectar cuenta de TikTok">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">
            {!cuentaId ? 'Agregar cuenta de TikTok' : terminado ? `Así entendí ${estado?.tiktok.handle || 'tu cuenta'}` : `Analizando ${estado?.tiktok.handle || 'tu cuenta'}`}
          </h3>
          <p className={`text-xs mt-0.5 ${t.muted}`}>
            {!cuentaId
              ? 'TRAMA analizará la cuenta y definirá su nicho, sus referencias y su estrategia. Cada cuenta guarda su propia memoria.'
              : terminado ? 'Puedes corregirlo con tus palabras o cambiar cada campo en la pestaña Nicho.' : 'Puede tardar unos minutos. Si cierras este panel, el análisis continúa.'}
          </p>
        </div>
        <button type="button" onClick={cerrar} aria-label="Cerrar" className={`p-1 rounded-lg ${t.muted}`}><X className="w-4 h-4" /></button>
      </header>

      {error && (
        <p role="alert" className="rounded-lg bg-rose-500/10 text-rose-400 px-3 py-2 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />{error}
        </p>
      )}

      {!cuentaId && (
        <>
          <label className="block space-y-1">
            <span className="text-[13px] font-medium">Cuéntanos un poco más sobre tu nicho o lo que haces</span>
            <textarea
              rows={4}
              maxLength={3000}
              value={relato}
              onChange={(e) => setRelato(e.target.value)}
              placeholder="Ej. Tengo un taller de motos y enseño mantenimiento básico a gente que nunca ha tocado una. Quiero vender mi curso. Hablo directo, sin tecnicismos."
              className={areaCls}
            />
            <span className={`block text-xs ${t.faint}`}>Opcional, pero lo que escribas pesa más que lo que la IA deduzca de tus videos.</span>
          </label>
          <label className="block space-y-1">
            <span className="text-[13px] font-medium">Usuario de TikTok</span>
            <input type="text" value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@tu_usuario" className={inputCls} />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => conectar('chrome')} disabled={enviando} className={btnPrimary}>
              {enviando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
              Conectar con Chrome
            </button>
            <button type="button" onClick={() => conectar('handle')} disabled={enviando || !handle.trim()} className={btnGhost}>
              <AtSign className="w-3.5 h-3.5" />
              Usar solo el usuario
            </button>
          </div>
          <p className={`text-xs ${t.faint}`}>Con Chrome inicias sesión en una ventana aparte para esta cuenta y TRAMA puede leer también tu retención.</p>
        </>
      )}

      {cuentaId && !terminado && (analisis?.pasos.length
        ? <PasosAnalisis analisis={analisis} muted={t.muted} />
        : <p className="flex items-center gap-2 text-[13px]" aria-live="polite"><Loader2 className="w-4 h-4 animate-spin text-trama-400" />{estado?.conectandoChrome ? 'Inicia sesión en la ventana de Chrome que se abrió.' : 'Conectando la cuenta…'}</p>
      )}

      {cuentaId && terminado && nicho && analisis && (
        <>
          {analisis.resumen && <p className="text-[13px]">{analisis.resumen}</p>}
          {analisis.aviso && (
            <div role="alert" className="space-y-2">
              <p className="text-xs text-amber-500">{analisis.aviso}</p>
              <div className="flex flex-wrap gap-2">
                {analisis.sinIA && <button type="button" onClick={() => pedirConectarIA()} className={btnPrimary}><Sparkles className="w-3.5 h-3.5" />Conectar una IA</button>}
                {!analisis.conIA && <button type="button" onClick={analizarDeNuevo} disabled={enviando} className={btnGhost}>Volver a analizar</button>}
              </div>
            </div>
          )}
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {dato('Nicho', nicho.nombre)}
            {dato('Audiencia', nicho.audiencia)}
            {dato('Enfoque', nicho.descripcion)}
            {dato('Referencias', nicho.watchlist.join(', '))}
            {dato('Búsquedas', nicho.keywords.join(', '))}
            {dato('Hashtags', nicho.hashtags.join(' '))}
          </dl>
          {nicho.estrategia.length > 0 && (
            <div>
              <h4 className={`text-xs ${t.muted}`}>Estrategia inicial</h4>
              <ul className="list-disc pl-4 text-[13px] space-y-1 mt-1">{nicho.estrategia.map((e) => <li key={e}>{e}</li>)}</ul>
            </div>
          )}
          {analisis.pasos.some((p) => p.estado === 'error') && (
            <PasosAnalisis analisis={{ ...analisis, pasos: analisis.pasos.filter((p) => p.estado === 'error') }} muted={t.muted} />
          )}
          <label className="block space-y-1">
            <span className="text-[13px] font-medium">¿Algo no encaja?</span>
            <textarea rows={2} maxLength={2000} value={correccion} onChange={(e) => setCorreccion(e.target.value)} placeholder="Ej. No es para expertos, es para gente que empieza. Quita las referencias en inglés." className={areaCls} />
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={corregir} disabled={enviando || !correccion.trim()} className={btnGhost}>
              {enviando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Corregir con IA
            </button>
            <button type="button" onClick={cerrar} className={btnPrimary}><Check className="w-3.5 h-3.5" />Listo</button>
          </div>
        </>
      )}
    </section>
  );
};
