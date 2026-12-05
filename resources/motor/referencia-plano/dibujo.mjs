// Draws a shot reference sheet as SVG: the frame (subjects at the real scale, thirds, safe zone, headroom, text zone,
// light and camera move), a top-down plan (camera, field-of-view cone, distance, subjects, light) and a side view
// (camera height against eye height, tilt). Pure: string in, string out.
import { ESCALAS, ALTURA_OJOS, alturasDelCuadro, campoVisual, cuadroVisible, inclinacionPlano, medidasObjeto } from './esquema.mjs';
import { OBJETOS } from './objetos.mjs';

const ANCHO = 1800, ALTO = 1000;
const MADERA_ALZADO = '#b9a58c';
const TINTA = '#1d232b', CUERPO = '#46505e', GUIA = '#8a95a3', FONDO = '#f4f5f7', ACENTO = '#d9480f', LUZ = '#e8a317';
const FUENTE = `font-family="-apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif"`;

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r1 = (n) => Math.round(n * 10) / 10;
const px = (n) => +Number(n).toFixed(1);
/** Metres with one decimal and a decimal comma: 1.09 → "1,1". */
export const metros = (n) => r1(n).toFixed(1).replace('.', ',');
const dos = (n) => String(n).padStart(2, '0');
const signo = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');

function txt(x, y, contenido, { tam = 16, peso = 400, color = TINTA, ancla = 'start', extra = '' } = {}) {
  return `<text x="${px(x)}" y="${px(y)}" ${FUENTE} font-size="${tam}" font-weight="${peso}" fill="${color}" text-anchor="${ancla}" ${extra}>${esc(contenido)}</text>`;
}

function lineas(texto, max) {
  const palabras = String(texto || '').split(/\s+/).filter(Boolean);
  const salida = [];
  let actual = '';
  for (const p of palabras) {
    if ((`${actual} ${p}`).trim().length > max && actual) { salida.push(actual); actual = p; } else actual = `${actual} ${p}`.trim();
  }
  if (actual) salida.push(actual);
  return salida;
}

function flecha(x1, y1, x2, y2, color, ancho = 3) {
  const a = Math.atan2(y2 - y1, x2 - x1), l = 12;
  const p1 = `${px(x2 - l * Math.cos(a - 0.45))},${px(y2 - l * Math.sin(a - 0.45))}`;
  const p2 = `${px(x2 - l * Math.cos(a + 0.45))},${px(y2 - l * Math.sin(a + 0.45))}`;
  return `<line x1="${px(x1)}" y1="${px(y1)}" x2="${px(x2)}" y2="${px(y2)}" stroke="${color}" stroke-width="${ancho}" stroke-linecap="round"/><polygon points="${px(x2)},${px(y2)} ${p1} ${p2}" fill="${color}"/>`;
}

/** Which way a subject faces on screen: -1 frame-left, +1 frame-right, 0 at the camera; espalda = back to camera. */
function direccion(orientacion) {
  if (/izq$/.test(orientacion)) return -1;
  if (/der$/.test(orientacion)) return 1;
  return 0;
}

/** A person silhouette, crown at (cx, corona), `m` px per metre. Proportions of a 1.70 m adult. */
function silueta(s, cx, corona, m, id, guias, techo = 0) {
  const dir = direccion(s.orientacion);
  const ancho = /perfil/.test(s.orientacion) ? 0.55 : /tres-cuartos/.test(s.orientacion) ? 0.82 : 1;
  const Y = (d) => corona + d * m;
  const W = (w) => (w * ancho * m) / 2;
  const sentado = s.postura === 'sentado';
  const partes = [];
  // Head and neck
  partes.push(`<ellipse cx="${px(cx)}" cy="${px(Y(0.12))}" rx="${px(0.085 * m * (ancho < 1 ? 0.95 : 1))}" ry="${px(0.115 * m)}"/>`);
  partes.push(`<rect x="${px(cx - 0.05 * m)}" y="${px(Y(0.21))}" width="${px(0.1 * m)}" height="${px(0.08 * m)}"/>`);
  // Torso: shoulders → waist → hips
  partes.push(`<path d="M${px(cx - W(0.44))},${px(Y(0.3))} Q${px(cx)},${px(Y(0.25))} ${px(cx + W(0.44))},${px(Y(0.3))} L${px(cx + W(0.33))},${px(Y(0.62))} L${px(cx + W(0.36))},${px(Y(0.82))} L${px(cx - W(0.36))},${px(Y(0.82))} L${px(cx - W(0.33))},${px(Y(0.62))} Z"/>`);
  // Arms
  for (const lado of [-1, 1]) {
    const hombro = cx + lado * W(0.44);
    partes.push(`<path d="M${px(hombro)},${px(Y(0.31))} L${px(hombro + lado * 0.05 * m)},${px(Y(0.58))} L${px(hombro + lado * 0.03 * m)},${px(Y(sentado ? 0.72 : 0.86))}" fill="none" stroke="${CUERPO}" stroke-width="${px(0.075 * m)}" stroke-linecap="round"/>`);
  }
  // Legs
  if (sentado) {
    const rodilla = cx + (dir || 0.001) * 0.42 * m;
    const asiento = Y(0.82);
    partes.push(`<rect x="${px(cx - W(0.5))}" y="${px(asiento - 0.02 * m)}" width="${px(W(1))}" height="${px(0.06 * m)}" fill="${GUIA}" opacity="0.6"/>`);
    if (dir) {
      partes.push(`<path d="M${px(cx)},${px(asiento)} L${px(rodilla)},${px(asiento)} L${px(rodilla)},${px(Y(1.3))}" fill="none" stroke="${CUERPO}" stroke-width="${px(0.13 * m)}" stroke-linejoin="round"/>`);
    } else {
      for (const lado of [-1, 1]) partes.push(`<path d="M${px(cx + lado * W(0.18))},${px(asiento)} L${px(cx + lado * W(0.2))},${px(asiento + 0.08 * m)} L${px(cx + lado * W(0.2))},${px(Y(1.3))}" fill="none" stroke="${CUERPO}" stroke-width="${px(0.13 * m)}" stroke-linejoin="round"/>`);
    }
  } else {
    for (const lado of [-1, 1]) partes.push(`<path d="M${px(cx + lado * W(0.17))},${px(Y(0.8))} L${px(cx + lado * W(0.19))},${px(Y(1.66))}" fill="none" stroke="${CUERPO}" stroke-width="${px(0.13 * m)}" stroke-linecap="round"/>`);
  }
  // Face marks: nose toward where the subject looks; nothing when the back is to the camera.
  let cara = '';
  if (s.orientacion !== 'espalda') {
    const nx = cx + dir * 0.06 * m;
    cara = `<path d="M${px(nx)},${px(Y(0.1))} l${px(dir * 0.02 * m || 0)},${px(0.035 * m)} l${px(-dir * 0.02 * m || 0)},${px(0.008 * m)}" fill="none" stroke="${FONDO}" stroke-opacity="0.7" stroke-width="${px(Math.max(1, 0.005 * m))}"/>`;
    cara += `<line x1="${px(cx - 0.05 * m + dir * 0.03 * m)}" y1="${px(Y(0.09))}" x2="${px(cx + 0.05 * m + dir * 0.03 * m)}" y2="${px(Y(0.09))}" stroke="${FONDO}" stroke-opacity="0.8" stroke-width="${px(Math.max(1, 0.007 * m))}" stroke-dasharray="${px(0.02 * m)} ${px(0.04 * m)}"/>`;
  }
  const marcas = '';
  return `<g id="${id}" fill="${CUERPO}">${partes.join('')}${cara}</g>${marcas}`;
}

