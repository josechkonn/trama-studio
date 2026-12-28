// TRAMA: piezas de decorado ya entintadas, para que ningún sitio nuevo quede vacío. Todo es geometría con relieve (la
// tinta del mundo dibuja sus bordes) y respeta las líneas de visión: lo que taparía al sujeto de una toma no se pone.
//   const d = new Decorado(b, root, kit, rayos);   // en construir(), antes de b.build(root)
//   d.horizonte({ cx: 0, cz: 0, r: 70, tipo: "campo" });            // el fondo: colinas, árboles y casas en capas
//   d.sala({ x0: -4, x1: 4, z0: -3, z1: 5, h: 3.4 });                // un interior con zócalo, vigas y ventanas
//   d.estante(-3, 0, -2.7); d.barril(2, 0, -2); d.monton(3, 0, 1);   // plano medio y primer plano
//   d.salpicar(40, [-9, 9, -6, 8], (x, z, r) => d.mata(x, 0, z, 0.3 + r * 0.2));
import * as THREE from "three";
import { Batch, Kit, Ray, V, boxGeo, house, lam, prop, quad } from "./build";
import { beamHD, planksHD, rng, stoneHD } from "./paint";

type Pon = (g: THREE.BufferGeometry, m: THREE.Material) => void;
export type Color = string;
const color = (c: Color) => lam("deco" + c, () => ({ color: c }));
const tabla = () => lam("decoTabla", () => ({ map: planksHD() }));
const viga = () => lam("decoViga", () => ({ map: beamHD() }));
const piedra = () => lam("decoPiedra", () => ({ map: stoneHD("decoPiedra", ["#c9b493", "#bfa987", "#d3bf9e", "#b5a07e"], "#8a7a62") }));
const HIERRO = "#4c5260", MADERA = "#8a5a3c", MADERA2 = "#6e4b33", COBRE = "#c27a3a", CUERDA = "#c9a56a";
const LOMOS = ["#a8443c", "#2f5f6a", "#c08a3a", "#4f6f3f", "#6a4a78", "#34527f", "#8c5a34"];
const FLORES = ["#d8574a", "#d89a3a", "#a8569a", "#e2b25a"];

const caja = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, tile = 0) => boxGeo(V(x0, y0, z0), V(x1, y1, z1), tile, true);
const cil = (r0: number, r1: number, y0: number, h: number, n = 18) => new THREE.CylinderGeometry(r1, r0, h, n).translate(0, y0 + h / 2, 0);
const bola = (r: number, x = 0, y = 0, z = 0, sy = 1) => new THREE.SphereGeometry(r, 16, 12).scale(1, sy, 1).translate(x, y, z);
/** perfil de revolución: [radio, altura][] */
const torno = (pts: [number, number][], n = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);

export class Decorado {
  constructor(private b: Batch, private root: THREE.Object3D, private kit: Kit, private rayos: Ray[] = []) {}

  /** ¿alguna toma mira a su sujeto a través de esta caja? */
  tapa(x: number, y: number, z: number, r: number, h: number) {
    for (const { o, d, len } of this.rayos) {
      let t0 = 0, t1 = len * 0.97;
      for (const [oo, dd, a, b] of [[o.x, d.x, x - r, x + r], [o.y, d.y, y, y + h], [o.z, d.z, z - r, z + r]]) {
        if (Math.abs(dd) < 1e-9) { if (oo < a || oo > b) t0 = Infinity; continue; }
        const ta = (a - oo) / dd, tb = (b - oo) / dd;
        t0 = Math.max(t0, Math.min(ta, tb)); t1 = Math.min(t1, Math.max(ta, tb));
      }
      if (t0 <= t1) return true;
    }
    return false;
  }
  /** una pieza propia con el mismo cuidado: `fn` dibuja en metros alrededor del origen, con el frente hacia +z */
  pieza(x: number, y: number, z: number, yaw: number, r: number, h: number, fn: (pon: Pon) => void) {
    if (this.tapa(x, y, z, r, h)) return false;
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
    fn((g, mat) => this.b.add(g, mat, m));
    return true;
  }

