// TRAMA · ejemplo de escena NUEVA para el estilo Cartoon 3D: la Plaza de los Milagros de Pisa.
// Todo con las herramientas del look de la plantilla: materiales a dos tonos (lam), texturas pintadas en Canvas2D con
// las juntas pintadas como tintes oscuros (ctex / stoneHD / grassHD / cobbleHD), casas y props Kenney con el recorte de
// líneas de visión (house / prop + usarRayos), personas dibujadas con Pen (person, trajes nuevos con `sombrero`),
// sombras de contacto (blob) y parpadeos (lidAt). La tinta, la lente y el grade los pone el post sin tocar nada.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Decorado } from "./decorado";
import { delantal, estampado, overol } from "./vestuario";
import { Batch, V, lam, prop, house, boxGeo, usarRayos } from "./build";
import { ctex, grassHD, cobbleHD, stoneHD, roofHD } from "./paint";
import { Stage, empezarReparto, person, blob, lidAt, hh } from "./cast";
import type { Who } from "./cast";
import { Outfit, Expr, FrontOpts } from "./toon";
import type { Escena, Contexto } from "./escenario";
import { PISOS, torreAt, OBREROS, TURISTAS } from "./story";
import { seg } from "./palabras";

const RADIO = 7.7, CAMPANARIO = 5.4;
const MARMOL = "#d6b98a", MARMOL_SOMBRA = "#b8996c", ARCO = "#3f3a78", ARCO_FONDO = "#2f2b5e";

/** la piel de un piso de arcadas: mármol con bandas, columnas y arcos que se leen como huecos (pintado, no geometría) */
const arcadas = (clave: string, ciegas: boolean) => ctex(clave, 2048, 1024, (g, r) => {
  g.fillStyle = MARMOL; g.fillRect(0, 0, 2048, 1024);
  for (let y = 0; y < 1024; y += 64) { g.fillStyle = y % 128 ? "rgba(140,120,96,0.07)" : "rgba(255,255,255,0.05)"; g.fillRect(0, y, 2048, 30); }
  const n = 10, w = 2048 / n;
  for (let i = 0; i < n; i++) {
    const x0 = i * w + w * 0.18, x1 = (i + 1) * w - w * 0.18, top = ciegas ? 300 : 230, base = ciegas ? 960 : 980;
    g.fillStyle = ciegas ? MARMOL_SOMBRA : ARCO;
    g.beginPath(); g.moveTo(x0, base); g.lineTo(x0, top + (x1 - x0) / 2); g.arc((x0 + x1) / 2, top + (x1 - x0) / 2, (x1 - x0) / 2, Math.PI, 0); g.lineTo(x1, base); g.closePath(); g.fill();
    if (!ciegas) { g.fillStyle = ARCO_FONDO; g.fillRect(x0 + 18, top + (x1 - x0) / 2 + 40, x1 - x0 - 36, base - top - (x1 - x0) / 2 - 40); }
    // junta de la dovela y el capitel: tintes oscuros pintados (la tinta del mundo no dibuja juntas)
    g.strokeStyle = "rgba(90,74,60,0.35)"; g.lineWidth = 10;
    g.beginPath(); g.arc((x0 + x1) / 2, top + (x1 - x0) / 2, (x1 - x0) / 2 + 22, Math.PI, 0); g.stroke();
    g.fillStyle = "rgba(90,74,60,0.25)"; g.fillRect(x0 - 26, top + (x1 - x0) / 2 - 6, 26, 26); g.fillRect(x1, top + (x1 - x0) / 2 - 6, 26, 26);
  }
  for (let k = 0; k < 1400; k++) { g.fillStyle = `rgba(120,100,80,${0.03 + r() * 0.05})`; g.fillRect(r() * 2048, r() * 1024, 3 + r() * 10, 2 + r() * 4); }
});

/** un cilindro con la piel repetida `veces` alrededor (uv escalada) */
const cilindro = (r: number, h: number, veces: number) => {
  const g = new THREE.CylinderGeometry(r, r, h, 64, 1, true).translate(0, h / 2, 0);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * veces);
  return g;
};
const anillo = (r: number, h: number, y: number) => new THREE.CylinderGeometry(r, r, h, 64).translate(0, y + h / 2, 0);
/** la galería: n columnas sueltas alrededor (relieve de verdad: la tinta del mundo dibuja sus siluetas y el salto al muro) */
const columnas = (n: number, radio: number, h: number, grosor: number) => mergeGeometries(Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  return new THREE.CylinderGeometry(grosor, grosor * 1.08, h, 12).translate(Math.cos(a) * radio, h / 2 + 0.35, Math.sin(a) * radio);
}), false);
/** suelo plano con la textura en baldosas de `m` metros */
const suelo = (x0: number, x1: number, z0: number, z1: number, y: number, m: number) => {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (x1 - x0)) / m, (uv.getY(i) * (z1 - z0)) / m);
  return g;
};

