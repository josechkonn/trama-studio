// TRAMA: la voz partida en rótulos cortos (una o dos líneas), con los tiempos de cada palabra. Sin React ni three,
// para poder probarlo solo.
export type PalabraDicha = { w: string; s: number; e: number };
export type Rotulo = { desde: number; hasta: number; palabras: PalabraDicha[] };

/** quita la puntuación que cierra; se quedan ¿? y ¡!, que cambian cómo se lee */
export const visible = (w: string) => w.replace(/[*_«»"“”()[\]]/g, "").replace(/[.,;:…]+$/g, "");

export const rotulos = (palabras: PalabraDicha[], horizontal = false, total = Infinity): Rotulo[] => {
  const maxPal = horizontal ? 7 : 4, maxLetras = horizontal ? 40 : 22;
  const out: Rotulo[] = [];
  let g: PalabraDicha[] = [];
  const cierra = () => { if (g.length) out.push({ desde: g[0].s, hasta: g[g.length - 1].e, palabras: g }); g = []; };
  for (const p of palabras) {
    const w = visible(p.w);
    if (!w) continue;
    const prev = g[g.length - 1];
    const letras = g.reduce((n, x) => n + visible(x.w).length + 1, 0) + w.length;
    if (prev && (g.length >= maxPal || letras > maxLetras || p.s - prev.e > 0.45 || /[.,;:!?…]["»”)]*$/.test(prev.w))) cierra();
    g.push(p);
  }
  cierra();
  // cada rótulo aguanta hasta el siguiente en las pausas cortas (no parpadea) y 0,35 s en las largas
  for (let i = 0; i < out.length; i++) {
    const sig = out[i + 1]?.desde ?? total;
    out[i].hasta = sig - out[i].hasta < 0.5 ? sig : out[i].hasta + 0.35;
  }
  return out;
};
