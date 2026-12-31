// Sources of a script: saves the text of the pages and checks that what will be said is written in them.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { buscarNavegador, resolverPython } from './plataforma.mjs';

const AYUDA = `
Fuentes del guion. Se usa desde la carpeta del proyecto.

  node fuentes.mjs leer <url> [<url>...]   guarda el texto de cada página en fuentes/textos/
  node fuentes.mjs comprobar [datos.json]  busca cada dato en esos textos (fuentes/datos.json si no se dice)

Lee páginas web, PDF, posts de X y repositorios o archivos de GitHub.

datos.json es una lista: [{ "dato": "Subió 40% en 2025", "claves": "revenue growth", "cita": "", "url": "" }]
  claves  palabras con que lo diría la fuente, si está en otro idioma
  cita    frase copiada de la página. Si falta, se propone la más parecida y hay que leerla antes de aceptarla
`;

const exec = promisify(execFile);
const TEXTOS = 'fuentes/textos';
const NAVEGADOR = { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36' };
/** With less text than this, the page is probably drawn with JavaScript and needs a browser. */
const TEXTO_MINIMO = 600;

/** Some sites only accept browsers, and others, such as Wikipedia, only programs that say they are one. */
const LECTOR = { 'User-Agent': 'trama-lector/1.0' };

const pedir = async (url, headers) => {
  const intento = (h) => fetch(url, { headers: h, signal: AbortSignal.timeout(30000) });
  let r = await intento(headers ?? NAVEGADOR);
  if (!r.ok && !headers) r = await intento(LECTOR);
  if (!r.ok) throw new Error(`la página contestó con el código ${r.status}`);
  return r;
};

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»' };
const descifrar = (t) => t.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (todo, dec, hex, nombre) => (nombre ? ENTIDADES[nombre.toLowerCase()] ?? todo : String.fromCodePoint(dec ? Number(dec) : parseInt(hex, 16))));

/** Title and readable text of a page, without menus or code. */
export function textoDeHtml(html) {
  const titulo = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '';
  const limpio = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript|svg|template|nav|header|footer|aside|form)\b[\s\S]*?<\/\1\s*>/gi, ' ');
  const aTexto = (h) => descifrar(h.replace(/<(?:br|\/?(?:p|div|li|ul|ol|h\d|tr|table|section|article|blockquote))\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' '))
    .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  const [cuerpo] = [...limpio.matchAll(/<(article|main)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => aTexto(m[2])).sort((a, b) => b.length - a.length);
  return { titulo: aTexto(titulo), texto: cuerpo?.length >= TEXTO_MINIMO ? cuerpo : aTexto(limpio.replace(/<head[\s\S]*?<\/head>/i, '')) };
}

async function conNavegador(url) {
  const navegador = buscarNavegador();
  if (!navegador) return null;
  const perfil = mkdtempSync(join(tmpdir(), 'trama-lector-'));
  try {
    const { stdout } = await exec(navegador, ['--headless=new', '--disable-gpu', '--mute-audio', `--user-data-dir=${perfil}`, '--virtual-time-budget=8000', '--dump-dom', url], { timeout: 45000, maxBuffer: 64 << 20 });
    return textoDeHtml(stdout);
  } catch { return null; } finally { rmSync(perfil, { recursive: true, force: true, maxRetries: 3 }); }
}

async function leerPdf(datos) {
  const carpeta = mkdtempSync(join(tmpdir(), 'trama-pdf-')), archivo = join(carpeta, 'documento.pdf');
  try {
    writeFileSync(archivo, datos);
    const programa = 'import sys, pypdf\nprint("\\n".join(p.extract_text() or "" for p in pypdf.PdfReader(sys.argv[1]).pages))';
    const { stdout } = await exec(resolverPython(), ['-X', 'utf8', '-c', programa, archivo], { timeout: 60000, maxBuffer: 64 << 20 })
      .catch(() => exec('pdftotext', ['-layout', archivo, '-'], { timeout: 60000, maxBuffer: 64 << 20 }))
      .catch(() => { throw new Error('es un PDF y este equipo no tiene con qué leerlo (pypdf o pdftotext)'); });
    return { titulo: '', texto: stdout.trim() };
  } finally { rmSync(carpeta, { recursive: true, force: true }); }
}

