// Where everything goes in each moment, composed for the chosen format: 9:16 is not a crop of 16:9. Pure geometry in
// pixels of the canvas; the page only draws and moves what comes out of here.
import { clipsDe, normal, sobreFondo, BANDA_SUBTITULOS } from './esquema.mjs';

const redondo = (r) => ({ ...r, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });
const caber = (a, w, h) => { const an = Math.min(w, h * a); return { w: an, h: an / a }; };

/** Useful area: text stays clear of the phone's buttons in 9:16 and of the subtitle band when the scene has one. */
export function zonaUtil({ ancho, alto }, { subtitulos = false } = {}) {
  const vertical = alto > ancho;
  const x = Math.round(ancho * (vertical ? 0.07 : 0.05)), y = Math.round(alto * 0.08);
  const fondo = subtitulos ? BANDA_SUBTITULOS[vertical ? 'vertical' : 'horizontal'].y0 - 0.015 : vertical ? 0.86 : 0.92;
  return { x, y, w: ancho - 2 * x, h: Math.round(alto * fondo) - y };
}

/** «Un *mes* entre» → words with their voice: plain or serif. */
export function palabrasDe(t, serifBase = false) {
  const salida = [];
  let serif = false;
  for (const trozo of String(t || '').split(/(\*)/)) {
    if (trozo === '*') { serif = !serif; continue; }
    for (const p of trozo.split(/\s+/).filter(Boolean)) salida.push({ p, serif: serif || serifBase });
  }
  return salida;
}

/** Sentence cut at its files: { textos: [before, between, after], clips: [n…] }. */
export function partirFrase(t) {
  const partes = String(t || '').split(/\[(\d+)\]/);
  return { textos: partes.filter((_, i) => i % 2 === 0).map((s) => s.trim()), clips: partes.filter((_, i) => i % 2).map(Number) };
}

/** Largest boxes for pieces in one row or one column, each with its own shape (and its own share of size). */
export function repartir(aspectos, zona, eje, hueco, pesos = aspectos.map(() => 1), rotulo = 0) {
  const n = aspectos.length;
  if (eje === 'lado-a-lado') {
    const h = Math.min((zona.h - rotulo) / Math.max(...pesos), (zona.w - hueco * (n - 1)) / aspectos.reduce((s, a, i) => s + a * pesos[i], 0));
    const total = aspectos.reduce((s, a, i) => s + a * h * pesos[i], 0) + hueco * (n - 1);
    const alto = h * Math.max(...pesos);
    let x = zona.x + (zona.w - total) / 2;
    const pie = zona.y + rotulo + (zona.h - rotulo - alto) / 2 + alto;
    return aspectos.map((a, i) => { const hh = h * pesos[i]; const r = { x, y: pie - hh, w: a * hh, h: hh }; x += r.w + hueco; return redondo(r); });
  }
  const w = Math.min(zona.w / Math.max(...pesos), (zona.h - hueco * (n - 1) - rotulo * n) / aspectos.reduce((s, a, i) => s + pesos[i] / a, 0));
  const total = aspectos.reduce((s, a, i) => s + (w * pesos[i]) / a, 0) + hueco * (n - 1) + rotulo * n;
  let y = zona.y + (zona.h - total) / 2;
  return aspectos.map((a, i) => { const ww = w * pesos[i]; const r = { x: zona.x + (zona.w - w * Math.max(...pesos)) / 2, y: y + rotulo, w: ww, h: ww / a }; y += rotulo + r.h + hueco; return redondo(r); });
}
const area = (cajas) => cajas.reduce((s, c) => s + c.w * c.h, 0);
export function repartirComparacion(aspectos, zona, eje = 'auto', { hueco = 40, pesos, rotulo = 0 } = {}) {
  const de = (e) => ({ eje: e, cajas: repartir(aspectos, zona, e, hueco, pesos, rotulo) });
  if (eje !== 'auto') return de(eje);
  const fila = de('lado-a-lado'), columna = de('arriba-abajo');
  return area(fila.cajas) >= area(columna.cajas) ? fila : columna;
}

