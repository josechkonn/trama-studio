#!/usr/bin/env node
// Comprobador de visibilidad real de los subtítulos Cine (S10). Mide PÍXELES DEL RENDER, no el ASS: toma la silueta
// esperada de cada palabra del ASS de lectura (`subtitulos-lectura.ass`, la tinta legible que el montaje quiso mostrar),
// la pinta con el mismo libass y las mismas fuentes del render y la contrasta contra el fotograma ya codificado. Así
// detecta lo que el usuario reportó: una línea tapada por una caja opaca, una palabra grande que entra sobre otra línea
// («la mayoría se sobrepone al otro texto»), texto lavado contra el fondo o tinta que no llegó al video. No es OCR: no
// reconoce letras ni valida el texto transcrito; compara contraste local donde la tinta debía estar.
//
// Cobertura y contraste se miden por separado: la cobertura exige toda la tinta esperada (y descuenta lo que un glifo
// todavía está entrando), mientras que el contraste solo se juzga con glifos ya entrados del todo, que son los únicos
// opacos por diseño.
//
// Límites conocidos (documentados en scripts/README.md): umbrales heurísticos de luma, no de percepción; un fondo muy
// parecido a la tinta o un glifo tapado justo por otra tinta clara pueden dar un aviso falso o esconder un problema, y
// el muestreo es acotado (`--muestras`, 12 por defecto) para no vaciar 40 s de fotogramas crudos.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const NOMBRE_ESPERADO = 'subtitulos-lectura.ass';

const UMBRAL_TINTA = 12;      // diferencia de luma que cuenta como «este píxel de tinta se ve» (0–255)
const MIN_COBERTURA = 0.6;    // proporción mínima de la tinta esperada que debe distinguirse del fondo
const MIN_CONTRASTE = 40;     // contraste medio mínimo entre la tinta y el fondo que la rodea
const MAX_MUESTRAS = 12;      // instantes medidos por defecto: se reparten por todo el video
const RADIO_FONDO = 8;        // radio (px) de la ventana de donde se estima el fondo local de cada píxel de tinta
const MAX_PIXELES = 4000;     // píxeles de tinta medidos por muestra (se submuestrea el resto)
const CELDA = 16;             // lado (px) de las celdas con que se localiza una zona tapada dentro de una banda
const MIN_TINTA_REGION = 24;  // píxeles de tinta muestreados que debe tener una zona tapada para denunciarse
const ALFA_TINTA = 128;       // cobertura de glifo que cuenta como tinta esperada (bordes incluidos)
const ALFA_CRISP = 235;       // cobertura de un glifo ya entrado del todo: solo esa tinta juzga el contraste

const AYUDA = `comprobar-subtitulos.mjs — mide si los subtítulos se ven de verdad en el video renderizado.

Uso:
  node comprobar-subtitulos.mjs <video.mp4> [opciones]

Compara la tinta legible esperada del ASS de lectura (se pinta con libass y las fuentes del render) contra los
píxeles del video ya codificado: cobertura de esa tinta y contraste local contra el fondo. No es OCR.

Opciones:
  --ass <ruta>           ASS de lectura. Por defecto ${NOMBRE_ESPERADO} junto al video.
  --fonts-dir <ruta>     Fuentes del render. Por defecto fuentes/ junto al video y, si no, las del motor
                         (resources/motor/montaje-material/fuentes), también en la app empaquetada.
  --ffmpeg <ruta>        FFmpeg con libass. Por defecto TRAMA_FFMPEG_BIN, el binario de la app y el PATH;
                         se descartan los FFmpeg sin el filtro «ass».
  --muestras <n>         Instantes medidos, repartidos por el video (por defecto ${MAX_MUESTRAS}).
  --umbral-tinta <n>     Diferencia de luma para contar un píxel de tinta (por defecto ${UMBRAL_TINTA}).
  --min-cobertura <f>    Cobertura mínima de la tinta esperada (por defecto ${MIN_COBERTURA.toFixed(2)}).
  --min-contraste <n>    Contraste medio mínimo tinta/fondo (por defecto ${MIN_CONTRASTE}).
  --ayuda, --help, -h    Esta ayuda.

Salida: un objeto JSON por stdout (veredicto, muestras, hallazgos, resumen).

Códigos de salida:
  0  la tinta esperada se ve en todas las muestras.
  1  hay hallazgos (tinta insuficiente o contraste bajo).
  2  no se pudo comprobar (faltan archivos, FFmpeg sin libass, argumentos inválidos...).
`;

class ErrorDeUso extends Error {}
class ErrorEntorno extends Error {}

// ───────────────────────── Opciones ─────────────────────────

