import React, { useState } from 'react';
import { AlertCircle, Check, ChevronDown, ChevronRight, Download, Loader2 } from 'lucide-react';
import { TRAMA_THEME } from '../theme/tokens';
import type { IdPieza, ItemPieza, SeleccionOpcionales } from '../primerArranque';

interface ListaDependenciasProps {
  items: ItemPieza[];
  darkMode: boolean;
  seleccionados: SeleccionOpcionales;
  onToggle: (id: IdPieza) => void;
  onReintentar: (id: IdPieza) => void;
  esencialesSeleccionables?: boolean;
  bloqueado?: boolean;
}

const MONO = TRAMA_THEME.typography.mono;

const NOMBRES_CORTOS: Partial<Record<IdPieza, string>> = {
  motorVideo: 'Animación',
  ffmpeg: 'FFmpeg',
  navegador: 'Navegador',
  python: 'Audio/Imagen',
  transcripcion: 'Transcripción',
  reaVideo: 'rea-video',
  voiceStudio: 'VoiceStudio',
};

/**
 * Flat, hairline-separated list of studio dependencies following Cinema Grading Bay rules:
 * collapses completed essentials into a single expandable summary row and uses pill toggles
 * instead of nested bordered cards.
 */
export const ListaDependencias: React.FC<ListaDependenciasProps> = ({
  items,
  darkMode,
  seleccionados,
  onToggle,
  onReintentar,
  esencialesSeleccionables = false,
  bloqueado = false,
}) => {
  const [listosAbiertos, setListosAbiertos] = useState(false);
  const t = darkMode ? TRAMA_THEME.dark : TRAMA_THEME.light;

  const esenciales = items.filter((i) => !i.opcional);
  const opcionales = items.filter((i) => i.opcional);

  const esencialesListos = esenciales.filter((i) => i.estado === 'listo');
  const esencialesActivos = esenciales.filter((i) => i.estado !== 'listo');

  const pesoOpcionalMb = opcionales
    .filter((i) => Boolean(seleccionados[i.id]) && i.estado !== 'listo')
    .reduce((acc, i) => acc + (i.pesoEstimadoMb || 0), 0);

  const renderToggle = (item: ItemPieza, marcado: boolean, disabled: boolean) => (
    <button
      type="button"
      role="switch"
      aria-checked={marcado}
      aria-label={item.titulo}
      disabled={disabled}
      onClick={() => onToggle(item.id)}
      className="mt-[2px] shrink-0 relative inline-flex items-center rounded-full transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      style={{
        width: 32,
        height: 18,
        padding: 2,
        background: marcado ? t.accent : t.elevated,
        border: `1px solid ${marcado ? t.accent : t.border}`,
        outlineColor: t.focusRing,
      }}
    >
      <span
        aria-hidden="true"
        className="block rounded-full transition-transform duration-150"
        style={{
          width: 12,
          height: 12,
          background: '#FFFFFF',
          transform: marcado ? 'translateX(14px)' : 'translateX(0px)',
        }}
      />
    </button>
  );

  const renderFilaListo = (item: ItemPieza, borderTop: boolean) => (
    <li
      key={item.id}
      className="flex items-center justify-between px-4 py-2"
      style={{
        borderTop: borderTop ? `1px solid ${t.borderSubtle}` : undefined,
      }}
    >
      <div className="flex items-center min-w-0" style={{ gap: 10 }}>
        <Check size={14} className="shrink-0" color={TRAMA_THEME.semantic.success} aria-hidden="true" />
        <span className="truncate" style={{ fontSize: 13, fontWeight: 500, color: t.inkSecondary }}>
          {item.titulo}
        </span>
      </div>
      <span
        className="shrink-0"
        style={{
          fontSize: 11,
          fontFamily: MONO,
          fontVariantNumeric: 'tabular-nums',
          color: t.inkMuted,
        }}
      >
        Listo
      </span>
    </li>
  );

  const renderFilaActiva = (item: ItemPieza, borderTop: boolean, selectable: boolean) => {
    const marcado = Boolean(seleccionados[item.id]);
    const esDescarga = item.estado === 'instalando';
    const esComprobando = item.estado === 'comprobando';
    const esError = item.estado === 'error';
    const esListo = item.estado === 'listo';

    if (esListo) {
      return renderFilaListo(item, borderTop);
    }

    const textoPeso =
      item.porcentaje !== null
        ? item.pesoEstimadoMb
          ? `${item.porcentaje}% · ${item.pesoEstimadoMb} MB`
          : `${item.porcentaje}%`
        : item.pesoEstimadoMb
          ? `~${item.pesoEstimadoMb} MB`
          : '';

    return (
      <li
        key={item.id}
        className="relative px-4 py-2.5 transition-colors duration-150"
        style={{
          borderTop: borderTop ? `1px solid ${t.borderSubtle}` : undefined,
          background: esDescarga ? t.chrome : 'transparent',
        }}
      >
        <div className="flex items-start" style={{ gap: 10 }}>
          {esDescarga || esComprobando ? (
            <Loader2 size={15} className="mt-[2px] shrink-0 animate-spin" color={t.accent} aria-hidden="true" />
          ) : esError ? (
            <AlertCircle size={15} className="mt-[2px] shrink-0" color={TRAMA_THEME.semantic.warning} aria-hidden="true" />
          ) : selectable ? (
            renderToggle(item, marcado, bloqueado)
          ) : (
            <Download size={15} className="mt-[2px] shrink-0" color={t.inkMuted} aria-hidden="true" />
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between" style={{ gap: 12 }}>
              <span
                className="truncate"
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  letterSpacing: '-0.01em',
                  color: selectable && !marcado ? t.inkSecondary : t.ink,
                }}
              >
                {item.titulo}
              </span>
              {textoPeso && (
                <span
                  className="shrink-0"
                  style={{
                    fontSize: 11,
                    fontFamily: MONO,
                    fontVariantNumeric: 'tabular-nums',
                    color: esDescarga ? t.ink : t.inkSecondary,
                  }}
                >
                  {textoPeso}
                </span>
              )}
            </div>

            <p className="truncate" style={{ fontSize: 12, color: t.inkMuted, marginTop: 1 }}>
              {item.descripcion}
            </p>

            {(esDescarga || esComprobando || esError) && item.detalle && (
              <div className="flex items-center justify-between" style={{ marginTop: 6, gap: 8 }}>
                <span
                  role={esError ? 'alert' : undefined}
                  className="truncate"
                  style={{
                    fontSize: 11,
                    fontVariantNumeric: 'tabular-nums',
                    color: esError ? TRAMA_THEME.semantic.warning : t.inkSecondary,
                  }}
                >
                  {item.detalle}
                </span>
                {esError && (
                  <button
                    type="button"
                    onClick={() => onReintentar(item.id)}
                    className="shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                    style={{
                      height: 24,
                      padding: '0 8px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 500,
                      background: t.elevated,
                      color: t.ink,
                      border: `1px solid ${t.border}`,
                      outlineColor: t.focusRing,
                    }}
                  >
                    Reintentar
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {esDescarga && (
          <div
            role="progressbar"
            aria-label={item.titulo}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={item.porcentaje ?? undefined}
            className="absolute left-0 right-0 bottom-0"
            style={{ height: 2, background: t.elevated, overflow: 'hidden' }}
          >
            <div
              className={item.porcentaje === null ? 'animate-pulse' : ''}
              style={{
                height: '100%',
                width: `${item.porcentaje ?? 100}%`,
                background: t.accent,
                transition: 'width 200ms linear',
              }}
            />
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="flex flex-col">
      {esenciales.length > 0 && (
        <div>
          <div className="px-4 pt-3 pb-1.5 flex items-center justify-between">
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: t.inkMuted,
              }}
            >
              Esenciales
            </span>
            <span
              style={{
                fontSize: 11,
                fontFamily: MONO,
                fontVariantNumeric: 'tabular-nums',
                color: t.inkMuted,
              }}
            >
              {esencialesListos.length}/{esenciales.length}
            </span>
          </div>

          <ul>
            {esencialesListos.length > 0 && (
              <li>
                <button
                  type="button"
                  aria-expanded={listosAbiertos}
                  onClick={() => setListosAbiertos((prev) => !prev)}
                  className="w-full flex items-center justify-between px-4 py-2 text-left transition-colors duration-150 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
                  style={{
                    background: listosAbiertos ? t.chrome : 'transparent',
                    outlineColor: t.focusRing,
                  }}
                >
                  <div className="flex items-center min-w-0" style={{ gap: 8 }}>
                    <Check size={14} className="shrink-0" color={TRAMA_THEME.semantic.success} aria-hidden="true" />
                    <span className="truncate" style={{ fontSize: 12, fontWeight: 500, color: t.inkSecondary }}>
                      {esencialesListos.length} {esencialesListos.length === 1 ? 'esencial lista' : 'esenciales listas'}
                    </span>
                    <span className="truncate hidden sm:inline" style={{ fontSize: 12, color: t.inkMuted }}>
                      · {esencialesListos.map((i) => NOMBRES_CORTOS[i.id] || i.titulo).join(', ')}
                    </span>
                  </div>
                  <span className="shrink-0 flex items-center" style={{ color: t.inkMuted }}>
                    {listosAbiertos ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </span>
                </button>
                {listosAbiertos && (
                  <ul style={{ background: t.chrome }}>
                    {esencialesListos.map((item) => renderFilaListo(item, true))}
                  </ul>
                )}
              </li>
            )}

            {esencialesActivos.map((item, idx) =>
              renderFilaActiva(item, idx > 0 || esencialesListos.length > 0, esencialesSeleccionables)
            )}
          </ul>
        </div>
      )}

      {opcionales.length > 0 && (
        <div style={{ borderTop: esenciales.length > 0 ? `1px solid ${t.borderSubtle}` : undefined }}>
          <div className="px-4 pt-3 pb-1.5 flex items-center justify-between">
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: t.inkMuted,
              }}
            >
              Opcionales
            </span>
            {pesoOpcionalMb > 0 && (
              <span
                style={{
                  fontSize: 11,
                  fontFamily: MONO,
                  fontVariantNumeric: 'tabular-nums',
                  color: t.inkSecondary,
                }}
              >
                Selección: ~{pesoOpcionalMb} MB
              </span>
            )}
          </div>

          <ul>
            {opcionales.map((item, idx) => renderFilaActiva(item, idx > 0, true))}
          </ul>
        </div>
      )}
    </div>
  );
};
