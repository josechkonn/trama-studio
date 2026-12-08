// Drawable props for shot references: each class has real dimensions (metres) and two flat vector drawings, seen from
// the front (camera at eye level) and from above (high-angle or overhead shots). A style package can add its own classes
// with SVG drawings (cargarObjetosDeEstilo). Pure except for that loader.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, basename, extname } from 'node:path';

const OSCURO = '#262c35', MEDIO = '#4b5563', CLARO = '#9aa3ae', PANTALLA = '#7fa7c9', PIEL = '#c99a7b', PIEL_SOMBRA = '#a87a5d', PAPEL = '#f2efe6', MADERA = '#8a6a4a';
const p = (n) => +Number(n).toFixed(1);

export const POSES_MANOS = ['teclear', 'clic', 'sostener', 'senalar', 'escribir', 'abiertas'];

function teclas(x, y, w, h, filas, cols, color = MEDIO) {
  const out = [];
  const gx = w / cols, gy = h / filas;
  for (let f = 0; f < filas; f++) for (let c = 0; c < cols; c++) {
    const ancho = f === filas - 1 && c === Math.floor(cols / 2) - 1 ? gx * 3 : gx;
    if (f === filas - 1 && c >= Math.floor(cols / 2) && c < Math.floor(cols / 2) + 2) continue;
    out.push(`<rect x="${p(x + c * gx + gx * 0.1)}" y="${p(y + f * gy + gy * 0.12)}" width="${p(ancho - gx * 0.2)}" height="${p(gy * 0.76)}" rx="${p(gy * 0.15)}" fill="${color}"/>`);
  }
  return out.join('');
}

/** One hand seen from above: palm and four fingers plus thumb; `lado` -1 left hand, 1 right hand; `dedo` extends the index. */
function manoArriba(cx, cy, s, lado, { dedo = false, curva = 0.25 } = {}) {
  const dedos = [];
  for (let i = 0; i < 4; i++) {
    const dx = (i - 1.5) * 0.22 * s * lado;
    const largo = (i === 0 && dedo ? 0.62 : 0.48 - Math.abs(i - 1.5) * 0.06) * s * (1 - curva * 0.4);
    dedos.push(`<rect x="${p(cx + dx - 0.085 * s)}" y="${p(cy - 0.34 * s - largo)}" width="${p(0.17 * s)}" height="${p(largo + 0.1 * s)}" rx="${p(0.085 * s)}" fill="${PIEL}" stroke="${PIEL_SOMBRA}" stroke-width="${p(Math.max(0.6, 0.015 * s))}"/>`);
  }
  const pulgar = `<rect x="${p(cx - lado * 0.5 * s - 0.08 * s)}" y="${p(cy - 0.2 * s)}" width="${p(0.16 * s)}" height="${p(0.42 * s)}" rx="${p(0.08 * s)}" fill="${PIEL}" stroke="${PIEL_SOMBRA}" stroke-width="${p(Math.max(0.6, 0.015 * s))}" transform="rotate(${lado * 35} ${p(cx - lado * 0.5 * s)} ${p(cy)})"/>`;
  const palma = `<rect x="${p(cx - 0.45 * s)}" y="${p(cy - 0.38 * s)}" width="${p(0.9 * s)}" height="${p(0.8 * s)}" rx="${p(0.3 * s)}" fill="${PIEL}" stroke="${PIEL_SOMBRA}" stroke-width="${p(Math.max(0.6, 0.015 * s))}"/>`;
  const muneca = `<rect x="${p(cx - 0.32 * s)}" y="${p(cy + 0.3 * s)}" width="${p(0.64 * s)}" height="${p(0.6 * s)}" fill="${PIEL_SOMBRA}"/>`;
  return `${muneca}${dedos.join('')}${palma}${pulgar}`;
}