const MOVIMIENTO_TEXTO = {
  fijo: 'cámara fija (trípode)', 'push-in': 'se acerca despacio al sujeto', 'pull-out': 'se aleja despacio del sujeto',
  'paneo-izq': 'gira hacia la izquierda', 'paneo-der': 'gira hacia la derecha', 'travelling-izq': 'se desplaza hacia la izquierda',
  'travelling-der': 'se desplaza hacia la derecha', 'tilt-arriba': 'inclina hacia arriba', 'tilt-abajo': 'inclina hacia abajo',
  mano: 'en mano, con temblor sutil', orbita: 'rodea al sujeto'
};
const LADO_LUZ = { izquierda: 'desde la izquierda', derecha: 'desde la derecha', frente: 'de frente', detras: 'contraluz (detrás del sujeto)', arriba: 'cenital (desde arriba)' };
const POSE_TEXTO = { teclear: 'tecleando', clic: 'haciendo clic', sostener: 'sosteniendo', senalar: 'señalando', escribir: 'escribiendo', abiertas: 'abiertas' };
const ORIENTACION_TEXTO = { frente: 'mira a cámara', 'tres-cuartos-izq': 'girado hacia la izquierda', 'tres-cuartos-der': 'girado hacia la derecha', 'perfil-izq': 'de perfil, mira a la izquierda', 'perfil-der': 'de perfil, mira a la derecha', espalda: 'de espaldas' };
const NUMEROS = ['①', '②', '③', '④', '⑤', '⑥'];

/** Numbered badge that ties a subject in the drawings to its line in the legend. */
function insignia(x, y, n) {
  return `<g><circle cx="${px(x)}" cy="${px(y)}" r="14" fill="${ACENTO}" stroke="#fff" stroke-width="2"/>${txt(x, y + 5, String(n), { tam: 15, peso: 800, color: '#fff', ancla: 'middle' })}</g>`;
}

/** One legend line per subject: «① José — sentado, mira a cámara». */
export function leyendaSujetos(plano, objetos = OBJETOS) {
  return plano.sujetos.map((s, i) => {
    if (s.tipo === 'persona') return `${NUMEROS[i]} ${s.etiqueta} — ${s.postura === 'sentado' ? 'sentado' : 'de pie'}, ${ORIENTACION_TEXTO[s.orientacion]}`;
    const def = objetos[s.forma] || OBJETOS.generico;
    const nombre = s.etiqueta && s.etiqueta !== def.nombre ? s.etiqueta : def.nombre;
    return `${NUMEROS[i]} ${nombre}${s.pose ? ` — ${POSE_TEXTO[s.pose]}` : ''}`;
  });
}

/** Seen from above when the camera looks down 30° or more: tables, keyboards and papers read from the top. */
export const vistaDesdeArriba = (plano, objetos = OBJETOS) => inclinacionPlano(plano, objetos) <= -30;

