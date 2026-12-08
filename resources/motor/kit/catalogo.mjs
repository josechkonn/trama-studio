// Kit of engine tools: the typed catalog of what the material montage can be configured to do (subtitles, colour,
// transitions, pacing, music, sound effects), the presets (named sub-styles) that fill those tools, and the
// validation/merge that turns a style's kit.json into the full configuration the engine reads.
// Every default equals what the engine did before the kit existed: a style without kit.json behaves as it always did.
import { readdirSync, readFileSync, existsSync, promises as fs } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
export const CARPETA_PRESETS_USUARIO = 'kit-presets';
export const VERSION_KIT = 1;

const bool = (defecto, descripcion) => ({ tipo: 'bool', defecto, descripcion });
const num = (defecto, min, max, descripcion, entero = false) => ({ tipo: 'number', defecto, min, max, entero, descripcion });
const opcion = (defecto, opciones, descripcion) => ({ tipo: 'enum', defecto, opciones, descripcion });
const color = (defecto, descripcion) => ({ tipo: 'color', defecto, descripcion });
const texto = (defecto, descripcion) => ({ tipo: 'string', defecto, descripcion });
const lista = (defecto, descripcion) => ({ tipo: 'lista', defecto, descripcion });
const grupo = (descripcion, campos) => ({ tipo: 'grupo', descripcion, campos });
const activo = (descripcion) => bool(true, descripcion);

