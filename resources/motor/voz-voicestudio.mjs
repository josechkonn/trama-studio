/**
 * TRAMA Studio — Motor de Voz Local VoiceStudio (https://github.com/debpalash/VoiceStudio)
 *
 * - 100% local en Apple Silicon (Metal/MPS) con cero consumo de tokens ni dependencia de nube.
 * - Funciona como proveedor directo de voz Y como respaldo automático cuando ElevenLabs no está
 *   disponible o se queda sin cuota/tokens (emparejando automáticamente voces por nombre, ej. Bity → Bity).
 * - Detecta automáticamente VoiceStudio.app (/Volumes/Externo/Applications, /Applications, ~/Applications),
 *   el CLI `~/.local/bin/voicestudio` y el puerto vivo publicado en
 *   `~/Library/Application Support/VoiceStudio/backend.json` (por defecto http://127.0.0.1:3900).
 * - Soporta clonación zero-shot de voces (`POST /profiles`) y síntesis de longitud ilimitada (`POST /generate`),
 *   adaptando las etiquetas expresivas de ElevenLabs (`[laughs warmly]` → `[laughter]`, `[sighs]` → `[sigh]`)
 *   y limpiando las no soportadas para que nunca se lean corchetes en voz alta.
 * - Masteriza la salida a WAV 24 kHz mono PCM 16-bit a -16.0 LUFS consistente con el pipeline de TRAMA.
 */

import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path, { basename, dirname, join } from 'node:path';
import { carpetasAplicacionesMac } from './plataforma.mjs';

const DEFAULT_VOICESTUDIO_URL = 'http://127.0.0.1:3900';
const CACHE_ESTADO_MS = 8_000;
const GENERATE_TIMEOUT_MS = 25 * 60 * 1000; // 25 min (descarga inicial / carga MPS / guiones largos)

export function formatearErrorRedVoiceStudio(err, baseUrl = DEFAULT_VOICESTUDIO_URL) {
  if (!err) return 'Error desconocido al comunicarse con VoiceStudio.';
  if (err.name === 'AbortError' || err.code === 'ABORT_ERR') {
    return 'Síntesis en VoiceStudio cancelada.';
  }
  const msg = String(err.message || err || '').trim();
  // Si ya es un error explícito de VoiceStudio o dominio, respetarlo tal cual
  if (msg && !/^fetch failed$/i.test(msg) && !/headers timeout|body timeout|ECONNREFUSED|ECONNRESET|ETIMEDOUT|UND_ERR_/i.test(msg)) {
    return msg;
  }
  const cause = err.cause || {};
  const code = String(cause.code || err.code || '').toUpperCase();
  const causeMsg = String(cause.message || '').trim();
  if (code === 'UND_ERR_HEADERS_TIMEOUT' || code === 'UND_ERR_BODY_TIMEOUT' || code === 'ETIMEDOUT' || /timeout/i.test(causeMsg)) {
    return `VoiceStudio tardó demasiado en responder (${code || 'TIMEOUT'}). Si estás usando VoxCPM2 en descarga/carga inicial o un guion largo, espera un momento o prueba el motor OmniVoice en Opciones → Voz.`;
  }
  if (code === 'ECONNREFUSED' || code === 'ENOTFOUND') {
    return `No se pudo conectar con VoiceStudio en ${baseUrl} (${code}). Verifica que VoiceStudio esté iniciado en Opciones → Voz.`;
  }
  if (code === 'ECONNRESET' || code === 'UND_ERR_SOCKET' || code === 'EPIPE') {
    return `VoiceStudio cerró la conexión durante la síntesis (${code}). Reintenta o cambia temporalmente al motor OmniVoice en Opciones → Voz.`;
  }
  return `Error de red con VoiceStudio (${baseUrl}): ${[code, causeMsg || msg].filter(Boolean).join(' · ') || 'conexión interrumpida'}`;
}

async function postFormSinLimiteHeaders({ url, form, timeoutMs = GENERATE_TIMEOUT_MS, signal = null }) {
  const encoded = new Response(form);
  const bodyBuf = Buffer.from(await encoded.arrayBuffer());
  const contentType = encoded.headers.get('content-type');
  const parsed = new URL(url);
  const lib = parsed.protocol === 'https:' ? https : http;

  return await new Promise((resolve, reject) => {
    let settled = false;
    const finishErr = (e) => {
      if (settled) return;
      settled = true;
      cleanupAbort();
      reject(e);
    };

    const req = lib.request(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
        path: `${parsed.pathname}${parsed.search}`,
        method: 'POST',
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(bodyBuf.length),
          Accept: 'application/x-ndjson, audio/wav, application/json, */*'
        }
      },
      (incoming) => {
        if (settled) return;
        settled = true;
        cleanupAbort();
        const status = incoming.statusCode || 0;
        const onAbortIncoming = () => {
          try { incoming.destroy(Object.assign(new Error('Síntesis cancelada'), { name: 'AbortError' })); } catch {}
        };
        if (signal) {
          if (signal.aborted) {
            onAbortIncoming();
          } else {
            signal.addEventListener('abort', onAbortIncoming, { once: true });
            incoming.once('close', () => signal.removeEventListener('abort', onAbortIncoming));
          }
        }
        const collectBuffer = () =>
          new Promise((ok, mal) => {
            const chunks = [];
            incoming.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
            incoming.on('end', () => ok(Buffer.concat(chunks)));
            incoming.on('error', mal);
          });
        resolve({
          ok: status >= 200 && status < 300,
          status,
          headers: {
            get: (k) => {
              const v = incoming.headers[String(k).toLowerCase()];
              return Array.isArray(v) ? v.join(', ') : (v ?? null);
            }
          },
          nodeStream: incoming,
          arrayBuffer: async () => {
            const b = await collectBuffer();
            return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
          },
          text: async () => (await collectBuffer()).toString('utf8')
        });
      }
    );

    req.setTimeout(timeoutMs, () => {
      const err = new Error('VoiceStudio tardó demasiado en responder');
      err.code = 'ETIMEDOUT';
      req.destroy(err);
    });

    const onAbort = () => {
      const err = new Error('Síntesis en VoiceStudio cancelada');
      err.name = 'AbortError';
      req.destroy(err);
    };
    const cleanupAbort = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
    };
    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    req.on('error', finishErr);
    req.end(bodyBuf);
  });
}