const OPCIONES_CON_VALOR = {
  '--ass': 'ass',
  '--fonts-dir': 'fuentes',
  '--ffmpeg': 'ffmpeg',
  '--muestras': 'muestras',
  '--umbral-tinta': 'umbralTinta',
  '--min-cobertura': 'minCobertura',
  '--min-contraste': 'minContraste'
};

function leerOpciones(argv) {
  const o = {
    video: null, ass: null, fuentes: null, ffmpeg: null, ayuda: false,
    muestras: MAX_MUESTRAS, umbralTinta: UMBRAL_TINTA, minCobertura: MIN_COBERTURA, minContraste: MIN_CONTRASTE
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--ayuda' || arg === '--help' || arg === '-h') { o.ayuda = true; continue; }
    if (!arg.startsWith('--')) {
      if (o.video) throw new ErrorDeUso(`argumento de más: ${arg}`);
      o.video = arg;
      continue;
    }
    const corte = arg.indexOf('=');
    const clave = corte > 0 ? arg.slice(0, corte) : arg;
    const campo = OPCIONES_CON_VALOR[clave];
    if (!campo) throw new ErrorDeUso(`opción desconocida: ${clave}`);
    const valor = corte > 0 ? arg.slice(corte + 1) : argv[++i];
    if (valor === undefined || valor === '') throw new ErrorDeUso(`falta el valor de ${clave}`);
    if (campo === 'ass' || campo === 'fuentes' || campo === 'ffmpeg') o[campo] = valor;
    else o[campo] = Number(valor);
  }
  if (o.ayuda) return o;
  if (!o.video) throw new ErrorDeUso('falta el video a comprobar: comprobar-subtitulos.mjs <video.mp4>');
  if (!Number.isInteger(o.muestras) || o.muestras < 1 || o.muestras > 64) throw new ErrorDeUso('--muestras necesita un entero entre 1 y 64');
  if (!Number.isInteger(o.umbralTinta) || o.umbralTinta < 0 || o.umbralTinta > 255) throw new ErrorDeUso('--umbral-tinta necesita un entero entre 0 y 255');
  if (!Number.isFinite(o.minCobertura) || o.minCobertura < 0 || o.minCobertura > 1) throw new ErrorDeUso('--min-cobertura necesita un número entre 0 y 1');
  if (!Number.isFinite(o.minContraste) || o.minContraste < 0 || o.minContraste > 255) throw new ErrorDeUso('--min-contraste necesita un número entre 0 y 255');
  return o;
}

// ───────────────────────── ASS de lectura ─────────────────────────

/** Segundos de un tiempo ASS (`H:MM:SS.cc`). libass lee la fracción como centésimas, así que se imita. */
function segundosDe(texto) {
  const m = /^(\d+):(\d{1,2}):(\d{1,2})(?:[.,](\d+))?$/.exec(String(texto || '').trim());
  if (!m) return null;
  const centesimas = m[4] ? Number(m[4].padEnd(2, '0').slice(0, 2)) : 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + centesimas / 100;
}

/** El texto que se lee de un evento, sin bloques de override ni comandos de dibujo. */
function textoLegible(texto) {
  return String(texto || '')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\\[Nnh]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Eventos con texto del ASS de lectura. Se ignoran los `Comment:` y los dibujos vectoriales (sin letras ni cifras). */
export function eventosDeLectura(ass) {
  const lineas = String(ass || '').split(/\r?\n/);
  let seccion = '';
  let formato = null;
  const eventos = [];
  let dibujos = 0;
  for (const linea of lineas) {
    const titulo = /^\[(.+)\]$/.exec(linea.trim());
    if (titulo) { seccion = titulo[1].toLowerCase(); formato = null; continue; }
    const campo = /^\s*Format:\s*(.+)$/i.exec(linea);
    if (campo && seccion === 'events') { formato = campo[1].split(',').map((c) => c.trim().toLowerCase()); continue; }
    if (!/^\s*(Dialogue|Comment):/i.test(linea)) continue;
    if (/^\s*Comment:/i.test(linea)) continue;
    const partes = formato || ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text'];
    const iInicio = partes.indexOf('start'), iFin = partes.indexOf('end'), iTexto = partes.indexOf('text');
    if (iInicio < 0 || iFin < 0 || iTexto < 0) continue;
    const cuerpo = linea.replace(/^\s*Dialogue:\s*/i, '');
    const campos = cuerpo.split(',');
    if (campos.length <= Math.max(iInicio, iFin, iTexto)) continue;
    const texto = campos.slice(iTexto).join(',');
    const legible = textoLegible(texto);
    if (!legible || !/[0-9a-zà-öø-ÿ]/i.test(legible)) { dibujos++; continue; }
    const inicio = segundosDe(campos[iInicio]);
    const fin = segundosDe(campos[iFin]);
    if (inicio === null || fin === null || !(fin > inicio)) continue;
    eventos.push({ inicio, fin, texto: legible });
  }
  return { eventos, dibujos };
}

// ───────────────────────── Herramientas (FFmpeg/FFprobe) ─────────────────────────

const datosDeApp = () => {
  if (process.platform === 'darwin') return [join(homedir(), 'Library', 'Application Support', 'TRAMA Studio')];
  if (process.platform === 'win32') return [join(process.env.APPDATA || homedir(), 'TRAMA Studio')];
  return [join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'TRAMA Studio')];
};

