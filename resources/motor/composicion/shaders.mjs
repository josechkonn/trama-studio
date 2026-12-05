// Librería de shaders GLSL deterministas y utilidades puras de color grading / cámara CSS 3D.
// Pure ESM (sin imports de Node ni React) para compartir entre tests, Node y Remotion.

export const VERTEX_SHADER_FULLSCREEN = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const SHADERS_GLSL = {
  grain: `
precision mediump float;
varying vec2 vUv;
uniform float uTime;
uniform float uFrame;
uniform float uIntensity;
uniform vec2 uResolution;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 px = vUv * max(uResolution, vec2(1.0));
  float n = hash12(px + fract(uFrame * 0.6180339) * 1000.0);
  float grain = (n - 0.5) * 2.0;
  float alpha = clamp(abs(grain) * 0.28 * uIntensity, 0.0, 0.65);
  vec3 col = grain > 0.0 ? vec3(0.95) : vec3(0.05);
  gl_FragColor = vec4(col, alpha);
}
`,

  vignette: `
precision mediump float;
varying vec2 vUv;
uniform float uIntensity;

void main() {
  vec2 d = (vUv - 0.5) * 2.0;
  float dist = length(d * vec2(1.0, 0.92));
  float vig = smoothstep(0.55, 1.42, dist);
  float alpha = clamp(vig * 0.85 * uIntensity, 0.0, 0.95);
  gl_FragColor = vec4(0.02, 0.02, 0.03, alpha);
}
`,

  'chromatic-aberration': `
precision mediump float;
varying vec2 vUv;
uniform float uIntensity;

void main() {
  vec2 d = vUv - 0.5;
  float edge = smoothstep(0.28, 0.82, length(d));
  float angle = atan(d.y, d.x);
  vec3 fringe = vec3(
    0.5 + 0.5 * cos(angle),
    0.15,
    0.5 + 0.5 * sin(angle + 1.57)
  );
  float alpha = clamp(edge * 0.26 * uIntensity, 0.0, 0.5);
  gl_FragColor = vec4(fringe, alpha);
}
`,

  bloom: `
precision mediump float;
varying vec2 vUv;
uniform float uIntensity;

void main() {
  vec2 d = vUv - 0.5;
  float glow = exp(-dot(d, d) * 3.2);
  float alpha = clamp(glow * 0.28 * uIntensity, 0.0, 0.55);
  gl_FragColor = vec4(1.0, 0.96, 0.9, alpha);
}
`,

  halation: `
precision mediump float;
varying vec2 vUv;
uniform float uIntensity;

void main() {
  vec2 d = vUv - 0.5;
  float glow = exp(-dot(d, d) * 2.4);
  float alpha = clamp(glow * 0.30 * uIntensity, 0.0, 0.6);
  gl_FragColor = vec4(1.0, 0.42, 0.22, alpha);
}
`,

  glitch: `
precision mediump float;
varying vec2 vUv;
uniform float uFrame;
uniform float uIntensity;

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

void main() {
  float band = floor(vUv.y * 28.0);
  float r = hash11(band + floor(uFrame * 0.5) * 13.7);
  float active = step(1.0 - clamp(0.28 * uIntensity, 0.05, 0.6), r);
  float shift = hash11(band * 3.1 + uFrame);
  vec3 col = shift > 0.5 ? vec3(0.0, 0.95, 1.0) : vec3(1.0, 0.12, 0.45);
  float alpha = active * 0.38 * uIntensity;
  gl_FragColor = vec4(col, alpha);
}
`,

  crt: `
precision mediump float;
varying vec2 vUv;
uniform float uIntensity;
uniform vec2 uResolution;

void main() {
  float h = max(uResolution.y, 480.0);
  float scan = 0.5 + 0.5 * sin(vUv.y * h * 1.15);
  vec2 d = (vUv - 0.5) * 2.0;
  float edge = smoothstep(0.65, 1.38, length(d));
  float dark = mix(1.0 - scan, 1.0, edge * 0.7);
  float alpha = clamp(dark * 0.34 * uIntensity, 0.0, 0.7);
  gl_FragColor = vec4(0.02, 0.04, 0.03, alpha);
}
`,

  'radial-blur': `
precision mediump float;
varying vec2 vUv;
uniform float uIntensity;

void main() {
  vec2 d = vUv - 0.5;
  float r = length(d);
  float streak = smoothstep(0.2, 0.75, r);
  float alpha = clamp(streak * 0.22 * uIntensity, 0.0, 0.48);
  gl_FragColor = vec4(0.92, 0.95, 1.0, alpha);
}
`,

  'color-grading': `
precision mediump float;
varying vec2 vUv;
uniform float uIntensity;

void main() {
  float grad = smoothstep(0.0, 1.0, vUv.y);
  vec3 teal = vec3(0.04, 0.24, 0.30);
  vec3 warm = vec3(0.32, 0.18, 0.06);
  vec3 col = mix(teal, warm, grad);
  gl_FragColor = vec4(col, clamp(0.18 * uIntensity, 0.0, 0.45));
}
`,

  pixelate: `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTexture;
uniform vec2 uResolution;
uniform float uIntensity;
uniform float uPixelSize;

void main() {
  float px = max(2.0, (uPixelSize > 0.0 ? uPixelSize : 14.0) * max(0.1, uIntensity));
  vec2 res = max(uResolution, vec2(1.0));
  vec2 stepUv = px / res;
  vec2 uv = floor(vUv / stepUv) * stepUv + stepUv * 0.5;
  gl_FragColor = texture2D(uTexture, clamp(uv, 0.0, 1.0));
}
`,

  displace: `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTexture;
uniform float uTime;
uniform float uIntensity;

void main() {
  float amp = 0.025 * uIntensity;
  vec2 offset = vec2(
    sin(vUv.y * 14.0 + uTime * 3.0) * amp,
    cos(vUv.x * 12.0 + uTime * 2.4) * amp
  );
  gl_FragColor = texture2D(uTexture, clamp(vUv + offset, 0.0, 1.0));
}
`,

  'rgb-split': `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTexture;
uniform float uIntensity;
uniform float uAngle;

void main() {
  float shift = 0.015 * uIntensity;
  vec2 dir = vec2(cos(uAngle), sin(uAngle)) * shift;
  float r = texture2D(uTexture, clamp(vUv + dir, 0.0, 1.0)).r;
  float g = texture2D(uTexture, vUv).g;
  float b = texture2D(uTexture, clamp(vUv - dir, 0.0, 1.0)).b;
  float a = texture2D(uTexture, vUv).a;
  gl_FragColor = vec4(r, g, b, a);
}
`,

  'directional-blur': `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTexture;
uniform float uIntensity;
uniform float uAngle;

void main() {
  vec2 dir = vec2(cos(uAngle), sin(uAngle)) * 0.018 * uIntensity;
  vec4 acc = vec4(0.0);
  for (int i = -4; i <= 4; i++) {
    float w = float(i) / 4.0;
    acc += texture2D(uTexture, clamp(vUv + dir * w, 0.0, 1.0));
  }
  gl_FragColor = acc / 9.0;
}
`
};

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