/** The frame itself with subjects at the shot's real scale. `guias` adds thirds, safe zone, text zone and badges. */
function dibujarCuadro(plano, { x, y, w, h, guias = true, prefijo = 'c', objetos = OBJETOS }) {
  const e = ESCALAS[plano.escala];
  const alt = alturasDelCuadro(plano, objetos);
  const m = h / e.alto;
  const Y = (alturaM) => y + (alt.arriba - alturaM) * m;
  const yCam = Y(plano.alturaCamaraM);
  const d = plano.distanciaM;
  const arriba = vistaDesdeArriba(plano, objetos);
  const partes = [];
  partes.push(`<defs><clipPath id="${prefijo}-clip"><rect x="${px(x)}" y="${px(y)}" width="${px(w)}" height="${px(h)}"/></clipPath>
<pattern id="${prefijo}-rayas" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="12" stroke="${ACENTO}" stroke-width="3" opacity="0.25"/></pattern></defs>`);
  partes.push(`<rect x="${px(x)}" y="${px(y)}" width="${px(w)}" height="${px(h)}" fill="#e6e9ee"/>`);
  const dentro = [];
  if (arriba) {
    // Looking down at a surface: the whole frame is the desk top.
    dentro.push(`<rect x="${px(x)}" y="${px(y)}" width="${px(w)}" height="${px(h)}" fill="#d9cbb8"/>`);
  } else {
    const suelo = Y(0);
    if (suelo < y + h) dentro.push(`<rect x="${px(x)}" y="${px(suelo)}" width="${px(w)}" height="${px(y + h - suelo)}" fill="#cfd5dd"/>`);
    const hayMesa = plano.sujetos.some((s) => s.tipo === 'objeto' && (objetos[s.forma]?.apoyo ?? 0.75) >= 0.7);
    const mesa = Y(0.75);
    if (hayMesa && mesa > y && mesa < y + h) dentro.push(`<rect x="${px(x)}" y="${px(mesa)}" width="${px(w)}" height="${px(Math.min(y + h, Y(0.72)) - mesa)}" fill="#b9a58c"/><rect x="${px(x)}" y="${px(Y(0.72))}" width="${px(w)}" height="${px(Math.max(0, y + h - Y(0.72)))}" fill="#c9ced6" opacity="0.6"/>`);
  }
  const posiciones = [];
  // Farther subjects first so nearer ones overlap them.
  const orden = plano.sujetos.map((s, i) => ({ s, i })).sort((a, b) => b.s.profundidadM - a.s.profundidadM || (a.s.forma === 'manos') - (b.s.forma === 'manos'));
  const sujetos = [];
  for (const { s, i } of orden) {
    const k = d / Math.max(0.1, d + s.profundidadM);
    const mk = m * k;
    const cx = x + s.x * w;
    const Yk = (alturaM) => yCam + (Y(alturaM) - yCam) * k;
    if (s.tipo === 'persona') {
      if (arriba) {
        const cy = y + h * 0.5 - s.profundidadM * m;
        sujetos.push(`<g id="persona-${i}" fill="${CUERPO}"><ellipse cx="${px(cx)}" cy="${px(cy)}" rx="${px(0.24 * mk)}" ry="${px(0.13 * mk)}"/><circle cx="${px(cx)}" cy="${px(cy)}" r="${px(0.1 * mk)}" fill="#2f3742"/></g>`);
        posiciones.push([i, cx, cy - 0.2 * mk]);
      } else {
        const corona = Yk(plano.escala === 'detalle' ? alt.corona : (s.postura === 'sentado' ? 1.3 : 1.7));
        sujetos.push(silueta(s, cx, corona, mk, `persona-${i}`, false, y));
        posiciones.push([i, cx, Math.max(y + 18, corona - 18)]);
      }
    } else {
      const def = objetos[s.forma] || OBJETOS.generico;
      const med = medidasObjeto(s, objetos);
      if (arriba) {
        const ow = med.ancho * mk, oh = Math.max(med.fondo, 0.02) * mk;
        const cy = y + h * 0.5 - s.profundidadM * m;
        sujetos.push(`<g id="objeto-${i}">${def.arriba(cx - ow / 2, cy - oh / 2, ow, oh, s)}</g>`);
        posiciones.push([i, cx + ow / 2 - 8, cy - oh / 2 + 8]);
      } else {
        const ow = med.ancho * mk, oh = med.alto * mk;
        const base = Yk(med.apoyo);
        sujetos.push(`<g id="objeto-${i}">${def.frente(cx - ow / 2, base - oh, ow, oh, s)}</g>`);
        posiciones.push([i, cx + ow / 2 - 8, base - oh + 8]);
      }
    }
  }
  const giro = plano.inclinacionGrados ? ` transform="rotate(${plano.inclinacionGrados} ${px(x + w / 2)} ${px(y + h / 2)})"` : '';
  dentro.push(`<g${giro}>${sujetos.join('')}</g>`);
  if (guias) {
    const zona = { arriba: [x, y, w, h / 3], abajo: [x, y + (2 * h) / 3, w, h / 3], izquierda: [x, y, w / 3, h], derecha: [x + (2 * w) / 3, y, w / 3, h] }[plano.zonaTexto];
    if (zona) dentro.push(`<g id="zona-texto"><rect x="${px(zona[0])}" y="${px(zona[1])}" width="${px(zona[2])}" height="${px(zona[3])}" fill="url(#${prefijo}-rayas)" stroke="${ACENTO}" stroke-width="1.5" stroke-dasharray="6 4"/>${txt(zona[0] + 10, zona[1] + 22, 'ZONA DE TEXTO', { tam: 13, peso: 800, color: ACENTO })}</g>`);
    for (const f of [1 / 3, 2 / 3]) {
      dentro.push(`<line x1="${px(x + w * f)}" y1="${px(y)}" x2="${px(x + w * f)}" y2="${px(y + h)}" stroke="#fff" stroke-opacity="0.7" stroke-width="1.2" stroke-dasharray="8 6"/>`);
      dentro.push(`<line x1="${px(x)}" y1="${px(y + h * f)}" x2="${px(x + w)}" y2="${px(y + h * f)}" stroke="#fff" stroke-opacity="0.7" stroke-width="1.2" stroke-dasharray="8 6"/>`);
    }
    const principal = plano.sujetos.findIndex((s) => s.tipo === 'persona');
    if (principal >= 0 && e.aire > 0 && !arriba) {
      // Headroom: a short bracket on the frame's right edge, outside the subject.
      const corona = Y(alt.corona);
      dentro.push(`<line x1="${px(x + w - 12)}" y1="${px(y + 2)}" x2="${px(x + w - 12)}" y2="${px(corona)}" stroke="${ACENTO}" stroke-width="2"/><line x1="${px(x + w - 20)}" y1="${px(corona)}" x2="${px(x + w - 4)}" y2="${px(corona)}" stroke="${ACENTO}" stroke-width="2"/>${txt(x + w - 26, Math.max(y + 16, (y + corona) / 2 + 5), `aire ${Math.round(e.aire * 100)} %`, { tam: 12, peso: 700, color: ACENTO, ancla: 'end' })}`);
    }
    // Badges never sit on each other: a later one moves down until it is clear.
    const puestas = [];
    for (const [i, bx, by] of posiciones.sort((a, b) => a[0] - b[0])) {
      const cx = Math.min(x + w - 18, Math.max(x + 18, bx));
      let cy = Math.min(y + h - 18, Math.max(y + 18, by));
      while (puestas.some(([px0, py0]) => Math.hypot(px0 - cx, py0 - cy) < 32) && cy < y + h - 18) cy += 34;
      puestas.push([cx, cy]);
      dentro.push(insignia(cx, cy, i + 1));
    }
  }
  partes.push(`<g clip-path="url(#${prefijo}-clip)">${dentro.join('')}</g>`);
  partes.push(`<rect x="${px(x)}" y="${px(y)}" width="${px(w)}" height="${px(h)}" fill="none" stroke="${TINTA}" stroke-width="3"/>`);
  return partes.join('\n');
}

