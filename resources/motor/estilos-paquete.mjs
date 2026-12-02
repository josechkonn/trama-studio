// Paquetes portables de estilos audiovisuales (.trama-style) en espacio de usuario (<workspace>/estilos-usuario/<id>/).
// Separa el contrato declarativo (verificado por el verificador nativo de TRAMA) de código/plantillas opcionales (containsCode).
import { existsSync, promises as fs } from 'node:fs';
import { dirname, join } from 'node:path';
import { crearZip, extraerZip, validarRutaZip } from './estilos-zip.mjs';

export const CARPETA_ESTILOS_USUARIO = 'estilos-usuario';
export const SCHEMA_VERSION_ESTILO = 1;
export const MOTORES_BASE = [
  'flujo',
  'cartoon-3d',
  'explicativo',
  'documental',
  'el-diff',
  'reel-collage',
  'tutorial-web',
  'video-propio',
  'personalizado'
];
export const FASES_ETAPA = ['idea', 'guion', 'sonido', 'video', 'entrega'];

const ID_VALIDO = /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/;
const ES_CODIGO_RE = /^(plantilla|checks|scripts)\//i;
const EXT_CODIGO_RE = /\.(js|mjs|cjs|ts|tsx|jsx|py|sh|command)$/i;

const rutaEstilos = (ws) => join(ws, CARPETA_ESTILOS_USUARIO);

export function slugEstilo(texto = '') {
  const base = String(texto)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 44);
  return base.length >= 3 ? base : `estilo-${Date.now().toString(36)}`;
}

export function esIdEstiloValido(id) {
  return typeof id === 'string' && ID_VALIDO.test(id);
}

export function detectaCodigoEnRutas(rutas = []) {
  return rutas.some((r) => ES_CODIGO_RE.test(r) || EXT_CODIGO_RE.test(r));
}

// Containers inside a stage: free-form type so a style can define its own (reglas, recursos, croquis, checklist…).
function normalizarSecciones(secciones, etapa, problemas) {
  return secciones.map((sec, i) => {
    const s = sec && typeof sec === 'object' ? sec : {};
    const nombre = String(s.nombre || '').trim().slice(0, 80);
    if (!nombre) problemas.push(`La sección #${i + 1} de la etapa "${etapa}" no tiene nombre.`);
    let archivo;
    if (s.archivo) {
      try { archivo = validarRutaZip(s.archivo); } catch { problemas.push(`La sección "${nombre || i + 1}" apunta a una ruta insegura ("${s.archivo}").`); }
    }
    return {
      nombre,
      tipo: String(s.tipo || 'nota').trim().toLowerCase().slice(0, 40) || 'nota',
      ...(archivo ? { archivo } : {}),
      ...(s.instrucciones ? { instrucciones: String(s.instrucciones).trim().slice(0, 4000) } : {}),
      ...(s.listo ? { listo: String(s.listo).trim() } : {})
    };
  });
}