async function leerPost([, id]) {
  const { tweet } = await (await pedir(`https://api.fxtwitter.com/status/${id}`)).json();
  const uno = (t) => `${t.author.name} (@${t.author.screen_name}), ${t.created_at}\n${t.text}\n${t.likes} me gusta, ${t.retweets} reposts, ${t.replies} respuestas`;
  return { titulo: `Post de @${tweet.author.screen_name}`, texto: [uno(tweet), tweet.quote && `Cita a:\n${uno(tweet.quote)}`].filter(Boolean).join('\n\n') };
}

async function leerRepositorio([, repo]) {
  const api = `https://api.github.com/repos/${repo}`;
  const d = await (await pedir(api, { 'User-Agent': 'trama', Accept: 'application/vnd.github+json' })).json();
  const leeme = await pedir(`${api}/readme`, { 'User-Agent': 'trama', Accept: 'application/vnd.github.raw+json' }).then((r) => r.text(), () => '');
  const ficha = [d.description, `Estrellas: ${d.stargazers_count}`, `Copias (forks): ${d.forks_count}`, `Creado: ${d.created_at}`, `Último cambio: ${d.pushed_at}`, `Licencia: ${d.license?.spdx_id ?? 'sin licencia'}`];
  return { titulo: d.full_name, texto: [...ficha.filter(Boolean), '', leeme].join('\n') };
}

