// Hidrata composicion.json resolviendo archivos .frag de shaders y heredando la composición base del estilo.
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { CARPETA_ESTILOS_USUARIO } from '../estilos-paquete.mjs';
import { resolverComposicion, validarComposicion } from './esquema.mjs';

function leerArchivoSeguro(baseDir, archivoRel) {
  if (!baseDir || typeof archivoRel !== 'string' || !archivoRel.trim()) return null;
  if (isAbsolute(archivoRel)) return null;
  const root = resolve(baseDir);
  const abs = resolve(root, archivoRel);
  const rel = relative(root, abs);
  if (!rel || rel.startsWith('..') || isAbsolute(rel) || rel.split(sep).includes('..')) {
    return null;
  }
  if (!existsSync(abs)) return null;
  try {
    return readFileSync(abs, 'utf8');
  } catch {
    return null;
  }
}

function hidratarShader(shader, baseDirs) {
  if (!shader || typeof shader !== 'object') return shader;
  if (shader.codigo || !shader.archivo) return shader;
  for (const dir of baseDirs) {
    const code = leerArchivoSeguro(dir, shader.archivo);
    if (typeof code === 'string' && code.trim()) {
      return { ...shader, codigo: code };
    }
  }
  return shader;
}

/**
 * Resuelve shader.archivo (.frag) -> shader.codigo de forma segura dentro de baseDir(s).
 */
export function hidratarComposicion(composicion, { baseDir = '', extraDirs = [] } = {}) {
  if (!composicion || typeof composicion !== 'object') return composicion;
  const dirs = [baseDir, ...extraDirs].filter((d) => typeof d === 'string' && d.trim());
  if (!dirs.length) return composicion;

  const copia = JSON.parse(JSON.stringify(composicion));
  if (Array.isArray(copia.shaders)) {
    copia.shaders = copia.shaders.map((s) => hidratarShader(s, dirs));
  }
  if (Array.isArray(copia.capas)) {
    copia.capas = copia.capas.map((c) => {
      if (!c?.contenido || typeof c.contenido !== 'object') return c;
      if (c.contenido.shader) {
        c.contenido.shader = hidratarShader(c.contenido.shader, dirs);
      }
      if (Array.isArray(c.contenido.shaders)) {
        c.contenido.shaders = c.contenido.shaders.map((s) => hidratarShader(s, dirs));
      }
      return c;
    });
  }
  return copia;
}

/**
 * Carga composicion.json de un estilo de usuario (si existe), la fusiona con override y la hidrata.
 */
export async function cargarComposicionEstilo({ workspace = '', estiloId = '', override = null, projectDir = '' } = {}) {
  const estiloDir = workspace && estiloId ? join(resolve(workspace), CARPETA_ESTILOS_USUARIO, String(estiloId)) : '';
  let base = null;

  if (estiloDir) {
    const rutaComp = join(estiloDir, 'composicion.json');
    if (existsSync(rutaComp)) {
      try {
        const cruda = JSON.parse(readFileSync(rutaComp, 'utf8'));
        const val = validarComposicion(cruda);
        if (val.valido) base = val.composicion;
      } catch {}
    }
  }

  if (!base && !override) return null;
  const fusionada = base && override
    ? resolverComposicion(base, override)
    : (override ? validarComposicion(override).composicion : base);

  return hidratarComposicion(fusionada, {
    baseDir: estiloDir || projectDir,
    extraDirs: estiloDir && projectDir ? [projectDir] : []
  });
}