/** Valida y normaliza un manifest.json de estilo portable. */
export function validarManifiestoEstilo(entrada = {}) {
  const problemas = [];
  const m = entrada && typeof entrada === 'object' ? entrada : {};

  const schemaVersion = Number(m.schemaVersion || SCHEMA_VERSION_ESTILO);
  if (schemaVersion !== SCHEMA_VERSION_ESTILO) {
    problemas.push(`Versión de esquema no soportada (${schemaVersion}); esperada ${SCHEMA_VERSION_ESTILO}.`);
  }

  const id = String(m.id || '').trim();
  if (!esIdEstiloValido(id)) {
    problemas.push('El "id" debe tener 3–60 caracteres en minúsculas, números o guiones (sin espacios ni rutas).');
  }

  const nombre = String(m.nombre || '').trim().slice(0, 80);
  if (!nombre) problemas.push('Falta el nombre del estilo ("nombre").');

  const descripcion = String(m.descripcion || '').trim().slice(0, 400);
  if (!descripcion) problemas.push('Falta la descripción del estilo ("descripcion").');

  const motorBase = String(m.motorBase || '').trim();
  if (!MOTORES_BASE.includes(motorBase)) {
    problemas.push(`Motor base inválido ("${motorBase}"). Opciones: ${MOTORES_BASE.join(', ')}.`);
  }

  const etapasEntrada = Array.isArray(m.etapas) ? m.etapas : [];
  if (!etapasEntrada.length) {
    problemas.push('El estilo debe definir al menos una etapa de producción ("etapas").');
  }
  const etapas = etapasEntrada.map((et, idx) => {
    const e = et && typeof et === 'object' ? et : {};
    const nombreEt = String(e.nombre || '').trim();
    const listo = String(e.listo || '').trim();
    const fase = String(e.fase || '').trim();
    if (!nombreEt) problemas.push(`La etapa #${idx + 1} no tiene nombre.`);
    if (!listo) problemas.push(`La etapa "${nombreEt || idx + 1}" no define patrón "listo".`);
    if (!FASES_ETAPA.includes(fase)) {
      problemas.push(`La etapa "${nombreEt || idx + 1}" tiene fase inválida ("${fase}").`);
    }
    return {
      nombre: nombreEt,
      listo,
      fase,
      ...(e.espera ? { espera: String(e.espera).trim() } : {}),
      ...(e.copiar ? { copiar: Boolean(e.copiar) } : {}),
      ...(e.muestra ? { muestra: String(e.muestra).trim() } : {}),
      ...(Array.isArray(e.secciones) && e.secciones.length ? { secciones: normalizarSecciones(e.secciones, nombreEt || idx + 1, problemas) } : {})
    };
  });

  const reglas = m.reglas && typeof m.reglas === 'object' ? {
    formatoDual: m.reglas.formatoDual !== false,
    voz: m.reglas.voz || 'opcional',
    minDuracionSeg: Number(m.reglas.minDuracionSeg) > 0 ? Number(m.reglas.minDuracionSeg) : undefined,
    maxDuracionSeg: Number(m.reglas.maxDuracionSeg) > 0 ? Number(m.reglas.maxDuracionSeg) : undefined,
    checksNativos: Array.isArray(m.reglas.checksNativos)
      ? m.reglas.checksNativos.map((c) => String(c).trim()).filter(Boolean)
      : ['audio', 'guion', 'contraste', 'formato']
  } : {
    formatoDual: true,
    voz: 'opcional',
    checksNativos: ['audio', 'guion', 'contraste', 'formato']
  };

  const manifest = {
    schemaVersion: SCHEMA_VERSION_ESTILO,
    id,
    nombre,
    descripcion,
    motorBase,
    version: String(m.version || '1.0.0').trim(),
    autor: String(m.autor || '').trim().slice(0, 80) || undefined,
    icono: String(m.icono || 'claqueta').trim(),
    containsCode: Boolean(m.containsCode),
    minRuntimeVersion: String(m.minRuntimeVersion || '1.0.0').trim(),
    etapas,
    reglas,
    creado: m.creado,
    actualizado: m.actualizado
  };

  return { valido: problemas.length === 0, problemas, manifest };
}

/** Verificador nativo de TRAMA: audita el paquete sin ejecutar código arbitrario de terceros. */
export function verificarEstiloNativo({ manifest, skillMd = '', archivos = [] } = {}) {
  const errores = [];
  const avisos = [];
  const checks = [];

  const val = validarManifiestoEstilo(manifest);
  if (!val.valido) errores.push(...val.problemas);
  checks.push({
    nombre: 'Manifiesto .trama-style',
    ok: val.valido,
    detalle: val.valido ? `${val.manifest.etapas.length} etapas · motor ${val.manifest.motorBase}` : val.problemas[0]
  });

  const md = String(skillMd || '');
  const tieneFrontmatter = /^---\s*\n[\s\S]*?\n---/.test(md);
  const tieneName = /^---\s*\n[\s\S]*?^name:\s*.+/m.test(md);
  const tieneDesc = /^---\s*\n[\s\S]*?^description:\s*.+/m.test(md);
  const okFrontmatter = tieneFrontmatter && tieneName && tieneDesc;
  if (!okFrontmatter) errores.push('SKILL.md debe incluir frontmatter YAML con "name" y "description".');
  checks.push({
    nombre: 'Frontmatter de SKILL.md',
    ok: okFrontmatter,
    detalle: okFrontmatter ? 'name y description válidos' : 'Falta frontmatter YAML (name/description)'
  });

  const tieneFormato = /##\s*Formato\b/i.test(md) && /vertical/i.test(md) && /horizontal/i.test(md);
  if (!tieneFormato) errores.push('SKILL.md debe incluir la sección "## Formato" cubriendo vertical y horizontal.');
  checks.push({
    nombre: 'Sección Formato (9:16 y 16:9)',
    ok: tieneFormato,
    detalle: tieneFormato ? 'Cubre vertical y horizontal' : 'Falta sección ## Formato con ambos formatos'
  });

  const rutas = Array.isArray(archivos) ? archivos : [];
  const faltantes = (val.manifest.etapas || []).flatMap((e) => (e.secciones || []).filter((x) => x.archivo && !rutas.includes(x.archivo)).map((x) => x.archivo));
  if (faltantes.length) errores.push(`Hay secciones que apuntan a archivos que no existen en el paquete: ${[...new Set(faltantes)].join(', ')}.`);
  checks.push({
    nombre: 'Archivos de las secciones',
    ok: !faltantes.length,
    detalle: faltantes.length ? `Faltan: ${[...new Set(faltantes)].join(', ')}` : `${rutas.length} archivos en el paquete`
  });
  if (rutas.filter((r) => r.endsWith('.md') && r !== 'SKILL.md').length === 0) {
    avisos.push('El estilo solo tiene SKILL.md: sus reglas no están distribuidas en skills ni recursos propios.');
  }

  const containsCode = Boolean(manifest?.containsCode) || detectaCodigoEnRutas(rutas);
  if (containsCode) {
    avisos.push('Este estilo incluye código o plantillas personalizadas (containsCode: true). Al importarse pedirá confirmación explícita.');
  }
  checks.push({
    nombre: 'Frontera de seguridad',
    ok: true,
    detalle: containsCode ? 'Contiene código/plantillas propias (requiere confirmación)' : '100% declarativo y seguro'
  });

  return {
    valido: errores.length === 0,
    errores,
    avisos,
    containsCode,
    checks
  };
}