/** One hand seen from the front, resting or pressing (fingers down). */
function manoFrente(cx, base, s, lado, { abierta = false, dedo = false } = {}) {
  const dedos = [];
  for (let i = 0; i < 4; i++) {
    const dx = (i - 1.5) * 0.2 * s * lado;
    const largo = (abierta ? 0.55 : 0.3) * s + (dedo && i === 0 ? 0.12 * s : 0);
    dedos.push(`<rect x="${p(cx + dx - 0.08 * s)}" y="${p(base - largo)}" width="${p(0.16 * s)}" height="${p(largo)}" rx="${p(0.08 * s)}" fill="${PIEL}" stroke="${PIEL_SOMBRA}" stroke-width="${p(Math.max(0.6, 0.015 * s))}"/>`);
  }
  const dorso = `<path d="M${p(cx - 0.42 * s)},${p(base - 0.22 * s)} Q${p(cx)},${p(base - 0.62 * s)} ${p(cx + 0.42 * s)},${p(base - 0.22 * s)} L${p(cx + 0.3 * s)},${p(base - 0.05 * s)} L${p(cx - 0.3 * s)},${p(base - 0.05 * s)} Z" fill="${PIEL}" stroke="${PIEL_SOMBRA}" stroke-width="${p(Math.max(0.6, 0.015 * s))}"/>`;
  const brazo = `<path d="M${p(cx - 0.28 * s)},${p(base - 0.45 * s)} L${p(cx - lado * 0.9 * s - 0.3 * s)},${p(base - 1.3 * s)} L${p(cx - lado * 0.9 * s + 0.3 * s)},${p(base - 1.45 * s)} L${p(cx + 0.28 * s)},${p(base - 0.5 * s)} Z" fill="${MEDIO}"/>`;
  return `${brazo}${dorso}${dedos.join('')}`;
}

/**
 * Built-in classes. `dims` in metres: ancho (left-right), alto (up-down), fondo (front-back). `apoyo`: height of the
 * surface it rests on in a front view (0.75 = desk). Each drawing receives the box it fills and the subject's pose.
 */