/**
 * Convierte un objeto colorGrading evaluado en filtros CSS + matriz SVG feColorMatrix de 20 elementos.
 */
export function construirFiltroColor(grading = {}) {
  const g = grading && typeof grading === 'object' ? grading : {};
  const exposicion = Number.isFinite(g.exposicion) ? g.exposicion : 0;
  const brillo = Number.isFinite(g.brillo) ? g.brillo : 1;
  const contraste = Number.isFinite(g.contraste) ? g.contraste : 1;
  const saturacion = Number.isFinite(g.saturacion) ? g.saturacion : 1;
  const temperatura = Number.isFinite(g.temperatura) ? clamp(g.temperatura, -1, 1) : 0;
  const tinte = Number.isFinite(g.tinte) ? clamp(g.tinte, -1, 1) : 0;
  const gamma = Number.isFinite(g.gamma) ? clamp(g.gamma, 0.2, 3) : 1;

  const lift = Array.isArray(g.lift) && g.lift.length === 3 ? g.lift : [0, 0, 0];
  const gain = Array.isArray(g.gain) && g.gain.length === 3 ? g.gain : [0, 0, 0];

  const brightnessVal = clamp(brillo * Math.pow(2, exposicion) * (1 / Math.sqrt(gamma)), 0.1, 4);
  const contrastVal = clamp(contraste, 0, 4);
  const saturateVal = clamp(saturacion, 0, 4);

  const partesCss = [];
  if (Math.abs(brightnessVal - 1) > 1e-4) partesCss.push(`brightness(${brightnessVal.toFixed(3)})`);
  if (Math.abs(contrastVal - 1) > 1e-4) partesCss.push(`contrast(${contrastVal.toFixed(3)})`);
  if (Math.abs(saturateVal - 1) > 1e-4) partesCss.push(`saturate(${saturateVal.toFixed(3)})`);

  // Matriz RGBA 4x5 para feColorMatrix (temperatura, tinte, lift, gain)
  const rScale = 1 + temperatura * 0.18 + (gain[0] || 0);
  const gScale = 1 - tinte * 0.14 + (gain[1] || 0);
  const bScale = 1 - temperatura * 0.18 + (gain[2] || 0);

  const rOff = (lift[0] || 0) + temperatura * 0.03;
  const gOff = (lift[1] || 0) - tinte * 0.03;
  const bOff = (lift[2] || 0) - temperatura * 0.03;

  const svgMatrix = [
    rScale, 0, 0, 0, rOff,
    0, gScale, 0, 0, gOff,
    0, 0, bScale, 0, bOff,
    0, 0, 0, 1, 0
  ].map((n) => Number(n.toFixed(4)));

  const necesitaSvg =
    Math.abs(temperatura) > 1e-4 ||
    Math.abs(tinte) > 1e-4 ||
    lift.some((v) => Math.abs(v) > 1e-4) ||
    gain.some((v) => Math.abs(v) > 1e-4);

  return {
    cssFilter: partesCss.join(' '),
    svgMatrix,
    necesitaSvg
  };
}

