// Paquetes portables de estilos audiovisuales (.trama-style) en espacio de usuario (<workspace>/estilos-usuario/<id>/).
// Separa el contrato declarativo (verificado por el verificador nativo de TRAMA) de código/plantillas opcionales (containsCode).
import { existsSync, readFileSync, promises as fs } from 'node:fs';
import { dirname, join } from 'node:path';
import { crearZip, extraerZip, validarRutaZip } from './estilos-zip.mjs';
import { resolverCapacidades, validarInterfaz } from './interfaz/capacidades.mjs';
import { validarPlanificacion } from './plan-escenas/esquema.mjs';
import { validarComposicion } from './composicion/esquema.mjs';
import { validarHerramientasEstilo } from './herramientas-estilo.mjs';
import { validarKit, presetsDeWorkspace } from './kit/catalogo.mjs';
import { leerCamposV2, validarMcps } from './estilos/contrato.mjs';

export const CARPETA_ESTILOS_USUARIO = 'estilos-usuario';
export const SCHEMA_VERSION_ESTILO = 1;
/** Version 2 adds the catalogue fields (estilos/contrato.mjs). A package keeps the version it was written with. */
export const VERSIONES_ESQUEMA = [1, 2];
export const MOTORES_BASE = [
  'flujo',
  'cartoon-3d',
  'explicativo',
  'documental',
  'el-diff',
  'reel-collage',
  'tutorial-web',
  'video-propio',
  'personalizado',
  'compositor'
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
  if (!VERSIONES_ESQUEMA.includes(schemaVersion)) {
    problemas.push(`Versión de esquema no soportada (${schemaVersion}); se admiten ${VERSIONES_ESQUEMA.join(' y ')}.`);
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
    schemaVersion: schemaVersion === 2 ? 2 : SCHEMA_VERSION_ESTILO,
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
    activo: typeof m.activo === 'boolean' ? m.activo : undefined,
    googleFlow: typeof m.googleFlow === 'boolean' ? m.googleFlow : undefined,
    creado: m.creado,
    actualizado: m.actualizado,
    ...(schemaVersion === 2 ? leerCamposV2(m, problemas) : {})
  };

  return { valido: problemas.length === 0, problemas, manifest };
}

/** Verificador nativo de TRAMA: audita el paquete sin ejecutar código arbitrario de terceros. */
/** interfaz.json of a package: parsed object, null when absent, or INTERFAZ_INVALIDA when it is not valid JSON. */
export const INTERFAZ_INVALIDA = '__invalido__';
export function parsearInterfaz(texto) {
  try { return JSON.parse(String(texto)); } catch { return INTERFAZ_INVALIDA; }
}
export function leerInterfazDeSync(dir) {
  const ruta = join(dir, 'interfaz.json');
  return existsSync(ruta) ? parsearInterfaz(readFileSync(ruta, 'utf8')) : null;
}
export async function leerInterfazDe(dir) {
  return leerInterfazDeSync(dir);
}
/** planificacion.json of a package, same contract as interfaz.json: object, null when absent, INTERFAZ_INVALIDA on parse failure. */
export function leerPlanificacionDeSync(dir) {
  const ruta = join(dir, 'planificacion.json');
  return existsSync(ruta) ? parsearInterfaz(readFileSync(ruta, 'utf8')) : null;
}

/** composicion.json of a package, same contract as interfaz.json: object, null when absent, INTERFAZ_INVALIDA on parse failure. */
export function leerComposicionDeSync(dir) {
  const ruta = join(dir, 'composicion.json');
  return existsSync(ruta) ? parsearInterfaz(readFileSync(ruta, 'utf8')) : null;
}

/** herramientas.json of a package, same contract as interfaz.json: object, null when absent, INTERFAZ_INVALIDA on parse failure. */
export function leerHerramientasDeSync(dir) {
  const ruta = join(dir, 'herramientas.json');
  return existsSync(ruta) ? parsearInterfaz(readFileSync(ruta, 'utf8')) : null;
}

/** kit.json of a package (engine tools and presets of the style), same contract as interfaz.json. */
export function leerKitDeSync(dir) {
  const ruta = join(dir, 'kit.json');
  return existsSync(ruta) ? parsearInterfaz(readFileSync(ruta, 'utf8')) : null;
}

// `estricto`: styles being built in the Laboratorio must declare their interface and ship their own planning rules;
// old and imported styles keep both files optional.
export function leerMcpsDeSync(dir) {
  const ruta = join(dir, 'mcps.json');
  return existsSync(ruta) ? parsearInterfaz(readFileSync(ruta, 'utf8')) : null;
}