export const CATALOGO_KIT = {
  subtitulos: {
    descripcion: 'Subtítulos palabra por palabra sobre la voz: dónde se colocan, colores, tamaños, tipografías y cómo entran.',
    parametros: {
      activo: activo('Enciende o apaga los subtítulos.'),
      colocacion: opcion('espacio', ['espacio', 'franja', 'ninguno'], 'espacio: cada frase va al espacio libre de su plano (junto al sujeto); franja: siempre una banda inferior; ninguno: sin subtítulos.'),
      estiloCine: bool(false, 'Activa los 10 tratamientos cinematográficos adaptativos (solo Cine audiovisual y su preset).'),
      colores: grupo('Colores en HEX (#RRGGBB).', {
        base: color('#FFFFFF', 'Texto normal.'),
        acento: color('#E6F03C', 'Palabra clave y números.'),
        negacion: color('#E5322D', 'Negaciones («no», «sin», «nunca»).'),
        cajaOscura: color('#141414', 'Fondo de las etiquetas oscuras.')
      }),
      tamanos: grupo('Tamaños como fracción del lado corto del cuadro.', {
        pequeno: num(0.075, 0.02, 0.4, 'Conectores y frases de apoyo.'),
        medio: num(0.105, 0.02, 0.4, 'Texto normal y etiquetas.'),
        grande: num(0.17, 0.02, 0.4, 'Palabra clave.'),
        gigante: num(0.24, 0.02, 0.4, 'Números y palabra clave sobre plano abierto.')
      }),
      fuentes: grupo('Tipografías (nombre de familia disponible en el motor).', {
        media: texto('Poppins SemiBold', 'Texto normal.'),
        fuerte: texto('Poppins ExtraBold', 'Palabra clave.'),
        contraste: texto('Poppins Black Italic', 'Frases de contraste con negación.')
      }),
      maxPalabras: num(4, 1, 8, 'Máximo de palabras por frase en pantalla.', true),
      fraseMinima: num(0.8, 0.3, 3, 'Segundos mínimos que una frase queda en pantalla.'),
      reduccionMaxima: num(0.85, 0.5, 1, 'Cuánto puede encogerse una línea para caber (1 = nunca).'),
      etiquetas: bool(true, 'Etiquetas con caja (la palabra clave final sobre un recuadro).'),
      entrada: opcion('desenfoque', ['desenfoque', 'corte'], 'Cómo entra cada palabra: de borrosa a nítida, o de golpe.'),
      titulosGuion: opcion('silencio', ['silencio', 'nunca'], 'Títulos del guion: solo donde nadie habla, o nunca.'),
      lecturaTitulo: num(1.2, 0.5, 4, 'Segundos que un título del guion necesita en pantalla.')
    }
  },
  color: {
    descripcion: 'Corrección de color por plano y texturas sobre el video unido (halación, viñeta, grano).',
    parametros: {
      activo: activo('Enciende o apaga el color y las texturas.'),
      levantarNegros: num(0.04, 0, 0.2, 'Cuánto se levantan los negros (0 = negro puro).'),
      techoLuces: num(0.93, 0.7, 1, 'Techo de las luces (1 = sin suavizar).'),
      saturacion: num(0.84, 0, 2, 'Saturación (1 = la original).'),
      contraste: num(1.03, 0.5, 1.5, 'Contraste base; color.md lo sube o baja por escena.'),
      temperaturaEscena: bool(true, 'Aplica la temperatura K de cada escena de color.md.'),
      mezclaTemperatura: num(0.35, 0, 1, 'Cuánto pesa la temperatura de escena.'),
      halacion: num(0.18, 0, 0.6, 'Resplandor suave en las luces (0 = sin halación).'),
      vineta: bool(true, 'Viñeta en los bordes.'),
      grano: num(6, 0, 30, 'Grano fino (0 = sin grano).')
    }
  },
  transiciones: {
    descripcion: 'Transiciones entre planos (desenfoque, flash, barrido) y empuje lento dentro de cada plano.',
    parametros: {
      activo: activo('Apagado, todos los cortes son secos (el empuje se controla aparte).'),
      fotogramas: num(3, 1, 6, 'Cuadros que dura la transición a cada lado del corte.', true),
      alternarDesenfoque: bool(true, 'Desenfoque automático en cambios de escena y cortes alternos entre planos largos.'),
      flash: bool(true, 'Permite flashes cuando el guion pide golpe/flash.'),
      barrido: bool(true, 'Permite barridos cuando el guion pide whip pan.'),
      empuje: grupo('Acercamiento lento (fracción de zoom; 0 = ninguno).', {
        narrado: num(0.06, 0, 0.2, 'Plano que pide push-in.'),
        imagen: num(0.05, 0, 0.2, 'Imágenes fijas.'),
        largo: num(0.03, 0, 0.2, 'Planos largos (1,4 s o más).')
      })
    }
  },
  ritmo: {
    descripcion: 'Duración mínima de los planos para que se alcancen a ver.',
    parametros: {
      activo: activo('Apagado, los planos conservan su duración del guion.'),
      planoMinimo: num(0.45, 0.2, 2, 'Segundos mínimos de un plano.'),
      narradoMinimo: num(0.8, 0.3, 3, 'Segundos mínimos de un plano con voz.')
    }
  },
  musica: {
    descripcion: 'Cama musical bajo la voz: búsqueda automática por modo y niveles de mezcla.',
    parametros: {
      activo: activo('Apagado, no se busca música automática.'),
      auto: bool(true, 'Busca una pista libre si el proyecto no trae plan de sonido.'),
      busquedas: grupo('Búsquedas (palabras en inglés) por modo del video.', {
        pulso: lista(['upbeat cinematic electronic', 'energetic indie electronic', 'upbeat electronic'], 'Modo Pulso.'),
        tension: lista(['dark cinematic tension', 'suspense drone', 'dark ambient'], 'Modo Tensión.'),
        contemplativo: lista(['ambient piano calm', 'soft ambient piano', 'calm ambient'], 'Modo Contemplativo.')
      }),
      bajoVoz: num(-7, -40, -6, 'dB de la música bajo la voz mientras habla.'),
      hueco: num(-1, -30, 0, 'dB de la música en los silencios.'),
      entrada: num(0.4, 0, 5, 'Segundos de fundido de entrada.'),
      salida: num(1.5, 0, 8, 'Segundos de fundido de salida.')
    }
  },
  sfx: {
    descripcion: 'Efectos de sonido sobre los cambios visuales del montaje (transiciones, flashes, barridos).',
    parametros: {
      activo: activo('Apagado, sin efectos.'),
      efectos: grupo('Cada efecto: encendido y volumen.', Object.fromEntries([['whoosh', 0.42, 'Aire: desenfoques y cambios de escena.'], ['swish', 0.5, 'Latigazo: barridos y whip pans.'], ['golpe', 0.55, 'Impacto: flashes y smash cuts.'], ['ding', 0.4, 'Toque táctil en una palabra o etiqueta.']]
        .map(([id, vol, d]) => [id, grupo(d, { activo: activo('Enciende o apaga este efecto.'), vol: num(vol, 0, 1.5, 'Volumen del efecto.') })]))),
      separacionDing: num(1.2, 0.5, 30, 'Segundos mínimos entre dos acentos automáticos (no se aplica a las cues de sonido/eventos.json).')
    }
  }
};

