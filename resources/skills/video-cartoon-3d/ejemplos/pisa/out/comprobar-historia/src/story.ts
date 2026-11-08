// TRAMA · ejemplo del estilo Cartoon 3D en un sitio NUEVO: «La torre que se dobló para no caerse» (Pisa), ~15 s.
// Nada del puente: la escena (escena.ts) construye la plaza, la torre por pisos y la gente; aquí van las tomas, la
// cámara, la lente y el estado de la torre, todo anclado a las palabras con pal()/seg().
// La gramática de cámara es la de la plantilla: glides smootherstep de 18–40 cuadros, cortes en los saltos grandes,
// todo hold empuja (pushK), sacudidas que cambian de signo y se apagan en 7 cuadros.
import { pal, seg, totalCon, HORIZONTAL } from "./palabras";

export const FPS = 30;
export const TOTAL = totalCon(0.5);
export const D0 = 0; // suelo de la plaza (build.ts lo usa como altura por defecto)
export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };

// ---------------- la torre (lo que cuenta la historia) ----------------
/** 8 pisos: base (11 m), 6 de arcadas (7,2 m), campanario (6 m); radio 7,7 m (la de verdad: 15,5 m de diámetro, 56 m) */
export const PISOS = [11, 7.2, 7.2, 7.2, 7.2, 7.2, 7.2, 6];
export type Torre = { pisos: number; inclinacion: number; correccion: number };
const tInclina = seg("inclinarse"), tVuelven = seg("volvieron"), tCompensar = seg("compensar"), tHoy = seg("hoy");
/** pisos (puede ser fraccionario: el último crece), inclinación de todo en grados y la corrección de cada piso nuevo */
export const torreAt = (id: number, t: number): Torre => {
  if (id === 1) return { pisos: 3, inclinacion: 3.2 * smooth((t - tInclina) / 1.2), correccion: 0 };
  if (id === 2) return { pisos: 3, inclinacion: 3.2 + 0.4 * smooth((t - SHOTS[1].a / FPS) / 3), correccion: 0 };
  if (id === 3) { const u = clamp01((t - tVuelven) / Math.max(0.5, tCompensar - tVuelven + 0.4)); return { pisos: 3 + 5 * u, inclinacion: 3.6 + 2.0 * u, correccion: 1.8 }; }
  return { pisos: 8, inclinacion: 5.8 + 0.4 * smooth((t - tHoy) / 2), correccion: 1.8 };
};

// ---------------- tomas ----------------
export type Light = "day" | "golden";
export type ShotDef = { id: number; a: number; b: number; light: Light; tau: (t: number) => number; sunAz?: number; sunEl?: number };
const A2 = pal("Los constructores"), A3 = pal("Cuando volvieron"), A4 = pal("Por");
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: A2, light: "day", tau: (t) => t, sunAz: 60 },
  { id: 2, a: A2, b: A3, light: "golden", tau: (t) => t },
  { id: 3, a: A3, b: A4, light: "day", tau: (t) => t, sunAz: 70 },
  { id: 4, a: A4, b: TOTAL, light: "day", tau: (t) => t, sunAz: 80 },
];
/** fundidos al saltar en el tiempo (cien años después) */
export const XFADE: Record<number, number> = { 2: 8, 3: 8 };
export const FLASH_AT = A2;
export const rol = (id: number) => id;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- gente (dónde está cada uno; la escena los dibuja) ----------------
export const OBREROS: V3[] = [[11.5, 0, 26], [14.2, 0, 24.6], [9.2, 0, 28.4]];
export const TURISTAS: V3[] = [[6.2, 0, 66.5], [9.6, 0, 64.2], [3.0, 0, 62.5]];

// ---------------- cámara (gramática de la plantilla) ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
export type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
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
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });
const zoom = (pos: V3, look: V3, fov: number, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos, look, fov: (360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * k), ...rest });

