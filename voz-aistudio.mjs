/**
 * TRAMA Studio — Motor Real de Google AI Studio TTS (Google AI Studio vía CDP)
 *
 * Conecta la cuenta de Google del usuario mediante Chrome / Edge / Brave vía CDP (`playwright-core`)
 * contra `https://aistudio.google.com/generate-speech?hl=en` (Gemini 3.8 Flash TTS, gratis con tu cuenta de Google).
 *
 * Características:
 * - Login real de Google en navegador del sistema (`POST /api/voz/conectar`) -> guarda perfil en
 *   `~/Library/Application Support/TRAMA Studio/data/voz/perfil` y `cuenta.json`.
 * - Selección de cualquiera de las +2.000 voces reales de AI Studio en el buscador (`Search voices`),
 *   incluyendo las 30 voces clásicas (`Achird`, `Kore`, `Zephyr`, `Puck`, `Charon`, `Fenrir`, `Orus`, `Aoede`...)
 *   y las 30 voces destacadas del panel (`Fola`, `Bodi`, `Lumi`, `Enzo`, `Riko`, `Cruz`, `Tova`...).
 * - Soporte nativo para `Style instructions` (tono/acento/estilo de actuación en AI Studio), etiquetas en línea
 *   (`<short pause>`, `<sigh>`, `<laugh>`, `<breath>`) y ajuste de `velocidad` sin deformar el tono (`atempo`) +
 *   masterización EBU R128 a -16.0 LUFS (24 kHz mono PCM 16-bit).
 * - Caché instantáneo por huella SHA-1 (`.huella`) igual que Sloth.
 * - Soporte opcional adicional por `GEMINI_API_KEY` (`v1beta/interactions` con `gemini-3.8-flash-tts`).
 * - CERO fallback falso a `say` de macOS: o sale de Google AI Studio real o pide conectar la cuenta / subir audio.
 */

import { spawn, execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const URL_VOZ = 'https://aistudio.google.com/generate-speech?hl=en';
const URL_ENTRAR = `https://accounts.google.com/ServiceLogin?continue=${encodeURIComponent(URL_VOZ)}`;
const PUERTO_CDP = Number(process.env.TRAMA_VOZ_CDP_PORT || 9339);
const ESPERA_MAXIMA_MS = 50_000;

const NAVEGADORES_SISTEMA =
  process.platform === 'win32'
    ? [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
      ]
    : process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Volumes/Externo/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
          '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
          '/Volumes/Externo/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
          '/Applications/Chromium.app/Contents/MacOS/Chromium'
        ]
      : [
          '/opt/google/chrome/chrome',
          '/usr/bin/google-chrome',
          '/opt/microsoft/msedge/msedge',
          '/usr/bin/chromium'
        ];

// Las 30 voces preconstruidas clásicas de Google AI Studio / Gemini TTS (incluyendo Achird)
export const VOCES_CLASICAS_AISTUDIO = [
  { nombre: 'Achird', descripcion: 'Friendly & warm · Amigable, cercana y natural', grupo: 'Clásicas AI Studio' },
  { nombre: 'Kore', descripcion: 'Firm & serene · Firme, profesional y documental', grupo: 'Clásicas AI Studio' },
  { nombre: 'Orus', descripcion: 'Firm & clear · Pedagógica, técnica y articulada', grupo: 'Clásicas AI Studio' },
  { nombre: 'Zephyr', descripcion: 'Bright & energetic · Brillante y dinámica (Reels)', grupo: 'Clásicas AI Studio' },
  { nombre: 'Puck', descripcion: 'Upbeat & witty · Ágil, conversacional y expresiva', grupo: 'Clásicas AI Studio' },
  { nombre: 'Charon', descripcion: 'Informative & deep · Informativa, seria y profunda', grupo: 'Clásicas AI Studio' },
  { nombre: 'Fenrir', descripcion: 'Excitable & intense · Grave, intensa y cinematográfica', grupo: 'Clásicas AI Studio' },
  { nombre: 'Aoede', descripcion: 'Breezy & natural · Fluida, cálida y melódica', grupo: 'Clásicas AI Studio' },
  { nombre: 'Sulafat', descripcion: 'Warm & rich · Cálida y envolvente', grupo: 'Clásicas AI Studio' },
  { nombre: 'Sadaltager', descripcion: 'Knowledgeable · Experta y divulgativa', grupo: 'Clásicas AI Studio' },
  { nombre: 'Sadachbia', descripcion: 'Lively · Viva y entusiasta', grupo: 'Clásicas AI Studio' },
  { nombre: 'Vindemiatrix', descripcion: 'Gentle · Suave y reflexiva', grupo: 'Clásicas AI Studio' },
  { nombre: 'Leda', descripcion: 'Youthful · Juvenil y fresca', grupo: 'Clásicas AI Studio' },
  { nombre: 'Callirrhoe', descripcion: 'Easy-going · Relajada y fluida', grupo: 'Clásicas AI Studio' },
  { nombre: 'Autonoe', descripcion: 'Bright · Clara y luminosa', grupo: 'Clásicas AI Studio' },
  { nombre: 'Enceladus', descripcion: 'Breathy · Íntima y suave', grupo: 'Clásicas AI Studio' },
  { nombre: 'Iapetus', descripcion: 'Clear · Nítida y precisa', grupo: 'Clásicas AI Studio' },
  { nombre: 'Umbriel', descripcion: 'Easy-going · Serena y equilibrada', grupo: 'Clásicas AI Studio' },
  { nombre: 'Algieba', descripcion: 'Smooth · Tersa y elegante', grupo: 'Clásicas AI Studio' },
  { nombre: 'Despina', descripcion: 'Smooth · Suave y armónica', grupo: 'Clásicas AI Studio' },
  { nombre: 'Erinome', descripcion: 'Clear · Cristalina y directa', grupo: 'Clásicas AI Studio' },
  { nombre: 'Algenib', descripcion: 'Gravelly · Textura grave con carácter', grupo: 'Clásicas AI Studio' },
  { nombre: 'Rasalgethi', descripcion: 'Informative · Narración documental clásica', grupo: 'Clásicas AI Studio' },
  { nombre: 'Laomedeia', descripcion: 'Upbeat · Animada y positiva', grupo: 'Clásicas AI Studio' },
  { nombre: 'Achernar', descripcion: 'Soft · Cálida y pausada', grupo: 'Clásicas AI Studio' },
  { nombre: 'Alnilam', descripcion: 'Firm · Autoritaria y contundente', grupo: 'Clásicas AI Studio' },
  { nombre: 'Schedar', descripcion: 'Even · Estable y neutra', grupo: 'Clásicas AI Studio' },
  { nombre: 'Gacrux', descripcion: 'Mature · Madura y con aplomo', grupo: 'Clásicas AI Studio' },
  { nombre: 'Pulcherrima', descripcion: 'Forward · Proyectada y clara', grupo: 'Clásicas AI Studio' },
  { nombre: 'Zubenelgenubi', descripcion: 'Casual · Casual y espontánea', grupo: 'Clásicas AI Studio' }
];

