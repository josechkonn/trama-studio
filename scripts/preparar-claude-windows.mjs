// Adds the Windows Claude Code binary to node_modules before packaging Windows from another OS.
// npm only installs the SDK's native package for the host platform, so a Windows installer built on macOS
// would ship without claude.exe ("No se encontró Claude Code"). A Windows CI runner already has it: then this is a no-op.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function paqueteClaudeWindows(arch) {
  if (!['x64', 'arm64'].includes(arch)) throw new Error(`Arquitectura de Windows no soportada: ${arch}`);
  return `@anthropic-ai/claude-agent-sdk-win32-${arch}`;
}

export function prepararClaudeWindows(arch, dirRaiz = raiz) {
  const paquete = paqueteClaudeWindows(arch);
  const destino = join(dirRaiz, 'node_modules', paquete);
  if (existsSync(join(destino, 'claude.exe'))) return { paquete, destino, descargado: false };
  // Same version as the installed SDK: the binary and the SDK speak one protocol.
  const { version } = JSON.parse(readFileSync(join(dirRaiz, 'node_modules/@anthropic-ai/claude-agent-sdk/package.json'), 'utf8'));
  const tmp = mkdtempSync(join(tmpdir(), 'trama-claude-win-'));
  try {
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const archivo = execFileSync(npm, ['pack', `${paquete}@${version}`, '--silent', '--pack-destination', tmp], { encoding: 'utf8' }).trim().split('\n').pop();
    rmSync(destino, { recursive: true, force: true });
    mkdirSync(destino, { recursive: true });
    execFileSync('tar', ['-xzf', join(tmp, archivo), '-C', destino, '--strip-components=1']);
    if (!existsSync(join(destino, 'claude.exe'))) throw new Error(`${paquete}@${version} no trae claude.exe`);
    return { paquete, destino, descargado: true };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arch = process.argv.find(a => a.startsWith('--arch='))?.slice(7) || process.arch;
  const { paquete, descargado } = prepararClaudeWindows(arch);
  console.log(descargado ? `Claude Code para Windows listo: ${paquete}` : `${paquete} ya estaba instalado.`);
}
