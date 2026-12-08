// Contrato y validador de composicion.json (pure ESM, sin imports de Node).
import { esPistaKeyframes } from './keyframes.mjs';

export const COMPOSICION_VERSION = 1;

export const BLEND_MODES = [
  'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten',
  'color-dodge', 'color-burn', 'hard-light', 'soft-light',
  'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'
];

export const TIPOS_CAPA = ['media', 'texto', 'solido', 'ajuste', 'shader', 'svg', 'flujo'];

export const TIPOS_SHADER = [
  'color-grading', 'vignette', 'grain', 'chromatic-aberration',
  'bloom', 'halation', 'glitch', 'crt', 'radial-blur',
  'pixelate', 'displace', 'rgb-split', 'directional-blur', 'custom'
];

export const TIPOS_TRANSICION = [
  'fade', 'slide', 'zoom', 'parallax', 'wipe', 'glitch', 'flash', 'blur', 'none'
];

export const PRESETS_LOOK = {
  'cine-teal-orange': {
    colorGrading: {
      exposicion: 0.04,
      contraste: 1.18,
      saturacion: 1.08,
      temperatura: -0.06,
      tinte: 0.02,
      vineta: 0.35,
      grano: 0.14,
      halacion: 0.18,
      lift: [-0.03, 0.02, 0.06],
      gain: [0.07, 0.02, -0.04]
    },
    shaders: [
      { id: 'preset-vignette', tipo: 'vignette', activo: true, opacidad: 0.45 },
      { id: 'preset-grain', tipo: 'grain', activo: true, opacidad: 0.16 }
    ]
  },
  'noir-editorial': {
    colorGrading: {
      exposicion: -0.05,
      contraste: 1.35,
      saturacion: 0.05,
      temperatura: 0,
      tinte: 0,
      vineta: 0.52,
      grano: 0.28,
      bloom: 0.12
    },
    shaders: [
      { id: 'preset-vignette', tipo: 'vignette', activo: true, opacidad: 0.6 },
      { id: 'preset-grain', tipo: 'grain', activo: true, opacidad: 0.28 }
    ]
  },
  'kodak-warm': {
    colorGrading: {
      exposicion: 0.06,
      contraste: 1.12,
      saturacion: 1.14,
      temperatura: 0.14,
      tinte: 0.03,
      vineta: 0.24,
      grano: 0.22,
      halacion: 0.28,
      lift: [0.02, 0.01, -0.02],
      gain: [0.06, 0.03, -0.03]
    },
    shaders: [
      { id: 'preset-halation', tipo: 'halation', activo: true, opacidad: 0.28 },
      { id: 'preset-grain', tipo: 'grain', activo: true, opacidad: 0.2 }
    ]
  },
  'cyber-neon': {
    colorGrading: {
      exposicion: 0.02,
      contraste: 1.26,
      saturacion: 1.32,
      temperatura: -0.1,
      tinte: 0.12,
      vineta: 0.4,
      aberracionCromatica: 0.32,
      bloom: 0.42
    },
    shaders: [
      { id: 'preset-bloom', tipo: 'bloom', activo: true, opacidad: 0.35 },
      { id: 'preset-ca', tipo: 'chromatic-aberration', activo: true, opacidad: 0.32 }
    ]
  },
  'clean-apple': {
    colorGrading: {
      exposicion: 0.08,
      contraste: 1.05,
      saturacion: 1.06,
      temperatura: -0.02,
      tinte: 0,
      vineta: 0.08,
      bloom: 0.1
    },
    shaders: []
  },
  'vhs-retro': {
    colorGrading: {
      exposicion: 0,
      contraste: 1.08,
      saturacion: 0.92,
      temperatura: 0.05,
      tinte: 0.06,
      vineta: 0.38,
      grano: 0.35,
      aberracionCromatica: 0.45
    },
    shaders: [
      { id: 'preset-crt', tipo: 'crt', activo: true, opacidad: 0.42 },
      { id: 'preset-ca', tipo: 'chromatic-aberration', activo: true, opacidad: 0.4 },
      { id: 'preset-grain', tipo: 'grain', activo: true, opacidad: 0.3 }
    ]
  },
  'documental-crudo': {
    colorGrading: {
      exposicion: -0.02,
      contraste: 1.22,
      saturacion: 0.82,
      temperatura: -0.04,
      tinte: 0,
      vineta: 0.3,
      grano: 0.24
    },
    shaders: [
      { id: 'preset-grain', tipo: 'grain', activo: true, opacidad: 0.22 },
      { id: 'preset-vignette', tipo: 'vignette', activo: true, opacidad: 0.35 }
    ]
  }
};