export const OBJETOS = {
  manos: {
    nombre: 'manos', ingles: 'hands', dims: { ancho: 0.34, alto: 0.12, fondo: 0.2 }, apoyo: 0.78,
    // One hand on a mouse or pointing is much smaller than two hands on a keyboard.
    dimsPorPose: { clic: { ancho: 0.11, alto: 0.05, fondo: 0.18 }, senalar: { ancho: 0.11, alto: 0.08, fondo: 0.18 } },
    frente: (x, y, w, h, s) => {
      const t = w / 2.4;
      const abierta = s.pose === 'abiertas' || s.pose === 'sostener';
      if (s.pose === 'clic' || s.pose === 'senalar') {
        // Side view of a hand resting on the mouse: palm dome, index finger forward, wrist going back.
        const bx = x + w * 0.5, base = y + h;
        return `<path d="M${p(bx - w * 0.28)},${p(base)} Q${p(bx - w * 0.2)},${p(base - h * 1.25)} ${p(bx + w * 0.12)},${p(base - h * 1.05)} Q${p(bx + w * 0.3)},${p(base - h * 0.9)} ${p(bx + w * 0.3)},${p(base - h * 0.35)} L${p(bx + w * 0.3)},${p(base)} Z" fill="${PIEL}" stroke="${PIEL_SOMBRA}" stroke-width="2"/><rect x="${p(bx - w * 0.36)}" y="${p(base - h * 0.32)}" width="${p(w * 0.22)}" height="${p(h * 0.3)}" rx="${p(h * 0.15)}" fill="${PIEL}" stroke="${PIEL_SOMBRA}" stroke-width="2"/><path d="M${p(bx + w * 0.25)},${p(base - h * 0.9)} L${p(x + w * 1.1)},${p(base - h * 1.3)} L${p(x + w * 1.1)},${p(base - h * 0.2)} L${p(bx + w * 0.3)},${p(base - h * 0.2)} Z" fill="${MEDIO}"/>`;
      }
      return `${manoFrente(x + w * 0.27, y + h, t, -1, { abierta })}${manoFrente(x + w * 0.73, y + h, t, 1, { abierta })}`;
    },
    arriba: (x, y, w, h, s) => {
      const t = Math.min(w / 2.6, h / 1.9);
      if (s.pose === 'clic' || s.pose === 'senalar') return manoArriba(x + w * 0.55, y + h * 0.55, t * 1.3, 1, { dedo: true, curva: 0.1 });
      if (s.pose === 'escribir') return `${manoArriba(x + w * 0.3, y + h * 0.6, t, -1, { curva: 0.4 })}${manoArriba(x + w * 0.72, y + h * 0.5, t, 1, { curva: 0.6 })}<line x1="${p(x + w * 0.7)}" y1="${p(y + h * 0.15)}" x2="${p(x + w * 0.82)}" y2="${p(y + h * 0.55)}" stroke="${OSCURO}" stroke-width="${p(t * 0.08)}" stroke-linecap="round"/>`;
      const curva = s.pose === 'teclear' ? 0.5 : 0.1;
      return `${manoArriba(x + w * 0.28, y + h * 0.58, t, -1, { curva })}${manoArriba(x + w * 0.72, y + h * 0.58, t, 1, { curva })}`;
    }
  },
  teclado: {
    nombre: 'teclado', ingles: 'mechanical keyboard', dims: { ancho: 0.44, alto: 0.035, fondo: 0.14 }, apoyo: 0.75,
    frente: (x, y, w, h) => `<path d="M${p(x)},${p(y + h)} L${p(x + w * 0.03)},${p(y)} L${p(x + w * 0.97)},${p(y)} L${p(x + w)},${p(y + h)} Z" fill="${OSCURO}"/><rect x="${p(x + w * 0.05)}" y="${p(y + h * 0.1)}" width="${p(w * 0.9)}" height="${p(h * 0.35)}" fill="${MEDIO}"/>`,
    arriba: (x, y, w, h) => `<rect x="${p(x)}" y="${p(y)}" width="${p(w)}" height="${p(h)}" rx="${p(h * 0.06)}" fill="${OSCURO}"/>${teclas(x + w * 0.03, y + h * 0.08, w * 0.94, h * 0.84, 5, 15)}`
  },
  raton: {
    nombre: 'ratón', ingles: 'computer mouse', dims: { ancho: 0.065, alto: 0.04, fondo: 0.115 }, apoyo: 0.75,
    frente: (x, y, w, h) => `<path d="M${p(x)},${p(y + h)} Q${p(x)},${p(y)} ${p(x + w / 2)},${p(y)} Q${p(x + w)},${p(y)} ${p(x + w)},${p(y + h)} Z" fill="${OSCURO}"/>`,
    arriba: (x, y, w, h) => `<ellipse cx="${p(x + w / 2)}" cy="${p(y + h / 2)}" rx="${p(w / 2)}" ry="${p(h / 2)}" fill="${OSCURO}"/><line x1="${p(x + w / 2)}" y1="${p(y)}" x2="${p(x + w / 2)}" y2="${p(y + h * 0.42)}" stroke="${CLARO}" stroke-width="${p(Math.max(1, w * 0.04))}"/><rect x="${p(x + w * 0.44)}" y="${p(y + h * 0.14)}" width="${p(w * 0.12)}" height="${p(h * 0.16)}" rx="${p(w * 0.06)}" fill="${CLARO}"/>`
  },
  monitor: {
    nombre: 'monitor', ingles: 'desktop monitor', dims: { ancho: 0.56, alto: 0.46, fondo: 0.2 }, apoyo: 0.75,
    frente: (x, y, w, h) => `<rect x="${p(x + w * 0.44)}" y="${p(y + h * 0.7)}" width="${p(w * 0.12)}" height="${p(h * 0.26)}" fill="${MEDIO}"/><rect x="${p(x + w * 0.3)}" y="${p(y + h * 0.95)}" width="${p(w * 0.4)}" height="${p(h * 0.05)}" rx="${p(h * 0.02)}" fill="${MEDIO}"/><rect x="${p(x)}" y="${p(y)}" width="${p(w)}" height="${p(h * 0.72)}" rx="${p(w * 0.015)}" fill="${OSCURO}"/><rect x="${p(x + w * 0.025)}" y="${p(y + h * 0.03)}" width="${p(w * 0.95)}" height="${p(h * 0.64)}" fill="${PANTALLA}"/>${[0.15, 0.27, 0.39, 0.51].map((f, i) => `<rect x="${p(x + w * (i % 2 ? 0.3 : 0.08))}" y="${p(y + h * f)}" width="${p(w * 0.55)}" height="${p(h * 0.06)}" rx="${p(h * 0.02)}" fill="#eef3f8" opacity="0.85"/>`).join('')}`,
    arriba: (x, y, w, h) => `<rect x="${p(x)}" y="${p(y + h * 0.1)}" width="${p(w)}" height="${p(h * 0.18)}" rx="${p(h * 0.05)}" fill="${OSCURO}"/><rect x="${p(x + w * 0.38)}" y="${p(y + h * 0.28)}" width="${p(w * 0.24)}" height="${p(h * 0.5)}" fill="${MEDIO}"/>`
  },
  portatil: {
    nombre: 'portátil', ingles: 'open laptop', dims: { ancho: 0.32, alto: 0.22, fondo: 0.22 }, apoyo: 0.75,
    frente: (x, y, w, h) => `<rect x="${p(x + w * 0.04)}" y="${p(y)}" width="${p(w * 0.92)}" height="${p(h * 0.88)}" rx="${p(w * 0.02)}" fill="${OSCURO}"/><rect x="${p(x + w * 0.08)}" y="${p(y + h * 0.05)}" width="${p(w * 0.84)}" height="${p(h * 0.76)}" fill="${PANTALLA}"/><rect x="${p(x)}" y="${p(y + h * 0.88)}" width="${p(w)}" height="${p(h * 0.12)}" rx="${p(h * 0.04)}" fill="${MEDIO}"/>`,
    arriba: (x, y, w, h) => `<rect x="${p(x)}" y="${p(y)}" width="${p(w)}" height="${p(h * 0.12)}" fill="${OSCURO}"/><rect x="${p(x)}" y="${p(y + h * 0.12)}" width="${p(w)}" height="${p(h * 0.88)}" rx="${p(w * 0.02)}" fill="${MEDIO}"/>${teclas(x + w * 0.08, y + h * 0.2, w * 0.84, h * 0.4, 4, 12, OSCURO)}<rect x="${p(x + w * 0.35)}" y="${p(y + h * 0.66)}" width="${p(w * 0.3)}" height="${p(h * 0.24)}" rx="${p(h * 0.03)}" fill="${CLARO}"/>`
  },
  movil: {
    nombre: 'móvil', ingles: 'smartphone', dims: { ancho: 0.075, alto: 0.155, fondo: 0.008 }, apoyo: 0.75,
    frente: (x, y, w, h) => `<rect x="${p(x)}" y="${p(y)}" width="${p(w)}" height="${p(h)}" rx="${p(w * 0.15)}" fill="${OSCURO}"/><rect x="${p(x + w * 0.07)}" y="${p(y + h * 0.04)}" width="${p(w * 0.86)}" height="${p(h * 0.92)}" rx="${p(w * 0.1)}" fill="${PANTALLA}"/>`,
    arriba: (x, y, w, h) => `<rect x="${p(x)}" y="${p(y)}" width="${p(w)}" height="${p(h)}" rx="${p(w * 0.15)}" fill="${OSCURO}"/><rect x="${p(x + w * 0.07)}" y="${p(y + h * 0.04)}" width="${p(w * 0.86)}" height="${p(h * 0.92)}" rx="${p(w * 0.1)}" fill="${PANTALLA}"/>`
  },
  papeles: {
    nombre: 'papeles', ingles: 'sheets of paper with handwritten notes', dims: { ancho: 0.24, alto: 0.01, fondo: 0.3 }, apoyo: 0.75,
    frente: (x, y, w, h) => `<path d="M${p(x)},${p(y + h)} L${p(x + w * 0.1)},${p(y)} L${p(x + w)},${p(y + h * 0.2)} L${p(x + w * 0.92)},${p(y + h)} Z" fill="${PAPEL}" stroke="${CLARO}"/>`,
    arriba: (x, y, w, h) => `<rect x="${p(x + w * 0.06)}" y="${p(y + h * 0.04)}" width="${p(w * 0.9)}" height="${p(h * 0.92)}" fill="#e2ded3" transform="rotate(-4 ${p(x + w / 2)} ${p(y + h / 2)})"/><rect x="${p(x)}" y="${p(y)}" width="${p(w * 0.9)}" height="${p(h * 0.92)}" fill="${PAPEL}" stroke="${CLARO}"/>${Array.from({ length: 9 }, (_, i) => `<line x1="${p(x + w * 0.08)}" y1="${p(y + h * (0.12 + i * 0.085))}" x2="${p(x + w * (0.55 + (i % 3) * 0.1))}" y2="${p(y + h * (0.12 + i * 0.085))}" stroke="${CLARO}" stroke-width="${p(Math.max(1, h * 0.012))}"/>`).join('')}`
  },
  cuaderno: {
    nombre: 'cuaderno', ingles: 'open notebook', dims: { ancho: 0.3, alto: 0.02, fondo: 0.21 }, apoyo: 0.75,
    frente: (x, y, w, h) => `<rect x="${p(x)}" y="${p(y)}" width="${p(w)}" height="${p(h)}" fill="${PAPEL}" stroke="${MEDIO}"/>`,
    arriba: (x, y, w, h) => `<rect x="${p(x)}" y="${p(y)}" width="${p(w)}" height="${p(h)}" rx="${p(h * 0.03)}" fill="${PAPEL}" stroke="${MEDIO}" stroke-width="2"/><line x1="${p(x + w / 2)}" y1="${p(y)}" x2="${p(x + w / 2)}" y2="${p(y + h)}" stroke="${MEDIO}" stroke-width="2"/>${Array.from({ length: 7 }, (_, i) => `<line x1="${p(x + w * 0.56)}" y1="${p(y + h * (0.15 + i * 0.11))}" x2="${p(x + w * 0.92)}" y2="${p(y + h * (0.15 + i * 0.11))}" stroke="${CLARO}"/>`).join('')}`
  },
  taza: {
    nombre: 'taza', ingles: 'coffee mug', dims: { ancho: 0.09, alto: 0.1, fondo: 0.09 }, apoyo: 0.75,
    frente: (x, y, w, h) => `<rect x="${p(x)}" y="${p(y)}" width="${p(w * 0.8)}" height="${p(h)}" rx="${p(w * 0.08)}" fill="${CLARO}"/><path d="M${p(x + w * 0.8)},${p(y + h * 0.25)} q${p(w * 0.22)},0 ${p(w * 0.2)},${p(h * 0.3)} q0,${p(h * 0.25)} ${p(-w * 0.2)},${p(h * 0.25)}" fill="none" stroke="${CLARO}" stroke-width="${p(w * 0.08)}"/>`,
    arriba: (x, y, w, h) => `<circle cx="${p(x + w / 2)}" cy="${p(y + h / 2)}" r="${p(Math.min(w, h) / 2)}" fill="${CLARO}"/><circle cx="${p(x + w / 2)}" cy="${p(y + h / 2)}" r="${p(Math.min(w, h) * 0.38)}" fill="#5b3b28"/>`
  },
  lampara: {
    nombre: 'lámpara', ingles: 'desk lamp', dims: { ancho: 0.2, alto: 0.45, fondo: 0.2 }, apoyo: 0.75,
    frente: (x, y, w, h) => `<rect x="${p(x + w * 0.2)}" y="${p(y + h * 0.94)}" width="${p(w * 0.6)}" height="${p(h * 0.06)}" fill="${OSCURO}"/><path d="M${p(x + w / 2)},${p(y + h * 0.94)} L${p(x + w * 0.35)},${p(y + h * 0.4)} L${p(x + w * 0.7)},${p(y + h * 0.18)}" fill="none" stroke="${OSCURO}" stroke-width="${p(w * 0.05)}"/><path d="M${p(x + w * 0.55)},${p(y + h * 0.1)} L${p(x + w)},${p(y + h * 0.05)} L${p(x + w * 0.95)},${p(y + h * 0.32)} Z" fill="${OSCURO}"/><circle cx="${p(x + w * 0.9)}" cy="${p(y + h * 0.3)}" r="${p(w * 0.08)}" fill="#ffd27a"/>`,
    arriba: (x, y, w, h) => `<circle cx="${p(x + w / 2)}" cy="${p(y + h / 2)}" r="${p(Math.min(w, h) * 0.3)}" fill="${OSCURO}"/><circle cx="${p(x + w * 0.7)}" cy="${p(y + h * 0.3)}" r="${p(Math.min(w, h) * 0.22)}" fill="#ffd27a" stroke="${OSCURO}"/>`
  },
  escritorio: {
    nombre: 'escritorio', ingles: 'desk', dims: { ancho: 1.2, alto: 0.75, fondo: 0.6 }, apoyo: 0,
    frente: (x, y, w, h) => `<rect x="${p(x)}" y="${p(y)}" width="${p(w)}" height="${p(h * 0.06)}" fill="${MADERA}"/><rect x="${p(x + w * 0.03)}" y="${p(y + h * 0.06)}" width="${p(w * 0.04)}" height="${p(h * 0.94)}" fill="${MEDIO}"/><rect x="${p(x + w * 0.93)}" y="${p(y + h * 0.06)}" width="${p(w * 0.04)}" height="${p(h * 0.94)}" fill="${MEDIO}"/>`,
    arriba: (x, y, w, h) => `<rect x="${p(x)}" y="${p(y)}" width="${p(w)}" height="${p(h)}" fill="${MADERA}" opacity="0.55"/>`
  },
  silla: {
    nombre: 'silla', ingles: 'office chair', dims: { ancho: 0.55, alto: 1.0, fondo: 0.55 }, apoyo: 0,
    frente: (x, y, w, h) => `<rect x="${p(x + w * 0.15)}" y="${p(y)}" width="${p(w * 0.7)}" height="${p(h * 0.45)}" rx="${p(w * 0.1)}" fill="${OSCURO}"/><rect x="${p(x)}" y="${p(y + h * 0.48)}" width="${p(w)}" height="${p(h * 0.08)}" rx="${p(h * 0.03)}" fill="${OSCURO}"/><rect x="${p(x + w * 0.46)}" y="${p(y + h * 0.56)}" width="${p(w * 0.08)}" height="${p(h * 0.36)}" fill="${MEDIO}"/><rect x="${p(x + w * 0.1)}" y="${p(y + h * 0.92)}" width="${p(w * 0.8)}" height="${p(h * 0.05)}" fill="${MEDIO}"/>`,
    arriba: (x, y, w, h) => `<circle cx="${p(x + w / 2)}" cy="${p(y + h / 2)}" r="${p(Math.min(w, h) * 0.45)}" fill="${OSCURO}"/>`
  },
  libro: {
    nombre: 'libro', ingles: 'book', dims: { ancho: 0.16, alto: 0.24, fondo: 0.03 }, apoyo: 0.75,
    frente: (x, y, w, h) => `<rect x="${p(x)}" y="${p(y)}" width="${p(w)}" height="${p(h)}" rx="${p(w * 0.03)}" fill="#6b3f3f"/><rect x="${p(x + w * 0.1)}" y="${p(y + h * 0.15)}" width="${p(w * 0.8)}" height="${p(h * 0.08)}" fill="${PAPEL}" opacity="0.8"/>`,
    arriba: (x, y, w, h) => `<rect x="${p(x)}" y="${p(y)}" width="${p(w)}" height="${p(h)}" fill="#6b3f3f"/>`
  },
  generico: {
    nombre: 'objeto', ingles: 'object', dims: { ancho: 0.25, alto: 0.25, fondo: 0.25 }, apoyo: 0.75,
    frente: (x, y, w, h) => `<rect x="${p(x)}" y="${p(y)}" width="${p(w)}" height="${p(h)}" rx="${p(Math.min(w, h) * 0.1)}" fill="#7b8794" stroke="${OSCURO}" stroke-width="2"/>`,
    arriba: (x, y, w, h) => `<rect x="${p(x)}" y="${p(y)}" width="${p(w)}" height="${p(h)}" rx="${p(Math.min(w, h) * 0.1)}" fill="#7b8794" stroke="${OSCURO}" stroke-width="2"/>`
  }
};

