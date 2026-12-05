import React, { useId } from 'react';

// Illustrated sketches of a shot, drawn from the framing the studio read from the style's tables.
//  · CroquisEncuadre: what the viewfinder shows (the person cropped by the shot size, light on the body, window, cast shadow).
//  · CroquisMontaje: the set seen from above (room, window and its light cone, the person, the phone on its tripod and its field of view).
// Unknown parts of a shot stay neutral instead of being invented.

export interface EncuadreCroquis {
  escala: 'detalle' | 'primer' | 'medio' | 'general' | null;
  altura: 'ojos' | 'pecho' | 'baja' | 'alta' | null;
  luz: { lado: 'izquierda' | 'derecha' | 'contraluz' | 'frontal' | 'arriba' | null; dureza: 'suave' | 'dura' | null; kelvin: number | null };
  lente: string | null;
  movimiento: string | null;
}

const FONDO = '#0B0B0D';
const PAPEL = '#EFECE7';

// Light tint by colour temperature: warm below 4500 K, cool above 6200 K, neutral between.
const tinteLuz = (k: number | null) => (k && k < 4500 ? '#F2C98A' : k && k > 6200 ? '#D6E2E8' : PAPEL);

// Zoom factor of the phone lens as written in the table ("principal 1x", "tele 3x", "0,5x gran angular").
function zoomDe(lente: string | null): number {
  const t = (lente || '').toLowerCase();
  const m = /(\d+(?:[.,]\d+)?)\s*x/.exec(t);
  if (m) return Number(m[1].replace(',', '.'));
  if (/gran angular|ultra/.test(t)) return 0.5;
  if (/tele/.test(t)) return 3;
  return 1;
}

// Visible band of the figure (figure space: 0–200 tall) for each shot size.
const BANDA = { detalle: [4, 40], primer: [4, 78], medio: [4, 118], general: [-6, 192] } as const;

/** Full-body figure in a 100 × 200 space; the shot size decides which band of it the frame shows. */
const Figura: React.FC<{ relleno: string; borde: string; bordeOp: number }> = ({ relleno, borde, bordeOp }) => (
  <g fill={relleno} stroke={borde} strokeOpacity={bordeOp} strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke">
    {/* legs */}
    <path vectorEffect="non-scaling-stroke" d="M32 112 L35 190 L47 190 L50 118 L53 190 L65 190 L68 112 Z" />
    {/* arms */}
    <path vectorEffect="non-scaling-stroke" d="M27 50 Q14 56 13 82 L11 108 Q11 112 16 112 Q20 112 21 108 L27 80 Z" />
    <path vectorEffect="non-scaling-stroke" d="M73 50 Q86 56 87 82 L89 108 Q89 112 84 112 Q80 112 79 108 L73 80 Z" />
    {/* torso */}
    <path vectorEffect="non-scaling-stroke" d="M27 50 Q50 40 73 50 L70 116 L30 116 Z" />
    {/* neck and head */}
    <path vectorEffect="non-scaling-stroke" d="M44 34 L44 46 Q50 50 56 46 L56 34 Z" />
    <ellipse vectorEffect="non-scaling-stroke" cx="50" cy="22" rx="12.5" ry="15" />
    {/* face: only visible when the shot is close */}
    <g stroke="none" fill={FONDO} fillOpacity="0.55">
      <ellipse cx="45" cy="21" rx="1.5" ry="1" /><ellipse cx="55" cy="21" rx="1.5" ry="1" />
      <rect x="46.5" y="29" width="7" height="1.2" rx="0.6" />
    </g>
  </g>
);

