/**
 * TRAMA Studio — Motor de Voz ElevenLabs (v4 con Emociones / Audio Tags + Cuota de Tokens + Voces Personalizadas)
 *
 * - Conector configurable en Opciones → Voz (sincroniza automáticamente con apis-recursos.json si ya existe clave).
 * - Soporta Eleven v4 (`eleven_v4`), Eleven v4 Turbo (`eleven_v4_turbo`), Eleven v3 y modelos v2/v2.5.
 * - Motor automático de emociones para Eleven v4/v3: inyecta Audio Tags expresivos (`[excited]`, `[curious]`,
 *   `[serious]`, `[urgent]`, `[softly]`, `[laughs warmly]`, `[sighs]`, etc.) igual que el botón de emociones de
 *   ElevenLabs, usando Gemini Flash si hay API key disponible o director prosódico local sin coste.
 * - Ajusta `voice_settings` óptimos para v4 (`stability: 0.38`, `similarity_boost: 0.78`, sin `style` incompatible)
 *   y limpia `[tags]` automáticamente si el usuario elige un modelo legacy v2/v2.5 para que nunca los lea en voz alta.
 * - Consulta en vivo tokens disponibles (`GET /v1/user/subscription`) y prioriza voces personalizadas/clonadas.
 * - Masteriza a WAV 24 kHz mono PCM 16-bit a -16.0 LUFS preservando respiraciones naturales.
 */

import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { guardarApis, leerApis } from './apis-recursos.mjs';

const BASE_URL = 'https://api.elevenlabs.io/v1';
const CACHE_ESTADO_MS = 15_000;
const MAX_CARACTERES_BLOQUE = 4200;

export const MODELO_POR_DEFECTO_ELEVENLABS = 'eleven_v4';

export const MODELOS_ELEVENLABS = [
  {
    id: 'eleven_v4',
    nombre: 'Eleven v4',
    descripcion: 'El más humano y emotivo · soporta etiquetas de emoción [tags] en +90 idiomas',
    factorCosto: 1.0,
    soportaEmociones: true,
    usaStyle: false,
    badge: 'Recomendado · Emociones'
  },
  {
    id: 'eleven_v4_turbo',
    nombre: 'Eleven v4 Turbo',
    descripcion: 'Expresividad v4 con baja latencia · soporta emociones [tags] en +90 idiomas',
    factorCosto: 1.0,
    soportaEmociones: true,
    usaStyle: false,
    badge: 'Rápido · Emociones'
  },
  {
    id: 'eleven_v3',
    nombre: 'Eleven v3',
    descripcion: 'Alta expresividad emocional y diálogo con [tags] en +70 idiomas',
    factorCosto: 1.0,
    soportaEmociones: true,
    usaStyle: false,
    badge: 'Emociones'
  },
  {
    id: 'eleven_multilingual_v2',
    nombre: 'Multilingual v2',
    descripcion: 'Narración clásica muy estable (no interpreta etiquetas [tags])',
    factorCosto: 1.0,
    soportaEmociones: false,
    usaStyle: true,
    badge: 'Clásico'
  },
  {
    id: 'eleven_flash_v2_5',
    nombre: 'Flash v2.5',
    descripcion: 'Baja latencia conversacional (menos expresivo · sin [tags])',
    factorCosto: 0.5,
    soportaEmociones: false,
    usaStyle: false,
    badge: 'Baja latencia'
  },
  {
    id: 'eleven_turbo_v2_5',
    nombre: 'Turbo v2.5',
    descripcion: 'Rápido multilingüe clásico (sin etiquetas [tags])',
    factorCosto: 0.5,
    soportaEmociones: false,
    usaStyle: false,
    badge: 'Rápido'
  }
];

export const ETIQUETAS_EMOCION_V4 = [
  { tag: '[excited]', label: 'Entusiasmado' },
  { tag: '[curious]', label: 'Curioso' },
  { tag: '[urgent]', label: 'Alerta / Urgente' },
  { tag: '[serious]', label: 'Serio / Firme' },
  { tag: '[confident]', label: 'Seguro' },
  { tag: '[warmly]', label: 'Cálido' },
  { tag: '[softly]', label: 'Suave' },
  { tag: '[whispers]', label: 'Susurro' },
  { tag: '[laughs warmly]', label: 'Risa cálida' },
  { tag: '[sighs]', label: 'Suspiro' },
  { tag: '[surprised]', label: 'Sorpresa' },
  { tag: '[thoughtful]', label: 'Reflexivo' }
];