// ---------------- gente: trajes nuevos con la misma tinta ----------------
/** boina de obrero medieval: un óvalo de fieltro con su sombra y tinta, que gira con la cabeza */
const boina = (col: string): Outfit["sombrero"] => (p, g) => {
  const [x, y] = g.R([[g.cx + (g.side ? 6 * g.u : 0), g.crown + 0.1 * g.HH]])[0];
  p.ell(x, y, 0.47 * g.W, 0.17 * g.HH, col, g.ow);
  p.ell(x - 0.12 * g.W, y - 0.03 * g.HH, 0.2 * g.W, 0.06 * g.HH, "rgba(255,255,255,0.18)", 0);
  p.dot(x, y - 0.17 * g.HH, 2.6 * g.u, col);
};
/** gorra de turista con visera, del color que se le dé */
const gorraTurista = (col: string): Outfit["sombrero"] => (p, g) => {
  const [x, y] = g.R([[g.cx, g.crown + 0.18 * g.HH]])[0];
  p.ell(x, y, 0.46 * g.W, 0.22 * g.HH, col, g.ow, 180, 360);
  p.poly([[x - 0.05 * g.W, y], [x + 0.62 * g.W, y + 0.02 * g.HH], [x + 0.6 * g.W, y + 0.07 * g.HH], [x - 0.05 * g.W, y + 0.06 * g.HH]], col, g.ow * 0.8);
};
const OBRERO: Outfit[] = [
  { ...delantal("#a0673a", "#b89468"), pants: "#5b4a3e", boots: "#4a3020", hat: null, sombrero: boina("#7a2f2f") },
  { ...overol("#b88a52", "#5f6f42"), pants: "#4f4436", boots: "#4a3020", hat: null, sombrero: boina("#3f4f7a"), moustache: "#4a3020", build: "stout" },
  { ...estampado("#b88a52", "#7a4f33", "rayas"), pants: "#5b4a3e", boots: "#4a3020", hat: "hair", hair: "#3a2416" },
];
const TURISTA: Outfit[] = [
  { ...estampado("#e2574c", "#e8cfa0", "rayas"), pants: "#3b5b9a", boots: "#f4f1ea", hat: null, sombrero: gorraTurista("#2f6fd6") },
  { jacket: "#3fa37a", pants: "#2f3a52", boots: "#5a3b2a", hat: "hair", hair: "#2a1d14", dress: "#3fa37a" },
  { ...overol("#e0a03a", "#7a5a9a"), pants: "#7a5a9a", boots: "#f4f1ea", hat: "cap", cap: "#c0353a", build: "kid" },
];
const quien = (i: number, o: Outfit, clave: string): Who => ({ i, o, okey: clave });

// ---------------- la escena ----------------
class Pisa implements Escena {
  private torre = new THREE.Group();
  private pisos: THREE.Group[] = [];

