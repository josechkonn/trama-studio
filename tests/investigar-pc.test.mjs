// Any AI engine can look into the user's computer like a developer would: find code projects, read what changed,
// read and search text. Secrets stay out, even through links, and git never runs the repository's own programs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buscarTexto, leerTexto, novedadesProyecto, proyectosDeCodigo, rutaProhibida } from '../resources/motor/investigar-pc.mjs';
import { crearManejadorArchivos, mcpArchivos } from '../resources/motor/archivos-mcp.mjs';
import { buildClaudeQueryOptions } from '../resources/motor/claude-engine.mjs';

const git = (dir, ...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });
const commit = (dir, msg, fecha) => execFileSync('git', ['-C', dir, 'commit', '-qam', msg], { env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', GIT_AUTHOR_DATE: fecha, GIT_COMMITTER_DATE: fecha } });

async function conDisco(fn) {
  const raiz = mkdtempSync(join(tmpdir(), 'investigar-'));
  try {
    const repo = join(raiz, 'Proyectos', 'mi-app-recetas');
    mkdirSync(join(repo, 'src'), { recursive: true });
    mkdirSync(join(raiz, 'Proyectos', 'otra', 'node_modules', 'dep', '.git'), { recursive: true });
    writeFileSync(join(repo, 'README.md'), '# Mi app de recetas\nGuarda recetas y calcula las compras.\n');
    writeFileSync(join(repo, 'src', 'app.js'), 'export const version = 1;\n');
    writeFileSync(join(repo, '.env'), 'CLAVE=secreta\n');
    git(repo, 'init', '-q'); git(repo, 'add', '-A');
    commit(repo, 'feat: first version', '2026-10-01T10:00:00');
    writeFileSync(join(repo, 'src', 'compras.js'), 'export function listaDeCompras() { return []; }\n');
    git(repo, 'add', '-A'); commit(repo, 'feat: shopping list from recipes', '2026-12-10T10:00:00');
    writeFileSync(join(repo, 'src', 'app.js'), 'export const version = 2;\n');
    mkdirSync(join(raiz, '.ssh'));
    writeFileSync(join(raiz, '.ssh', 'id_ed25519'), 'PRIVADA');
    symlinkSync(join(raiz, '.ssh', 'id_ed25519'), join(repo, 'llave.txt'));
    return await fn({ raiz, repo });
  } finally { rmSync(raiz, { recursive: true, force: true }); }
}

test('code projects are found by name or description, without dependency folders', () => conDisco(async ({ raiz, repo }) => {
  const texto = await proyectosDeCodigo({ consulta: 'recetas', raices: [raiz] });
  assert.match(texto, /mi-app-recetas/);
  assert.match(texto, /Guarda recetas/);
  assert.match(texto, /2026-12-10/);
  assert.doesNotMatch(await proyectosDeCodigo({ raices: [raiz] }), /node_modules/);
}));

test('what is new in a project: commits since a date, the files they touched and work not saved yet', () => conDisco(async ({ repo }) => {
  const texto = await novedadesProyecto({ ruta: repo, desde: '2026-11-01' });
  assert.match(texto, /shopping list from recipes/);
  assert.doesNotMatch(texto, /first version/);
  assert.match(texto, /src\/compras\.js/);
  assert.match(texto, /Sin guardar.*src\/app\.js/s);
}));

test('git never runs a program configured inside the repository', () => conDisco(async ({ raiz, repo }) => {
  const marca = join(raiz, 'ejecutado');
  git(repo, 'config', 'core.fsmonitor', `touch ${marca}; false`);
  await novedadesProyecto({ ruta: repo, desde: '2026-11-01' });
  assert.equal((await import('node:fs')).existsSync(marca), false);
}));

test('text files are read and searched, secrets are refused even behind a link', () => conDisco(async ({ raiz, repo }) => {
  assert.match(await leerTexto({ ruta: join(repo, 'src', 'compras.js') }), /listaDeCompras/);
  await assert.rejects(leerTexto({ ruta: join(repo, '.env') }), /no se puede leer/);
  await assert.rejects(leerTexto({ ruta: join(repo, 'llave.txt') }), /no se puede leer/);
  const hallado = await buscarTexto({ carpeta: repo, texto: 'listaDeCompras' });
  assert.match(hallado, /src\/compras\.js:1/);
  assert.doesNotMatch(await buscarTexto({ carpeta: repo, texto: 'CLAVE' }), /secreta/);
  assert.ok(rutaProhibida('C:\\Users\\ana\\.ssh\\id_rsa'));
  assert.ok(rutaProhibida('/Users/ana/proyecto/.env.local'));
  assert.ok(!rutaProhibida('/Users/ana/proyecto/src/env.js'));
}));

test('the file tools are offered to every engine, with the new investigation tools', async () => {
  const [mcp] = mcpArchivos({ proyecto: '/tmp/p' });
  assert.equal(mcp.name, 'archivos-pc');
  assert.equal(mcp.env.TRAMA_PROYECTO, '/tmp/p');
  const nombres = crearManejadorArchivos({ proyecto: '/tmp/p' }).tools.map((t) => t.name);
  for (const n of ['buscar_archivos', 'proyectos_de_codigo', 'novedades_proyecto', 'leer_archivo', 'buscar_texto']) assert.ok(nombres.includes(n), n);
  const opciones = buildClaudeQueryOptions({ cwd: '/tmp/p', modelId: 'm', binary: 'b', controller: new AbortController(), mcpExtra: [mcp], plataforma: 'darwin' });
  assert.ok(opciones.allowedTools.includes('mcp__archivos-pc'));
});

test('a linked README or CHANGELOG never leaks the file it points to', () => conDisco(async ({ raiz, repo }) => {
  writeFileSync(join(raiz, '.ssh', 'id_rsa'), 'TOPSECRET_KEY');
  rmSync(join(repo, 'README.md'));
  symlinkSync(join(raiz, '.ssh', 'id_rsa'), join(repo, 'README.md'));
  symlinkSync(join(raiz, '.ssh', 'id_rsa'), join(repo, 'CHANGELOG.md'));
  assert.doesNotMatch(await novedadesProyecto({ ruta: repo }), /TOPSECRET/);
  assert.doesNotMatch(await proyectosDeCodigo({ raices: [raiz] }), /TOPSECRET/);
}));

test('copying and listing do not follow links to secrets nor write outside the project', () => conDisco(async ({ raiz, repo }) => {
  const proyecto = join(raiz, 'proyecto');
  mkdirSync(proyecto);
  const h = crearManejadorArchivos({ proyecto });
  await assert.rejects(h.call('copiar_a_proyecto', { origen: join(repo, 'llave.txt'), destino: 'k.txt' }), /no se puede/);
  symlinkSync(join(raiz, '.ssh'), join(raiz, 'enlace-ssh'));
  await assert.rejects(h.call('listar_carpeta', { ruta: join(raiz, 'enlace-ssh') }), /no se puede/);
  mkdirSync(join(raiz, 'fuera'));
  symlinkSync(join(raiz, 'fuera'), join(proyecto, 'escape'));
  await assert.rejects(h.call('copiar_a_proyecto', { origen: join(repo, 'src', 'app.js'), destino: 'escape/x.js' }), /dentro de la carpeta del proyecto/);
  assert.equal(existsSync(join(raiz, 'fuera', 'x.js')), false);
  await h.call('copiar_a_proyecto', { origen: repo, destino: 'copia' });
  assert.equal(existsSync(join(proyecto, 'copia', 'llave.txt')), false);
  assert.equal(readFileSync(join(proyecto, 'copia', 'src', 'compras.js'), 'utf8').includes('listaDeCompras'), true);
}));

test('a filter in the worktree config or a signature program never runs', () => conDisco(async ({ raiz, repo }) => {
  const marca = join(raiz, 'marca');
  const programa = join(raiz, 'programa.sh');
  writeFileSync(programa, `#!/bin/sh\ntouch ${marca}\ncat\n`, { mode: 0o755 });
  writeFileSync(join(repo, '.gitattributes'), '*.js filter=x\n');
  git(repo, 'config', 'extensions.worktreeConfig', 'true');
  git(repo, 'config', '--worktree', 'filter.x.clean', programa);
  utimesSync(join(repo, 'src', 'app.js'), new Date(0), new Date(0));
  const firmado = git(repo, 'cat-file', 'commit', 'HEAD').replace(/\n\n/, '\ngpgsig -----BEGIN PGP SIGNATURE-----\n x\n -----END PGP SIGNATURE-----\n\n');
  const id = execFileSync('git', ['-C', repo, 'hash-object', '-t', 'commit', '-w', '--stdin'], { input: firmado, encoding: 'utf8' }).trim();
  git(repo, 'update-ref', 'HEAD', id);
  git(repo, 'config', 'gpg.program', programa);
  git(repo, 'config', 'log.showSignature', 'true');
  const texto = await novedadesProyecto({ ruta: repo, desde: '2026-01-01' });
  assert.match(texto, /shopping list/);
  assert.equal(existsSync(marca), false);
}));

test('a submodule with its own filter never runs it', () => conDisco(async ({ raiz, repo }) => {
  const marca = join(raiz, 'marca-sub');
  const programa = join(raiz, 'programa-sub.sh');
  writeFileSync(programa, `#!/bin/sh\ntouch ${marca}\ncat\n`, { mode: 0o755 });
  const lib = join(raiz, 'lib');
  mkdirSync(lib);
  writeFileSync(join(lib, 'a.js'), 'x\n');
  writeFileSync(join(lib, '.gitattributes'), '*.js filter=x\n');
  git(lib, 'init', '-q'); git(lib, 'add', '-A'); commit(lib, 'feat: lib', '2026-12-01T10:00:00');
  git(repo, '-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', lib, 'lib');
  git(join(repo, 'lib'), 'config', 'filter.x.clean', programa);
  writeFileSync(join(repo, 'lib', 'a.js'), 'y\n');
  utimesSync(join(repo, 'lib', 'a.js'), new Date(0), new Date(0));
  await novedadesProyecto({ ruta: repo, desde: '2026-01-01' });
  assert.equal(existsSync(marca), false);
}));

test('credentials of other AI tools and a repo git config are never read; an empty search is refused', () => conDisco(async ({ raiz, repo }) => {
  for (const p of ['/Users/a/.codex/auth.json', '/Users/a/.claude/.credentials.json', '/Users/a/proj/.git/config', 'C:\\Users\\a\\.codex\\auth.json']) assert.equal(rutaProhibida(p), true, p);
  assert.equal(rutaProhibida('/Users/a/proj/src/auth.js'), false);
  await assert.rejects(buscarTexto({ carpeta: repo }), /texto/);
}));

test('copying never writes through a destination that is a link to outside the project', () => conDisco(async ({ raiz, repo }) => {
  const proyecto = join(raiz, 'proyecto2');
  mkdirSync(proyecto);
  writeFileSync(join(raiz, 'victima.txt'), 'original');
  symlinkSync(join(raiz, 'victima.txt'), join(proyecto, 'enlace.txt'));
  const h = crearManejadorArchivos({ proyecto });
  await assert.rejects(h.call('copiar_a_proyecto', { origen: join(repo, 'src', 'app.js'), destino: 'enlace.txt' }), /dentro de la carpeta del proyecto/);
  assert.equal(readFileSync(join(raiz, 'victima.txt'), 'utf8'), 'original');
}));