export const COMPOSICION_POR_DEFECTO = {
  version: COMPOSICION_VERSION,
  colorGrading: {},
  camara: null,
  shaders: [],
  capas: [],
  transicion: null
};

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const esNumero = (v) => typeof v === 'number' && Number.isFinite(v);
const clonar = (v) => JSON.parse(JSON.stringify(v));

const EASINGS_VALIDOS = ['linear', 'ease-in', 'ease-out', 'ease-in-out', 'hold', 'step', 'spring'];

function validarPistaOValor(val, ruta, problemas, { permitirArray = false, permitirString = false } = {}) {
  if (esNumero(val)) return true;
  if (permitirArray && Array.isArray(val) && val.every(esNumero)) return true;
  if (permitirString && typeof val === 'string') return true;
  if (esPistaKeyframes(val)) {
    for (let i = 0; i < val.keyframes.length; i++) {
      const kf = val.keyframes[i];
      if (!esObjeto(kf) || !esNumero(kf.t) || kf.t < 0) {
        problemas.push(`"${ruta}.keyframes[${i}].t" debe ser un número >= 0.`);
      }
      const vOk = esNumero(kf?.v) ||
        (permitirArray && Array.isArray(kf?.v) && kf.v.every(esNumero)) ||
        (permitirString && typeof kf?.v === 'string');
      if (!vOk) {
        problemas.push(`"${ruta}.keyframes[${i}].v" tiene un tipo inválido.`);
      }
      if (kf?.easing !== undefined) {
        const bezierOk = Array.isArray(kf.easing) && kf.easing.length === 4 && kf.easing.every(esNumero);
        if (!bezierOk && !EASINGS_VALIDOS.includes(kf.easing)) {
          problemas.push(`"${ruta}.keyframes[${i}].easing" inválido.`);
        }
      }
    }
    return true;
  }
  problemas.push(`"${ruta}" debe ser un número${permitirArray ? ', vector numérico' : ''}${permitirString ? ', color/texto' : ''} o pista de keyframes.`);
  return false;
}

const CAMPOS_GRADING_NUM = [
  'exposicion', 'contraste', 'saturacion', 'temperatura', 'tinte',
  'brillo', 'gamma', 'vineta', 'grano', 'aberracionCromatica', 'bloom', 'halacion'
];