const conLibass = (bin) => {
  const r = spawnSync(bin, ['-hide_banner', '-h', 'filter=ass'], { encoding: 'utf8' });
  return !r.error && r.status === 0 && /Filter ass/.test(`${r.stdout || ''}${r.stderr || ''}`);
};

/** FFmpeg utilizable: el pedido, el de la app y el PATH, quedándose con el primero que traiga libass (`ass`). */
function elegirFfmpeg(pedido) {
  if (pedido) {
    const esRuta = pedido.includes('/') || pedido.includes('\\');
    if (esRuta && !existsSync(pedido)) throw new ErrorEntorno(`no existe el FFmpeg pedido: ${pedido}`);
    if (!conLibass(pedido)) throw new ErrorEntorno(`${pedido} no trae el filtro «ass» de libass, así que no puedo pintar la lectura`);
    return pedido;
  }
  const candidatos = [process.env.TRAMA_FFMPEG_BIN, process.env.TRAMA_BIN_DIR && join(process.env.TRAMA_BIN_DIR, 'ffmpeg')];
  for (const base of datosDeApp()) candidatos.push(join(base, 'bin', 'ffmpeg'));
  candidatos.push('/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/opt/local/bin/ffmpeg', '/usr/bin/ffmpeg', 'ffmpeg');
  const vistos = new Set();
  const probados = [];
  for (const candidato of candidatos) {
    if (!candidato || vistos.has(candidato)) continue;
    vistos.add(candidato);
    const esRuta = candidato.includes('/') || candidato.includes('\\');
    if (esRuta && !existsSync(candidato)) { probados.push(`${candidato} (no existe)`); continue; }
    if (conLibass(candidato)) return candidato;
    probados.push(`${candidato} (sin el filtro ass)`);
  }
  throw new ErrorEntorno(`ningún FFmpeg con libass: probé ${probados.join(', ')}. Pasá --ffmpeg <ruta>.`);
}

const elegirFfprobe = (ffmpeg) => {
  const candidatos = [process.env.TRAMA_FFPROBE_BIN];
  if (ffmpeg && (ffmpeg.includes('/') || ffmpeg.includes('\\'))) candidatos.push(join(dirname(ffmpeg), 'ffprobe'));
  candidatos.push('/opt/homebrew/bin/ffprobe', '/usr/local/bin/ffprobe', '/usr/bin/ffprobe', 'ffprobe');
  return candidatos.find((c) => c && existsSync(c)) || 'ffprobe';
};

