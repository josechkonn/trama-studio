import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Download, Loader2 } from 'lucide-react';
import { TRAMA_THEME } from '../theme/tokens';
import {
  necesitaPreparar,
  resumirPiezas,
  siguientePorInstalar,
  type IdPieza,
  type ItemPieza,
  type RespuestaPiezas,
  type SeleccionOpcionales
} from '../primerArranque';

const API = 'http://localhost:4949';
const INTERVALO_MS = 1000;
const FALLOS_ANTES_DE_SEGUIR = 3;

interface VistaProps {
  items: ItemPieza[];
  seleccionados: SeleccionOpcionales;
  onToggleOpcional: (id: IdPieza) => void;
  onInstalarSeleccionados: () => void;
  darkMode: boolean;
  onReintentar: (id: IdPieza) => void;
  onContinuar: () => void;
}

/** Presentational: the list of essential and optional pieces with their status and progress. */
export const PrimerArranqueVista: React.FC<VistaProps> = ({
  items,
  seleccionados,
  onToggleOpcional,
  onInstalarSeleccionados,
  darkMode,
  onReintentar,
  onContinuar
}) => {
  const t = darkMode ? TRAMA_THEME.dark : TRAMA_THEME.light;
  const esenciales = items.filter((i) => !i.opcional);
  const opcionales = items.filter((i) => i.opcional);
  const esencialesListos = esenciales.every((i) => i.estado === 'listo');
  const opcionalesPendientesMarcados = opcionales.some((i) => Boolean(seleccionados[i.id]) && i.estado === 'falta');
  const pesoOpcionalMb = opcionales
    .filter((i) => Boolean(seleccionados[i.id]) && i.estado !== 'listo')
    .reduce((acc, i) => acc + (i.pesoEstimadoMb || 0), 0);
  const listos = esenciales.filter((i) => i.estado === 'listo').length;

  const renderItem = (item: ItemPieza) => {
    const marcado = Boolean(seleccionados[item.id]);
    return (
      <li
        key={item.id}
        style={{ background: t.chrome, border: `1px solid ${t.borderSubtle}`, borderRadius: 8, padding: 12 }}
      >
        <div className="flex items-start" style={{ gap: 10 }}>
          {item.opcional && item.estado !== 'listo' ? (
            <input
              type="checkbox"
              checked={marcado}
              disabled={item.estado === 'instalando'}
              onChange={() => onToggleOpcional(item.id)}
              aria-label={item.titulo}
              className="mt-[3px] h-4 w-4 accent-amber-500 cursor-pointer"
            />
          ) : (
            <span aria-hidden="true" className="mt-[2px] shrink-0">
              {item.estado === 'listo' && <Check size={16} color={TRAMA_THEME.semantic.success} />}
              {(item.estado === 'instalando' || item.estado === 'comprobando') && <Loader2 size={16} className="animate-spin" color={t.accentHover} />}
              {item.estado === 'error' && <AlertCircle size={16} color={TRAMA_THEME.semantic.warning} />}
              {item.estado === 'falta' && <Download size={16} color={t.inkMuted} />}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between" style={{ gap: 8 }}>
              <span style={{ fontSize: 13.5, fontWeight: 600, letterSpacing: '-0.01em' }}>{item.titulo}</span>
              <span style={{ fontSize: 11.5, fontFamily: "'JetBrains Mono', 'SF Mono', Menlo, monospace", fontVariantNumeric: 'tabular-nums', color: t.inkSecondary }}>
                {item.porcentaje !== null
                  ? `${item.porcentaje}%`
                  : item.opcional && item.estado === 'falta' && item.pesoEstimadoMb
                    ? `~${item.pesoEstimadoMb} MB`
                    : ''}
              </span>
            </div>
            <p style={{ fontSize: 12, color: t.inkMuted, marginTop: 2 }}>{item.descripcion}</p>
            {item.estado === 'instalando' && (
              <div
                role="progressbar"
                aria-label={item.titulo}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={item.porcentaje ?? undefined}
                style={{ marginTop: 8, height: 2, background: t.elevated, borderRadius: 1, overflow: 'hidden' }}
              >
                <div
                  className={item.porcentaje === null ? 'animate-pulse' : ''}
                  style={{ height: '100%', width: `${item.porcentaje ?? 100}%`, background: t.accent, transition: 'width 200ms linear' }}
                />
              </div>
            )}
            <div className="flex items-center justify-between" style={{ marginTop: 6, gap: 8 }}>
              <span
                role={item.estado === 'error' ? 'alert' : undefined}
                style={{ fontSize: 11.5, fontVariantNumeric: 'tabular-nums', color: item.estado === 'error' ? TRAMA_THEME.semantic.warning : t.inkSecondary }}
              >
                {item.detalle}
              </span>
              {item.estado === 'error' && (
                <button
                  type="button"
                  onClick={() => onReintentar(item.id)}
                  className="shrink-0 transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{ height: 28, padding: '0 10px', borderRadius: 6, fontSize: 12, fontWeight: 500, background: t.elevated, color: t.ink, border: `1px solid ${t.border}`, outlineColor: t.focusRing }}
                >
                  Reintentar
                </button>
              )}
            </div>
          </div>
        </div>
      </li>
    );
  };

  return (
    <div className="h-screen w-screen flex items-center justify-center font-sans overflow-y-auto p-4" style={{ background: t.canvas, color: t.ink }}>
      <section
        aria-labelledby="primer-arranque-titulo"
        className="w-[520px] max-w-[94vw]"
        style={{
          background: t.panel,
          border: `1px solid ${t.border}`,
          borderRadius: 12,
          padding: 24,
          boxShadow: darkMode
            ? '0 24px 56px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.08)'
            : '0 12px 32px rgba(20, 20, 23, 0.12), 0 0 0 1px rgba(20, 20, 23, 0.08)'
        }}
      >
        <p className="" style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', color: t.inkMuted }}>
          Primer arranque · Esenciales <span style={{ fontVariantNumeric: 'tabular-nums' }}>{listos}/{esenciales.length}</span>
        </p>
        <h1 id="primer-arranque-titulo" style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.02em', marginTop: 6 }}>
          Preparando TRAMA Studio
        </h1>
        <p style={{ fontSize: 13, lineHeight: 1.5, color: t.inkSecondary, marginTop: 6 }}>
          Lo esencial se descarga automáticamente una sola vez. Los complementos opcionales puedes activarlos ahora o más tarde en Opciones.
        </p>

        <ul className="flex flex-col" style={{ marginTop: 14, gap: 8 }}>
          {esenciales.map(renderItem)}
        </ul>

        {opcionales.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <div className="flex items-center justify-between mb-2">
              <span className="" style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', color: t.inkMuted }}>
                Complementos opcionales
              </span>
              {pesoOpcionalMb > 0 && (
                <span style={{ fontSize: 11, color: t.inkSecondary }}>
                  Descarga estimada: ~{pesoOpcionalMb} MB
                </span>
              )}
            </div>
            <ul className="flex flex-col" style={{ gap: 8 }}>
              {opcionales.map(renderItem)}
            </ul>
          </div>
        )}

        <div className="flex items-center justify-between gap-2" style={{ marginTop: 18 }}>
          <button
            type="button"
            onClick={onContinuar}
            className="transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{ height: 32, padding: '0 12px', borderRadius: 6, fontSize: 13, background: 'transparent', color: t.inkSecondary, outlineColor: t.focusRing }}
          >
            {esencialesListos ? 'Entrar al estudio' : 'Continuar sin esperar'}
          </button>
          {opcionalesPendientesMarcados && (
            <button
              type="button"
              onClick={onInstalarSeleccionados}
              className="transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{ height: 34, padding: '0 14px', borderRadius: 7, fontSize: 13, fontWeight: 600, background: t.accent, color: '#fff', outlineColor: t.focusRing }}
            >
              Instalar seleccionados
            </button>
          )}
        </div>
      </section>
    </div>
  );
};

interface ContenedorProps {
  darkMode: boolean;
  onListo: () => void;
}

/**
 * Container: polls /api/piezas, installs essential pieces and any checked optional pieces one at a time,
 * and calls onListo when finished. It never blocks the app if the local server fails to respond.
 */
export const PrimerArranque: React.FC<ContenedorProps> = ({ darkMode, onListo }) => {
  const [respuesta, setRespuesta] = useState<RespuestaPiezas | null>(null);
  const [seleccionados, setSeleccionados] = useState<SeleccionOpcionales>({
    reaVideo: true,
    voiceStudio: false
  });
  const [instalarOpcionales, setInstalarOpcionales] = useState(false);
  const pedidos = useRef(new Set<IdPieza>());
  const fallos = useRef(0);
  const terminado = useRef(false);

  const terminar = () => {
    if (terminado.current) return;
    terminado.current = true;
    onListo();
  };

  useEffect(() => {
    let vivo = true;
    const consultar = async () => {
      try {
        const datos = await (await fetch(`${API}/api/piezas`)).json();
        if (!vivo) return;
        fallos.current = 0;
        if (datos?.success) setRespuesta(datos.piezas);
      } catch {
        fallos.current += 1;
        if (fallos.current >= FALLOS_ANTES_DE_SEGUIR) terminar();
      }
    };
    consultar();
    const id = window.setInterval(consultar, INTERVALO_MS);
    return () => { vivo = false; window.clearInterval(id); };
  }, []);

  const items = useMemo(() => resumirPiezas(respuesta), [respuesta]);
  const seleccionActiva = instalarOpcionales ? seleccionados : {};

  const instalar = (id: IdPieza) => {
    pedidos.current.add(id);
    fetch(`${API}/api/piezas/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {});
  };

  useEffect(() => {
    if (!respuesta) return;
    if (!necesitaPreparar(items, seleccionActiva)) {
      if (instalarOpcionales || !items.some((i) => !i.opcional && i.estado !== 'listo')) {
        return terminar();
      }
    }
    const siguiente = siguientePorInstalar(items, seleccionActiva);
    if (siguiente && !pedidos.current.has(siguiente)) instalar(siguiente);
  }, [items, respuesta, instalarOpcionales]);

  // Essentials ready and no optional install requested: the effect above calls terminar(),
  // so keep the blank canvas instead of flashing the install view for one paint.
  const esencialesListos = !items.some((i) => !i.opcional && i.estado !== 'listo');
  // First check of a piece still running (only on the very first start; later ones answer from the last known state).
  const comprobando = items.some((i) => !i.opcional && i.estado === 'comprobando');
  if (!respuesta || comprobando || (esencialesListos && !instalarOpcionales)) {
    const t = darkMode ? TRAMA_THEME.dark : TRAMA_THEME.light;
    return <div className="h-screen w-screen" style={{ background: t.canvas }} />;
  }
  return (
    <PrimerArranqueVista
      items={items}
      seleccionados={seleccionados}
      onToggleOpcional={(id) => setSeleccionados((prev) => ({ ...prev, [id]: !prev[id] }))}
      onInstalarSeleccionados={() => setInstalarOpcionales(true)}
      darkMode={darkMode}
      onReintentar={(id) => { pedidos.current.delete(id); instalar(id); }}
      onContinuar={terminar}
    />
  );
};
