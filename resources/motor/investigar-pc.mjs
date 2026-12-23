// Read-only investigation of the user's computer for any AI engine: find code projects, read what changed in them,
// read and search text files. Secrets (keys, tokens, .env, other apps' data) are refused, also behind links, and git
// runs with every repository-defined program switched off.
import { execFile } from 'node:child_process';
import { existsSync, promises as fs } from 'node:fs';
import { homedir, platform } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const barras = (p) => String(p).replace(/\\/g, '/');
const PROHIBIDA = /(^|\/)(\.ssh|\.gnupg|\.aws|\.azure|\.kube|\.docker|\.password-store|secrets?|\.config\/(gcloud|gh))(\/|$)|\/Library\/(Keychains|Cookies|Messages|Mail|Application Support\/(Google|Firefox|Arc|BraveSoftware|Microsoft Edge|1Password|com\.apple))(\/|$)|\/AppData\/(Local|Roaming)\/(Google|Mozilla|Microsoft\/(Credentials|Protect)|1Password)(\/|$)|\/Library\/(Safari|Containers|Group Containers|Application Support\/(Slack|discord|WhatsApp|Signal|Telegram[^/]*))(\/|$)|\/\.local\/share\/keyrings(\/|$)|\/\.codex\/auth\.json$|\/\.claude\/\.credentials\.json$|\/\.git\/(config|modules\/.*\/config)$|(^|\/)(\.env(\..*)?|\.netrc|\.npmrc|\.pypirc|\.pgpass|\.git-credentials|\.[a-z]*_history|credentials(\.json)?|id_(rsa|dsa|ecdsa|ed25519)[^/]*|Login Data|Cookies)$|\.(pem|key|p12|pfx|keychain|kdbx|jks)$/i;
const SALTAR = new Set(['node_modules', '.git', 'Library', 'AppData', '$Recycle.Bin', 'dist', 'build', 'out', '.next', 'vendor', '__pycache__', '.venv', 'venv', 'Pods', 'DerivedData', '.Trash']);
const norm = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** True for paths that may hold secrets or other apps' private data. */
export const rutaProhibida = (p) => PROHIBIDA.test(barras(p));

/** Real path of `ruta` (links resolved), refused when it or its target is private. */
export async function real(ruta) {
  const p = resolve(String(ruta || ''));
  if (rutaProhibida(p)) throw new Error('Esa ubicación no se puede leer.');
  let r;
  try { r = await fs.realpath(p); } catch { throw new Error(`No existe: ${p}`); }
  if (rutaProhibida(r)) throw new Error('Esa ubicación no se puede leer.');
  return r;
}

export async function raicesPorDefecto() {
  const r = [homedir()];
  if (platform() === 'darwin') {
    for (const v of await fs.readdir('/Volumes').catch(() => [])) {
      const p = join('/Volumes', v);
      if (!(await fs.lstat(p).catch(() => null))?.isSymbolicLink()) r.push(p);
    }
  } else if (platform() === 'win32') {
    for (const l of 'DEFGHIJ') if (existsSync(`${l}:\\`)) r.push(`${l}:\\`);
  }
  return r.filter(existsSync);
}

// Git with every program a repository could define switched off: no hooks, no fsmonitor, no external diff or pager.
const NADA = process.platform === 'win32' ? 'false' : '/usr/bin/false';
const SEGURO = ['-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '-c', 'core.pager=cat', '-c', 'diff.external=', '-c', 'log.showSignature=false',
  '-c', `gpg.program=${NADA}`, '-c', `gpg.openpgp.program=${NADA}`, '-c', `gpg.ssh.program=${NADA}`, '-c', `gpg.x509.program=${NADA}`, '--no-pager'];