async function leerEventosNdjson(res, { onProgress = null, motorElegido = '' } = {}) {
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let totalChunks = 0;
  let completedChunks = 0;
  let doneEvent = null;

  const procesarLinea = (rawLine) => {
    const line = rawLine.trim();
    if (!line) return; // keepalive '\n' de VoiceStudio
    let ev = null;
    try { ev = JSON.parse(line); } catch { return; }
    if (!ev || typeof ev !== 'object') return;
    const tipo = String(ev.type || '').toLowerCase();
    if (tipo === 'start') {
      totalChunks = Number(ev.total_chunks || 0) || totalChunks;
      onProgress?.({ tipo: 'inicio', total: totalChunks, motor: motorElegido, sampleRate: ev.sample_rate });
    } else if (tipo === 'chunk') {
      completedChunks = Math.max(completedChunks + 1, (Number(ev.seq) || 0) + 1);
      onProgress?.({ tipo: 'fragmento', actual: completedChunks, total: totalChunks, motor: motorElegido });
    } else if (tipo === 'warning') {
      onProgress?.({ tipo: 'aviso', codigo: ev.code, mensaje: ev.message || ev.code || 'Aviso de VoiceStudio' });
    } else if (tipo === 'error') {
      const detalle = ev.message || ev.detail || ev.error || ev.code || 'Error interno al sintetizar en VoiceStudio';
      throw new Error(`VoiceStudio: ${typeof detalle === 'string' ? detalle : JSON.stringify(detalle)}`);
    } else if (tipo === 'done') {
      doneEvent = ev;
      onProgress?.({ tipo: 'listo', duracion: Number(ev.duration || 0) || 0, motor: motorElegido });
    }
  };

  if (res.nodeStream) {
    for await (const chunk of res.nodeStream) {
      buffer += decoder.decode(chunk, { stream: true });
      let nl = buffer.indexOf('\n');
      while (nl !== -1) {
        procesarLinea(buffer.slice(0, nl));
        buffer = buffer.slice(nl + 1);
        nl = buffer.indexOf('\n');
      }
    }
  } else if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          buffer += decoder.decode(value, { stream: true });
          let nl = buffer.indexOf('\n');
          while (nl !== -1) {
            procesarLinea(buffer.slice(0, nl));
            buffer = buffer.slice(nl + 1);
            nl = buffer.indexOf('\n');
          }
        }
      }
    } finally {
      try { reader.releaseLock(); } catch {}
    }
  } else {
    const allText = await res.text();
    for (const line of allText.split('\n')) procesarLinea(line);
  }

  buffer += decoder.decode();
  if (buffer.trim()) procesarLinea(buffer);

  if (!doneEvent) {
    throw new Error('VoiceStudio cerró el stream sin confirmar el archivo WAV final.');
  }
  return doneEvent;
}

const MAPA_TAGS_OMNIVOICE = [
  [/\[(laughs?(?:\s+warmly)?|chuckles?|giggles?|laughing)\]/gi, '[laughter]'],
  [/\[(sighs?|exhales?|gasps?)\]/gi, '[sigh]'],
  [/\[(surprised|amazed|shocked)\]/gi, '[surprise-ah]']
];

const TAGS_NATIVOS_OMNIVOICE = new Set([
  '[laughter]',
  '[sigh]',
  '[confirmation-en]',
  '[question-en]',
  '[question-ah]',
  '[question-oh]',
  '[question-ei]',
  '[question-yi]',
  '[surprise-ah]',
  '[surprise-oh]',
  '[surprise-wa]',
  '[surprise-yo]',
  '[dissatisfaction-hnn]'
]);

const MAPA_EMOCION_INSTRUCT = {
  urgent: 'tono urgente, alerta y directo',
  excited: 'tono entusiasmado, dinámico y lleno de energía',
  curious: 'tono curioso, cercano e intrigante',
  confident: 'tono seguro, firme y claro',
  serious: 'tono serio y enfático',
  warmly: 'tono cálido, amigable y cercano',
  softly: 'tono suave y reflexivo',
  whispers: 'tono casi susurrado e íntimo',
  'laughs warmly': 'sonriente, cálido y expresivo',
  sighs: 'con leve suspiro expresivo y natural'
};

/**
 * Extrae una dirección expresiva natural (`instruct`) desde etiquetas [tag] o estilo explícito
 * para motores locales con dirección emocional como VoxCPM2 (48 kHz MPS) o CosyVoice 3.
 */
export function extraerDireccionEmocionalVoiceStudio(texto = '', estiloExplicito = '') {
  if (String(estiloExplicito || '').trim()) return String(estiloExplicito).trim().slice(0, 220);
  const encontradas = [];
  const vistas = new Set();
  for (const m of String(texto || '').matchAll(/\[([^\]]{2,36})\]/g)) {
    const k = m[1].trim().toLowerCase();
    const desc = MAPA_EMOCION_INSTRUCT[k];
    if (desc && !vistas.has(desc)) {
      vistas.add(desc);
      encontradas.push(desc);
      if (encontradas.length >= 2) break;
    }
  }
  if (!encontradas.length) return '';
  return `Habla en español natural y expresivo con ${encontradas.join(' y ')}`;
}

/**
 * Adapta un guion con Audio Tags de ElevenLabs v4 para OmniVoice / VoiceStudio:
 * conserva risas/suspiros soportados por OmniVoice y elimina tags narrativos no soportados
 * para que el motor local nunca lea corchetes literalmente.
 */
export function adaptarTextoParaVoiceStudio(texto = '', engineId = 'omnivoice') {
  let out = String(texto || '').trim();
  if (!out) return '';
  const soportaTagsOmni = !engineId || engineId === 'omnivoice';
  if (soportaTagsOmni) {
    for (const [rx, reemplazo] of MAPA_TAGS_OMNIVOICE) {
      out = out.replace(rx, reemplazo);
    }
  }
  out = out.replace(/\[[^\]]{1,48}\]/g, (match) => {
    const low = match.toLowerCase();
    return soportaTagsOmni && TAGS_NATIVOS_OMNIVOICE.has(low) ? low : '';
  });
  return out.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

export function normalizarPerfilesVoiceStudio(perfiles = [], baseUrl = DEFAULT_VOICESTUDIO_URL) {
  const lista = (Array.isArray(perfiles) ? perfiles : []).map((p) => {
    const id = String(p?.id || '').trim();
    const nombre = String(p?.name || 'Voz local').trim();
    const esDemo = Boolean(p?.is_demo);
    const tipo = String(p?.kind || 'clone').toLowerCase();
    return {
      id,
      nombre,
      idioma: String(p?.language || 'Spanish'),
      tipo,
      esClonada: tipo === 'clone' && !esDemo,
      esDemo,
      descripcion: String(p?.description || (esDemo ? 'Voz demo incluida en VoiceStudio' : tipo === 'clone' ? 'Voz clonada local (0 tokens)' : 'Voz diseñada en VoiceStudio')),
      refText: String(p?.ref_text || ''),
      audioUrl: id ? `/api/voicestudio/audio/${encodeURIComponent(id)}` : '',
      audioRemoto: p?.audio_url ? `${baseUrl.replace(/\/+$/, '')}${p.audio_url}` : ''
    };
  }).filter((v) => v.id);

  // Priorizar voces clonadas reales del usuario (Bity, etc.) por encima de la Demo Voice
  return lista.sort((a, b) => {
    if (a.esDemo !== b.esDemo) return a.esDemo ? 1 : -1;
    if (a.esClonada !== b.esClonada) return a.esClonada ? -1 : 1;
    return a.nombre.localeCompare(b.nombre, 'es');
  });
}