/** Ancho, alto y ritmo del video: la silueta se pinta al tamaño real del render. */
function medirVideo(ffprobe, video) {
  const r = spawnSync(ffprobe, [
    '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate', '-of', 'json', video
  ], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  if (r.error) throw new ErrorEntorno(`no pude consultar el video: ${r.error.message}`);
  if (r.status !== 0) throw new ErrorEntorno(`${ffprobe} no pudo leer ${video}: ${(r.stderr || '').trim() || 'sin detalle'}`);
  let datos;
  try { datos = JSON.parse(r.stdout || '{}'); } catch { throw new ErrorEntorno(`${ffprobe} devolvió una medición ilegible para ${video}`); }
  const pista = (datos.streams || [])[0] || {};
  const ancho = Number(pista.width), alto = Number(pista.height);
  if (!(ancho > 0 && alto > 0)) throw new ErrorEntorno(`${video} no tiene un cuadro de video medible`);
  const [num, den] = String(pista.r_frame_rate || '').split('/').map(Number);
  const fps = num > 0 && den > 0 ? num / den : null;
  return { ancho, alto, fps };
}

function correrCrudo(bin, args, bytesEsperados) {
  const r = spawnSync(bin, ['-v', 'error', '-nostdin', ...args], {
    encoding: null, maxBuffer: Math.max(64 * 1024 * 1024, bytesEsperados * 2)
  });
  if (r.error) throw new ErrorEntorno(`no pude ejecutar ${bin}: ${r.error.message}`);
  if (r.status !== 0) throw new ErrorEntorno(`${bin} falló (código ${r.status}): ${String(r.stderr || '').trim() || 'sin detalle'}`);
  return r.stdout || Buffer.alloc(0);
}

// A path as a filter option value: quoted for the filter graph, with ':' escaped for the option parser
// ('C\:/Users/...'), as FFmpeg documents for Windows paths. Unquoted, the graph eats the backslash.
const escaparFiltro = (ruta) => `'${String(ruta).replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "'\\''")}'`;

/** El fotograma del video y la silueta esperada, ambos en gris y en el mismo instante exacto. */
function fotogramaDeVideo(ffmpeg, video, t, ancho, alto) {
  const crudo = correrCrudo(ffmpeg, [
    '-ss', t.toFixed(3), '-i', video, '-vf', 'format=gray', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'
  ], ancho * alto);
  return crudo.length === ancho * alto ? crudo : null;
}

function siluetaEsperada(ffmpeg, ass, fuentes, t, ancho, alto) {
  // `ass:alpha=1` sobre un lienzo transparente devuelve la cobertura de los glifos, sin importar su color;
  // `alphaextract` la deja en gris. `setpts` recoloca el instante que el `-ss` del lavfi deja en cero.
  const crudo = correrCrudo(ffmpeg, [
    '-ss', t.toFixed(3), '-f', 'lavfi', '-i', `color=black@0.0:s=${ancho}x${alto}:r=1000,format=rgba`,
    '-vf', `setpts=PTS+${t.toFixed(3)}/TB,ass=filename=${escaparFiltro(ass)}:fontsdir=${escaparFiltro(fuentes)}:alpha=1,alphaextract`,
    '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'
  ], ancho * alto);
  return crudo.length === ancho * alto ? crudo : null;
}

// ───────────────────────── Medición sobre píxeles ─────────────────────────

/** Filas con tinta de la silueta agrupadas en bandas (una banda ≈ una línea de texto). */
export function bandasDeTinta(mascara, ancho, alto) {
  const conTinta = new Uint8Array(alto);
  for (let y = 0; y < alto; y++) {
    const base = y * ancho;
    for (let x = 0; x < ancho; x++) if (mascara[base + x] >= ALFA_TINTA) { conTinta[y] = 1; break; }
  }
  const bandas = [];
  for (let y = 0; y < alto;) {
    if (!conTinta[y]) { y++; continue; }
    const y0 = y;
    while (y < alto && conTinta[y]) y++;
    let x0 = ancho, x1 = -1, pixeles = 0;
    for (let f = y0; f < y; f++) {
      const base = f * ancho;
      for (let x = 0; x < ancho; x++) {
        if (mascara[base + x] < ALFA_TINTA) continue;
        pixeles++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
      }
    }
    if (pixeles > 0) bandas.push({ y0, y1: y - 1, x0, x1, pixeles });
  }
  return bandas;
}

/**
 * Contraste local y cobertura de la tinta esperada contra el fotograma real. El fondo de cada píxel de tinta es la
 * media de los píxeles NO tinta que lo rodean (`RADIO_FONDO`), calculada con una imagen integral: si una caja opaca
 * tapó la línea, la tinta y su fondo valen lo mismo y la cobertura cae; si el texto se lavó contra el fondo, el
 * contraste medio cae aunque la tinta siga ahí.
 *
 * La cobertura se mide además en celdas de `CELDA` px agrupadas en regiones: así una fila chica tapada por la mancha
 * de una palabra grande se denuncia igual, aunque en su banda convivan muchos otros glifos visibles (el caso que
 * reportó el usuario: «la mayoría se sobrepone al otro texto y no se lee bien»).
 */
export function medirMuestra({ mascara, video, ancho, alto, umbralTinta, minCobertura }) {
  const bandas = bandasDeTinta(mascara, ancho, alto);
  if (!bandas.length) return { bandas: [], regiones: [], cobertura: 0, contraste: 0 };
  const x0 = Math.max(0, Math.min(...bandas.map((b) => b.x0)) - RADIO_FONDO);
  const x1 = Math.min(ancho - 1, Math.max(...bandas.map((b) => b.x1)) + RADIO_FONDO);
  const y0 = Math.max(0, bandas[0].y0 - RADIO_FONDO);
  const y1 = Math.min(alto - 1, bandas[bandas.length - 1].y1 + RADIO_FONDO);
  const anchoCaja = x1 - x0 + 1, altoCaja = y1 - y0 + 1;
  const anchoIntegral = anchoCaja + 1;
  const suma = new Float64Array(anchoIntegral * (altoCaja + 1));
  const cuenta = new Int32Array(anchoIntegral * (altoCaja + 1));
  for (let y = 0; y < altoCaja; y++) {
    let acuS = 0, acuC = 0;
    const filaVideo = (y0 + y) * ancho + x0;
    for (let x = 0; x < anchoCaja; x++) {
      if (mascara[filaVideo + x] < ALFA_TINTA) { acuS += video[filaVideo + x]; acuC++; }
      const i = (y + 1) * anchoIntegral + (x + 1);
      suma[i] = suma[i - anchoIntegral] + acuS;
      cuenta[i] = cuenta[i - anchoIntegral] + acuC;
    }
  }
  const totalCaja = anchoIntegral * (altoCaja + 1) - 1;
  const fondoGlobal = cuenta[totalCaja] > 0 ? suma[totalCaja] / cuenta[totalCaja] : null;
  const consulta = (x, y) => {
    const ax = Math.max(0, Math.min(anchoCaja - 1, x - x0 - RADIO_FONDO));
    const bx = Math.max(0, Math.min(anchoCaja - 1, x - x0 + RADIO_FONDO));
    const ay = Math.max(0, Math.min(altoCaja - 1, y - y0 - RADIO_FONDO));
    const by = Math.max(0, Math.min(altoCaja - 1, y - y0 + RADIO_FONDO));
    const s = suma[(by + 1) * anchoIntegral + (bx + 1)] - suma[ay * anchoIntegral + (bx + 1)]
      - suma[(by + 1) * anchoIntegral + ax] + suma[ay * anchoIntegral + ax];
    const c = cuenta[(by + 1) * anchoIntegral + (bx + 1)] - cuenta[ay * anchoIntegral + (bx + 1)]
      - cuenta[(by + 1) * anchoIntegral + ax] + cuenta[ay * anchoIntegral + ax];
    return c > 0 ? s / c : null;
  };

  const bandaDeFila = new Int32Array(alto).fill(-1);
  bandas.forEach((b, i) => { for (let y = b.y0; y <= b.y1; y++) bandaDeFila[y] = i; });
  const columnas = Math.ceil(anchoCaja / CELDA), filas = Math.ceil(altoCaja / CELDA);
  const celdasTinta = new Int32Array(columnas * filas);
  const celdasConTinta = new Int32Array(columnas * filas);
  const celdasDelta = new Float64Array(columnas * filas);
  const tinta = bandas.map(() => ({ muestreados: 0, conTinta: 0, sinFondo: 0, crisp: 0, crispDelta: 0 }));

  const totalTinta = bandas.reduce((s, b) => s + b.pixeles, 0);
  const paso = Math.max(1, Math.round(Math.sqrt(totalTinta / MAX_PIXELES)));
  const medir = (pasoFino) => {
    for (let banda = 0; banda < bandas.length; banda++) {
      const b = bandas[banda];
      for (let y = b.y0; y <= b.y1; y += pasoFino) {
        const base = y * ancho;
        for (let x = b.x0; x <= b.x1; x += pasoFino) {
          const alfa = mascara[base + x];
          if (alfa < ALFA_TINTA) continue;
          const fondo = consulta(x, y) ?? fondoGlobal;
          if (fondo === null) { tinta[banda].sinFondo++; continue; }
          const delta = Math.abs(video[base + x] - fondo);
          // Un glifo a medio entrar se espera proporcionalmente más tenue: se compara contra su cobertura real.
          const visible = delta >= umbralTinta * (alfa / 255);
          tinta[banda].muestreados++;
          if (visible) tinta[banda].conTinta++;
          // Solo la tinta ya entrando del todo juzga el contraste: el glifo a medio entrar es tenue por diseño.
          if (alfa >= ALFA_CRISP) { tinta[banda].crisp++; tinta[banda].crispDelta += delta; }
          const celda = Math.floor((y - y0) / CELDA) * columnas + Math.floor((x - x0) / CELDA);
          celdasTinta[celda]++;
          celdasDelta[celda] += delta;
          if (visible) celdasConTinta[celda]++;
        }
      }
    }
  };
  medir(paso);
  if (tinta.some((t) => !t.muestreados) && paso > 1) medir(1);

  const medidas = bandas.map((banda, i) => {
    const m = tinta[i];
    return {
      y0: banda.y0, y1: banda.y1,
      pixeles: m.muestreados,
      cobertura: m.muestreados ? Math.round((m.conTinta / m.muestreados) * 1000) / 1000 : 0,
      contraste: m.crisp ? Math.round((m.crispDelta / m.crisp) * 10) / 10 : null,
      ...(m.sinFondo && !m.muestreados ? { fondo: 'no medible' } : {})
    };
  });

  // Regiones: celdas contiguas sin la cobertura mínima; se agrupan y solo cuentan si tienen tinta suficiente.
  const celdasBajas = new Uint8Array(columnas * filas);
  for (let i = 0; i < celdasBajas.length; i++) {
    if (celdasTinta[i] > 0 && celdasConTinta[i] / celdasTinta[i] < minCobertura) celdasBajas[i] = 1;
  }
  const vistas = new Uint8Array(columnas * filas);
  const regiones = [];
  for (let inicio = 0; inicio < celdasBajas.length; inicio++) {
    if (!celdasBajas[inicio] || vistas[inicio]) continue;
    const pila = [inicio];
    vistas[inicio] = 1;
    let pixeles = 0, conTinta = 0, sumaDelta = 0;
    let cx0 = columnas, cx1 = -1, cy0 = filas, cy1 = -1;
    while (pila.length) {
      const celda = pila.pop();
      const cx = celda % columnas, cy = Math.floor(celda / columnas);
      pixeles += celdasTinta[celda];
      conTinta += celdasConTinta[celda];
      sumaDelta += celdasDelta[celda];
      if (cx < cx0) cx0 = cx;
      if (cx > cx1) cx1 = cx;
      if (cy < cy0) cy0 = cy;
      if (cy > cy1) cy1 = cy;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= columnas || ny >= filas) continue;
        const vecina = ny * columnas + nx;
        if (!celdasBajas[vecina] || vistas[vecina]) continue;
        vistas[vecina] = 1;
        pila.push(vecina);
      }
    }
    if (pixeles < MIN_TINTA_REGION) continue;
    regiones.push({
      x0: x0 + cx0 * CELDA, y0: y0 + cy0 * CELDA,
      x1: Math.min(ancho - 1, x0 + (cx1 + 1) * CELDA - 1), y1: Math.min(alto - 1, y0 + (cy1 + 1) * CELDA - 1),
      pixeles, conTinta, sumaDelta
    });
  }
  regiones.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  // Una sola denuncia por muestra: todas las zonas sin tinta se resumen en una caja y una cobertura conjunta.
  const sinTinta = regiones.length ? regiones.reduce((a, r) => ({
    x0: Math.min(a.x0, r.x0), y0: Math.min(a.y0, r.y0), x1: Math.max(a.x1, r.x1), y1: Math.max(a.y1, r.y1),
    pixeles: a.pixeles + r.pixeles, conTinta: a.conTinta + r.conTinta, sumaDelta: a.sumaDelta + r.sumaDelta
  }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, pixeles: 0, conTinta: 0, sumaDelta: 0 }) : null;
  const publicado = regiones.map((r) => ({
    x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1,
    pixeles: r.pixeles,
    cobertura: Math.round((r.conTinta / r.pixeles) * 1000) / 1000,
    contraste: Math.round((r.sumaDelta / r.pixeles) * 10) / 10
  }));

  const medibles = medidas.filter((b) => b.pixeles > 0);
  const conContraste = medibles.filter((b) => b.contraste !== null);
  const cobertura = medibles.length ? Math.round((medibles.reduce((s, b) => s + b.cobertura, 0) / medibles.length) * 1000) / 1000 : 0;
  const contraste = conContraste.length ? Math.round((conContraste.reduce((s, b) => s + b.contraste, 0) / conContraste.length) * 10) / 10 : null;
  return {
    bandas: medidas,
    regiones: publicado,
    sinTinta: sinTinta && {
      x0: sinTinta.x0, y0: sinTinta.y0, x1: sinTinta.x1, y1: sinTinta.y1,
      pixeles: sinTinta.pixeles,
      cobertura: Math.round((sinTinta.conTinta / sinTinta.pixeles) * 1000) / 1000,
      contraste: Math.round((sinTinta.sumaDelta / sinTinta.pixeles) * 10) / 10
    },
    cobertura, contraste
  };
}