async function listarArchivosRelativos(dir, base = dir) {
  const salida = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    const abs = join(dir, e.name);
    if (e.isDirectory()) {
      salida.push(...await listarArchivosRelativos(abs, base));
    } else if (e.isFile()) {
      salida.push(abs.slice(base.length + 1).replace(/\\/g, '/'));
    }
  }
  return salida.sort();
}

export async function guardarEstiloUsuario(ws, { manifest, skillMd = '', archivosExtra = [], eliminar = [], origenDir = null }) {
  const val = validarManifiestoEstilo(manifest);
  if (!val.valido) {
    throw Object.assign(new Error(val.problemas.join(' ')), { status: 400 });
  }
  const id = val.manifest.id;
  const dir = join(rutaEstilos(ws), id);
  // A Laboratorio draft folder is the whole package: publishing mirrors it (binaries, code, any structure).
  if (origenDir) {
    await fs.rm(dir, { recursive: true, force: true });
    await fs.cp(origenDir, dir, { recursive: true });
  }
  await fs.mkdir(dir, { recursive: true });

  for (const ruta of eliminar) {
    let rel;
    try { rel = validarRutaZip(ruta); } catch { continue; }
    if (rel === 'manifest.json' || rel === 'SKILL.md') continue;
    await fs.rm(join(dir, rel), { force: true });
  }

  const rutasExtra = [];
  for (const item of archivosExtra) {
    const rel = validarRutaZip(item.ruta);
    if (rel === 'manifest.json' || rel === 'SKILL.md') continue;
    const destino = join(dir, rel);
    await fs.mkdir(dirname(destino), { recursive: true });
    await fs.writeFile(destino, item.datos ?? '');
    rutasExtra.push(rel);
  }

  const ahora = new Date().toISOString();
  const existentes = await listarArchivosRelativos(dir).catch(() => []);
  const todasRutas = [...new Set([...existentes, ...rutasExtra, 'manifest.json', 'SKILL.md'])];
  const containsCode = Boolean(val.manifest.containsCode) || detectaCodigoEnRutas(todasRutas);
  const finalManifest = {
    ...val.manifest,
    containsCode,
    creado: val.manifest.creado || ahora,
    actualizado: ahora
  };

  await fs.writeFile(join(dir, 'SKILL.md'), String(skillMd || ''), 'utf8');
  await fs.writeFile(join(dir, 'manifest.json'), JSON.stringify(finalManifest, null, 2), 'utf8');

  const verificacion = verificarEstiloNativo({ manifest: finalManifest, skillMd, archivos: todasRutas });
  return { manifest: finalManifest, skillMd: String(skillMd || ''), archivos: todasRutas, verificacion };
}

