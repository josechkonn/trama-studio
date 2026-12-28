// Keeps Claude Code current between TRAMA releases. The models an account offers depend on the Claude Code version, so
// an old bundled binary hides new models. The new one is downloaded from the official npm package into the app data
// folder, its published sha512 is checked, it is run once, and only then becomes the active one; the bundled binary
// stays as the fallback. A binary in use is never replaced: each version has its own folder.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync, readFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { binarioTar } from './plataforma.mjs';

const ejecutar = promisify(execFile);
const REGISTRO = 'https://registry.npmjs.org';
const DIA = 24 * 60 * 60 * 1000;
const partes = v => (/^\d+\.\d+\.\d+$/.test(String(v || '')) ? String(v).split('.').map(Number) : null);

export function esMasNueva(a, b) {
  const x = partes(a), y = partes(b);
  if (!x || !y) return !!x && !y;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
/** The SDK in this TRAMA speaks to the binaries of its own line (0.3.x); another line needs a TRAMA release. */
export const mismaLinea = (a, b) => { const x = partes(a), y = partes(b); return !!x && !!y && x[0] === y[0] && x[1] === y[1]; };

export function crearActualizadorClaude({ dir, paquete, versionIncluida, ejecutable = process.platform === 'win32' ? 'claude.exe' : 'claude',
  registro = REGISTRO, pedir = fetch, probar = async () => {}, alActivar = () => {}, fijado = () => false }) {
  const indice = join(dir, 'actual.json');
  let ultima = null, revisadoEn = null, error = null, fase = null, progreso = null, enCurso = null, temporizador = null;

  const activa = () => {
    try {
      const { version } = JSON.parse(readFileSync(indice, 'utf8'));
      const binario = join(dir, version, ejecutable);
      // After TRAMA itself is updated, its bundled version may be the newer one again.
      return partes(version) && mismaLinea(version, versionIncluida) && esMasNueva(version, versionIncluida) && existsSync(binario) ? { version, binario } : null;
    } catch { return null; }
  };
  const version = () => activa()?.version || versionIncluida;
  const estado = () => ({
    version: version(), ultima, revisadoEn, error, fase, progreso,
    hayNueva: !fijado() && !!ultima && mismaLinea(ultima, versionIncluida) && esMasNueva(ultima, version()),
    requiereTrama: !!ultima && !mismaLinea(ultima, versionIncluida) && esMasNueva(ultima, versionIncluida),
    fijado: fijado()
  });

  async function buscar() {
    const r = await pedir(`${registro}/${paquete}/latest`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`No se pudo consultar la última versión de Claude Code (${r.status}).`);
    const datos = await r.json();
    if (!partes(datos.version)) throw new Error('La respuesta del registro no trae una versión válida.');
    ultima = datos.version; revisadoEn = new Date().toISOString();
    return datos;
  }

  async function descargar({ version: nueva, dist }) {
    const destino = join(dir, nueva);
    if (existsSync(join(destino, ejecutable))) return destino; // verified in an earlier attempt
    if (!/^sha512-/.test(dist?.integrity || '') || !String(dist?.tarball).startsWith(`${registro}/`)) throw new Error('La descarga de Claude Code no trae una firma comprobable.');
    await fs.mkdir(dir, { recursive: true });
    const tmp = await fs.mkdtemp(join(dir, '.descarga-'));
    try {
      const r = await pedir(dist.tarball, { signal: AbortSignal.timeout(30 * 60 * 1000) });
      if (!r.ok || !r.body) throw new Error(`No se pudo descargar Claude Code (${r.status}).`);
      const total = Number(r.headers.get('content-length')) || 0, hash = createHash('sha512'), tgz = join(tmp, 'paquete.tgz');
      let leidos = 0;
      await pipeline(Readable.fromWeb(r.body), new Transform({ transform(trozo, _, cb) { hash.update(trozo); leidos += trozo.length; progreso = total ? Math.min(99, Math.floor((leidos / total) * 100)) : null; cb(null, trozo); } }), createWriteStream(tgz));
      if (`sha512-${hash.digest('base64')}` !== dist.integrity) throw new Error('La descarga de Claude Code llegó dañada: no coincide con su firma.');
      fase = 'instalando'; progreso = null;
      await ejecutar(binarioTar(), ['-xzf', tgz, '-C', tmp, `package/${ejecutable}`], { timeout: 300000 });
      await fs.chmod(join(tmp, 'package', ejecutable), 0o755);
      await fs.rename(join(tmp, 'package'), destino);
      return destino;
    } finally { await fs.rm(tmp, { recursive: true, force: true }); }
  }

  /** Looks for a new version and leaves it active. Concurrent calls share the same run. */
  function actualizar() {
    enCurso ||= (async () => {
      error = null; fase = 'buscando';
      try {
        const datos = await buscar();
        if (!estado().hayNueva) return estado();
        const anterior = activa()?.version;
        fase = 'descargando';
        const destino = await descargar(datos);
        fase = 'instalando'; progreso = null;
        try { await probar(join(destino, ejecutable), datos.version); }
        catch (e) { throw new Error(`La versión nueva de Claude Code no funcionó y se sigue usando la anterior: ${e.message}`); }
        await fs.writeFile(`${indice}.tmp`, JSON.stringify({ version: datos.version }));
        await fs.rename(`${indice}.tmp`, indice);
        // The previous one may still be running a task: it goes on the next update.
        for (const f of await fs.readdir(dir)) if (partes(f) && f !== datos.version && f !== anterior) await fs.rm(join(dir, f), { recursive: true, force: true }).catch(() => {});
        alActivar(datos.version);
        return estado();
      } catch (e) { error = e.message; throw e; }
      finally { fase = null; progreso = null; enCurso = null; }
    })();
    return enCurso;
  }

  return {
    activa, estado, actualizar,
    buscar: async () => { error = null; try { await buscar(); } catch (e) { error = e.message; throw e; } return estado(); },
    /** Shortly after start and once a day; a failure is kept in the state and tried again the next day. */
    iniciar({ espera = 60000, cada = DIA } = {}) {
      if (temporizador || fijado()) return;
      const vuelta = () => { actualizar().catch(() => {}); temporizador = setTimeout(vuelta, cada); temporizador.unref?.(); };
      temporizador = setTimeout(vuelta, espera); temporizador.unref?.();
    },
    detener() { clearTimeout(temporizador); temporizador = null; }
  };
}