/** Full screen when the crop keeps most of the file; otherwise the biggest window, to one side, with room for text. */
function ventanaPlena(aspecto, L, vertical) {
  const queda = Math.min(aspecto / (L.ancho / L.alto), (L.ancho / L.alto) / aspecto);
  if (queda >= 0.55) return { x: 0, y: 0, w: L.ancho, h: L.alto, pleno: true };
  if (vertical) { const h = Math.min(L.alto * 0.56, (L.ancho / aspecto) * 1.3); return { x: 0, y: L.alto * 0.46 - h / 2, w: L.ancho, h, banda: true }; }
  const w = Math.min(L.ancho * 0.5, L.alto * aspecto * 1.12);
  return { x: L.ancho * 0.66 - w / 2, y: 0, w, h: L.alto, banda: true };
}

const guiasDe = (cajas) => ({ v: cajas.flatMap((c) => [c.x, c.x + c.w]), h: cajas.flatMap((c) => [c.y, c.y + c.h]) });

const CONSTRUIR = {
  frase(m, { L, Z, vertical, u, forma }) {
    const { textos, clips } = partirFrase(m.texto);
    const conSerif = /\*/.test(m.texto);
    const [a, b, c] = [textos[0] || '', textos[1] || '', textos[2] || ''];
    const ultima = textos.reduce((k, t, i) => (t ? i : k), -1);
    const serif = (i) => !conSerif && i === ultima && ultima > 0;
    const tam = u * (vertical ? 0.092 : 0.066);
    const caja = (i, t, r) => (t ? [{ texto: t, serifBase: serif(i), acento: serif(i), tam: serif(i) ? tam * 1.12 : tam, ...r }] : []);
    const g = u * 0.03;
    if (clips.length === 1) {
      const as = forma(clips[0]);
      if (!vertical) {
        const v = caber(as, L.ancho * 0.36, L.alto * (as < 1 ? 0.7 : 0.5));
        const x = L.ancho * (b ? (a ? 0.5 : 0.36) : 0.64) - v.w / 2, y = L.alto * 0.5 - v.h / 2;
        return { piezas: { [clips[0]]: { x, y, ...v } }, textos: [...caja(0, a, { x: Z.x, y, w: x - g - Z.x, h: v.h, al: 'der' }), ...caja(1, b, { x: x + v.w + g, y, w: L.ancho - Z.x - (x + v.w + g), h: v.h, al: 'izq' })] };
      }
      const banda = Z.h * 0.15;
      const v = caber(as, L.ancho * 0.8, Z.h - (a ? banda : 0) - (b ? banda : 0));
      const x = L.ancho - Z.x - v.w, y = Z.y + (a ? banda : 0) + (Z.h - (a ? banda : 0) - (b ? banda : 0) - v.h) / 2;
      return { piezas: { [clips[0]]: { x, y, ...v } }, textos: [...caja(0, a, { x: Z.x, y: Z.y, w: Z.w, h: y - g - Z.y, al: 'izq', v: 'abajo' }), ...caja(1, b, { x, y: y + v.h + g, w: v.w, h: Z.y + Z.h - (y + v.h + g), al: 'izq', v: 'arriba' })] };
    }
    const [f1, f2] = clips, [a1, a2] = clips.map(forma);
    if (!vertical) {
      const largo = (t) => (t ? Math.max(...t.replace(/\*/g, '').split(/\s+/).map((p) => p.length), 3) : 0);
      const pesos = [a, b, c].map((t) => Math.sqrt(largo(t)));
      const max = Z.w * 0.56;
      const h = Math.min(L.alto * 0.72, max / (a1 + a2));
      const w1 = h * a1, w2 = h * a2, resto = Z.w - w1 - w2, suma = pesos.reduce((s, p) => s + p, 0) || 1;
      const [ta, tb, tc] = pesos.map((p) => (resto * p) / suma);
      const y1 = L.alto * 0.5 - h / 2 - L.alto * 0.05, y2 = y1 + L.alto * 0.1; // stepped: they are two moments in time
      const x1 = Z.x + ta, x2 = x1 + w1 + tb;
      return {
        piezas: { [f1]: { x: x1, y: y1, w: w1, h }, [f2]: { x: x2, y: y2, w: w2, h } },
        textos: [...caja(0, a, { x: Z.x, y: y1, w: ta - g, h, al: 'der' }), ...caja(1, b, { x: x1 + w1 + g, y: y1, w: tb - 2 * g, h: h * 1.1, al: 'centro' }), ...caja(2, c, { x: x2 + w2 + g, y: y2, w: tc - g, h, al: 'izq' })]
      };
    }
    if (a1 < 1 && a2 < 1) {
      // Two upright clips step down the diagonal: the first top left, the second bottom right, the words in the gaps.
      const banda = a ? Z.h * 0.12 : 0;
      const h = Math.min((Z.h - banda) * 0.56, (Z.w * 0.53) / Math.max(a1, a2));
      const y1 = Z.y + banda, y2 = Z.y + Z.h - h;
      const w1 = h * a1, w2 = h * a2, x2 = Z.x + Z.w - w2;
      return {
        piezas: { [f1]: { x: Z.x, y: y1, w: w1, h }, [f2]: { x: x2, y: y2, w: w2, h } },
        textos: [...caja(0, a, { x: Z.x, y: Z.y, w: Z.w, h: banda - g, al: 'izq', v: 'abajo' }), ...caja(1, b, { x: Z.x + w1 + g, y: y1, w: Z.w - w1 - g, h: y2 - y1 - g, al: 'izq', v: 'abajo' }), ...caja(2, c, { x: Z.x, y: y1 + h + g, w: x2 - g - Z.x, h: Z.y + Z.h - (y1 + h + g), al: 'izq', v: 'arriba' })]
      };
    }
    const filas = [a, b, c].map((t) => (t ? Z.h * 0.105 : u * 0.02));
    const alto = (Z.h - filas.reduce((s, f) => s + f, 0)) / 2;
    const v1 = caber(a1, Z.w, alto), v2 = caber(a2, Z.w, alto);
    const y1 = Z.y + filas[0], y2 = y1 + v1.h + filas[1];
    return {
      piezas: { [f1]: { x: Z.x, y: y1, ...v1 }, [f2]: { x: Z.x + Z.w - v2.w, y: y2, ...v2 } },
      textos: [...caja(0, a, { x: Z.x, y: Z.y, w: Z.w, h: filas[0] - g, al: 'izq', v: 'abajo' }), ...caja(1, b, { x: Z.x, y: y1 + v1.h, w: Z.w, h: filas[1], al: 'izq' }), ...caja(2, c, { x: Z.x, y: y2 + v2.h + g, w: Z.w, h: filas[2], al: 'izq', v: 'arriba' })]
    };
  },
  pleno(m, { L, Z, vertical, u, forma }) {
    const v = ventanaPlena(forma(m.fuente), L, vertical);
    const textos = [];
    const lado = v.banda && !vertical ? { x: Z.x, w: v.x - Z.x - u * 0.05 } : { x: Z.x, w: Z.w };
    if (m.texto) {
      if (v.banda) textos.push({ texto: m.texto, tam: u * (vertical ? 0.08 : 0.07), al: 'izq', v: vertical ? 'abajo' : 'centro', ...(vertical ? { x: Z.x, y: Z.y, w: Z.w, h: v.y - Z.y - u * 0.04 } : { ...lado, y: Z.y, h: Z.h * (m.golpe ? 0.5 : 1) }) });
      else {
        // The words keep away from what the hand is marking on the clip.
        const abajo = m.marcas.some((k) => !k.palabra && k.zona[1] + k.zona[3] / 2 < 0.5), arriba = m.golpe || (!abajo && m.marcas.some((k) => !k.palabra));
        textos.push({ texto: m.texto, tam: u * (vertical ? 0.112 : 0.062), reparto: true, sobre: true, x: Z.x, w: Z.w, ...(vertical ? { y: Z.y + Z.h * (arriba ? 0 : abajo ? 0.56 : 0.26), h: Z.h * 0.44 } : { y: L.alto * (arriba ? 0.1 : abajo ? 0.76 : 0.58), h: u * 0.14 }) });
      }
    }
    if (m.golpe) textos.push({ texto: m.golpe, golpe: true, tam: u * 0.34, sobre: !v.banda, al: vertical ? 'izq' : v.banda ? 'izq' : 'der', v: 'abajo', ...(v.banda && vertical ? { x: Z.x, y: v.y + v.h + u * 0.04, w: Z.w, h: Z.y + Z.h - (v.y + v.h + u * 0.04), v: 'arriba' } : { ...lado, y: Z.y + Z.h * (v.banda ? 0.5 : 0.62), h: Z.h * (v.banda ? 0.5 : 0.38) }) });
    return { piezas: { [m.fuente]: v }, textos };
  },
  golpe(m, { L, Z, vertical, u, forma }) {
    const piezas = {};
    if (m.fuente) piezas[m.fuente] = { x: 0, y: 0, w: L.ancho, h: L.alto, pleno: true };
    if (m.recorte) { const v = caber(forma(m.recorte), L.ancho * (vertical ? 0.95 : 0.6), L.alto * (vertical ? 0.62 : 0.9)); piezas[m.recorte] = { x: L.ancho * (vertical ? 0.5 : 0.62) - v.w / 2, y: L.alto - v.h, ...v, delante: true, trato: 'color' }; }
    const alto = Z.h * (vertical ? 0.4 : 0.56);
    // The cut-out covers part of the word: that overlap is what puts the person inside the poster.
    const y = m.recorte ? (vertical ? Math.max(Z.y + u * 0.1 - alto * 0.2, piezas[m.recorte].y - alto * 0.46) : Z.y + Z.h * 0.16) : L.alto * 0.5 - alto / 2 - (vertical ? L.alto * 0.03 : 0);
    const menor = u * (vertical ? 0.075 : 0.07), al = vertical || m.recorte ? 'izq' : 'centro';
    return {
      piezas,
      textos: [
        ...(m.antes ? [{ texto: m.antes, tam: menor, sobre: true, al, v: 'abajo', x: Z.x, y: y - u * 0.17, w: Z.w, h: u * 0.15, pegado: 'arriba' }] : []),
        { texto: m.golpe, golpe: true, tam: u * (vertical ? 0.62 : 0.6), sobre: Boolean(m.fuente), al: vertical ? 'izq' : 'centro', v: 'centro', x: Z.x, y, w: Z.w, h: alto },
        ...(m.despues ? [{ texto: m.despues, tam: menor, sobre: true, serifBase: true, al, v: 'arriba', x: Z.x, y: y + alto + u * 0.02, w: Z.w, h: u * 0.15, pegado: 'abajo' }] : [])
      ]
    };
  },
  comparar(m, { L, Z, vertical, u, forma, etiqueta }) {
    const rotulo = u * 0.07;
    const pesos = m.clips.map((c) => (m.gana ? (c === m.gana ? 1 : 0.62) : 1));
    const lateral = m.texto && !vertical;
    const alto = m.texto && vertical ? Z.h * 0.16 : 0;
    const zona = lateral ? { x: Z.x + Z.w * 0.36, y: Z.y, w: Z.w * 0.64, h: Z.h } : { x: Z.x, y: Z.y + alto, w: Z.w, h: Z.h - alto };
    const { eje, cajas } = repartirComparacion(m.clips.map(forma), zona, m.eje, { hueco: u * 0.035, pesos, rotulo });
    return {
      eje,
      piezas: Object.fromEntries(m.clips.map((c, i) => [c, { ...cajas[i], ...(m.gana && c !== m.gana ? { trato: 'gris' } : {}) }])),
      etiquetas: m.clips.map((c, i) => ({ texto: etiqueta(c), x: cajas[i].x, y: cajas[i].y, w: cajas[i].w, tam: u * (vertical ? 0.04 : 0.034), gana: !m.gana || c === m.gana })),
      textos: m.texto ? [{ texto: m.texto, tam: u * (vertical ? 0.09 : 0.084), al: 'izq', ...(lateral ? { x: Z.x, y: Z.y, w: Z.w * 0.33, h: Z.h } : { x: Z.x, y: Z.y, w: Z.w, h: alto, v: 'centro' }) }] : []
    };
  },
  cifra(m, { L, Z, vertical, u, forma }) {
    const n = m.datos.length, gana = m.gana || n;
    const media = m.fuente ? (vertical ? Z.h * 0.36 : Z.w * 0.36) : 0;
    const zona = vertical ? { x: Z.x, y: Z.y + media, w: Z.w, h: Z.h - media } : { x: Z.x, y: Z.y, w: Z.w - media, h: Z.h };
    const bloques = m.datos.map((d, i) => {
      const llena = i + 1 === gana;
      if (vertical) { const h = Math.min(zona.h / n, u * 0.62); return { ...d, llena, x: llena ? 0 : zona.x, y: zona.y + (zona.h - h * n) / 2 + h * i, w: llena ? L.ancho : zona.w, h, margen: llena ? zona.x : 0 }; }
      const w = zona.w / n, h = Math.min(zona.h * 0.62, w * 0.9);
      return { ...d, llena, x: zona.x + w * i, y: L.alto / 2 - h / 2, w, h, margen: llena ? u * 0.04 : u * 0.01 };
    }).map(redondo);
    const piezas = {};
    if (m.fuente) { const v = vertical ? caber(forma(m.fuente), Z.w, media - u * 0.05) : caber(forma(m.fuente), media - u * 0.05, Z.h); piezas[m.fuente] = vertical ? { x: Z.x, y: Z.y, ...v } : { x: Z.x + Z.w - v.w, y: L.alto / 2 - v.h / 2, ...v }; }
    return { piezas, textos: [], bloques, guiasExtra: bloques.filter((b) => b.llena) };
  },
  lista(m, { L, Z, vertical, u, forma }) {
    const clips = clipsDe(m);
    if (!clips.length) return { lista: Z, textos: [], piezas: {} };
    const zona = vertical ? { x: Z.x, y: Z.y, w: Z.w, h: Z.h * 0.52 } : { x: Z.x + Z.w * 0.5, y: Z.y, w: Z.w * 0.5, h: Z.h };
    const piezas = Object.fromEntries(clips.map((c) => { const v = caber(Math.max(forma(c), vertical ? 0.8 : 0.62), zona.w, zona.h); return [c, { x: vertical ? zona.x : zona.x + zona.w - v.w, y: zona.y + (zona.h - v.h) / 2, ...v }]; }));
    const izquierda = Math.min(...Object.values(piezas).map((p) => p.x));
    return { lista: vertical ? { x: Z.x, y: Z.y + Z.h * 0.56, w: Z.w, h: Z.h * 0.44 } : { x: Z.x, y: Z.y, w: izquierda - Z.x - u * 0.07, h: Z.h }, textos: [], piezas };
  },
  mosaico(m, { L, Z, vertical, u, forma }) {
    // A wall that bleeds off the frame: every column fills the height with its own files and is shifted from the next.
    const n = m.clips.length, medio = m.clips.reduce((s, c) => s + forma(c), 0) / n;
    const cols = Math.max(2, Math.min(vertical ? 3 : 6, n, Math.round(Math.sqrt((n * (L.ancho / L.alto)) / medio))));
    const hueco = u * 0.014, w = (L.ancho - hueco * (cols - 1)) / cols, alto = L.alto * 1.08;
    return {
      piezas: Object.fromEntries(m.clips.map((c, i) => {
        const col = i % cols, fila = Math.floor(i / cols), filas = Math.floor(n / cols) + (col < n % cols ? 1 : 0), h = (alto - hueco * (filas - 1)) / filas;
        return [c, { x: col * (w + hueco), y: (col % 2 ? -L.alto * 0.015 : -L.alto * 0.065) + fila * (h + hueco), w, h, orden: i }];
      })),
      textos: m.golpe ? [{ texto: m.golpe, golpe: true, tam: u * 0.5, sobre: true, al: vertical ? 'izq' : 'centro', x: Z.x, y: Z.y + Z.h * 0.25, w: Z.w, h: Z.h * 0.5 }] : [],
      apagado: Boolean(m.golpe)
    };
  },
  libre() { return { piezas: {}, textos: [] }; }
};