export const CroquisEncuadre: React.FC<{ e?: EncuadreCroquis | null; etiqueta?: string }> = ({ e, etiqueta }) => {
  const uid = useId().replace(/:/g, '');
  const escala = e?.escala ?? 'medio';
  const lado = e?.luz.lado ?? null;
  const dura = e?.luz.dureza === 'dura';
  const tinte = tinteLuz(e?.luz.kelvin ?? null);
  const [yTop, yBot] = BANDA[escala];
  const s = 112 / (yBot - yTop);
  // Camera height shifts the figure: a low camera looks up at it, a high one looks down.
  const desplazamiento = e?.altura === 'baja' ? -5 : e?.altura === 'alta' ? 5 : 0;
  const traslado = `translate(100 ${desplazamiento}) scale(${s}) translate(-50 ${-yTop})`;
  const izq = lado === 'izquierda';
  const der = lado === 'derecha';
  // Body shading across the figure: lit side bright, far side dark; hard light has a tighter transition.
  const [a, b] = dura ? [0.4, 0.6] : [0.1, 0.95];
  const claro = lado === 'frontal' ? '#B8B3AB' : '#BDB8AF';
  const oscuro = lado === 'contraluz' ? '#1D1D21' : '#46464C';
  const x1 = der ? 1 : 0, x2 = der ? 0 : izq ? 1 : 0;
  return (
    <svg viewBox="0 0 200 112" className="w-full h-auto rounded-[4px]" role="img" aria-label={`Encuadre: plano ${escala}${lado ? `, luz ${lado}` : ''}`}>
      <defs>
        <linearGradient id={`${uid}-p`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1B1B1F" /><stop offset="1" stopColor="#111114" />
        </linearGradient>
        <linearGradient id={`${uid}-v`} x1={x1} y1="0" x2={x2} y2="0">
          <stop offset="0" stopColor={tinte} stopOpacity={dura ? 0.55 : 0.34} />
          <stop offset={dura ? 0.5 : 0.85} stopColor={tinte} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${uid}-c`} x1={x1} y1="0" x2={x2} y2="0">
          <stop offset={a} stopColor={claro} /><stop offset={b} stopColor={oscuro} />
        </linearGradient>
        <radialGradient id={`${uid}-h`} cx="50%" cy="38%" r="55%">
          <stop offset="0.35" stopColor={tinte} stopOpacity="0" />
          <stop offset="0.8" stopColor={tinte} stopOpacity={dura ? 0.5 : 0.3} />
          <stop offset="1" stopColor={tinte} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="200" height="112" fill={`url(#${uid}-p)`} />
      {/* Window at the edge of the frame on the light side */}
      {(izq || der) && (
        <g transform={der ? 'translate(200 0) scale(-1 1)' : undefined}>
          <rect x="0" y="0" width="200" height="112" fill={`url(#${uid}-v)`} />
          <rect x="4" y="12" width="22" height="60" rx="1" fill={tinte} fillOpacity="0.85" />
          <g stroke={FONDO} strokeWidth="1.6"><line x1="15" y1="12" x2="15" y2="72" /><line x1="4" y1="42" x2="26" y2="42" /></g>
        </g>
      )}
      {lado === 'contraluz' && <rect width="200" height="112" fill={`url(#${uid}-h)`} />}
      {lado === 'frontal' && <rect width="200" height="112" fill={tinte} fillOpacity="0.07" />}
      {lado === 'arriba' && <rect width="200" height="30" fill={tinte} fillOpacity="0.14" />}
      {/* Cast shadow on the wall, on the side away from the light */}
      {(izq || der) && (
        <g transform={`translate(${izq ? 18 : -18} 0) ${traslado}`} opacity={dura ? 0.5 : 0.22}>
          <Figura relleno="#000" borde="#000" bordeOp={0} />
        </g>
      )}
      <g transform={traslado}>
        <Figura relleno={`url(#${uid}-c)`} borde={lado === 'contraluz' ? tinte : '#000'} bordeOp={lado === 'contraluz' ? 0.9 : 0.35} />
      </g>
      {/* Viewfinder */}
      <g stroke={PAPEL} strokeOpacity="0.7" strokeWidth="1.2" fill="none">
        <path d="M6 18 V6 H18 M182 6 H194 V18 M194 94 V106 H182 M18 106 H6 V94" />
        <path d="M96 56 H104 M100 52 V60" strokeOpacity="0.4" />
      </g>
      <g stroke={PAPEL} strokeOpacity="0.08" strokeWidth="0.6"><line x1="66.6" y1="0" x2="66.6" y2="112" /><line x1="133.3" y1="0" x2="133.3" y2="112" /><line x1="0" y1="37.3" x2="200" y2="37.3" /><line x1="0" y1="74.6" x2="200" y2="74.6" /></g>
      {etiqueta && <text x="10" y="102" fontSize="8" fill={PAPEL} fillOpacity="0.85" fontFamily="JetBrains Mono, monospace">{etiqueta}</text>}
      {e?.lente && <text x="190" y="102" fontSize="8" fill={PAPEL} fillOpacity="0.6" textAnchor="end" fontFamily="JetBrains Mono, monospace">{(/\d+\s*mm/i.exec(e.lente)?.[0] || `${zoomDe(e.lente)}x`).replace(/\s+/g, '')}</text>}
    </svg>
  );
};

// Distance from the phone to the person in metres, by shot size.
const DISTANCIA_M = { detalle: 0.4, primer: 0.8, medio: 1.5, general: 2.6 } as const;
// Half of the horizontal field of view in degrees by zoom.
const mitadCampo = (zoom: number) => (zoom <= 0.6 ? 52 : zoom < 1.5 ? 35 : zoom < 2.5 ? 19 : 13);

export const CroquisMontaje: React.FC<{ e?: EncuadreCroquis | null; etiqueta?: string }> = ({ e, etiqueta }) => {
  const uid = useId().replace(/:/g, '');
  const escala = e?.escala ?? 'medio';
  const lado = e?.luz.lado ?? null;
  const dura = e?.luz.dureza === 'dura';
  const tinte = tinteLuz(e?.luz.kelvin ?? null);
  const zoom = zoomDe(e?.lente ?? null);
  const m = DISTANCIA_M[escala];
  const px = 22; // pixels per metre
  const sx = 100, sy = 34; // subject
  const cy = Math.min(98, sy + m * px);
  const half = (mitadCampo(zoom) * Math.PI) / 180;
  const largo = cy - sy + 22;
  const wedge = `M100 ${cy} L${100 - Math.sin(half) * largo} ${cy - Math.cos(half) * largo} L${100 + Math.sin(half) * largo} ${cy - Math.cos(half) * largo} Z`;
  const ancho = dura ? 16 : 34; // light cone spread at the subject
  const op = dura ? 0.5 : 0.3;
  // Light source (lamp or window) and a cone from it to the subject, built from the direction between them.
  const fuente = lado === 'izquierda' ? { x: 10, y: 40, w: 22 } : lado === 'derecha' ? { x: 190, y: 40, w: 22 } : lado === 'contraluz' ? { x: 100, y: 6, w: 26 } : lado === 'frontal' ? { x: 134, y: 98, w: 5 } : lado === 'arriba' ? { x: sx, y: sy - 22, w: 0 } : null;
  let conoLuz = '';
  if (fuente && lado !== 'arriba') {
    const dx = sx - fuente.x, dy = sy - fuente.y, d = Math.hypot(dx, dy) || 1;
    const px_ = -dy / d, py_ = dx / d;
    const wS = ancho / 2;
    conoLuz = `M${fuente.x + px_ * fuente.w} ${fuente.y + py_ * fuente.w} L${sx + px_ * wS} ${sy + py_ * wS} L${sx - px_ * wS} ${sy - py_ * wS} L${fuente.x - px_ * fuente.w} ${fuente.y - py_ * fuente.w} Z`;
  }
  const alturaTxt = e?.altura === 'ojos' ? 'cámara · ojos' : e?.altura === 'pecho' ? 'cámara · pecho' : e?.altura === 'baja' ? 'cámara · baja' : e?.altura === 'alta' ? 'cámara · alta' : null;
  return (
    <svg viewBox="0 0 200 112" className="w-full h-auto rounded-[4px]" role="img" aria-label={`Montaje: iPhone a ${m} m${lado ? `, luz ${lado}` : ''}`}>
      <defs>
        <linearGradient id={`${uid}-l`} gradientUnits="userSpaceOnUse" x1={fuente?.x ?? 0} y1={fuente?.y ?? 0} x2={sx} y2={sy}>
          <stop offset="0" stopColor={tinte} stopOpacity={op + 0.25} /><stop offset="1" stopColor={tinte} stopOpacity="0.04" />
        </linearGradient>
        <radialGradient id={`${uid}-a`}><stop offset="0" stopColor={tinte} stopOpacity={op + 0.25} /><stop offset="1" stopColor={tinte} stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="200" height="112" fill="#111114" />
      {/* Room */}
      <rect x="4" y="4" width="192" height="104" rx="2" fill="none" stroke={PAPEL} strokeOpacity="0.28" strokeWidth="1.4" />
      {/* Floor grid */}
      <g stroke={PAPEL} strokeOpacity="0.05" strokeWidth="0.6">{[26, 48, 70, 92].map((y) => <line key={y} x1="4" y1={y} x2="196" y2={y} />)}{[36, 68, 100, 132, 164].map((x) => <line key={x} x1={x} y1="4" x2={x} y2="108" />)}</g>
      {/* Light */}
      {conoLuz && <path d={conoLuz} fill={`url(#${uid}-l)`} />}
      {lado === 'arriba' && <circle cx={sx} cy={sy} r="30" fill={`url(#${uid}-a)`} />}
      {fuente && (lado === 'izquierda' || lado === 'derecha') && (
        <g>
          <rect x={lado === 'izquierda' ? 2 : 196} y="18" width="2.6" height="44" fill={tinte} />
          <g stroke={FONDO} strokeWidth="1"><line x1={lado === 'izquierda' ? 2 : 196} y1="40" x2={lado === 'izquierda' ? 4.6 : 198.6} y2="40" /></g>
        </g>
      )}
      {lado === 'contraluz' && <rect x="74" y="2" width="52" height="3" fill={tinte} />}
      {lado === 'frontal' && fuente && <g><circle cx={fuente.x} cy={fuente.y} r="3.2" fill={tinte} /><g stroke={tinte} strokeOpacity="0.7" strokeWidth="1">{[-60, -30, 0, 30, 60].map((d) => <line key={d} x1={fuente.x} y1={fuente.y} x2={fuente.x + Math.sin((d * Math.PI) / 180) * 9} y2={fuente.y - Math.cos((d * Math.PI) / 180) * 9} />)}</g></g>}
      {lado === 'arriba' && <circle cx={sx} cy={sy - 22} r="3.2" fill={tinte} />}
      {/* Field of view of the phone */}
      <path d={wedge} fill={PAPEL} fillOpacity="0.07" stroke={PAPEL} strokeOpacity="0.4" strokeWidth="0.8" strokeDasharray="3 2" />
      {/* Person, seen from above */}
      <g fill="#8A8A93" stroke="#000" strokeOpacity="0.4" strokeWidth="0.8">
        <ellipse cx={sx} cy={sy + 1} rx="13" ry="5.5" />
        <circle cx={sx} cy={sy} r="5.4" fill="#A7A7AF" />
        <path d={`M${sx - 3} ${sy + 5.2} L${sx} ${sy + 8} L${sx + 3} ${sy + 5.2}`} fill="none" stroke="#A7A7AF" strokeWidth="1.2" />
      </g>
      {/* Phone on its tripod */}
      <g stroke={PAPEL} strokeOpacity="0.8" strokeWidth="1" fill="none" strokeLinecap="round">
        <path d={`M100 ${cy + 3} L94 ${cy + 11} M100 ${cy + 3} L106 ${cy + 11} M100 ${cy + 3} L100 ${cy + 12}`} strokeOpacity="0.5" />
      </g>
      <rect x="95.5" y={cy - 3} width="9" height="6" rx="1.6" fill={FONDO} stroke={PAPEL} strokeOpacity="0.9" strokeWidth="1" />
      <circle cx="102" cy={cy} r="1.1" fill={PAPEL} />
      {/* Distance rule */}
      <g stroke={PAPEL} strokeOpacity="0.45" strokeWidth="0.8" fill="none"><path d={`M118 ${sy} V${cy} M116 ${sy} H120 M116 ${cy} H120`} /></g>
      <text x="123" y={(sy + cy) / 2 + 3} fontSize="8" fill={PAPEL} fillOpacity="0.8" fontFamily="JetBrains Mono, monospace">{String(m).replace('.', ',')} m</text>
      {etiqueta && <text x="9" y="14" fontSize="8" fill={PAPEL} fillOpacity="0.85" fontFamily="JetBrains Mono, monospace">{etiqueta}</text>}
      {e?.luz.kelvin && fuente && (() => {
        const pos = lado === 'izquierda' ? { x: 12, y: 76, a: 'start' } : lado === 'derecha' ? { x: 188, y: 76, a: 'end' } : lado === 'contraluz' ? { x: 190, y: 24, a: 'end' } : lado === 'frontal' ? { x: fuente.x + 8, y: fuente.y + 3, a: 'start' } : { x: sx - 8, y: sy - 20, a: 'end' };
        return <text x={pos.x} y={pos.y} fontSize="7" fill={tinte} textAnchor={pos.a as 'start' | 'end'} fontFamily="JetBrains Mono, monospace">{lado === 'contraluz' ? `ventana · ${e.luz.kelvin} K` : `${e.luz.kelvin} K`}</text>;
      })()}
      {alturaTxt && <text x="190" y="14" fontSize="7" fill={PAPEL} fillOpacity="0.55" textAnchor="end" fontFamily="JetBrains Mono, monospace">{alturaTxt}</text>}
    </svg>
  );
};