export async function listarEstilosUsuario(ws) {
  const base = rutaEstilos(ws);
  let nombres = [];
  try { nombres = await fs.readdir(base); } catch { return []; }
  const lista = [];
  for (const n of nombres) {
    if (!esIdEstiloValido(n)) continue;
    try {
      const m = JSON.parse(await fs.readFile(join(base, n, 'manifest.json'), 'utf8'));
      lista.push(m);
    } catch {}
  }
  return lista.sort((a, b) => String(b.actualizado || '').localeCompare(String(a.actualizado || '')));
}

export async function leerEstiloUsuario(ws, id) {
  if (!esIdEstiloValido(id)) return null;
  const dir = join(rutaEstilos(ws), id);
  if (!existsSync(join(dir, 'manifest.json'))) return null;
  const manifest = JSON.parse(await fs.readFile(join(dir, 'manifest.json'), 'utf8'));
  const skillMd = existsSync(join(dir, 'SKILL.md')) ? await fs.readFile(join(dir, 'SKILL.md'), 'utf8') : '';
  const archivos = await listarArchivosRelativos(dir);
  const verificacion = verificarEstiloNativo({ manifest, skillMd, archivos });
  return { manifest, skillMd, archivos, verificacion };
}

export async function eliminarEstiloUsuario(ws, id) {
  if (!esIdEstiloValido(id)) return false;
  const dir = join(rutaEstilos(ws), id);
  if (!existsSync(dir)) return false;
  const papelera = join(rutaEstilos(ws), '.eliminados');
  await fs.mkdir(papelera, { recursive: true });
  await fs.rename(dir, join(papelera, `${id}-${Date.now()}`));
  return true;
}

export async function exportarEstiloZip(ws, id) {
  const estilo = await leerEstiloUsuario(ws, id);
  if (!estilo) throw Object.assign(new Error(`No existe el estilo "${id}".`), { status: 404 });
  const dir = join(rutaEstilos(ws), id);
  const entradas = [];
  for (const rel of estilo.archivos) {
    entradas.push({ ruta: rel, datos: await fs.readFile(join(dir, rel)) });
  }
  return crearZip(entradas);
}

export function inspeccionarEstiloZip(buffer) {
  const entradas = extraerZip(buffer);
  const mapa = new Map(entradas.map((e) => [e.ruta, e.datos]));
  const rawManifest = mapa.get('manifest.json');
  if (!rawManifest) throw Object.assign(new Error('El paquete .trama-style no contiene manifest.json.'), { status: 400 });

  let parsed;
  try { parsed = JSON.parse(rawManifest.toString('utf8')); } catch {
    throw Object.assign(new Error('manifest.json no es un JSON válido.'), { status: 400 });
  }

  const val = validarManifiestoEstilo(parsed);
  if (!val.valido) {
    throw Object.assign(new Error(`Manifiesto inválido: ${val.problemas.join(' ')}`), { status: 400 });
  }

  const skillMd = mapa.has('SKILL.md') ? mapa.get('SKILL.md').toString('utf8') : '';
  const archivos = entradas.map((e) => e.ruta).sort();
  const containsCode = Boolean(val.manifest.containsCode) || detectaCodigoEnRutas(archivos);
  const manifest = { ...val.manifest, containsCode };
  const verificacion = verificarEstiloNativo({ manifest, skillMd, archivos });

  return { manifest, skillMd, archivos, containsCode, verificacion, entradas };
}

export async function importarEstiloZip(ws, buffer, { aceptarCodigo = false, sobrescribir = true } = {}) {
  const info = inspeccionarEstiloZip(buffer);
  if (info.containsCode && !aceptarCodigo) {
    throw Object.assign(
      new Error('Este paquete contiene código o plantillas ejecutables (containsCode: true) y requiere confirmación explícita del usuario.'),
      { status: 403, code: 'CONTAINS_CODE_CONFIRMATION_REQUIRED' }
    );
  }
  const destino = join(rutaEstilos(ws), info.manifest.id);
  if (existsSync(destino) && !sobrescribir) {
    throw Object.assign(new Error(`Ya existe un estilo con id "${info.manifest.id}".`), { status: 409 });
  }
  if (existsSync(destino)) {
    await fs.rm(destino, { recursive: true, force: true });
  }

  const archivosExtra = info.entradas.filter((e) => e.ruta !== 'manifest.json' && e.ruta !== 'SKILL.md');
  return guardarEstiloUsuario(ws, {
    manifest: info.manifest,
    skillMd: info.skillMd,
    archivosExtra
  });
}
