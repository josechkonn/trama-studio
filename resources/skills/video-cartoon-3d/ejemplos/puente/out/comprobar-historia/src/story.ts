// TRAMA · ejemplo del estilo Cartoon 3D: «El puente que se cayó por una marcha», 13 s en español, en el mundo del
// puente de la plantilla (world.ts / build.ts / cast.ts sin tocar). Cada toma usa su propia numeración y toma prestado
// el comportamiento de una toma del puente con `rol` (1 = columna de frente, 4 = vista lateral que bota, 8 = el perno
// salta y el tablero cae, 9 = sentados en el río). Todo se cronometra con pal()/seg() a las palabras de la voz.
// De la plantilla se conservan la física (front, amp, SNAP, DROP…) y la gramática de cámara (glide, pushK, dolly, zoom).
import { pal, seg, totalCon, HORIZONTAL } from "./palabras";
export const FPS = 30;
export const TOTAL = totalCon(0.5);
export const D0 = 6.0; // bank top + deck height (m)
export const HALF = 27; // towers at z = +-27, span 54 m
export const FILES = [-1.65, -0.55, 0.55, 1.65];
export const ROW_GAP = 1.3;
export const COUNT = 74;
export const PARK: V3 = [70, D0, -75]; // swing pivot base (x, ground y, z)
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
const lin = (pts: [number, number][], x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return pts[pts.length - 1][1];
};

// ---------------- story physics (tau = story time in seconds) ----------------
export const front = (tau: number) => 26 - 1.6 * (tau - 4.4); // z of the front row, marching toward -z
export const marchPhase = (tau: number) => ((tau % 1) + 1) % 1; // 1 Hz cycle = 2 steps/s, footfalls at 0 and 0.5
export const SNAP = 34.62, DROP0 = 36.35, DROP1 = 36.95;
export const amp = (tau: number) =>
  lin([[14.85, 0], [17.8, 0.07], [21.4, 0.13], [27.4, 0.26], [33.0, 0.46], [SNAP, 0.55], [SNAP + 0.35, 0.0]], tau);
export const stomp = (tau: number) => lin([[21.4, 1.0], [27.4, 1.35], [33, 1.5]], tau); // "a little harder every step"
export const shapeZ = (z: number) => (Math.abs(z) < HALF ? Math.cos((Math.PI * z) / (2 * HALF)) : 0);
export const dropW = (z: number) => smooth((20 - z) / 26); // 1 on the near half, 0 at the far tower
export const dropU = (tau: number) => (tau < DROP0 ? 0 : Math.min(1, ((tau - DROP0) / (DROP1 - DROP0)) ** 2));
export const DROP_H = 6.6;

export type BridgeState = { bounce: number; drop: number; snap: number; collapsed: boolean };
export const deckY = (z: number, b: BridgeState) => D0 + b.bounce * shapeZ(z) - b.drop * DROP_H * dropW(z);


// ---------------- shots (anclados a la voz) ----------------
export type Light = "day" | "golden";
export type Crowd = "march" | "fall" | "water" | "bank" | "tourists" | "none";
/** rol: qué toma del puente presta su comportamiento en world.ts / cast.ts (por defecto, el id) */
export type ShotDef = { id: number; a: number; b: number; light: Light; crowd: Crowd; tau: (t: number) => number; towns?: boolean; rol?: number };
const A2 = pal("Marchaban"), A3 = pal("Entonces"), A4 = pal("Todos");
const tPerno = seg("perno"), tCayo = seg("cayó");
/** tiempo de historia de la caída: el perno salta en «perno» y el tablero empieza a caer en «cayó» */
const tauCaida = (t: number) => t < tPerno ? SNAP - (tPerno - t) : t < tCayo ? SNAP + ((t - tPerno) * (DROP0 - SNAP)) / Math.max(0.2, tCayo - tPerno) : DROP0 + (t - tCayo);
const t2 = seg("Marchaban");
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: A2, light: "day", crowd: "march", tau: (t) => 29.5 + t, rol: 1 },
  { id: 2, a: A2, b: A3, light: "day", crowd: "march", tau: (t) => 22 + (t - t2), rol: 4 },
  { id: 3, a: A3, b: A4, light: "day", crowd: "fall", tau: tauCaida, rol: 8 },
  { id: 4, a: A4, b: TOTAL, light: "day", crowd: "water", tau: (t) => t, rol: 9 },
];
/** fundido al cambiar de sitio (del puente al río); flash blanco de 4 cuadros justo después del gancho */
export const XFADE: Record<number, number> = { 4: 6 };
export const FLASH_AT = A2;

export const rol = (id: number) => SHOTS[id - 1]?.rol ?? id;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