// ───────────────────────── Muestreo ─────────────────────────

/** Tramos de actividad: intervalos donde el conjunto de filas en pantalla no cambia (un cruce de dos filas entra aquí). */
export function tramosDeActividad(eventos) {
  const cortes = [...new Set(eventos.flatMap((e) => [e.inicio, e.fin]))].sort((a, b) => a - b);
  const tramos = [];
  for (let i = 0; i + 1 < cortes.length; i++) {
    const desde = cortes[i], hasta = cortes[i + 1];
    // Un tramo más corto que un parpadeo no se puede medir con un solo fotograma.
    if (hasta - desde < 0.12) continue;
    const activos = eventos.filter((e) => e.inicio <= desde && hasta <= e.fin);
    if (activos.length) tramos.push({ t: (desde + hasta) / 2, desde, hasta, activos });
  }
  return tramos;
}

const centroDeFotograma = (t, fps) => (fps ? (Math.floor(t * fps) + 0.5) / fps : t);

/**
 * Instantes a medir, repartidos por el video y acotados: el centro de cada tramo de actividad, alineado al fotograma.
 * Cuando el reparto deja fuera un cruce (dos filas a la vez, donde el usuario vio taparse el texto) y hay uno cerca,
 * se prefiere el cruce.
 */
export function elegirMuestras(tramos, cuantas, fps) {
  const n = Math.min(cuantas, tramos.length);
  if (!n) return [];
  const enIndice = (i) => (n === 1 ? Math.floor((tramos.length - 1) / 2) : Math.round((i * (tramos.length - 1)) / (n - 1)));
  const elegidos = [];
  const usados = new Set();
  for (let i = 0; i < n; i++) {
    const base = enIndice(i);
    let indice = base;
    if (!usados.has(base) && tramos[base].activos.length < 2) {
      for (let d = 1; d <= 2; d++) {
        const cruce = [base - d, base + d].find((j) => j >= 0 && j < tramos.length && !usados.has(j) && tramos[j].activos.length > 1);
        if (cruce !== undefined) { indice = cruce; break; }
      }
    }
    if (usados.has(indice)) {
      const libre = tramos.findIndex((_, j) => !usados.has(j));
      if (libre >= 0) indice = libre;
    }
    usados.add(indice);
    elegidos.push(tramos[indice]);
  }
  return elegidos.map((tramo) => {
    const centro = centroDeFotograma(tramo.t, fps);
    return { t: centro >= tramo.desde && centro < tramo.hasta ? centro : tramo.t };
  });
}

