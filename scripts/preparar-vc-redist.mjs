// Descarga el Microsoft Visual C++ 2015-2022 Redistributable para empaquetarlo en el instalador NSIS de Windows.
// Así una máquina Windows limpia instala msvcp140.dll / vcomp140.dll sin depender de descargas manuales.
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import https from 'node:https';

const MIN_BYTES = 10 * 1024 * 1024;

export function urlVcRedist(arch = 'x64') {
  return arch === 'arm64'
    ? 'https://aka.ms/vs/17/release/vc_redist.arm64.exe'
    : 'https://aka.ms/vs/17/release/vc_redist.x64.exe';
}

export function validarCabeceraPE(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < MIN_BYTES) return false;
  return buf[0] === 0x4d && buf[1] === 0x5a; // 'MZ'
}

function descargar(url, destino, redirects = 0) {
  if (redirects > 8) return Promise.reject(new Error('Demasiadas redirecciones descargando VC++ Redistributable.'));
  return new Promise((ok, mal) => {
    https.get(url, { headers: { 'User-Agent': 'TRAMA-Studio-Builder' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return ok(descargar(res.headers.location, destino, redirects + 1));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return mal(new Error(`HTTP ${res.statusCode} al descargar ${url}`));
      }
      mkdirSync(dirname(destino), { recursive: true });
      const tmp = `${destino}.tmp`;
      const out = createWriteStream(tmp);
      res.pipe(out);
      out.on('finish', () => {
        out.close(() => {
          renameSync(tmp, destino);
          ok(destino);
        });
      });
      out.on('error', (err) => {
        rmSync(tmp, { force: true });
        mal(err);
      });
    }).on('error', mal);
  });
}

export async function prepararVcRedist({ arch = 'x64', dir = resolve('build/win-redist') } = {}) {
  const nombre = arch === 'arm64' ? 'vc_redist.arm64.exe' : 'vc_redist.x64.exe';
  const destino = join(dir, nombre);
  if (existsSync(destino)) {
    const st = statSync(destino);
    if (st.size >= MIN_BYTES && validarCabeceraPE(readFileSync(destino))) {
      return { ok: true, destino, descargado: false, bytes: st.size };
    }
    rmSync(destino, { force: true });
  }
  await descargar(urlVcRedist(arch), destino);
  const buf = readFileSync(destino);
  if (!validarCabeceraPE(buf)) {
    rmSync(destino, { force: true });
    throw new Error(`El archivo descargado (${nombre}) no es un ejecutable PE válido.`);
  }
  return { ok: true, destino, descargado: true, bytes: buf.length };
}

const esMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (esMain) {
  const argArch = process.argv.find((a) => a.startsWith('--arch='))?.split('=')[1] || 'x64';
  const res = await prepararVcRedist({ arch: argArch });
  console.log(`VC++ Redistributable (${argArch}) listo en ${res.destino} (${(res.bytes / 1048576).toFixed(1)} MB)`);
}