/** Guess a class from free text (the label): «teclado y manos» → teclado. Hands are listed separately on purpose. */
export function formaPorTexto(texto = '') {
  const t = String(texto).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const pistas = [['teclado', 'teclado'], ['raton', 'raton'], ['monitor', 'monitor'], ['pantalla', 'monitor'], ['portatil', 'portatil'], ['laptop', 'portatil'], ['movil', 'movil'], ['telefono', 'movil'], ['celular', 'movil'], ['hoja', 'papeles'], ['papel', 'papeles'], ['nota', 'papeles'], ['pagina', 'papeles'], ['cuaderno', 'cuaderno'], ['libreta', 'cuaderno'], ['taza', 'taza'], ['cafe', 'taza'], ['lampara', 'lampara'], ['escritorio', 'escritorio'], ['mesa', 'escritorio'], ['silla', 'silla'], ['libro', 'libro'], ['mano', 'manos'], ['dedo', 'manos']];
  return pistas.find(([k]) => t.includes(k))?.[1] || 'generico';
}

const ID_CLASE = /^[a-z][a-z0-9-]{1,39}$/;

/**
 * Classes a style package adds: <estilo>/referencias/objetos.json {clase: {nombre, ingles, ancho, alto, fondo, apoyo}}
 * with <clase>.svg (front) and optional <clase>-arriba.svg (top) in the same folder. Invalid entries are skipped.
 */
