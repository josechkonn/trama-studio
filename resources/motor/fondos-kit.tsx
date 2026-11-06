// Kit de fondos de TRAMA Studio. Se copia a <proyecto>/src/fondos-kit.tsx (protegido: la IA no lo edita).
//
// La IA conectada programa el fondo de cada escena en src/Fondos.tsx y puede:
//   · combinar estas piezas (Estrellas, Nebulosa, Particulas, RayosDeLuz, Nubes, Rejilla, Puntos, Siluetas, Bokeh,
//     Red, Pistas, Curvatura, Celulas, Chispas, Cotizacion, Hexagonos, Grano, Halo, Vineta, PapelArrugado, Degradado…)
//   · o escribir su propio dibujo (SVG, CSS, canvas). Lo que no cambia: todo depende del cuadro (frame), nunca de
//     Math.random() ni de la hora; el fondo va DETRÁS del objeto 3D y no compite con él.
// Si la IA no programó la escena, <FondoEscena> dibuja la variante de respaldo del catálogo más parecida.
import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';

export type FondoSpec = {
  tipo?: string; variante?: string; descripcion?: string; paleta?: string[]; movimiento?: number;
  foco?: {x: number; y: number}; claro?: boolean; sombra?: boolean; respaldo?: {tipo: string; variante: string};
};
export type FondoProps = {frame: number; fps: number; width: number; height: number; fondo: FondoSpec; escena?: any};

