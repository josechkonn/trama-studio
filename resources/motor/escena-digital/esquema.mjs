// Contract of a digital scene: a shot built in 2D from the real files (videos, images, figures) instead of filming a
// screen that shows them. A scene is a list of «momentos» tied to what the voice says; the same clip travels from one
// to the next, so it reads as one continuous shot. Pure functions: composicion.mjs places things, pagina.mjs draws.

export const FPS = 25;
export const LIENZOS = { vertical: { ancho: 1080, alto: 1920 }, horizontal: { ancho: 1920, alto: 1080 } };
export const MARGEN_FINAL = 1.5; // seconds kept alive after the planned length: the voice may run longer than the script
/** Band where the montage writes subtitles when the scene asks for them (it normally writes its own words). */
export const BANDA_SUBTITULOS = { vertical: { x0: 0.08, y0: 0.775, x1: 0.92, y1: 0.875 }, horizontal: { x0: 0.1, y0: 0.8, x1: 0.9, y1: 0.93 } };

/** What each moment is for; `clips` is how many files it shows. The director reads this to choose. */
export const TIPOS = {
  frase: { clips: [1, 2], campos: 'texto con [n]', para: 'El clip es una palabra más de la frase: «Un mes entre [1] y [2]». Abre una idea o presenta un archivo.' },
  pleno: { clips: [1, 1], campos: 'fuente, texto?, golpe?', para: 'El clip llena la pantalla y la frase se reparte sobre él. Cuando la historia sube o hay que ver el archivo de verdad.' },
  golpe: { clips: [0, 2], campos: 'golpe, antes?, despues?, fuente?, recorte?', para: 'Una palabra gigante, sobre color o sobre el clip oscurecido. «recorte» (PNG o video con transparencia) pasa por delante de la letra. Uno o dos por video.' },
  comparar: { clips: [2, 3], campos: 'clips, texto?, gana?', para: 'Las versiones a la vez, cada una con su etiqueta. «gana» agranda esa y apaga las otras.' },
  cifra: { clips: [0, 1], campos: 'datos, fuente?', para: 'De una a tres cifras que cuentan solas; la última (o «gana») va en bloque de color.' },
  lista: { clips: [0, 6], campos: 'puntos', para: 'Novedades o pasos: entra uno con cada idea y la ventana cambia al archivo de ese punto.' },
  mosaico: { clips: [3, 12], campos: 'clips, golpe?', para: 'Un muro con muchos archivos: cantidad y variedad.' },
  libre: { clips: [0, 12], campos: 'pagina', para: 'Composición propia en HTML, CSS y JS cuando ninguna de las otras cuenta la idea. Va sola en la escena.' }
};
export const FONDOS = ['papel', 'tinta', 'acento', 'golpe'];
export const TRATOS = ['color', 'gris', 'oscuro', 'duotono'];
export const CORTES = ['viaje', 'seco', 'parpado'];
export const MARCAS = ['circulo', 'subrayado', 'tachado', 'flecha'];
export const LETRAS = ['condensada', 'gruesa'];
export const EJES = ['auto', 'lado-a-lado', 'arriba-abajo'];

const LIMITES = { frase: 90, golpe: 22, etiqueta: 22, punto: 40, detalle: 80, dato: 44 };
const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const texto = (v) => String(v ?? '').trim();
const num = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v));
const HEX = /^#[0-9a-f]{6}$/i;
const lista = (v) => (Array.isArray(v) ? v : []);
export const normal = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Files named inside a sentence: «Un mes entre [1] y [2]» → [1, 2]. */
export const clipsDeFrase = (t) => [...String(t || '').matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));

/** Files a moment puts on screen, in order. */
export function clipsDe(m) {
  if (m.tipo === 'frase') return clipsDeFrase(m.texto);
  if (m.tipo === 'comparar' || m.tipo === 'mosaico') return m.clips;
  if (m.tipo === 'lista') return [...new Set(m.puntos.map((p) => p.fuente).filter(Boolean))];
  return [m.fuente, m.recorte].filter(Boolean);
}

/** Second of the scene in which each file is first seen: its playback starts there. */
export const inicios = (escena) => escena.fuentes.map((_, i) => Math.min(...escena.momentos.flatMap((m) => {
  if (!clipsDe(m).includes(i + 1)) return [];
  return [m.tipo === 'lista' ? m.puntos.find((p) => p.fuente === i + 1).t ?? m.t : m.t];
}), Infinity)).map((t) => (Number.isFinite(t) ? t : 0));

/** Second of each word of `voz` if it were said evenly over `dur`: only a plan until the real voice is known. */
const vozPlana = (voz, dur) => { const w = texto(voz).split(/\s+/).filter(Boolean); return w.map((t, i) => ({ texto: t, t: (i / Math.max(1, w.length)) * dur })); };

