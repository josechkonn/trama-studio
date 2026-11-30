import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TRAMA_THEME } from '../theme/tokens';
import { ListaDependencias } from './ListaDependencias';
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
  const progresoPct = Math.round((listos / Math.max(1, esenciales.length)) * 100);

  return (
    <div
      className="h-screen w-screen overflow-y-auto flex flex-col font-sans p-4 sm:p-6"
      style={{ background: t.canvas, color: t.ink }}
    >
      <section
        aria-labelledby="primer-arranque-titulo"
        className="my-auto mx-auto w-[620px] max-w-[94vw] max-h-[86vh] flex flex-col overflow-hidden"
        style={{
          background: t.panel,
          border: `1px solid ${t.border}`,
          borderRadius: 12,
          boxShadow: darkMode
            ? '0 24px 56px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.08)'
            : '0 12px 32px rgba(20, 20, 23, 0.12), 0 0 0 1px rgba(20, 20, 23, 0.08)'
        }}
      >
        <header className="px-5 pt-5 pb-3.5 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <h1 id="primer-arranque-titulo" style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.02em' }}>
              Dependencias del estudio
            </h1>
            <span
              className="shrink-0"
              style={{
                fontSize: 11,
                fontFamily: TRAMA_THEME.typography.mono,
                fontVariantNumeric: 'tabular-nums',
                color: t.inkSecondary,
                background: t.elevated,
                borderRadius: 6,
                padding: '3px 8px',
              }}
            >
              {listos} / {esenciales.length} listos
            </span>
          </div>
          <p style={{ fontSize: 12, lineHeight: 1.45, color: t.inkSecondary, marginTop: 4 }}>
            Se descargan una sola vez. Lo que ya está listo se omite automáticamente.
          </p>
        </header>

        <div
          role="progressbar"
          aria-label="Progreso de dependencias esenciales"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progresoPct}
          className="shrink-0"
          style={{ height: 2, background: t.borderSubtle, overflow: 'hidden' }}
        >
          <div
            style={{
              height: '100%',
              width: `${progresoPct}%`,
              background: t.accent,
              transition: 'width 200ms linear',
            }}
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <ListaDependencias
            items={items}
            darkMode={darkMode}
            seleccionados={seleccionados}
            onToggle={onToggleOpcional}
            onReintentar={onReintentar}
            esencialesSeleccionables={false}
          />
        </div>

        <footer
          className="px-5 py-3.5 shrink-0 flex items-center justify-between gap-2"
          style={{ borderTop: `1px solid ${t.borderSubtle}` }}
        >
          <button
            type="button"
            onClick={onContinuar}
            className="transition-colors duration-150 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{ height: 32, padding: '0 10px', borderRadius: 6, fontSize: 13, background: 'transparent', color: t.inkSecondary, outlineColor: t.focusRing }}
          >
            {esencialesListos ? 'Entrar al estudio' : 'Continuar sin esperar'}
          </button>
          {opcionalesPendientesMarcados && (
            <button
              type="button"
              onClick={onInstalarSeleccionados}
              className="transition-colors duration-150 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                height: 34,
                padding: '0 14px',
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 600,
                background: t.accent,
                color: '#FFFFFF',
                outlineColor: t.focusRing,
              }}
            >
              Instalar seleccionadas{pesoOpcionalMb > 0 ? ` · ~${pesoOpcionalMb} MB` : ''}
            </button>
          )}
        </footer>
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
