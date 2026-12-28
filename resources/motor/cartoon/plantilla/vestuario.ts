// TRAMA: ropa con detalle para cualquier personaje. Cada función devuelve parte de un Outfit:
//   const DOCTOR: Outfit = { pants: "#3a3346", boots: "#2b2230", hat: "hair", hair: "#2a1d14", ...traje("#34427a", { chaleco: "#a8443c", corbata: "#e0b050" }), ...gafas() };
// `ropa` se dibuja dentro del torso (se mueve con él y va debajo de la mano que lleva algo).
import { INK, Outfit, Pen, Torso, shade } from "./toon";

type P2 = [number, number];
/** x en medios anchos del torso (−1…1) e y de 0 (barbilla) a 1 (bajo del torso) */
const ejes = (g: Torso) => (x: number, y: number): P2 => [g.cx + (x + (g.side ? 0.55 : 0.05 * g.facing)) * g.a, g.y0 + y * (g.y1 - g.y0)];
const botones = (p: Pen, g: Torso, at: (x: number, y: number) => P2, x: number, ys: number[], c: string) => { for (const y of ys) { const [a, b] = at(x, y); p.dot(a, b, 3 * g.u, INK); p.dot(a, b, 2.1 * g.u, c); } };
const bolsillo = (p: Pen, g: Torso, at: (x: number, y: number) => P2, x: number, y: number, c: string, w = 0.34, h = 0.17) => {
  p.poly([at(x - w / 2, y), at(x + w / 2, y), at(x + w / 2, y + h * 0.75), at(x, y + h), at(x - w / 2, y + h * 0.75)], c, 1.5 * g.u);
  p.poly([at(x - w / 2 - 0.03, y - 0.02), at(x + w / 2 + 0.03, y - 0.02), at(x + w / 2 + 0.03, y + 0.045), at(x - w / 2 - 0.03, y + 0.045)], shade(c, 0.85), 1.5 * g.u);
};