export function validarComposicion(obj, { archivos = null } = {}) {
  const problemas = [];
  if (!esObjeto(obj)) {
    return { valido: false, problemas: ['composicion debe ser un objeto JSON.'], composicion: clonar(COMPOSICION_POR_DEFECTO) };
  }
  if (obj.version !== undefined && obj.version !== COMPOSICION_VERSION) {
    problemas.push(`"version" debe ser ${COMPOSICION_VERSION}.`);
  }
  if (obj.preset !== undefined && obj.preset !== null) {
    if (typeof obj.preset !== 'string' || !Object.hasOwn(PRESETS_LOOK, obj.preset)) {
      problemas.push(`"preset" inválido ("${obj.preset}"). Opciones: ${Object.keys(PRESETS_LOOK).join(', ')}.`);
    }
  }

  if (obj.colorGrading !== undefined && obj.colorGrading !== null) {
    if (!esObjeto(obj.colorGrading)) {
      problemas.push('"colorGrading" debe ser un objeto.');
    } else {
      for (const k of CAMPOS_GRADING_NUM) {
        if (obj.colorGrading[k] !== undefined) validarPistaOValor(obj.colorGrading[k], `colorGrading.${k}`, problemas);
      }
      for (const vec of ['lift', 'gain']) {
        if (obj.colorGrading[vec] !== undefined) {
          const val = obj.colorGrading[vec];
          if (esPistaKeyframes(val)) {
            validarPistaOValor(val, `colorGrading.${vec}`, problemas, { permitirArray: true });
          } else if (!Array.isArray(val) || val.length !== 3 || !val.every(esNumero)) {
            problemas.push(`"colorGrading.${vec}" debe ser un array [r, g, b] de 3 números o pista de keyframes.`);
          }
        }
      }
    }
  }

  if (obj.camara !== undefined && obj.camara !== null) {
    if (!esObjeto(obj.camara)) {
      problemas.push('"camara" debe ser un objeto.');
    } else {
      for (const k of ['fov', 'zoom', 'shake', 'dof']) {
        if (obj.camara[k] !== undefined) validarPistaOValor(obj.camara[k], `camara.${k}`, problemas);
      }
      for (const k of ['posicion', 'objetivo', 'rotacion']) {
        if (obj.camara[k] !== undefined) validarPistaOValor(obj.camara[k], `camara.${k}`, problemas, { permitirArray: true });
      }
    }
  }

  if (obj.shaders !== undefined) {
    if (!Array.isArray(obj.shaders)) {
      problemas.push('"shaders" debe ser una lista.');
    } else {
      obj.shaders.forEach((s, i) => {
        const ruta = `shaders[${i}]`;
        if (!esObjeto(s)) return problemas.push(`"${ruta}" debe ser un objeto.`);
        if (!TIPOS_SHADER.includes(s.tipo)) problemas.push(`"${ruta}.tipo" inválido ("${s.tipo}").`);
        if (s.blendMode !== undefined && !BLEND_MODES.includes(s.blendMode)) {
          problemas.push(`"${ruta}.blendMode" inválido ("${s.blendMode}").`);
        }
        if (s.opacidad !== undefined) validarPistaOValor(s.opacidad, `${ruta}.opacidad`, problemas);
        if (s.uniforms !== undefined) {
          if (!esObjeto(s.uniforms)) problemas.push(`"${ruta}.uniforms" debe ser un objeto.`);
          else {
            for (const [uk, uv] of Object.entries(s.uniforms)) {
              validarPistaOValor(uv, `${ruta}.uniforms.${uk}`, problemas, { permitirArray: true, permitirString: true });
            }
          }
        }
        if (s.tipo === 'custom') {
          const tieneArchivo = typeof s.archivo === 'string' && s.archivo.trim().length > 0;
          const tieneCodigo = typeof s.codigo === 'string' && s.codigo.trim().length > 0;
          if (!tieneArchivo && !tieneCodigo) {
            problemas.push(`"${ruta}" de tipo custom requiere "archivo" o "codigo".`);
          } else if (tieneArchivo && Array.isArray(archivos) && !archivos.includes(s.archivo)) {
            problemas.push(`"${ruta}.archivo" apunta a "${s.archivo}", que no existe en el paquete.`);
          }
        }
      });
    }
  }

  if (obj.capas !== undefined) {
    if (!Array.isArray(obj.capas)) {
      problemas.push('"capas" debe ser una lista.');
    } else {
      obj.capas.forEach((c, i) => {
        const ruta = `capas[${i}]`;
        if (!esObjeto(c)) return problemas.push(`"${ruta}" debe ser un objeto.`);
        if (typeof c.id !== 'string' || !c.id.trim()) problemas.push(`"${ruta}.id" es obligatorio.`);
        if (!TIPOS_CAPA.includes(c.tipo)) problemas.push(`"${ruta}.tipo" inválido ("${c.tipo}").`);
        if (!esNumero(c.inicio) || c.inicio < 0) problemas.push(`"${ruta}.inicio" debe ser un número >= 0.`);
        if (!esNumero(c.duracion) || c.duracion <= 0) problemas.push(`"${ruta}.duracion" debe ser un número > 0.`);
        if (c.blendMode !== undefined && !BLEND_MODES.includes(c.blendMode)) {
          problemas.push(`"${ruta}.blendMode" inválido ("${c.blendMode}").`);
        }
      });
    }
  }

  if (obj.transicion !== undefined && obj.transicion !== null) {
    if (!esObjeto(obj.transicion)) {
      problemas.push('"transicion" debe ser un objeto.');
    } else {
      if (!TIPOS_TRANSICION.includes(obj.transicion.tipo)) {
        problemas.push(`"transicion.tipo" inválido ("${obj.transicion.tipo}").`);
      }
      if (obj.transicion.duracion !== undefined && (!esNumero(obj.transicion.duracion) || obj.transicion.duracion < 0)) {
        problemas.push('"transicion.duracion" debe ser un número >= 0.');
      }
    }
  }

  const composicion = {
    ...clonar(COMPOSICION_POR_DEFECTO),
    ...clonar(obj),
    version: COMPOSICION_VERSION
  };

  return { valido: problemas.length === 0, problemas, composicion };
}