/** Rectangle on the canvas of a `zona` (0..1 of the file) of a file shown cropped inside `caja`. */
export function zonaEnLienzo(zona, caja, aspecto, centro = [0.5, 0.5]) {
  const cubre = Math.max(caja.w / aspecto, caja.h);
  const W = cubre * aspecto, H = cubre;
  const x0 = caja.x + (caja.w - W) * centro[0], y0 = caja.y + (caja.h - H) * centro[1];
  return redondo({ x: x0 + zona[0] * W, y: y0 + zona[1] * H, w: zona[2] * W, h: zona[3] * H });
}

/** When each word shows: with the voice when it says it; the ones it does not say are spread between their neighbours. */
export function temporizar(palabras, { desde, hasta, voz = [] }) {
  const tiempos = palabras.map(() => null);
  let k = voz.findIndex((v) => v.t >= desde - 0.25);
  if (k >= 0) palabras.forEach((w, i) => {
    const n = normal(w.p);
    if (!n) return;
    for (let j = k; j < Math.min(voz.length, k + 4); j++) if (normal(voz[j].texto) === n && voz[j].t < hasta) { tiempos[i] = Math.max(desde, voz[j].t - 0.04); k = j + 1; return; }
  });
  const paso = Math.min(0.16, ((hasta - desde) * 0.5) / Math.max(1, palabras.length));
  return tiempos.map((t, i) => {
    if (t !== null) return t;
    const antes = tiempos.slice(0, i).findLastIndex((x) => x !== null), despues = tiempos.findIndex((x, j) => j > i && x !== null);
    if (antes < 0) return despues < 0 ? desde + i * paso : Math.max(desde, tiempos[despues] - (despues - i) * paso);
    const libre = tiempos[antes] + (i - antes) * paso;
    return despues < 0 ? libre : Math.min(libre, tiempos[antes] + ((tiempos[despues] - tiempos[antes]) * (i - antes)) / (despues - antes));
  });
}