export function verificarEstiloNativo({ manifest, skillMd = '', archivos = [], interfaz = null, planificacion = null, composicion = null, herramientas = null, kit = null, presetsKit = undefined, mcps = null, estricto = false } = {}) {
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

  if (estricto && (interfaz === null || interfaz === undefined)) {
    errores.push('Falta interfaz.json: el estilo debe declarar qué ve y qué elige el usuario al producir (puede ser {} si hereda todo del motor base).');
  }
  if (interfaz === null || interfaz === undefined) {
    avisos.push('El estilo no define su interfaz (interfaz.json): hereda la del motor base.');
    checks.push({ nombre: 'Interfaz del estudio', ok: true, detalle: 'Hereda la interfaz del motor base' });
  } else if (interfaz === INTERFAZ_INVALIDA) {
    errores.push('interfaz.json no es un JSON válido.');
    checks.push({ nombre: 'Interfaz del estudio', ok: false, detalle: 'interfaz.json no es un JSON válido' });
  } else {
    const vi = validarInterfaz(interfaz, { motorBase: val.manifest.motorBase || manifest?.motorBase });
    if (!vi.valido) errores.push(...vi.problemas.map((p) => `interfaz.json: ${p}`));
    checks.push({
      nombre: 'Interfaz del estudio',
      ok: vi.valido,
      detalle: vi.valido ? `Define ${Object.keys(vi.interfaz).join(', ') || 'nada'}; el resto lo hereda` : vi.problemas[0]
    });
  }

  if (estricto && (planificacion === null || planificacion === undefined)) {
    errores.push('Falta planificacion.json: cada estilo planifica sus escenas y tomas con sus propias reglas.');
  }
  if (planificacion === null || planificacion === undefined) {
    checks.push({ nombre: 'Planificación de escenas', ok: true, detalle: 'Sin planificacion.json: se planifica con los valores por defecto' });
  } else if (planificacion === INTERFAZ_INVALIDA) {
    errores.push('planificacion.json no es un JSON válido.');
    checks.push({ nombre: 'Planificación de escenas', ok: false, detalle: 'planificacion.json no es un JSON válido' });
  } else {
    const vp = validarPlanificacion(planificacion, { archivos: rutas });
    if (!vp.valido) errores.push(...vp.problemas.map((p) => `planificacion.json: ${p}`));
    // Styles that edit recorded material decide the medium of every shot and refuse stock shots (cine-director level).
    const ids = vp.valido ? vp.planificacion.propias.map((p) => `${p.id} ${p.descripcion}`.toLowerCase()) : [];
    if (estricto && vp.valido && interfaz?.paneles?.material) {
      if (!ids.some((t) => /digital/.test(t) && /c[aá]mara/.test(t))) errores.push('planificacion.json: el estilo monta material grabado y no decide si cada toma va con cámara o digital. Añade en "propias" una dimensión «medio»: cámara o escena digital con los archivos reales, y por qué.');
      if (!ids.some((t) => /otro video|gen[eé]ric|solo[- ]aqu/.test(t))) errores.push('planificacion.json: falta en "propias" una dimensión que obligue a cada toma a tener lo que no serviría para otro video (lugar, objeto o gesto propio de la historia).');
    }
    if (estricto && vp.valido && !vp.planificacion.reglas.length) {
      errores.push('planificacion.json no lista reglas propias (luz, encuadre, técnica de cine y de edición): sin ellas cada escena se planificaría de forma genérica.');
    }
    checks.push({
      nombre: 'Planificación de escenas',
      ok: vp.valido,
      detalle: vp.valido ? `${vp.planificacion.dimensiones.length + vp.planificacion.propias.length} dimensiones · ${vp.planificacion.tomas.min}–${vp.planificacion.tomas.max} tomas por escena` : vp.problemas[0]
    });
  }

  if (composicion === INTERFAZ_INVALIDA) {
    errores.push('composicion.json no es un JSON válido.');
    checks.push({ nombre: 'Composición y shaders', ok: false, detalle: 'composicion.json no es un JSON válido' });
  } else if (composicion !== null && composicion !== undefined) {
    const vc = validarComposicion(composicion, { archivos: rutas });
    if (!vc.valido) errores.push(...vc.problemas.map((p) => `composicion.json: ${p}`));
    checks.push({
      nombre: 'Composición y shaders',
      ok: vc.valido,
      detalle: vc.valido
        ? `${vc.composicion.preset ? `preset ${vc.composicion.preset} · ` : ''}${vc.composicion.shaders?.length || 0} shaders · ${vc.composicion.capas?.length || 0} capas`
        : vc.problemas[0]
    });
  }

  if (kit === INTERFAZ_INVALIDA) {
    errores.push('kit.json no es un JSON válido.');
    checks.push({ nombre: 'Kit de herramientas', ok: false, detalle: 'kit.json no es un JSON válido' });
  } else if (kit !== null && kit !== undefined) {
    const vk = validarKit(kit, presetsKit ? { presets: presetsKit } : undefined);
    if (!vk.valido) errores.push(...vk.problemas.map((p) => `kit.json: ${p}`));
    checks.push({
      nombre: 'Kit de herramientas',
      ok: vk.valido,
      detalle: vk.valido ? `${Object.keys(kit.herramientas || {}).length} herramientas configuradas` : vk.problemas[0]
    });
  }

  if (herramientas === INTERFAZ_INVALIDA) {
    errores.push('herramientas.json no es un JSON válido.');
    checks.push({ nombre: 'Herramientas del estilo', ok: false, detalle: 'herramientas.json no es un JSON válido' });
  } else if (herramientas !== null && herramientas !== undefined) {
    const vh = validarHerramientasEstilo(herramientas);
    if (!vh.valido) errores.push(...vh.problemas.map((p) => `herramientas.json: ${p}`));
    checks.push({
      nombre: 'Herramientas del estilo',
      ok: vh.valido,
      detalle: vh.valido ? `${vh.herramientas.activas.length} herramientas activas` : vh.problemas[0]
    });
  }

  if (mcps !== null && mcps !== undefined) {
    const vm = mcps === INTERFAZ_INVALIDA ? { valido: false, problemas: ['no es un JSON válido.'], mcps: [] } : validarMcps(mcps);
    if (!vm.valido) errores.push(...vm.problemas.map((p) => `mcps.json: ${p}`));
    checks.push({ nombre: 'Servidores MCP', ok: vm.valido, detalle: vm.valido ? `${vm.mcps.length} declarados` : vm.problemas[0] });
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
  // Re-publishing keeps the style's current activation unless the manifest sets it.
  const previo = await fs.readFile(join(dir, 'manifest.json'), 'utf8').then(JSON.parse).catch(() => null);
  if (val.manifest.activo === undefined && typeof previo?.activo === 'boolean') val.manifest.activo = previo.activo;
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

  const verificacion = verificarEstiloNativo({ manifest: finalManifest, skillMd, archivos: todasRutas, interfaz: await leerInterfazDe(dir), planificacion: leerPlanificacionDeSync(dir), composicion: leerComposicionDeSync(dir), herramientas: leerHerramientasDeSync(dir), kit: leerKitDeSync(dir), mcps: leerMcpsDeSync(dir) });
  return { manifest: finalManifest, skillMd: String(skillMd || ''), archivos: todasRutas, verificacion };
}

const capacidadesDe = (motorBase, interfaz) => resolverCapacidades({ motorBase, interfaz: interfaz === INTERFAZ_INVALIDA ? null : interfaz });

export async function listarEstilosUsuario(ws) {
  const base = rutaEstilos(ws);
  let nombres = [];
  try { nombres = await fs.readdir(base); } catch { return []; }
  const lista = [];
  for (const n of nombres) {
    if (!esIdEstiloValido(n)) continue;
    try {
      const m = JSON.parse(await fs.readFile(join(base, n, 'manifest.json'), 'utf8'));
      const interfaz = await leerInterfazDe(join(base, n));
      lista.push({ ...m, activo: m.activo !== false, capacidades: capacidadesDe(m.motorBase, interfaz) });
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
  const leida = await leerInterfazDe(dir);
  const planCruda = leerPlanificacionDeSync(dir);
  const compCruda = leerComposicionDeSync(dir);
  const herrCruda = leerHerramientasDeSync(dir);
  const kitCrudo = leerKitDeSync(dir);
  const presetsKit = kitCrudo && kitCrudo !== INTERFAZ_INVALIDA ? await presetsDeWorkspace(ws) : undefined;
  const verificacion = verificarEstiloNativo({ manifest, skillMd, archivos, interfaz: leida, planificacion: planCruda, composicion: compCruda, herramientas: herrCruda, kit: kitCrudo, presetsKit, mcps: leerMcpsDeSync(dir) });
  const interfaz = leida === INTERFAZ_INVALIDA ? null : leida;
  const planificacion = planCruda && planCruda !== INTERFAZ_INVALIDA ? validarPlanificacion(planCruda, { archivos }).planificacion : null;
  const composicion = compCruda && compCruda !== INTERFAZ_INVALIDA ? validarComposicion(compCruda, { archivos }).composicion : null;
  const herramientas = herrCruda && herrCruda !== INTERFAZ_INVALIDA ? validarHerramientasEstilo(herrCruda).herramientas : null;
  // An invalid kit.json is reported by `verificacion` and ignored at runtime: the style keeps today's behaviour.
  const kit = kitCrudo && kitCrudo !== INTERFAZ_INVALIDA && validarKit(kitCrudo, { presets: presetsKit }).valido ? kitCrudo : null;
  return { manifest, skillMd, archivos, verificacion, interfaz, capacidades: capacidadesDe(manifest.motorBase, interfaz), planificacion, composicion, herramientas, kit };
}

/** Activates/deactivates a saved style: rewrites only `activo` and `actualizado` in manifest.json. */
export async function cambiarActivoEstilo(ws, id, activo) {
  const archivo = join(rutaEstilos(ws), String(id));
  if (!esIdEstiloValido(id) || !existsSync(join(archivo, 'manifest.json'))) {
    throw Object.assign(new Error('Estilo no encontrado.'), { status: 404 });
  }
  const manifest = { ...JSON.parse(await fs.readFile(join(archivo, 'manifest.json'), 'utf8')), activo: Boolean(activo), actualizado: new Date().toISOString() };
  await fs.writeFile(join(archivo, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  return manifest;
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