// ───────────────────────── Resolución de rutas ─────────────────────────

/** ASS de lectura: el indicado o el hermano del video (el contrato del montaje Cine). */
const resolverAss = (video, pedido) => {
  if (pedido) {
    if (!existsSync(pedido)) throw new ErrorDeUso(`no existe el ASS de lectura: ${pedido}`);
    return resolve(pedido);
  }
  const esperado = join(dirname(video), NOMBRE_ESPERADO);
  if (existsSync(esperado)) return esperado;
  throw new ErrorDeUso(`no encuentro ${NOMBRE_ESPERADO} junto a ${video}. Pasá --ass <ruta> con la lectura del render.`);
};

/** Fuentes: las del render (fuentes/ junto al video), las del motor en el repo o las de la app empaquetada. */
const resolverFuentes = (video, pedido) => {
  if (pedido) {
    if (!existsSync(pedido)) throw new ErrorDeUso(`no existe la carpeta de fuentes: ${pedido}`);
    return resolve(pedido);
  }
  const candidatos = [join(dirname(video), 'fuentes')];
  let base = AQUI;
  for (let i = 0; i < 8; i++) {
    candidatos.push(join(base, 'motor', 'montaje-material', 'fuentes'));
    const padre = dirname(base);
    if (padre === base) break;
    base = padre;
  }
  const encontrado = candidatos.find((c) => existsSync(c));
  if (encontrado) return resolve(encontrado);
  throw new ErrorDeUso(`no encuentro las fuentes del render. Probé ${candidatos.join(', ')}. Pasá --fonts-dir <ruta>.`);
};