export function resolverVozEquivalenteVoiceStudio(nombreBuscado = '', voces = [], vozPorDefectoId = '') {
  const lista = Array.isArray(voces) ? voces : [];
  if (!lista.length) return null;
  const limpio = String(nombreBuscado || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  if (limpio) {
    const exacta = lista.find((v) => v.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === limpio);
    if (exacta) return exacta;
    const parcial = lista.find((v) => {
      const vn = v.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return vn.includes(limpio) || limpio.includes(vn);
    });
    if (parcial) return parcial;
  }

  if (vozPorDefectoId) {
    const porId = lista.find((v) => v.id === vozPorDefectoId);
    if (porId) return porId;
  }

  return lista.find((v) => !v.esDemo) || lista[0];
}

export function debeUsarRespaldoVoiceStudio(err) {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const status = Number(err.status || err.statusCode || 0);
  const msg = String(err.message || err || '').toLowerCase();
  if (code === 'QUOTA_INSUFFICIENT' || code === 'NO_API_KEY' || code === 'ECONNREFUSED' || code === 'ENOTFOUND' || code === 'ETIMEDOUT') {
    return true;
  }
  if ([401, 402, 403, 429, 500, 502, 503, 504].includes(status)) return true;
  if (/cuota|quota|credit|token|sin api key|no est[aá] conectado|rate limit|unauthorized|fetch failed|network|timeout|unavailable/i.test(msg)) {
    return true;
  }
  return false;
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

function guardarAtomico(ruta, contenido) {
  mkdirSync(dirname(ruta), { recursive: true });
  const tmp = `${ruta}.tmp.${process.pid}.${Date.now()}`;
  writeFileSync(tmp, contenido, 'utf8');
  copyFileSync(tmp, ruta);
  rmSync(tmp, { force: true });
}

async function masterizarAWavTrama({ entrada, salida }) {
  mkdirSync(dirname(salida), { recursive: true });
  const tmpOut = `${salida}.vs.${Date.now()}.wav`;
  // Cadena de masterización de estudio calibrada para salida raw de motores neuronales:
  // limpia subgraves (<65 Hz), despeja la caja de 240 Hz (-1.1 dB), restaura presencia/cuerpo
  // vocal (1.7 kHz +0.9 dB) y aire de condensador (7 kHz +1.2 dB), con loudnorm broadcast en una sola pasada.
  const filtroEstudio =
    'highpass=f=65:p=2,equalizer=f=240:t=q:w=0.8:g=-1.1,equalizer=f=1700:t=q:w=0.8:g=0.9,treble=g=1.2:f=7000:w=0.7,loudnorm=I=-16:TP=-1.5:LRA=11';
  await new Promise((ok, mal) => {
    execFile(
      'ffmpeg',
      [
        '-nostdin', '-y', '-v', 'error',
        '-i', entrada,
        '-af', filtroEstudio,
        '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le',
        tmpOut
      ],
      (err) => {
        if (err || !existsSync(tmpOut)) {
          execFile(
            'ffmpeg',
            ['-nostdin', '-y', '-v', 'error', '-i', entrada, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', tmpOut],
            (err2) => {
              if (err2 || !existsSync(tmpOut)) {
                return mal(new Error(`No se pudo convertir el audio de VoiceStudio a WAV: ${err2?.message || err?.message || 'ffmpeg falló'}`));
              }
              copyFileSync(tmpOut, salida);
              rmSync(tmpOut, { force: true });
              ok(null);
            }
          );
        } else {
          copyFileSync(tmpOut, salida);
          rmSync(tmpOut, { force: true });
          ok(null);
        }
      }
    );
  });
}

async function concatenarWavsVoiceStudio(entradas, salida) {
  if (entradas.length === 1) {
    copyFileSync(entradas[0], salida);
    return;
  }
  const listaPath = `${salida}.concat.txt`;
  const contenido = entradas.map((p) => `file '${String(p).replace(/'/g, "'\\''")}'`).join('\n');
  writeFileSync(listaPath, contenido, 'utf8');
  try {
    await new Promise((ok, mal) => {
      execFile(
        'ffmpeg',
        ['-nostdin', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', listaPath, '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', salida],
        (err) => {
          if (err || !existsSync(salida)) {
            return mal(new Error(`No se pudieron unir los lotes de audio de VoiceStudio: ${err?.message || 'ffmpeg falló'}`));
          }
          ok(null);
        }
      );
    });
  } finally {
    rmSync(listaPath, { force: true });
  }
}

/** File name of one finished batch: same text, voice and settings → same part, so an interrupted voice resumes from it. */
export function nombreParteVoz({ texto, profileId, lang, speed, motor, instruct = '' }) {
  return `${createHash('sha1').update(JSON.stringify({ v: 1, texto, profileId, lang, speed, motor, instruct })).digest('hex')}.wav`;
}

export function dividirTextoEnLotesVoiceStudio(texto, maxChars = 1500) {
  const limpio = String(texto || '').trim();
  if (!limpio || limpio.length <= maxChars) return limpio ? [limpio] : [];
  const oraciones = limpio.split(/(?<=[.!?…\n])\s+/).filter(Boolean);
  const lotes = [];
  let actual = '';
  const empujar = (pieza) => {
    if (!pieza) return;
    if (!actual) {
      actual = pieza;
    } else if (actual.length + 1 + pieza.length <= maxChars) {
      actual = `${actual} ${pieza}`;
    } else {
      lotes.push(actual);
      actual = pieza;
    }
  };
  for (const oracion of oraciones) {
    if (oracion.length <= maxChars) {
      empujar(oracion);
      continue;
    }
    if (actual) {
      lotes.push(actual);
      actual = '';
    }
    const palabras = oracion.split(/\s+/).filter(Boolean);
    for (const palabra of palabras) {
      if (palabra.length > maxChars) {
        if (actual) {
          lotes.push(actual);
          actual = '';
        }
        for (let i = 0; i < palabra.length; i += maxChars) {
          lotes.push(palabra.slice(i, i + maxChars));
        }
      } else {
        empujar(palabra);
      }
    }
  }
  if (actual) lotes.push(actual);
  return lotes;
}

async function prepararAudioReferenciaClon({ entrada, salidaTmp, maxSegundos = 18.5 }) {
  mkdirSync(dirname(salidaTmp), { recursive: true });
  await new Promise((ok, mal) => {
    execFile(
      'ffmpeg',
      [
        '-nostdin', '-y', '-v', 'error',
        '-i', entrada,
        '-t', String(maxSegundos),
        '-af', 'highpass=f=55:p=2',
        '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le',
        salidaTmp
      ],
      (err) => (err ? mal(err) : ok(null))
    );
  });
}

/**
 * Where VoiceStudio (Electron, productName "VoiceStudio", electron-builder) lives on each OS:
 *  - macOS: VoiceStudio.app in any Applications folder (system, user, every mounted disk).
 *  - Windows: per-user NSIS install (%LOCALAPPDATA%\Programs\VoiceStudio) or Program Files.
 *  - Linux: deb in /opt/VoiceStudio (its `voicestudio` wrapper runs the CLI); AppImages are found via the CLI on PATH.
 * The bundled CLI is <resources>/cli/voicestudio(.exe); backend.json sits in Electron's userData folder.
 */
export function rutasVoiceStudio(c = {}) {
  const platform = c.platform || process.platform;
  const env = c.env || process.env;
  const home = c.home || os.homedir();
  const p = platform === 'win32' ? path.win32 : path.posix;
  if (platform === 'darwin') {
    return {
      instalaciones: carpetasAplicacionesMac(c).map((dir) => {
        const app = p.join(dir, 'VoiceStudio.app');
        return { app, exe: null, cli: p.join(app, 'Contents', 'Resources', 'cli', 'voicestudio') };
      }),
      clis: [p.join(home, '.local', 'bin', 'voicestudio'), '/usr/local/bin/voicestudio', '/opt/homebrew/bin/voicestudio'],
      datos: p.join(home, 'Library', 'Application Support', 'VoiceStudio')
    };
  }
  if (platform === 'win32') {
    const raices = [p.join(env.LOCALAPPDATA || p.join(home, 'AppData', 'Local'), 'Programs'), env.ProgramFiles || 'C:\\Program Files'];
    return {
      instalaciones: raices.map((raiz) => {
        const app = p.join(raiz, 'VoiceStudio');
        return { app, exe: p.join(app, 'VoiceStudio.exe'), cli: p.join(app, 'resources', 'cli', 'voicestudio.exe') };
      }),
      clis: [],
      datos: p.join(env.APPDATA || p.join(home, 'AppData', 'Roaming'), 'VoiceStudio')
    };
  }
  const app = '/opt/VoiceStudio';
  return {
    instalaciones: [{ app, exe: p.join(app, 'voicestudio'), cli: p.join(app, 'resources', 'cli', 'voicestudio') }],
    clis: [p.join(home, '.local', 'bin', 'voicestudio'), '/usr/local/bin/voicestudio', '/usr/bin/voicestudio'],
    datos: p.join(env.XDG_CONFIG_HOME || p.join(home, '.config'), 'VoiceStudio')
  };
}

export const URL_DESCARGA_VOICESTUDIO = 'https://github.com/debpalash/VoiceStudio/releases/latest';

/**
 * Turns a location the user picked (Buscar ubicación…) into app / executable / CLI:
 * the macOS .app, the Windows .exe or its folder, a Linux AppImage, wrapper or folder, or the bundled CLI itself.
 */
export function instalacionDesdeRuta(ruta, platform = process.platform) {
  const p = platform === 'win32' ? path.win32 : path.posix;
  const limpia = String(ruta || '').replace(/[\\/]+$/, '');
  const nombre = p.basename(limpia).toLowerCase();
  const enCli = p.basename(p.dirname(limpia)).toLowerCase() === 'cli';
  if (enCli && (nombre === 'voicestudio' || nombre === 'voicestudio.exe')) return { app: null, exe: null, cli: limpia };
  if (platform === 'darwin') {
    const app = nombre.endsWith('.app') ? limpia : p.join(limpia, 'VoiceStudio.app');
    return { app, exe: null, cli: p.join(app, 'Contents', 'Resources', 'cli', 'voicestudio') };
  }
  if (platform === 'win32') {
    const app = nombre.endsWith('.exe') ? p.dirname(limpia) : limpia;
    return { app, exe: nombre.endsWith('.exe') ? limpia : p.join(app, 'VoiceStudio.exe'), cli: p.join(app, 'resources', 'cli', 'voicestudio.exe') };
  }
  if (nombre.endsWith('.appimage')) return { app: limpia, exe: limpia, cli: null };
  if (nombre === 'voicestudio' || nombre === 'voicestudio-desktop') {
    const app = p.dirname(limpia);
    return { app, exe: limpia, cli: p.join(app, 'resources', 'cli', 'voicestudio') };
  }
  return { app: limpia, exe: p.join(limpia, 'voicestudio'), cli: p.join(limpia, 'resources', 'cli', 'voicestudio') };
}

export function detectarInstalacionVoiceStudio({ userDataDir, rutaManual, ctx = {}, existe = existsSync, leer = (f) => readFileSync(f, 'utf8') } = {}) {
  const rutas = rutasVoiceStudio(ctx);
  const sep = (ctx.platform || process.platform) === 'win32' ? path.win32 : path.posix;
  // A location the user picked comes first; then the usual install places.
  const manual = rutaManual ? instalacionDesdeRuta(rutaManual, ctx.platform || process.platform) : null;
  const usaManual = Boolean(manual && ((manual.app && existe(manual.app)) || (manual.cli && existe(manual.cli))));
  const instalacion = (usaManual ? manual : null) || rutas.instalaciones.find((i) => existe(i.app)) || null;
  const appPath = instalacion?.app || null;
  const exePath = instalacion?.exe && existe(instalacion.exe) ? instalacion.exe : null;
  // A CLI the user put on PATH first (as before), then the one bundled with the app.
  const cliPath = [...rutas.clis, instalacion?.cli].filter(Boolean).find((p) => existe(p)) || null;

  let backendRecord = null;
  try {
    const parsed = JSON.parse(leer(sep.join(userDataDir || rutas.datos, 'backend.json')));
    if (parsed && typeof parsed.url === 'string') backendRecord = parsed;
  } catch {}

  // The app folder is there but its executable is not (an interrupted install, or one an antivirus cleaned up).
  const incompleta = Boolean(appPath && instalacion?.exe && !exePath && existe(appPath));
  return {
    instalado: Boolean(appPath || cliPath),
    incompleta,
    exeEsperado: incompleta ? instalacion.exe : null,
    manual: usaManual,
    appPath,
    exePath,
    cliPath,
    backendRecord,
    urlDescubierta: backendRecord?.url || DEFAULT_VOICESTUDIO_URL
  };
}

/**
 * How to start VoiceStudio in the background. On macOS its CLI, else `open -g`. Elsewhere the executable first:
 * the bundled CLI only wakes the desktop app and fails with backend_stopped when it cannot find it.
 */
export function comandoArrancarVoiceStudio(inst, platform = process.platform) {
  if (platform !== 'darwin' && inst.exePath) return [inst.exePath, ['--background']];
  if (inst.cliPath) return [inst.cliPath, ['voices', 'list', '--json']];
  if (platform === 'darwin' && inst.appPath) return ['open', ['-g', '-a', inst.appPath, '--args', '--background']];
  return null;
}

export function crearMotorVoiceStudio(appSupportDir, { fetchImpl, userDataDir } = {}) {
  const carpetaVoz = join(appSupportDir, 'data', 'voz');
  const archivoConfig = join(carpetaVoz, 'voicestudio.json');
  const carpetaTmp = join(carpetaVoz, 'tmp-voicestudio');
  const carpetaPartes = join(carpetaVoz, 'partes-voicestudio');
  mkdirSync(carpetaVoz, { recursive: true });

  const doFetch = (...args) => (fetchImpl || globalThis.fetch)(...args);

  let cacheEstado = { ts: 0, data: null };

  function leerConfig() {
    try {
      const raw = JSON.parse(readFileSync(archivoConfig, 'utf8'));
      return {
        urlPersonalizada: String(raw.urlPersonalizada || '').trim(),
        respaldoAutomaticoElevenLabs: raw.respaldoAutomaticoElevenLabs !== false,
        vozPorDefectoId: String(raw.vozPorDefectoId || '').trim(),
        vozPorDefectoNombre: String(raw.vozPorDefectoNombre || '').trim(),
        idiomaPorDefecto: String(raw.idiomaPorDefecto || 'Spanish').trim() || 'Spanish',
        motorPorDefecto: String(raw.motorPorDefecto || '').trim(),
        rutaManual: String(raw.rutaManual || '').trim()
      };
    } catch {
      return {
        urlPersonalizada: '',
        respaldoAutomaticoElevenLabs: true,
        vozPorDefectoId: '',
        vozPorDefectoNombre: '',
        idiomaPorDefecto: 'Spanish',
        motorPorDefecto: '',
        rutaManual: ''
      };
    }
  }

  function guardarConfig(parcial = {}) {
    const actual = leerConfig();
    // «Buscar ubicación…»: only a location where VoiceStudio really is gets saved ('' clears it).
    if (parcial.rutaManual !== undefined && String(parcial.rutaManual || '').trim()) {
      const ruta = String(parcial.rutaManual).trim();
      if (!detectarInstalacionVoiceStudio({ userDataDir, rutaManual: ruta }).manual) {
        throw new Error(`No encontré VoiceStudio en «${ruta}». Elige VoiceStudio.app (Mac), VoiceStudio.exe o su carpeta (Windows), o el AppImage (Linux).`);
      }
    }
    const nuevo = {
      ...actual,
      ...(parcial.urlPersonalizada !== undefined ? { urlPersonalizada: String(parcial.urlPersonalizada || '').trim().replace(/\/+$/, '') } : {}),
      ...(typeof parcial.respaldoAutomaticoElevenLabs === 'boolean' ? { respaldoAutomaticoElevenLabs: parcial.respaldoAutomaticoElevenLabs } : {}),
      ...(parcial.vozPorDefectoId !== undefined ? { vozPorDefectoId: String(parcial.vozPorDefectoId || '').trim() } : {}),
      ...(parcial.vozPorDefectoNombre !== undefined ? { vozPorDefectoNombre: String(parcial.vozPorDefectoNombre || '').trim() } : {}),
      ...(parcial.idiomaPorDefecto !== undefined ? { idiomaPorDefecto: String(parcial.idiomaPorDefecto || 'Spanish').trim() || 'Spanish' } : {}),
      ...(parcial.motorPorDefecto !== undefined ? { motorPorDefecto: String(parcial.motorPorDefecto || '').trim() } : {}),
      ...(parcial.rutaManual !== undefined ? { rutaManual: String(parcial.rutaManual || '').trim() } : {}),
      actualizadoEn: new Date().toISOString()
    };
    guardarAtomico(archivoConfig, JSON.stringify(nuevo, null, 2));
    cacheEstado = { ts: 0, data: null };
    return nuevo;
  }

  function resolverBaseUrl() {
    const cfg = leerConfig();
    if (cfg.urlPersonalizada) return cfg.urlPersonalizada.replace(/\/+$/, '');
    const inst = detectarInstalacionVoiceStudio({ userDataDir, rutaManual: leerConfig().rutaManual });
    return (inst.urlDescubierta || DEFAULT_VOICESTUDIO_URL).replace(/\/+$/, '');
  }

  async function fetchJsonConTimeout(url, opts = {}, timeoutMs = 4500) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await doFetch(url, { ...opts, signal: ctrl.signal });
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch {}
      return { ok: res.ok, status: res.status, json, text };
    } finally {
      clearTimeout(timer);
    }
  }

  let ultimoMotores = [];
  let ultimoMotorActivo = '';
  let ultimoModeloActivo = '';

  async function obtenerSalud(baseUrl) {
    try {
      const r = await fetchJsonConTimeout(`${baseUrl}/health`, {}, 2500);
      if (r.ok) return { ok: true, engine: String(r.json?.engine || '').trim() };
      // Fallback: /profiles también indica servidor vivo
      const r2 = await fetchJsonConTimeout(`${baseUrl}/profiles`, {}, 2500);
      return { ok: r2.ok, engine: '' };
    } catch {
      return { ok: false, engine: '' };
    }
  }

  async function comprobarSalud(baseUrl) {
    return (await obtenerSalud(baseUrl)).ok;
  }

  async function iniciarServidorLocal({ timeoutMs = 35_000 } = {}) {
    const inst = detectarInstalacionVoiceStudio({ userDataDir, rutaManual: leerConfig().rutaManual });
    const baseInicial = resolverBaseUrl();
    if (await comprobarSalud(baseInicial)) {
      cacheEstado = { ts: 0, data: null };
      return { iniciado: true, yaEstabaActivo: true, url: baseInicial };
    }
    if (!inst.instalado) {
      throw new Error('VoiceStudio no está instalado en este equipo. Descárgalo desde https://github.com/debpalash/VoiceStudio/releases, ábrelo una vez y vuelve a intentarlo.');
    }
    if (inst.incompleta) {
      throw new Error(`La instalación de VoiceStudio está incompleta: falta «${inst.exeEsperado}». Reinstálalo con «Descargar VoiceStudio» o elige dónde está con «Buscar ubicación…».`);
    }

    // Lanzar VoiceStudio en segundo plano (sin robar foco) usando su CLI oficial o el bundle Electron
    const arranque = comandoArrancarVoiceStudio(inst);
    if (arranque) {
      const child = spawn(arranque[0], arranque[1], { detached: true, stdio: 'ignore', windowsHide: true });
      child.on('error', () => {});
      child.unref();
    }

    const limite = Date.now() + timeoutMs;
    while (Date.now() < limite) {
      await new Promise((r) => setTimeout(r, 800));
      const baseAhora = resolverBaseUrl();
      if (await comprobarSalud(baseAhora)) {
        cacheEstado = { ts: 0, data: null };
        return { iniciado: true, yaEstabaActivo: false, url: baseAhora };
      }
    }
    throw new Error('VoiceStudio no levantó su motor local a tiempo. Ábrelo y, si es la primera vez, pulsa «Instalar entorno local» y espera a que termine; luego vuelve a intentarlo.');
  }

  async function estadoPublico({ refrescar = false } = {}) {
    if (!refrescar && cacheEstado.data && Date.now() - cacheEstado.ts < CACHE_ESTADO_MS) {
      return cacheEstado.data;
    }
    const cfg = leerConfig();
    const inst = detectarInstalacionVoiceStudio({ userDataDir, rutaManual: leerConfig().rutaManual });
    const baseUrl = resolverBaseUrl();
    const salud = await obtenerSalud(baseUrl);
    const vivo = salud.ok;

    if (!vivo) {
      const res = {
        instalado: inst.instalado,
        incompleta: inst.incompleta,
        exeEsperado: inst.exeEsperado,
        appPath: inst.appPath,
        cliPath: inst.cliPath,
        exePath: inst.exePath,
        ubicacionManual: inst.manual,
        urlDescarga: URL_DESCARGA_VOICESTUDIO,
        ejecutando: false,
        listo: false,
        modeloListo: false,
        etapa: inst.incompleta ? 'incomplete' : inst.backendRecord?.stage || (inst.instalado ? 'stopped' : 'not_installed'),
        url: baseUrl,
        urlPersonalizada: cfg.urlPersonalizada,
        respaldoAutomaticoElevenLabs: cfg.respaldoAutomaticoElevenLabs,
        idiomaPorDefecto: cfg.idiomaPorDefecto,
        vozPorDefectoId: cfg.vozPorDefectoId,
        vozPorDefectoNombre: cfg.vozPorDefectoNombre,
        motorActivo: null,
        modeloActivo: null,
        motores: [],
        voces: [],
        vocesClonadas: 0,
        modelosFaltantes: [],
        error: null
      };
      cacheEstado = { ts: Date.now(), data: res };
      return res;
    }

    const [rProf, rEng, rSetup] = await Promise.all([
      fetchJsonConTimeout(`${baseUrl}/profiles`, {}, 5000).catch(() => ({ ok: false })),
      fetchJsonConTimeout(`${baseUrl}/engines`, {}, 5000).catch(() => ({ ok: false })),
      fetchJsonConTimeout(`${baseUrl}/setup/status`, {}, 5000).catch(() => ({ ok: false }))
    ]);

    const voces = rProf.ok ? normalizarPerfilesVoiceStudio(rProf.json, baseUrl) : [];
    const ttsEng = rEng.ok ? rEng.json?.tts : null;
    const motoresNuevos = Array.isArray(ttsEng?.backends)
      ? ttsEng.backends
          .filter((b) => b.available)
          .map((b) => ({
            id: b.id,
            nombre: b.display_name || b.id,
            clona: Boolean(b.supports_cloning),
            emociones: Boolean(b.supports_emotion || b.expression_caps?.emotion === 'direction' || b.expression_caps?.emotion === 'graded'),
            modoEmocion: b.expression_caps?.emotion || 'none',
            acelerado: b.routing_status === 'accelerated',
            dispositivo: b.effective_device || 'cpu',
            maxRefSeg: Number(b.max_ref_seconds || 15)
          }))
      : null;
    if (motoresNuevos && motoresNuevos.length) ultimoMotores = motoresNuevos;
    if (ttsEng?.active) ultimoMotorActivo = ttsEng.active;
    if (ttsEng?.active_model) ultimoModeloActivo = ttsEng.active_model;
    const motores = motoresNuevos ?? ultimoMotores;
    const modelosFaltantes = Array.isArray(rSetup.json?.missing_models)
      ? rSetup.json.missing_models
      : Array.isArray(rSetup.json?.missing)
        ? rSetup.json.missing
        : [];
    const modeloListo = rSetup.ok
      ? Boolean(rSetup.json?.models_ready === true || rSetup.json?.ready === true || modelosFaltantes.length === 0)
      : true;

    const vocesClonadas = voces.filter((v) => v.esClonada).length;
    const defaultVoice =
      voces.find((v) => v.id === cfg.vozPorDefectoId) ||
      voces.find((v) => !v.esDemo) ||
      voces[0] ||
      null;

    const res = {
      instalado: true,
      incompleta: false,
      appPath: inst.appPath,
      cliPath: inst.cliPath,
      exePath: inst.exePath,
      ubicacionManual: inst.manual,
      urlDescarga: URL_DESCARGA_VOICESTUDIO,
      ejecutando: true,
      listo: true,
      modeloListo,
      etapa: modeloListo ? 'ready' : 'downloading_model',
      url: baseUrl,
      urlPersonalizada: cfg.urlPersonalizada,
      respaldoAutomaticoElevenLabs: cfg.respaldoAutomaticoElevenLabs,
      idiomaPorDefecto: cfg.idiomaPorDefecto,
      vozPorDefectoId: defaultVoice?.id || cfg.vozPorDefectoId,
      vozPorDefectoNombre: defaultVoice?.nombre || cfg.vozPorDefectoNombre,
      motorActivo: ttsEng?.active || salud.engine || ultimoMotorActivo || cfg.motorPorDefecto || 'omnivoice',
      modeloActivo: ttsEng?.active_model || ultimoModeloActivo || 'k2-fsa/OmniVoice',
      motores,
      voces,
      vocesClonadas,
      modelosFaltantes,
      error: null
    };
    cacheEstado = { ts: Date.now(), data: res };
    return res;
  }

  async function asegurarActivo() {
    const baseUrl = resolverBaseUrl();
    if (await comprobarSalud(baseUrl)) return baseUrl;
    const inicio = await iniciarServidorLocal({ timeoutMs: 35_000 });
    return inicio.url;
  }

  async function obtenerAudioPerfil(profileId) {
    const baseUrl = resolverBaseUrl();
    const res = await doFetch(`${baseUrl}/profiles/${encodeURIComponent(profileId)}/audio`);
    if (!res.ok) throw new Error(`VoiceStudio devolvió ${res.status} al leer el audio del perfil.`);
    const buf = Buffer.from(await res.arrayBuffer());
    return { buffer: buf, contentType: res.headers.get('content-type') || 'audio/wav' };
  }

  async function clonarVoz({ nombre, audioPath, audioBuffer, audioFilename = 'referencia.wav', refText = '', idioma = 'Spanish' }) {
    const cleanName = String(nombre || '').trim();
    if (!cleanName) throw new Error('Indica un nombre para la voz clonada.');
    const baseUrl = await asegurarActivo();
    mkdirSync(carpetaTmp, { recursive: true });

    let archivoListo = audioPath;
    let archivoTempCreado = null;
    if (!archivoListo && audioBuffer) {
      const crudo = join(carpetaTmp, `clone_in_${Date.now()}_${basename(audioFilename).replace(/[^a-zA-Z0-9._-]/g, '_')}`);
      writeFileSync(crudo, audioBuffer);
      const limpio = join(carpetaTmp, `clone_ref_${Date.now()}.wav`);
      await prepararAudioReferenciaClon({ entrada: crudo, salidaTmp: limpio, maxSegundos: 18.5 });
      rmSync(crudo, { force: true });
      archivoListo = limpio;
      archivoTempCreado = limpio;
    } else if (archivoListo && existsSync(archivoListo)) {
      const limpio = join(carpetaTmp, `clone_ref_${Date.now()}.wav`);
      await prepararAudioReferenciaClon({ entrada: archivoListo, salidaTmp: limpio, maxSegundos: 18.5 });
      archivoListo = limpio;
      archivoTempCreado = limpio;
    } else {
      throw new Error('Falta un archivo de audio válido para clonar la voz.');
    }

    try {
      const bytes = readFileSync(archivoListo);
      const form = new FormData();
      form.append('name', cleanName);
      form.append('kind', 'clone');
      form.append('language', idioma || 'Spanish');
      if (refText && String(refText).trim()) form.append('ref_text', String(refText).trim());
      form.append('ref_audio', new Blob([bytes], { type: 'audio/wav' }), `${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'voz'}.wav`);

      const res = await doFetch(`${baseUrl}/profiles`, { method: 'POST', body: form });
      const text = await res.text();
      let data = null;
      try { data = JSON.parse(text); } catch {}
      if (!res.ok) {
        throw new Error(data?.detail || data?.error?.message || text || `VoiceStudio devolvió HTTP ${res.status} al clonar la voz.`);
      }
      cacheEstado = { ts: 0, data: null };
      const perfil = normalizarPerfilesVoiceStudio([data], baseUrl)[0];
      if (perfil) {
        guardarConfig({ vozPorDefectoId: perfil.id, vozPorDefectoNombre: perfil.nombre });
      }
      return perfil || data;
    } finally {
      if (archivoTempCreado) rmSync(archivoTempCreado, { force: true });
    }
  }

  async function sintetizar({
    texto,
    voiceId = '',
    voiceName = '',
    idioma = '',
    velocidad = 1.0,
    engine = '',
    estiloInstruccion = '',
    salida,
    forzar = false,
    onProgress = null,
    signal = null
  }) {
    const cfg = leerConfig();
    const baseUrl = await asegurarActivo();
    const est = await estadoPublico({ refrescar: true });
    const motorElegido = engine || cfg.motorPorDefecto || est.motorActivo || 'omnivoice';
    const textoLimpio = adaptarTextoParaVoiceStudio(texto, motorElegido);
    if (!textoLimpio) throw new Error('No hay texto para locutar en VoiceStudio.');
    if (!salida) throw new Error('Falta la ruta de salida del WAV.');
    if (!est.modeloListo && est.modelosFaltantes?.length) {
      throw new Error(`VoiceStudio aún está descargando el modelo local (${est.modelosFaltantes.map((m) => m.repo_id || m.label).join(', ')}). Espera unos segundos y reintenta.`);
    }

    let perfil = null;
    if (voiceId) perfil = est.voces.find((v) => v.id === voiceId) || null;
    if (!perfil && voiceName) perfil = resolverVozEquivalenteVoiceStudio(voiceName, est.voces, cfg.vozPorDefectoId);
    if (!perfil) perfil = resolverVozEquivalenteVoiceStudio('', est.voces, cfg.vozPorDefectoId);
    if (!perfil) {
      throw new Error('No hay voces creadas en VoiceStudio todavía. Clona o crea una voz en Opciones → Voz → VoiceStudio.');
    }

    const lang = idioma || cfg.idiomaPorDefecto || perfil.idioma || 'Spanish';
    const speed = Number.isFinite(Number(velocidad)) ? Math.max(0.7, Math.min(1.4, Number(velocidad))) : 1.0;
    const motorMeta = (est.motores || []).find((m) => m.id === motorElegido);
    const soportaDireccion = Boolean(motorMeta?.emociones || motorElegido === 'voxcpm2' || motorElegido === 'cosyvoice' || motorElegido === 'indextts2');
    // Evitar pasar el prompt genérico de Google AI Studio ("Lee en español neutro...") como `instruct`
    // en perfiles clonados de VoxCPM2: en VoxCPM2 cualquier `instruct` desactiva prompt_wav_path + prompt_text
    // (modo continuación fiel) y degrada la identidad de la voz clonada.
    const estiloLimpio =
      motorElegido === 'voxcpm2' && perfil.esClonada && /^lee en espa[ñn]ol/i.test(String(estiloInstruccion || '').trim())
        ? ''
        : estiloInstruccion;
    const instruct = soportaDireccion ? extraerDireccionEmocionalVoiceStudio(texto, estiloLimpio) : '';
    const esOmniVoice = motorElegido === 'omnivoice' || motorElegido === 'omnivoice-subprocess';

    const huella = createHash('sha1')
      .update(
        JSON.stringify({
          v: 'vs3',
          textoLimpio,
          profileId: perfil.id,
          refUrl: perfil.audioRemoto || '',
          refText: perfil.refText || '',
          lang,
          speed,
          motorElegido,
          instruct
        })
      )
      .digest('hex');
    const archivoHuella = `${salida}.huella`;
    if (!forzar && existsSync(salida) && existsSync(archivoHuella)) {
      try {
        if (readFileSync(archivoHuella, 'utf8').trim() === huella) {
          const bufExistente = readFileSync(salida);
          const seg = segundosWav(bufExistente);
          if (seg && seg > 0.3) {
            return {
              salida,
              segundos: Math.round(seg * 100) / 100,
              voiceId: perfil.id,
              vozNombre: perfil.nombre,
              motor: motorElegido,
              idioma: lang,
              cacheado: true,
              textoHablado: textoLimpio
            };
          }
        }
      } catch {}
    }

    mkdirSync(carpetaTmp, { recursive: true });
    const rawTmp = join(carpetaTmp, `gen_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.wav`);
    const lotes = dividirTextoEnLotesVoiceStudio(textoLimpio, 1500);
    const lotesTmp = [];
    const partes = [];
    const totalLetras = lotes.reduce((n, l) => n + l.length, 0) || 1;

    const sintetizarLote = async (textoLote, destinoWav, indiceLote, totalLotes) => {
      // Fragmentos cortos evitan superar el timeout de 305s por fragmento en MPS (Apple Silicon) con num_step=40.
      const maxChunkChars = esOmniVoice ? 260 : motorElegido === 'voxcpm2' ? 320 : 600;
      const form = new FormData();
      form.append('text', textoLote);
      form.append('profile_id', perfil.id);
      form.append('language', lang);
      form.append('speed', String(speed));
      // `raw` evita doble compresión/EQ "broadcast" dentro de VoiceStudio; TRAMA aplica su cadena calibrada en 1 pasada.
      form.append('effect_preset', 'raw');
      // Referencias de estudio limpias no deben pasar por denoiser agresivo (degrada timbre y armónicos vocales).
      form.append('denoise', 'false');
      form.append('wav_bits', '16');
      form.append('max_chunk_chars', String(maxChunkChars));
      if (esOmniVoice) {
        // Parámetros calibrados de alta fidelidad de clonación (ECAPA-TDNN ~0.95): nitidez de difusión y fidelidad tímbrica.
        form.append('num_step', '40');
        form.append('guidance_scale', '2.2');
        form.append('t_shift', '0.15');
        form.append('postprocess_output', 'true');
      }
      // stream=true activa NDJSON con keepalive cada 15s en VoiceStudio, evitando timeouts de cabeceras (300s)
      form.append('stream', 'true');
      if (instruct) {
        form.append('instruct', instruct);
        if (motorElegido === 'indextts2') form.append('emo_text', instruct);
      }
      if (engine || cfg.motorPorDefecto) form.append('engine', engine || cfg.motorPorDefecto);

      if (indiceLote === 0) {
        onProgress?.({ tipo: 'enviando', motor: motorElegido, voz: perfil.nombre });
      }

      const res = fetchImpl
        ? await doFetch(`${baseUrl}/generate`, { method: 'POST', body: form, ...(signal ? { signal } : {}) })
        : await postFormSinLimiteHeaders({ url: `${baseUrl}/generate`, form, timeoutMs: GENERATE_TIMEOUT_MS, signal });

      const contentType = String(res.headers?.get?.('content-type') || '').toLowerCase();
      if (!res.ok) {
        const errText = await res.text();
        let errJson = null;
        try { errJson = JSON.parse(errText); } catch {}
        const detalle = errJson?.detail || errJson?.error?.message || errText || `VoiceStudio devolvió HTTP ${res.status}`;
        throw new Error(`VoiceStudio: ${typeof detalle === 'string' ? detalle : JSON.stringify(detalle)}`);
      }

      let metaDur = Number(res.headers?.get?.('x-audio-duration') || 0) || 0;
      let metaEngine = motorElegido;

      if (contentType.includes('ndjson')) {
        const doneEv = await leerEventosNdjson(res, {
          onProgress: (ev) => {
            if (!onProgress) return;
            // Overall fraction of the script already voiced, weighted by the length of each batch.
            const previas = lotes.slice(0, indiceLote).reduce((n, l) => n + l.length, 0);
            const hecho = ev.tipo === 'listo' ? 1 : ev.tipo === 'fragmento' && ev.total ? Math.min(1, ev.actual / ev.total) : 0;
            const conAvance = ev.tipo !== 'aviso' && !(ev.tipo === 'fragmento' && !ev.total);
            onProgress({
              ...ev,
              lote: indiceLote + 1,
              totalLotes,
              ...(conAvance ? { avance: Math.min(1, (previas + hecho * (lotes[indiceLote]?.length || 0)) / totalLetras) } : {})
            });
          },
          motorElegido
        });
        const audioUrlRel =
          doneEv.audio_url ||
          (doneEv.audio_path
            ? `/audio/${encodeURIComponent(doneEv.audio_path)}`
            : doneEv.audio_id
              ? `/audio/${encodeURIComponent(doneEv.audio_id)}.wav`
              : doneEv.id
                ? `/audio/${encodeURIComponent(doneEv.id)}.wav`
                : '');
        if (!audioUrlRel) {
          throw new Error('VoiceStudio terminó el stream pero no devolvió la ruta del WAV generado.');
        }
        const audioFullUrl = /^https?:\/\//i.test(audioUrlRel)
          ? audioUrlRel
          : `${baseUrl}${audioUrlRel.startsWith('/') ? '' : '/'}${audioUrlRel}`;
        const resWav = await doFetch(audioFullUrl, signal ? { signal } : undefined);
        if (!resWav.ok) {
          throw new Error(`No se pudo descargar el WAV generado por VoiceStudio (${resWav.status}).`);
        }
        const wavBytes = Buffer.from(await resWav.arrayBuffer());
        if (wavBytes.length < 44) {
          throw new Error('VoiceStudio devolvió un audio vacío o corrupto.');
        }
        writeFileSync(destinoWav, wavBytes);
        if (doneEv.duration) metaDur = Number(doneEv.duration) || metaDur;
        if (doneEv.engine) metaEngine = doneEv.engine;
      } else if (contentType.includes('audio/') || contentType.includes('octet-stream')) {
        const rawBytes = Buffer.from(await res.arrayBuffer());
        if (rawBytes.length < 44) {
          throw new Error('VoiceStudio devolvió un audio vacío o corrupto.');
        }
        writeFileSync(destinoWav, rawBytes);
      } else {
        const bodyBuf = Buffer.from(await res.arrayBuffer());
        if (bodyBuf.length >= 12 && bodyBuf.subarray(0, 4).toString('ascii') === 'RIFF' && bodyBuf.subarray(8, 12).toString('ascii') === 'WAVE') {
          writeFileSync(destinoWav, bodyBuf);
        } else {
          const bodyText = bodyBuf.toString('utf8');
          let data = null;
          try { data = JSON.parse(bodyText); } catch {}
          const audioUrlRel =
            data?.audio_url ||
            (data?.audio_path ? `/audio/${encodeURIComponent(data.audio_path)}` : '') ||
            (data?.audio_id ? `/audio/${encodeURIComponent(data.audio_id)}.wav` : (data?.id ? `/audio/${encodeURIComponent(data.id)}.wav` : ''));
          if (!audioUrlRel) {
            throw new Error('VoiceStudio no devolvió audio ni URL de audio tras generar la locución.');
          }
          const audioFullUrl = /^https?:\/\//i.test(audioUrlRel)
            ? audioUrlRel
            : `${baseUrl}${audioUrlRel.startsWith('/') ? '' : '/'}${audioUrlRel}`;
          const resWav = await doFetch(audioFullUrl, signal ? { signal } : undefined);
          if (!resWav.ok) {
            throw new Error(`No se pudo descargar el WAV generado por VoiceStudio (${resWav.status}).`);
          }
          writeFileSync(destinoWav, Buffer.from(await resWav.arrayBuffer()));
          if (data?.duration) metaDur = Number(data.duration) || metaDur;
          if (data?.engine) metaEngine = data.engine;
        }
      }
      return { metaDur, metaEngine };
    };

    try {
      let metaDur = 0;
      let metaEngine = motorElegido;
      if (lotes.length <= 1) {
        const r = await sintetizarLote(textoLimpio, rawTmp, 0, 1);
        metaDur = r.metaDur;
        metaEngine = r.metaEngine;
      } else {
        for (let i = 0; i < lotes.length; i += 1) {
          const loteWav = join(carpetaTmp, `gen_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}.wav`);
          lotesTmp.push(loteWav);
          const parte = join(carpetaPartes, nombreParteVoz({ texto: lotes[i], profileId: perfil.id, lang, speed, motor: motorElegido, instruct }));
          partes.push(parte);
          const segGuardados = existsSync(parte) ? segundosWav(readFileSync(parte)) : 0;
          if (segGuardados > 0.3) {
            // Voiced in an earlier run that was cut off.
            copyFileSync(parte, loteWav);
            metaDur += segGuardados;
            const hechas = lotes.slice(0, i + 1).reduce((n, l) => n + l.length, 0);
            onProgress?.({ tipo: 'recuperado', lote: i + 1, totalLotes: lotes.length, motor: motorElegido, avance: hechas / totalLetras });
            continue;
          }
          const r = await sintetizarLote(lotes[i], loteWav, i, lotes.length);
          metaDur += r.metaDur || 0;
          if (r.metaEngine) metaEngine = r.metaEngine;
          mkdirSync(carpetaPartes, { recursive: true });
          copyFileSync(loteWav, `${parte}.tmp`);
          renameSync(`${parte}.tmp`, parte);
        }
        await concatenarWavsVoiceStudio(lotesTmp, rawTmp);
      }

      await masterizarAWavTrama({ entrada: rawTmp, salida });
      writeFileSync(archivoHuella, huella, 'utf8');
      // The whole voice is saved: its parts are no longer needed.
      for (const p of partes) rmSync(p, { force: true });

      const finalBuf = readFileSync(salida);
      const seg = segundosWav(finalBuf) || metaDur || 1;
      return {
        salida,
        segundos: Math.round(seg * 100) / 100,
        voiceId: perfil.id,
        vozNombre: perfil.nombre,
        motor: metaEngine,
        idioma: lang,
        cacheado: false,
        textoHablado: textoLimpio
      };
    } catch (err) {
      if (err?.name === 'AbortError' || err?.code === 'ABORT_ERR') throw err;
      const mensajeClaro = formatearErrorRedVoiceStudio(err, baseUrl);
      if (mensajeClaro !== err?.message) {
        const wrapped = new Error(mensajeClaro, { cause: err });
        if (err?.code) wrapped.code = err.code;
        throw wrapped;
      }
      throw err;
    } finally {
      rmSync(rawTmp, { force: true });
      for (const f of lotesTmp) rmSync(f, { force: true });
    }
  }

  async function seleccionarMotor(engineId) {
    const limpio = String(engineId || '').trim();
    if (!limpio) throw new Error('Indica el ID del motor TTS de VoiceStudio (ej. omnivoice o voxcpm2).');
    const baseUrl = await asegurarActivo();
    const r = await fetchJsonConTimeout(
      `${baseUrl}/engines/select`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ family: 'tts', backend_id: limpio })
      },
      15_000
    );
    if (!r.ok) {
      const detalle = r.json?.detail || r.json?.error || r.text || `HTTP ${r.status}`;
      throw new Error(`No se pudo activar el motor «${limpio}» en VoiceStudio: ${typeof detalle === 'string' ? detalle : JSON.stringify(detalle)}`);
    }
    guardarConfig({ motorPorDefecto: limpio });
    cacheEstado = { ts: 0, data: null };
    return await estadoPublico({ refrescar: true });
  }

  function registrarRutasExpress(app) {
    app.get('/api/voicestudio/estado', async (req, res) => {
      try {
        const est = await estadoPublico({ refrescar: req.query.refrescar === '1' });
        res.json({ success: true, ...est });
      } catch (e) {
        res.status(500).json({ success: false, error: e.message });
      }
    });

    app.post('/api/voicestudio/iniciar', async (_req, res) => {
      try {
        const r = await iniciarServidorLocal({ timeoutMs: 45_000 });
        const est = await estadoPublico({ refrescar: true });
        res.json({ success: true, ...r, ...est });
      } catch (e) {
        res.status(500).json({ success: false, error: e.message });
      }
    });

    app.post('/api/voicestudio/config', async (req, res) => {
      try {
        guardarConfig(req.body || {});
        const est = await estadoPublico({ refrescar: true });
        res.json({ success: true, ...est });
      } catch (e) {
        res.status(400).json({ success: false, error: e.message });
      }
    });

    app.post('/api/voicestudio/motor', async (req, res) => {
      try {
        const engineId = String(req.body?.motor || req.body?.engine || req.body?.backend_id || '').trim();
        const est = await seleccionarMotor(engineId);
        res.json({ success: true, ...est });
      } catch (e) {
        res.status(400).json({ success: false, error: e.message });
      }
    });

    app.get('/api/voicestudio/voces', async (_req, res) => {
      try {
        const est = await estadoPublico({ refrescar: true });
        res.json({ success: true, voces: est.voces, ejecutando: est.ejecutando });
      } catch (e) {
        res.status(500).json({ success: false, error: e.message });
      }
    });

    app.get('/api/voicestudio/audio/:id', async (req, res) => {
      try {
        const { buffer, contentType } = await obtenerAudioPerfil(req.params.id);
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'no-cache');
        res.send(buffer);
      } catch (e) {
        res.status(404).json({ success: false, error: e.message });
      }
    });

    app.post('/api/voicestudio/clonar', async (req, res) => {
      try {
        const { nombre, audioPath, audioBase64, audioFilename, refText, idioma } = req.body || {};
        let audioBuffer = null;
        if (audioBase64) {
          const limpio = String(audioBase64).replace(/^data:[^;]+;base64,/, '');
          audioBuffer = Buffer.from(limpio, 'base64');
        }
        const perfil = await clonarVoz({
          nombre,
          audioPath,
          audioBuffer,
          audioFilename: audioFilename || 'referencia.wav',
          refText: refText || '',
          idioma: idioma || 'Spanish'
        });
        const est = await estadoPublico({ refrescar: true });
        res.json({ success: true, perfil, ...est });
      } catch (e) {
        res.status(400).json({ success: false, error: e.message });
      }
    });
  }

  return {
    archivoConfig,
    leerConfig,
    guardarConfig,
    resolverBaseUrl,
    estadoPublico,
    iniciarServidorLocal,
    obtenerAudioPerfil,
    clonarVoz,
    seleccionarMotor,
    sintetizar,
    registrarRutasExpress,
    estaDisponibleParaRespaldo: async () => {
      const cfg = leerConfig();
      if (!cfg.respaldoAutomaticoElevenLabs) return false;
      const est = await estadoPublico({ refrescar: false });
      return Boolean(est.instalado || est.ejecutando);
    }
  };
}