// Las 30 voces destacadas del panel Extended Voice Library de AI Studio (idénticas a Sloth)
export const VOCES_PANEL_EXTENDIDO = [
  { nombre: 'Fola', descripcion: 'Clear and friendly · Medium pitch', grupo: 'Call Center / News' },
  { nombre: 'Bodi', descripcion: 'Quiet and intimate · Low pitch', grupo: 'Tutor' },
  { nombre: 'Lumi', descripcion: 'Warm and approachable · Low pitch', grupo: 'Tutor' },
  { nombre: 'Sola', descripcion: 'Gentle and relaxed · Very high pitch', grupo: 'Tutor' },
  { nombre: 'Koda', descripcion: 'Direct and helpful · Medium-low pitch', grupo: 'Commercial Voiceover' },
  { nombre: 'Nika', descripcion: 'Warm and approachable · Medium pitch', grupo: 'Commercial Voiceover' },
  { nombre: 'Tavi', descripcion: 'Quiet and intimate · Medium-high pitch', grupo: 'Commercial Voiceover' },
  { nombre: 'Kira', descripcion: 'Cool and confident · Medium pitch', grupo: 'Instructional' },
  { nombre: 'Ludo', descripcion: 'Confident and clear · Low pitch', grupo: 'Instructional' },
  { nombre: 'Mako', descripcion: 'Energetic and colorful · Low pitch', grupo: 'Instructional' },
  { nombre: 'Brio', descripcion: 'Quiet and intimate · Medium-low pitch', grupo: 'Podcast' },
  { nombre: 'Jori', descripcion: 'Warm and approachable · Medium-low pitch', grupo: 'Podcast' },
  { nombre: 'Rami', descripcion: 'Warm and approachable · Low pitch', grupo: 'Podcast' },
  { nombre: 'Enzo', descripcion: 'Crisp and eager · Low pitch', grupo: 'Storyteller' },
  { nombre: 'Riko', descripcion: 'Confident and clear · Deep pitch', grupo: 'Storyteller' },
  { nombre: 'Sami', descripcion: 'Cool and confident · Low pitch', grupo: 'Storyteller' },
  { nombre: 'Gero', descripcion: 'Clear and friendly · Low pitch', grupo: 'Digital Assistant' },
  { nombre: 'Neno', descripcion: 'Deep and velvety · Deep pitch', grupo: 'Digital Assistant' },
  { nombre: 'Olin', descripcion: 'Light and precise · Low pitch', grupo: 'Digital Assistant' },
  { nombre: 'Daro', descripcion: 'Confident and clear · Low pitch', grupo: 'Call Center / News' },
  { nombre: 'Hali', descripcion: 'Calm and comforting · Medium-high pitch', grupo: 'Call Center / News' },
  { nombre: 'Arlo', descripcion: 'Confident and clear · Deep pitch', grupo: 'Concierge' },
  { nombre: 'Cleo', descripcion: 'Warm and engaging · Medium-high pitch', grupo: 'Concierge' },
  { nombre: 'Finn', descripcion: 'Warm and approachable · Low pitch', grupo: 'Concierge' },
  { nombre: 'Enya', descripcion: 'Direct and professional · Medium pitch', grupo: 'Tech Support' },
  { nombre: 'Jett', descripcion: 'Warm and empathetic · Deep pitch', grupo: 'Tech Support' },
  { nombre: 'Knox', descripcion: 'Warm and conversational · Low pitch', grupo: 'Tech Support' },
  { nombre: 'Cruz', descripcion: 'Poised and professional · Deep pitch', grupo: 'Professional' },
  { nombre: 'Elio', descripcion: 'Calm and comforting · Medium pitch', grupo: 'Professional' },
  { nombre: 'Tova', descripcion: 'Resonant and soothing · Medium-low pitch', grupo: 'Professional' }
];

function combinarVoces(leidas = []) {
  const resultado = [];
  const vistas = new Set();
  for (const lista of [VOCES_CLASICAS_AISTUDIO, leidas, VOCES_PANEL_EXTENDIDO]) {
    for (const v of lista || []) {
      if (!v?.nombre) continue;
      const key = v.nombre.toLowerCase();
      if (vistas.has(key)) continue;
      vistas.add(key);
      resultado.push(v);
    }
  }
  return resultado;
}