const REGEX_AUDIO_TAG = /\[[a-zA-Z][a-zA-Z ,'-]{1,40}\]/g;

export function soportaEmocionesModelo(modelId = MODELO_POR_DEFECTO_ELEVENLABS) {
  const m = MODELOS_ELEVENLABS.find((x) => x.id === modelId);
  if (m) return Boolean(m.soportaEmociones);
  return /^eleven_v[34]/i.test(String(modelId || ''));
}

export function limpiarEtiquetasEmocion(texto) {
  return String(texto || '')
    .replace(REGEX_AUDIO_TAG, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .trim();
}

export function extraerEtiquetasEmocion(texto) {
  const matches = String(texto || '').match(REGEX_AUDIO_TAG) || [];
  return Array.from(new Set(matches.map((m) => m.trim())));
}

/**
 * Director prosódico local instantáneo (0 tokens) para inyectar Audio Tags de ElevenLabs v4
 * respetando exactamente las palabras del guion en español y evitando sobre-etiquetar.
 */
export function inyectarEmocionesLocal(texto) {
  const limpio = String(texto || '').trim();
  if (!limpio) return '';

  const parrafos = limpio.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  let ultimaTag = '';

  const elegirTag = (oracion, idxGlobal, totalOraciones) => {
    const low = oracion.toLowerCase();
    if (idxGlobal === 0) {
      if (/\b(deja de|para de|error|peligro|cuidado|obsolet|nunca|no hagas|alerta|mal|filtraci[oó]n)\b/.test(low)) {
        return '[urgent]';
      }
      if (/[¿?]/.test(oracion)) return '[curious]';
      return '[confident]';
    }
    if (idxGlobal === totalOraciones - 1) {
      if (/\b(guarda|comparte|comenta|sígueme|sigueme|prueba|empieza|descarga|academia|bitalier)\b/.test(low)) {
        return '[warmly]';
      }
      return '[confident]';
    }
    if (/[¿?]/.test(oracion)) return '[curious]';
    if (/\b(secreto|truco|ojo|escucha|fíjate|fijate|detalle)\b/.test(low)) return '[softly]';
    if (/\b(pero|sin embargo|el problema|lo peor|triste|lamentablemente|fallo|pierdes)\b/.test(low)) return '[sighs]';
    if (/\b(gratis|open source|brutal|incre[ií]ble|dispara|acaba de|por fin|90%|100%|listo|boom|exacto|funciona)\b/.test(low) || /!/.test(oracion)) {
      return '[excited]';
    }
    if (/\b(regla|paso|primero|segundo|tercero|clave|importante|recuerda)\b/.test(low)) return '[serious]';
    return '';
  };

  const todosBloques = parrafos.map((p) => p.match(/[^.!?…]+[.!?…]+[»"”)]*\s*|[^.!?…]+$/g) || [p]);
  const totalOraciones = todosBloques.reduce((acc, arr) => acc + arr.length, 0);
  let idxGlobal = 0;

  const resultadoParrafos = todosBloques.map((oraciones) => {
    const out = [];
    for (const raw of oraciones) {
      const s = raw.trim();
      if (!s) continue;
      const yaTiene = REGEX_AUDIO_TAG.test(s);
      REGEX_AUDIO_TAG.lastIndex = 0;
      if (yaTiene) {
        out.push(s);
        idxGlobal++;
        continue;
      }
      const tag = elegirTag(s, idxGlobal, totalOraciones);
      if (tag && tag !== ultimaTag) {
        out.push(`${tag} ${s}`);
        ultimaTag = tag;
      } else {
        out.push(s);
      }
      idxGlobal++;
    }
    return out.join(' ');
  });

  return resultadoParrafos.join('\n\n');
}

/**
 * Enriquecedor automático de emociones para ElevenLabs v4:
 * usa Gemini Flash (si hay API Key configurada) para dirigir las emociones con criterio actoral
 * y cae al director prosódico local si no hay clave o falla la red.
 */
export async function inyectarEmocionesV4(texto, { geminiApiKey = '', fetchImpl = globalThis.fetch, forzar = false } = {}) {
  const original = String(texto || '').trim();
  if (!original) {
    return { textoConEmociones: '', etiquetasDetectadas: [], metodo: 'sin-cambio' };
  }
  const existentes = extraerEtiquetasEmocion(original);
  if (!forzar && existentes.length >= 2) {
    return { textoConEmociones: original, etiquetasDetectadas: existentes, metodo: 'ya-etiquetado' };
  }

  const baseLimpia = forzar ? limpiarEtiquetasEmocion(original) : original;

  if (geminiApiKey) {
    try {
      const prompt = [
        'Eres un director de locución profesional para ElevenLabs v4 en español.',
        'Tu tarea es insertar Audio Tags naturales en inglés entre corchetes [...] dentro del texto para que la voz suene 100% humana, viva y emotiva (nunca robótica).',
        'REGLAS ESTRICTAS:',
        '1. NO cambies, borres ni agregues NINGUNA palabra hablada del texto original en español. Solo inserta etiquetas [...].',
        '2. Usa etiquetas que ElevenLabs v4 interpreta de forma natural: [urgent], [curious], [excited], [confident], [serious], [warmly], [softly], [thoughtful], [sighs], [laughs warmly], [surprised], [whispers].',
        '3. Sé elegante y natural: pon 1 etiqueta al inicio de cada cambio real de intención/emoción (aprox. cada 1 a 2 frases, nunca dos etiquetas juntas innecesarias).',
        '4. Devuelve ÚNICAMENTE el texto enriquecido con sus etiquetas, sin comillas, sin Markdown y sin explicaciones.',
        '',
        'TEXTO:',
        baseLimpia
      ].join('\n');

      const resp = await fetchImpl(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
        {
          method: 'POST',
          headers: {
            'x-goog-api-key': geminiApiKey,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.35 }
          }),
          signal: AbortSignal.timeout(12_000)
        }
      );

      if (resp.ok) {
        const json = await resp.json().catch(() => ({}));
        const candidato = String(
          json?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
        )
          .replace(/^```[\w-]*\n?|```$/g, '')
          .trim();

        // Validar que conservó el guion real (diferencia de palabras <= 8%) y sí insertó etiquetas
        const palabrasOrig = baseLimpia.split(/\s+/).filter(Boolean).length;
        const palabrasSinTags = limpiarEtiquetasEmocion(candidato).split(/\s+/).filter(Boolean).length;
        const tags = extraerEtiquetasEmocion(candidato);
        if (candidato && tags.length > 0 && Math.abs(palabrasSinTags - palabrasOrig) <= Math.max(2, Math.ceil(palabrasOrig * 0.08))) {
          return { textoConEmociones: candidato, etiquetasDetectadas: tags, metodo: 'ia' };
        }
      }
    } catch {}
  }

  const enriquecido = inyectarEmocionesLocal(baseLimpia);
  return {
    textoConEmociones: enriquecido,
    etiquetasDetectadas: extraerEtiquetasEmocion(enriquecido),
    metodo: 'reglas'
  };
}

export function estimarCostoCaracteres(texto, modelId = MODELO_POR_DEFECTO_ELEVENLABS) {
  const chars = String(texto || '').trim().length;
  if (chars <= 0) return 0;
  const modelo = MODELOS_ELEVENLABS.find((m) => m.id === modelId);
  const factor = modelo?.factorCosto ?? 1.0;
  return Math.ceil(chars * factor);
}

export function partirTextoPorCaracteres(texto, maximo = MAX_CARACTERES_BLOQUE) {
  const limpio = String(texto || '').trim();
  if (!limpio) return [];
  if (limpio.length <= maximo) return [limpio];

  const parrafos = limpio
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const trozos = [];

  for (const p of parrafos) {
    if (p.length <= maximo) {
      trozos.push(p);
      continue;
    }
    const frases = p.match(/[^.!?…]+[.!?…]+[»"”)]*\s*|[^.!?…]+$/g) || [p];
    let actual = '';
    for (const f of frases) {
      if (actual && actual.length + f.length > maximo) {
        trozos.push(actual.trim());
        actual = '';
      }
      if (f.length > maximo) {
        for (let i = 0; i < f.length; i += maximo) {
          trozos.push(f.slice(i, i + maximo).trim());
        }
      } else {
        actual += f;
      }
    }
    if (actual.trim()) trozos.push(actual.trim());
  }

  const partes = [];
  let acum = '';
  for (const t of trozos) {
    if (acum && acum.length + t.length + 2 > maximo) {
      partes.push(acum);
      acum = '';
    }
    acum = acum ? `${acum}\n\n${t}` : t;
  }
  if (acum) partes.push(acum);
  return partes;
}

export function normalizarVozElevenLabs(v) {
  const categoria = String(v?.category || 'premade').toLowerCase();
  const labels = v?.labels && typeof v.labels === 'object' ? v.labels : {};
  const esPersonalizada = categoria === 'cloned' || categoria === 'generated';
  const esGuardada = esPersonalizada || categoria === 'professional' || categoria === 'high_quality';
  const grupo =
    categoria === 'cloned'
      ? 'Mis Voces Clonadas'
      : categoria === 'generated'
        ? 'Mis Voces Creadas'
        : categoria === 'professional' || categoria === 'high_quality'
          ? 'Mi Biblioteca ElevenLabs'
          : 'Catálogo ElevenLabs';

  const partesDesc = [labels.accent, labels.descriptive, labels.use_case, labels.gender]
    .map((x) => String(x || '').replace(/_/g, ' ').trim())
    .filter(Boolean);

  return {
    voiceId: String(v?.voice_id || ''),
    nombre: String(v?.name || 'Sin nombre').trim(),
    categoria,
    esPersonalizada,
    esGuardada,
    grupo,
    descripcion: String(v?.description || '').trim() || partesDesc.join(' · ') || 'Voz de ElevenLabs',
    idioma: String(labels.language || '').toLowerCase(),
    acento: String(labels.accent || ''),
    genero: String(labels.gender || ''),
    previewUrl: String(v?.preview_url || '')
  };
}

export function ordenarVocesElevenLabs(lista = []) {
  const rango = (v) => {
    if (v.categoria === 'cloned') return 0;
    if (v.categoria === 'generated') return 1;
    if (v.categoria === 'professional' || v.categoria === 'high_quality') return 2;
    return 3;
  };
  return [...lista].sort((a, b) => {
    const rDiff = rango(a) - rango(b);
    if (rDiff !== 0) return rDiff;
    const esA = a.idioma === 'es' || /spanish|latin|venezuel|mexic|colomb|argent/i.test(a.acento) ? 0 : 1;
    const esB = b.idioma === 'es' || /spanish|latin|venezuel|mexic|colomb|argent/i.test(b.acento) ? 0 : 1;
    if (esA !== esB) return esA - esB;
    return a.nombre.localeCompare(b.nombre, 'es');
  });
}

function segundosWav(b) {
  if (!b || b.length < 44) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const txt = (o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  if (txt(0) !== 'RIFF' || txt(8) !== 'WAVE') return null;
  let porSegundo = 0;
  for (let o = 12; o + 8 <= b.length; ) {
    const tam = v.getUint32(o + 4, true);
    if (txt(o) === 'fmt ') {
      porSegundo = v.getUint32(o + 12, true) * v.getUint16(o + 20, true);
    }
    if (txt(o) === 'data') {
      const realDataBytes = Math.min(tam, b.length - (o + 8));
      return porSegundo > 0 && realDataBytes > 0 ? realDataBytes / porSegundo : null;
    }
    o += 8 + tam + (tam % 2);
  }
  return null;
}

const enmascarar = (v) => (!v ? '' : v.length <= 8 ? '••••' : `${v.slice(0, 4)}••••${v.slice(-4)}`);

function guardarAtomicoSeguro(ruta, contenido, privado = false) {
  mkdirSync(dirname(ruta), { recursive: true });
  const tmp = `${ruta}.tmp.${process.pid}.${Date.now()}`;
  writeFileSync(tmp, contenido, 'utf8');
  copyFileSync(tmp, ruta);
  rmSync(tmp, { force: true });
  if (privado) {
    try {
      chmodSync(ruta, 0o600);
    } catch {}
  }
}

async function postprocesarAudioAWav({ entrada, salida, velocidad = 1.0 }) {
  mkdirSync(dirname(salida), { recursive: true });
  const vel = Number.isFinite(Number(velocidad)) ? Math.max(0.75, Math.min(1.4, Number(velocidad))) : 1.0;
  const filtros = [];
  if (Math.abs(vel - 1.0) >= 0.03) {
    filtros.push(`atempo=${vel.toFixed(2)}`);
  }
  filtros.push('loudnorm=I=-16:TP=-1.5:LRA=11');

  const tmpOut = `${salida}.el.${Date.now()}.wav`;
  await new Promise((resOk, resErr) => {
    execFile(
      'ffmpeg',
      ['-nostdin', '-y', '-v', 'error', '-i', entrada, '-af', filtros.join(','), '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', tmpOut],
      (err) => {
        if (err || !existsSync(tmpOut)) {
          const fallbackFilters = Math.abs(vel - 1.0) >= 0.03 ? ['-af', `atempo=${vel.toFixed(2)}`] : [];
          execFile(
            'ffmpeg',
            ['-nostdin', '-y', '-v', 'error', '-i', entrada, ...fallbackFilters, '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', tmpOut],
            (err2) => {
              if (err2 || !existsSync(tmpOut)) {
                return resErr(new Error(`No se pudo convertir el audio de ElevenLabs a WAV: ${err2?.message || err?.message || 'ffmpeg falló'}`));
              }
              copyFileSync(tmpOut, salida);
              rmSync(tmpOut, { force: true });
              resOk(null);
            }
          );
        } else {
          copyFileSync(tmpOut, salida);
          rmSync(tmpOut, { force: true });
          resOk(null);
        }
      }
    );
  });
}

async function concatenarAudios(entradas, salida) {
  const argsEntrada = entradas.flatMap((a) => ['-i', a]);
  const filtro =
    entradas.map((_, i) => `[${i}:a]aresample=24000,aformat=channel_layouts=mono,apad=pad_dur=0.25[a${i}]`).join(';') +
    `;${entradas.map((_, i) => `[a${i}]`).join('')}concat=n=${entradas.length}:v=0:a=1[out]`;
  await new Promise((ok, mal) => {
    execFile(
      'ffmpeg',
      ['-nostdin', '-y', '-v', 'error', ...argsEntrada, '-filter_complex', filtro, '-map', '[out]', '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', salida],
      (e) => (e ? mal(e) : ok(null))
    );
  });
}

export function crearMotorElevenLabs(appSupportDir, { fetchImpl, leerApisFn = leerApis, guardarApisFn = guardarApis, resolverGeminiKeyFn } = {}) {
  const carpetaVoz = join(appSupportDir, 'data', 'voz');
  const archivoConfig = join(carpetaVoz, 'elevenlabs.json');
  const archivoCuentasGemini = join(carpetaVoz, 'cuentas.json');
  const carpetaTmp = join(carpetaVoz, 'tmp-elevenlabs');
  mkdirSync(carpetaVoz, { recursive: true });

  const doFetch = (...args) => (fetchImpl || globalThis.fetch)(...args);

  let cacheEstado = null;
  let cacheEstadoEn = 0;

  function resolverGeminiKey() {
    if (typeof resolverGeminiKeyFn === 'function') return resolverGeminiKeyFn() || '';
    try {
      const c = JSON.parse(readFileSync(archivoCuentasGemini, 'utf8'));
      const k = (c.cuentas || []).find((x) => x.tipo === 'apikey' && x.apiKey)?.apiKey;
      if (k) return String(k).trim();
    } catch {}
    return String(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  }

  function leerConfig() {
    try {
      const raw = JSON.parse(readFileSync(archivoConfig, 'utf8'));
      return raw && typeof raw === 'object' ? raw : {};
    } catch {
      return {};
    }
  }

  function guardarConfig(parcial) {
    const actual = leerConfig();
    const siguiente = { ...actual, ...parcial, actualizadoEn: new Date().toISOString() };
    guardarAtomicoSeguro(archivoConfig, JSON.stringify(siguiente, null, 2), true);
    return siguiente;
  }

  function resolverClave() {
    const cfg = leerConfig();
    if (cfg.apiKey && String(cfg.apiKey).trim()) {
      return { apiKey: String(cfg.apiKey).trim(), origen: 'voz' };
    }
    if (cfg.desconectado === true) {
      return { apiKey: '', origen: null };
    }
    const deRecursos = String(leerApisFn()?.elevenlabs || '').trim();
    if (deRecursos) {
      return { apiKey: deRecursos, origen: 'apis-recursos' };
    }
    const deEnv = String(process.env.ELEVENLABS_API_KEY || '').trim();
    if (deEnv) {
      return { apiKey: deEnv, origen: 'env' };
    }
    return { apiKey: '', origen: null };
  }

  function estaConectado() {
    return Boolean(resolverClave().apiKey);
  }

  function invalidarCache() {
    cacheEstado = null;
    cacheEstadoEn = 0;
  }

  async function consultarSuscripcion(apiKey) {
    const resp = await doFetch(`${BASE_URL}/user/subscription`, {
      headers: { 'xi-api-key': apiKey }
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const detalle = json?.detail?.message || json?.detail || `HTTP ${resp.status}`;
      const err = new Error(
        resp.status === 401 || resp.status === 403
          ? 'La API Key de ElevenLabs no es válida o no tiene permisos de lectura de suscripción.'
          : `ElevenLabs respondió ${resp.status}: ${detalle}`
      );
      err.status = resp.status;
      throw err;
    }
    const usados = Number(json.character_count ?? 0);
    const limite = Number(json.character_limit ?? 0);
    const disponibles = Math.max(0, limite - usados);
    const porcentajeUsado = limite > 0 ? Math.min(100, Math.round((usados / limite) * 100)) : 0;
    const renuevaEn = json.next_character_count_reset_unix
      ? Number(json.next_character_count_reset_unix) * 1000
      : null;

    return {
      tier: String(json.tier || 'free'),
      status: String(json.status || 'active'),
      usados,
      limite,
      disponibles,
      porcentajeUsado,
      renuevaEn,
      limiteVoces: Number(json.voice_limit ?? 0),
      vocesUsadas: Number(json.voice_slots_used ?? 0)
    };
  }

  async function consultarVoces(apiKey) {
    const resp = await doFetch(`${BASE_URL}/voices`, {
      headers: { 'xi-api-key': apiKey }
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const detalle = json?.detail?.message || json?.detail || `HTTP ${resp.status}`;
      throw new Error(`No se pudieron cargar las voces de ElevenLabs (${resp.status}): ${detalle}`);
    }
    const raw = Array.isArray(json.voices) ? json.voices : [];
    return ordenarVocesElevenLabs(raw.map(normalizarVozElevenLabs).filter((v) => v.voiceId));
  }

  function prefsPublicas(cfg) {
    return {
      modeloPorDefecto: cfg.modeloPorDefecto || MODELO_POR_DEFECTO_ELEVENLABS,
      autoEmociones: cfg.autoEmociones !== false,
      estabilidad: cfg.estabilidad ?? 0.38,
      similitud: cfg.similitud ?? 0.78,
      estiloExpresivo: cfg.estiloExpresivo ?? 0.0
    };
  }

  async function obtenerEstado({ refrescar = false } = {}) {
    const cfg = leerConfig();
    const prefs = prefsPublicas(cfg);
    const { apiKey, origen } = resolverClave();
    const hayClaveEnRecursos = Boolean(String(leerApisFn()?.elevenlabs || '').trim());

    if (!apiKey) {
      return {
        conectado: false,
        origenClave: null,
        muestraClave: '',
        hayClaveEnRecursos,
        suscripcion: null,
        voces: [],
        vocesPersonalizadas: 0,
        modelos: MODELOS_ELEVENLABS,
        etiquetasEmocion: ETIQUETAS_EMOCION_V4,
        ...prefs
      };
    }

    if (!refrescar && cacheEstado && Date.now() - cacheEstadoEn < CACHE_ESTADO_MS) {
      return {
        ...cacheEstado,
        ...prefs
      };
    }

    try {
      const [suscripcion, voces] = await Promise.all([
        consultarSuscripcion(apiKey),
        consultarVoces(apiKey)
      ]);
      const vocesPersonalizadas = voces.filter((v) => v.esPersonalizada).length;
      const estado = {
        conectado: true,
        origenClave: origen,
        muestraClave: enmascarar(apiKey),
        hayClaveEnRecursos,
        suscripcion,
        voces,
        vocesPersonalizadas,
        modelos: MODELOS_ELEVENLABS,
        etiquetasEmocion: ETIQUETAS_EMOCION_V4,
        ...prefs,
        error: null
      };
      cacheEstado = estado;
      cacheEstadoEn = Date.now();
      return estado;
    } catch (e) {
      return {
        conectado: false,
        origenClave: origen,
        muestraClave: enmascarar(apiKey),
        hayClaveEnRecursos,
        suscripcion: cacheEstado?.suscripcion || null,
        voces: cacheEstado?.voces || [],
        vocesPersonalizadas: cacheEstado?.vocesPersonalizadas || 0,
        modelos: MODELOS_ELEVENLABS,
        etiquetasEmocion: ETIQUETAS_EMOCION_V4,
        ...prefs,
        error: e instanceof Error ? e.message : String(e)
      };
    }
  }

  async function conectar(nuevaApiKey) {
    const key = String(nuevaApiKey || '').trim();
    if (!key) {
      throw new Error('Pega tu API Key de ElevenLabs (sk_…) antes de conectar.');
    }
    const [suscripcion, voces] = await Promise.all([
      consultarSuscripcion(key),
      consultarVoces(key)
    ]);
    const cfg = guardarConfig({ apiKey: key, desconectado: false });
    try {
      guardarApisFn({ elevenlabs: key });
    } catch {}
    invalidarCache();
    const estado = {
      conectado: true,
      origenClave: 'voz',
      muestraClave: enmascarar(key),
      hayClaveEnRecursos: true,
      suscripcion,
      voces,
      vocesPersonalizadas: voces.filter((v) => v.esPersonalizada).length,
      modelos: MODELOS_ELEVENLABS,
      etiquetasEmocion: ETIQUETAS_EMOCION_V4,
      ...prefsPublicas(cfg),
      error: null
    };
    cacheEstado = estado;
    cacheEstadoEn = Date.now();
    return estado;
  }

  async function usarClaveRecursos() {
    const deRecursos = String(leerApisFn()?.elevenlabs || '').trim();
    if (!deRecursos) {
      throw new Error('No hay ninguna clave de ElevenLabs guardada en APIs de recursos.');
    }
    guardarConfig({ apiKey: '', desconectado: false });
    invalidarCache();
    return obtenerEstado({ refrescar: true });
  }

  function desconectar() {
    const cfg = guardarConfig({ apiKey: '', desconectado: true });
    invalidarCache();
    return {
      conectado: false,
      origenClave: null,
      muestraClave: '',
      hayClaveEnRecursos: Boolean(String(leerApisFn()?.elevenlabs || '').trim()),
      suscripcion: null,
      voces: [],
      vocesPersonalizadas: 0,
      modelos: MODELOS_ELEVENLABS,
      etiquetasEmocion: ETIQUETAS_EMOCION_V4,
      ...prefsPublicas(cfg)
    };
  }

  function actualizarPreferencias({ modeloPorDefecto, autoEmociones, estabilidad, similitud, estiloExpresivo } = {}) {
    const patch = {};
    if (modeloPorDefecto && MODELOS_ELEVENLABS.some((m) => m.id === modeloPorDefecto)) {
      patch.modeloPorDefecto = modeloPorDefecto;
    }
    if (typeof autoEmociones === 'boolean') {
      patch.autoEmociones = autoEmociones;
    }
    if (Number.isFinite(Number(estabilidad))) {
      patch.estabilidad = Math.max(0, Math.min(1, Number(estabilidad)));
    }
    if (Number.isFinite(Number(similitud))) {
      patch.similitud = Math.max(0, Math.min(1, Number(similitud)));
    }
    if (Number.isFinite(Number(estiloExpresivo))) {
      patch.estiloExpresivo = Math.max(0, Math.min(1, Number(estiloExpresivo)));
    }
    const cfg = guardarConfig(patch);
    const prefs = prefsPublicas(cfg);
    if (cacheEstado) {
      cacheEstado = { ...cacheEstado, ...prefs };
    }
    return prefs;
  }

  async function enriquecerEmociones(texto, { forzar = false } = {}) {
    return inyectarEmocionesV4(texto, {
      geminiApiKey: resolverGeminiKey(),
      fetchImpl: doFetch,
      forzar
    });
  }

  async function sintetizar({
    texto,
    voiceId = '',
    voiceName = '',
    modelId,
    autoEmociones,
    velocidad = 1.0,
    stability,
    similarityBoost,
    style,
    salida,
    forzar = false
  }) {
    const { apiKey } = resolverClave();
    if (!apiKey) {
      const err = new Error('ElevenLabs no está conectado. Configura tu API Key en Opciones → Voz → ElevenLabs.');
      err.code = 'NOT_CONNECTED';
      throw err;
    }

    const textoLimpio = String(texto || '').trim();
    if (!textoLimpio) {
      throw new Error('No hay texto para narrar con ElevenLabs.');
    }

    const cfg = leerConfig();
    const modelo = modelId || cfg.modeloPorDefecto || MODELO_POR_DEFECTO_ELEVENLABS;
    const modeloMeta = MODELOS_ELEVENLABS.find((m) => m.id === modelo);
    const soportaTags = soportaEmocionesModelo(modelo);
    const aplicarAutoEmociones = autoEmociones !== undefined ? Boolean(autoEmociones) : (cfg.autoEmociones !== false);

    // En Eleven v4/v3, inyectar emociones [tags] automáticamente si está activado;
    // en modelos legacy (v2/v2.5), limpiar cualquier [tag] para que no lo lea en voz alta.
    let textoFinal = textoLimpio;
    let emocionesAplicadas = false;
    let etiquetasUsadas = [];
    if (soportaTags) {
      if (aplicarAutoEmociones) {
        const enr = await enriquecerEmociones(textoLimpio, { forzar: false });
        textoFinal = enr.textoConEmociones || textoLimpio;
        etiquetasUsadas = enr.etiquetasDetectadas || [];
        emocionesAplicadas = etiquetasUsadas.length > 0;
      } else {
        etiquetasUsadas = extraerEtiquetasEmocion(textoLimpio);
        emocionesAplicadas = etiquetasUsadas.length > 0;
      }
    } else {
      textoFinal = limpiarEtiquetasEmocion(textoLimpio);
    }

    const stab = Number.isFinite(Number(stability))
      ? Math.max(0, Math.min(1, Number(stability)))
      : (cfg.estabilidad ?? (soportaTags ? 0.38 : 0.5));
    const sim = Number.isFinite(Number(similarityBoost))
      ? Math.max(0, Math.min(1, Number(similarityBoost)))
      : (cfg.similitud ?? 0.78);
    const estExp = Number.isFinite(Number(style)) ? Math.max(0, Math.min(1, Number(style))) : (cfg.estiloExpresivo ?? 0.0);
    const velNorm = Number.isFinite(Number(velocidad)) ? Number(Math.max(0.75, Math.min(1.4, Number(velocidad))).toFixed(2)) : 1.0;

    // Resolver voz (por ID o por nombre)
    const estadoActual = await obtenerEstado({ refrescar: true });
    if (estadoActual.error && !estadoActual.conectado) {
      throw new Error(estadoActual.error);
    }
    const listaVoces = estadoActual.voces || [];
    let vozObj =
      (voiceId && listaVoces.find((v) => v.voiceId === voiceId)) ||
      (voiceName && listaVoces.find((v) => v.nombre.toLowerCase() === String(voiceName).trim().toLowerCase())) ||
      (voiceName && listaVoces.find((v) => v.nombre.toLowerCase().includes(String(voiceName).trim().toLowerCase()))) ||
      (voiceId ? { voiceId, nombre: voiceName || voiceId } : listaVoces[0]);

    if (!vozObj?.voiceId) {
      throw new Error('No se encontró ninguna voz válida en tu cuenta de ElevenLabs. Selecciona una voz en el panel Voz.');
    }

    const salidaAbs = resolve(salida);
    const huella = createHash('sha1')
      .update(`elevenlabs\n${vozObj.voiceId}\n${modelo}\n${velNorm}\n${stab}\n${sim}\n${estExp}\n${textoFinal}`)
      .digest('hex');

    if (
      !forzar &&
      existsSync(salidaAbs) &&
      existsSync(`${salidaAbs}.huella`) &&
      readFileSync(`${salidaAbs}.huella`, 'utf8') === huella
    ) {
      const segsCache = segundosWav(readFileSync(salidaAbs));
      if (segsCache) {
        return {
          archivo: salidaAbs,
          segundos: Math.round(segsCache * 10) / 10,
          voiceId: vozObj.voiceId,
          vozNombre: vozObj.nombre,
          modelId: modelo,
          textoConEmociones: textoFinal,
          emocionesAplicadas,
          etiquetasUsadas,
          caracteresTexto: textoFinal.length,
          caracteresUsados: 0,
          cuotaRestante: estadoActual.suscripcion?.disponibles ?? null,
          cuotaLimite: estadoActual.suscripcion?.limite ?? null,
          cacheado: true
        };
      }
    }

    // Verificar cuota de tokens ANTES de llamar a ElevenLabs
    const costoEstimado = estimarCostoCaracteres(textoFinal, modelo);
    const sub = estadoActual.suscripcion;
    if (sub && sub.limite > 0 && sub.disponibles < costoEstimado) {
      const costoFlash = estimarCostoCaracteres(limpiarEtiquetasEmocion(textoFinal), 'eleven_flash_v2_5');
      const sugerenciaFlash =
        modelo !== 'eleven_flash_v2_5' && sub.disponibles >= costoFlash
          ? ` Puedes cambiar a «Flash v2.5» (~${costoFlash.toLocaleString('es')} créditos),`
          : '';
      const err = new Error(
        `Tokens insuficientes en ElevenLabs: te quedan ${sub.disponibles.toLocaleString('es')} créditos de ${sub.limite.toLocaleString('es')} y este guion necesita ~${costoEstimado.toLocaleString('es')}.${sugerenciaFlash} Acorta el guion o usa Google AI Studio gratis.`
      );
      err.code = 'QUOTA_INSUFFICIENT';
      err.disponibles = sub.disponibles;
      err.costoEstimado = costoEstimado;
      err.limite = sub.limite;
      throw err;
    }

    const voiceSettings = modeloMeta?.usaStyle
      ? { stability: stab, similarity_boost: sim, style: estExp, use_speaker_boost: true }
      : { stability: stab, similarity_boost: sim };

    const partes = partirTextoPorCaracteres(textoFinal, MAX_CARACTERES_BLOQUE);
    const loteDir = join(carpetaTmp, `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    mkdirSync(loteDir, { recursive: true });
    let caracteresCobrados = 0;

    try {
      const wavPartes = [];
      for (let i = 0; i < partes.length; i++) {
        const bloque = partes[i];
        const resp = await doFetch(
          `${BASE_URL}/text-to-speech/${encodeURIComponent(vozObj.voiceId)}?output_format=mp3_44100_128`,
          {
            method: 'POST',
            headers: {
              'xi-api-key': apiKey,
              'Content-Type': 'application/json',
              Accept: 'audio/mpeg'
            },
            body: JSON.stringify({
              text: bloque,
              model_id: modelo,
              voice_settings: voiceSettings
            })
          }
        );

        if (!resp.ok) {
          const errJson = await resp.json().catch(() => ({}));
          const msgApi = errJson?.detail?.message || errJson?.detail || `HTTP ${resp.status}`;
          throw new Error(
            resp.status === 401
              ? `ElevenLabs rechazó tu API Key (401): ${msgApi}`
              : resp.status === 402 || resp.status === 429 || /quota|credit|limit/i.test(String(msgApi))
                ? `Cuota de ElevenLabs alcanzada: ${msgApi}`
                : `ElevenLabs no pudo generar la voz (${resp.status}): ${msgApi}`
          );
        }

        const headerCost = Number(resp.headers?.get?.('character-cost') || resp.headers?.get?.('x-character-count') || 0);
        caracteresCobrados += headerCost > 0 ? headerCost : estimarCostoCaracteres(bloque, modelo);

        const buf = Buffer.from(await resp.arrayBuffer());
        if (buf.length < 256) {
          throw new Error('ElevenLabs devolvió un archivo de audio vacío.');
        }

        const mp3Path = join(loteDir, `parte_${i}.mp3`);
        writeFileSync(mp3Path, buf);

        if (partes.length === 1) {
          await postprocesarAudioAWav({ entrada: mp3Path, salida: salidaAbs, velocidad: velNorm });
        } else {
          const wavParte = join(loteDir, `parte_${i}.wav`);
          await postprocesarAudioAWav({ entrada: mp3Path, salida: wavParte, velocidad: velNorm });
          wavPartes.push(wavParte);
        }
      }

      if (partes.length > 1) {
        const unidoTmp = join(loteDir, 'unido.wav');
        await concatenarAudios(wavPartes, unidoTmp);
        await postprocesarAudioAWav({ entrada: unidoTmp, salida: salidaAbs, velocidad: 1.0 });
      }

      const segs = segundosWav(readFileSync(salidaAbs)) || 1;
      guardarAtomicoSeguro(`${salidaAbs}.huella`, huella);

      invalidarCache();
      let subDespues = null;
      try {
        subDespues = await consultarSuscripcion(apiKey);
      } catch {}

      return {
        archivo: salidaAbs,
        segundos: Math.round(segs * 10) / 10,
        voiceId: vozObj.voiceId,
        vozNombre: vozObj.nombre,
        modelId: modelo,
        textoConEmociones: textoFinal,
        emocionesAplicadas,
        etiquetasUsadas,
        caracteresTexto: textoFinal.length,
        caracteresUsados: caracteresCobrados,
        cuotaRestante: subDespues ? subDespues.disponibles : (sub ? Math.max(0, sub.disponibles - caracteresCobrados) : null),
        cuotaLimite: subDespues ? subDespues.limite : (sub?.limite ?? null),
        cacheado: false
      };
    } finally {
      rmSync(loteDir, { recursive: true, force: true });
    }
  }

  function registrarRutasExpress(app) {
    app.get('/api/elevenlabs/estado', async (req, res) => {
      const refrescar = req.query.refrescar === '1' || req.query.refrescar === 'true';
      const estado = await obtenerEstado({ refrescar });
      res.json({ success: true, ...estado });
    });

    app.post('/api/elevenlabs/conectar', async (req, res) => {
      try {
        const estado = await conectar(req.body?.apiKey);
        res.json({ success: true, ...estado });
      } catch (e) {
        res.status(400).json({ success: false, error: e instanceof Error ? e.message : String(e) });
      }
    });

    app.post('/api/elevenlabs/usar-clave-recursos', async (_req, res) => {
      try {
        const estado = await usarClaveRecursos();
        res.json({ success: true, ...estado });
      } catch (e) {
        res.status(400).json({ success: false, error: e instanceof Error ? e.message : String(e) });
      }
    });

    app.delete('/api/elevenlabs/conectar', (_req, res) => {
      const estado = desconectar();
      res.json({ success: true, ...estado });
    });

    app.post('/api/elevenlabs/refrescar', async (_req, res) => {
      invalidarCache();
      const estado = await obtenerEstado({ refrescar: true });
      res.json({ success: !estado.error, ...estado });
    });

    app.post('/api/elevenlabs/config', (req, res) => {
      const prefs = actualizarPreferencias(req.body || {});
      res.json({ success: true, ...prefs });
    });

    app.post('/api/elevenlabs/emociones', async (req, res) => {
      try {
        const texto = String(req.body?.texto || '').trim();
        if (!texto) {
          return res.status(400).json({ success: false, error: 'Escribe o genera primero el guion antes de inyectar emociones.' });
        }
        const r = await enriquecerEmociones(texto, { forzar: req.body?.forzar === true });
        res.json({ success: true, textoOriginal: texto, ...r });
      } catch (e) {
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) });
      }
    });
  }

  return {
    estaConectado,
    obtenerEstado,
    conectar,
    usarClaveRecursos,
    desconectar,
    actualizarPreferencias,
    enriquecerEmociones,
    sintetizar,
    registrarRutasExpress
  };
}