/** The whole scene laid out: one entry per moment with its colours, clips, texts, marks and guide lines. */
export function componer(escena, medios, lienzo) {
  const vertical = lienzo.alto > lienzo.ancho;
  const u = Math.min(lienzo.ancho, lienzo.alto);
  const Z = zonaUtil(lienzo, { subtitulos: escena.subtitulos });
  const ctx = { L: lienzo, Z, vertical, u, forma: (n) => medios[n - 1].aspecto, etiqueta: (n) => escena.fuentes[n - 1].etiqueta };
  return escena.momentos.map((m, i) => {
    const ajuste = escena.edicion;
    if (ajuste?.sinMarcas) m = { ...m, marcas: [] };
    const fin = escena.momentos[i + 1]?.t ?? escena.dur;
    const r = CONSTRUIR[m.tipo](m, ctx);
    const piezas = Object.fromEntries(Object.entries(r.piezas).map(([n, p]) => [n, redondo({ trato: m.trato, ...p })]));
    const sobreClip = Object.values(piezas).some((p) => p.pleno);
    const color = sobreFondo(sobreClip ? 'tinta' : m.fondo, escena.colores);
    const espera = i && m.corte === 'viaje' && sobreClip ? 0.18 : 0.04;
    const textos = r.textos.map((t) => ({ ...redondo(t), palabras: palabrasDe(t.texto, t.serifBase) }));
    const todas = textos.flatMap((t) => t.palabras);
    temporizar(todas, { desde: m.t + espera, hasta: fin, voz: escena.palabras }).forEach((t, k) => { todas[k].t = Math.round(t * 1000) / 1000; });
    const sostener = ajuste?.sostener?.includes(i + 1);
    if (sostener) for (const palabra of todas) palabra.t = m.t;
    // Keep the image in colour. Separate the lettering locally instead of stacking dimmers.
    const contrasteLocal = !ajuste?.original && todas.length > 0 && (ajuste?.contraste || sobreClip || r.apagado);
    if (contrasteLocal) {
      Object.assign(color, { base: '#101010', tinta: '#FFFFFF', golpe: '#FFFFFF', acento: '#FFE785' });
      for (const pieza of Object.values(piezas)) {
        if (!pieza.delante && (pieza.pleno || r.apagado)) pieza.fondoTexto = true;
      }
    }
    const marco = Object.values(piezas).filter((p) => !p.pleno && !p.delante);
    const cajas = [...marco, ...(r.guiasExtra || [])].slice(0, 2);
    const guias = cajas.length ? guiasDe(cajas) : guiasDe(textos.filter((t) => t.golpe).slice(0, 1));
    const marcas = m.marcas.map((k) => ({ ...k, ...(k.palabra || !piezas[k.fuente] ? {} : { caja: zonaEnLienzo(k.zona, piezas[k.fuente], medios[k.fuente - 1].aspecto, escena.fuentes[k.fuente - 1].centro) }) }));
    return { tipo: m.tipo, t: m.t, fin, corte: m.corte, color, sobreClip, piezas, textos, marcas, sostener, contrasteLocal, guias: ajuste?.sinMarcas || m.tipo === 'mosaico' || m.tipo === 'libre' ? { v: [], h: [] } : guias, etiquetas: r.etiquetas || [], bloques: r.bloques || [], lista: r.lista || null, puntos: m.puntos, apagado: r.apagado || false };
  });
}