export const HERRAMIENTAS_KIT = Object.keys(CATALOGO_KIT);

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clonar = (v) => JSON.parse(JSON.stringify(v));

function defaultsDe(campos) {
  return Object.fromEntries(Object.entries(campos).map(([k, s]) => [k, s.tipo === 'grupo' ? defaultsDe(s.campos) : clonar(s.defecto)]));
}

/** Today's behaviour: every tool with its default parameters. */
export function kitPorDefecto() {
  return Object.fromEntries(HERRAMIENTAS_KIT.map((h) => [h, defaultsDe(CATALOGO_KIT[h].parametros)]));
}

function mezclar(base, sobre) {
  if (!esObjeto(sobre)) return base;
  const salida = { ...base };
  for (const [k, v] of Object.entries(sobre)) salida[k] = esObjeto(v) && esObjeto(base[k]) ? mezclar(base[k], v) : clonar(v);
  return salida;
}

const HEX = /^#[0-9a-fA-F]{6}$/;

function validarValor(spec, v, ruta, problemas) {
  switch (spec.tipo) {
    case 'bool': if (typeof v !== 'boolean') problemas.push(`${ruta}: debe ser true o false.`); break;
    case 'number':
      if (typeof v !== 'number' || !Number.isFinite(v)) problemas.push(`${ruta}: debe ser un número.`);
      else if (v < spec.min || v > spec.max) problemas.push(`${ruta}: ${v} fuera de rango (${spec.min} a ${spec.max}).`);
      else if (spec.entero && !Number.isInteger(v)) problemas.push(`${ruta}: debe ser un entero.`);
      break;
    case 'enum': if (!spec.opciones.includes(v)) problemas.push(`${ruta}: «${v}» no es válido (${spec.opciones.join(', ')}).`); break;
    case 'color': if (typeof v !== 'string' || !HEX.test(v)) problemas.push(`${ruta}: debe ser un color HEX #RRGGBB.`); break;
    case 'string': if (typeof v !== 'string' || !/^[\p{L}\p{N} _.-]{1,60}$/u.test(v)) problemas.push(`${ruta}: nombre de tipografía no válido.`); break;
    case 'lista':
      if (!Array.isArray(v) || !v.length || v.length > 6 || v.some((x) => typeof x !== 'string' || !x.trim() || x.length > 80)) problemas.push(`${ruta}: lista de 1 a 6 textos de hasta 80 caracteres.`);
      break;
    case 'grupo': validarCampos(spec.campos, v, ruta, problemas); break;
  }
}

function validarCampos(campos, obj, ruta, problemas, { permitidos = [] } = {}) {
  if (!esObjeto(obj)) { problemas.push(`${ruta}: debe ser un objeto.`); return; }
  for (const [k, v] of Object.entries(obj)) {
    if (permitidos.includes(k)) continue;
    if (!campos[k]) problemas.push(`${ruta}.${k}: parámetro desconocido (${Object.keys(campos).join(', ')}).`);
    else validarValor(campos[k], v, `${ruta}.${k}`, problemas);
  }
}