  // ── objetos sueltos ──
  cajon(x: number, y: number, z: number, s = 0.7, yaw = 0) {
    return this.pieza(x, y, z, yaw, s * 0.75, s, (pon) => {
      const h = s / 2, t = s * 0.1, e = s * 0.05;
      pon(caja(-h + e, 0, -h + e, h - e, s - e, h - e, 1), tabla());
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) pon(caja(sx > 0 ? h - t : -h, 0, sz > 0 ? h - t : -h, sx > 0 ? h : -h + t, s, sz > 0 ? h : -h + t), color(MADERA2));
      for (const y0 of [0, s - t]) for (const sz of [-1, 1]) {
        pon(caja(-h, y0, sz > 0 ? h - t : -h, h, y0 + t, sz > 0 ? h : -h + t), color(MADERA2));
        pon(caja(sz > 0 ? h - t : -h, y0, -h, sz > 0 ? h : -h + t, y0 + t, h), color(MADERA2));
      }
      pon(new THREE.BoxGeometry(t, s * 1.2, e).rotateZ(Math.PI / 4).translate(0, h, h - e * 0.6), color(MADERA2));
    });
  }
  barril(x: number, y: number, z: number, h = 0.95, tinte: Color = MADERA) {
    return this.pieza(x, y, z, x * 3 + z, h * 0.38, h, (pon) => {
      pon(torno([[0, 0], [0.27, 0], [0.33, 0.25], [0.355, 0.5], [0.33, 0.75], [0.27, 1], [0.24, 1], [0.24, 0.95], [0, 0.95]].map(([r, v]) => [r * h, v * h] as [number, number])), color(tinte));
      for (const v of [0.12, 0.34, 0.66, 0.88]) pon(cil(h * (0.3 + 0.06 * Math.sin(v * Math.PI)), h * (0.3 + 0.06 * Math.sin(v * Math.PI)), h * v - h * 0.025, h * 0.05), color(HIERRO));
    });
  }
  saco(x: number, y: number, z: number, h = 0.65, tinte: Color = "#c2a06a") {
    return this.pieza(x, y, z, x + z, h * 0.5, h, (pon) => {
      pon(torno([[0, 0], [0.4, 0.02], [0.46, 0.25], [0.4, 0.6], [0.16, 0.8], [0.24, 1], [0, 0.96]].map(([r, v]) => [r * h, v * h] as [number, number])), color(tinte));
      pon(new THREE.TorusGeometry(h * 0.17, h * 0.035, 8, 18).rotateX(Math.PI / 2).translate(0, h * 0.8, 0), color(MADERA2));
    });
  }
  maceta(x: number, y: number, z: number, h = 0.9, flor: Color | null = null) {
    const r = rng(Math.round(x * 91 + z * 37) + 5);
    return this.pieza(x, y, z, 0, h * 0.4, h, (pon) => {
      pon(torno([[0, 0], [0.2, 0], [0.28, 0.36], [0.33, 0.36], [0.33, 0.45], [0, 0.44]].map(([a, v]) => [a * h, v * h] as [number, number])), color("#b8644f"));
      for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283 + r(); pon(bola(h * (0.16 + 0.05 * r()), Math.cos(a) * h * 0.17, h * (0.62 + 0.18 * r()), Math.sin(a) * h * 0.17), color(k % 2 ? "#4c9a37" : "#5aa83c")); }
      for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283 + 0.4; pon(bola(h * 0.055, Math.cos(a) * h * 0.31, h * (0.66 + 0.22 * r()), Math.sin(a) * h * 0.31), color(flor ?? FLORES[k % 4])); }
    });
  }
  /** grupo de cosas apoyadas unas en otras: cajones, barril y saco (nunca un objeto solo) */
  monton(x: number, y: number, z: number, s = 1, yaw = 0.3) {
    const c = Math.cos(yaw), n = Math.sin(yaw), en = (a: number, b: number): [number, number] => [x + (a * c + b * n) * s, z + (b * c - a * n) * s];
    const [p, q, r, t] = [en(0, 0), en(0.85, 0.12), en(-0.75, 0.3), en(0.5, 0.75)];
    if (this.cajon(p[0], y, p[1], 0.75 * s, yaw)) this.cajon(p[0], y + 0.75 * s, p[1], 0.5 * s, yaw + 0.4);
    this.barril(q[0], y, q[1], 0.95 * s); this.saco(r[0], y, r[1], 0.62 * s); this.saco(t[0], y, t[1], 0.48 * s, "#a98a5a");
  }
  mesa(x: number, y: number, z: number, w = 1.6, yaw = 0, cosas = true) {
    return this.pieza(x, y, z, yaw, w * 0.55, 1.3, (pon) => {
      const d = w * 0.5, h = 0.82;
      pon(caja(-w / 2, h - 0.07, -d / 2, w / 2, h, d / 2, 1), tabla());
      pon(caja(-w / 2 + 0.08, h - 0.2, -d / 2 + 0.06, w / 2 - 0.08, h - 0.07, d / 2 - 0.06), color(MADERA2));
      for (const a of [-1, 1]) for (const c of [-1, 1]) pon(caja(a * (w / 2 - 0.12) - 0.045, 0, c * (d / 2 - 0.1) - 0.045, a * (w / 2 - 0.12) + 0.045, h - 0.07, c * (d / 2 - 0.1) + 0.045), color(MADERA));
      if (!cosas) return;
      this.libros(pon, -w * 0.38, h, 0, 4, true); this.botella(pon, w * 0.3, h, -0.05, 0.34, "#4f7f5a"); this.taza(pon, w * 0.1, h, d * 0.22);
      pon(new THREE.BoxGeometry(0.34, 0.012, 0.24).rotateY(0.25).translate(-0.02, h + 0.008, 0), color("#ead9b0"));
    });
  }
  private libros(pon: Pon, x: number, y: number, z: number, n: number, pila = false, r = rng(Math.round(x * 100) + n)) {
    let u = 0;
    for (let k = 0; k < n; k++) {
      const g = 0.045 + r() * 0.035, a = 0.2 + r() * 0.09, m = color(LOMOS[Math.floor(r() * LOMOS.length)]);
      if (pila) pon(new THREE.BoxGeometry(0.26 + r() * 0.06, g, 0.19).rotateY(r() * 0.5 - 0.25).translate(x + 0.15, y + u + g / 2, z), m);
      else pon(caja(x + u, y, z - 0.09, x + u + g, y + a, z + 0.08), m);
      u += g + (pila ? 0 : 0.004);
    }
    return u;
  }
  private botella(pon: Pon, x: number, y: number, z: number, h: number, c: Color) {
    pon(torno([[0, 0], [0.16, 0], [0.17, 0.55], [0.06, 0.72], [0.06, 0.95], [0.08, 1], [0, 1]].map(([r, v]) => [r * h, v * h] as [number, number]), 14).translate(x, y, z), color(c));
  }
  private taza(pon: Pon, x: number, y: number, z: number) {
    pon(cil(0.04, 0.05, 0, 0.09, 14).translate(x, y, z), color("#c9775a"));
    pon(new THREE.TorusGeometry(0.03, 0.009, 6, 12).translate(x + 0.055, y + 0.045, z), color("#c9775a"));
  }
  /** estantería llena: libros, frascos, cajas (pegada a una pared, mirando a +z girado `yaw`) */
  estante(x: number, y: number, z: number, w = 1.5, h = 2.1, yaw = 0, que: "libros" | "frascos" | "mixto" = "mixto") {
    const r = rng(Math.round(x * 71 + z * 13 + w * 100) + 9);
    return this.pieza(x, y, z, yaw, w * 0.52, h, (pon) => {
      const d = 0.17, t = 0.05, n = Math.max(2, Math.round(h / 0.5));
      for (const s of [-1, 1]) pon(caja(s > 0 ? w / 2 - t : -w / 2, 0, -d, s > 0 ? w / 2 : -w / 2 + t, h, d), color(MADERA));
      pon(caja(-w / 2, 0, -d - 0.02, w / 2, h, -d), color(MADERA2)); pon(caja(-w / 2 - 0.05, h, -d - 0.02, w / 2 + 0.05, h + 0.07, d + 0.05), color(MADERA));
      for (let k = 0; k < n; k++) {
        const y0 = 0.08 + (k * (h - 0.1)) / n;
        pon(caja(-w / 2 + t, y0 - t, -d, w / 2 - t, y0, d), color(MADERA));
        for (let u = -w / 2 + t + 0.04; u < w / 2 - 0.26;) {
          const q = r();
          if (que === "libros" || (que === "mixto" && q < 0.5)) u += this.libros(pon, u, y0, 0, Math.min(5, Math.floor((w / 2 - 0.08 - u) / 0.08)), false, r) + 0.05;
          else if (que === "frascos" || q < 0.8) { this.botella(pon, u + 0.06, y0, 0, 0.22 + r() * 0.1, ["#4f7f5a", "#b8743a", "#3f6f8f", "#a8443c"][Math.floor(r() * 4)]); u += 0.15; }
          else { pon(caja(u, y0, -0.1, u + 0.2, y0 + 0.17, 0.1), color("#b08a5a")); u += 0.25; }
        }
      }
    });
  }
  silla(x: number, y: number, z: number, yaw = 0, c: Color = MADERA) {
    return this.pieza(x, y, z, yaw, 0.32, 1.05, (pon) => {
      pon(caja(-0.23, 0.44, -0.22, 0.23, 0.49, 0.22), color(c));
      for (const a of [-1, 1]) { pon(caja(a * 0.2 - 0.025, 0, 0.17, a * 0.2 + 0.025, 0.44, 0.22), color(MADERA2)); pon(caja(a * 0.2 - 0.025, 0, -0.22, a * 0.2 + 0.025, 1.05, -0.17), color(MADERA2)); }
      for (const v of [0.66, 0.82, 0.97]) pon(caja(-0.18, v, -0.21, 0.18, v + 0.07, -0.18), color(c));
    });
  }
  escalera(x: number, y: number, z: number, h = 2.6, yaw = 0) {
    return this.pieza(x, y, z, yaw, 0.5, h, (pon) => {
      const inclina = (g: THREE.BufferGeometry) => g.rotateX(-0.2);
      for (const a of [-1, 1]) pon(inclina(caja(a * 0.22 - 0.03, 0, -0.03, a * 0.22 + 0.03, h, 0.03)), color(MADERA));
      for (let v = 0.25; v < h - 0.1; v += 0.3) pon(inclina(caja(-0.2, v, -0.02, 0.2, v + 0.045, 0.02)), color(MADERA2));
    });
  }
  /** máquina de taller: caldera, volante, tubos, manómetro y remaches */
  maquina(x: number, y: number, z: number, s = 1, yaw = 0, c: Color = "#5a6b62") {
    return this.pieza(x, y, z, yaw, 1.1 * s, 2.2 * s, (pon0) => {
      const pon: Pon = (g, m) => pon0(g.scale(s, s, s), m);
      pon(caja(-1, 0, -0.45, 1, 0.22, 0.45, 1), piedra());
      pon(new THREE.CylinderGeometry(0.42, 0.42, 1.3, 26).rotateZ(Math.PI / 2).translate(-0.15, 0.78, 0), color(c));
      for (const u of [-0.75, -0.3, 0.15, 0.45]) pon(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 26).rotateZ(Math.PI / 2).translate(u, 0.78, 0), color(HIERRO));
      for (const u of [-0.6, 0.3]) pon(caja(u - 0.09, 0.2, -0.32, u + 0.09, 0.5, 0.32), color(HIERRO));
      pon(cil(0.12, 0.12, 1.15, 0.8), color(HIERRO)); pon(cil(0.12, 0.2, 1.9, 0.18), color(HIERRO));
      pon(new THREE.TorusGeometry(0.46, 0.055, 10, 30).rotateY(Math.PI / 2).translate(0.75, 0.82, 0), color("#a8443c"));
      for (let k = 0; k < 3; k++) pon(new THREE.BoxGeometry(0.04, 0.9, 0.05).rotateX((k * Math.PI) / 3).translate(0.75, 0.82, 0), color(HIERRO));
      pon(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 12).rotateZ(Math.PI / 2).translate(0.62, 0.82, 0), color(COBRE));
      pon(new THREE.TorusGeometry(0.3, 0.04, 8, 14, Math.PI).translate(-0.45, 1.2, 0.18), color(COBRE));
      pon(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 20).rotateX(Math.PI / 2).translate(-0.15, 0.98, 0.42), color(COBRE));
      pon(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 20).rotateX(Math.PI / 2).translate(-0.15, 0.98, 0.425), color("#ead9b0"));
      pon(new THREE.BoxGeometry(0.015, 0.09, 0.01).rotateZ(-0.7).translate(-0.12, 1.0, 0.465), color("#a8443c"));
    });
  }

  // ── lo que cuelga y lo que cierra ──
  /** cuadro, mapa o cartel en una pared (frente +z) */
  cuadro(x: number, y: number, z: number, w = 0.7, h = 0.5, yaw = 0, fondo: Color = "#cdb27a", marco: Color = MADERA2) {
    return this.pieza(x, y, z, yaw, w / 2, h, (pon) => {
      const t = 0.05;
      pon(caja(-w / 2, 0, 0, w / 2, h, 0.03), color(fondo));
      for (const s of [0, 1]) { pon(caja(-w / 2 - t, s ? h : -t, 0, w / 2 + t, s ? h + t : 0, 0.06), color(marco)); pon(caja(s ? w / 2 : -w / 2 - t, 0, 0, s ? w / 2 + t : -w / 2, h, 0.06), color(marco)); }
      pon(bola(h * 0.16, w * 0.18, h * 0.66, 0.03, 1).scale(1, 1, 1), color("#c9775a")); pon(new THREE.ConeGeometry(h * 0.34, h * 0.45, 4).translate(-w * 0.12, h * 0.24, 0.03), color("#4f6f3f"));
    });
  }
  lampara(x: number, techo: number, z: number, cuelga = 0.9, c: Color = "#2f6a43") {
    return this.pieza(x, techo - cuelga - 0.2, z, 0, 0.3, cuelga + 0.2, (pon) => {
      pon(cil(0.012, 0.012, 0.3, cuelga - 0.1, 8), color(MADERA2)); pon(torno([[0.3, 0.05], [0.24, 0.17], [0.07, 0.28], [0.05, 0.34], [0, 0.34]]), color(c));
      pon(torno([[0, 0.24], [0.06, 0.22], [0.22, 0.13], [0.28, 0.05]]), color("#ead9b0")); pon(bola(0.075, 0, 0.06, 0), color("#f2d79a"));
    });
  }
  /** banderines o farolillos entre dos puntos, con su comba */
  guirnalda(a: [number, number, number], z: [number, number, number], comba = 0.6, tipo: "banderin" | "farol" = "banderin") {
    const p = V(...a), q = V(...z), L = p.distanceTo(q), n = Math.max(5, Math.round(L / 0.42)), yaw = -Math.atan2(q.z - p.z, q.x - p.x);
    const en = (u: number) => p.clone().lerp(q, u).add(V(0, -comba * 4 * u * (1 - u), 0));
    for (let k = 0; k < n; k++) {
      const c = en((k + 0.5) / n), s = en(k / n), e = en((k + 1) / n), d = e.clone().sub(s);
      if (this.tapa(c.x, c.y - 0.35, c.z, 0.16, 0.4)) continue;
      this.b.add(new THREE.CylinderGeometry(0.012, 0.012, d.length(), 6), color(CUERDA), new THREE.Matrix4().compose(c, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()), V(1, 1, 1)));
      const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(c), col = color(LOMOS[k % LOMOS.length]);
      if (tipo === "farol") { this.b.add(bola(0.12, 0, -0.16, 0, 1.15), col, m); this.b.add(cil(0.05, 0.05, -0.04, 0.04, 12), color(MADERA2), m); }
      else this.b.add(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 3).rotateX(Math.PI / 2).rotateZ(Math.PI).scale(1, 1.2, 1).translate(0, -0.13, 0), col, m);
    }
  }
  /** valla de estacas, muro bajo de piedra o baranda, de un punto a otro (en tramos: los que tapan se dejan fuera) */
  valla(x0: number, z0: number, x1: number, z1: number, tipo: "estacas" | "piedra" | "campo" = "estacas", y = 0) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.6)), w = L / n, yaw = -Math.atan2(z1 - z0, x1 - x0);
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n;
      this.pieza(x0 + (x1 - x0) * u, y, z0 + (z1 - z0) * u, yaw, w / 2, tipo === "piedra" ? 0.8 : 1.1, (pon) => {
        if (tipo === "piedra") { pon(caja(-w / 2, 0, -0.18, w / 2, 0.62, 0.18, 1), piedra()); pon(caja(-w / 2, 0.62, -0.24, w / 2, 0.74, 0.24), color("#c9b493")); return; }
        const c = color(tipo === "campo" ? MADERA : "#d9b98a");
        for (const v of tipo === "campo" ? [0.35, 0.75] : [0.28, 0.68]) pon(caja(-w / 2, v, -0.03, w / 2, v + 0.09, 0.03), color(MADERA2));
        pon(caja(-w / 2 - 0.06, 0, -0.07, -w / 2 + 0.06, 1.1, 0.07), color(MADERA2));
        if (tipo === "estacas") for (let j = 0; j < 7; j++) { const px = -w / 2 + ((j + 0.5) * w) / 7; pon(caja(px - 0.07, 0.06, 0.03, px + 0.07, 0.88, 0.06), c); pon(new THREE.ConeGeometry(0.085, 0.12, 4).rotateY(Math.PI / 4).scale(1, 1, 0.3).translate(px, 0.94, 0.045), c); }
      });
    }
  }
  cartel(x: number, y: number, z: number, yaw = 0, c: Color = "#d9b98a", h = 1.7) {
    return this.pieza(x, y, z, yaw, 0.6, h, (pon) => {
      pon(caja(-0.05, 0, -0.05, 0.05, h, 0.05), color(MADERA2)); pon(caja(-0.55, h - 0.6, 0.05, 0.55, h - 0.12, 0.1), color(c));
      for (const v of [0.24, 0.36, 0.47]) pon(caja(-0.4, h - v, 0.1, v === 0.47 ? 0.12 : 0.4, h - v + 0.045, 0.108), color(MADERA2));
    });
  }

  // ── naturaleza ──
  roca(x: number, y: number, z: number, s = 0.5, c: Color = "#a59883") {
    const r = rng(Math.round(x * 53 + z * 97) + 3);
    return this.pieza(x, y, z, r() * 6, s * 0.8, s, (pon) => {
      pon(new THREE.IcosahedronGeometry(s * 0.6, 1).scale(1.2, 0.8, 1).translate(0, s * 0.3, 0), color(c)); pon(new THREE.IcosahedronGeometry(s * 0.32, 1).scale(1.2, 0.8, 1).translate(s * 0.7, s * 0.14, s * 0.3), color("#8f8270"));
    });
  }
  mata(x: number, y: number, z: number, h = 0.35, flor: Color | null = null) {
    const r = rng(Math.round(x * 211 + z * 89) + 1);
    return this.pieza(x, y, z, r() * 6, h * 0.5, h, (pon) => {
      for (let k = 0; k < 4; k++) { const a = (k / 4) * 6.283; pon(new THREE.ConeGeometry(h * 0.19, h * (0.7 + r() * 0.4), 5).translate(0, h * 0.45, 0).rotateX(0.45 * Math.sin(a)).rotateZ(0.45 * Math.cos(a)), color(k % 2 ? "#4c9a37" : "#69b545")); }
      if (flor) for (let k = 0; k < 3; k++) { const a = k * 2.1 + r(); pon(bola(h * 0.15, Math.cos(a) * h * 0.35, h * (0.8 + 0.25 * r()), Math.sin(a) * h * 0.35), color(flor)); }
    });
  }
  /** `n` piezas repartidas en [x0, x1, z0, z1] sin amontonarse; siempre salen igual */
  salpicar(n: number, [x0, x1, z0, z1]: [number, number, number, number], fn: (x: number, z: number, azar: number, k: number) => void, semilla = 7) {
    const r = rng(semilla), ya: [number, number][] = [], sep = 0.55 * Math.sqrt(((x1 - x0) * (z1 - z0)) / n);
    for (let k = 0, i = 0; k < n && i < n * 12; i++) {
      const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0);
      if (ya.some(([a, b]) => Math.hypot(a - x, b - z) < sep)) continue;
      ya.push([x, z]); fn(x, z, r(), k++);
    }
  }
  /** jardín o prado: matas, flores y piedras */
  prado(area: [number, number, number, number], n = 60, y = 0, semilla = 11) {
    this.salpicar(n, area, (x, z, a, k) => { if (k % 9 === 8) this.roca(x, y, z, 0.25 + a * 0.3); else this.mata(x, y, z, 0.24 + a * 0.24, k % 3 === 0 ? FLORES[k % 4] : null); }, semilla);
  }

  // ── fondos ──
  /** el fondo entero en capas alrededor de un punto: seto o matas, árboles y casas, colinas y, detrás, montes */
  horizonte({ cx = 0, cz = 0, r = 60, y = 0, tipo = "campo", desde = 0, hasta = Math.PI * 2, semilla = 3 }:
    { cx?: number; cz?: number; r?: number; y?: number; tipo?: "campo" | "montes" | "ciudad" | "bosque" | "desierto"; desde?: number; hasta?: number; semilla?: number } = {}) {
    const az = rng(semilla), en = (a: number, d: number): [number, number] => [cx + d * Math.cos(a), cz + d * Math.sin(a)], arco = hasta - desde;
    const lejos = new Batch(); // aparte: las colinas no dan sombra sobre la escena
    const arido = tipo === "desierto";
    const loma = (a: number, d: number, ancho: number, alto: number, c: Color) => { const [x, z] = en(a, d); if (this.tapa(x, y, z, ancho, alto)) return; lejos.add(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(ancho, alto, ancho * 0.6).rotateY(-a + Math.PI / 2), color(c), new THREE.Matrix4().makeTranslation(x, y - 0.4, z)); };
    const paso = (d: number, cada: number, fn: (a: number, k: number) => void) => { const n = Math.max(1, Math.round((arco * d) / cada)); for (let k = 0; k < n; k++) fn(desde + ((k + 0.5 + (az() - 0.5) * 0.5) * arco) / n, k); };
    paso(r * 1.75, r * 0.6, (a, k) => {
      if (tipo === "montes" || arido) { const [x, z] = en(a, r * 1.75), h = r * (0.42 + az() * 0.3), c = arido ? "#b8764a" : "#6f7f8f"; if (this.tapa(x, y, z, r * 0.42, h)) return; lejos.add(new THREE.ConeGeometry(r * 0.42, h, 7).rotateY(k), color(c), new THREE.Matrix4().makeTranslation(x, y + h / 2 - 1, z));
        if (!arido) lejos.add(new THREE.ConeGeometry(r * 0.137, h * 0.32, 7).rotateY(k), color("#e6dcc6"), new THREE.Matrix4().makeTranslation(x, y + h * 0.845 - 1, z)); }
      else loma(a, r * 1.75, r * (0.42 + az() * 0.12), r * (0.2 + az() * 0.1), k % 2 ? "#6f9f78" : "#7aa884");
    });
    paso(r * 1.35, r * 0.45, (a, k) => loma(a, r * 1.35, r * (0.3 + az() * 0.1), r * (0.09 + az() * 0.07), arido ? (k % 2 ? "#cf9a5c" : "#c48a50") : k % 2 ? "#5f9f4c" : "#6bab50"));
    if (tipo === "ciudad") paso(r, 10.5, (a, k) => { const [x, z] = en(a, r); const t = Math.round((-a - Math.PI / 2) / (Math.PI / 2)) * (Math.PI / 2); house(lejos, x, z, t, 9.5, 8, 7.5 + (k % 3) * 1.8, k, y); });
    else if (!arido) {
      paso(r * 1.05, 15, (a, k) => { if (k % 3) return; const [x, z] = en(a, r * 1.05); house(lejos, x, z, Math.round((-a - Math.PI / 2) / (Math.PI / 2)) * (Math.PI / 2), 7.5, 6.5, 4.6, k, y); });
      paso(r * 0.88, tipo === "bosque" ? 3.6 : 7, (a, k) => { const [x, z] = en(a, r * (0.8 + az() * 0.18)); prop(lejos, this.kit, ["tree_oak", "tree_fat", "tree_cone", "tree_detailed"][(k + (tipo === "bosque" ? 2 : 0)) % 4], x, y, z, 6 + az() * 3.5, a); });
      paso(r * 0.62, 6, (a, k) => { const [x, z] = en(a, r * (0.56 + az() * 0.1)); prop(lejos, this.kit, k % 3 ? "plant_bushLarge" : "tree_oak", x, y, z, k % 3 ? 1.5 + az() : 5.5 + az() * 2, a); });
    } else paso(r * 0.7, 9, (a, k) => { const [x, z] = en(a, r * (0.5 + az() * 0.3)); this.roca(x, y, z, 0.8 + az() * 1.6, k % 2 ? "#b88658" : "#a5764c"); });
    lejos.build(this.root, false);
  }
  /** un interior: suelo de tablas, paredes con zócalo y moldura, vigas y ventanas. La pared que queda entre una cámara
   *  y su sujeto se quita sola. En la escena, `cielo = false` solo si no se ve nada fuera. */
  sala({ x0, x1, z0, z1, h = 3.4, y = 0, pared = "#c9a271", zocalo = "#7a5038", suelo = "tabla", ventanas = true, vigas = true, techo = "#a8845a" }:
    { x0: number; x1: number; z0: number; z1: number; h?: number; y?: number; pared?: Color; zocalo?: Color; suelo?: "tabla" | "piedra"; ventanas?: boolean; vigas?: boolean; techo?: Color | null }) {
    this.b.add(quad(V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0), (x1 - x0) / 2, (z1 - z0) / 2), suelo === "tabla" ? tabla() : piedra());
    const muro = (cx: number, cz: number, w: number, yaw: number) => {
      const across = Math.abs(Math.sin(yaw)) > 0.5, n = Math.max(1, Math.round(w / 2.4)), p = w / n;
      for (let k = 0; k < n; k++) {
        const u = -w / 2 + (k + 0.5) * p, x = cx + (across ? 0 : u), z = cz + (across ? u : 0);
        this.pieza(x, y, z, yaw, across ? 0.12 : p / 2 - 0.05, h, (pon) => {
          pon(caja(-p / 2, 0, -0.2, p / 2, h, 0), color(pared));
          pon(caja(-p / 2, 0, 0, p / 2, 0.95, 0.035), color(zocalo)); pon(caja(-p / 2, 0.95, 0, p / 2, 1.03, 0.075), color(MADERA2)); pon(caja(-p / 2, 0, 0, p / 2, 0.16, 0.07), color(MADERA2)); pon(caja(-p / 2, h - 0.14, 0, p / 2, h, 0.09), color(MADERA2));
          for (const s of [-1, 1]) pon(caja(s * p * 0.25 - p * 0.19, 0.26, 0.035, s * p * 0.25 + p * 0.19, 0.84, 0.055), color(pared));
          pon(caja(-p / 2 - 0.05, 0, 0, -p / 2 + 0.05, h, 0.06), color(MADERA2));
          if (ventanas && k % 2 === 0 && h > 2.6) {
            const a = 0.48, y0 = 1.3, y1 = Math.min(h - 0.4, 2.65);
            pon(caja(-a, y0, 0, a, y1, 0.02), color("#7fb2dc"));
            for (const [q, v, e, f] of [[-a - 0.08, y0, -a, y1], [a, y0, a + 0.08, y1], [-a - 0.08, y1, a + 0.08, y1 + 0.09], [-0.025, y0, 0.025, y1], [-a, (y0 + y1) / 2 - 0.025, a, (y0 + y1) / 2 + 0.025]]) pon(caja(q, v, 0, e, f, 0.06), color("#e3c795"));
            pon(caja(-a - 0.14, y0 - 0.09, 0, a + 0.14, y0, 0.17), color("#e3c795"));
            for (const s of [-1, 1]) for (let j = 0; j < 3; j++) pon(cil(0.055, 0.045, y0 - 0.25, y1 - y0 + 0.3, 8).translate(s * (a + 0.03 + j * 0.085), 0, 0.1), color("#a8443c"));
            pon(new THREE.CylinderGeometry(0.025, 0.025, 2 * a + 0.7, 8).rotateZ(Math.PI / 2).translate(0, y1 + 0.08, 0.1), color(COBRE));
          }
        });
      }
    };
    muro((x0 + x1) / 2, z0, x1 - x0, 0); muro((x0 + x1) / 2, z1, x1 - x0, Math.PI); muro(x0, (z0 + z1) / 2, z1 - z0, Math.PI / 2); muro(x1, (z0 + z1) / 2, z1 - z0, -Math.PI / 2);
    // el techo va aparte y sin sombra: la luz de la escena entra igual
    if (techo && !this.tapa((x0 + x1) / 2, y + h, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2, 0.05)) { const c = new Batch(); c.add(caja(x0, y + h, z0, x1, y + h + 0.05, z1), color(techo)); c.build(this.root, false); }
    if (vigas) for (let z = z0 + 0.8; z < z1; z += 1.5) if (!this.tapa((x0 + x1) / 2, y + h - 0.28, z, 0.15, 0.28)) this.b.add(caja(x0, y + h - 0.28, z - 0.12, x1, y + h, z + 0.12, 2), viga());
  }
}