function fusionarShaders(base = [], override = []) {
  const salida = clonar(base || []);
  for (const s of override || []) {
    if (s?.id) {
      const idx = salida.findIndex((x) => x.id === s.id);
      if (idx >= 0) {
        salida[idx] = { ...salida[idx], ...clonar(s) };
        continue;
      }
    }
    salida.push(clonar(s));
  }
  return salida;
}

export function resolverComposicion(base = null, override = null) {
  const capasBase = [];
  if (base?.preset && PRESETS_LOOK[base.preset]) capasBase.push(PRESETS_LOOK[base.preset]);
  if (base) capasBase.push(base);
  if (override?.preset && PRESETS_LOOK[override.preset]) capasBase.push(PRESETS_LOOK[override.preset]);
  if (override) capasBase.push(override);

  let resultado = clonar(COMPOSICION_POR_DEFECTO);
  for (const fuente of capasBase) {
    if (fuente.preset) resultado.preset = fuente.preset;
    if (fuente.colorGrading) {
      resultado.colorGrading = { ...resultado.colorGrading, ...clonar(fuente.colorGrading) };
    }
    if (fuente.camara !== undefined) {
      resultado.camara = fuente.camara === null ? null : { ...(resultado.camara || {}), ...clonar(fuente.camara) };
    }
    if (Array.isArray(fuente.shaders)) {
      resultado.shaders = fusionarShaders(resultado.shaders, fuente.shaders);
    }
    if (Array.isArray(fuente.capas)) {
      resultado.capas = [...resultado.capas, ...clonar(fuente.capas)];
    }
    if (fuente.transicion !== undefined) {
      resultado.transicion = fuente.transicion === null ? null : clonar(fuente.transicion);
    }
  }
  return resultado;
}

export function resumenComposicionParaIA() {
  return `CONTRATO DE COMPOSICIÓN, KEYFRAMES, CÁMARA Y SHADERS (composicion.json):
- Puedes usar "motorBase": "compositor" para tener control total de capas, cámara 2.5D/3D, color grading, shaders GLSL y keyframes.
- También puedes incluir "composicion.json" en cualquier estilo (y/o archivos "shaders/*.frag" referenciados por él).
- Presets de look disponibles: ${Object.keys(PRESETS_LOOK).join(', ')}.
- Keyframes: cualquier propiedad numérica, vector [x,y,z] o color "#RRGGBB" acepta { "keyframes": [{ "t": seg, "v": valor, "easing": "linear|ease-in|ease-out|ease-in-out|hold|step|spring|[x1,y1,x2,y2]" }] }.
- colorGrading: exposicion, contraste, saturacion, temperatura (-1..1), tinte (-1..1), brillo, gamma, vineta, grano, aberracionCromatica, bloom, halacion, lift [r,g,b], gain [r,g,b].
- camara: fov, posicion [x,y,z], rotacion [rx,ry,rz], zoom, shake, dof.
- shaders: lista de { id?, tipo: ${TIPOS_SHADER.join('|')}, activo?, opacidad?, blendMode?, uniforms?, archivo? ("shaders/mi-efecto.frag"), codigo? }. (pixelate, displace, rgb-split y directional-blur muestrean uTexture en cadena FBO).
- capas: lista de { id, tipo: ${TIPOS_CAPA.join('|')}, inicio, duracion, zIndex?, blendMode?, parallax?, mascara? (string CSS o { tipo: "poligono|circulo|elipse|inset|bezier", puntos?, radio?, centro?, inset? } con keyframes), transform?, filtros?, contenido? }.
- blendModes: ${BLEND_MODES.join(', ')}.`;
}