function panelPlanta(plano, formato, { x, y, w, h }, objetos = OBJETOS, { pared = '' } = {}) {
  const d = plano.distanciaM;
  const campo = campoVisual(plano.lenteMm, formato);
  const media = (campo.horizontal * Math.PI) / 360;
  const fondoMax = Math.max(d, ...plano.sujetos.map((s) => d + s.profundidadM)) * 1.3 + 0.4 + (pared ? 1.2 : 0);
  const anchoMax = 2 * fondoMax * Math.tan(media) + 2.6;
  const m = Math.min((h - 80) / fondoMax, (w - 40) / anchoMax);
  const cx = x + w / 2, cy = y + h - 34;
  const P = (lateral, fondo) => [cx + lateral * m, cy - fondo * m];
  const partes = [`<clipPath id="planta-clip"><rect x="${px(x)}" y="${px(y)}" width="${px(w)}" height="${px(h)}"/></clipPath><rect x="${px(x)}" y="${px(y)}" width="${px(w)}" height="${px(h)}" fill="#fff" stroke="${TINTA}" stroke-width="2"/><g clip-path="url(#planta-clip)">`];
  const cenital = plano.angulo === 'cenital';
  const [lx, ly] = P(-fondoMax * Math.tan(media), fondoMax), [rx, ry] = P(fondoMax * Math.tan(media), fondoMax);
  if (cenital) {
    const [ox, oy] = P(0, d);
    partes.push(`<g id="cono-vision"><rect x="${px(ox - 60)}" y="${px(oy - 60)}" width="120" height="120" fill="${ACENTO}" fill-opacity="0.08" stroke="${ACENTO}" stroke-dasharray="8 5"/></g>`);
    partes.push(`<g id="camara-planta"><rect x="${px(ox - 16)}" y="${px(oy - 11)}" width="32" height="22" rx="3" fill="${TINTA}" opacity="0.85"/></g>`);
    partes.push(txt(x + w / 2, y + 28, 'cámara encima del sujeto, mirando hacia abajo (cenital)', { tam: 14, peso: 700, ancla: 'middle' }));
    partes.push(txt(x + w / 2, y + 52, `a ${metros(d)} m del sujeto`, { tam: 18, peso: 800, ancla: 'middle' }));
  } else partes.push(`<polygon id="cono-vision" points="${px(cx)},${px(cy)} ${px(lx)},${px(ly)} ${px(rx)},${px(ry)}" fill="${ACENTO}" fill-opacity="0.08" stroke="${ACENTO}" stroke-width="1.5" stroke-dasharray="8 5"/>`);
  if (!cenital) partes.push(txt(cx + 26, cy - 8, `${Math.round(campo.horizontal)}°`, { tam: 14, peso: 700, color: ACENTO }));
  // Visible width at the subject's distance.
  const anchoVis = cuadroVisible(plano.lenteMm, d, formato).ancho;
  const [ax1, ay] = P(-anchoVis / 2, d), [ax2] = P(anchoVis / 2, d);
  partes.push(`<line x1="${px(ax1)}" y1="${px(ay)}" x2="${px(ax2)}" y2="${px(ay)}" stroke="${GUIA}" stroke-width="1.5"/>`);
  // Subjects
  plano.sujetos.forEach((s, i) => {
    const fondo = d + s.profundidadM;
    const ancho = cuadroVisible(plano.lenteMm, fondo, formato).ancho;
    const [sx, sy] = P((s.x - 0.5) * ancho, fondo);
    if (s.tipo === 'persona') {
      const r = Math.max(9, 0.22 * m);
      // Facing: frente = toward the camera (down), espalda = away (up), izq/der = frame-left/right.
      const ang = { frente: 90, espalda: -90, 'perfil-izq': 180, 'perfil-der': 0, 'tres-cuartos-izq': 135, 'tres-cuartos-der': 45 }[s.orientacion] * (Math.PI / 180);
      partes.push(`<circle cx="${px(sx)}" cy="${px(sy)}" r="${px(r)}" fill="${CUERPO}"/>${flecha(sx, sy, sx + Math.cos(ang) * r * 2.1, sy + Math.sin(ang) * r * 2.1, ACENTO, 2.5)}`);
    } else {
      const def = objetos[s.forma] || OBJETOS.generico;
      const med = medidasObjeto(s, objetos);
      const ow = Math.max(8, med.ancho * m), oh = Math.max(6, med.fondo * m);
      partes.push(def.arriba(sx - ow / 2, sy - oh / 2, ow, oh, s));
    }
    partes.push(insignia(sx + 16 + (i % 2) * 6, sy - 18 - Math.floor(i / 2) * 4, i + 1));
  });
  // Distance dimension from the camera to the main subject plane.
  const dx = cx + Math.min(w / 2 - 50, anchoVis * m * 0.5 + 30);
  if (!cenital) partes.push(`<line x1="${px(dx)}" y1="${px(cy)}" x2="${px(dx)}" y2="${px(cy - d * m)}" stroke="${TINTA}" stroke-width="1.5"/><line x1="${px(dx - 7)}" y1="${px(cy)}" x2="${px(dx + 7)}" y2="${px(cy)}" stroke="${TINTA}" stroke-width="1.5"/><line x1="${px(dx - 7)}" y1="${px(cy - d * m)}" x2="${px(dx + 7)}" y2="${px(cy - d * m)}" stroke="${TINTA}" stroke-width="1.5"/>${txt(dx + 10, cy - (d * m) / 2, `${metros(d)} m`, { tam: 18, peso: 800 })}`);
  // Light
  if (plano.luz) {
    const pos = { izquierda: P(-anchoVis / 2 - 1, d), derecha: P(anchoVis / 2 + 1, d), frente: P(0.9, d * 0.35), detras: P(0, d + 1.3), arriba: P(-0.6, d) }[plano.luz.lado];
    const [ox, oy] = pos;
    const [tx, ty] = P(0, d);
    partes.push(`<circle cx="${px(ox)}" cy="${px(oy)}" r="11" fill="${LUZ}" stroke="${TINTA}" stroke-width="1.5"/>${plano.luz.lado === 'arriba' ? '' : flecha(ox + (tx - ox) * 0.15, oy + (ty - oy) * 0.15, ox + (tx - ox) * 0.7, oy + (ty - oy) * 0.7, LUZ, 3)}${txt(ox, oy - 16, plano.luz.lado === 'arriba' ? 'luz cenital' : 'luz', { tam: 12, peso: 700, ancla: 'middle' })}`);
  }
  if (pared && !cenital) {
    // The plain wall or cloth behind the subject, 1.5 m back, for the cut-out.
    const [wx1, wy] = P(-anchoVis, d + 1.5), [wx2] = P(anchoVis, d + 1.5);
    partes.push(`<line x1="${px(wx1)}" y1="${px(wy)}" x2="${px(wx2)}" y2="${px(wy)}" stroke="${TINTA}" stroke-width="6"/>${txt((wx1 + wx2) / 2, wy - 12, `fondo: ${pared}`, { tam: 14, peso: 700, ancla: 'middle' })}`);
  }
  if (cenital) return `${partes.join('\n')}</g>`;
  // Camera
  partes.push(`<g id="camara-planta"><rect x="${px(cx - 16)}" y="${px(cy - 6)}" width="32" height="22" rx="3" fill="${TINTA}"/><polygon points="${px(cx - 8)},${px(cy - 6)} ${px(cx + 8)},${px(cy - 6)} ${px(cx + 12)},${px(cy - 16)} ${px(cx - 12)},${px(cy - 16)}" fill="${TINTA}"/></g>`);
  partes.push(txt(cx, cy + 30, `cámara · ${plano.lenteMm} mm`, { tam: 13, peso: 700, ancla: 'middle' }));
  return `${partes.join('\n')}</g>`;
}

