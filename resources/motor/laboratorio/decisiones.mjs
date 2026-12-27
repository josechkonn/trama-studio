// Decisiones del Laboratorio: lo que el creador y la IA acordaron después de analizar métricas y demos
// («la voz de Bity no va más en ganchos», «personaje con gorra roja»…). Cada decisión es una nota .md en
// `memoria-vault/Decisiones/`, enlazada con [[wikilinks]] a su ámbito, así aparece en el grafo de Memoria 3D y
// se inyecta en el prompt de los próximos videos (ver construirContextoMemoriaCompacto en memoria-vault.mjs).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { CUENTA_PRINCIPAL, cuentaEnContexto } from '../creador/cuentas.mjs';

export const CARPETA_DECISIONES = 'Decisiones';

export const AMBITOS = {
  voz: 'Voz y locución',
  guion: 'Guion y gancho',
  visual: 'Diseño visual',
  personaje: 'Personaje',
  edicion: 'Edición y ritmo',
  audio: 'Música y sonido',
  formato: 'Formato y duración',
  publicacion: 'Publicación',
  estilo: 'Aprendizajes de estilos'
};

const normal = (s = '') => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const slug = (s, fb = 'decision') => normal(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || fb;
const unaLinea = (s = '') => String(s ?? '').replace(/\s+/g, ' ').trim();
const yaml = (v) => JSON.stringify(unaLinea(v));

export function ambitoValido(a) {
  const k = slug(a, 'guion');
  return AMBITOS[k] ? k : 'guion';
}

// Decisions belong to the TikTok account in use (voice, character, hooks…); what was learned about building styles
// ('estilo') is about the engine, so every account shares it in the main vault.
const dirDecisiones = (workspaceRoot, ambito = '') => {
  const cuenta = ambito === 'estilo' ? CUENTA_PRINCIPAL : cuentaEnContexto() || CUENTA_PRINCIPAL;
  return join(workspaceRoot, cuenta === CUENTA_PRINCIPAL ? 'memoria-vault' : `memoria-vault-${cuenta}`, CARPETA_DECISIONES);
};

function escribir(ruta, texto) {
  const tmp = `${ruta}.tmp.${process.pid}.${Date.now()}`;
  writeFileSync(tmp, texto, 'utf8');
  renameSync(tmp, ruta);
}

function leerFrontmatter(texto) {
  const m = String(texto).match(/^---\n([\s\S]*?)\n---/);
  const fm = {};
  if (!m) return fm;
  for (const linea of m[1].split('\n')) {
    const i = linea.indexOf(':');
    if (i < 1) continue;
    const k = linea.slice(0, i).trim();
    let v = linea.slice(i + 1).trim();
    try { v = JSON.parse(v); } catch {}
    fm[k] = v;
  }
  return fm;
}

function seccion(texto, titulo) {
  const m = String(texto).match(new RegExp(`## ${titulo}\\n([\\s\\S]*?)(?=\\n## |$)`));
  return m ? m[1].trim() : '';
}

/** Nota hub de cada ámbito: agrupa sus decisiones en el grafo. Se reescribe siempre (no la edita el usuario). */
function escribirHub(workspaceRoot, ambito) {
  const dir = dirDecisiones(workspaceRoot, ambito);
  const propias = listarDecisiones(workspaceRoot).filter((d) => d.ambito === ambito);
  const md = [
    '---',
    'tipo: hub-decisiones',
    `titulo: ${yaml(`Decisiones · ${AMBITOS[ambito]}`)}`,
    `ambito: ${ambito}`,
    `tags: ["decisiones","${ambito}"]`,
    '---',
    '',
    `# Decisiones · ${AMBITOS[ambito]}`,
    '',
    '## Resumen',
    `Lo que se decidió en el Laboratorio sobre ${AMBITOS[ambito].toLowerCase()}. Conecta con [[_INDICE]].`,
    '',
    '## Decisiones',
    ...(propias.length ? propias.map((d) => `- [[${d.archivo.replace(/\.md$/, '')}]] — ${d.estado === 'vigente' ? 'vigente' : 'retirada'}`) : ['- (todavía ninguna)']),
    ''
  ].join('\n');
  escribir(join(dir, `ambito-${ambito}.md`), md);
}

/**
 * Guarda (o actualiza, si se pasa `archivo`) una decisión. Devuelve la decisión leída del disco.
 * @param {{titulo:string, regla:string, porque?:string, ambito?:string, estilos?:string[], evidencia?:string[],
 *          demos?:{titulo:string, ruta?:string}[], conversacion?:string, archivo?:string}} d
 */
export function guardarDecision(workspaceRoot, d = {}) {
  if (!workspaceRoot) throw new Error('Falta la carpeta de trabajo.');
  const titulo = unaLinea(d.titulo);
  const regla = unaLinea(d.regla);
  if (!titulo || !regla) throw new Error('Una decisión necesita título y regla.');
  const ambito = ambitoValido(d.ambito);
  const dir = dirDecisiones(workspaceRoot, ambito);
  mkdirSync(dir, { recursive: true });
  let archivo = d.archivo && /^[a-z0-9-]+\.md$/.test(d.archivo) ? d.archivo : `${slug(titulo)}.md`;
  if (!d.archivo) for (let n = 2; existsSync(join(dir, archivo)); n++) archivo = `${slug(titulo)}-${n}.md`;
  const previa = existsSync(join(dir, archivo)) ? leerFrontmatter(readFileSync(join(dir, archivo), 'utf8')) : {};
  const estilos = (Array.isArray(d.estilos) ? d.estilos : []).map(unaLinea).filter(Boolean).slice(0, 8);
  const evidencia = (Array.isArray(d.evidencia) ? d.evidencia : []).map(unaLinea).filter(Boolean).slice(0, 8);
  const demos = (Array.isArray(d.demos) ? d.demos : []).filter((x) => x?.titulo).slice(0, 8);
  const hoy = new Date().toISOString().slice(0, 10);
  const md = [
    '---',
    'tipo: decision',
    `titulo: ${yaml(titulo)}`,
    `ambito: ${ambito}`,
    `estado: ${d.estado === 'retirada' ? 'retirada' : 'vigente'}`,
    `estilos: ${JSON.stringify(estilos)}`,
    `fecha: ${previa.fecha || hoy}`,
    `actualizado: ${hoy}`,
    ...(d.conversacion ? [`conversacion: ${yaml(d.conversacion)}`] : previa.conversacion ? [`conversacion: ${yaml(previa.conversacion)}`] : []),
    'origen: laboratorio',
    `tags: ${JSON.stringify(['decision', ambito, ...estilos.map((e) => slug(e))])}`,
    '---',
    '',
    `# ${titulo}`,
    '',
    '## Regla',
    regla,
    '',
    '## Resumen',
    unaLinea(d.porque) || regla,
    '',
    ...(evidencia.length ? ['## Evidencia', ...evidencia.map((e) => `- ${e}`), ''] : []),
    ...(demos.length ? ['## Demos del vault', ...demos.map((x) => `- ${unaLinea(x.titulo)}${x.ruta ? ` — \`${x.ruta}\`` : ''}`), ''] : []),
    '## Conexiones',
    `- [[ambito-${ambito}]]`,
    ...estilos.map((e) => `- Estilo: #${slug(e)}`),
    ''
  ].join('\n');
  escribir(join(dir, archivo), md);
  escribirHub(workspaceRoot, ambito);
  return listarDecisiones(workspaceRoot).find((x) => x.archivo === archivo);
}

/** Todas las decisiones (sin los hubs), las vigentes primero y luego las más recientes. */
export function listarDecisiones(workspaceRoot) {
  if (!workspaceRoot) return [];
  const propia = dirDecisiones(workspaceRoot);
  const compartida = dirDecisiones(workspaceRoot, 'estilo');
  const archivos = [...new Set([propia, compartida])].filter((dir) => existsSync(dir))
    .flatMap((dir) => readdirSync(dir).map((nombre) => ({ dir, nombre })));
  const salida = [];
  for (const { dir, nombre } of archivos) {
    if (!nombre.endsWith('.md') || nombre.startsWith('ambito-')) continue;
    try {
      const texto = readFileSync(join(dir, nombre), 'utf8');
      const fm = leerFrontmatter(texto);
      if (fm.tipo !== 'decision') continue;
      if (dir !== propia && ambitoValido(fm.ambito) !== 'estilo') continue;
      salida.push({
        archivo: nombre,
        ruta: `${CARPETA_DECISIONES}/${nombre}`,
        titulo: fm.titulo || nombre,
        ambito: ambitoValido(fm.ambito),
        estado: fm.estado === 'retirada' ? 'retirada' : 'vigente',
        estilos: Array.isArray(fm.estilos) ? fm.estilos : [],
        fecha: fm.fecha || '',
        actualizado: fm.actualizado || fm.fecha || '',
        conversacion: fm.conversacion || '',
        regla: seccion(texto, 'Regla'),
        porque: seccion(texto, 'Resumen')
      });
    } catch {}
  }
  return salida.sort((a, b) => (a.estado === b.estado ? 0 : a.estado === 'vigente' ? -1 : 1) || b.actualizado.localeCompare(a.actualizado));
}

export function cambiarEstadoDecision(workspaceRoot, archivo, estado) {
  const d = listarDecisiones(workspaceRoot).find((x) => x.archivo === archivo);
  if (!d) throw new Error('Esa decisión ya no existe.');
  const ruta = join(dirDecisiones(workspaceRoot, d.ambito), archivo);
  const texto = readFileSync(ruta, 'utf8').replace(/^estado: .*$/m, `estado: ${estado === 'retirada' ? 'retirada' : 'vigente'}`);
  escribir(ruta, texto);
  escribirHub(workspaceRoot, d.ambito);
  return listarDecisiones(workspaceRoot).find((x) => x.archivo === archivo);
}

/**
 * Bloque para el prompt de producción: las reglas vigentes que aplican al estilo que se va a producir
 * (las que no nombran estilo valen para todos). Corto a propósito: son órdenes, no contexto.
 */
export function bloqueDecisionesParaPrompt(workspaceRoot, estilo = '', maxChars = 1600) {
  const e = normal(estilo);
  const vigentes = listarDecisiones(workspaceRoot).filter((d) => d.estado === 'vigente'
    && (!d.estilos.length || !e || d.estilos.some((x) => { const n = normal(x); return n === e || e.includes(n) || n.includes(e); })));
  if (!vigentes.length) return '';
  const lineas = [
    '### Decisiones del creador (Laboratorio) — OBLIGATORIAS',
    'El creador las tomó tras analizar sus métricas y escuchar/ver demos. Respétalas salvo que en este video pida lo contrario:'
  ];
  for (const d of vigentes) lineas.push(`- [${AMBITOS[d.ambito]}${d.fecha ? ` · desde ${d.fecha}` : ''}] ${d.regla}`);
  let texto = lineas.join('\n');
  if (texto.length > maxChars) texto = `${texto.slice(0, maxChars - 20).trimEnd()}\n…(más decisiones)`;
  return texto;
}