/** Second in which `frase` starts to be said, from `desde`, or null. */
export function cuandoSeDice(frase, palabras, desde = 0) {
  const busca = texto(frase).split(/\s+/).map(normal).filter(Boolean);
  if (!busca.length) return null;
  for (let i = 0; i + busca.length <= palabras.length; i++) {
    if (palabras[i].t >= desde - 0.02 && busca.every((b, j) => normal(palabras[i + j].texto) === b)) return palabras[i].t;
  }
  return null;
}

/**
 * Validates a spec and fills its defaults. `dur` and `voz` (the words said in the shot) may come from the script when
 * the spec omits them. A moment starts at «t» or when «al_decir» is heard.
 */
export function validarEscena(spec, { dur = null, voz = '' } = {}) {
  const problemas = [];
  const avisos = [];
  const mal = () => ({ valido: false, problemas, avisos, escena: null });
  if (!esObjeto(spec)) { problemas.push('La escena digital debe ser un objeto JSON.'); return mal(); }
  const numero = num(spec.numero);
  if (!Number.isInteger(numero) || numero < 1 || numero > 999) problemas.push('«numero» es el número del plano en el guion (entero).');
  const duracion = Number.isFinite(num(spec.dur)) ? num(spec.dur) : num(dur);
  if (!(duracion >= 0.4 && duracion <= 60)) problemas.push('Falta «dur»: segundos del plano (0,4–60). Si el plano está en guion.md se toma de ahí.');
  const corto = (v, max, que) => { const t = texto(v); if (t.replace(/[*[\]]/g, '').length > max) problemas.push(`${que} «${t.slice(0, 30)}…» tiene ${t.length} caracteres; caben ${max}.`); return t; };

  const fuentes = lista(spec.fuentes).map((f, i) => {
    const o = typeof f === 'string' ? { archivo: f } : (esObjeto(f) ? f : {});
    if (!texto(o.archivo)) problemas.push(`fuentes[${i}]: falta «archivo» (ruta dentro del proyecto).`);
    const desde = Number.isFinite(num(o.desde)) ? num(o.desde) : 0;
    const saltos = lista(o.saltos).map(num);
    if (saltos.length > 12) problemas.push(`fuentes[${i}]: «saltos» admite hasta 12 segundos.`);
    if (desde < 0 || saltos.some((s) => !(s >= 0))) problemas.push(`fuentes[${i}]: «desde» y «saltos» son segundos del archivo, no negativos.`);
    const centro = lista(o.centro).map(num);
    return {
      archivo: texto(o.archivo), desde, bucle: o.bucle === true, etiqueta: corto(o.etiqueta, LIMITES.etiqueta, 'La etiqueta'),
      saltos, cada: Math.min(3, Math.max(0.2, num(o.cada) || 0.4)), centro: centro.length === 2 && centro.every((c) => c >= 0 && c <= 1) ? centro : [0.5, 0.5]
    };
  });
  const existe = (n) => Number.isInteger(n) && n >= 1 && n <= fuentes.length;
  const refe = (v, donde) => { if (v === undefined || v === null || v === 0) return 0; const n = num(v); if (!existe(n)) problemas.push(`${donde}: la fuente ${v} no existe (hay ${fuentes.length}).`); return n; };

  const vozTexto = texto(spec.voz) || texto(voz);
  const palabras = lista(spec.palabras).length ? spec.palabras.map((p) => ({ texto: texto(p.texto), t: num(p.t) })) : vozPlana(vozTexto, duracion || 0);
  const crudos = lista(spec.momentos);
  if (!crudos.length || crudos.length > 12) problemas.push('La escena necesita «momentos»: de 1 a 12.');
  let anterior = 0;
  const momentos = crudos.map((c, i) => {
    const m = esObjeto(c) ? c : {};
    const donde = `momentos[${i}]`;
    const tipo = TIPOS[m.tipo];
    if (!tipo) { problemas.push(`${donde}: «tipo» debe ser ${Object.keys(TIPOS).join(', ')}.`); return { tipo: 'golpe', t: anterior, puntos: [], clips: [], datos: [], marcas: [] }; }
    let t = num(m.t);
    if (texto(m.al_decir)) {
      const dicho = cuandoSeDice(m.al_decir, palabras, i ? anterior : 0);
      if (dicho === null) { if (!Number.isFinite(t)) problemas.push(`${donde}: no encuentro «${m.al_decir}» en lo que se dice en el plano («${vozTexto || 'sin narración'}»). Usa las mismas palabras o pon «t».`); } else t = dicho;
    }
    if (i === 0) t = 0;
    if (!Number.isFinite(t)) t = (duracion || 0) * (i / crudos.length);
    if (i && t < anterior + 0.2) problemas.push(`${donde}: empieza a los ${t.toFixed(2)} s, antes de que se vea el anterior.`);
    if (t >= duracion) problemas.push(`${donde}: empieza después del final del plano.`);
    anterior = t;
    const r = {
      tipo: m.tipo, t, ...(texto(m.al_decir) ? { al_decir: texto(m.al_decir) } : {}),
      texto: corto(m.texto, LIMITES.frase, 'La frase'), golpe: corto(m.golpe, LIMITES.golpe, 'El golpe'), antes: corto(m.antes, 40, '«antes»'), despues: corto(m.despues, 40, '«despues»'),
      fuente: refe(m.fuente, donde), recorte: refe(m.recorte, donde), gana: num(m.gana) || 0,
      clips: lista(m.clips).map((v) => refe(v, donde)), eje: m.eje || 'auto',
      fondo: m.fondo || (m.tipo === 'golpe' && !m.fuente ? 'tinta' : 'papel'), corte: m.corte || 'viaje', trato: m.trato || (m.tipo === 'golpe' ? 'oscuro' : 'color')
    };
    if (!FONDOS.includes(r.fondo)) problemas.push(`${donde}: «fondo» debe ser ${FONDOS.join(', ')}.`);
    if (!CORTES.includes(r.corte)) problemas.push(`${donde}: «corte» debe ser ${CORTES.join(', ')}.`);
    if (!TRATOS.includes(r.trato)) problemas.push(`${donde}: «trato» debe ser ${TRATOS.join(', ')}.`);
    if (!EJES.includes(r.eje)) problemas.push(`${donde}: «eje» debe ser ${EJES.join(', ')}.`);
    r.puntos = lista(m.puntos).map((p, j) => {
      const o = typeof p === 'string' ? { titulo: p } : (esObjeto(p) ? p : {});
      if (!texto(o.titulo)) problemas.push(`${donde}.puntos[${j}] necesita «titulo».`);
      const dicho = texto(o.al_decir) ? cuandoSeDice(o.al_decir, palabras, t) : null;
      const tp = dicho ?? (Number.isFinite(num(o.t)) ? num(o.t) : null);
      return { titulo: corto(o.titulo, LIMITES.punto, 'El punto'), detalle: corto(o.detalle, LIMITES.detalle, 'El detalle'), fuente: refe(o.fuente, `${donde}.puntos[${j}]`), ...(texto(o.al_decir) ? { al_decir: texto(o.al_decir) } : {}), ...(tp !== null ? { t: tp } : {}) };
    });
    r.datos = lista(m.datos).map((d, j) => {
      if (!esObjeto(d) || !Number.isFinite(num(d.valor))) problemas.push(`${donde}.datos[${j}] necesita «valor» numérico.`);
      if (!texto(d?.etiqueta)) problemas.push(`${donde}.datos[${j}] necesita «etiqueta»: qué significa la cifra.`);
      return { valor: num(d?.valor), prefijo: texto(d?.prefijo).slice(0, 4), sufijo: texto(d?.sufijo).slice(0, 8), decimales: Math.min(2, Math.max(0, Math.trunc(num(d?.decimales) || 0))), etiqueta: corto(d?.etiqueta, LIMITES.dato, 'La etiqueta del dato') };
    });
    r.marcas = lista(m.marcas).map((k, j) => {
      if (!MARCAS.includes(k?.tipo)) problemas.push(`${donde}.marcas[${j}]: «tipo» debe ser ${MARCAS.join(', ')}.`);
      const zona = lista(k?.zona).map(num);
      const palabra = texto(k?.palabra);
      if (!palabra && !(zona.length === 4 && zona.every((z) => z >= 0 && z <= 1))) problemas.push(`${donde}.marcas[${j}] necesita «palabra» (del texto) o «zona» [x, y, ancho, alto] del clip, de 0 a 1.`);
      const f = palabra ? 0 : refe(k?.fuente ?? clipsDe(r)[0], `${donde}.marcas[${j}]`);
      return { tipo: k?.tipo, palabra, zona, fuente: f, t: Number.isFinite(num(k?.t)) ? num(k.t) : t + 0.5 };
    });
    if (m.tipo === 'golpe' && !r.golpe) problemas.push(`${donde}: falta «golpe», la palabra gigante.`);
    if (m.tipo === 'pleno' && !r.fuente) problemas.push(`${donde}: falta «fuente».`);
    if (m.tipo === 'cifra' && (r.datos.length < 1 || r.datos.length > 3)) problemas.push(`${donde}: «cifra» lleva de 1 a 3 datos; más no se recuerdan.`);
    if (m.tipo === 'lista' && (r.puntos.length < 2 || r.puntos.length > 6)) problemas.push(`${donde}: «lista» lleva de 2 a 6 puntos.`);
    if (m.tipo === 'libre') {
      r.pagina = texto(m.pagina);
      if (!/^material\/digital\/[\w.-]+\.html$/.test(r.pagina)) problemas.push(`${donde}: «libre» necesita «pagina»: material/digital/<nombre>.html.`);
      if (crudos.length > 1) problemas.push('Un momento «libre» va solo: la página dirige toda la escena.');
    }
    const n = clipsDe(r).length;
    if (n < tipo.clips[0] || n > tipo.clips[1]) problemas.push(`${donde}: «${m.tipo}» lleva ${tipo.clips[0] === tipo.clips[1] ? tipo.clips[0] : `de ${tipo.clips[0]} a ${tipo.clips[1]}`} clips y tiene ${n}.`);
    if (m.tipo === 'frase') for (const c of clipsDe(r)) if (!existe(c)) problemas.push(`${donde}: la fuente [${c}] no existe (hay ${fuentes.length}).`);
    if (m.tipo === 'comparar' && clipsDe(r).some((c) => fuentes[c - 1] && !fuentes[c - 1].etiqueta)) problemas.push(`${donde}: en una comparación cada fuente lleva «etiqueta»; sin ella no se sabe cuál es cuál.`);
    return r;
  });

  const c = esObjeto(spec.colores) ? spec.colores : {};
  for (const k of ['papel', 'tinta', 'acento', 'golpe']) if (c[k] !== undefined && !HEX.test(texto(c[k]))) problemas.push(`«colores.${k}» va en HEX (#rrggbb), de color.md.`);
  const letra = spec.letra || 'condensada';
  if (!LETRAS.includes(letra)) problemas.push(`«letra» debe ser ${LETRAS.join(' o ')}.`);
  const sonido = num(spec.sonido);
  if (spec.sonido !== undefined && !existe(sonido)) problemas.push('«sonido» es el número de la fuente cuyo audio se oye (1, 2…).');
  if (problemas.length) return mal();
  momentos.forEach((m, i) => {
    const dura = (momentos[i + 1]?.t ?? duracion) - m.t;
    m.puntos.forEach((p, j) => { p.t ??= Math.round((m.t + 0.1 + j * ((dura * 0.88) / m.puntos.length)) * 1000) / 1000; });
    const vivo = m.tipo === 'lista' || m.tipo === 'libre' || m.marcas.length;
    if (dura > 4.2 && !vivo) avisos.push(`El momento ${i + 1} (${m.tipo}) dura ${dura.toFixed(1)} s sin que cambie nada: parte la idea en dos momentos o añade una marca.`);
    if (dura < 0.5) avisos.push(`El momento ${i + 1} (${m.tipo}) dura ${dura.toFixed(1)} s: no se alcanza a leer.`);
  });
  const usados = new Set(momentos.flatMap(clipsDe));
  fuentes.forEach((f, i) => { if (!usados.has(i + 1) && momentos[0].tipo !== 'libre') avisos.push(`La fuente ${i + 1} («${f.archivo}») no aparece en ningún momento.`); });
  return {
    valido: true, problemas, avisos,
    escena: { numero, dur: duracion, voz: vozTexto, palabras: lista(spec.palabras).length ? palabras : [], fuentes, momentos, colores: coloresDe(c), letra, subtitulos: spec.subtitulos === true, ...(spec.sonido !== undefined ? { sonido } : {}) }
  };
}