function panelAlzado(plano, formato, { x, y, w, h }, objetos = OBJETOS) {
  const d = plano.distanciaM, hc = plano.alturaCamaraM;
  const principal = plano.sujetos.find((s) => s.tipo === 'persona');
  const postura = principal?.postura || 'de-pie';
  const corona = principal ? (postura === 'sentado' ? 1.3 : 1.7) : 0;
  const ojos = ALTURA_OJOS[postura];
  const alt = alturasDelCuadro(plano, objetos);
  const cenital = plano.angulo === 'cenital';
  const m = Math.min((w - 160) / Math.max(1, cenital ? 1.5 : d + 0.6), (h - 50) / Math.max(2.1, hc + 0.4));
  const suelo = y + h - 26;
  const sx = cenital ? x + w / 2 : x + 70 + d * m;
  const camX = cenital ? sx : x + 70;
  const camY = suelo - hc * m;
  const inclin = inclinacionPlano(plano, objetos);
  const vmedia = (campoVisual(plano.lenteMm, formato).vertical * Math.PI) / 360;
  const a = (inclin * Math.PI) / 180;
  const alcance = (cenital ? hc : Math.hypot(d, alt.centro - hc)) * 1.15 * m;
  const rayo = (ang) => [camX + Math.cos(ang) * alcance, camY - Math.sin(ang) * alcance];
  const [r1x, r1y] = rayo(a + vmedia), [r2x, r2y] = rayo(a - vmedia), [cxr, cyr] = rayo(a);
  const partes = [`<clipPath id="alzado-clip"><rect x="${px(x)}" y="${px(y)}" width="${px(w)}" height="${px(h)}"/></clipPath><rect x="${px(x)}" y="${px(y)}" width="${px(w)}" height="${px(h)}" fill="#fff" stroke="${TINTA}" stroke-width="2"/><g clip-path="url(#alzado-clip)">`];
  partes.push(`<line x1="${px(x + 10)}" y1="${px(suelo)}" x2="${px(x + w - 10)}" y2="${px(suelo)}" stroke="${TINTA}" stroke-width="2"/>`);
  partes.push(`<polygon points="${px(camX)},${px(camY)} ${px(r1x)},${px(r1y)} ${px(r2x)},${px(r2y)}" fill="${ACENTO}" fill-opacity="0.08" stroke="${ACENTO}" stroke-width="1.2" stroke-dasharray="6 4"/>`);
  partes.push(`<line x1="${px(camX)}" y1="${px(camY)}" x2="${px(cxr)}" y2="${px(cyr)}" stroke="${ACENTO}" stroke-width="2"/>`);
  if (principal) {
    const top = suelo - corona * m;
    partes.push(`<circle cx="${px(sx)}" cy="${px(top + 0.12 * m)}" r="${px(0.11 * m)}" fill="${CUERPO}"/><line x1="${px(sx)}" y1="${px(top + 0.23 * m)}" x2="${px(sx)}" y2="${px(suelo - (postura === 'sentado' ? 0.48 : 0.9) * m)}" stroke="${CUERPO}" stroke-width="${px(0.2 * m)}" stroke-linecap="round"/>`);
    if (postura === 'sentado') partes.push(`<path d="M${px(sx)},${px(suelo - 0.48 * m)} l${px(-0.42 * m)},0 l0,${px(0.48 * m)}" fill="none" stroke="${CUERPO}" stroke-width="${px(0.13 * m)}"/>`);
    else partes.push(`<line x1="${px(sx)}" y1="${px(suelo - 0.9 * m)}" x2="${px(sx)}" y2="${px(suelo)}" stroke="${CUERPO}" stroke-width="${px(0.14 * m)}"/>`);
    const yo = suelo - ojos * m;
    partes.push(`<line x1="${px(sx + 0.2 * m)}" y1="${px(yo)}" x2="${px(sx + 0.2 * m + 24)}" y2="${px(yo)}" stroke="${GUIA}" stroke-width="1.5"/>${txt(sx + 0.2 * m + 28, yo + 5, `ojos ${metros(ojos)} m`, { tam: 13, color: GUIA })}`);
  } else {
    const o = plano.sujetos.find((s) => s.tipo === 'objeto');
    const med = o ? medidasObjeto(o, objetos) : { ancho: 0.3, alto: 0.3, apoyo: 0.75 };
    if (med.apoyo > 0) partes.push(`<rect x="${px(sx - 0.45 * m)}" y="${px(suelo - med.apoyo * m)}" width="${px(0.9 * m)}" height="${px(Math.max(3, 0.03 * m))}" fill="${MADERA_ALZADO}"/><line x1="${px(sx - 0.4 * m)}" y1="${px(suelo - med.apoyo * m)}" x2="${px(sx - 0.4 * m)}" y2="${px(suelo)}" stroke="${GUIA}" stroke-width="3"/><line x1="${px(sx + 0.4 * m)}" y1="${px(suelo - med.apoyo * m)}" x2="${px(sx + 0.4 * m)}" y2="${px(suelo)}" stroke="${GUIA}" stroke-width="3"/>`);
    const def = (o && objetos[o.forma]) || OBJETOS.generico;
    const ow = Math.max(6, Math.max(med.fondo || 0.1, 0.05) * m), oh = Math.max(4, med.alto * m);
    partes.push(def.frente(sx - ow / 2, suelo - med.apoyo * m - oh, ow, oh, o || {}));
  }
  partes.push(`<g id="camara-alzado"><rect x="${px(camX - 14)}" y="${px(camY - 10)}" width="28" height="20" rx="3" fill="${TINTA}"/></g><line x1="${px(camX)}" y1="${px(camY + 10)}" x2="${px(camX)}" y2="${px(suelo)}" stroke="${TINTA}" stroke-width="1.5" stroke-dasharray="4 4"/>`);
  partes.push(txt(x + 14, y + 24, `cámara ${metros(hc)} m · inclinación ${signo(inclin)}°`, { tam: 14, peso: 700 }));
  return `${partes.join('\n')}</g>`;
}