export const bridgeState = (id: number, t: number): BridgeState => {
  const tau = SHOTS[id - 1].tau(t);
  if (rol(id) === 9) return { bounce: 0, drop: 1, snap: 1, collapsed: true };
  const bounce = -amp(tau) * Math.cos(4 * Math.PI * marchPhase(tau));
  if (rol(id) === 8) return { bounce, drop: dropU(tau), snap: clamp01((tau - SNAP) / 0.7), collapsed: tau >= DROP1 };
  return { bounce, drop: 0, snap: 0, collapsed: false };
};

// ---------------- camera ----------------
// Grammar (motion.md): every move is a symmetric smootherstep glide of 18-40 f (peak speed = 1.875 x distance / dur,
// so dur >= 0.075 x the move in 720p px keeps the peak near the reference 14-25 px/f); a reframe bigger than about
// half a frame width or 40 % zoom is a hard cut on its key frame. Glides are centred on the old key frame (the
// whoosh in the sound mix peaks there), so a glide key starts dur/2 earlier. Holds push in (dolly toward the look
// point or a fov zoom near walls/towers): 0.15-0.35 %/f, ~0.6 %/f for ~35 f on the punch words. Rolls of 4-8 deg
// over >= 18 f on emphasis beats, held tilt <= 0.07 rad.
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
/** reference camera ease: symmetric smootherstep (attack = release, ~10 f each on a 23 f move) */
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const T = (f: number) => f / FPS;
const Fz = (id: number, f: number) => front(SHOTS[id - 1].tau(T(f)));
/** push-in factor since f0: the subject grows ~rate per frame; `punch` raises it (with 8 f soft edges) for the first n frames */
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
/** dolly push: camera slides toward the look point by factor k */
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });
/** zoom push (camera stays put, for lenses next to towers / houses): tan(fov/2) shrinks by k */
const zoom = (pos: V3, look: V3, fov: number, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos, look, fov: (360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * k), ...rest });
/** a roll-only move on top of an existing framing */
const rolled = (s: (f: number) => Shot, roll: number) => (f: number): Shot => ({ ...s(f), roll });

// near-left anchorage where the bolt lives, and the free end of the snapped backstay
export const ANCHOR: V3 = [-2.7, D0 + 0.62, -37];
export const snapEnd = (snap: number): V3 => {
  const u = easeOut(snap);
  return [ANCHOR[0] - 0.6 * u, ANCHOR[1] + 5.5 * u - 2.0 * u * u, ANCHOR[2] + 4.5 * u];
};


// ---- encuadres (cuadro → cámara); cada uno empuja desde el cuadro en que empieza su llave ----
const K1b = pal("soldados"), K1c = pal("caminando"), K2b = pal("botar"), K3b = pal("perno"), K3c = pal("puente", 3), K3d = pal("agua"), K4b = pal("río");
// toma 1 (gancho): 3/4 de frente a la columna → plano medio de la primera fila a la altura de los ojos → a ras de botas
const S1a = (f: number) => { const F = Fz(1, f); return dolly([7.5, D0 + 2.6, F - 13], [0, D0 + 2.4, F + 5], pushK(f, 0, 0.0025), { fov: 44 }); };
const S1b = (f: number) => { const F = Fz(1, f); return dolly([1.4, D0 + 1.4, F - 7.2], [0, D0 + 1.7, F + 1.5], pushK(f, K1b, 0.002), { fov: 40, roll: -0.04 }); };
const S1c = (f: number) => { const F = Fz(1, f); return dolly([-0.9, D0 + 0.4, F - 4.2], [0, D0 + 0.55, F + 0.8], pushK(f, K1c, 0.003), { fov: 38, roll: 0.04 }); };
// toma 2: vista lateral; más baja y cerca en «botar» (empuje fuerte + roll)
const S2a = (f: number) => { const F = Fz(2, f); return dolly([13, D0 + 2.4, F + 7], [0, D0 + 1.2, F + 7], pushK(f, A2, 0.002)); };
const S2b = (f: number) => { const F = Fz(2, f); return dolly([9.5, D0 + 1.2, F + 5.5], [0, D0 + 0.95, F + 5.5], pushK(f, K2b, 0.0015, 0.006, 30), { fov: 38, roll: -0.035 }); };
// toma 3: inserto del anclaje (empuje en «saltó»), el extremo sale disparado en «perno», aéreo, y abajo al agua
const S3a = (f: number) => dolly([-2.35, D0 + 1.25, -38.9], [ANCHOR[0], ANCHOR[1] + 0.3, ANCHOR[2]], pushK(f, A3, 0.0025, 0.006, 35), { fov: 34 });
// (la lente sigue el latigazo 22 cuadros y luego sigue empujando: sin empuje, con una voz más lenta quedaba un hold quieto)
const S3b = (f: number) => { const u = glide((f - K3b) / 22); return dolly([0.9, D0 + 2.2 + 0.3 * u, -41.2 - 0.4 * u], [-2.9 - 0.2 * u, ANCHOR[1] + 1.6 + 1.0 * u, -35 + 1.2 * u], pushK(f, K3b + 22, 0.0025), { fov: 38, roll: 0.04 }); };
const S3c = (f: number) => dolly([4.5, 15, -45], [0, 3.2, -14], pushK(f, K3c, 0.0025), { fov: 42 });
const S3d = (f: number) => dolly([7.5, 2.4, -25], [0, 2.0, -17.5], pushK(f, K3d, 0.002), { fov: 44, roll: -0.04 });
// toma 4: sentados en el río, lente a la altura de las caras; más cerca en «río» (roll)
const S4a = (f: number) => dolly([1.5, 0.55, -24.6], [0, 0.62, -18], pushK(f, A4 - 6, 0.0018), { fov: 40, roll: -0.03 });
const S4b = (f: number) => dolly([0.9, 0.5, -24.2], [0, 0.65, -19], pushK(f, K4b, 0.0018), { fov: 37, roll: 0.04 });

