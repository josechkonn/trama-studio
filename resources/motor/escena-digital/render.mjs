// Renders a digital scene to material/GR<shot>.mp4 (or only some of its frames) and lists it in material/indice.md.
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FPS, LIENZOS, MARGEN_FINAL, inicios, validarEscena } from './esquema.mjs';
import { componer } from './composicion.mjs';
import { FUENTES_TEXTO, paginaEscena } from './pagina.mjs';
import { ffmpegBin } from '../medicion.mjs';
import { probar } from '../ffmpeg.mjs';
import { candidatosNavegador } from '../plataforma.mjs';
import { planosDeGuionTecnico } from '../montaje-material/plan.mjs';
import { tieneCroma } from '../montaje-material/croma.mjs';

const VERSION = 4; // part of the cache key: raise it when the look of the scenes changes
const AQUI = dirname(fileURLToPath(import.meta.url));
const IMAGEN = /\.(png|jpe?g|webp|gif|svg)$/i;
const dos = (n) => String(n).padStart(2, '0');
export const archivoEscena = (numero) => `GR${dos(numero)}.mp4`;
export const archivoSpec = (numero) => `material/digital/P${dos(numero)}.json`;

function correr(args, { signal } = {}) {
  return new Promise((ok, mal) => {
    const h = spawn(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'], signal });
    let err = '';
    h.stderr.on('data', (d) => { err = (err + d).slice(-3000); });
    h.on('error', mal);
    h.on('close', (c) => (c === 0 ? ok() : mal(new Error(`FFmpeg salió con ${c}: ${err.trim().split('\n').slice(-2).join(' | ')}`))));
  });
}

/** A file of the project, links resolved: a scene never reads anything outside the project folder. */
function delProyecto(proyecto, archivo) {
  const ruta = resolve(proyecto, archivo);
  if (!existsSync(ruta)) throw new Error(`No existe «${archivo}» en el proyecto (tráelo antes con copiar_a_proyecto).`);
  const raiz = realpathSync(proyecto), real = realpathSync(ruta);
  if (!real.startsWith(raiz + sep)) throw new Error(`«${archivo}» está fuera del proyecto: cópialo con copiar_a_proyecto.`);
  return real;
}

function medirSvg(ruta) {
  const s = readFileSync(ruta, 'utf8').slice(0, 4000);
  const caja = s.match(/viewBox=["']\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)/);
  const ancho = caja?.[1] ?? s.match(/\swidth=["']([\d.]+)/)?.[1], alto = caja?.[2] ?? s.match(/\sheight=["']([\d.]+)/)?.[1];
  return { ancho: Number(ancho) || 1, alto: Number(alto) || 1, dur: 0 };
}

/** Size on screen (rotation applied) and length of a source file. */
export function medirFuente(ruta) {
  if (/\.svg$/i.test(ruta)) return medirSvg(ruta);
  const info = probar(ruta);
  const v = info.streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  if (!v) throw new Error(`«${basename(ruta)}» no tiene imagen.`);
  const giro = Math.abs(Number(v.side_data_list?.find((x) => x.rotation !== undefined)?.rotation ?? v.tags?.rotate ?? 0)) % 180;
  const [ancho, alto] = giro === 90 ? [v.height, v.width] : [v.width, v.height];
  return { ancho, alto, dur: IMAGEN.test(ruta) ? 0 : Number(v.duration || info.format?.duration) || 0, audio: info.streams.some((s) => s.codec_type === 'audio'), alfa: ALFA.test(v.pix_fmt || '') || v.tags?.alpha_mode === '1' };
}

const ALFA = /^(yuva|rgba|bgra|argb|abgr|gbrap|ya8|ya16|pal8)/;

/** Copies or splits into frames every file of the scene, no bigger than it is ever seen. */
async function prepararMedios(escena, { proyecto, trabajo, lienzo, total, signal, avisos }) {
  const crudos = escena.fuentes.map((f) => { const ruta = delProyecto(proyecto, f.archivo); return { ...f, ruta, ...medirFuente(ruta) }; });
  const vistas = componer(escena, crudos.map((m) => ({ aspecto: m.ancho / m.alto })), lienzo).map((m) => m.piezas);
  const empieza = inicios(escena);
  const recortes = new Set(escena.momentos.map((m) => m.recorte).filter(Boolean));
  return Promise.all(crudos.map(async (m, i) => {
    const aspecto = m.ancho / m.alto;
    if (!m.dur) {
      const destino = `f${i + 1}${extname(m.ruta).toLowerCase()}`;
      cpSync(m.ruta, join(trabajo, destino));
      if (recortes.has(i + 1) && !/\.(png|webp|svg|gif)$/i.test(m.ruta)) avisos.push(`«${m.archivo}» va de recorte y no tiene transparencia: se verá su rectángulo. Usa un PNG recortado o una toma con fondo verde.`);
      return { aspecto, imagen: destino };
    }
    const trozos = m.saltos.length ? m.saltos : [m.desde];
    for (const s of trozos) if (s >= m.dur) throw new Error(`«${m.archivo}» dura ${m.dur.toFixed(1)} s y pides desde ${s} s.`);
    const visible = total - empieza[i];
    if (!m.saltos.length && !m.bucle && m.dur - m.desde < visible - MARGEN_FINAL - 0.05) avisos.push(`«${m.archivo}» se acaba a los ${(m.dur - m.desde).toFixed(1)} s y queda congelado: usa otro «desde», «saltos» o «bucle».`);
    const carpeta = `f${i + 1}`;
    mkdirSync(join(trabajo, carpeta));
    const cajas = vistas.map((v) => v[i + 1]).filter(Boolean);
    const necesario = cajas.length ? Math.max(...cajas.map((c) => Math.max(c.w, c.h * aspecto))) * 1.05 : Math.max(lienzo.ancho, lienzo.alto * aspecto);
    const ancho = Math.min(m.ancho, 1920, Math.ceil(necesario / 2) * 2);
    const recorte = recortes.has(i + 1);
    const verde = recorte && !m.alfa && await tieneCroma(m.ruta);
    if (recorte && !m.alfa && !verde) avisos.push(`«${m.archivo}» va de recorte y no tiene transparencia ni fondo verde: se verá su rectángulo.`);
    const ext = recorte ? '.png' : '.jpg';
    const porSalto = m.saltos.length ? Math.round(m.cada * FPS) : 0;
    const filtro = `fps=${FPS},scale=${ancho}:-2:flags=lanczos${recorte ? `,${verde ? 'chromakey=0x00b140:0.16:0.06,despill=green,' : ''}format=rgba` : ':out_color_matrix=bt601:out_range=full,format=yuvj420p'}`;
    for (const [j, s] of trozos.entries()) {
      const largo = porSalto ? m.cada + 0.1 : m.bucle ? Math.min(visible, m.dur - s) : visible;
      // ffmpeg's own VP9 decoder drops the transparency of a WebM; libvpx keeps it.
      await correr([...(m.alfa && /\.webm$/i.test(m.ruta) ? ['-c:v', 'libvpx-vp9'] : []), '-ss', String(s), '-t', largo.toFixed(3), '-i', m.ruta, '-an', '-vf', filtro, '-q:v', '2', '-start_number', String(j * porSalto + 1), ...(porSalto ? ['-frames:v', String(porSalto)] : []), join(trabajo, carpeta, `%05d${ext}`)], { signal });
    }
    const cuadros = readdirSync(join(trabajo, carpeta)).length;
    if (!cuadros || (porSalto && cuadros < porSalto * trozos.length)) throw new Error(`No pude leer «${m.archivo}» desde el segundo ${trozos.at(-1)}: elige un momento anterior del archivo.`);
    return { aspecto, carpeta, cuadros, ext, inicio: empieza[i], bucle: m.bucle, ...(porSalto ? { porSalto, cada: porSalto / FPS } : {}) };
  }));
}

async function abrirPagina(trabajo, lienzo) {
  const { chromium } = await import('playwright-core');
  const exe = candidatosNavegador().find((p) => existsSync(p));
  const opciones = { headless: true, args: ['--disable-lcd-text', '--force-color-profile=srgb', '--allow-file-access-from-files'] };
  const browser = await chromium.launch({ ...opciones, ...(exe ? { executablePath: exe } : { channel: 'chrome' }) }).catch(() => null);
  if (!browser) throw new Error('No pude abrir Chrome para dibujar la escena digital (instala Google Chrome).');
  const page = await browser.newPage({ viewport: { width: lienzo.ancho, height: lienzo.alto }, deviceScaleFactor: 1 });
  const errores = [];
  page.on('pageerror', (e) => errores.push(String(e.message).split('\n')[0]));
  // A scene is made of the project's files only: nothing is requested from the network or from the rest of the disk.
  const raiz = pathToFileURL(realpathSync(trabajo)).href;
  await page.route('**/*', (r) => (r.request().url().startsWith(raiz) || r.request().url().startsWith('data:') ? r.continue() : r.abort()));
  await page.goto(`${raiz}/escena.html`, { waitUntil: 'load' });
  await page.evaluate(() => window.__preparar());
  return { browser, page, errores };
}

const instante = (page, t) => page.evaluate((s) => window.__poner(s), t);

/** Adds or replaces the row of `archivo` in material/indice.md, keeping every other row as it is. */
export function registrarEnIndice(proyecto, { archivo, tipo, id, planos, nota }) {
  const ruta = join(proyecto, 'material', 'indice.md');
  const cabecera = '| archivo | tipo | toma o fondo | planos | nota |\n|---|---|---|---|---|';
  const fila = `| ${archivo} | ${tipo} | ${id} | ${planos} | ${String(nota || '').replace(/[|\n]/g, ' ').trim() || '—'} |`;
  const md = existsSync(ruta) ? readFileSync(ruta, 'utf8') : '';
  const lineas = md.split('\n');
  const propia = lineas.findIndex((l) => l.trim().startsWith('|') && l.split('|')[1]?.replace(/`/g, '').trim() === archivo);
  if (propia >= 0) lineas[propia] = fila;
  else {
    const cab = lineas.findIndex((l) => /^\s*\|\s*archivo\s*\|/i.test(l));
    if (cab < 0) lineas.push(...(md.trim() ? ['', cabecera, fila] : ['# Material', '', cabecera, fila]));
    else { let fin = cab; while (lineas[fin + 1]?.trim().startsWith('|')) fin++; lineas.splice(fin + 1, 0, fila); }
  }
  mkdirSync(dirname(ruta), { recursive: true });
  writeFileSync(ruta, `${lineas.join('\n').replace(/^\n+/, '').trimEnd()}\n`);
}

/** Planned length and words of a shot in the technical script. */
export function planoDelGuion(proyecto, numero) {
  try {
    const p = planosDeGuionTecnico(readFileSync(join(proyecto, 'guion.md'), 'utf8')).find((x) => x.numero === numero);
    return { dur: p?.dur ?? null, voz: String(p?.narracion || '').replace(/^[«"“—–-]+|[»"”]+$/g, '').trim() };
  } catch { return { dur: null, voz: '' }; }
}

/**
 * The same scene fitted to the real length of the shot and, when known, to the second in which each word is said.
 * Every moment keeps a second of its own, so a word the transcriber heard differently does not lose its moment.
 */
export function reajustarEscena(spec, { dur, voz = '', planeada = null, palabras = null }) {
  const { valido, escena, problemas } = validarEscena(spec, { dur: planeada, voz });
  if (!valido) throw new Error(problemas.join(' '));
  const k = dur / escena.dur;
  const con = (o, plan) => ({ ...o, t: Math.round(plan.t * k * 1000) / 1000 });
  return {
    ...spec, dur, voz: escena.voz, ...(palabras?.length ? { palabras } : {}),
    momentos: spec.momentos.map((m, i) => ({
      ...con(m, escena.momentos[i]),
      ...(m.puntos ? { puntos: m.puntos.map((p, j) => con(typeof p === 'string' ? { titulo: p } : p, escena.momentos[i].puntos[j])) } : {}),
      ...(m.marcas ? { marcas: m.marcas.map((x, j) => con(x, escena.momentos[i].marcas[j])) } : {})
    }))
  };
}

/**
 * Builds the scene. With `soloVista` it only draws the asked instants. Returns { archivo, reutilizada, hoja, avisos }:
 * `hoja` is a JPEG with the frames of the start, middle and end, so the director judges the picture and not the spec.
 */
export async function crearEscenaDigital({ proyecto, spec, edicion, formato = 'vertical', soloVista = false, instantes = null, registrar = true, signal } = {}) {
  const val = validarEscena(spec, planoDelGuion(proyecto, Number(spec?.numero)));
  if (!val.valido) throw new Error(`Escena digital no válida: ${val.problemas.join(' ')}`);
  const { escena } = val;
  if (edicion) escena.edicion = edicion;
  const avisos = [...val.avisos];
  const lienzo = LIENZOS[formato === 'horizontal' ? 'horizontal' : 'vertical'];
  const total = escena.dur + MARGEN_FINAL;
  const paginaLibre = escena.momentos[0].pagina;
  const libre = paginaLibre ? readFileSync(delProyecto(proyecto, paginaLibre), 'utf8') : '';
  const carpeta = join(proyecto, 'material', 'digital');
  const archivo = archivoEscena(escena.numero);
  const salida = join(proyecto, 'material', archivo);
  const huella = createHash('sha256').update(JSON.stringify([VERSION, escena, lienzo, libre, escena.fuentes.map((f) => { const s = statSync(delProyecto(proyecto, f.archivo)); return [s.size, Math.floor(s.mtimeMs)]; })])).digest('hex');
  const archivoHuella = join(carpeta, `P${dos(escena.numero)}.huella`);
  const hoja = join(carpeta, `P${dos(escena.numero)}_vista.jpg`);
  mkdirSync(carpeta, { recursive: true });
  const igual = !soloVista && existsSync(salida) && existsSync(hoja) && existsSync(archivoHuella) && readFileSync(archivoHuella, 'utf8') === huella;
  const inscribir = () => registrar && registrarEnIndice(proyecto, { archivo, tipo: 'escena digital', id: `GR${dos(escena.numero)}`, planos: escena.numero, nota: escena.momentos.map((m) => m.tipo).join(' → ') });
  if (igual) { inscribir(); return { archivo: `material/${archivo}`, reutilizada: true, hoja, avisos, dur: escena.dur }; }

  const trabajo = mkdtempSync(join(tmpdir(), 'trama-digital-'));
  let browser = null;
  try {
    const medios = await prepararMedios(escena, { proyecto, trabajo, lienzo, total, signal, avisos });
    for (const [, , , f] of FUENTES_TEXTO) cpSync(join(AQUI, 'fuentes', f), join(trabajo, f));
    writeFileSync(join(trabajo, 'escena.html'), paginaEscena(escena, medios, { lienzo, fps: FPS, libre }));
    const abierta = await abrirPagina(trabajo, lienzo);
    browser = abierta.browser;
    const { page, errores } = abierta;

    // By default one frame per moment, once its words are up: that is what the director has to judge.
    const pedidos = (Array.isArray(instantes) ? instantes : []).map(Number).filter((t) => t >= 0 && t <= total).slice(0, 12);
    const fines = escena.momentos.map((m, i) => (escena.momentos[i + 1]?.t ?? escena.dur) - 0.16);
    const vistas = pedidos.length ? pedidos : [...new Set([...(escena.momentos.length < 3 ? escena.momentos.map((m) => m.t + 0.45) : []), ...fines].map((t) => Math.max(0, Math.round(t * 100) / 100)))].sort((a, b) => a - b);
    for (const [i, t] of vistas.entries()) {
      await instante(page, t);
      await page.screenshot({ path: join(trabajo, `v${i + 1}.jpg`), type: 'jpeg', quality: 88 });
      for (const m of await page.evaluate(() => window.__revisar())) if (!avisos.some((a) => a.endsWith(m))) avisos.push(`a los ${t.toFixed(1)} s, ${m}`);
    }
    if (errores.length) throw new Error(`La página de la escena falla: ${[...new Set(errores)].join('; ')}`);
    const columnas = Math.min(vistas.length, lienzo.ancho > lienzo.alto ? 2 : 4);
    await correr(['-framerate', '1', '-i', join(trabajo, 'v%d.jpg'), '-vf', `scale=${lienzo.ancho > lienzo.alto ? 720 : 400}:-2,tile=${columnas}x${Math.ceil(vistas.length / columnas)}:padding=8:color=gray`, '-frames:v', '1', '-q:v', '3', hoja], { signal });
    if (soloVista) return { archivo: null, reutilizada: false, hoja, avisos, dur: escena.dur };

    const n = Math.round(total * FPS);
    const audio = escena.sonido ? escena.fuentes[escena.sonido - 1] : null;
    if (audio && !medirFuente(delProyecto(proyecto, audio.archivo)).audio) throw new Error(`«sonido» apunta a «${audio.archivo}», que no tiene audio.`);
    const temporal = join(trabajo, 'salida.mp4');
    const tubo = spawn(ffmpegBin(), ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', 'pipe:0',
      ...(audio ? ['-ss', String(audio.desde), '-i', delProyecto(proyecto, audio.archivo), '-map', '0:v', '-map', '1:a:0', '-af', `adelay=${Math.round(inicios(escena)[escena.sonido - 1] * 1000)}:all=1,apad`, '-c:a', 'aac', '-b:a', '256k', '-t', total.toFixed(3)] : []),
      // Through RGB: a direct matrix change in 8 bits tints the paper green.
      '-vf', 'format=gbrp,scale=out_range=limited:out_color_matrix=bt709:flags=accurate_rnd,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15',
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', temporal], { stdio: ['pipe', 'ignore', 'pipe'], signal });
    let err = '';
    tubo.stderr.on('data', (d) => { err = (err + d).slice(-2000); });
    tubo.stdin.on('error', () => {});
    const fin = new Promise((ok, mal) => { tubo.on('error', mal); tubo.on('close', (c) => (c === 0 ? ok() : mal(new Error(`FFmpeg salió con ${c}: ${err.trim()}`)))); });
    fin.catch(() => {});
    for (let i = 0; i < n; i++) {
      if (signal?.aborted) throw new Error('Escena digital cancelada.');
      await instante(page, i / FPS);
      const foto = await page.screenshot({ type: 'jpeg', quality: 95 });
      if (!tubo.stdin.write(foto)) await Promise.race([new Promise((r) => tubo.stdin.once('drain', r)), fin]);
    }
    tubo.stdin.end();
    await fin;
    if (errores.length) throw new Error(`La página de la escena falla: ${[...new Set(errores)].join('; ')}`);
    // Copy next to the destination and swap: the project may live on another disk.
    const junto = `${salida}.${process.pid}.tmp`;
    cpSync(temporal, junto);
    renameSync(junto, salida);
    writeFileSync(archivoHuella, huella);
    inscribir();
    return { archivo: `material/${archivo}`, reutilizada: false, hoja, avisos, dur: escena.dur };
  } finally {
    await browser?.close().catch(() => {});
    rmSync(trabajo, { recursive: true, force: true });
  }
}