// ───────────────────────── Comprobación ─────────────────────────

const r3 = (v) => Math.round(v * 1000) / 1000;

function comprobar(opciones) {
  const video = resolve(opciones.video);
  if (!existsSync(video)) throw new ErrorDeUso(`no existe el video: ${video}`);
  const ass = resolverAss(video, opciones.ass);
  const fuentes = resolverFuentes(video, opciones.fuentes);
  const ffmpeg = elegirFfmpeg(opciones.ffmpeg);
  const ffprobe = elegirFfprobe(ffmpeg);
  const { ancho, alto, fps } = medirVideo(ffprobe, video);

  const { eventos, dibujos } = eventosDeLectura(readFileSync(ass, 'utf8'));
  if (!eventos.length) throw new ErrorDeUso(`el ASS de lectura (${ass}) no tiene eventos de texto legible`);

  const instantes = elegirMuestras(tramosDeActividad(eventos), opciones.muestras, fps);
  const muestras = [];
  const hallazgos = [];
  let omitidas = 0;
  for (const { t } of instantes) {
    const mascara = siluetaEsperada(ffmpeg, ass, fuentes, t, ancho, alto);
    const videoGris = fotogramaDeVideo(ffmpeg, video, t, ancho, alto);
    const activos = eventos.filter((e) => e.inicio <= t && t < e.fin);
    const desde = activos.length ? r3(Math.min(...activos.map((e) => e.inicio))) : r3(t);
    const hasta = activos.length ? r3(Math.max(...activos.map((e) => e.fin))) : r3(t);
    const textos = activos.map((e) => e.texto);
    if (!mascara || !videoGris || !bandasDeTinta(mascara, ancho, alto).length) {
      omitidas++;
      muestras.push({ t: r3(t), desde, hasta, textos, estado: 'sin-tinta-esperada', bandas: [], regiones: [], cobertura: 0, contraste: 0 });
      continue;
    }
    const medida = medirMuestra({
      mascara, video: videoGris, ancho, alto, umbralTinta: opciones.umbralTinta, minCobertura: opciones.minCobertura
    });
    let estado = 'ok';
    // Zonas tapadas: la cobertura local de la tinta esperada no llega al mínimo (una caja, una mancha, un texto encima).
    if (medida.sinTinta) {
      estado = 'tinta_insuficiente';
      const zona = medida.sinTinta;
      const banda = medida.bandas.find((b) => b.y1 >= zona.y0 && b.y0 <= zona.y1) || { y0: zona.y0, y1: zona.y1 };
      hallazgos.push({
        tipo: 'tinta_insuficiente',
        t: r3(t),
        desde,
        hasta,
        banda: { y0: banda.y0, y1: banda.y1 },
        region: { x0: zona.x0, y0: zona.y0, x1: zona.x1, y1: zona.y1 },
        cobertura: zona.cobertura,
        contraste: zona.contraste,
        textos,
        motivo: `La tinta esperada de la zona ${zona.x0}–${zona.x1} × ${zona.y0}–${zona.y1} no se ve: está tapada, ausente o lavada (cobertura ${zona.cobertura}, mínimo ${opciones.minCobertura}).`
      });
    }
    // Contraste bajo: la tinta está (la cobertura local llega) pero se lee mal contra su fondo.
    const tapada = (banda) => Boolean(medida.sinTinta && medida.sinTinta.y1 >= banda.y0 && medida.sinTinta.y0 <= banda.y1);
    for (const banda of medida.bandas) {
      // Sin tinta ya entrada del todo (una palabra que recién aparece) no se juzga el contraste: es tenue por diseño.
      if (banda.pixeles <= 0 || banda.contraste === null || banda.contraste >= opciones.minContraste || tapada(banda)) continue;
      if (estado === 'ok') estado = 'contraste_bajo';
      hallazgos.push({
        tipo: 'contraste_bajo',
        t: r3(t),
        desde,
        hasta,
        banda: { y0: banda.y0, y1: banda.y1 },
        cobertura: banda.cobertura,
        contraste: banda.contraste,
        textos,
        motivo: `La tinta de las filas ${banda.y0}–${banda.y1} está pero con poco contraste contra su fondo (${banda.contraste}, mínimo ${opciones.minContraste}).`
      });
    }
    muestras.push({
      t: r3(t), desde, hasta, textos, estado,
      bandas: medida.bandas, regiones: medida.regiones, cobertura: medida.cobertura, contraste: medida.contraste
    });
  }

  if (!muestras.length || muestras.every((m) => m.estado === 'sin-tinta-esperada')) {
    throw new ErrorEntorno(`no pude medir tinta esperada en ningún instante del ASS (${ass}); ¿la lectura es solo dibujo o está vacía?`);
  }
  const medidas = muestras.filter((m) => m.estado !== 'sin-tinta-esperada');
  const bandasMedidas = medidas.flatMap((m) => m.bandas.filter((b) => b.pixeles > 0));
  const conContraste = bandasMedidas.filter((b) => b.contraste !== null);
  const peorCobertura = bandasMedidas.length ? Math.min(...bandasMedidas.map((b) => b.cobertura)) : 0;
  const peorContraste = conContraste.length ? Math.min(...conContraste.map((b) => b.contraste)) : 0;
  const veredicto = hallazgos.length ? 'revisar' : 'ok';
  const mensaje = veredicto === 'ok'
    ? `Tinta visible en ${medidas.length} muestras y ${bandasMedidas.length} bandas; peor cobertura ${peorCobertura} y peor contraste ${peorContraste}.`
    : `${hallazgos.length} problema(s) de visibilidad en ${new Set(hallazgos.map((h) => h.t)).size} de ${medidas.length} muestras; peor cobertura ${peorCobertura} y peor contraste ${peorContraste}.`;

  return {
    herramienta: 'comprobar-subtitulos',
    veredicto,
    video,
    ass,
    fuentes,
    ffmpeg,
    ancho,
    alto,
    fps,
    eventos: eventos.length,
    eventosDibujo: dibujos,
    umbrales: {
      tinta: opciones.umbralTinta,
      cobertura: opciones.minCobertura,
      contraste: opciones.minContraste,
      muestras: opciones.muestras
    },
    muestras,
    hallazgos,
    resumen: {
      muestras: medidas.length,
      omitidas,
      bandas: bandasMedidas.length,
      hallazgos: hallazgos.length,
      peorCobertura,
      peorContraste
    },
    mensaje
  };
}

function principal() {
  let opciones;
  try {
    opciones = leerOpciones(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`error: ${error.message}\n`);
    process.exitCode = 2;
    return;
  }
  if (opciones.ayuda) {
    process.stdout.write(AYUDA);
    return;
  }
  try {
    const informe = comprobar(opciones);
    process.stdout.write(`${JSON.stringify(informe, null, 2)}\n`);
    process.exitCode = informe.veredicto === 'ok' ? 0 : 1;
  } catch (error) {
    process.stderr.write(`error: ${error.message}\n`);
    process.exitCode = 2;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) principal();
