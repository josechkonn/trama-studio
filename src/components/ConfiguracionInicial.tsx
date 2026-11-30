import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, ChevronDown, ChevronRight, Download, Loader2 } from 'lucide-react';
import { TRAMA_THEME } from '../theme/tokens';
import {
  CLAVE_CONFIG_INICIAL,
  CLAVE_DEPENDENCIAS_OMITIDAS,
  resumirPiezas,
  siguienteElegido,
  type IdPieza,
  type ItemPieza,
  type RespuestaPiezas,
  type SeleccionOpcionales
} from '../primerArranque';
import { ClaudeCodeSettings } from './ClaudeCodeSettings';
import { CodexSettings } from './CodexSettings';

const API = 'http://localhost:4949';
const TOTAL_PASOS = 5;
const MONO = "'JetBrains Mono', 'SF Mono', Menlo, monospace";

interface Props {
  darkMode: boolean;
  onTerminar: (r: { dependenciasOmitidas: boolean }) => void;
}

const leerModeloGuardado = () => {
  try { return localStorage.getItem('trama_selected_model') || ''; } catch { return ''; }
};

const postPieza = (id: IdPieza) =>
  fetch(`${API}/api/piezas/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {});

/** First-run setup wizard: dependencies, VoiceStudio and AI accounts. Every step can be skipped. */
export const ConfiguracionInicial: React.FC<Props> = ({ darkMode, onTerminar }) => {
  const t = darkMode ? TRAMA_THEME.dark : TRAMA_THEME.light;
  const [paso, setPaso] = useState(1);
  const [respuesta, setRespuesta] = useState<RespuestaPiezas | null>(null);
  const [servidorCaido, setServidorCaido] = useState(false);
  const [elegidos, setElegidos] = useState<SeleccionOpcionales>({});
  const [instalando, setInstalando] = useState(false);
  const [voiceIniciado, setVoiceIniciado] = useState(false);
  const [abierta, setAbierta] = useState<'claude' | 'codex' | 'antigravity' | null>(null);
  const [modeloClaude, setModeloClaude] = useState(leerModeloGuardado);
  const [modeloCodex, setModeloCodex] = useState(leerModeloGuardado);
  const [cuentas, setCuentas] = useState<{ claude: boolean; codex: boolean; antigravity: string[] }>({ claude: false, codex: false, antigravity: [] });
  const [conectandoAgy, setConectandoAgy] = useState(false);
  const [avisoAgy, setAvisoAgy] = useState('');
  const pedidos = useRef(new Set<IdPieza>());
  const fallos = useRef(0);
  const inicializado = useRef(false);

  const items = useMemo(() => resumirPiezas(respuesta), [respuesta]);
  const dependencias = items.filter((i) => i.id !== 'voiceStudio');
  const voice = items.find((i) => i.id === 'voiceStudio');

  // Poll the pieces on the dependencies and VoiceStudio steps, and on the final summary.
  useEffect(() => {
    if (paso !== 2 && paso !== 3 && paso !== 5) return;
    let vivo = true;
    let enCurso = false;
    const consultar = async () => {
      // The server answers from its cache; never stack requests anyway.
      if (enCurso) return;
      enCurso = true;
      try {
        const datos = await (await fetch(`${API}/api/piezas`)).json();
        if (!vivo) return;
        fallos.current = 0;
        setServidorCaido(false);
        if (datos?.success) setRespuesta(datos.piezas);
      } catch {
        fallos.current += 1;
        if (vivo && fallos.current >= 3) setServidorCaido(true);
      } finally {
        enCurso = false;
      }
    };
    consultar();
    const id = window.setInterval(consultar, 1000);
    return () => { vivo = false; window.clearInterval(id); };
  }, [paso]);

  // Default selection once the first response arrives: essentials on, optionals by default flag.
  useEffect(() => {
    if (!respuesta || inicializado.current) return;
    inicializado.current = true;
    const base: SeleccionOpcionales = {};
    for (const i of resumirPiezas(respuesta)) {
      if (i.id !== 'voiceStudio') base[i.id] = i.opcional ? Boolean(i.seleccionadoPorDefecto) : true;
    }
    setElegidos(base);
  }, [respuesta]);

  // Sequential install of the chosen pieces.
  useEffect(() => {
    if (!instalando || !respuesta) return;
    const siguiente = siguienteElegido(dependencias, elegidos);
    if (siguiente && !pedidos.current.has(siguiente)) {
      pedidos.current.add(siguiente);
      void postPieza(siguiente);
    }
  }, [instalando, items, elegidos]);

  const hayInstalando = dependencias.some((i) => i.estado === 'instalando');
  const hayError = dependencias.some((i) => i.estado === 'error');
  const pendientesElegidos = dependencias.some((i) => elegidos[i.id] && i.estado !== 'listo');
  const instalacionTerminada = instalando && !hayInstalando && !hayError && !pendientesElegidos;
  const esencialesFaltan = dependencias.some((i) => !i.opcional && i.estado !== 'listo');

  // Accounts: refresh status on step 4 and 5.
  useEffect(() => {
    if (paso !== 4 && paso !== 5) return;
    let vivo = true;
    let enCurso = false;
    const cargar = async () => {
      if (enCurso) return;
      enCurso = true;
      const [cl, cx, ag] = await Promise.all([
        fetch(`${API}/api/claude-code/status`).then((r) => r.json()).catch(() => null),
        fetch(`${API}/api/codex/status`).then((r) => r.json()).catch(() => null),
        fetch(`${API}/api/antigravity/cuentas`).then((r) => r.json()).catch(() => null)
      ]);
      if (!vivo) return;
      setCuentas({
        claude: Boolean(cl?.success && cl.account),
        codex: Boolean(cx?.success && cx.account),
        antigravity: ag?.success && Array.isArray(ag.cuentas) ? ag.cuentas.map((c: any) => c.email).filter(Boolean) : []
      });
      enCurso = false;
    };
    void cargar();
    const id = window.setInterval(cargar, 3000);
    const alActualizar = () => { void cargar(); };
    window.addEventListener('trama-claude-code-updated', alActualizar);
    window.addEventListener('trama-antigravity-updated', alActualizar);
    return () => {
      vivo = false;
      window.clearInterval(id);
      window.removeEventListener('trama-claude-code-updated', alActualizar);
      window.removeEventListener('trama-antigravity-updated', alActualizar);
    };
  }, [paso]);

  const conectarAntigravity = async () => {
    setConectandoAgy(true);
    setAvisoAgy('Preparando el enlace de Google…');
    try {
      const abrirEnCliente = Boolean((window as any).tramaNative?.openExternal);
      const res = await fetch(`${API}/api/antigravity/iniciar-oauth`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ abrirEnCliente })
      });
      const data = await res.json();
      if (!data.success) {
        setAvisoAgy(data.error || 'No se pudo iniciar sesión.');
        return;
      }
      if (data.authUrl && abrirEnCliente) (window as any).tramaNative.openExternal(data.authUrl);
      else if (data.authUrl) window.open(data.authUrl, '_blank');
      setAvisoAgy('Termina el inicio de sesión con Google en el navegador. Esperando…');
      for (let i = 0; i < 90; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const d = await (await fetch(`${API}/api/antigravity/cuentas`)).json().catch(() => null);
        if (d?.success && Array.isArray(d.cuentas) && d.cuentas.length > 0) {
          setCuentas((prev) => ({ ...prev, antigravity: d.cuentas.map((c: any) => c.email).filter(Boolean) }));
          window.dispatchEvent(new Event('trama-antigravity-updated'));
          setAvisoAgy('Cuenta de Google conectada.');
          return;
        }
      }
      setAvisoAgy('No vimos la cuenta todavía. Puedes conectarla más tarde en Opciones.');
    } catch {
      setAvisoAgy('No se pudo contactar con el servidor local. Puedes conectarla más tarde en Opciones.');
    } finally {
      setConectandoAgy(false);
    }
  };

  const terminar = () => {
    const omitidas = esencialesFaltan;
    try {
      localStorage.setItem(CLAVE_CONFIG_INICIAL, '1');
      if (omitidas) localStorage.setItem(CLAVE_DEPENDENCIAS_OMITIDAS, '1');
      else localStorage.removeItem(CLAVE_DEPENDENCIAS_OMITIDAS);
    } catch {}
    onTerminar({ dependenciasOmitidas: omitidas });
  };

  const reintentar = (id: IdPieza) => { pedidos.current.delete(id); void postPieza(id); pedidos.current.add(id); };

  // ---- shared styles ----
  const etiqueta: React.CSSProperties = { fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', color: t.inkMuted };
  const tarjeta: React.CSSProperties = { background: t.chrome, border: `1px solid ${t.borderSubtle}`, borderRadius: 8, padding: 12 };
  const btnBase = 'transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
  const btnPrimario: React.CSSProperties = { height: 34, padding: '0 14px', borderRadius: 7, fontSize: 13, fontWeight: 600, background: t.accent, color: '#fff', outlineColor: t.focusRing };
  const btnSecundario: React.CSSProperties = { height: 32, padding: '0 12px', borderRadius: 6, fontSize: 13, background: t.elevated, color: t.ink, border: `1px solid ${t.border}`, outlineColor: t.focusRing };
  const btnTexto: React.CSSProperties = { height: 32, padding: '0 12px', borderRadius: 6, fontSize: 13, background: 'transparent', color: t.inkSecondary, outlineColor: t.focusRing };
  const parrafo: React.CSSProperties = { fontSize: 13, lineHeight: 1.5, color: t.inkSecondary };

  const estadoChip = (ok: boolean, si: string, no: string) => (
    <span className="inline-flex items-center" style={{ gap: 6, fontSize: 12, color: ok ? TRAMA_THEME.semantic.success : t.inkMuted }}>
      {ok ? <Check size={14} /> : <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 3, background: t.inkMuted }} />}
      {ok ? si : no}
    </span>
  );

  const filaDependencia = (item: ItemPieza) => {
    const marcado = Boolean(elegidos[item.id]);
    return (
      <li key={item.id} style={tarjeta}>
        <div className="flex items-start" style={{ gap: 10 }}>
          {item.estado === 'listo' ? (
            <Check size={16} className="mt-[2px] shrink-0" color={TRAMA_THEME.semantic.success} aria-hidden="true" />
          ) : item.estado === 'instalando' || item.estado === 'comprobando' ? (
            <Loader2 size={16} className="mt-[2px] shrink-0 animate-spin" color={t.accentHover} aria-hidden="true" />
          ) : item.estado === 'error' ? (
            <AlertCircle size={16} className="mt-[2px] shrink-0" color={TRAMA_THEME.semantic.warning} aria-hidden="true" />
          ) : (
            <input
              type="checkbox"
              checked={marcado}
              disabled={instalando}
              onChange={() => setElegidos((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
              aria-label={item.titulo}
              className="mt-[3px] h-4 w-4 accent-amber-500 cursor-pointer"
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between" style={{ gap: 8 }}>
              <span style={{ fontSize: 13.5, fontWeight: 600, letterSpacing: '-0.01em' }}>{item.titulo}</span>
              <span style={{ fontSize: 11.5, fontFamily: MONO, fontVariantNumeric: 'tabular-nums', color: t.inkSecondary }}>
                {item.porcentaje !== null ? `${item.porcentaje}%` : item.estado === 'falta' && item.pesoEstimadoMb ? `~${item.pesoEstimadoMb} MB` : ''}
              </span>
            </div>
            <p style={{ fontSize: 12, color: t.inkMuted, marginTop: 2 }}>{item.descripcion}</p>
            {item.estado === 'instalando' && (
              <div role="progressbar" aria-label={item.titulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.porcentaje ?? undefined}
                style={{ marginTop: 8, height: 2, background: t.elevated, borderRadius: 1, overflow: 'hidden' }}>
                <div className={item.porcentaje === null ? 'animate-pulse' : ''}
                  style={{ height: '100%', width: `${item.porcentaje ?? 100}%`, background: t.accent, transition: 'width 200ms linear' }} />
              </div>
            )}
            {(item.estado === 'instalando' || item.estado === 'error' || item.estado === 'listo' || item.estado === 'comprobando') && (
              <div className="flex items-center justify-between" style={{ marginTop: 6, gap: 8 }}>
                <span role={item.estado === 'error' ? 'alert' : undefined}
                  style={{ fontSize: 11.5, color: item.estado === 'error' ? TRAMA_THEME.semantic.warning : t.inkSecondary }}>
                  {item.detalle}
                </span>
                {item.estado === 'error' && (
                  <button type="button" onClick={() => reintentar(item.id)} className={`shrink-0 ${btnBase}`} style={{ ...btnSecundario, height: 28, padding: '0 10px', fontSize: 12 }}>
                    Reintentar
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </li>
    );
  };

  const avisoServidor = servidorCaido && (
    <p role="status" style={{ ...parrafo, fontSize: 12, color: TRAMA_THEME.semantic.warning, marginTop: 10 }}>
      No pudimos hablar con el servidor local. Puedes continuar y configurarlo después en Opciones.
    </p>
  );

  const tarjetaCuenta = (
    id: 'claude' | 'codex' | 'antigravity',
    titulo: string,
    uso: string,
    conectada: boolean,
    contenido: React.ReactNode
  ) => {
    const abiertaAhora = abierta === id;
    return (
      <li key={id} style={tarjeta}>
        <div className="flex items-start justify-between" style={{ gap: 10 }}>
          <div className="min-w-0">
            <div className="flex items-center" style={{ gap: 10 }}>
              <span style={{ fontSize: 13.5, fontWeight: 600 }}>{titulo}</span>
              {estadoChip(conectada, 'Conectada', 'Sin conectar')}
            </div>
            <p style={{ fontSize: 12, color: t.inkMuted, marginTop: 2 }}>{uso}</p>
          </div>
          <button type="button" aria-expanded={abiertaAhora} onClick={() => setAbierta(abiertaAhora ? null : id)}
            className={`shrink-0 inline-flex items-center ${btnBase}`} style={{ ...btnSecundario, height: 28, padding: '0 10px', fontSize: 12, gap: 4 }}>
            {abiertaAhora ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            {abiertaAhora ? 'Cerrar' : 'Tengo cuenta · Configurar'}
          </button>
        </div>
        {abiertaAhora && <div style={{ marginTop: 12 }}>{contenido}</div>}
      </li>
    );
  };

  // ---- steps ----
  let titulo = '';
  let cuerpo: React.ReactNode = null;
  let acciones: React.ReactNode = null;

  const atras = paso > 1 && (
    <button type="button" onClick={() => setPaso(paso - 1)} disabled={hayInstalando} className={btnBase} style={btnTexto}>Atrás</button>
  );
  const omitir = (
    <button type="button" onClick={() => setPaso(paso + 1)} className={btnBase} style={btnTexto}>Omitir</button>
  );
  const siguiente = (
    <button type="button" onClick={() => setPaso(paso + 1)} className={btnBase} style={btnPrimario}>Siguiente</button>
  );

  if (paso === 1) {
    titulo = 'Bienvenido a TRAMA Studio';
    cuerpo = (
      <>
        <p style={parrafo}>Vamos a dejar el estudio listo en cinco pasos cortos:</p>
        <ul style={{ ...parrafo, marginTop: 8, paddingLeft: 18, listStyle: 'disc' }}>
          <li>Descargar las herramientas que usa TRAMA para crear video.</li>
          <li>Instalar VoiceStudio, si quieres clonar voces en tu equipo.</li>
          <li>Conectar tus cuentas de IA (Claude, Codex o Antigravity).</li>
        </ul>
        <p style={{ ...parrafo, marginTop: 10 }}>Todo se puede omitir y cambiar después en Opciones.</p>
      </>
    );
    acciones = <>{<span />}<button type="button" onClick={() => setPaso(2)} className={btnBase} style={btnPrimario}>Empezar</button></>;
  } else if (paso === 2) {
    titulo = 'Dependencias';
    cuerpo = (
      <>
        <p style={parrafo}>Estas herramientas se descargan una sola vez. Marca las que quieras bajar ahora.</p>
        {!respuesta && !servidorCaido && <p style={{ ...parrafo, marginTop: 10 }}>Revisando tu equipo…</p>}
        {respuesta && <ul className="flex flex-col" style={{ marginTop: 12, gap: 8 }}>{dependencias.map(filaDependencia)}</ul>}
        {instalacionTerminada && <p role="status" style={{ ...parrafo, marginTop: 10, color: TRAMA_THEME.semantic.success }}>Todo lo elegido quedó listo.</p>}
        {avisoServidor}
        <div className="flex items-center" style={{ marginTop: 14, gap: 8 }}>
          <button type="button" disabled={!respuesta || instalando || !pendientesElegidos}
            onClick={() => setInstalando(true)} className={`inline-flex items-center ${btnBase}`}
            style={{ ...btnPrimario, gap: 6, opacity: !respuesta || instalando || !pendientesElegidos ? 0.5 : 1 }}>
            <Download size={14} /> Descargar seleccionadas
          </button>
          <button type="button" disabled={hayInstalando} onClick={() => setPaso(3)} className={btnBase} style={btnSecundario}>Omitir por ahora</button>
        </div>
      </>
    );
    acciones = <>{atras}{siguiente}</>;
  } else if (paso === 3) {
    const listoVoice = voice?.estado === 'listo';
    titulo = 'VoiceStudio';
    cuerpo = (
      <>
        <p style={parrafo}>Clona y sintetiza voces locales gratis en tu equipo, sin depender de servicios de pago. Pesa unos 650 MB.</p>
        <div style={{ ...tarjeta, marginTop: 12 }}>
          <div className="flex items-center justify-between" style={{ gap: 8 }}>
            <span style={{ fontSize: 13.5, fontWeight: 600 }}>VoiceStudio</span>
            {estadoChip(listoVoice, 'Listo', voice?.estado === 'instalando' ? 'Descargando…' : 'No instalado')}
          </div>
          {voice?.estado === 'instalando' && (
            <div role="progressbar" aria-label="VoiceStudio" style={{ marginTop: 8, height: 2, background: t.elevated, borderRadius: 1, overflow: 'hidden' }}>
              <div className={voice.porcentaje === null ? 'animate-pulse' : ''} style={{ height: '100%', width: `${voice.porcentaje ?? 100}%`, background: t.accent }} />
            </div>
          )}
          {voice?.estado === 'instalando' && <p style={{ fontSize: 11.5, color: t.inkSecondary, marginTop: 6 }}>{voice.detalle}</p>}
          {voice?.estado === 'error' && <p role="alert" style={{ fontSize: 11.5, color: TRAMA_THEME.semantic.warning, marginTop: 6 }}>{voice.detalle}</p>}
          {voiceIniciado && voice?.estado !== 'error' && !listoVoice && (
            <p style={{ fontSize: 12, color: t.inkSecondary, marginTop: 8 }}>Se abrirá el instalador oficial de VoiceStudio. Termina la instalación en esa ventana.</p>
          )}
        </div>
        {avisoServidor}
        {!listoVoice && (
          <div className="flex items-center" style={{ marginTop: 14, gap: 8 }}>
            <button type="button" disabled={voice?.estado === 'instalando' || !respuesta}
              onClick={() => { setVoiceIniciado(true); void postPieza('voiceStudio'); }}
              className={`inline-flex items-center ${btnBase}`}
              style={{ ...btnPrimario, gap: 6, opacity: voice?.estado === 'instalando' || !respuesta ? 0.5 : 1 }}>
              <Download size={14} /> {voice?.estado === 'error' ? 'Reintentar' : 'Instalar VoiceStudio'}
            </button>
            <button type="button" onClick={() => setPaso(4)} className={btnBase} style={btnSecundario}>No por ahora</button>
          </div>
        )}
      </>
    );
    acciones = <>{atras}{siguiente}</>;
  } else if (paso === 4) {
    titulo = 'Cuentas de IA';
    cuerpo = (
      <>
        <p style={parrafo}>Si ya tienes alguna de estas cuentas, conéctala aquí. Si no tienes ninguna, puedes seguir; necesitarás al menos una para que el Director trabaje.</p>
        <ul className="flex flex-col" style={{ marginTop: 12, gap: 8 }}>
          {tarjetaCuenta('claude', 'Claude', 'Escribe y dirige el trabajo del Director con tu suscripción de Claude.', cuentas.claude,
            <ClaudeCodeSettings selectedModel={modeloClaude} setSelectedModel={setModeloClaude} darkMode={darkMode} />)}
          {tarjetaCuenta('codex', 'Codex', 'Alternativa de OpenAI para el Director, con tu cuenta de ChatGPT.', cuentas.codex,
            <CodexSettings selectedModel={modeloCodex} setSelectedModel={setModeloCodex} darkMode={darkMode} />)}
          {tarjetaCuenta('antigravity', 'Antigravity', 'Usa modelos de Google (Gemini) con tu cuenta de Google.', cuentas.antigravity.length > 0,
            <div>
              {cuentas.antigravity.length > 0 && (
                <ul style={{ fontSize: 12.5, color: t.inkSecondary, marginBottom: 8 }}>
                  {cuentas.antigravity.map((e) => <li key={e}>{e}</li>)}
                </ul>
              )}
              <button type="button" disabled={conectandoAgy} onClick={() => void conectarAntigravity()}
                className={`inline-flex items-center ${btnBase}`} style={{ ...btnPrimario, gap: 6, opacity: conectandoAgy ? 0.6 : 1 }}>
                {conectandoAgy && <Loader2 size={14} className="animate-spin" />}
                {cuentas.antigravity.length > 0 ? 'Conectar otra cuenta' : 'Conectar con Google'}
              </button>
              {avisoAgy && <p role="status" style={{ fontSize: 12, color: t.inkSecondary, marginTop: 8 }}>{avisoAgy}</p>}
            </div>
          )}
        </ul>
      </>
    );
    acciones = <>{atras}<div className="flex" style={{ gap: 4 }}>{omitir}{siguiente}</div></>;
  } else {
    const resumen: { etiqueta: string; ok: boolean; texto: string }[] = [
      { etiqueta: 'Dependencias', ok: !esencialesFaltan, texto: esencialesFaltan ? 'Pendientes · se pueden bajar desde Opciones' : 'Listas' },
      { etiqueta: 'VoiceStudio', ok: voice?.estado === 'listo', texto: voice?.estado === 'listo' ? 'Instalado' : 'No instalado' },
      { etiqueta: 'Claude', ok: cuentas.claude, texto: cuentas.claude ? 'Conectada' : 'Sin conectar' },
      { etiqueta: 'Codex', ok: cuentas.codex, texto: cuentas.codex ? 'Conectada' : 'Sin conectar' },
      { etiqueta: 'Antigravity', ok: cuentas.antigravity.length > 0, texto: cuentas.antigravity.length > 0 ? 'Conectada' : 'Sin conectar' }
    ];
    const sinCuentas = !cuentas.claude && !cuentas.codex && cuentas.antigravity.length === 0;
    titulo = 'Todo listo';
    cuerpo = (
      <>
        <ul className="flex flex-col" style={{ gap: 6 }}>
          {resumen.map((r) => (
            <li key={r.etiqueta} className="flex items-center justify-between" style={{ ...tarjeta, padding: '8px 12px' }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{r.etiqueta}</span>
              {estadoChip(r.ok, r.texto, r.texto)}
            </li>
          ))}
        </ul>
        {sinCuentas && <p style={{ ...parrafo, fontSize: 12, color: TRAMA_THEME.semantic.warning, marginTop: 10 }}>Conecta al menos una cuenta de IA en Opciones para que el Director pueda trabajar.</p>}
        {avisoServidor}
        <p style={{ ...etiqueta, marginTop: 16 }}>Cómo empezar</p>
        <ul style={{ ...parrafo, marginTop: 6, paddingLeft: 18, listStyle: 'disc' }}>
          <li>Cuéntale tu idea al Director en el chat.</li>
          <li>Revisa el guion y las escenas antes de generar el video.</li>
          <li>Cambia cuentas y herramientas cuando quieras en Opciones.</li>
        </ul>
      </>
    );
    acciones = <>{atras}<button type="button" onClick={terminar} className={btnBase} style={btnPrimario}>Entrar al estudio</button></>;
  }

  return (
    <div className="h-screen w-screen flex items-center justify-center font-sans overflow-y-auto p-4" style={{ background: t.canvas, color: t.ink }}>
      <section
        aria-labelledby="config-inicial-titulo"
        className="w-[560px] max-w-[94vw] flex flex-col"
        style={{
          background: t.panel,
          border: `1px solid ${t.border}`,
          borderRadius: 12,
          padding: 24,
          maxHeight: '92vh',
          boxShadow: darkMode
            ? '0 24px 56px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.08)'
            : '0 12px 32px rgba(20, 20, 23, 0.12), 0 0 0 1px rgba(20, 20, 23, 0.08)'
        }}
      >
        <p style={etiqueta}>
          Paso <span style={{ fontVariantNumeric: 'tabular-nums' }}>{paso} de {TOTAL_PASOS}</span>
        </p>
        <h1 id="config-inicial-titulo" style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.02em', marginTop: 6, marginBottom: 10 }}>
          {titulo}
        </h1>
        <div className="min-h-0 flex-1 overflow-y-auto" style={{ paddingRight: 2 }}>{cuerpo}</div>
        <div className="flex items-center justify-between" style={{ marginTop: 18, gap: 8 }}>{acciones}</div>
      </section>
    </div>
  );
};