/** traje: camisa, solapas, corbata o pajarita, chaleco, bolsillos y pañuelo */
export const traje = (chaqueta: string, o: { camisa?: string; corbata?: string; pajarita?: boolean; chaleco?: string; panuelo?: string; botones?: string } = {}): Pick<Outfit, "jacket" | "ropa"> => ({
  jacket: chaqueta,
  ropa: (p, g) => {
    const at = ejes(g), w = 1.5 * g.u, solapa = shade(chaqueta, 0.8), camisa = o.camisa ?? "#efe2c6", corbata = o.corbata ?? "#a8443c", bajo = o.chaleco ? 0.98 : 0.56;
    p.poly([at(-0.42, -0.25), at(0.42, -0.25), at(0.36, 0.1), at(0, bajo), at(-0.36, 0.1)], camisa, w);
    if (o.chaleco) { p.poly([at(-0.4, 0.14), at(0, 0.42), at(0.4, 0.14), at(0.3, 0.8), at(0.12, 1.02), at(-0.12, 1.02), at(-0.3, 0.8)], o.chaleco, w); botones(p, g, at, 0, [0.52, 0.66, 0.8], o.botones ?? "#e0b050"); }
    if (o.pajarita) { p.poly([at(0, 0.09), at(-0.26, 0.01), at(-0.26, 0.18)], corbata, w); p.poly([at(0, 0.09), at(0.26, 0.01), at(0.26, 0.18)], corbata, w); p.ell(...at(0, 0.095), 3.4 * g.u, 3.4 * g.u, corbata, w); }
    else { p.poly([at(-0.1, 0.13), at(0.1, 0.13), at(0.14, 0.4), at(0, o.chaleco ? 0.46 : 0.54), at(-0.14, 0.4)], corbata, w); p.poly([at(-0.13, 0.02), at(0.13, 0.02), at(0.08, 0.14), at(-0.08, 0.14)], shade(corbata, 0.85), w); }
    for (const s of [-1, 1]) p.poly([at(s * 0.4, -0.25), at(s * 0.82, 0.12), at(s * 0.66, 0.24), at(s * 0.74, 0.3), at(s * 0.06, bajo), at(s * 0.3, 0.12)], solapa, w);
    if (!o.chaleco) botones(p, g, at, 0.02, [0.66, 0.8], o.botones ?? shade(chaqueta, 0.55));
    for (const s of g.side ? [-0.7] : [-0.62, 0.62]) bolsillo(p, g, at, s, 0.7, chaqueta);
    if (!g.side) p.poly([at(0.5, 0.36), at(0.56, 0.27), at(0.64, 0.33), at(0.7, 0.27), at(0.76, 0.37)], o.panuelo ?? camisa, 1.2 * g.u);
  },
});
/** delantal con peto, tirantes y bolsillo, sobre la camisa */
export const delantal = (camisa: string, tela = "#e3cfa6"): Pick<Outfit, "jacket" | "ropa"> => ({
  jacket: camisa,
  ropa: (p, g) => {
    const at = ejes(g), w = 1.5 * g.u;
    for (const s of [-1, 1]) { p.poly([at(s * 0.08, -0.05), at(s * 0.48, -0.02), at(s * 0.36, 0.16)], shade(camisa, 1.12), w); p.band([at(s * 0.5, -0.1), at(s * 0.42, 0.3)], tela, 5 * g.u, w); }
    p.poly([at(-0.5, 0.26), at(0.5, 0.26), at(0.56, 0.55), at(1.1, 0.6), at(0.9, 1.1), at(-0.9, 1.1), at(-1.1, 0.6), at(-0.56, 0.55)], tela, w);
    p.stroke([at(-1.1, 0.58), at(1.1, 0.58)], 1.5 * g.u); bolsillo(p, g, at, 0, 0.7, shade(tela, 0.92), 0.7, 0.2);
  },
});
/** peto de trabajo con hebillas, bolsillo y herramienta */
export const overol = (camisa: string, tela = "#3f5f8f"): Pick<Outfit, "jacket" | "ropa"> => ({
  jacket: camisa,
  ropa: (p, g) => {
    const at = ejes(g), w = 1.5 * g.u;
    for (const s of [-1, 1]) p.poly([at(s * 0.04, 0), at(s * 0.46, -0.05), at(s * 0.32, 0.15)], shade(camisa, 1.12), w);
    p.poly([at(-0.52, 0.32), at(0.52, 0.32), at(0.6, 0.6), at(1.2, 0.68), at(1.2, 1.2), at(-1.2, 1.2), at(-1.2, 0.68), at(-0.6, 0.6)], tela, w);
    for (const s of [-1, 1]) { p.band([at(s * 0.62, -0.1), at(s * 0.42, 0.4)], tela, 6 * g.u, w); p.ell(...at(s * 0.42, 0.4), 3.6 * g.u, 3.6 * g.u, "#e0b050", w); }
    p.band([at(0.14, 0.34), at(0.14, 0.52)], "#c9775a", 2.6 * g.u, 1.2 * g.u); bolsillo(p, g, at, 0, 0.48, shade(tela, 0.88), 0.56, 0.2); p.stroke([at(0, 0.76), at(0, 1.1)], 1.2 * g.u);
  },
});
/** uniforme: cuello alto, doble fila de botones, cinturón, galones y medalla */
export const uniforme = (chaqueta: string, oro = "#e0b050", medalla = true): Pick<Outfit, "jacket" | "ropa"> => ({
  jacket: chaqueta,
  ropa: (p, g) => {
    const at = ejes(g), w = 1.5 * g.u;
    p.poly([at(-0.5, -0.1), at(0.5, -0.1), at(0.44, 0.08), at(-0.44, 0.08)], shade(chaqueta, 0.72), w); p.stroke([at(0, 0.08), at(0, 0.68)], 1.2 * g.u);
    for (const y of [0.2, 0.36, 0.52]) { p.stroke([at(-0.3, y), at(0.3, y)], 1.6 * g.u, oro); botones(p, g, at, -0.32, [y], oro); botones(p, g, at, 0.32, [y], oro); }
    p.band([at(-1.2, 0.76), at(1.2, 0.76)], "#5a3b2a", 8 * g.u, w); p.poly([at(-0.14, 0.7), at(0.14, 0.7), at(0.14, 0.82), at(-0.14, 0.82)], oro, w);
    if (medalla) { p.band([at(0.64, 0.24), at(0.64, 0.38)], "#a8443c", 5 * g.u, 1.2 * g.u); p.ell(...at(0.64, 0.45), 4.6 * g.u, 4.6 * g.u, oro, w); }
  },
});
/** bata abierta (laboratorio, médico, pintor) sobre camisa y corbata, con lápices en el bolsillo */
export const bata = (tela = "#e6dcc2", dentro = "#4f7f8f", corbata = "#a8443c"): Pick<Outfit, "jacket" | "ropa"> => {
  const t = traje(tela, { camisa: dentro, corbata });
  return { jacket: tela, ropa: (p, g) => { t.ropa!(p, g); if (g.side) return; const at = ejes(g); for (const [x, c] of [[0.54, "#a8443c"], [0.64, "#34527f"]] as const) p.band([at(x, 0.27), at(x, 0.42)], c, 2.6 * g.u, 1.1 * g.u); bolsillo(p, g, at, 0.6, 0.38, tela, 0.36, 0.16); } };
};
/** jersey o camisa con dibujo: rayas, cuadros o lunares, y cuello */
export const estampado = (base: string, otro: string, tipo: "rayas" | "cuadros" | "lunares" = "rayas"): Pick<Outfit, "jacket" | "ropa"> => ({
  jacket: base,
  ropa: (p, g) => {
    const at = ejes(g);
    if (tipo !== "lunares") for (let y = 0.2; y < 1.1; y += 0.2) p.stroke([at(-1.8, y), at(-0.6, y + 0.03), at(0.6, y + 0.03), at(1.4, y)], (tipo === "rayas" ? 8 : 4) * g.u, otro);
    if (tipo === "cuadros") for (let x = -1.6; x < 1.4; x += 0.4) p.stroke([at(x, -0.1), at(x, 1.1)], 4 * g.u, otro);
    if (tipo === "lunares") for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) p.dot(...at(-1.5 + i * 0.45 + (j % 2) * 0.22, 0.2 + j * 0.19), 3.4 * g.u, otro);
    for (const s of [-1, 1]) p.poly([at(0, 0.02), at(s * 0.5, -0.08), at(s * 0.36, 0.17)], shade(base, 1.14), 1.5 * g.u);
  },
});
/** abrigo cruzado con bufanda (frío, viaje, calle) */
export const abrigo = (tela: string, bufanda = "#a8443c"): Pick<Outfit, "jacket" | "ropa"> => ({
  jacket: tela,
  ropa: (p, g) => {
    const at = ejes(g), w = 1.5 * g.u;
    p.stroke([at(0.12, 0.1), at(0.12, 1.1)], w); botones(p, g, at, -0.1, [0.42, 0.6, 0.78], "#e0b050"); botones(p, g, at, 0.34, [0.42, 0.6, 0.78], "#e0b050");
    for (const s of g.side ? [-0.8] : [-0.68, 0.72]) bolsillo(p, g, at, s, 0.68, shade(tela, 0.92));
    p.poly([at(0.08, 0.1), at(0.42, 0.1), at(0.5, 0.56), at(0.16, 0.58)], bufanda, w); for (const y of [0.42, 0.49]) p.stroke([at(0.15, y), at(0.47, y - 0.015)], 1.8 * g.u, shade(bufanda, 1.35));
    p.poly([at(-0.8, -0.12), at(0.8, -0.12), at(0.72, 0.12), at(0, 0.2), at(-0.72, 0.12)], bufanda, w);
  },
});
/** gafas redondas; `otro` es lo que ya dibujaras en la cabeza */
export const gafas = (montura = INK, otro?: Outfit["sombrero"]): Pick<Outfit, "sombrero"> => ({
  sombrero: (p, g) => {
    otro?.(p, g);
    const y = g.hc + 1 * g.u;
    for (const x of g.side ? [g.cx + 24 * g.u] : [g.cx - 17 * g.u, g.cx + 17 * g.u]) p.ell(x, y, 13 * g.u, 13 * g.u, "rgba(226,240,250,0.55)", 2.6 * g.u);
    p.stroke(g.side ? [[g.cx + 11 * g.u, y], [g.cx - 22 * g.u, y - 3 * g.u]] : [[g.cx - 4 * g.u, y - 1 * g.u], [g.cx + 4 * g.u, y - 1 * g.u]], 2.6 * g.u, montura);
  },
});