function hashDeterminista(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Calcula el transform CSS 3D determinista + shake handheld + blur DOF desde camara evaluada.
 */
export function resolverCamaraCss(camaraEval = null, tiempoSeg = 0, width = 1920, height = 1080) {
  if (!camaraEval || typeof camaraEval !== 'object') {
    return { transform: '', transformOrigin: '50% 50%', perspective: '', filterBlurPx: 0, shakeOffset: [0, 0, 0] };
  }
  const fov = Number.isFinite(camaraEval.fov) ? clamp(camaraEval.fov, 15, 140) : 50;
  const perspectivePx = Math.round((Math.max(width, height) * 0.5) / Math.tan(((fov * Math.PI) / 180) * 0.5));
  const pos = Array.isArray(camaraEval.posicion) ? camaraEval.posicion : [0, 0, 0];
  const rot = Array.isArray(camaraEval.rotacion) ? camaraEval.rotacion : [0, 0, 0];
  const obj = Array.isArray(camaraEval.objetivo) ? camaraEval.objetivo : null;
  const zoom = Number.isFinite(camaraEval.zoom) ? clamp(camaraEval.zoom, 0.1, 10) : 1;
  const shake = Number.isFinite(camaraEval.shake) ? clamp(camaraEval.shake, 0, 1) : 0;
  const dof = Number.isFinite(camaraEval.dof) ? clamp(camaraEval.dof, 0, 30) : 0;

  const focusX = obj && Number.isFinite(obj[0]) ? clamp(obj[0], 0, 1) * 100 : 50;
  const focusY = obj && Number.isFinite(obj[1]) ? clamp(obj[1], 0, 1) * 100 : 50;
  const transformOrigin = `${Number(focusX.toFixed(2))}% ${Number(focusY.toFixed(2))}%`;

  const step = Math.floor(tiempoSeg * 24);
  const sx = shake > 0 ? (hashDeterminista(step + 1.1) - 0.5) * 28 * shake : 0;
  const sy = shake > 0 ? (hashDeterminista(step + 7.3) - 0.5) * 20 * shake : 0;
  const sr = shake > 0 ? (hashDeterminista(step + 19.7) - 0.5) * 1.6 * shake : 0;

  const tx = (pos[0] || 0) + sx;
  const ty = (pos[1] || 0) + sy;
  const tz = pos[2] || 0;
  const rx = rot[0] || 0;
  const ry = rot[1] || 0;
  const rz = (rot[2] || 0) + sr;

  const overscan = shake > 0 ? 1 + shake * 0.05 : 1;
  const finalScale = zoom * overscan;

  const transform = `perspective(${perspectivePx}px) translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, ${tz.toFixed(2)}px) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg) rotateZ(${rz.toFixed(3)}deg) scale(${finalScale.toFixed(4)})`;

  return {
    transform,
    transformOrigin,
    perspective: `${perspectivePx}px`,
    filterBlurPx: dof,
    shakeOffset: [sx, sy, sr]
  };
}

/**
 * Resuelve `capa.mascara` (string CSS o objeto animable por keyframes) a `{ clipPath, svgPath }`.
 * Para `tipo: 'bezier'`, genera un path SVG normalizado (0..1) para `<clipPath clipPathUnits="objectBoundingBox">`.
 */
export function resolverMascaraCss(mascaraEval = null, maskId = 'trama-mask') {
  if (!mascaraEval) return { clipPath: undefined, svgPath: null };
  if (typeof mascaraEval === 'string') {
    const s = mascaraEval.trim();
    return { clipPath: s || undefined, svgPath: null };
  }
  if (typeof mascaraEval !== 'object') return { clipPath: undefined, svgPath: null };

  const tipo = String(mascaraEval.tipo || '').toLowerCase();
  if (tipo === 'circulo') {
    const r = Number.isFinite(mascaraEval.radio) ? clamp(mascaraEval.radio, 0, 150) : 50;
    const c = Array.isArray(mascaraEval.centro) ? mascaraEval.centro : [50, 50];
    return { clipPath: `circle(${r.toFixed(2)}% at ${Number(c[0] ?? 50).toFixed(2)}% ${Number(c[1] ?? 50).toFixed(2)}%)`, svgPath: null };
  }
  if (tipo === 'elipse') {
    const rx = Number.isFinite(mascaraEval.radioX) ? clamp(mascaraEval.radioX, 0, 150) : 50;
    const ry = Number.isFinite(mascaraEval.radioY) ? clamp(mascaraEval.radioY, 0, 150) : 50;
    const c = Array.isArray(mascaraEval.centro) ? mascaraEval.centro : [50, 50];
    return { clipPath: `ellipse(${rx.toFixed(2)}% ${ry.toFixed(2)}% at ${Number(c[0] ?? 50).toFixed(2)}% ${Number(c[1] ?? 50).toFixed(2)}%)`, svgPath: null };
  }
  if (tipo === 'inset') {
    const ins = Array.isArray(mascaraEval.inset) ? mascaraEval.inset : [0, 0, 0, 0];
    const [t = 0, r = 0, b = 0, l = 0] = ins.map((n) => (Number.isFinite(n) ? clamp(n, 0, 100) : 0));
    const rad = Number.isFinite(mascaraEval.radio) ? ` round ${clamp(mascaraEval.radio, 0, 100).toFixed(2)}%` : '';
    return { clipPath: `inset(${t.toFixed(2)}% ${r.toFixed(2)}% ${b.toFixed(2)}% ${l.toFixed(2)}%${rad})`, svgPath: null };
  }
  if (tipo === 'poligono' && Array.isArray(mascaraEval.puntos) && mascaraEval.puntos.length >= 3) {
    const pts = mascaraEval.puntos
      .map((pt) => `${Number(pt?.[0] ?? 0).toFixed(2)}% ${Number(pt?.[1] ?? 0).toFixed(2)}%`)
      .join(', ');
    return { clipPath: `polygon(${pts})`, svgPath: null };
  }
  if (tipo === 'bezier' && Array.isArray(mascaraEval.puntos) && mascaraEval.puntos.length >= 2) {
    const pts = mascaraEval.puntos;
    const norm = (n) => (Number.isFinite(n) ? (n > 1 ? n / 100 : n) : 0);
    const p0 = pts[0]?.p || pts[0];
    let d = `M ${norm(p0[0]).toFixed(4)} ${norm(p0[1]).toFixed(4)}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const cur = pts[i];
      const cp1 = prev?.cp2 || prev?.p || prev;
      const cp2 = cur?.cp1 || cur?.p || cur;
      const dest = cur?.p || cur;
      d += ` C ${norm(cp1[0]).toFixed(4)} ${norm(cp1[1]).toFixed(4)}, ${norm(cp2[0]).toFixed(4)} ${norm(cp2[1]).toFixed(4)}, ${norm(dest[0]).toFixed(4)} ${norm(dest[1]).toFixed(4)}`;
    }
    const last = pts[pts.length - 1];
    const first = pts[0];
    if (last?.cp2 || first?.cp1) {
      const cp1 = last?.cp2 || last?.p || last;
      const cp2 = first?.cp1 || first?.p || first;
      d += ` C ${norm(cp1[0]).toFixed(4)} ${norm(cp1[1]).toFixed(4)}, ${norm(cp2[0]).toFixed(4)} ${norm(cp2[1]).toFixed(4)}, ${norm(p0[0]).toFixed(4)} ${norm(p0[1]).toFixed(4)}`;
    }
    d += ' Z';
    return { clipPath: `url(#${maskId})`, svgPath: d };
  }
  return { clipPath: undefined, svgPath: null };
}

/**
 * Calcula propiedades CSS deterministas para transiciones de entrada de escena.
 * Soporta fade, slide, zoom, parallax, wipe, glitch, flash, blur y none.
 */
export function resolverTransicionCss(transicion = null, tiempoSeg = 0, duracionSeg = 3) {
  const vacio = { opacity: 1, transform: '', clipPath: undefined, filter: '', flashOpacity: 0 };
  if (!transicion || typeof transicion !== 'object') return vacio;
  const tipo = String(transicion.tipo || 'none');
  if (tipo === 'none') return vacio;

  const durRaw = Number.isFinite(transicion.duracion) ? transicion.duracion : 0.45;
  const dur = Math.max(0.05, Math.min(durRaw, Math.max(0.1, duracionSeg * 0.5)));
  if (tiempoSeg >= dur) return vacio;
  const u = clamp(tiempoSeg / dur, 0, 1);
  const easeOut = 1 - Math.pow(1 - u, 3);

  if (tipo === 'fade') return { ...vacio, opacity: easeOut };
  if (tipo === 'slide') {
    const x = (1 - easeOut) * 140;
    return { ...vacio, opacity: Math.min(1, easeOut * 1.4), transform: `translateX(${x.toFixed(2)}px) scale(1.08)` };
  }
  if (tipo === 'zoom') {
    const s = 1.18 - 0.18 * easeOut;
    return { ...vacio, opacity: Math.min(1, easeOut * 1.5), transform: `scale(${s.toFixed(4)})` };
  }
  if (tipo === 'parallax') {
    const x = (1 - easeOut) * -90;
    return { ...vacio, transform: `translateX(${x.toFixed(2)}px) scale(1.10)` };
  }
  if (tipo === 'wipe') {
    const right = (1 - easeOut) * 100;
    return { ...vacio, clipPath: `inset(0 ${right.toFixed(2)}% 0 0)` };
  }
  if (tipo === 'blur') {
    const px = (1 - easeOut) * 18;
    return { ...vacio, opacity: Math.min(1, easeOut * 1.3), filter: px > 0.1 ? `blur(${px.toFixed(2)}px)` : '' };
  }
  if (tipo === 'flash') {
    const flashOpacity = u < 0.35 ? u / 0.35 : 1 - (u - 0.35) / 0.65;
    return { ...vacio, flashOpacity: clamp(flashOpacity, 0, 1) };
  }
  if (tipo === 'glitch') {
    const step = Math.floor(tiempoSeg * 30);
    const jx = (hashDeterminista(step + 3.7) - 0.5) * 44 * (1 - u);
    const skew = (hashDeterminista(step + 9.1) - 0.5) * 6 * (1 - u);
    return { ...vacio, transform: `translateX(${jx.toFixed(2)}px) skewX(${skew.toFixed(2)}deg) scale(1.04)` };
  }
  return vacio;
}