export function vocesDelPanel(texto) {
  const r = String(texto || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const voces = [];
  const vistas = new Set();
  let grupo = '';
  for (let i = 0; i < r.length; i++) {
    if (/^View all \d+$/i.test(r[i + 1] ?? '')) {
      grupo = r[i];
      continue;
    }
    if (!grupo || r[i] === 'Current' || !/^[\p{L}][\p{L}\p{N}' -]*$/u.test(r[i])) continue;
    const desc = r[i + 1] === 'Current' ? r[i + 2] : r[i + 1];
    if (desc && /·.*pitch/i.test(desc) && !vistas.has(r[i])) {
      vistas.add(r[i]);
      voces.push({
        nombre: r[i],
        descripcion: desc.replace(/\.\s*·/, ' ·'),
        grupo
      });
    }
  }
  return voces;
}

export function segundosWav(b) {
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

export function textoParaVoz(md) {
  return String(md || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^#+ .*$/gm, '')
    .split(/\n\s*\n/)
    .map((p) => p.split(/\s+/).join(' ').trim())
    .filter(Boolean)
    .join('\n\n');
}

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * ¿La voz cubre su texto? Nadie habla a más de ~4,2 palabras por segundo: un audio más corto que eso salió recortado
 * (AI Studio a veces corta una generación larga sin dar error).
 */
export function vozIncompleta(texto, segundos) {
  const n = String(texto || '').split(/\s+/).filter(Boolean).length;
  return n >= 25 && Number(segundos) > 0 && Number(segundos) < n / 4.2;
}

/** Trozos de hasta `maximo` palabras cortados en párrafos (o en frases si un párrafo es más largo). */
export function partirTexto(texto, maximo = 350) {
  const palabras = (t) => t.split(/\s+/).filter(Boolean).length;
  if (palabras(texto) <= maximo + 80) return [texto];
  const bloques = [];
  for (const parrafo of String(texto).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)) {
    if (palabras(parrafo) <= maximo) { bloques.push(parrafo); continue; }
    let actual = '';
    for (const frase of parrafo.match(/[^.!?…]+[.!?…]+[»"”)]*\s*|[^.!?…]+$/g) || [parrafo]) {
      if (actual && palabras(actual + frase) > maximo) { bloques.push(actual.trim()); actual = ''; }
      actual += frase;
    }
    if (actual.trim()) bloques.push(actual.trim());
  }
  const partes = [];
  let actual = '';
  for (const b of bloques) {
    if (actual && palabras(actual) + palabras(b) > maximo) { partes.push(actual); actual = ''; }
    actual = actual ? `${actual}\n\n${b}` : b;
  }
  if (actual) partes.push(actual);
  return partes;
}
const mensajeError = (e) => String(e instanceof Error ? e.message : e).split('\n')[0];

async function avisosPagina(page) {
  const texto = await page
    .evaluate(() =>
      [...document.querySelectorAll('mat-snack-bar-container, [role=alert], .error, .error-message')]
        .map((d) => d.innerText.trim())
        .filter(Boolean)
        .join(' · ')
    )
    .catch(() => '');
  return texto ? `: ${texto}` : '';
}

function guardarAtomico(ruta, contenido) {
  mkdirSync(dirname(ruta), { recursive: true });
  const tmp = `${ruta}.tmp.${process.pid}`;
  writeFileSync(tmp, contenido, 'utf8');
  copyFileSync(tmp, ruta);
  rmSync(tmp, { force: true });
}

async function postprocesarWav({ entrada, salida, velocidad = 1.0 }) {
  mkdirSync(dirname(salida), { recursive: true });
  const vel = Number.isFinite(Number(velocidad)) ? Math.max(0.75, Math.min(1.4, Number(velocidad))) : 1.0;
  const filtros = [];
  if (Math.abs(vel - 1.0) >= 0.03) {
    filtros.push(`atempo=${vel.toFixed(2)}`);
  }
  filtros.push('loudnorm=I=-16:TP=-1.5:LRA=11');

  const tmpOut = `${salida}.master.${Date.now()}.wav`;
  await new Promise((resOk) => {
    execFile(
      'ffmpeg',
      ['-nostdin', '-y', '-v', 'error', '-i', entrada, '-af', filtros.join(','), '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', tmpOut],
      (err) => {
        if (err || !existsSync(tmpOut)) {
          // Si falla loudnorm en audios ultracortos, convertir directo a WAV 24kHz PCM 16-bit con atempo
          const fallbackFilters = Math.abs(vel - 1.0) >= 0.03 ? ['-af', `atempo=${vel.toFixed(2)}`] : [];
          execFile(
            'ffmpeg',
            ['-nostdin', '-y', '-v', 'error', '-i', entrada, ...fallbackFilters, '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', tmpOut],
            (err2) => {
              if (err2 || !existsSync(tmpOut)) {
                copyFileSync(entrada, salida);
              } else {
                copyFileSync(tmpOut, salida);
                rmSync(tmpOut, { force: true });
              }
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

export function crearMotorVozAIStudio(appSupportDir) {
  const carpetaVoz = join(appSupportDir, 'data', 'voz');
  const carpetaDescargas = join(carpetaVoz, 'descargas');
  let carpetaPerfil = join(carpetaVoz, 'perfil');
  const archivoCuentas = join(carpetaVoz, 'cuentas.json');
  const archivoCuenta = join(carpetaVoz, 'cuenta.json');
  const archivoIntegrado = join(appSupportDir, 'data', 'navegador-integrado.json');

  mkdirSync(carpetaVoz, { recursive: true });

  function navegadorIntegrado() {
    try {
      const { puerto, secreto, pid, voz } = JSON.parse(readFileSync(archivoIntegrado, 'utf8'));
      process.kill(pid, 0);
      return typeof puerto === 'number' && typeof secreto === 'string'
        ? { puerto, secreto, voz: voz === true }
        : null;
    } catch {
      return null;
    }
  }

  let guardada = {};
  try {
    guardada = JSON.parse(readFileSync(archivoCuenta, 'utf8'));
  } catch {}

  // ── Varias cuentas: cada cuenta de Google con su perfil de Chrome y cada API key, en orden. Cuando una llega a su
  // límite (429) se marca agotada hasta que Google la libera y el trabajo sigue con la siguiente. `cuenta` y `apiKey`
  // son las de la cuenta activa (lo que el resto del motor ya usaba).
  let grupo = { activa: null, cuentas: [] };
  try { grupo = JSON.parse(readFileSync(archivoCuentas, 'utf8')); } catch {
    // Migración desde la cuenta única de antes: su perfil sigue siendo «perfil».
    if (guardada.correo) grupo.cuentas.push({ id: 'g1', tipo: 'google', correo: guardada.correo, perfil: 'perfil' });
    const keyInicial = guardada.apiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
    if (keyInicial) grupo.cuentas.push({ id: 'k1', tipo: 'apikey', apiKey: keyInicial });
    grupo.activa = grupo.cuentas[0]?.id || null;
  }
  if (!Array.isArray(grupo.cuentas)) grupo = { activa: null, cuentas: [] };
  const guardarGrupo = () => guardarAtomico(archivoCuentas, JSON.stringify(grupo, null, 2));
  const cuentaActiva = () => grupo.cuentas.find((c) => c.id === grupo.activa) || grupo.cuentas[0] || null;
  const libre = (c) => !c.agotadaHasta || c.agotadaHasta <= Date.now();
  let cuenta = null;
  let apiKey = '';
  const sincronizar = () => {
    const c = cuentaActiva();
    if (c && grupo.activa !== c.id) grupo.activa = c.id;
    const google = c?.tipo === 'google' ? c : grupo.cuentas.find((x) => x.tipo === 'google');
    cuenta = google ? (google.correo || 'Cuenta de Google conectada') : null;
    carpetaPerfil = join(carpetaVoz, google?.perfil || 'perfil');
    apiKey = (c?.tipo === 'apikey' ? c : grupo.cuentas.find((x) => x.tipo === 'apikey'))?.apiKey || '';
  };
  sincronizar();
  let voces = combinarVoces(guardada.voces ?? []);
  let conectando = false;
  let ultimoError = undefined;

  const guardarCuenta = () => {
    // El correo que se lea de la página pertenece a la cuenta de Google activa.
    const g = cuentaActiva();
    if (g?.tipo === 'google' && cuenta && cuenta !== 'Cuenta de Google conectada') g.correo = cuenta;
    guardarGrupo();
    guardarAtomico(
      archivoCuenta,
      JSON.stringify(
        {
          correo: cuenta,
          apiKey: apiKey || undefined,
          voces
        },
        null,
        2
      )
    );
  };

  // Asegurar catálogo completo inicial en disco
  if (!existsSync(archivoCuenta) || (guardada.voces?.length ?? 0) < 40) {
    guardarCuenta();
  }

  const trabajos = new Map();
  const fila = [];
  let trabajando = false;
  let paginaActivaAbort = null;
  let turno = Promise.resolve();

  const enTurno = (fn) => {
    const r = turno.then(fn, fn);
    turno = r.catch(() => {});
    return r;
  };

  const buscarNavegador = () => NAVEGADORES_SISTEMA.find((p) => existsSync(p)) || null;

  const respondeCDP = () =>
    fetch(`http://127.0.0.1:${PUERTO_CDP}/json/version`).then(
      (r) => r.ok,
      () => false
    );

  async function matarProcesoCDP() {
    try {
      const { execSync } = await import('node:child_process');
      execSync(`lsof -ti:${PUERTO_CDP} | xargs kill -9`, { stdio: 'ignore' });
    } catch {}
    for (let i = 0; i < 15 && (await respondeCDP()); i++) {
      await espera(200);
    }
  }

  async function cerrarNavegador(b) {
    try {
      const cdp = await b.newBrowserCDPSession().catch(() => null);
      await cdp?.send('Browser.close').catch(() => {});
    } catch {}
    try {
      await b.close().catch(() => {});
    } catch {}
    for (let i = 0; i < 10 && (await respondeCDP()); i++) {
      await espera(200);
    }
    if (await respondeCDP()) {
      await matarProcesoCDP();
    }
  }

  async function abrirNavegador(ventanaVisible) {
    if (await respondeCDP()) {
      const existente = await chromium.connectOverCDP(`http://127.0.0.1:${PUERTO_CDP}`).catch(() => null);
      if (existente) {
        if (!ventanaVisible) return existente;
        await cerrarNavegador(existente);
      } else {
        await matarProcesoCDP();
      }
    }

    const ejecutable = buscarNavegador();
    if (!ejecutable) {
      throw new Error(
        'No se encontró Google Chrome, Microsoft Edge ni Brave en /Applications. Instala uno para iniciar sesión en Google AI Studio.'
      );
    }

    mkdirSync(carpetaPerfil, { recursive: true });
    for (const lockFile of ['SingletonLock', 'SingletonCookie', 'SingletonSocket']) {
      try {
        rmSync(join(carpetaPerfil, lockFile), { force: true });
      } catch {}
    }

    if (process.platform === 'darwin' && ventanaVisible) {
      // En macOS, lanzar con 'open -na' garantiza que se abra una ventana visible y pase al frente
      spawn(
        'open',
        [
          '-na',
          ejecutable,
          '--args',
          `--remote-debugging-port=${PUERTO_CDP}`,
          `--user-data-dir=${carpetaPerfil}`,
          '--no-first-run',
          '--no-default-browser-check',
          '--lang=en-US',
          URL_ENTRAR
        ],
        { detached: true, stdio: 'ignore' }
      ).unref();
    } else {
      const argsExtra = ventanaVisible
        ? ['--new-window', URL_ENTRAR]
        : ['--headless=new', '--mute-audio', 'about:blank'];

      spawn(
        ejecutable,
        [
          `--remote-debugging-port=${PUERTO_CDP}`,
          `--user-data-dir=${carpetaPerfil}`,
          '--no-first-run',
          '--no-default-browser-check',
          '--disable-blink-features=AutomationControlled',
          '--lang=en-US',
          ...argsExtra
        ],
        { detached: true, stdio: 'ignore' }
      ).unref();
    }

    for (let i = 0; i < 45 && !(await respondeCDP()); i++) {
      await espera(400);
    }
    return chromium.connectOverCDP(`http://127.0.0.1:${PUERTO_CDP}`);
  }

  async function cookiesDeGoogle(b) {
    const cdp = await b.newBrowserCDPSession();
    const { cookies } = await cdp.send('Storage.getCookies');
    const deGoogle = cookies.filter(
      (c) => /(^|\.)google\.com$/.test(c.domain.replace(/^\./, '')) && !c.partitionKey
    );
    return {
      cookies: deGoogle,
      sesion: deGoogle.some((c) => c.name === 'SAPISID' || c.name === '__Secure-3PAPISID')
    };
  }

  async function pagina() {
    const integ = navegadorIntegrado();
    if (integ?.voz) {
      const b2 = await chromium.connectOverCDP(
        `ws://127.0.0.1:${integ.puerto}/${integ.secreto}/voz`
      );
      const ctx = b2.contexts()[0];
      const page2 = ctx.pages()[0] ?? (await ctx.waitForEvent('page'));
      await page2.emulateMedia({ colorScheme: null }).catch(() => {});
      return {
        browser: b2,
        page: page2,
        bajarA: async (carpeta) => {
          await (await b2.newBrowserCDPSession())
            .send('Browser.setDownloadBehavior', {
              behavior: 'allow',
              downloadPath: carpeta
            })
            .catch(() => {});
        },
        soltar: async () => {
          await page2.goto('about:blank').catch(() => {});
          await b2.close().catch(() => {});
        }
      };
    }

    const b = await abrirNavegador(false);
    const ctx = b.contexts()[0] || (await b.newContext());
    const page = await ctx.newPage();
    return {
      browser: b,
      page,
      bajarA: async (dir) => {
        const cdp = await b.newBrowserCDPSession();
        await cdp.send('Browser.setDownloadBehavior', {
          behavior: 'allowAndName',
          downloadPath: dir,
          eventsEnabled: true
        });
      },
      soltar: async () => {
        await page.close().catch(() => {});
        if (fila.length === 0) {
          await cerrarNavegador(b);
        }
      }
    };
  }

  async function copiarSesion() {
    let b;
    let leidas;
    try {
      b = await abrirNavegador(false);
      const page = await b.contexts()[0].newPage();
      await page.goto(URL_VOZ, { waitUntil: 'domcontentloaded', timeout: 35_000 }).catch(() => {});
      await page.waitForLoadState('networkidle', { timeout: 12_000 }).catch(() => {});
      leidas = await cookiesDeGoogle(b);
    } catch {
      return false;
    } finally {
      if (b) await cerrarNavegador(b);
    }

    if (!leidas?.sesion) return false;
    const integ = navegadorIntegrado();
    if (!integ?.voz) return true;

    try {
      const enApp = await chromium.connectOverCDP(
        `ws://127.0.0.1:${integ.puerto}/${integ.secreto}/voz`
      );
      await enApp.contexts()[0].addCookies(
        leidas.cookies.map((c) => ({
          name: c.name,
          value: c.value,
          ...(c.domain.startsWith('.') ? { domain: c.domain, path: c.path } : { url: `https://${c.domain}${c.path}` }),
          httpOnly: c.httpOnly,
          secure: c.secure,
          ...(c.sameSite === 'Strict' || c.sameSite === 'Lax' || c.sameSite === 'None' ? { sameSite: c.sameSite } : {}),
          ...(c.expires > 0 ? { expires: c.expires } : {})
        }))
      );
      await enApp.close().catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  async function correoDe(page, b) {
    const url = page.url();
    if (url.startsWith('https://accounts.google.com/')) return null;

    // 1. Intentar extraer email del aria-label del botón de cuenta de Google
    const aria = await page
      .locator('button[aria-label*="@"], a[aria-label*="@"]')
      .first()
      .getAttribute('aria-label', { timeout: 3500 })
      .catch(() => null);
    const matchEmail = aria?.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    if (matchEmail?.[1]) return matchEmail[1];

    // 2. Buscar en cualquier atributo o texto oculto de cuenta en el DOM de AI Studio
    const domEmail = await page
      .evaluate(() => {
        const els = [...document.querySelectorAll('[aria-label], [title], [data-email]')];
        for (const el of els) {
          const raw = `${el.getAttribute('data-email') || ''} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''}`;
          const m = raw.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
          if (m) return m[1];
        }
        return null;
      })
      .catch(() => null);
    if (domEmail) return domEmail;

    // 3. Si estamos dentro de aistudio.google.com y la cookie SAPISID está activa
    const tieneBotonCuenta = await page
      .locator('button[aria-label*="Google Account" i], button[aria-label*="Cuenta de Google" i], img[src*="googleusercontent.com"]')
      .first()
      .isVisible()
      .catch(() => false);
    if (tieneBotonCuenta) return cuenta || 'Cuenta de Google conectada';

    if (b) {
      const ck = await cookiesDeGoogle(b).catch(() => ({ sesion: false }));
      if (ck.sesion && url.includes('aistudio.google.com')) {
        return cuenta || 'Cuenta de Google conectada';
      }
    }
    return null;
  }

  async function cerrarBannersAIStudio(page) {
    // El banner azul de cookies de Google (.glue-cookie-notification-bar) cubre la parte inferior
    // de la ventana (y: 740..800), tapando exactamente el botón «Run» (y: 756) y el reproductor de audio.
    const selectoresBanner = [
      '.glue-cookie-notification-bar__accept',
      '.glue-cookie-notification-bar__reject',
      '.glue-cookie-notification-bar button',
      'button:has-text("Agree")',
      'button:has-text("Accept all")',
      'button:has-text("Got it")',
      'button:has-text("Dismiss")'
    ];
    for (const sel of selectoresBanner) {
      const btn = page.locator(sel).first();
      if (await btn.isVisible({ timeout: 350 }).catch(() => false)) {
        await btn.click({ timeout: 2500 }).catch(() => {});
        await page.waitForTimeout(250);
        break;
      }
    }
    // Si por cualquier motivo el banner sigue montado en el DOM obstruyendo clics, ocultarlo sin tocar cookies.
    await page
      .evaluate(() => {
        for (const el of document.querySelectorAll('.glue-cookie-notification-bar, [aria-label*="cookie" i]')) {
          if (el instanceof HTMLElement) el.style.display = 'none';
        }
      })
      .catch(() => {});
  }

  async function abrirDialogo(page, b) {
    for (let intento = 0; intento < 2; intento++) {
      await page.goto(URL_VOZ, { waitUntil: 'domcontentloaded', timeout: 60_000 });
      await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
      await cerrarBannersAIStudio(page);

      const correo = page.url().startsWith('https://accounts.google.com/') ? null : await correoDe(page, b);
      if (correo) {
        if (correo !== cuenta) {
          cuenta = correo;
          guardarCuenta();
        }
        break;
      }
      if (intento === 0 && (await copiarSesion().catch(() => false))) {
        continue;
      }
      throw Object.assign(new Error(
        `Google AI Studio no tiene una sesión activa de ${cuenta || 'tu cuenta de Google'}. Vuelve a conectarla en Opciones → Google AI Studio.`
      ), { sinSesion: true });
    }

    // Buscar la caja de texto de locución (Speech block text) o crear un diálogo nuevo si AI Studio abre en la portada
    const selectorCaja = 'textarea[aria-label="Speech block text"], textarea[aria-label*="Speech" i], textarea[placeholder*="Start typing" i]';
    const caja = page.locator(selectorCaja).first();
    const visible = await caja.isVisible().catch(() => false);
    if (!visible) {
      await page
        .locator('button:has-text("Create new dialog"), button:has-text("Crear nuevo diálogo"), button:has-text("Crear diálogo"), button:has-text("Single-speaker audio")')
        .or(page.getByText(/Create new dialog|Crear.*diálogo/i))
        .first()
        .click({ timeout: 20_000 })
        .catch(() => {});
    }
    await caja.waitFor({ timeout: 25_000 });
    await cerrarBannersAIStudio(page);
    return caja;
  }

  const botonHablante = (page) =>
    page
      .locator('button:has-text("Speaker 1"), button:has-text("Hablante 1"), button[aria-label*="Voice" i]')
      .first();

  const vozActualEnPagina = async (page) => {
    const txt = (await botonHablante(page).innerText().catch(() => ''))
      .replace(/\b(arrow_drop_down|keyboard_arrow_down|expand_more|expand_less)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    const m = txt.match(/(?:Speaker|Hablante)\s*1\s*-\s*([^\n\r]+)/i);
    return (m?.[1] || txt).trim();
  };

  async function conPanelVoces(page, fn) {
    await botonHablante(page).click({ timeout: 15_000 });
    const panel = page
      .locator('.cdk-overlay-pane')
      .filter({ hasText: /Speaker settings|Configuración|Search voices|Voice/i })
      .last();
    await panel.waitFor({ timeout: 15_000 });
    try {
      return await fn(panel);
    } finally {
      await page.keyboard.press('Escape').catch(() => {});
      await panel.waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => {});
    }
  }

  async function ponerVoz(page, nombreSolicitado) {
    // Normalizar alias común ("Archid" / "Orchid" -> "Achird")
    let nombre = nombreSolicitado.trim();
    if (/^(archid|orchid)$/i.test(nombre)) {
      nombre = 'Achird';
    }

    const actual = await vozActualEnPagina(page);
    if (actual.toLowerCase() === nombre.toLowerCase()) return actual;

    await conPanelVoces(page, async (panel) => {
      const buscador = panel.locator('input[aria-label*="Search voices" i], input[placeholder*="Search" i]').first();
      await buscador.fill(nombre);
      await page.waitForTimeout(450);

      const escapado = nombre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const opcion = panel
        .locator('button[aria-label], mat-option, [role="option"], button')
        .filter({ hasText: new RegExp(`^\\s*${escapado}\\b`, 'i') })
        .first();
      await opcion.click({ timeout: 15_000 });
      await page.waitForTimeout(500);
    });

    const puesta = await vozActualEnPagina(page);
    if (puesta && !puesta.toLowerCase().includes(nombre.toLowerCase())) {
      throw new Error(
        `Google AI Studio no encontró la voz «${nombre}» (quedó «${puesta}»). Elige otra voz de la lista o revisa el nombre.`
      );
    }
    return nombre;
  }

  async function ponerEstilo(page, estilo) {
    const limpio = String(estilo || '').trim();
    if (!limpio) return;

    const selectorEstilo = [
      'textarea[aria-label*="Style instructions" i]',
      'input[aria-label*="Style instructions" i]',
      'textarea[placeholder*="Style instructions" i]',
      'input[placeholder*="Style instructions" i]',
      'textarea[placeholder*="Read aloud" i]',
      'textarea[aria-label*="Style" i]'
    ].join(', ');

    const cajaEstilo = page.locator(selectorEstilo).first();
    const existe = await cajaEstilo.isVisible({ timeout: 800 }).catch(() => false);
    if (existe) {
      await cajaEstilo.fill(limpio).catch(() => {});
      return;
    }

    // Nueva interfaz de Gemini 3.8 Flash TTS: el estilo se abre desde el chip «Style ▾»
    const chipEstilo = page
      .locator('button[aria-label="Style"], button.attribute-chip:has-text("Style"), button:has-text("Style")')
      .first();
    if (!(await chipEstilo.isVisible({ timeout: 1200 }).catch(() => false))) return;

    try {
      await chipEstilo.click({ timeout: 5000 });
      const cajaOverlay = page
        .locator('.cdk-overlay-pane textarea[aria-label*="style" i], .cdk-overlay-pane textarea[placeholder*="style" i], .cdk-overlay-pane textarea')
        .first();
      await cajaOverlay.waitFor({ timeout: 5000 });
      await cajaOverlay.fill(limpio);
      await page.waitForTimeout(200);
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(200);
    } catch {
      await page.keyboard.press('Escape').catch(() => {});
    }
  }

  async function leerVoces() {
    const p = await pagina();
    try {
      await abrirDialogo(p.page, p.browser);
      const textoPanel = await conPanelVoces(p.page, (panel) => panel.innerText());
      const extraidas = vocesDelPanel(textoPanel);
      voces = combinarVoces(extraidas.length ? extraidas : voces);
      guardarCuenta();
    } finally {
      await p.soltar();
    }
  }

  async function verificarSesionHeadless() {
    const b = await abrirNavegador(false);
    try {
      const ck = await cookiesDeGoogle(b);
      if (!ck.sesion) return false;
      const ctx = b.contexts()[0] || (await b.newContext());
      const page = await ctx.newPage();
      await page.goto(URL_VOZ, { waitUntil: 'domcontentloaded', timeout: 35_000 }).catch(() => {});
      await page.waitForLoadState('networkidle', { timeout: 12_000 }).catch(() => {});
      const correo = await correoDe(page, b);
      await page.close().catch(() => {});
      if (correo) {
        cuenta = correo;
        guardarCuenta();
        return true;
      }
      return false;
    } finally {
      await cerrarNavegador(b);
    }
  }

  async function conectar({ nueva = false } = {}) {
    if (conectando) return;
    conectando = true;
    ultimoError = undefined;
    const anterior = grupo.activa;
    let creada = null;
    if (nueva || !grupo.cuentas.some((c) => c.tipo === 'google')) {
      // Cuenta nueva: perfil de Chrome vacío propio, para iniciar sesión con otra cuenta de Google.
      const id = `g${Date.now().toString(36)}`;
      const perfilNuevo = grupo.cuentas.some((c) => c.perfil === 'perfil') ? `perfil-${id}` : 'perfil';
      creada = { id, tipo: 'google', correo: null, perfil: perfilNuevo };
      grupo.cuentas.push(creada);
      grupo.activa = id;
      sincronizar();
      await matarProcesoCDP();
    }
    try {
      if (!(await enTurno(copiarSesion))) {
        await matarProcesoCDP();
        const b = await abrirNavegador(true);
        let sesionDetectada = false;

        for (let i = 0; i < 400 && b.isConnected() && !sesionDetectada; i++) {
          await espera(1500);
          try {
            const ck = await cookiesDeGoogle(b);
            sesionDetectada = ck.sesion;
            if (sesionDetectada) {
              await espera(2500);
              break;
            }
          } catch {}
        }

        await cerrarNavegador(b);
        if (!sesionDetectada) {
          throw new Error('No se detectó el inicio de sesión con Google en Chrome.');
        }
        if (!(await enTurno(copiarSesion))) {
          throw new Error('Chrome no pudo transferir la sesión a TRAMA Studio. Vuelve a intentarlo.');
        }
      }

      await enTurno(leerVoces).catch(() => {});
      if (creada) {
        // Qué cuenta es: si ya estaba en el grupo, se queda la vieja y se borra el perfil nuevo.
        cuenta = null;
        await enTurno(verificarSesionHeadless).catch(() => false);
        const repetida = cuenta && grupo.cuentas.find((c) => c !== creada && c.tipo === 'google' && c.correo?.toLowerCase() === cuenta.toLowerCase());
        if (repetida) {
          grupo.cuentas = grupo.cuentas.filter((c) => c !== creada);
          rmSync(join(carpetaVoz, creada.perfil), { recursive: true, force: true });
          grupo.activa = repetida.id;
          ultimoError = `${repetida.correo} ya estaba añadida.`;
        } else {
          creada.correo = cuenta || 'Cuenta de Google conectada';
        }
      }
      sincronizar();
      cuenta = cuenta || 'Cuenta de Google conectada';
      guardarCuenta();
    } catch (e) {
      ultimoError = mensajeError(e);
      if (creada) {
        grupo.cuentas = grupo.cuentas.filter((c) => c !== creada);
        rmSync(join(carpetaVoz, creada.perfil), { recursive: true, force: true });
        grupo.activa = anterior;
        sincronizar();
        guardarGrupo();
      }
    } finally {
      conectando = false;
    }
  }

  /** Quita una cuenta del grupo (por defecto la activa) y, si es de Google, su perfil de Chrome. */
  async function desconectar(id) {
    await enTurno(async () => {
      const c = grupo.cuentas.find((x) => x.id === (id || grupo.activa));
      if (!c) return;
      if (c.tipo === 'google') {
        await matarProcesoCDP();
        try { rmSync(join(carpetaVoz, c.perfil), { recursive: true, force: true }); } catch {}
      }
      grupo.cuentas = grupo.cuentas.filter((x) => x !== c);
      if (grupo.activa === c.id) grupo.activa = grupo.cuentas[0]?.id || null;
      ultimoError = undefined;
      sincronizar();
      guardarCuenta();
    });
  }

  /** Añade una API key al grupo; vacía, quita todas las API keys. */
  function configurarApiKey(nuevaKey) {
    const key = String(nuevaKey || '').trim();
    if (!key) grupo.cuentas = grupo.cuentas.filter((c) => c.tipo !== 'apikey');
    else if (!grupo.cuentas.some((c) => c.apiKey === key)) grupo.cuentas.push({ id: `k${Date.now().toString(36)}`, tipo: 'apikey', apiKey: key });
    if (!grupo.cuentas.some((c) => c.id === grupo.activa)) grupo.activa = grupo.cuentas[0]?.id || null;
    ultimoError = undefined;
    sincronizar();
    guardarCuenta();
    return estadoPublico();
  }

  function activarCuenta(id) {
    if (!grupo.cuentas.some((c) => c.id === id)) throw new Error('No existe esa cuenta.');
    grupo.activa = id;
    sincronizar();
    guardarCuenta();
    return estadoPublico();
  }

  function liberarCuenta(id) {
    const c = grupo.cuentas.find((x) => x.id === id);
    if (c) { delete c.agotadaHasta; delete c.motivo; guardarGrupo(); }
    return estadoPublico();
  }

  /** Cuándo vuelve la cuota: un límite por minuto en un minuto; uno diario a medianoche del Pacífico. */
  function hastaCuandoAgotada(texto) {
    if (/minute|minuto|per min|rpm/i.test(texto)) return Date.now() + 65_000;
    const ahora = new Date();
    const pacifico = new Date(ahora.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
    const medianoche = new Date(pacifico); medianoche.setHours(24, 0, 0, 0);
    return ahora.getTime() + (medianoche - pacifico) + 60_000;
  }

  const esCuota = (t) => t.codigo === 429 || /\b429\b|resource.?exhausted|quota exceeded|exceeded your|rate limit|limit reached|quota has been/i.test(t.error || '');

  /** Pasa a la cuenta `c`: otro perfil de Chrome (cerrando el que estaba abierto) o la otra API key. */
  async function usarCuenta(c) {
    const antes = carpetaPerfil;
    grupo.activa = c.id;
    sincronizar();
    if (c.tipo === 'google' && carpetaPerfil !== antes) {
      await matarProcesoCDP();
      if (navegadorIntegrado()?.voz) await copiarSesion().catch(() => false);
    }
    guardarGrupo();
  }

  function anotarUso(c, segundos) {
    const hoy = new Date().toISOString().slice(0, 10);
    if (c.uso?.dia !== hoy) c.uso = { dia: hoy, generados: 0, segundos: 0 };
    c.uso.generados++;
    c.uso.segundos = Math.round((c.uso.segundos + (Number(segundos) || 0)) * 10) / 10;
    c.ultimoUso = Date.now();
    guardarGrupo();
  }

  function completoWav(dir) {
    if (!existsSync(dir)) return null;
    for (const f of readdirSync(dir)) {
      if (f.endsWith('.crdownload') || f.endsWith('.tmp')) continue;
      const ruta = join(dir, f);
      try {
        const st = statSync(ruta);
        const segs = st.isFile() && st.size > 44 ? segundosWav(readFileSync(ruta)) : null;
        if (segs) return { ruta, segundos: segs };
      } catch {}
    }
    return null;
  }

  async function generarPorApiKey(t) {
    let nombre = t.voz.trim();
    if (/^(archid|orchid)$/i.test(nombre)) nombre = 'Achird';

    const anotaciones = t.estilo?.trim()
      ? [{ type: 'speech_metadata', style: t.estilo.trim() }]
      : undefined;

    const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'gemini-3.8-flash-tts',
        input: [
          {
            type: 'user_input',
            content: [
              {
                type: 'text',
                text: t.texto,
                ...(anotaciones ? { annotations: anotaciones } : {})
              }
            ]
          }
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [{ voice: nombre }]
        }
      })
    });

    const json = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      t.codigo = resp.status;
      throw new Error(json?.error?.message || `Error ${resp.status} en API Gemini 3.8 TTS`);
    }

    let base64Audio = null;
    for (const step of json.steps || []) {
      if (step.type === 'model_output') {
        for (const c of step.content || []) {
          if (c.type === 'audio' && c.data) base64Audio = c.data;
        }
      }
    }
    if (!base64Audio) {
      throw new Error('La API de Gemini no devolvió datos de audio.');
    }

    const bajada = join(carpetaDescargas, t.id);
    mkdirSync(bajada, { recursive: true });
    const crudoPath = join(bajada, 'api_raw.wav');
    writeFileSync(crudoPath, Buffer.from(base64Audio, 'base64'));
    try {
      await postprocesarWav({ entrada: crudoPath, salida: t.salida, velocidad: t.velocidad });
      const segs = segundosWav(readFileSync(t.salida)) || 1;
      guardarAtomico(`${t.salida}.huella`, t.huella);
      t.voz = nombre;
      t.segundos = Math.round(segs * 10) / 10;
      t.archivo = t.salida;
      t.estado = 'lista';
    } finally {
      rmSync(bajada, { recursive: true, force: true });
    }
  }

  async function extraerAudioDeDOM(page, bajada) {
    // Gemini 3.8 Flash TTS renderiza <audio src="data:audio/wav;base64,..."> o blob: directamente en el DOM.
    // Extraerlo directo evita cualquier fallo/carrera de descargas en Electron/Chrome.
    const extraido = await page
      .evaluate(async () => {
        const audios = [...document.querySelectorAll('audio')];
        for (let i = audios.length - 1; i >= 0; i--) {
          const src = audios[i].currentSrc || audios[i].getAttribute('src') || '';
          if (!src) continue;
          if (src.startsWith('data:audio/') && src.includes(';base64,')) {
            const [meta, b64] = src.split(';base64,');
            if (b64 && b64.length > 200) {
              return { mime: meta.replace(/^data:/i, ''), base64: b64 };
            }
          }
          if (src.startsWith('blob:')) {
            try {
              const resp = await fetch(src);
              const buf = await resp.arrayBuffer();
              if (buf.byteLength > 200) {
                const bytes = new Uint8Array(buf);
                let bin = '';
                const chunk = 0x8000;
                for (let o = 0; o < bytes.length; o += chunk) {
                  bin += String.fromCharCode(...bytes.subarray(o, o + chunk));
                }
                return { mime: resp.headers.get('content-type') || 'audio/wav', base64: btoa(bin) };
              }
            } catch {}
          }
        }
        return null;
      })
      .catch(() => null);

    if (!extraido?.base64) return null;
    const buf = Buffer.from(extraido.base64, 'base64');
    if (buf.length <= 100) return null;
    const ext = /mpeg|mp3/i.test(extraido.mime) ? 'mp3' : /ogg/i.test(extraido.mime) ? 'ogg' : 'wav';
    const ruta = join(bajada, `dom_audio.${ext}`);
    writeFileSync(ruta, buf);
    const segs = ext === 'wav' ? segundosWav(buf) : 1;
    if (!segs) return null;
    return { ruta, segundos: segs };
  }

  async function generarEnNavegadorAIStudio(t) {
    const p = await pagina();
    const bajada = join(carpetaDescargas, t.id);
    paginaActivaAbort = async () => {
      t.cancelado = true;
      await p.soltar().catch(() => {});
    };

    try {
      const caja = await abrirDialogo(p.page, p.browser);
      if (t.cancelado) throw new Error('Síntesis detenida por el usuario.');

      t.voz = await ponerVoz(p.page, t.voz);
      await ponerEstilo(p.page, t.estilo);
      await caja.fill(t.texto);
      await cerrarBannersAIStudio(p.page);

      rmSync(bajada, { recursive: true, force: true });
      mkdirSync(bajada, { recursive: true });
      await p.bajarA(bajada);

      const promesaRespuesta = p.page.waitForResponse(
        (r) =>
          r.request().method() === 'POST' &&
          (r.url().includes('MakerSuiteService/GenerateContent') ||
            r.url().includes('GenerateContent') ||
            r.url().includes('GenerateSpeech') ||
            r.url().includes('/v1beta/interactions')),
        { timeout: 15 * 60_000 }
      );

      const botonRun = p.page
        .locator('button.ctrl-enter-submits, button:has-text("Run"), button:has-text("Ejecutar")')
        .last();
      await botonRun.scrollIntoViewIfNeeded().catch(() => {});
      try {
        await botonRun.click({ timeout: 10_000 });
      } catch {
        await cerrarBannersAIStudio(p.page);
        await botonRun.click({ force: true, timeout: 8_000 }).catch(async () => {
          await caja.focus().catch(() => {});
          await p.page.keyboard.press(process.platform === 'darwin' ? 'Meta+Enter' : 'Control+Enter');
        });
      }

      const r = await promesaRespuesta;
      if (r.status() !== 200) {
        t.codigo = r.status();
        await p.page.waitForTimeout(1500);
        throw new Error(
          `AI Studio no generó la voz (${r.status()}${await avisosPagina(p.page)}). Si alcanzaste la cuota diaria de Google, puedes usar ElevenLabs o subir tu propio audio.`
        );
      }

      const corte = await r.finished();
      if (corte) {
        throw new Error(`AI Studio cortó la generación a medias (${corte}). Inténtalo una vez más.`);
      }

      const botonDescargar = p.page
        .locator('button[aria-label*="Download" i], button[aria-label*="Descargar" i]')
        .or(p.page.getByRole('button', { name: /Download|Descargar/i }))
        .first();

      // IMPORTANTE: AI Studio va actualizando <audio src="data:audio/wav;base64,..."> por fragmentos mientras
      // termina de ensamblar el audio completo; el botón Download solo aparece cuando el WAV final está entero.
      await botonDescargar.waitFor({ timeout: 120_000 }).catch(async () => {
        throw new Error(`AI Studio no habilitó el botón de descarga del audio${await avisosPagina(p.page)}.`);
      });

      // Esperar brevemente a que el atributo src del <audio> deje de crecer y leer el WAV completo directo del DOM
      let ultimoLen = 0;
      for (let w = 0; w < 10 && !t.cancelado; w++) {
        const lenActual = await p.page
          .evaluate(() => {
            const audios = [...document.querySelectorAll('audio')];
            const ultimo = audios[audios.length - 1];
            return (ultimo?.currentSrc || ultimo?.getAttribute('src') || '').length;
          })
          .catch(() => 0);
        if (lenActual > 5000 && lenActual === ultimoLen) break;
        ultimoLen = lenActual;
        await espera(300);
      }

      let wav = await extraerAudioDeDOM(p.page, bajada);
      if (wav && wav.segundos < 0.6 && t.texto.split(/\s+/).filter(Boolean).length >= 3) {
        // Si el DOM devolvió un audio sospechosamente diminuto, preferir la descarga nativa del botón Download
        wav = null;
      }

      // Respaldo (o si el audio inline era incompleto): descargar haciendo clic en el botón Download
      if (!wav && !t.cancelado) {
        await cerrarBannersAIStudio(p.page);
        for (let i = 0; i < 12 && !wav && !t.cancelado; i++) {
          await p.page.mouse.move(5, 5);
          await botonDescargar.click({ force: true });
          for (let k = 0; k < 10 && !wav; k++) {
            await espera(300);
            wav = completoWav(bajada);
          }
          if (!wav) {
            const domTry = await extraerAudioDeDOM(p.page, bajada);
            if (domTry && (domTry.segundos >= 0.6 || t.texto.split(/\s+/).filter(Boolean).length < 3)) {
              wav = domTry;
            }
          }
        }
      }

      if (!wav) {
        throw new Error('El archivo WAV de Google AI Studio no terminó de descargarse.');
      }

      await postprocesarWav({ entrada: wav.ruta, salida: t.salida, velocidad: t.velocidad });
      const segsFinales = segundosWav(readFileSync(t.salida)) || wav.segundos;
      guardarAtomico(`${t.salida}.huella`, t.huella);

      t.segundos = Math.round(segsFinales * 10) / 10;
      t.archivo = t.salida;
      t.estado = 'lista';
    } catch (e) {
      t.estado = 'error';
      t.error = mensajeError(e);
      if (e?.sinSesion) t.sinSesion = true;
      await p.page.screenshot({ path: join(carpetaVoz, 'error.png') }).catch(() => {});
    } finally {
      paginaActivaAbort = null;
      rmSync(bajada, { recursive: true, force: true });
      await p.soltar();
    }
  }

  // Un guion largo (tutoriales de hasta 15 minutos) no cabe en una sola petición de voz: se parte por párrafos en
  // trozos de ~350 palabras (2–3 minutos de voz), cada uno con la misma voz, estilo y velocidad, y se unen en orden.
  async function generarUno(t) {
    if (!grupo.cuentas.length) {
      t.estado = 'error';
      t.error =
        'No hay cuenta de Google conectada para AI Studio. Conéctala con el botón «Conectar cuenta de Google» en la sección Voz.';
      return;
    }
    const probadas = new Set();
    for (;;) {
      // La activa si está libre; si no, la siguiente libre en orden.
      const orden = [...grupo.cuentas];
      const i = Math.max(0, orden.findIndex((c) => c.id === grupo.activa));
      const c = [...orden.slice(i), ...orden.slice(0, i)].find((x) => libre(x) && !probadas.has(x.id));
      if (!c) {
        const proxima = Math.min(...grupo.cuentas.map((x) => x.agotadaHasta || Infinity));
        t.estado = 'error';
        t.error = `Todas tus cuentas de Google AI Studio llegaron a su límite${Number.isFinite(proxima) ? `; la primera se libera hacia las ${new Date(proxima).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}` : ''}. Añade otra cuenta o API key en Opciones → Google AI Studio, o sube tu propio audio.${t.error ? `\n(${t.error})` : ''}`;
        return;
      }
      probadas.add(c.id);
      if (c.id !== grupo.activa || (c.tipo === 'google' && carpetaPerfil !== join(carpetaVoz, c.perfil))) await usarCuenta(c);
      t.estado = 'generando';
      t.error = undefined; t.codigo = undefined; t.sinSesion = undefined;
      t.cuenta = c.correo || (c.apiKey ? `API key …${c.apiKey.slice(-4)}` : c.id);
      if (c.tipo === 'google') await generarEnNavegadorAIStudio(t);
      else {
        try { await generarPorApiKey(t); } catch (e) { t.estado = 'error'; t.error = mensajeError(e); }
      }
      if (t.estado === 'lista') { anotarUso(c, t.segundos); return; }
      // Google rechazó la cuenta (403/401) o falló su servidor (5xx): no es la cuota, pero esa cuenta no sirve ahora;
      // se aparta un rato y se sigue con la siguiente (p. ej. la API key) en vez de dejar el video sin voz.
      const rechazada = !esCuota(t) && !t.sinSesion && (/^(401|403|5\d\d)$/.test(String(t.codigo || '')) || /\b(401|403|50[0-4])\b/.test(t.error || ''));
      const hayOtraLibre = grupo.cuentas.some((x) => x.id !== c.id && libre(x) && !probadas.has(x.id));
      const falloNavegadorRecuperable = c.tipo === 'google' && hayOtraLibre && !t.cancelado;
      if (t.cancelado || !(esCuota(t) || t.sinSesion || rechazada || falloNavegadorRecuperable)) return;
      // Agotada (o sin sesión / fallo temporal de navegador): se marca y se sigue con la siguiente.
      c.agotadaHasta = falloNavegadorRecuperable
        ? Date.now() + 2 * 60_000
        : (t.sinSesion || rechazada ? Date.now() + 10 * 60_000 : hastaCuandoAgotada(t.error));
      c.motivo = t.sinSesion
        ? 'Sin sesión iniciada'
        : rechazada
          ? `Google rechazó la petición (${t.codigo || 'error'})`
          : falloNavegadorRecuperable
            ? `Fallo temporal en AI Studio web (${t.error || 'timeout'})`
            : 'Límite de Google alcanzado (429)';
      guardarGrupo();
      t.avisos = [...(t.avisos || []), `La cuenta ${t.cuenta} ${t.sinSesion ? 'no tiene la sesión iniciada' : rechazada ? `fue rechazada por Google (${t.codigo || 'error'})` : falloNavegadorRecuperable ? 'falló en AI Studio web' : 'llegó a su límite'}: sigo con la siguiente.`];
    }
  }

  async function generarPorPartes(t, partes) {
    const carpetaPartes = `${t.salida}.partes`;
    rmSync(carpetaPartes, { recursive: true, force: true });
    mkdirSync(carpetaPartes, { recursive: true });
    const archivos = [];
    try {
      for (const [i, texto] of partes.entries()) {
        if (t.cancelado) throw new Error('Síntesis detenida por el usuario.');
        t.progreso = `parte ${i + 1} de ${partes.length}`;
        const sub = { ...t, avisos: [], id: `${t.id}-p${i + 1}`, texto, salida: join(carpetaPartes, `parte-${String(i + 1).padStart(2, '0')}.wav`), estado: 'generando' };
        let intento = 0;
        do {
          if (intento) await espera(15000);
          sub.estado = 'generando';
          await generarUno(sub);
        } while (sub.estado === 'error' && ++intento < 3 && !t.cancelado && /429|quota|cuota|rate/i.test(sub.error || ''));
        t.avisos = [...(t.avisos || []), ...(sub.avisos || [])];
        t.cuenta = sub.cuenta || t.cuenta;
        if (sub.estado === 'lista' && vozIncompleta(texto, sub.segundos)) {
          // Salió recortada: se pide otra vez esa parte, una sola vez.
          t.avisos = [...(t.avisos || []), `La parte ${i + 1} salió recortada (${sub.segundos} s para ${texto.split(/\s+/).length} palabras): la repito.`];
          sub.estado = 'generando'; sub.avisos = [];
          await generarUno(sub);
          if (sub.estado === 'lista' && vozIncompleta(texto, sub.segundos)) { sub.estado = 'error'; sub.error = `salió recortada dos veces (${sub.segundos} s para ${texto.split(/\s+/).length} palabras)`; }
        }
        if (sub.estado !== 'lista') throw new Error(`Parte ${i + 1} de ${partes.length}: ${sub.error || 'no se generó'}`);
        t.voz = sub.voz || t.voz;
        archivos.push(sub.salida);
      }
      const entradas = archivos.flatMap((a) => ['-i', a]);
      const filtro = archivos.map((_, i) => `[${i}:a]aresample=24000,aformat=channel_layouts=mono,apad=pad_dur=0.45[a${i}]`).join(';') + `;${archivos.map((_, i) => `[a${i}]`).join('')}concat=n=${archivos.length}:v=0:a=1[out]`;
      await new Promise((ok, mal) => execFile('ffmpeg', ['-nostdin', '-y', '-v', 'error', ...entradas, '-filter_complex', filtro, '-map', '[out]', '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', t.salida], (e) => (e ? mal(e) : ok())));
      guardarAtomico(`${t.salida}.huella`, t.huella);
      t.segundos = Math.round((segundosWav(readFileSync(t.salida)) || 0) * 10) / 10;
      t.archivo = t.salida;
      t.estado = 'lista';
    } catch (e) {
      t.estado = 'error';
      t.error = mensajeError(e);
    } finally {
      rmSync(carpetaPartes, { recursive: true, force: true });
    }
  }

  async function ejecutarTrabajo(t) {
    if (t.cancelado) {
      t.estado = 'error';
      t.error = 'Síntesis detenida por el usuario.';
      return;
    }
    t.estado = 'generando';
    const partes = partirTexto(t.texto);
    if (partes.length > 1) await generarPorPartes(t, partes);
    else {
      await generarUno(t);
      if (t.estado === 'lista' && vozIncompleta(t.texto, t.segundos)) {
        t.avisos = [...(t.avisos || []), `La voz salió recortada (${t.segundos} s): la repito.`];
        await generarUno(t);
        if (t.estado === 'lista' && vozIncompleta(t.texto, t.segundos)) { t.estado = 'error'; t.error = `Google AI Studio devolvió la voz recortada dos veces (${t.segundos} s). Prueba de nuevo o sube tu propio audio.`; }
      }
    }
  }

  async function procesarFila() {
    if (trabajando) return;
    trabajando = true;
    try {
      for (let t = fila.shift(); t; t = fila.shift()) {
        const actual = t;
        await enTurno(() => ejecutarTrabajo(actual));
      }
    } finally {
      trabajando = false;
    }
  }

  function pedirVoz({ texto, voz = 'Achird', estilo = '', velocidad = 1.0, salida, forzar = false }) {
    let nombreVoz = String(voz || 'Achird').trim();
    if (/^(archid|orchid)$/i.test(nombreVoz)) nombreVoz = 'Achird';
    // Un nombre que no es de ninguna voz conocida (p. ej. «con», sacado de «generar la voz con Achird») cae en Achird
    // en vez de dejar la generación colgada buscándolo en AI Studio.
    const conocidas = [...VOCES_CLASICAS_AISTUDIO, ...VOCES_PANEL_EXTENDIDO].map((v) => v.nombre.toLowerCase());
    if (!conocidas.includes(nombreVoz.toLowerCase()) && !/^[A-Z][a-z]{2,}$/.test(nombreVoz)) nombreVoz = 'Achird';

    const velNorm = Number.isFinite(Number(velocidad)) ? Number(Number(velocidad).toFixed(2)) : 1.0;
    const estiloLimpio = String(estilo || '').trim();
    const salidaAbs = resolve(salida);

    const huella = createHash('sha1')
      .update(`${nombreVoz.toLowerCase()}\n${estiloLimpio}\n${velNorm}\n${texto}`)
      .digest('hex');

    const t = {
      id: randomBytes(6).toString('hex'),
      estado: 'en-fila',
      voz: nombreVoz,
      estilo: estiloLimpio,
      velocidad: velNorm,
      palabras: texto.split(/\s+/).filter(Boolean).length,
      texto,
      salida: salidaAbs,
      huella,
      cancelado: false
    };

    trabajos.set(t.id, t);
    for (const idViejo of [...trabajos.keys()].slice(0, -100)) {
      trabajos.delete(idViejo);
    }

    const enCache =
      !forzar &&
      existsSync(salidaAbs) &&
      existsSync(`${salidaAbs}.huella`) &&
      readFileSync(`${salidaAbs}.huella`, 'utf8') === huella
        ? segundosWav(readFileSync(salidaAbs))
        : null;

    if (enCache) {
      return Object.assign(t, {
        estado: 'lista',
        archivo: salidaAbs,
        segundos: Math.round(enCache * 10) / 10
      });
    }

    fila.push(t);
    void procesarFila();
    return t;
  }

  async function esperarTrabajo(id, maxSegundos = 40) {
    const trabajo = trabajos.get(id);
    if (!trabajo) return null;
    const hasta = Date.now() + Math.min(ESPERA_MAXIMA_MS, Math.max(0, Number(maxSegundos) * 1000));
    while ((trabajo.estado === 'en-fila' || trabajo.estado === 'generando') && Date.now() < hasta) {
      await espera(400);
    }
    return trabajo;
  }

  async function cancelarTrabajo(id) {
    const t = trabajos.get(id);
    if (!t) return false;
    t.cancelado = true;
    const idx = fila.indexOf(t);
    if (idx !== -1) fila.splice(idx, 1);
    if (t.estado === 'generando' && paginaActivaAbort) {
      await paginaActivaAbort().catch(() => {});
    }
    t.estado = 'error';
    t.error = 'Síntesis detenida por el usuario.';
    return true;
  }

  const limpiarPublico = ({ texto: _t, salida: _s, huella: _h, cancelado: _c, ...pub }) => pub;

  const estadoPublico = () => ({
    cuentas: grupo.cuentas.map((c) => ({
      id: c.id,
      tipo: c.tipo,
      nombre: c.tipo === 'google' ? (c.correo || 'Cuenta de Google') : `API key …${String(c.apiKey).slice(-4)}`,
      activa: c.id === grupo.activa,
      estado: libre(c) ? 'disponible' : 'agotada',
      agotadaHasta: libre(c) ? null : c.agotadaHasta,
      motivo: libre(c) ? null : c.motivo || null,
      hoy: c.uso?.dia === new Date().toISOString().slice(0, 10) ? { audios: c.uso.generados, segundos: c.uso.segundos } : { audios: 0, segundos: 0 },
      ultimoUso: c.ultimoUso || null
    })),
    cuenta,
    conectando,
    tieneApiKey: Boolean(apiKey),
    navegadorDetectado: buscarNavegador() ? buscarNavegador().split('/').slice(-1)[0] : null,
    puertoCDP: PUERTO_CDP,
    voces,
    enFila: fila.length + (trabajando ? 1 : 0),
    ...(ultimoError ? { error: ultimoError } : {})
  });

  function registrarRutasExpress(app) {
    app.get('/api/voz', (_req, res) => {
      res.json(estadoPublico());
    });

    app.post('/api/voz/conectar', (req, res) => {
      void conectar({ nueva: req.body?.nueva === true });
      res.json({ ...estadoPublico(), conectando: true });
    });

    app.post('/api/voz/cuentas/:id/activar', (req, res) => {
      try { res.json(activarCuenta(req.params.id)); } catch (e) { res.status(404).json({ error: e.message }); }
    });

    app.post('/api/voz/cuentas/:id/liberar', (req, res) => res.json(liberarCuenta(req.params.id)));

    app.delete('/api/voz/cuentas/:id', async (req, res) => {
      await desconectar(req.params.id);
      res.json(estadoPublico());
    });

    app.post('/api/voz/desconectar', async (_req, res) => {
      await desconectar();
      res.json(estadoPublico());
    });

    app.post('/api/voz/apikey', (req, res) => {
      const { apiKey: nueva } = req.body || {};
      res.json(configurarApiKey(nueva));
    });

    app.post('/api/voz/voces', async (_req, res) => {
      if (!cuenta) {
        return res.status(409).json({ error: 'Sin cuenta de Google conectada en AI Studio.' });
      }
      try {
        await enTurno(leerVoces);
        return res.json(estadoPublico());
      } catch (e) {
        return res.status(500).json({ error: mensajeError(e) });
      }
    });

    app.post('/api/voz/generar', (req, res) => {
      const d = req.body || {};
      let texto = d.texto?.trim();
      if (!texto && d.archivo) {
        if (!isAbsolute(d.archivo) || !existsSync(d.archivo)) {
          return res.status(400).json({ error: `No encuentro ${d.archivo}: pasa su ruta absoluta.` });
        }
        const crudo = readFileSync(d.archivo, 'utf8');
        texto = (/\.md$/i.test(d.archivo) ? textoParaVoz(crudo) : crudo).trim();
      }

      if (!texto || !d.voz?.trim() || !d.salida || !isAbsolute(d.salida) || !/\.wav$/i.test(d.salida)) {
        return res.status(400).json({
          error: 'Indica el texto (o archivo), el nombre de la voz de AI Studio y la ruta absoluta del archivo .wav de salida.'
        });
      }

      if (!cuenta && !apiKey) {
        return res.status(409).json({
          error:
            'No hay cuenta de Google conectada para Google AI Studio. Conéctala en la sección Voz («Conectar cuenta de Google») o en Opciones → Google AI Studio.'
        });
      }

      const trabajo = pedirVoz({
        texto,
        voz: d.voz.trim(),
        estilo: d.estilo || '',
        velocidad: d.velocidad ?? 1.0,
        salida: resolve(d.salida)
      });
      return res.json(limpiarPublico(trabajo));
    });

    app.get('/api/voz/trabajos/:id', async (req, res) => {
      const esperarSegs = Number(req.query.esperar ?? 0);
      const trabajo = await esperarTrabajo(req.params.id, esperarSegs);
      if (!trabajo) {
        return res.status(404).json({
          error: 'No encuentro ese trabajo de voz (el servidor se reinició). Vuelve a pedirla.'
        });
      }
      return res.json(limpiarPublico(trabajo));
    });
  }

  return {
    registrarRutasExpress,
    estadoPublico,
    pedirVoz,
    esperarTrabajo,
    cancelarTrabajo,
    estaConectado: () => Boolean(cuenta || apiKey),
    ocupado: () => (trabajando ? 'TRAMA Studio está generando una voz en Google AI Studio.' : null)
  };
}