export const CAMS: Record<number, Key[]> = {
  1: [
    { f: 0, s: S1a },
    { f: K1b, cut: true, s: S1b }, // corte en «soldados» (como glide daba 36 px/cuadro, > 25)
    { f: K1c, cut: true, s: S1c }, // corte en «caminando»: de los ojos a las botas es un salto grande (glide = 50 px/cuadro)
  ],
  2: [
    { f: A2, s: S2a }, // corte en «Marchaban» (con el flash)
    { f: K2b, cut: true, s: S2b }, // corte en «botar»
    { f: K2b, dur: 20, s: rolled(S2b, 0.035) }, // roll de 4° a través del horizonte
  ],
  3: [
    { f: A3, s: S3a }, // corte al perno
    { f: K3b, cut: true, s: S3b }, // corte en «perno» (+ golpe): el extremo sale disparado y la lente lo sigue
    { f: K3c, cut: true, s: S3c }, // corte al aéreo en «puente entero»
    { f: K3d, cut: true, s: S3d }, // «agua»: abajo, al golpe contra el agua (+ golpe)
  ],
  4: [
    { f: A4 - 6, s: S4a },
    { f: K4b - 9, dur: 18, s: S4b }, // centrado en «río»
  ],
};

// golpes: la imagen salta de signo cada cuadro y se apaga en 7 cuadros (sin cámara en mano)
export const KICKS: [number, number][] = [[tPerno, 1], [tCayo + (DROP1 - DROP0), 1.6]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
export const camAt = (id: number, f: number): Cam => {
  const c0 = run(CAMS[id], f), a = kickAt(T(f));
  // horizontal (YouTube): the same framing a little tighter, so the 16:9 frame keeps the subject big
  const c = HORIZONTAL ? { ...c0, fov: c0.fov * 0.82 } : c0;
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a; // metres at the look distance for 3 px x a
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};
/** frame at which the current key's move has finished (for picking billboard views per key, not per frame) */
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};


// ---------------- lente: profundidad de campo ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
const boots = (id: number) => (f: number): V3 => [0, D0 + 0.3, Fz(id, f)];
export const DOF: Dof[] = [
  { f: 0, cInf: 0 }, // gancho: plano general y plano medio nítidos (establecen el sitio)
  { f: K1c, cInf: 14, focus: boots(1) }, // a ras de botas: las botas nítidas, la columna blanda
  { f: A2, cInf: 0 }, // vistas laterales: nítidas
  { f: A3, cInf: 14 }, // inserto del perno (foco = look)
  { f: K3b, cInf: 10 }, // el extremo que salta
  { f: K3c, cInf: 0 }, // aéreo y caída: legibles
  { f: A4, cInf: 16, focus: () => [0.6, 0.6, -21.6] }, // sentados en el río: caras de la primera fila nítidas
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
/** what the lens focuses on (DOF): the DOF table's focus point, else the camera look point */
export const focusAt = (id: number, f: number): V3 => {
  const d = dofAt(f);
  return d.focus ? d.focus(f) : camAt(id, f).look;
};


/** objetos en primer plano: visibles mientras a <= f < b, dentro de una sola toma */
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
// ninguno: en este corto la lente va sobre el río o en el aire junto al puente, sin suelo cerca para un primer plano
export const FOREGROUND: Fg[] = [];