const PELIGRO = /^(filter\.|diff\..*\.(textconv|command)$|core\.(fsmonitor|hookspath|sshcommand|pager|editor|askpass|gitproxy)$|gpg\.|log\.showsignature$|include\.|includeif\.)/i;
async function git(dir, args, timeout = 8000) {
  try {
    const { stdout } = await exec('git', [...SEGURO, '-C', dir, ...args], { timeout, maxBuffer: 8 * 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' } });
    return stdout;
  } catch { return ''; }
}

// A file of the project read only if it really lives inside it: a tracked link to a key never leaks through it.
async function leerDentro(dir, nombre) {
  try {
    const base = await fs.realpath(dir), p = await fs.realpath(join(dir, nombre));
    if (!p.startsWith(base + sep) || rutaProhibida(p)) return null;
    return await fs.readFile(p, 'utf8');
  } catch { return null; }
}

async function resumenReadme(dir) {
  for (const n of ['README.md', 'readme.md', 'README', 'README.txt']) {
    const t = await leerDentro(dir, n);
    if (t) return (t.split('\n').map((l) => l.trim()).find((l) => l && !/^(#|!\[|<|\[!|---|```)/.test(l)) || '').slice(0, 160);
  }
  return '';
}

/** Git projects under the user's folders (or `raices`), newest first, optionally matching `consulta`. */
export async function proyectosDeCodigo({ consulta = '', raices, limite = 20, profundidad = 5, plazoMs = 10000 } = {}) {
  const bases = raices?.length ? raices.map((r) => resolve(r)) : await raicesPorDefecto();
  const hasta = Date.now() + plazoMs;
  const hallados = [];
  const visitar = async (dir, nivel) => {
    if (Date.now() > hasta || hallados.length > 400 || rutaProhibida(dir)) return;
    let entradas;
    try { entradas = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    if (entradas.some((e) => e.name === '.git')) { hallados.push(dir); return; }
    if (nivel >= profundidad) return;
    for (const e of entradas) if (e.isDirectory() && !e.name.startsWith('.') && !SALTAR.has(e.name)) await visitar(join(dir, e.name), nivel + 1);
  };
  for (const b of bases) await visitar(b, 0);
  const palabras = norm(consulta).split(/[^a-z0-9ñ]+/).filter((w) => w.length > 1);
  const filas = [];
  for (const dir of hallados) {
    const readme = await resumenReadme(dir);
    if (palabras.length && !palabras.some((w) => norm(`${dir} ${readme}`).includes(w))) continue;
    filas.push({ dir, readme, fecha: (await git(dir, ['log', '-1', '--format=%cs'])).trim() });
  }
  filas.sort((a, b) => b.fecha.localeCompare(a.fecha));
  if (!filas.length) return `No encontré proyectos de código${consulta ? ` que coincidan con «${consulta}»` : ''}. Prueba con otra palabra o pasa «raices» con la carpeta donde guarda sus proyectos.`;
  return filas.slice(0, limite).map((f) => `📦 ${basename(f.dir)} — ${f.dir}${f.fecha ? ` (último cambio ${f.fecha})` : ''}${f.readme ? `\n   ${f.readme}` : ''}`).join('\n');
}

/** What changed in a git project since `desde` (date or «N days ago»): commits with their files, tags and unsaved work. */
export async function novedadesProyecto({ ruta, desde = '30 days ago', max = 40 } = {}) {
  const dir = await real(ruta);
  const raiz = (await git(dir, ['rev-parse', '--show-toplevel'])).trim();
  if (!raiz) throw new Error('Esa carpeta no es un proyecto con historial (git).');
  const rama = (await git(raiz, ['rev-parse', '--abbrev-ref', 'HEAD'])).trim();
  const formato = ['--no-merges', '--date=short', '--format=@@%ad %s', '--name-only', '--no-ext-diff', '--no-textconv'];
  let log = await git(raiz, ['log', `--since=${desde}`, `-n${Math.min(Number(max) || 40, 200)}`, ...formato]);
  const recientes = !log.trim();
  if (recientes) log = await git(raiz, ['log', '-n10', ...formato]);
  const bloques = log.split('@@').filter((b) => b.trim()).map((b) => {
    const [titulo, ...archivos] = b.trim().split('\n').filter(Boolean);
    return `- ${titulo}${archivos.length ? `\n    ${archivos.slice(0, 8).join(', ')}${archivos.length > 8 ? ` y ${archivos.length - 8} más` : ''}` : ''}`;
  });
  const partes = [`${basename(raiz)} (${raiz}${rama ? `, rama ${rama}` : ''})`, recientes ? `Nada desde ${desde}; los últimos cambios:` : `${bloques.length} cambio(s) desde ${desde}:`, ...bloques];
  const etiquetas = (await git(raiz, ['tag', '--sort=-creatordate'])).split('\n').filter(Boolean).slice(0, 3);
  if (etiquetas.length) partes.push(`Versiones: ${etiquetas.join(', ')}`);
  // Unsaved work: only when the repository defines no program git would run to compute it.
  // Every scope the repository controls (its config, worktree config and anything they include), not only --local.
  const config = await git(raiz, ['config', '--list', '--show-scope', '--name-only']);
  const propias = config.split('\n').map((l) => l.trim().split(/\s+/)).filter(([alcance]) => alcance && !['global', 'system', 'command'].includes(alcance));
  if (propias.some(([, k]) => PELIGRO.test(k || ''))) partes.push('Sin guardar: no se consulta (el proyecto define programas propios de git).');
  else {
    const estado = (await git(raiz, ['-c', 'core.untrackedCache=false', 'status', '--porcelain', '--no-renames', '--ignore-submodules=all'])).split('\n').filter(Boolean);
    if (estado.length) partes.push(`Sin guardar (${estado.length}): ${estado.slice(0, 15).map((l) => l.slice(3)).join(', ')}`);
  }
  for (const n of ['CHANGELOG.md', 'CHANGES.md', 'NEWS.md']) {
    const t = await leerDentro(raiz, n);
    if (t) { partes.push(`${n}:\n${t.split('\n').slice(0, 30).join('\n')}`); break; }
  }
  return partes.join('\n').slice(0, 20000);
}

const esTexto = (buf) => !buf.subarray(0, 8000).includes(0);

/** A text file's lines [desde, desde + lineas). */
export async function leerTexto({ ruta, desde = 1, lineas = 400 } = {}) {
  const p = await real(ruta);
  const st = await fs.stat(p);
  if (st.isDirectory()) throw new Error('Es una carpeta: usa listar_carpeta.');
  if (st.size > 5 * 1024 * 1024) throw new Error('El archivo pasa de 5 MB; busca dentro con buscar_texto.');
  const buf = await fs.readFile(p);
  if (!esTexto(buf)) throw new Error('No es un archivo de texto.');
  const todas = buf.toString('utf8').split('\n');
  const ini = Math.max(1, Number(desde) || 1), n = Math.min(Math.max(1, Number(lineas) || 400), 2000);
  const trozo = todas.slice(ini - 1, ini - 1 + n).map((l, i) => `${ini + i}\t${l}`).join('\n');
  return `${p} (${todas.length} líneas)\n${trozo}${ini - 1 + n < todas.length ? `\n… sigue en la línea ${ini + n}` : ''}`;
}

/** Lines containing `texto` (case and accents ignored) in the text files under `carpeta`. */
export async function buscarTexto({ carpeta, texto, max = 50, plazoMs = 8000 } = {}) {
  const base = await real(carpeta);
  if (typeof texto !== 'string' || !texto.trim()) throw new Error('Falta el texto a buscar.');
  const busca = norm(texto).trim();
  if (busca.length < 2) throw new Error('Falta qué buscar.');
  const hasta = Date.now() + plazoMs, salida = [];
  const visitar = async (dir) => {
    if (Date.now() > hasta || salida.length >= max) return;
    let entradas;
    try { entradas = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entradas) {
      const p = join(dir, e.name);
      if (salida.length >= max || rutaProhibida(p)) continue;
      if (e.isDirectory()) { if (!e.name.startsWith('.') && !SALTAR.has(e.name)) await visitar(p); continue; }
      if (!e.isFile()) continue;
      const st = await fs.stat(p).catch(() => null);
      if (!st || st.size > 1024 * 1024) continue;
      const buf = await fs.readFile(p).catch(() => null);
      if (!buf || !esTexto(buf)) continue;
      buf.toString('utf8').split('\n').forEach((l, i) => { if (salida.length < max && norm(l).includes(busca)) salida.push(`${barras(relative(base, p))}:${i + 1}: ${l.trim().slice(0, 200)}`); });
    }
  };
  await visitar(base);
  return salida.length ? `${base}\n${salida.join('\n')}` : `No aparece «${texto}» en ${base}.`;
}