export function cargarObjetosDeEstilo(dirEstilo) {
  const dir = dirEstilo ? join(dirEstilo, 'referencias') : '';
  if (!dir || !existsSync(join(dir, 'objetos.json'))) return {};
  let def = {};
  try { def = JSON.parse(readFileSync(join(dir, 'objetos.json'), 'utf8')) || {}; } catch { return {}; }
  const svgs = new Set(existsSync(dir) ? readdirSync(dir).filter((f) => extname(f) === '.svg').map((f) => basename(f, '.svg')) : []);
  const salida = {};
  for (const [clase, d] of Object.entries(def)) {
    if (!ID_CLASE.test(clase) || !svgs.has(clase) || typeof d !== 'object' || !d) continue;
    const num = (v, def0) => (typeof v === 'number' && v > 0 && v < 20 ? v : def0);
    const datos = (f) => `data:image/svg+xml;base64,${readFileSync(join(dir, `${f}.svg`)).toString('base64')}`;
    const frente = datos(clase);
    const arriba = svgs.has(`${clase}-arriba`) ? datos(`${clase}-arriba`) : frente;
    const imagen = (uri) => (x, y, w, h) => `<image href="${uri}" x="${p(x)}" y="${p(y)}" width="${p(w)}" height="${p(h)}" preserveAspectRatio="xMidYMid meet"/>`;
    salida[clase] = {
      nombre: String(d.nombre || clase).slice(0, 40),
      ingles: String(d.ingles || d.nombre || clase).slice(0, 80),
      dims: { ancho: num(d.ancho, 0.3), alto: num(d.alto, 0.3), fondo: num(d.fondo, 0.3) },
      apoyo: typeof d.apoyo === 'number' && d.apoyo >= 0 && d.apoyo < 5 ? d.apoyo : 0.75,
      frente: imagen(frente),
      arriba: imagen(arriba),
      delEstilo: true
    };
  }
  return salida;
}