function datos(plano, formato, objetos = OBJETOS) {
  const e = ESCALAS[plano.escala];
  const campo = campoVisual(plano.lenteMm, formato);
  const vis = cuadroVisible(plano.lenteMm, plano.distanciaM, formato);
  const inclin = inclinacionPlano(plano, objetos);
  const angulo = plano.angulo === 'holandes' ? `holandés ${plano.inclinacionGrados}°` : plano.angulo;
  const luz = plano.luz ? [plano.luz.lado, plano.luz.tipo, plano.luz.kelvin ? `${plano.luz.kelvin} K` : ''].filter(Boolean).join(' · ') : '—';
  return [
    ['Escala', e.nombre],
    ['Ángulo', angulo],
    ['Lente', `${plano.lenteMm} mm (equiv. 35 mm) · campo ${Math.round(campo.horizontal)}° × ${Math.round(campo.vertical)}°`],
    ['Distancia', `${metros(plano.distanciaM)} m${plano.distanciaCalculada ? ' (calculada para la escala)' : ''}`],
    ['Altura cámara', `${metros(plano.alturaCamaraM)} m · inclinación ${signo(inclin)}°`],
    ['Se ve', `${metros(vis.ancho)} m de ancho × ${metros(vis.alto)} m de alto`],
    ['Luz', luz],
    ['Movimiento', `${plano.movimiento} — ${MOVIMIENTO_TEXTO[plano.movimiento]}`],
    ['Texto', plano.zonaTexto]
  ];
}