// ───────────────────────── Presets ─────────────────────────

const ID_PRESET = /^[a-z0-9][a-z0-9-]{0,47}$/;
let integrados = null;

/** Built-in presets shipped under kit/presets/<tool>/<id>.json (read once). */
export function presetsIntegrados() {
  if (integrados) return integrados;
  integrados = [];
  const raiz = join(AQUI, 'presets');
  for (const h of existsSync(raiz) ? readdirSync(raiz) : []) {
    for (const f of readdirSync(join(raiz, h)).filter((n) => n.endsWith('.json')).sort()) {
      integrados.push({ ...JSON.parse(readFileSync(join(raiz, h, f), 'utf8')), origen: 'integrado' });
    }
  }
  return integrados;
}

/** Problems of a preset: { id, nombre, descripcion, herramienta, valores }. */
export function validarPreset(preset) {
  const problemas = [];
  if (!esObjeto(preset)) return { valido: false, problemas: ['El preset debe ser un objeto.'] };
  if (!ID_PRESET.test(String(preset.id || ''))) problemas.push('id: solo minúsculas, números y guiones (máx. 48).');
  if (!String(preset.nombre || '').trim()) problemas.push('nombre: obligatorio.');
  if (!CATALOGO_KIT[preset.herramienta]) problemas.push(`herramienta desconocida «${preset.herramienta}» (${HERRAMIENTAS_KIT.join(', ')}).`);
  else validarCampos(CATALOGO_KIT[preset.herramienta].parametros, preset.valores ?? {}, 'valores', problemas);
  return { valido: problemas.length === 0, problemas };
}

/** Built-in presets plus those of the workspace library, flat. User presets that clash with a built-in id are ignored. */
export async function presetsDeWorkspace(workspace) {
  const salida = [...presetsIntegrados()];
  if (!workspace) return salida;
  for (const h of HERRAMIENTAS_KIT) {
    let nombres = [];
    try { nombres = await fs.readdir(join(workspace, CARPETA_PRESETS_USUARIO, h)); } catch { continue; }
    for (const n of nombres.filter((x) => x.endsWith('.json')).sort()) {
      try {
        const p = JSON.parse(await fs.readFile(join(workspace, CARPETA_PRESETS_USUARIO, h, n), 'utf8'));
        if (p.herramienta !== h || !validarPreset(p).valido || salida.some((o) => o.herramienta === h && o.id === p.id)) continue;
        salida.push({ ...p, origen: 'usuario' });
      } catch {}
    }
  }
  return salida;
}

/** Presets of one tool (or of all when `herramienta` is empty): built-in and the workspace library. */
export async function listarPresets(herramienta, { workspace = null } = {}) {
  const todos = await presetsDeWorkspace(workspace);
  return herramienta ? todos.filter((p) => p.herramienta === herramienta) : todos;
}

/** Saves a preset to <workspace>/kit-presets/<tool>/<id>.json; refuses invalid ones and ids of built-in presets. */
export async function guardarPresetUsuario(workspace, herramienta, preset) {
  if (!workspace || typeof workspace !== 'string') throw new Error('Falta la carpeta de trabajo.');
  const completo = { ...preset, herramienta };
  const v = validarPreset(completo);
  if (!v.valido) throw new Error(`Preset no válido: ${v.problemas.join(' ')}`);
  if (presetsIntegrados().some((p) => p.herramienta === herramienta && p.id === completo.id)) throw new Error(`El id «${completo.id}» ya lo usa un preset integrado de ${herramienta}. Elige otro id.`);
  const limpio = { id: completo.id, nombre: String(completo.nombre).trim(), descripcion: String(completo.descripcion || '').trim(), herramienta, valores: clonar(completo.valores ?? {}) };
  const dir = join(workspace, CARPETA_PRESETS_USUARIO, herramienta);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(join(dir, `${limpio.id}.json`), JSON.stringify(limpio, null, 2));
  return limpio;
}