const K1b = pal("inclinarse"), K1c = pal("tres"), K2b = pal("cien"), K3b = pal("torcidos"), K4b = pal("doblada");
// toma 1: plano general bajo con los obreros delante y la torre de tres pisos → caras que miran arriba → contrapicado
const S1a = (f: number) => dolly([17, 1.6, 36], [8, 5.5, 10], pushK(f, 0, 0.0025), { fov: 44 });
const S1b = (f: number) => dolly([13.2, 1.75, 32.5], [12.2, 1.95, 25.6], pushK(f, K1b, 0.0025, 0.006, 30), { fov: 36, roll: -0.04 });
const S1c = (f: number) => zoom([13, 0.7, 30], [1, 11, 0], 48, pushK(f, K1c, 0.003), { roll: 0.05 });
// toma 2 (cien años): los obreros sentados al atardecer; en «cien» se abre hasta la torre parada
const S2a = (f: number) => dolly([16.8, 1.25, 33.5], [12.2, 0.9, 25.6], pushK(f, A2 - 4, 0.002), { fov: 38 });
const S2b = (f: number) => dolly([26, 3.2, 46], [5, 9, 0], pushK(f, K2b, 0.0018), { fov: 46 });
// toma 3: la torre crece piso a piso; la lente sube con ella y se acerca a los pisos torcidos
const S3a = (f: number) => zoom([30, 5, 52], [3, 16, 0], 52, pushK(f, A3, 0.0022));
const S3b = (f: number) => dolly([20, 34, 30], [3, 36, 0], pushK(f, K3b, 0.003, 0.006, 30), { fov: 40, roll: 0.035 });
// toma 4: los turistas «sostienen» la torre (perspectiva forzada); en «doblada», golpe hacia la curva
// zoom, no dolly: mirando a 74 m, un dolly del 0,18 %/cuadro mete la lente 4 m por segundo entre los turistas
const S4a = (f: number) => zoom([8, 1.5, 74], [4.5, 10, 0], 54, pushK(f, A4, 0.0018));
const S4b = (f: number) => zoom([8, 1.5, 74], [5, 27, 0], 38, pushK(f, K4b, 0.0025, 0.006, 32), { roll: -0.045 });

export const CAMS: Record<number, Key[]> = {
  1: [
    { f: 0, s: S1a },
    { f: K1b, cut: true, s: S1b }, // corte en «inclinarse»: las caras de los obreros
    { f: K1c, cut: true, s: S1c }, // corte en «tres»: contrapicado a la torre torcida
  ],
  2: [
    { f: A2 - 4, s: S2a },
    { f: K2b, cut: true, s: S2b }, // «cien»: se abre a la torre que espera
  ],
  3: [
    { f: A3 - 4, s: S3a },
    { f: K3b, cut: true, s: S3b }, // «torcidos»: arriba, a los pisos que se echan atrás
  ],
  4: [
    { f: A4 - 4, s: S4a },
    { f: K4b, cut: true, s: S4b }, // «doblada»: la curva entera
  ],
};
export const KICKS: [number, number][] = [[seg("plátano"), 0.8]];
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
  // horizontal: más estrecho (el sujeto no se pierde en el 16:9)
  const c = HORIZONTAL ? { ...c0, fov: c0.fov * 0.8 } : c0;
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};

// ---------------- lente ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
  { f: 0, cInf: 0 }, // plano general: nítido
  { f: K1b, cInf: 13, focus: () => [12.2, 1.95, 25.6] }, // caras de los obreros
  { f: K1c, cInf: 0 }, // contrapicado a la torre
  { f: A2, cInf: 12, focus: () => [12.2, 0.9, 25.6] }, // obreros sentados
  { f: K2b, cInf: 0 },
  { f: A4, cInf: 7, focus: () => [6.5, 1.6, 65] }, // turistas nítidos, torre suave
  { f: K4b, cInf: 0 },
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
export const focusAt = (id: number, f: number): V3 => { const d = dofAt(f); return d.focus ? d.focus(f) : camAt(id, f).look; };

/** objetos en primer plano: una farola reconocible a la izquierda de los turistas (un puesto cortado se leía como mancha) */
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [{ a: A4, b: K4b, kit: "lantern", pos: [2.2, 0, 68.5], s: 3.6 }];