/** Full reference sheet of one shot (1800×1000). */
export function svgReferenciaPlano(plano, { formato = 'vertical', titulo = '', objetos = OBJETOS } = {}) {
  const e = ESCALAS[plano.escala];
  const zona = { x: 40, y: 110, w: 1060, h: 680 };
  const ar = formato === 'vertical' ? 9 / 16 : 16 / 9;
  let w = zona.w, h = w / ar;
  if (h > zona.h) { h = zona.h; w = h * ar; }
  const fx = zona.x + (zona.w - w) / 2, fy = zona.y;
  const nombre = plano.nombre.length > 34 ? `${plano.nombre.slice(0, 33).trimEnd()}…` : plano.nombre;
  const cabecera = `P${dos(plano.numero)} · ${e.nombre}${nombre ? ` · ${nombre}` : ''}`;
  const filas = datos(plano, formato, objetos);
  // Legend under the frame: who is who, what the camera does, where the light comes from, then the action.
  const quien = leyendaSujetos(plano, objetos).join('   ·   ');
  const camara = `CÁMARA: ${MOVIMIENTO_TEXTO[plano.movimiento]}${vistaDesdeArriba(plano, objetos) ? ' · vista desde arriba' : ''}${plano.luz ? `  ·  LUZ: ${LADO_LUZ[plano.luz.lado]}${plano.luz.tipo ? `, ${plano.luz.tipo}` : ''}${plano.luz.kelvin ? `, ${plano.luz.kelvin} K` : ''}` : ''}`;
  const accion = lineas([plano.accion && `ACCIÓN: ${plano.accion}`, plano.lugar && `LUGAR: ${plano.lugar}`].filter(Boolean).join('   '), 118).slice(0, 3);
  const leyenda = [...lineas(quien, 110).slice(0, 2).map((t) => ({ t, peso: 700 })), { t: camara, peso: 600, color: ACENTO }, ...accion.map((t) => ({ t, peso: 400 }))];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ANCHO}" height="${ALTO}" viewBox="0 0 ${ANCHO} ${ALTO}">
<rect width="${ANCHO}" height="${ALTO}" fill="${FONDO}"/>
<rect width="${ANCHO}" height="70" fill="${TINTA}"/>
${txt(40, 46, cabecera, { tam: 28, peso: 800, color: '#fff' })}
${titulo ? txt(ANCHO - 40, 46, titulo, { tam: 18, peso: 600, color: '#c9d1db', ancla: 'end' }) : ''}
${txt(40, 100, `ENCUADRE · ${formato === 'vertical' ? '9:16' : '16:9'}`, { tam: 15, peso: 800, color: GUIA })}
${dibujarCuadro(plano, { x: fx, y: fy, w, h, guias: true, prefijo: 'lam', objetos })}
${leyenda.map((l, i) => txt(40, fy + h + 30 + i * 23, l.t, { tam: 16, peso: l.peso, color: l.color || TINTA })).join('\n')}
${txt(1140, 100, 'PLANTA · vista desde arriba', { tam: 15, peso: 800, color: GUIA })}
${panelPlanta(plano, formato, { x: 1140, y: 110, w: 620, h: 400 }, objetos)}
${txt(1140, 540, 'ALZADO · vista de lado', { tam: 15, peso: 800, color: GUIA })}
${panelAlzado(plano, formato, { x: 1140, y: 550, w: 620, h: 240 }, objetos)}
${filas.map(([k, v], i) => `${txt(1140, 830 + i * 19, k, { tam: 14, peso: 800, color: GUIA })}${txt(1270, 830 + i * 19, v, { tam: 14, peso: 600 })}`).join('\n')}
</svg>`;
}

/** Only the frame, at the video's aspect, clean (no guides): the composition reference handed to an image model. */
export function svgEncuadre(plano, { formato = 'vertical', objetos = OBJETOS } = {}) {
  const [w, h] = formato === 'vertical' ? [540, 960] : [960, 540];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
${dibujarCuadro(plano, { x: 0, y: 0, w, h, guias: false, prefijo: 'enc', objetos })}
</svg>`;
}

export const TAMANO_LAMINA = { ancho: ANCHO, alto: ALTO };
export const tamanoEncuadre = (formato) => (formato === 'vertical' ? { ancho: 540, alto: 960 } : { ancho: 960, alto: 540 });