// ───────────────────────── kit.json ─────────────────────────

/**
 * Validates a style's kit: { version: 1, herramientas: { <tool>: { preset?, ...overrides } } }.
 * `presets` is the flat list the ids are looked up in (built-in by default).
 */
export function validarKit(obj, { presets = presetsIntegrados() } = {}) {
  const problemas = [];
  if (!esObjeto(obj)) return { valido: false, problemas: ['kit.json debe ser un objeto.'], kit: null };
  if (obj.version !== VERSION_KIT) problemas.push(`version: debe ser ${VERSION_KIT}.`);
  const herramientas = obj.herramientas ?? {};
  if (!esObjeto(herramientas)) problemas.push('herramientas: debe ser un objeto.');
  else {
    for (const [h, cfg] of Object.entries(herramientas)) {
      if (!CATALOGO_KIT[h]) { problemas.push(`herramienta desconocida «${h}» (${HERRAMIENTAS_KIT.join(', ')}).`); continue; }
      if (!esObjeto(cfg)) { problemas.push(`${h}: debe ser un objeto.`); continue; }
      if (cfg.preset !== undefined && !presets.some((p) => p.herramienta === h && p.id === cfg.preset)) problemas.push(`${h}.preset: no existe el preset «${cfg.preset}».`);
      validarCampos(CATALOGO_KIT[h].parametros, cfg, h, problemas, { permitidos: ['preset'] });
    }
  }
  return { valido: problemas.length === 0, problemas, kit: problemas.length ? null : clonar(obj) };
}

/**
 * The full configuration of every tool: defaults ⊕ preset values ⊕ the style's own overrides.
 * A tool can be `{ activo: false }`. A missing or invalid kit gives today's behaviour.
 */
export function resolverKit(kitDelEstilo, { presets = presetsIntegrados() } = {}) {
  const resuelto = kitPorDefecto();
  if (!kitDelEstilo || !validarKit(kitDelEstilo, { presets }).valido) return resuelto;
  for (const [h, cfg] of Object.entries(kitDelEstilo.herramientas || {})) {
    const { preset, ...propios } = cfg;
    const base = preset ? presets.find((p) => p.herramienta === h && p.id === preset)?.valores : null;
    resuelto[h] = mezclar(mezclar(resuelto[h], base || {}), propios);
  }
  return resuelto;
}

const aTexto = (campos, sangria = '  ') => Object.entries(campos).map(([k, s]) => {
  if (s.tipo === 'grupo') return `${sangria}${k}: ${s.descripcion}\n${aTexto(s.campos, `${sangria}  `)}`;
  const rango = s.tipo === 'number' ? ` ${s.min}..${s.max}` : s.tipo === 'enum' ? ` ${s.opciones.join('|')}` : '';
  return `${sangria}${k} (${s.tipo}${rango}, por defecto ${JSON.stringify(s.defecto)}): ${s.descripcion}`;
}).join('\n');

/** The catalog and its presets as text for the AI's prompts. */
export function resumenKitParaIA({ presets = presetsIntegrados() } = {}) {
  const partes = HERRAMIENTAS_KIT.map((h) => {
    const ps = presets.filter((p) => p.herramienta === h).map((p) => `  - preset «${p.id}»: ${p.nombre}. ${p.descripcion || ''}`.trim()).join('\n');
    return `HERRAMIENTA ${h}: ${CATALOGO_KIT[h].descripcion}\n${aTexto(CATALOGO_KIT[h].parametros)}\nPresets:\n${ps || '  (ninguno)'}`;
  });
  return `${partes.join('\n\n')}\n\nkit.json del estilo: {"version":1,"herramientas":{"<herramienta>":{"preset":"<id>", ...ajustes}}}; una herramienta se apaga con {"activo":false}. Sin kit.json el estilo usa los valores por defecto.`;
}