  construir({ root, kit, rayos }: { root: THREE.Group; kit: Record<string, THREE.Object3D>; rayos: any[] }) {
    usarRayos(rayos);
    const b = new Batch();
    b.add(suelo(-600, 600, -600, 600, -0.02, 2), lam("pasto", () => ({ map: grassHD() })));
    b.add(suelo(-14, 30, 10, 120, 0.0, 2), lam("adoquin", () => ({ map: cobbleHD() })));
    b.add(anillo(RADIO + 3.2, 0.25, -0.05), lam("zocalo", () => ({ map: stoneHD("zocaloPisa", ["#e4dccb", "#dcd2bf", "#ebe3d4", "#d3c8b4"], "#a99c88") })));
    // la catedral detrás: un volumen de mármol con su tejado (no compite con la torre)
    // franjas de mármol blanco y gris de la catedral de Pisa, con una fila de arcos ciegos (pintado)
    const marmol = lam("marmolCat", () => ({ map: ctex("franjasCat", 1024, 1024, (g, r) => {
      for (let y = 0; y < 1024; y += 64) { g.fillStyle = (y / 64) % 2 ? "#a7adbd" : "#ece5d4"; g.fillRect(0, y, 1024, 64); }
      for (let i = 0; i < 4; i++) { g.fillStyle = "rgba(76,70,104,0.55)"; const x = 40 + i * 256; g.beginPath(); g.moveTo(x, 900); g.lineTo(x, 640); g.arc(x + 88, 640, 88, Math.PI, 0); g.lineTo(x + 176, 900); g.closePath(); g.fill(); }
      for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(110,96,80,${0.03 + r() * 0.05})`; g.fillRect(r() * 1024, r() * 1024, 4 + r() * 10, 2 + r() * 3); }
    }) }));
    b.add(boxGeo(V(-70, 0, -40), V(-26, 24, -12), 2), marmol);
    b.add(boxGeo(V(-60, 24, -36), V(-36, 32, -16), 2), marmol);
    const teja = lam("tejaCat", () => ({ map: roofHD("#b5603e") }));
    b.add(new THREE.CylinderGeometry(0, 15, 6, 4).rotateY(Math.PI / 4).translate(-48, 35, -26), teja);
    // el pueblo al fondo y a los lados (house() deja fuera lo que tape una cámara)
    for (let k = 0; k < 9; k++) house(b, -64 + k * 16, -95, 0, 13, 10, 8 + (k % 3) * 1.4, k);
    for (let k = 0; k < 5; k++) house(b, 62, -40 + k * 22, -Math.PI / 2, 14, 10, 8.4 + (k % 2) * 1.4, k + 2);
    for (let k = 0; k < 5; k++) house(b, -82, 20 + k * 22, Math.PI / 2, 14, 10, 7 + (k % 3) * 1.4, k + 4);
    // árboles, farolas y puestos de recuerdos (Kenney CC0, recoloreados por build.ts)
    for (const [x, z, h] of [[34, -20, 9], [40, 6, 8], [-30, 30, 9.5], [-38, 52, 8], [42, 44, 9], [24, 90, 8], [-24, 96, 9]]) prop(b, kit, "tree_oak", x, 0, z, h, x);
    for (const z of [30, 44, 58]) { prop(b, kit, "lantern", -12, 0, z, 3.6); prop(b, kit, "lantern", 28, 0, z, 3.6); }
    prop(b, kit, "stall-green", -18, 0, 64, 2.8, 0.6); prop(b, kit, "stall-red", 32, 0, 50, 2.8, -0.7);
    // «Escenas ricas»: la obra alrededor de los obreros, el prado y las colinas toscanas detrás del pueblo
    const d = new Decorado(b, root, kit, rayos);
    d.horizonte({ cx: 0, cz: 0, r: 120, tipo: "campo" });
    d.monton(15.6, 0, 22.4, 1.3); d.monton(7.2, 0, 24.6, 1.1, 1.2); d.monton(17.6, 0, 27.2, 1.1, 2); d.escalera(9.8, 0, 21.6, 3.4, 0.2);
    // detrás de los obreros sentados (toma 2): lo que se pone aquí se mira desde su encuadre, no al azar
    d.monton(9.4, 0, 20.6, 1.5, 0.9); d.mesa(11.6, 0, 20.2, 2, 0.5); d.escalera(7.6, 0, 20.4, 3.6, 0.5); d.barril(12.9, 0, 21.4, 1.3); d.barril(8.3, 0, 22.4, 1.2);
    d.salpicar(34, [4, 21, 17, 33], (x, z, a) => d.roca(x, 0, z, 0.12 + a * 0.26, "#d3bf9e"), 3);
    d.guirnalda([-12, 4.4, 58], [28, 4.4, 58], 1.4); d.valla(-26, 16, -26, 60, "campo");
    b.build(root);

    // la torre: un grupo por piso encadenado, para inclinarla entera y echar atrás cada piso nuevo (la curva)
    const piel = lam("arcadas", () => ({ map: arcadas("arcadasPisa", false) }));
    const base = lam("arcadasCiegas", () => ({ map: arcadas("arcadasCiegasPisa", true) }));
    const cornisa = lam("cornisa", () => ({ color: "#e6cfa2" }));
    const sombra = lam("sombraInterior", () => ({ color: ARCO_FONDO }));
    let padre: THREE.Object3D = this.torre;
    PISOS.forEach((h, k) => {
      const g = new THREE.Group();
      const r = k === PISOS.length - 1 ? CAMPANARIO : RADIO;
      const cuerpo = new THREE.Mesh(cilindro(r, h, 2), k === 0 ? base : piel);
      const nucleo = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.82, r * 0.82, h, 48).translate(0, h / 2, 0), sombra);
      const arcadas = k > 0 && k < PISOS.length - 1;
      // piso de arcadas: muro con los arcos en sombra, columnas delante a 1,3 m y una cornisa que vuela sobre ellas
      const anilloArriba = new THREE.Mesh(anillo(r + (arcadas ? 1.75 : 0.6), 0.75, h - 0.4), cornisa);
      const suelo2 = new THREE.Mesh(anillo(r + (arcadas ? 1.6 : 0.5), 0.35, 0), cornisa);
      const partes = [cuerpo, nucleo, anilloArriba, suelo2];
      if (arcadas) partes.push(new THREE.Mesh(columnas(20, r + 1.3, h - 1.15, 0.3), cornisa));
      else if (k === 0) partes.push(new THREE.Mesh(columnas(15, r + 0.35, h - 1.4, 0.42), cornisa));
      for (const m of partes) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
      if (k === PISOS.length - 1) { const tapa = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r + 0.4, 1.4, 48).translate(0, h + 0.7, 0), cornisa); tapa.castShadow = true; g.add(tapa); }
      g.position.y = k === 0 ? 0 : PISOS[k - 1];
      padre.add(g); padre = g;
      this.pisos.push(g);
    });
    root.add(this.torre);
  }

  animar({ id, t }: Contexto) {
    const s = torreAt(id, t), rad = Math.PI / 180;
    this.torre.rotation.z = -s.inclinacion * rad; // cae hacia +x (a la derecha desde la plaza)
    this.pisos.forEach((g, k) => {
      const crece = clamp(s.pisos - k);
      g.visible = crece > 0.001;
      g.scale.y = k === 0 ? 1 : Math.max(0.001, crece); // el piso que se está construyendo crece en altura
      // los pisos nuevos (del 4.º en adelante) se echan atrás: así se dobla
      g.rotation.z = k >= 3 ? s.correccion * rad : 0;
    });
  }

  reparto({ id, t, light, info }: Contexto): Stage {
    const out: Stage = { places: [], fx: [] };
    empezarReparto(light, info);
    const frente = { side: false, mirror: false };
    const tSusto = seg("inclinarse"), tCien = seg("cien");
    if (id === 1 || id === 3) OBREROS.forEach(([x, y, z], i) => {
      const susto = id === 1 && t > tSusto - 0.07;
      const expr: Expr = id === 3 ? (i === 0 ? "grin" : "smile") : susto ? (i === 1 ? "shock" : "nervous") : i === 2 ? "smile_closed" : "grin";
      const fo: FrontOpts = { mode: "stand", expr, blink: lidAt(t, i, id === 1 ? [tSusto] : []), look: susto ? -1 : 0, wave: id === 3 && i === 0 ? 1 : undefined,
        prop: i === 1 && !susto ? ["hammer", 0.5 + 0.5 * Math.sin(t * 7)] : null };
      out.places.push(person(info, quien(i, OBRERO[i], `obrero${i}`), x, y, z, frente, fo, {}));
      blob(out, x, y, z);
    });
    if (id === 2) OBREROS.forEach(([x, y, z], i) => {
      const expr: Expr = t > tCien ? (["dazed", "neutral", "smile_closed"] as Expr[])[i] : (["neutral", "smile_closed", "neutral"] as Expr[])[i];
      out.places.push(person(info, quien(i, OBRERO[i], `obrero${i}`), x, y, z, frente, { mode: "sit", expr, blink: lidAt(t, i + 5) }, {}));
      blob(out, x, y, z, 1.1);
    });
    if (id === 4) TURISTAS.forEach(([x, y, z], i) => {
      const expr: Expr = t > seg("plátano") - 0.07 ? "laugh" : i === 2 ? "grin" : "smile";
      out.places.push(person(info, quien(i, TURISTA[i], `turista${i}`), x, y, z, frente, { mode: "stand", expr, blink: lidAt(t, i + 9), wave: i < 2 ? 1 : undefined }, {}));
      blob(out, x, y, z);
    });
    // la gente de fondo de la plaza (hormigas a esa distancia, pero dan escala a la torre)
    if (id === 3 || id === 4) for (let i = 0; i < 10; i++) {
      const x = -10 + 30 * hh(i, 4), z = 18 + 30 * hh(i, 5), o = TURISTA[i % 3];
      out.places.push(person(info, quien(20 + i, o, `turista${i % 3}`), x, 0, z, frente, { mode: "stand", expr: "smile", blink: lidAt(t, 20 + i) }, {}));
    }
    return out;
  }
}
const clamp = (x: number) => Math.max(0, Math.min(1, x));
/** una escena nueva por mundo (cada capa de un fundido tiene el suyo) */
export const escena = (): Escena => new Pisa();