const listaPlanos = (ns) => (ns.length === 1 ? `el plano ${ns[0]}` : `los planos ${ns.slice(0, -1).join(', ')} y ${ns.at(-1)}`);
/** Phone zoom closest to a 35 mm-equivalent focal length (26 mm = 1x). */
const zoomMovil = (mm) => { const z = [0.5, 1, 2, 3, 5].reduce((a, b) => (Math.abs(b - mm / 26) < Math.abs(a - mm / 26) ? b : a)); return `${String(z).replace('.', ',')}x`; };

/**
 * Shooting sheet of one take (1800×1000): how to set it up, not how the final frame looks. Big top-down plan, side view,
 * the measures in large type, the light, the plain background and which shots of the script come out of it.
 */
export function svgLaminaRodaje(toma, planosToma, { formato = 'vertical', titulo = '', objetos = OBJETOS, hermanas = [] } = {}) {
  const base = planosToma[0];
  const inclin = inclinacionPlano(base, objetos);
  const luz = base.luz ? `${LADO_LUZ[base.luz.lado]}${base.luz.tipo ? `, ${base.luz.tipo}` : ''}${base.luz.kelvin ? `, ${base.luz.kelvin} K` : ''}` : 'la que indique el plan de rodaje';
  const lineasDatos = [
    ...(toma.posicion ? [{ k: 'POSICIÓN', v: hermanas.length ? `${toma.posicion} · también desde aquí: ${hermanas.join(', ')} (no muevas el móvil)` : `${toma.posicion} · solo esta toma` }] : []),
    { k: 'MÓVIL', v: `a ${metros(base.distanciaM)} m del sujeto, a ${metros(base.alturaCamaraM)} m de altura, inclinación ${signo(inclin)}°, lente ${zoomMovil(base.lenteMm)} (${base.lenteMm} mm)${base.movimiento !== 'fijo' ? ` · ${MOVIMIENTO_TEXTO[base.movimiento]}` : ' · en trípode o apoyo fijo'}` },
    { k: 'EN CUADRO', v: leyendaSujetos(base, objetos).join('  ·  ') || '—' },
    { k: 'LUZ', v: luz },
    { k: 'FONDO', v: toma.fondo || 'el del plan de rodaje' },
    { k: 'PLANOS', v: planosToma.map((p) => `${p.numero} (${ESCALAS[p.escala].nombre.toLowerCase()})`).join(', ') }
  ];
  // A take that serves shots of different scale: say how far to move for each one.
  for (const p of planosToma.slice(1)) {
    if (p.angulo !== base.angulo) lineasDatos.push({ k: 'OJO', v: `el plano ${p.numero} (${p.angulo}) pide otro ángulo que el ${base.numero} (${base.angulo}): mueve el móvil o graba otra toma` });
    if (Math.abs(p.distanciaM - base.distanciaM) / base.distanciaM > 0.3) lineasDatos.push({ k: 'OJO', v: `para el plano ${p.numero} (${ESCALAS[p.escala].nombre.toLowerCase()}) pon el móvil a ${metros(p.distanciaM)} m o graba otra toma: reencuadrar más de 1,3x pierde calidad` });
  }
  if (toma.notas) lineasDatos.push({ k: 'NOTA', v: toma.notas });
  const ar = formato === 'vertical' ? 9 / 16 : 16 / 9;
  let mw = 620, mh = mw / ar;
  if (mh > 330) { mh = 330; mw = mh * ar; }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ANCHO}" height="${ALTO}" viewBox="0 0 ${ANCHO} ${ALTO}">
<rect width="${ANCHO}" height="${ALTO}" fill="${FONDO}"/>
<rect width="${ANCHO}" height="70" fill="${TINTA}"/>
${txt(40, 46, planosToma.length === 1 ? `${toma.id} · Toma · plano ${planosToma[0].numero} · ${ESCALAS[planosToma[0].escala].nombre.toLowerCase()}` : `${toma.id} · Toma · cubre ${listaPlanos(planosToma.map((p) => p.numero))}`, { tam: 28, peso: 800, color: '#fff' })}
${titulo ? txt(ANCHO - 40, 46, titulo, { tam: 18, peso: 600, color: '#c9d1db', ancla: 'end' }) : ''}
${txt(40, 100, 'PLANTA · dónde va cada cosa, vista desde arriba', { tam: 15, peso: 800, color: GUIA })}
${panelPlanta(base, formato, { x: 40, y: 110, w: 1060, h: 560 }, objetos, { pared: toma.fondo && !/^[—-]+$/.test(toma.fondo) ? toma.fondo : '' })}
${txt(1140, 100, 'ALZADO · altura del móvil', { tam: 15, peso: 800, color: GUIA })}
${panelAlzado(base, formato, { x: 1140, y: 110, w: 620, h: 280 }, objetos)}
${txt(1140, 425, 'ASÍ SE VE EN EL MÓVIL', { tam: 15, peso: 800, color: GUIA })}
${dibujarCuadro(base, { x: 1140 + (620 - mw) / 2, y: 435, w: mw, h: mh, guias: false, prefijo: 'rod', objetos })}
${lineasDatos.slice(0, 8).map((l, i) => `${txt(40, 712 + i * 36, l.k, { tam: 19, peso: 800, color: l.k === 'OJO' ? ACENTO : GUIA })}${txt(200, 712 + i * 36, l.v, { tam: 20, peso: 600, color: l.k === 'OJO' ? ACENTO : TINTA })}`).join('\n')}
</svg>`;
}
