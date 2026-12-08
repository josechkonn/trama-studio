import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildClaudeQueryOptions } from '../resources/motor/claude-engine.mjs';
import { paqueteClaudeWindows } from '../scripts/preparar-claude-windows.mjs';

const SERVER_PATH = fileURLToPath(new URL('../server.mjs', import.meta.url));

test('server.mjs importa renameSync desde node:fs para asegurarInstaladorVoiceStudio', () => {
  const src = readFileSync(SERVER_PATH, 'utf8');
  assert.match(src, /import\s*\{[^}]*\brenameSync\b[^}]*\}\s*from\s*['"]node:fs['"]/);
});

const opciones = plataforma => buildClaudeQueryOptions({
  cwd: '/tmp/proyecto', modelId: 'sonnet', binary: 'claude', effort: 'medium',
  controller: new AbortController(), plataforma
});

test('en Windows Claude Code corre sin sandbox y puede ejecutar comandos sin preguntar', async () => {
  const win = opciones('win32');
  assert.equal(win.sandbox.enabled, false);
  assert.deepEqual(
    await win.canUseTool('Bash', { command: 'ffmpeg -version' }),
    { behavior: 'allow', updatedInput: { command: 'ffmpeg -version' } }
  );
});

test('fuera de Windows el sandbox sigue obligatorio y nada se aprueba fuera de él', async () => {
  const mac = opciones('darwin');
  assert.deepEqual(mac.sandbox, { enabled: true, autoAllowBashIfSandboxed: true, allowUnsandboxedCommands: false });
  assert.equal((await mac.canUseTool('Bash', { command: 'rm -rf /' })).behavior, 'deny');
});

test('el build de Windows trae el binario de Claude Code de su arquitectura', () => {
  assert.equal(paqueteClaudeWindows('x64'), '@anthropic-ai/claude-agent-sdk-win32-x64');
  assert.equal(paqueteClaudeWindows('arm64'), '@anthropic-ai/claude-agent-sdk-win32-arm64');
  assert.throws(() => paqueteClaudeWindows('ia32'), /no soportada/);
  const pkg = JSON.parse(readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8'));
  assert.match(pkg.scripts['package:win'], /preparar-claude-windows\.mjs/);
});

test('en Windows las carpetas se enlazan con junction (sin permisos de administrador); en el resto con dir', async () => {
  const { tipoEnlaceCarpeta } = await import('../resources/motor/plataforma.mjs');
  assert.equal(tipoEnlaceCarpeta({ platform: 'win32' }), 'junction');
  assert.equal(tipoEnlaceCarpeta({ platform: 'darwin' }), 'dir');
  assert.equal(tipoEnlaceCarpeta({ platform: 'linux' }), 'dir');
});

test('ningún enlace de carpeta fija el tipo dir, que en Windows falla con EPERM', () => {
  const archivos = ['../server.mjs', '../resources/motor/vistas-modelos.mjs', '../resources/motor/produccion.mjs',
    '../resources/motor/cartoon/proyecto.mjs', '../resources/motor/flujo/montaje.mjs', '../resources/motor/video-propio/montaje.mjs'];
  for (const rel of archivos) {
    const src = readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
    const conDir = src.split('\n').filter(linea => linea.includes('symlink(') && /['"]dir['"]\s*\)/.test(linea));
    assert.deepEqual(conDir, [], rel);
  }
});

test('sin Node instalado, el agente recibe atajos node y python3 que usan el Electron y el Python de TRAMA', async () => {
  const { prepararAtajosAgente } = await import('../resources/motor/plataforma.mjs');
  const { mkdtempSync, readFileSync: leer, existsSync: existe, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const raiz = mkdtempSync(join(tmpdir(), 'trama-atajos-'));
  try {
    const env = { PATH: 'C:\\Windows\\System32' };
    const dir = prepararAtajosAgente({ platform: 'win32', env, home: raiz, existe: () => false },
      { nodo: 'C:\\TRAMA\\TRAMA Studio.exe', python: 'C:\\TRAMA\\python\\python.exe', dir: join(raiz, 'atajos') });
    assert.ok(env.PATH.startsWith(dir), 'la carpeta de atajos va primero en el PATH');
    assert.match(leer(join(dir, 'node.cmd'), 'utf8'), /set ELECTRON_RUN_AS_NODE=1\r\n"C:\\TRAMA\\TRAMA Studio\.exe" %\*/);
    assert.match(leer(join(dir, 'node'), 'utf8'), /ELECTRON_RUN_AS_NODE=1 exec "C:\\TRAMA\\TRAMA Studio\.exe" "\$@"/);
    assert.match(leer(join(dir, 'python3.cmd'), 'utf8'), /"C:\\TRAMA\\python\\python\.exe" %\*/);

    // A second call keeps PATH unchanged, and an installed Node removes the stale shim.
    const conNode = { ...env };
    prepararAtajosAgente({ platform: 'win32', env: conNode, home: raiz, existe: r => r === 'C:\\Windows\\System32\\node.exe' },
      { nodo: 'C:\\TRAMA\\TRAMA Studio.exe', python: 'C:\\TRAMA\\python\\python.exe', dir });
    assert.equal(conNode.PATH, env.PATH);
    assert.equal(existe(join(dir, 'node.cmd')), false);
    assert.equal(existe(join(dir, 'python3.cmd')), true);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test('en macOS con Node instalado no se crea ningún atajo', async () => {
  const { atajosAgente } = await import('../resources/motor/plataforma.mjs');
  const atajos = atajosAgente({ platform: 'darwin', env: { PATH: '/usr/local/bin' }, home: '/Users/x', existe: r => r === '/usr/local/bin/node' },
    { nodo: '/Applications/TRAMA Studio.app/Contents/MacOS/TRAMA Studio', python: '/usr/bin/python3' });
  assert.deepEqual(atajos, {});
});
