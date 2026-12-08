// Motor determinista de keyframes, curvas Bézier y resortes (pure ESM, sin imports de Node).
// Compatible tanto con el servidor Node/tests como con el bundle de Remotion/navegador.

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

function resolverCubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  const sampleDerivX = (t) => (3 * ax * t + 2 * bx) * t + cx;

  return (u) => {
    const x = clamp01(u);
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = sampleX(t) - x;
      if (Math.abs(err) < 1e-6) break;
      const d = sampleDerivX(t);
      if (Math.abs(d) < 1e-6) break;
      t = clamp01(t - err / d);
    }
    return sampleY(t);
  };
}

function evaluarResorte(u, { stiffness = 170, damping = 26, mass = 1 } = {}) {
  const t = clamp01(u);
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const w0 = Math.sqrt(Math.max(1, stiffness) / Math.max(0.05, mass));
  const zeta = Math.max(0.05, damping) / (2 * Math.sqrt(Math.max(1, stiffness) * Math.max(0.05, mass)));
  // Escala temporal normalizada para que el resorte converja dentro de [0, 1]
  const tau = t * (4.5 / Math.max(0.25, zeta));
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const val = 1 - Math.exp(-zeta * w0 * (tau / w0)) * (
      Math.cos((wd / w0) * tau) + (zeta / Math.sqrt(1 - zeta * zeta)) * Math.sin((wd / w0) * tau)
    );
    return t > 0.98 ? val + (1 - val) * ((t - 0.98) / 0.02) : val;
  }
  const val = 1 - Math.exp(-tau) * (1 + tau);
  return t > 0.98 ? val + (1 - val) * ((t - 0.98) / 0.02) : val;
}

export const EASINGS = {
  linear: (u) => clamp01(u),
  'ease-in': (u) => { const x = clamp01(u); return x * x * x; },
  'ease-out': (u) => { const x = clamp01(u); return 1 - Math.pow(1 - x, 3); },
  'ease-in-out': (u) => {
    const x = clamp01(u);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  },
  hold: (u) => (u >= 1 ? 1 : 0),
  step: (u) => (u >= 1 ? 1 : 0),
  spring: (u, opts) => evaluarResorte(u, opts)
};

function aplicarEasing(easing, u, springOpts) {
  if (Array.isArray(easing) && easing.length === 4 && easing.every((n) => typeof n === 'number' && Number.isFinite(n))) {
    return resolverCubicBezier(easing[0], easing[1], easing[2], easing[3])(u);
  }
  if (easing === 'spring') return EASINGS.spring(u, springOpts);
  const fn = typeof easing === 'string' && EASINGS[easing] ? EASINGS[easing] : EASINGS.linear;
  return fn(u);
}

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function parsearHex(hex) {
  const m = HEX_RE.exec(String(hex || '').trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16)
  ];
}

function aHex([r, g, b]) {
  const c = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function interpolarValor(a, b, factor) {
  if (typeof a === 'number' && typeof b === 'number') {
    return a + (b - a) * factor;
  }
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) {
    return a.map((v, i) => (typeof v === 'number' && typeof b[i] === 'number' ? v + (b[i] - v) * factor : (factor >= 1 ? b[i] : v)));
  }
  const rgbA = typeof a === 'string' ? parsearHex(a) : null;
  const rgbB = typeof b === 'string' ? parsearHex(b) : null;
  if (rgbA && rgbB) {
    return aHex([
      rgbA[0] + (rgbB[0] - rgbA[0]) * factor,
      rgbA[1] + (rgbB[1] - rgbA[1]) * factor,
      rgbA[2] + (rgbB[2] - rgbA[2]) * factor
    ]);
  }
  return factor >= 1 ? b : a;
}

export function esPistaKeyframes(val) {
  return Boolean(
    val !== null &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    Array.isArray(val.keyframes) &&
    val.keyframes.length > 0
  );
}

export function evaluarPista(val, tiempoSeg = 0) {
  if (!esPistaKeyframes(val)) return val;
  const kfs = [...val.keyframes]
    .filter((k) => k && typeof k.t === 'number' && Number.isFinite(k.t))
    .sort((a, b) => a.t - b.t);
  if (!kfs.length) return undefined;
  const t = Number.isFinite(tiempoSeg) ? tiempoSeg : 0;
  if (t <= kfs[0].t) return kfs[0].v;
  if (t >= kfs[kfs.length - 1].t) return kfs[kfs.length - 1].v;

  for (let i = 0; i < kfs.length - 1; i++) {
    const k0 = kfs[i];
    const k1 = kfs[i + 1];
    if (t >= k0.t && t <= k1.t) {
      const span = k1.t - k0.t;
      if (span <= 0) return k1.v;
      const u = (t - k0.t) / span;
      if (k0.easing === 'hold' || k0.easing === 'step') return k0.v;
      const factor = aplicarEasing(k0.easing, u, k0.spring);
      return interpolarValor(k0.v, k1.v, factor);
    }
  }
  return kfs[kfs.length - 1].v;
}

export function evaluarPropiedades(obj, tiempoSeg = 0) {
  if (obj === null || obj === undefined || typeof obj !== 'object') return obj;
  if (esPistaKeyframes(obj)) return evaluarPista(obj, tiempoSeg);
  if (Array.isArray(obj)) return obj.map((item) => evaluarPropiedades(item, tiempoSeg));
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] = evaluarPropiedades(v, tiempoSeg);
  }
  return out;
}