const luminancia = (h) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contraste(a, b) {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** Paper, ink, accent and punch colour of the scene. A paper and an ink that would not read together are replaced. */
export function coloresDe({ papel, tinta, acento, golpe } = {}) {
  const p = papel || '#F3F3EE';
  const t = tinta && contraste(p, tinta) >= 7 ? tinta : (luminancia(p) > 0.3 ? '#0E1013' : '#F3F3EE');
  return { papel: p, tinta: t, acento: acento || '#0B2FA8', golpe: golpe || '#E01B22' };
}

/** What is read on each background: ink, accent and punch word that keep contrast with it. */
export function sobreFondo(fondo, colores) {
  const base = { papel: colores.papel, tinta: luminancia(colores.papel) > luminancia(colores.tinta) ? colores.tinta : colores.papel, acento: colores.acento, golpe: colores.golpe }[fondo];
  const claro = luminancia(colores.papel) > luminancia(colores.tinta) ? colores.papel : colores.tinta;
  const oscuro = claro === colores.papel ? colores.tinta : colores.papel;
  const tinta = contraste(base, oscuro) >= contraste(base, claro) ? oscuro : claro;
  const o = (c, min) => (contraste(base, c) >= min ? c : tinta);
  return { base, tinta, acento: o(colores.acento, 3), golpe: o(colores.golpe, 2.6) };
}