/** Sites that are read better in another way than as a page. */
const SITIOS = [
  [/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/[^/]+\/status\/(\d+)/, leerPost],
  [/^https?:\/\/arxiv\.org\/(?:pdf|abs)\/([\w.-]+?)(?:\.pdf)?(?:[?#].*)?$/, async ([, id]) => {
    // Its papers also have a web version, except the old ones: those leave at least the summary.
    const r = await pedir(`https://arxiv.org/html/${id}`).catch(() => pedir(`https://arxiv.org/abs/${id}`));
    return textoDeHtml(await r.text());
  }],
  [/^https?:\/\/github\.com\/([^/?#]+\/[^/?#]+?)(?:\.git)?\/?(?:[?#].*)?$/, leerRepositorio],
  [/^https?:\/\/github\.com\/([^/]+\/[^/]+)\/blob\/([^?#]+)/, async ([, repo, ruta]) => ({ titulo: `${repo}/${ruta}`, texto: await (await pedir(`https://raw.githubusercontent.com/${repo}/${ruta}`)).text() })]
];

export async function leerFuente(url) {
  if (!/^https?:\/\//i.test(url)) throw new Error('solo se leen direcciones http o https');
  for (const [forma, leer] of SITIOS) if (forma.test(url)) return leer(url.match(forma));
  let pagina = null, motivo;
  try {
    const r = await pedir(url), tipo = r.headers.get('content-type') ?? '';
    if (tipo.includes('pdf')) return leerPdf(Buffer.from(await r.arrayBuffer()));
    const crudo = await r.text();
    pagina = /html|^$/.test(tipo) ? textoDeHtml(crudo) : { titulo: '', texto: crudo };
  } catch (error) { motivo = error.message; }
  if (!pagina || pagina.texto.length < TEXTO_MINIMO) {
    const vista = await conNavegador(url);
    if (vista && vista.texto.length > (pagina?.texto.length ?? TEXTO_MINIMO)) pagina = vista;
  }
  if (!pagina?.texto) throw new Error(motivo || 'la página no tiene texto que leer');
  return pagina;
}

const archivoDe = (url) => `${url.replace(/^https?:\/\/(www\.)?/i, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 90).toLowerCase()}.md`;

async function leer(urls) {
  mkdirSync(TEXTOS, { recursive: true });
  const estados = await Promise.all(urls.map(async (url) => {
    try {
      const { titulo, texto } = await leerFuente(url);
      const archivo = join(TEXTOS, archivoDe(url));
      writeFileSync(archivo, `url: ${url}\nleido: ${new Date().toISOString()}\ntitulo: ${titulo}\n\n${texto}\n`);
      return { bien: true, linea: `✔ ${archivo} (${texto.length} caracteres) ${titulo}` };
    } catch (error) { return { linea: `✘ ${url}: ${error.message}` }; }
  }));
  console.log(estados.map((e) => e.linea).join('\n'));
  return estados.some((e) => e.bien);
}

// ── Checking ──

const parejo = (t) => t.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[‘’`]/g, "'").replace(/[“”«»]/g, '"').replace(/[‐-―]/g, '-').replace(/\s+/g, ' ').toLowerCase().trim();
/** Numbers of a text, written in only one way: "1.500", "1,500" and "1500" are the same. */
export const cifrasDe = (t) => new Set([...t.matchAll(/\d+(?:[.,]\d+)*/g)].map(([n]) => n.replace(/[.,](?=\d{3}(?!\d))/g, '').replace(',', '.').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')));
const palabrasDe = (t) => new Set((parejo(t).match(/[a-z]{4,}/g) ?? []).map((p) => p.slice(0, 6)));
const cuantas = (deseadas, otras) => [...deseadas].filter((x) => otras.has(x)).length;

function cargarTextos() {
  if (!existsSync(TEXTOS)) return [];
  return readdirSync(TEXTOS).filter((a) => a.endsWith('.md')).map((archivo) => {
    const [cabecera, ...resto] = readFileSync(join(TEXTOS, archivo), 'utf8').split('\n\n');
    return { archivo, url: cabecera.match(/^url: (.*)$/m)?.[1] ?? '', texto: resto.join('\n\n') };
  });
}

/** Sentence of the pages with the most figures and words of a fact, or null if none has its figures. */
export function proponerCita({ dato, claves = '' }, textos) {
  const cifras = cifrasDe(dato), palabras = palabrasDe(`${dato} ${[claves].flat().join(' ')}`);
  let mejor = null;
  for (const { url, texto } of textos) {
    for (const frase of texto.split(/\n+|(?<=[.!?])\s+(?=[\p{Lu}\d"“«¿¡])/u)) {
      const coincide = cuantas(palabras, palabrasDe(frase));
      if (cuantas(cifras, cifrasDe(frase)) < cifras.size || !coincide) continue;
      const puntos = coincide / Math.sqrt(palabras.size) - frase.length / 2000;
      if (!mejor || puntos > mejor.puntos) mejor = { cita: frase.trim(), url, puntos };
    }
  }
  return mejor && { cita: mejor.cita, url: mejor.url };
}

export function comprobarDato(ficha, textos) {
  if (!ficha.cita) {
    const propuesta = proponerCita(ficha, textos);
    return propuesta ? { estado: 'propuesta', ...propuesta } : { estado: 'sin fuente', motivo: 'ninguna página leída tiene sus cifras y sus palabras' };
  }
  const donde = textos.find((t) => (!ficha.url || t.url === ficha.url) && parejo(t.texto).includes(parejo(ficha.cita)));
  if (!donde) return { estado: 'error', motivo: 'la cita no está en la página' };
  const enCita = cifrasDe(ficha.cita), faltan = [...cifrasDe(ficha.dato)].filter((c) => !enCita.has(c));
  return faltan.length ? { estado: 'error', motivo: `la cita no dice ${faltan.join(', ')}` } : { estado: 'comprobado', cita: ficha.cita, url: donde.url };
}

function comprobar(ruta = 'fuentes/datos.json') {
  const datos = JSON.parse(readFileSync(ruta, 'utf8')), textos = cargarTextos();
  if (!textos.length) throw new Error(`No hay páginas en ${TEXTOS}. Usa primero «leer».`);
  const resultado = datos.map((d) => ({ dato: d.dato, ...comprobarDato(d, textos) }));
  writeFileSync('fuentes/comprobacion.json', `${JSON.stringify(resultado, null, 2)}\n`);
  for (const r of resultado) console.log(`${{ comprobado: '✔', propuesta: '?' }[r.estado] ?? '✘'} ${r.dato}\n    ${r.cita ? `«${r.cita}» ${r.url}` : r.motivo}`);
  const cuenta = (estado) => resultado.filter((r) => r.estado === estado).length;
  console.log(`\n${cuenta('comprobado')} de ${datos.length} comprobados${cuenta('propuesta') ? `. Lee las ${cuenta('propuesta')} citas propuestas y cópialas en ${ruta} si dicen lo mismo que el dato` : ''}.`);
  return resultado.every((r) => r.estado === 'comprobado' || r.estado === 'propuesta');
}

/** Runs the tool from the terminal. The shortcut in scripts/ calls it too. */
export async function principal([orden, ...resto]) {
  const ordenes = { leer: () => resto.length && leer(resto), comprobar: () => comprobar(resto[0]) };
  if (!ordenes[orden] || (orden === 'leer' && !resto.length)) { console.error(AYUDA.trim()); process.exitCode = 2; return; }
  try { if (!(await ordenes[orden]())) process.exitCode = 1; } catch (error) { console.error(error.message); process.exitCode = 1; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await principal(process.argv.slice(2));