// ── utilidades deterministas ────────────────────────────────────────────────────────────────────────────────────
/** Generador pseudoaleatorio con semilla (mulberry32): mismo resultado en cada render. */
export function semilla(n: number) {
  let a = (n >>> 0) || 1;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const hashTexto = (t: string) => { let h = 2166136261; for (const c of String(t)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const envolver = (v: number, max: number) => ((v % max) + max) % max;
const conAlfa = (hex: string, a: number) => { let h = String(hex || '#ffffff').replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h.slice(0, 6), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`; };
export {conAlfa};
const capa: React.CSSProperties = {position: 'absolute', inset: 0, pointerEvents: 'none'};

// ── piezas ──────────────────────────────────────────────────────────────────────────────────────────────────────
export const Degradado = ({colores, angulo = 160}: {colores: string[]; angulo?: number}) =>
  <div style={{...capa, background: `linear-gradient(${angulo}deg, ${colores.join(', ')})`}}/>;

export const Radial = ({colores, x = 50, y = 45}: {colores: string[]; x?: number; y?: number}) =>
  <div style={{...capa, background: `radial-gradient(ellipse at ${x}% ${y}%, ${colores.join(', ')})`}}/>;

/** Halo de luz detrás del protagonista: separa la silueta del fondo. */
export const Halo = ({frame, x = .5, y = .45, radio = .45, color = '#ffffff', intensidad = .35, respira = true}: any) => {
  const r = radio * (1 + (respira ? Math.sin(frame / 40) * .04 : 0));
  return <div style={{...capa, background: `radial-gradient(circle at ${x * 100}% ${y * 100}%, ${conAlfa(color, intensidad)} 0%, ${conAlfa(color, intensidad * .35)} ${r * 55}%, transparent ${r * 100}%)`}}/>;
};

export const Vineta = ({fuerza = .35, color = '#000000'}: any) =>
  <div style={{...capa, background: `radial-gradient(circle at 50% 50%, transparent 50%, ${conAlfa(color, fuerza)} 100%)`}}/>;

/** Grano de película vivo (cambia cada 2 cuadros). */
export const Grano = ({frame, intensidad = .08, escala = .9}: any) => {
  const s = Math.floor(frame / 2) % 97;
  return <svg width="100%" height="100%" style={{...capa, opacity: intensidad, mixBlendMode: 'overlay'}}>
    <filter id={`grano-${s}`}><feTurbulence type="fractalNoise" baseFrequency={escala} numOctaves={2} seed={s}/><feColorMatrix type="saturate" values="0"/></filter>
    <rect width="100%" height="100%" filter={`url(#grano-${s})`}/>
  </svg>;
};

/** Estrellas en una capa de paralaje: profundidad 0 (lejos, lentas) a 1 (cerca, rápidas). */
export const Estrellas = ({frame, width, height, cantidad = 220, semilla: sem = 7, profundidad = .5, velocidad = .4, color = '#ffffff'}: any) => {
  const estrellas = React.useMemo(() => { const r = semilla(sem); return Array.from({length: cantidad}, () => ({x: r() * width, y: r() * height, t: .5 + r() * (1.4 + profundidad * 1.6), f: r() * 6.28, v: .3 + r() * .9})); }, [cantidad, sem, width, height, profundidad]);
  const dx = frame * velocidad * (.2 + profundidad * 1.2);
  return <svg width={width} height={height} style={capa}>
    {estrellas.map((e, i) => { const brillo = .45 + .55 * (.5 + .5 * Math.sin(frame / (12 + e.v * 18) + e.f)); return <circle key={i} cx={envolver(e.x - dx, width)} cy={e.y} r={e.t} fill={color} opacity={brillo * (.45 + profundidad * .55)}/>; })}
  </svg>;
};

/** Nubes de color difusas que giran despacio (nebulosas, humo, auroras). */
export const Nebulosa = ({frame, colores = ['#6D28D9', '#2563EB', '#DB2777'], opacidad = .45, semilla: sem = 3, velocidad = .3}: any) => {
  const manchas = React.useMemo(() => { const r = semilla(sem); return colores.map((c: string) => ({c, x: 15 + r() * 70, y: 15 + r() * 70, s: 35 + r() * 35, f: r() * 6.28})); }, [colores.join(), sem]);
  return <div style={{...capa, filter: 'blur(60px)', opacity: opacidad}}>
    {manchas.map((m: any, i: number) => { const a = frame / 300 * velocidad + m.f; return <div key={i} style={{position: 'absolute', left: `${m.x + Math.cos(a) * 6}%`, top: `${m.y + Math.sin(a * 1.3) * 5}%`, width: `${m.s}%`, height: `${m.s * .8}%`, transform: 'translate(-50%,-50%)', borderRadius: '50%', background: `radial-gradient(circle, ${m.c} 0%, transparent 70%)`}}/>; })}
  </div>;
};

/** Partículas que suben, bajan o flotan (burbujas, polvo, nieve, ceniza, esporas). */
export const Particulas = ({frame, width, height, cantidad = 70, color = '#ffffff', direccion = 'arriba', tamano = [1.5, 5], velocidad = .6, desenfoque = 1, opacidad = .6, semilla: sem = 11}: any) => {
  const ps = React.useMemo(() => { const r = semilla(sem); return Array.from({length: cantidad}, () => ({x: r() * width, y: r() * height, s: tamano[0] + r() * (tamano[1] - tamano[0]), v: .4 + r(), f: r() * 6.28})); }, [cantidad, sem, width, height]);
  const sentido = direccion === 'abajo' ? 1 : direccion === 'arriba' ? -1 : 0;
  return <svg width={width} height={height} style={{...capa, filter: desenfoque ? `blur(${desenfoque}px)` : undefined}}>
    {ps.map((p, i) => { const y = envolver(p.y + sentido * frame * velocidad * p.v * 1.6 + (sentido ? 0 : Math.sin(frame / 50 + p.f) * 20), height + 20) - 10; const x = p.x + Math.sin(frame / 45 + p.f) * 14; return <circle key={i} cx={x} cy={y} r={p.s} fill={color} opacity={opacidad * (.5 + .5 * Math.sin(p.f + frame / 70))}/>; })}
  </svg>;
};

/** Haces de luz que entran desde arriba y se mecen (bajo el agua, catedral, bosque, nave industrial con polvo). */
export const RayosDeLuz = ({frame, color = '#ffffff', cantidad = 6, intensidad = .18, origenX = .5, apertura = 60, semilla: sem = 5}: any) => {
  const rs = React.useMemo(() => { const r = semilla(sem); return Array.from({length: cantidad}, (_, i) => ({a: (i / Math.max(1, cantidad - 1) - .5) * apertura + (r() - .5) * 8, w: 4 + r() * 9, f: r() * 6.28})); }, [cantidad, sem, apertura]);
  return <div style={{...capa, mixBlendMode: 'screen', filter: 'blur(14px)'}}>
    {rs.map((r, i) => <div key={i} style={{position: 'absolute', left: `${origenX * 100}%`, top: '-20%', width: `${r.w}%`, height: '150%', transformOrigin: '50% 0%', transform: `translateX(-50%) rotate(${r.a + Math.sin(frame / 60 + r.f) * 3}deg)`, background: `linear-gradient(180deg, ${conAlfa(color, intensidad * (.6 + .4 * Math.sin(frame / 37 + r.f)))} 0%, transparent 85%)`}}/>)}
  </div>;
};

/** Nubes que pasan en paralaje. */
export const Nubes = ({frame, width, height, cantidad = 7, color = '#ffffff', velocidad = .5, opacidad = .85, altura = [.05, .6], semilla: sem = 9}: any) => {
  const ns = React.useMemo(() => { const r = semilla(sem); return Array.from({length: cantidad}, () => ({x: r() * width * 1.4, y: height * (altura[0] + r() * (altura[1] - altura[0])), w: width * (.18 + r() * .25), d: .3 + r() * .9})); }, [cantidad, sem, width, height]);
  return <div style={capa}>{ns.map((n, i) => { const x = envolver(n.x - frame * velocidad * n.d * 1.4, width * 1.6) - width * .3; return <div key={i} style={{position: 'absolute', left: x, top: n.y, width: n.w, height: n.w * .38, filter: `blur(${10 + (1 - n.d) * 14}px)`, opacity: opacidad * (.5 + n.d * .5)}}>
    <div style={{position: 'absolute', inset: '30% 0 0 0', borderRadius: '50%', background: color}}/><div style={{position: 'absolute', left: '18%', top: 0, width: '42%', height: '80%', borderRadius: '50%', background: color}}/><div style={{position: 'absolute', left: '45%', top: '12%', width: '38%', height: '70%', borderRadius: '50%', background: color}}/>
  </div>; })}</div>;
};

/** Rejilla que se desliza (cuadrícula, blueprint, suelo digital). */
export const Rejilla = ({frame, paso = 64, color = '#000000', opacidad = .08, grosor = 1, velocidad = .3, subdivision = 0, angulo = 0}: any) => {
  const d = frame * velocidad;
  const lineas = (p: number, g: number, a: number) => `linear-gradient(${conAlfa(color, a)} ${g}px, transparent ${g}px), linear-gradient(90deg, ${conAlfa(color, a)} ${g}px, transparent ${g}px)`;
  return <div style={{...capa, inset: '-10%', transform: `rotate(${angulo}deg)`, backgroundImage: [lineas(paso, grosor, opacidad), subdivision ? lineas(paso / subdivision, Math.max(.5, grosor / 2), opacidad * .45) : null].filter(Boolean).join(', '), backgroundSize: [`${paso}px ${paso}px`, `${paso}px ${paso}px`, subdivision ? `${paso / subdivision}px ${paso / subdivision}px` : null, subdivision ? `${paso / subdivision}px ${paso / subdivision}px` : null].filter(Boolean).join(', '), backgroundPosition: `${d}px ${d * .6}px`}}/>;
};

/** Retícula de puntos con una onda que la recorre. */
export const Puntos = ({frame, width, height, paso = 34, color = '#000000', opacidad = .22, radio = 1.6}: any) => {
  const cols = Math.ceil(width / paso) + 1, filas = Math.ceil(height / paso) + 1;
  const pts: React.ReactNode[] = [];
  for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) {
    const onda = Math.sin((i * .35 + j * .22) - frame / 18);
    pts.push(<circle key={`${i}-${j}`} cx={i * paso} cy={j * paso} r={radio * (1 + .45 * onda)} fill={color} opacity={opacidad * (.65 + .35 * onda)}/>);
  }
  return <svg width={width} height={height} style={capa}>{pts}</svg>;
};

/** Siluetas de edificios en capas con ventanas que se encienden. */
export const Siluetas = ({frame, width, height, capas = 3, colores = ['#0F172A', '#1E293B', '#334155'], luces = '#FBBF24', velocidad = .12, semilla: sem = 21}: any) => {
  const edificios = React.useMemo(() => { const r = semilla(sem); return Array.from({length: capas}, (_, c) => { const out: any[] = []; let x = -40; while (x < width * 1.6) { const w = 50 + r() * 120, h = height * (.1 + r() * (.16 + c * .09)); out.push({x, w, h, s: Math.floor(r() * 1e6)}); x += w + r() * 10; } return out; }); }, [capas, sem, width, height]);
  return <svg width={width} height={height} style={capa}>
    {edificios.map((fila, c) => { const prof = (c + 1) / capas; const dx = envolver(frame * velocidad * prof * 1.5, width * 1.6); const color = colores[Math.min(colores.length - 1, capas - 1 - c)];
      return <g key={c} transform={`translate(${-dx},0)`} opacity={.55 + prof * .45}>
        {[0, width * 1.6].map(off => fila.map((b: any, i: number) => { const r = semilla(b.s); const ventanas: React.ReactNode[] = [];
          if (c === capas - 1) for (let vy = height - b.h + 12; vy < height - 10; vy += 18) for (let vx = b.x + 8; vx < b.x + b.w - 8; vx += 14) { const on = r() > .8 && Math.sin(frame / 90 + vx * .7 + vy) > -.4; if (on) ventanas.push(<rect key={`${vx}-${vy}`} x={vx + off} y={vy} width={6} height={8} fill={luces} opacity={.6}/>); }
          return <g key={`${off}-${i}`}><rect x={b.x + off} y={height - b.h} width={b.w} height={b.h} fill={color}/>{ventanas}</g>; }))}
      </g>; })}
  </svg>;
};

/** Luces desenfocadas (bokeh) que flotan. */
export const Bokeh = ({frame, width, height, cantidad = 24, colores = ['#F59E0B', '#F472B6', '#60A5FA'], tamano = [20, 90], opacidad = .35, semilla: sem = 13}: any) => {
  const bs = React.useMemo(() => { const r = semilla(sem); return Array.from({length: cantidad}, () => ({x: r() * width, y: r() * height, s: tamano[0] + r() * (tamano[1] - tamano[0]), c: colores[Math.floor(r() * colores.length)], f: r() * 6.28})); }, [cantidad, sem, width, height]);
  return <div style={{...capa, filter: 'blur(6px)'}}>{bs.map((b, i) => <div key={i} style={{position: 'absolute', left: b.x + Math.sin(frame / 80 + b.f) * 30, top: b.y + Math.cos(frame / 95 + b.f) * 20, width: b.s, height: b.s, borderRadius: '50%', background: b.c, opacity: opacidad * (.55 + .45 * Math.sin(frame / 50 + b.f)), transform: 'translate(-50%,-50%)'}}/>)}</div>;
};

/** Red de nodos conectados con pulsos de datos que viajan por las aristas. */
export const Red = ({frame, width, height, nodos = 46, color = '#818CF8', pulso = '#E0E7FF', distancia = 240, opacidad = .8, semilla: sem = 17}: any) => {
  const {ns, aristas} = React.useMemo(() => { const r = semilla(sem); const ns = Array.from({length: nodos}, () => ({x: r() * width, y: r() * height, f: r() * 6.28})); const aristas: number[][] = []; ns.forEach((a, i) => ns.forEach((b, j) => { if (j > i && Math.hypot(a.x - b.x, a.y - b.y) < distancia) aristas.push([i, j]); })); return {ns, aristas}; }, [nodos, sem, width, height, distancia]);
  const pos = ns.map(n => ({x: n.x + Math.sin(frame / 70 + n.f) * 12, y: n.y + Math.cos(frame / 85 + n.f) * 10}));
  return <svg width={width} height={height} style={{...capa, opacity: opacidad}}>
    {aristas.map(([i, j], k) => <line key={k} x1={pos[i].x} y1={pos[i].y} x2={pos[j].x} y2={pos[j].y} stroke={color} strokeWidth={1.3} opacity={.55}/>)}
    {aristas.filter((_, k) => k % 3 === 0).map(([i, j], k) => { const t = envolver(frame / 45 + k * .37, 1); return <circle key={`p${k}`} cx={pos[i].x + (pos[j].x - pos[i].x) * t} cy={pos[i].y + (pos[j].y - pos[i].y) * t} r={3.2} fill={pulso} style={{filter: `drop-shadow(0 0 5px ${pulso})`}}/>; })}
    {pos.map((p, i) => <circle key={`n${i}`} cx={p.x} cy={p.y} r={3.5 + 2 * Math.sin(frame / 20 + ns[i].f)} fill={color}/>)}
  </svg>;
};

/** Pistas de circuito impreso con pulsos de energía. */
export const Pistas = ({frame, width, height, cantidad = 26, color = '#10B981', pulso = '#A7F3D0', paso = 40, opacidad = .5, semilla: sem = 29}: any) => {
  const ps = React.useMemo(() => { const r = semilla(sem); return Array.from({length: cantidad}, () => { let x = Math.round(r() * width / paso) * paso, y = Math.round(r() * height / paso) * paso; const pts = [[x, y]]; for (let k = 0; k < 4; k++) { if (k % 2 === 0) x += (r() > .5 ? 1 : -1) * paso * (2 + Math.floor(r() * 6)); else y += (r() > .5 ? 1 : -1) * paso * (1 + Math.floor(r() * 4)); pts.push([x, y]); } return pts; }); }, [cantidad, sem, width, height, paso]);
  return <svg width={width} height={height} style={{...capa, opacity: opacidad}}>
    {ps.map((pts, i) => { const d = pts.map((p, k) => `${k ? 'L' : 'M'}${p[0]},${p[1]}`).join(' '); const largo = pts.slice(1).reduce((a, p, k) => a + Math.abs(p[0] - pts[k][0]) + Math.abs(p[1] - pts[k][1]), 0); const t = envolver(frame * 4 + i * 97, largo + 200);
      return <g key={i}><path d={d} stroke={color} strokeWidth={2} fill="none" opacity={.45}/><circle cx={pts[0][0]} cy={pts[0][1]} r={4} fill="none" stroke={color} strokeWidth={2}/><circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={3} fill={color}/>
        <path d={d} stroke={pulso} strokeWidth={3} fill="none" strokeDasharray={`40 ${largo + 200}`} strokeDashoffset={-t + 40} style={{filter: `drop-shadow(0 0 6px ${pulso})`}}/></g>; })}
  </svg>;
};

/** Curvatura de un planeta con atmósfera brillante (vista orbital). */
export const Curvatura = ({frame, width, height, color = '#1D4ED8', atmosfera = '#7DD3FC', altura = .78, radio = 2.6}: any) => {
  const R = width * radio, cx = width / 2 + Math.sin(frame / 400) * 20, cy = height * altura + R;
  return <svg width={width} height={height} style={capa}>
    <defs><radialGradient id="planeta" cx="50%" cy="0%" r="60%"><stop offset="0%" stopColor={color}/><stop offset="100%" stopColor="#020617"/></radialGradient>
      <filter id="atm"><feGaussianBlur stdDeviation={18}/></filter></defs>
    <circle cx={cx} cy={cy} r={R + 14} fill="none" stroke={atmosfera} strokeWidth={34} filter="url(#atm)" opacity={.85 + Math.sin(frame / 60) * .1}/>
    <circle cx={cx} cy={cy} r={R} fill="url(#planeta)"/>
  </svg>;
};

/** Células o partículas biológicas que flotan a distintas profundidades. */
export const Celulas = ({frame, width, height, cantidad = 16, colores = ['#F472B6', '#A78BFA', '#38BDF8'], semilla: sem = 31}: any) => {
  const cs = React.useMemo(() => { const r = semilla(sem); return Array.from({length: cantidad}, () => ({x: r() * width, y: r() * height, s: 30 + r() * 140, d: r(), c: colores[Math.floor(r() * colores.length)], f: r() * 6.28})); }, [cantidad, sem, width, height]);
  return <div style={capa}>{cs.map((c, i) => <div key={i} style={{position: 'absolute', left: c.x + Math.sin(frame / (90 + c.d * 60) + c.f) * 40, top: c.y + Math.cos(frame / (110 + c.d * 50) + c.f) * 30, width: c.s, height: c.s * (.85 + .15 * Math.sin(frame / 30 + c.f)), transform: 'translate(-50%,-50%)', borderRadius: '50%', filter: `blur(${(1 - c.d) * 8}px)`, opacity: .25 + c.d * .45, background: `radial-gradient(circle at 40% 35%, ${conAlfa(c.c, .25)} 0%, ${conAlfa(c.c, .12)} 55%, transparent 70%)`, border: `2px solid ${conAlfa(c.c, .55)}`}}/>)}</div>;
};

/** Chispas que saltan y caen con gravedad. */
export const Chispas = ({frame, width, height, cantidad = 40, color = '#FDBA74', origen = [.5, .95], semilla: sem = 37}: any) => {
  const cs = React.useMemo(() => { const r = semilla(sem); return Array.from({length: cantidad}, () => ({vx: (r() - .5) * 9, vy: -6 - r() * 8, fase: Math.floor(r() * 60), vida: 35 + r() * 30})); }, [cantidad, sem]);
  return <svg width={width} height={height} style={{...capa, mixBlendMode: 'screen'}}>{cs.map((c, i) => { const t = envolver(frame + c.fase * 3, c.vida); const x = width * origen[0] + c.vx * t * 2, y = height * origen[1] + c.vy * t * 2 + .35 * t * t; return <line key={i} x1={x} y1={y} x2={x - c.vx * 1.5} y2={y - (c.vy + .7 * t) * 1.5} stroke={color} strokeWidth={2} opacity={1 - t / c.vida} strokeLinecap="round"/>; })}</svg>;
};

/** Líneas de cotización que avanzan sobre una rejilla. */
export const Cotizacion = ({frame, width, height, lineas = 3, colores = ['#22C55E', '#EF4444', '#60A5FA'], opacidad = .5, semilla: sem = 41}: any) => {
  const series = React.useMemo(() => { const r = semilla(sem); return Array.from({length: lineas}, () => { let v = .5; return Array.from({length: 400}, () => (v = Math.max(.1, Math.min(.9, v + (r() - .48) * .05)))); }); }, [lineas, sem]);
  const visibles = 90, inicio = Math.floor(frame / 2) % 300;
  return <svg width={width} height={height} style={{...capa, opacity: opacidad}}>
    {series.map((s, i) => <polyline key={i} fill="none" stroke={colores[i % colores.length]} strokeWidth={2.5} points={s.slice(inicio, inicio + visibles).map((v, k) => `${k / (visibles - 1) * width},${height * (.15 + v * .7) + i * 18}`).join(' ')}/>)}
  </svg>;
};

/** Patrón hexagonal sutil (laboratorio, colmena, materiales). */
export const Hexagonos = ({frame, color = '#14B8A6', opacidad = .12, tamano = 46}: any) => {
  const w = tamano * Math.sqrt(3), h = tamano * 1.5, d = frame * .2;
  const hex = (cx: number, cy: number) => Array.from({length: 6}, (_, k) => { const a = Math.PI / 3 * k + Math.PI / 6; return `${cx + tamano * .5 * Math.cos(a)},${cy + tamano * .5 * Math.sin(a)}`; }).join(' ');
  return <svg width="100%" height="100%" style={{...capa, opacity: opacidad}}>
    <defs><pattern id="hex" width={w} height={h * 2} patternUnits="userSpaceOnUse" patternTransform={`translate(${d},${d * .5})`}>
      <polygon points={hex(w / 2, h / 2)} fill="none" stroke={color} strokeWidth={1.5}/><polygon points={hex(0, h * 1.5)} fill="none" stroke={color} strokeWidth={1.5}/><polygon points={hex(w, h * 1.5)} fill="none" stroke={color} strokeWidth={1.5}/>
    </pattern></defs><rect width="100%" height="100%" fill="url(#hex)"/>
  </svg>;
};

/** Barrido de luz que cruza el cuadro cada `periodo` segundos. */
export const Barrido = ({frame, fps = 30, periodo = 9, color = '#ffffff', intensidad = .35, angulo = 100}: any) => {
  const x = ((frame / fps) % periodo) / periodo * 200 - 50;
  return <div style={{...capa, left: 0, width: '200%', inset: undefined, top: '-10%', bottom: '-10%', transform: `translateX(${-x}%)`, background: `linear-gradient(${angulo}deg, transparent 30%, ${conAlfa(color, intensidad)} 50%, transparent 70%)`, mixBlendMode: 'soft-light'}}/>;
};

/** Trazos que se dibujan solos (cotas de plano técnico, tiza en pizarra, garabatos). */
export const Trazos = ({frame, width, height, cantidad = 8, color = '#7DD3FC', grosor = 1.5, duracion = 90, opacidad = .55, semilla: sem = 43}: any) => {
  const ts = React.useMemo(() => { const r = semilla(sem); return Array.from({length: cantidad}, () => { const x = r() * width, y = r() * height, l = 120 + r() * 320, h = r() > .5; return {d: h ? `M${x},${y} h${l} m0,-8 v16 M${x},${y - 8} v16` : `M${x},${y} v${l * .6} m-8,0 h16 M${x - 8},${y} h16`, l: l + 40, f: Math.floor(r() * duracion)}; }); }, [cantidad, sem, width, height]);
  return <svg width={width} height={height} style={{...capa, opacity: opacidad}}>{ts.map((t, i) => { const p = Math.min(1, envolver(frame + t.f, duracion * 2) / duracion); return <path key={i} d={t.d} stroke={color} strokeWidth={grosor} fill="none" strokeDasharray={t.l} strokeDashoffset={t.l * (1 - p)}/>; })}</svg>;
};

/** El papel arrugado real (foto en public/fondos/papel-arrugado.jpg) que respira. */
export const PapelArrugado = ({frame, fps = 30, width, height}: any) => {
  const zoom = 1.35, k = Math.max(width / 3000, height / 4200) * zoom, iw = 3000 * k, ih = 4200 * k;
  const hx = (iw - width) / 2, hy = (ih - height) / 2, t = frame / fps, paso = Math.floor(frame / 3);
  const h = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const img: React.CSSProperties = {position: 'absolute', left: (width - iw) / 2, top: (height - ih) / 2, width: iw, height: ih, maxWidth: 'none'};
  return <div style={capa}>
    <div style={{...capa, transform: `translate(${(h(paso) - .5) * 9}px, ${(h(paso + 91) - .5) * 9}px) rotate(${(h(paso + 17) - .5) * .5}deg) scale(${1 + h(paso + 53) * .012})`}}>
      <Img src={staticFile('fondos/papel-arrugado.jpg')} style={{...img, transform: `translate(${Math.sin(t * .24) * hx * .55}px, ${Math.cos(t * .19) * hy * .55}px)`, filter: 'contrast(1.22) brightness(.98)'}}/>
    </div>
    <div style={{...capa, mixBlendMode: 'multiply', opacity: .5}}>
      <Img src={staticFile('fondos/papel-arrugado.jpg')} style={{...img, transform: `translate(${Math.cos(t * .31 + 1.3) * hx * .45}px, ${Math.sin(t * .27 + .6) * hy * .45}px) rotate(180deg) scaleX(-1)`, filter: 'contrast(1.1)'}}/>
    </div>
    <Barrido frame={frame} fps={fps} periodo={14} intensidad={.42}/>
  </div>;
};

// ── respaldo: una variante del catálogo dibujada con las piezas ─────────────────────────────────────────────────
export function FondoRespaldo({frame, fps, width, height, fondo}: FondoProps) {
  const r = fondo.respaldo || {tipo: fondo.tipo || 'plano', variante: fondo.variante || 'claro'};
  const p = fondo.paleta || [];
  const m = fondo.movimiento ?? .5;
  const f = frame * (.4 + m * 1.2); // el movimiento escala la velocidad de todo
  const fx = fondo.foco?.x ?? .5, fy = fondo.foco?.y ?? .45;
  const P = {frame: f, fps, width, height};
  const c0 = p[0], c1 = p[1] || p[0], c2 = p[2] || p[1] || p[0];
  const base = (contenido: React.ReactNode, fondoCss: string) => <AbsoluteFill style={{overflow: 'hidden', background: fondoCss}}>{contenido}</AbsoluteFill>;
  switch (`${r.tipo}/${r.variante}`) {
    case 'plano/claro': return base(<><Halo {...P} x={fx} y={fy} radio={.6} color="#ffffff" intensidad={.8}/><Barrido {...P} periodo={16} intensidad={.18}/><Vineta fuerza={.08}/></>, c0 || '#F6F5F2');
    case 'plano/oscuro': return base(<><Halo {...P} x={fx} y={fy} radio={.55} color="#94A3B8" intensidad={.22}/><Grano frame={frame} intensidad={.05}/><Vineta fuerza={.5}/></>, `linear-gradient(170deg, ${c0}, ${c1})`);
    case 'plano/color': return base(<><Halo {...P} x={fx} y={fy} radio={.6} color="#ffffff" intensidad={.35}/><Barrido {...P} periodo={14} intensidad={.15}/><Vineta fuerza={.12}/></>, c0);
    case 'plano/degradado': return base(<><Radial colores={[conAlfa(c1, .9), 'transparent 70%']} x={50 + Math.sin(f / 90) * 25} y={40 + Math.cos(f / 110) * 15}/><Halo {...P} x={fx} y={fy} radio={.5} color="#ffffff" intensidad={.15}/><Vineta fuerza={.3}/></>, `linear-gradient(${135 + Math.sin(f / 200) * 20}deg, ${c0}, ${c1})`);
    case 'plano/estudio': return base(<><Radial colores={['#ffffff 0%', conAlfa(c0, 1) + ' 45%', conAlfa(c1, 1) + ' 100%']} x={fx * 100} y={fy * 100 - 5}/><div style={{...capa, top: '62%', background: `linear-gradient(180deg, transparent, ${conAlfa(c1, .35)})`}}/><Barrido {...P} periodo={18} intensidad={.12}/></>, c0);
    case 'textura/papel': return base(<><PapelArrugado {...P} frame={frame}/><Vineta fuerza={.14} color="#3C3228"/></>, '#F2F0EC');
    case 'textura/cuadricula': return base(<><Rejilla {...P} paso={80} subdivision={4} color={c1} opacidad={.16} velocidad={.25}/><Halo {...P} x={fx} y={fy} radio={.5} color="#ffffff" intensidad={.7}/><Vineta fuerza={.1}/></>, c0);
    case 'textura/plano-tecnico': return base(<><Rejilla {...P} paso={90} subdivision={5} color={c1} opacidad={.22} velocidad={.2}/><Trazos {...P} color={c1}/><Halo {...P} x={fx} y={fy} radio={.5} color={c1} intensidad={.12}/><Vineta fuerza={.45}/></>, `radial-gradient(circle at 50% 40%, ${c0}, #061629)`);
    case 'textura/puntos': return base(<><Puntos {...P} color={c1} opacidad={.45} radio={2}/><Halo {...P} x={fx} y={fy} radio={.4} color="#ffffff" intensidad={.6}/><Vineta fuerza={.08}/></>, c0);
    case 'textura/pizarra': return base(<><Grano frame={frame} intensidad={.18} escala={.6}/><Trazos {...P} color={c1} grosor={2.5} opacidad={.35}/><Halo {...P} x={fx} y={fy} radio={.55} color="#ffffff" intensidad={.07}/><Vineta fuerza={.55}/></>, c0);
    case 'textura/grano': return base(<><Radial colores={[conAlfa(c1, 1), 'transparent 75%']} x={fx * 100} y={fy * 100}/><Grano frame={frame} intensidad={.16}/><Vineta fuerza={.5}/></>, c0);
    case 'escenario/espacio': return base(<><Nebulosa {...P} colores={[c1, c2, '#7C3AED']} opacidad={.5}/><Estrellas {...P} cantidad={260} profundidad={.1} velocidad={.25}/><Estrellas {...P} cantidad={120} semilla={8} profundidad={.5} velocidad={.25}/><Estrellas {...P} cantidad={40} semilla={9} profundidad={1} velocidad={.25}/><Halo {...P} x={fx} y={fy} radio={.4} color={c2} intensidad={.12}/></>, `radial-gradient(ellipse at 50% 40%, #0B1030, ${c0})`);
    case 'escenario/orbita': return base(<><Estrellas {...P} cantidad={220} profundidad={.2} velocidad={.15}/><Curvatura {...P} color={c1} atmosfera={c2}/><Halo {...P} x={fx} y={fy} radio={.4} color="#ffffff" intensidad={.08}/></>, c0);
    case 'escenario/oceano': return base(<><RayosDeLuz {...P} color={c2} intensidad={.22} cantidad={7}/><Particulas {...P} color="#CFFAFE" direccion="arriba" cantidad={80} opacidad={.45}/><Particulas {...P} color="#ffffff" direccion="arriba" cantidad={18} tamano={[4, 9]} desenfoque={4} semilla={12} opacidad={.25}/><Vineta fuerza={.55}/></>, `linear-gradient(180deg, ${c1} 0%, ${c0} 75%)`);
    case 'escenario/cielo': return base(<><Radial colores={['#FFF7D6 0%', 'transparent 35%']} x={78} y={18}/><Nubes {...P} color="#ffffff" cantidad={8}/><Halo {...P} x={fx} y={fy} radio={.5} color="#ffffff" intensidad={.25}/></>, `linear-gradient(180deg, ${c0} 0%, ${c1} 75%, ${c2} 100%)`);
    case 'escenario/ciudad': return base(<><Bokeh {...P} colores={[c2, '#F472B6', '#60A5FA']} opacidad={.22}/><Siluetas {...P} colores={[c0, c1, '#334155']} luces={c2}/><Halo {...P} x={fx} y={fy} radio={.45} color={c2} intensidad={.1}/><Vineta fuerza={.4}/></>, `linear-gradient(180deg, #020617 0%, ${c1} 100%)`);
    case 'escenario/laboratorio': return base(<><Hexagonos {...P} color={c2} opacidad={.13}/><Barrido {...P} periodo={7} intensidad={.35}/><Halo {...P} x={fx} y={fy} radio={.55} color="#ffffff" intensidad={.9}/><Vineta fuerza={.08} color="#134E4A"/></>, `linear-gradient(180deg, ${c0}, ${c1})`);
    case 'escenario/microscopico': return base(<><Celulas {...P} colores={[c2, '#A78BFA', '#38BDF8']}/><Particulas {...P} color={c2} direccion="flotar" cantidad={50} opacidad={.4}/><Vineta fuerza={.55}/></>, `radial-gradient(circle at 50% 45%, ${c1}, ${c0})`);
    case 'escenario/circuito': return base(<><Pistas {...P} color={c2} pulso="#ECFDF5"/><Halo {...P} x={fx} y={fy} radio={.45} color={c2} intensidad={.12}/><Vineta fuerza={.55}/></>, `radial-gradient(circle at 50% 45%, ${c1}, ${c0})`);
    case 'escenario/datos': return base(<><Rejilla {...P} paso={110} color={c2} opacidad={.07} velocidad={.4}/><Red {...P} color={c2}/><Halo {...P} x={fx} y={fy} radio={.45} color={c2} intensidad={.12}/><Vineta fuerza={.55}/></>, `radial-gradient(circle at 50% 45%, ${c1}, ${c0})`);
    case 'escenario/naturaleza': return base(<><Bokeh {...P} colores={['#FEF9C3', '#BBF7D0', '#ffffff']} opacidad={.45} tamano={[40, 140]}/><RayosDeLuz {...P} color="#FEF9C3" intensidad={.25} origenX={.75}/><Halo {...P} x={fx} y={fy} radio={.5} color="#ffffff" intensidad={.45}/></>, `linear-gradient(180deg, ${c0}, ${c1})`);
    case 'escenario/industria': return base(<><RayosDeLuz {...P} color={c2} intensidad={.16} origenX={.3} cantidad={4}/><Particulas {...P} color="#FED7AA" direccion="flotar" cantidad={60} opacidad={.3}/><Chispas {...P} color={c2} origen={[.85, 1]}/><Vineta fuerza={.6}/></>, `linear-gradient(170deg, ${c1}, ${c0})`);
    case 'escenario/finanzas': return base(<><Rejilla {...P} paso={70} color={c2} opacidad={.08} velocidad={.15}/><Cotizacion {...P} colores={[c2, '#EF4444', '#60A5FA']} opacidad={.4}/><Halo {...P} x={fx} y={fy} radio={.45} color={c2} intensidad={.1}/><Vineta fuerza={.55}/></>, `radial-gradient(circle at 50% 45%, ${c1}, ${c0})`);
    default: return base(<Halo {...P} x={fx} y={fy} radio={.6} color="#ffffff" intensidad={.6}/>, fondo.claro === false ? '#111318' : '#F6F5F2');
  }
}

/**
 * Fondo de una escena: el que programó la IA en src/Fondos.tsx (export const fondos = {'<id escena>': Componente})
 * o el respaldo del catálogo. Si el componente de la IA falla, se usa el respaldo (el video nunca se cae por el fondo).
 */
class Escudo extends React.Component<{respaldo: React.ReactNode; children: React.ReactNode}, {roto: boolean}> {
  state = {roto: false};
  static getDerivedStateFromError() { return {roto: true}; }
  componentDidCatch(e: any) { console.log('TRAMA_FONDO_ERROR ' + JSON.stringify({error: String(e?.message || e)})); }
  render() { return this.state.roto ? this.props.respaldo : this.props.children; }
}

export function FondoEscena({propios, ...props}: FondoProps & {propios?: Record<string, React.ComponentType<FondoProps>>}) {
  const id = String(props.escena?.id ?? '');
  const Propio = propios?.[id];
  const respaldo = <FondoRespaldo {...props}/>;
  if (!Propio) return respaldo;
  return <AbsoluteFill style={{overflow: 'hidden'}}><Escudo respaldo={respaldo}><Propio {...props}/></Escudo></AbsoluteFill>;
}
