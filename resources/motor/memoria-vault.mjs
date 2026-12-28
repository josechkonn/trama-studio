/**
 * TRAMA Studio — Bóveda Universal de Memoria en Markdown (.md) + Grafo Obsidian + Agujero Negro 3D
 *
 * Comparte conocimiento entre TODOS los videos de TRAMA Studio (clásicos, Motion Flujo,
 * Cartoon 3D, Tutorial Web, Estilos Propios, Estilo Libre y TikTok propio), no solo Modo Creador.
 *
 * Inspirado en dos arquitecturas estudiadas:
 *   1. Obsidian 1.14.5 (vía craft-anything): bóveda .md real con YAML frontmatter, [[wikilinks]],
 *      backlinks con contexto, enlaces sin resolver y Grafo Local configurable (1–3 saltos,
 *      forelinks, backlinks, interlinks, fuerzas de repulsión/centro/distancia).
 *   2. williamwasen/second-brain-black-hole (MIT): mapa 3D con agujero negro de Schwarzschild
 *      donde cada .md es una estrella agrupada por sector galáctico y cada encabezado ## / ###
 *      orbita como una «idea orb» alrededor de su nota.
 *
 * Optimización de tokens:
 *   En lugar de inyectar guiones completos o JSONs pesados (15 000–40 000 tokens) al prompt,
 *   resume y consulta solo las notas .md más relevantes (~250–450 tokens), ahorrando >90% de tokens.
 */

import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import {
  extraerEntidades,
  extraerTemasNormalizados,
  leerGrafoMemoria,
  resumenGrafoPublico,
  sincronizarGrafoMemoria
} from './creador/grafo-memoria.mjs';
import { leerConfigCreador, leerCuentaPropia } from './creador/config.mjs';
import {
  CUENTA_PRINCIPAL,
  conCuentaCreador,
  cuentaCreadorActual,
  cuentaEnContexto,
  filtroProyectosDeCuenta
} from './creador/cuentas.mjs';
import { bloqueDecisionesParaPrompt } from './laboratorio/decisiones.mjs';

const CARPETAS_BASE = [
  'Videos TRAMA',
  'TikTok Propio',
  'Decisiones',
  'Entidades',
  'Temas',
  'Formulas',
  'Referencias',
  'Notas'
];

// Coordenadas galácticas de los hasta 6 sectores del Agujero Negro (compatibles con second-brain-black-hole)
const SLOTS_GALACTICOS = [
  { center: [-0.86, -0.04, -0.23], spread: [0.21, 0.22, 0.20], density: 850 },
  { center: [0.76, 0.47, 0.02], spread: [0.20, 0.20, 0.16], density: 740 },
  { center: [0.06, 0.18, 0.12], spread: [0.26, 0.23, 0.24], density: 1350 },
  { center: [-0.44, -0.63, 0.04], spread: [0.25, 0.25, 0.18], density: 1030 },
  { center: [0.72, -0.39, -0.20], spread: [0.26, 0.22, 0.21], density: 920 },
  { center: [-0.50, 0.63, -0.17], spread: [0.18, 0.16, 0.15], density: 460 }
];

const ORDEN_SECTORES = [
  'Videos TRAMA',
  'TikTok Propio',
  'Decisiones',
  'Entidades',
  'Temas',
  'Formulas',
  'Referencias',
  'Notas'
];

const MARCADOR_NOTAS_CREADOR = '## Notas del Creador';

function normalizarTexto(s = '') {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function slugArchivoMd(texto = '', fallback = 'nota') {
  const base = normalizarTexto(texto)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base || fallback;
}

export function estimarTokens(texto = '') {
  const s = String(texto || '');
  if (!s) return 0;
  return Math.max(1, Math.ceil(s.length / 4));
}

function guardarAtomico(ruta, contenido) {
  mkdirSync(dirname(ruta), { recursive: true });
  const tmp = `${ruta}.tmp.${process.pid}.${Date.now()}`;
  writeFileSync(tmp, contenido, 'utf8');
  copyFileSync(tmp, ruta);
  rmSync(tmp, { force: true });
}

function escaparYaml(v = '') {
  const s = String(v ?? '').replace(/\r?\n/g, ' ').trim();
  if (!s) return '""';
  if (/[:#[\]{}&*!|>'"%@`,?]/.test(s) || /^\s|\s$/.test(s)) {
    return JSON.stringify(s);
  }
  return s;
}

/** Vault of the TikTok account in use. The first account keeps `memoria-vault`; the others have a sibling folder. */
export function rutaBovedaMemoria(workspaceRoot) {
  const cuenta = cuentaEnContexto() || CUENTA_PRINCIPAL;
  return join(workspaceRoot, cuenta === CUENTA_PRINCIPAL ? 'memoria-vault' : `memoria-vault-${cuenta}`);
}

function asegurarRutaEnBoveda(vaultRoot, relPath) {
  const limpia = String(relPath || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .trim();
  if (!limpia || limpia.includes('..') || limpia.includes('\0')) {
    throw new Error('Ruta de nota inválida o fuera de la bóveda de memoria.');
  }
  const conExt = limpia.endsWith('.md') ? limpia : `${limpia}.md`;
  const absRoot = resolve(vaultRoot);
  const absTarget = resolve(absRoot, conExt);
  if (absTarget !== absRoot && !absTarget.startsWith(absRoot + sep)) {
    throw new Error('Acceso denegado: la ruta sale de memoria-vault.');
  }
  return { absPath: absTarget, relPath: relative(absRoot, absTarget).replace(/\\/g, '/') };
}

/**
 * Parsea YAML frontmatter ligero, encabezados (# / ## / ###), #tags y [[wikilinks]]
 * siguiendo la semántica de Obsidian 1.14.5 y second-brain-black-hole.
 */
export function parsearMarkdownNota(contenido = '', relPath = '') {
  const raw = String(contenido || '').replace(/\r\n/g, '\n');
  const frontmatter = {};
  let cuerpo = raw;

  const fmMatch = raw.match(/^---\n([\s\S]*?)\n---\n?/);
  if (fmMatch) {
    cuerpo = raw.slice(fmMatch[0].length);
    for (const line of fmMatch[1].split('\n')) {
      const m = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
      if (!m) continue;
      const key = m[1].trim();
      let val = m[2].trim();
      if (!val) {
        frontmatter[key] = '';
        continue;
      }
      if (val.startsWith('[') && val.endsWith(']')) {
        try {
          frontmatter[key] = JSON.parse(val);
          continue;
        } catch {
          frontmatter[key] = val
            .slice(1, -1)
            .split(',')
            .map((x) => x.trim().replace(/^["']|["']$/g, ''))
            .filter(Boolean);
          continue;
        }
      }
      if (val === 'true') frontmatter[key] = true;
      else if (val === 'false') frontmatter[key] = false;
      else if (/^-?\d+(\.\d+)?$/.test(val)) frontmatter[key] = Number(val);
      else if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        try {
          frontmatter[key] = JSON.parse(val);
        } catch {
          frontmatter[key] = val.slice(1, -1);
        }
      } else {
        frontmatter[key] = val;
      }
    }
  }

  // Ignorar bloques de código cercados al extraer encabezados, tags y wikilinks
  const sinCodigo = cuerpo.replace(/```[\s\S]*?```/g, (m) => m.replace(/[^\n]/g, ' '));
  const lineas = sinCodigo.split('\n');

  let titulo = String(frontmatter.titulo || frontmatter.title || '').trim();
  const ideas = [];
  const tagsSet = new Set();

  if (Array.isArray(frontmatter.tags)) {
    for (const t of frontmatter.tags) {
      const limpio = String(t || '').replace(/^#/, '').trim();
      if (limpio) tagsSet.add(limpio);
    }
  }

  for (const linea of lineas) {
    const h1 = linea.match(/^#\s+(.+)$/);
    if (h1 && !titulo) {
      titulo = h1[1].trim();
      continue;
    }
    const h23 = linea.match(/^#{2,3}\s+(.+)$/);
    if (h23) {
      const h = h23[1]
        .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
        .replace(/\[\[([^\]]+)\]\]/g, '$1')
        .replace(/[*_`]/g, '')
        .trim();
      if (h && h.toLowerCase() !== 'conexiones' && h.toLowerCase() !== 'notas del creador' && ideas.length < 12) {
        ideas.push(h.slice(0, 72));
      }
    }
    // Tags inline #tema-ia (evitar colores hex #ff00aa y anclas de URL)
    for (const tm of linea.matchAll(/(?:^|[\s(])#([a-zA-ZáéíóúñÁÉÍÓÚÑ][a-zA-Z0-9áéíóúñÁÉÍÓÚÑ_/-]{1,36})/g)) {
      tagsSet.add(tm[1]);
    }
  }

  if (!titulo) {
    titulo = basename(relPath || 'Nota', '.md').replace(/[-_]+/g, ' ').trim() || 'Nota';
  }

  // Extraer [[wikilinks]] con contexto de línea para backlinks estilo Obsidian
  const wikilinks = [];
  const rawLineas = cuerpo.split('\n');
  let enCodigo = false;
  for (let i = 0; i < rawLineas.length; i++) {
    const l = rawLineas[i];
    if (/^\s*```/.test(l)) {
      enCodigo = !enCodigo;
      continue;
    }
    if (enCodigo) continue;
    for (const m of l.matchAll(/\[\[([^\]]+)\]\]/g)) {
      const inner = m[1].trim();
      if (!inner) continue;
      const [targetPart, aliasPart] = inner.split('|');
      const [targetSinAncla, heading] = targetPart.split('#');
      const target = targetSinAncla.trim();
      if (!target) continue;
      wikilinks.push({
        raw: inner,
        target,
        alias: (aliasPart || '').trim() || null,
        heading: (heading || '').trim() || null,
        linea: i + 1,
        contexto: l.trim().slice(0, 140)
      });
    }
  }

  // Extraer resumen corto (primer párrafo real bajo ## Resumen o primer párrafo del cuerpo)
  let resumen = String(frontmatter.resumen || '').trim();
  if (!resumen) {
    const resSec = cuerpo.match(/##\s+Resumen\s*\n+([^\n#][^\n]*(?:\n[^\n#][^\n]*){0,2})/i);
    const bloque = resSec ? resSec[1] : (cuerpo.replace(/^#.*$/gm, '').trim().split(/\n\n+/)[0] || '');
    resumen = bloque
      .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
      .replace(/\[\[([^\]]+)\]\]/g, '$1')
      .replace(/[*_`>-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 220);
  }

  return {
    frontmatter,
    titulo,
    resumen,
    ideas,
    tags: [...tagsSet],
    wikilinks,
    tokens: estimarTokens(raw),
    caracteres: raw.length
  };
}

function leerProyectosTramaDetallados(workspaceRoot) {
  const mapa = new Map();
  const archivoProyectos = join(workspaceRoot, 'trama-proyectos.json');
  if (existsSync(archivoProyectos)) {
    try {
      const raw = JSON.parse(readFileSync(archivoProyectos, 'utf8'));
      const lista = Array.isArray(raw) ? raw : (Array.isArray(raw?.proyectos) ? raw.proyectos : []);
      for (const p of lista) {
        if (p?.id) mapa.set(String(p.id), p);
      }
    } catch {}
  }
  return mapa;
}

function extraerNotasUsuarioPreservadas(absPath) {
  if (!existsSync(absPath)) return { editadoManualmente: false, notasCreador: '' };
  try {
    const prev = readFileSync(absPath, 'utf8');
    if (/^editado_manualmente:\s*true\s*$/m.test(prev)) {
      return { editadoManualmente: true, notasCreador: '' };
    }
    const idx = prev.indexOf(MARCADOR_NOTAS_CREADOR);
    if (idx >= 0) {
      const resto = prev.slice(idx + MARCADOR_NOTAS_CREADOR.length).trim();
      return { editadoManualmente: false, notasCreador: resto };
    }
  } catch {}
  return { editadoManualmente: false, notasCreador: '' };
}

function escribirNotaAutoSiCorresponde(absPath, contenidoBase) {
  const { editadoManualmente, notasCreador } = extraerNotasUsuarioPreservadas(absPath);
  if (editadoManualmente) return { escrita: false, preservada: true };
  const final = notasCreador
    ? `${contenidoBase.trimEnd()}\n\n${MARCADOR_NOTAS_CREADOR}\n\n${notasCreador}\n`
    : `${contenidoBase.trimEnd()}\n`;
  if (existsSync(absPath)) {
    try {
      if (readFileSync(absPath, 'utf8') === final) return { escrita: false, preservada: false };
    } catch {}
  }
  guardarAtomico(absPath, final);
  return { escrita: true, preservada: false };
}

/** Ending (`-xxxxxx.md`) of the note of a TRAMA project; see nombreArchivoVideo. */
function sufijoNotaProyecto(proyectoId) {
  const id = String(proyectoId).startsWith('proj_') ? String(proyectoId) : `proj_${proyectoId}`;
  return `-${createHash('sha1').update(`vid:trama:${id.replace(/[^a-zA-Z0-9_-]/g, '')}`).digest('hex').slice(0, 6)}.md`.slice(-9);
}

function nombreArchivoVideo(nodo) {
  const hashCorto = createHash('sha1').update(String(nodo.id || nodo.etiqueta)).digest('hex').slice(0, 6);
  const slug = slugArchivoMd(nodo.etiqueta || 'video', 'video').slice(0, 52);
  return `${slug}-${hashCorto}.md`;
}

function nombreArchivoHub(etiqueta, fallback = 'hub') {
  return `${slugArchivoMd(etiqueta, fallback)}.md`;
}

/**
 * Sincroniza el grafo de memoria + TODOS los proyectos de TRAMA Studio + cuenta propia TikTok
 * en archivos Markdown reales (.md) dentro de `<workspaceRoot>/memoria-vault/`.
 */
export function sincronizarBovedaMarkdown(opciones) {
  return conCuentaCreador(cuentaCreadorActual(opciones.appSupportDir), () => sincronizarBovedaDeCuenta(opciones));
}

function sincronizarBovedaDeCuenta({ workspaceRoot, appSupportDir }) {
  if (!workspaceRoot) throw new Error('Falta workspaceRoot para sincronizar la bóveda de memoria.');
  const vaultRoot = rutaBovedaMemoria(workspaceRoot);
  for (const c of CARPETAS_BASE) mkdirSync(join(vaultRoot, c), { recursive: true });

  // 1. Sincronizar grafo base (TikTok + trama-proyectos.json + research-projects/*)
  let grafo;
  let syncStats = { importadosTikTok: 0, importadosTrama: 0 };
  if (appSupportDir) {
    const syncRes = sincronizarGrafoMemoria({ appSupportDir, workspaceRoot });
    grafo = syncRes.grafo;
    syncStats = {
      importadosTikTok: syncRes.importadosTikTok || 0,
      importadosTrama: syncRes.importadosTrama || 0
    };
  } else {
    grafo = { nodos: [], aristas: [], actualizadoEn: new Date().toISOString() };
  }

  const proyectosDetallados = leerProyectosTramaDetallados(workspaceRoot);
  const cuentaPropia = appSupportDir ? leerCuentaPropia(appSupportDir) : null;
  const cfgCreador = appSupportDir ? leerConfigCreador(appSupportDir) : null;
  const mapaTikTok = new Map();
  for (const v of cuentaPropia?.videos || []) {
    const k = normalizarTexto(v.titulo || v.descripcion || '').slice(0, 60);
    if (k) mapaTikTok.set(k, v);
  }

  const nodosPorId = new Map(grafo.nodos.map((n) => [n.id, n]));
  const videos = grafo.nodos
    .filter((n) => n.tipo === 'video')
    .sort((a, b) => new Date(b.meta?.fecha || b.actualizadoEn || 0).getTime() - new Date(a.meta?.fecha || a.actualizadoEn || 0).getTime());

  // Mapear cada nodo a su ruta relativa en la bóveda para generar [[wikilinks]] exactos
  const rutaDeNodo = new Map();
  const gradoNodo = new Map();
  for (const a of grafo.aristas) {
    gradoNodo.set(a.origen, (gradoNodo.get(a.origen) || 0) + 1);
    gradoNodo.set(a.destino, (gradoNodo.get(a.destino) || 0) + 1);
  }

  for (const v of videos) {
    const carpeta = v.meta?.origen === 'tiktok' ? 'TikTok Propio' : 'Videos TRAMA';
    rutaDeNodo.set(v.id, `${carpeta}/${nombreArchivoVideo(v)}`);
  }

  const entidades = grafo.nodos
    .filter((n) => n.tipo === 'entidad')
    .sort((a, b) => (gradoNodo.get(b.id) || 0) - (gradoNodo.get(a.id) || 0));
  for (const e of entidades) {
    rutaDeNodo.set(e.id, `Entidades/${nombreArchivoHub(e.etiqueta, 'entidad')}`);
  }

  // Temas: priorizar todos los temas conectados (hasta 80 más relevantes para que el grafo sea súper claro)
  const temas = grafo.nodos
    .filter((n) => n.tipo === 'tema')
    .sort((a, b) => (gradoNodo.get(b.id) || 0) - (gradoNodo.get(a.id) || 0))
    .slice(0, 80);
  const temasIncluidos = new Set(temas.map((t) => t.id));
  for (const t of temas) {
    rutaDeNodo.set(t.id, `Temas/${nombreArchivoHub(t.etiqueta, 'tema')}`);
  }

  const formulas = grafo.nodos
    .filter((n) => n.tipo === 'formula')
    .sort((a, b) => (gradoNodo.get(b.id) || 0) - (gradoNodo.get(a.id) || 0));
  for (const f of formulas) {
    rutaDeNodo.set(f.id, `Formulas/${nombreArchivoHub(f.etiqueta, 'formula')}`);
  }

  const referencias = grafo.nodos
    .filter((n) => n.tipo === 'referencia')
    .sort((a, b) => (gradoNodo.get(b.id) || 0) - (gradoNodo.get(a.id) || 0));
  for (const r of referencias) {
    const hash = createHash('sha1').update(String(r.meta?.url || r.etiqueta)).digest('hex').slice(0, 8);
    rutaDeNodo.set(r.id, `Referencias/ref-${hash}.md`);
  }

  // Índice rápido de aristas por origen y destino
  const salientesDe = new Map();
  const entrantesDe = new Map();
  for (const a of grafo.aristas) {
    if (a.relacion === 'COOCURRE_CON') continue;
    if (!salientesDe.has(a.origen)) salientesDe.set(a.origen, []);
    salientesDe.get(a.origen).push(a);
    if (!entrantesDe.has(a.destino)) entrantesDe.set(a.destino, []);
    entrantesDe.get(a.destino).push(a);
  }

  const linkA = (nodoId, alias) => {
    const r = rutaDeNodo.get(nodoId);
    if (!r) return null;
    const sinExt = r.replace(/\.md$/, '');
    return alias ? `[[${sinExt}|${alias}]]` : `[[${sinExt}]]`;
  };

  let escritas = 0;
  let preservadas = 0;
  let bytesCrudosEstimados = 0;

  // Calcular tamaño crudo de trama-proyectos.json + cuenta-propia.json para métrica real de ahorro de tokens
  try {
    const pPath = join(workspaceRoot, 'trama-proyectos.json');
    if (existsSync(pPath)) bytesCrudosEstimados += statSync(pPath).size;
  } catch {}
  if (cuentaPropia) {
    bytesCrudosEstimados += Buffer.byteLength(JSON.stringify(cuentaPropia), 'utf8');
  }

  // 2. Generar .md para cada video (TRAMA Studio todos los estilos + TikTok Propio)
  for (const v of videos) {
    const rel = rutaDeNodo.get(v.id);
    if (!rel) continue;
    const abs = join(vaultRoot, rel);
    const esTikTok = v.meta?.origen === 'tiktok';
    const projId = v.meta?.proyectoId || '';
    const proj = projId ? proyectosDetallados.get(projId) : null;
    const tkData = esTikTok ? mapaTikTok.get(normalizarTexto(v.etiqueta).slice(0, 60)) : null;

    const fechaIso = v.meta?.fecha || v.actualizadoEn || new Date().toISOString();
    const fechaCorta = String(fechaIso).slice(0, 10);
    const estilo = proj?.estilo || v.meta?.estiloVisual || (esTikTok ? 'tiktok-publicado' : 'explicativo-3d');
    const formato = proj?.formato || 'vertical';
    const duracion = v.meta?.duracionSeg || proj?.duracionSegundos || tkData?.duracionSeg || null;
    const vistas = v.meta?.vistas ?? tkData?.vistas ?? null;
    const ratio = v.meta?.ratioVsMediana ?? tkData?.ratioVsMediana ?? null;
    const formula = v.meta?.formula || null;
    const gancho = v.meta?.gancho || null;

    const aristasVid = salientesDe.get(v.id) || [];
    const linksEntidades = aristasVid
      .filter((a) => a.relacion === 'MENCIONA_ENTIDAD' && rutaDeNodo.has(a.destino))
      .map((a) => linkA(a.destino, nodosPorId.get(a.destino)?.etiqueta));
    const linksTemas = aristasVid
      .filter((a) => a.relacion === 'TRATA_TEMA' && temasIncluidos.has(a.destino))
      .map((a) => linkA(a.destino, nodosPorId.get(a.destino)?.etiqueta));
    const linksFormula = aristasVid
      .filter((a) => a.relacion === 'USA_FORMULA' && rutaDeNodo.has(a.destino))
      .map((a) => linkA(a.destino, nodosPorId.get(a.destino)?.etiqueta));
    const linksRefs = aristasVid
      .filter((a) => a.relacion === 'INSPIRADO_EN' && rutaDeNodo.has(a.destino))
      .map((a) => linkA(a.destino, nodosPorId.get(a.destino)?.etiqueta?.slice(0, 48)));

    // Enlaces cruzados a hasta 3 videos hermanos que compartan entidades o ≥2 temas
    const temasPropios = new Set(v.meta?.temas || []);
    const entsPropias = new Set((v.meta?.entidades || []).map((e) => e.toLowerCase()));
    const relacionados = [];
    for (const otro of videos) {
      if (otro.id === v.id) continue;
      let score = 0;
      for (const e of otro.meta?.entidades || []) {
        if (entsPropias.has(e.toLowerCase())) score += 2;
      }
      for (const t of otro.meta?.temas || []) {
        if (temasPropios.has(t)) score += 1;
      }
      if (score >= 2) relacionados.push({ otro, score });
    }
    relacionados.sort((a, b) => b.score - a.score);
    const linksRelacionados = relacionados
      .slice(0, 3)
      .map(({ otro }) => linkA(otro.id, otro.etiqueta));

    const escenas = Array.isArray(proj?.guionData?.escenas) ? proj.guionData.escenas : [];
    const primeraLocucion = String(escenas[0]?.locucion || '').replace(/\s+/g, ' ').trim();
    const resumenIdea = String(
      proj?.ideaData?.angulo ||
      proj?.ideaData?.resumen ||
      primeraLocucion ||
      tkData?.descripcion ||
      `Video de ${esTikTok ? 'TikTok propio' : `TRAMA Studio (${estilo})`} sobre ${(v.meta?.temas || []).slice(0, 4).join(', ') || v.etiqueta}.`
    ).slice(0, 260);

    const tags = Array.from(new Set([
      esTikTok ? 'tiktok-propio' : 'video-trama',
      slugArchivoMd(estilo, 'video'),
      ...(formula ? [slugArchivoMd(formula)] : []),
      ...(v.meta?.temas || []).slice(0, 4).map((t) => slugArchivoMd(t))
    ].filter(Boolean)));

    const lineas = [
      '---',
      `id: ${escaparYaml(v.id)}`,
      `tipo: ${esTikTok ? 'tiktok' : 'video'}`,
      `titulo: ${escaparYaml(v.etiqueta)}`,
      `origen: ${escaparYaml(v.meta?.origen || 'trama')}`,
      `estilo: ${escaparYaml(estilo)}`,
      `formato: ${escaparYaml(formato)}`,
      `fecha: ${escaparYaml(fechaCorta)}`,
      ...(projId ? [`proyecto_id: ${escaparYaml(projId)}`] : []),
      ...(formula ? [`formula: ${escaparYaml(formula)}`] : []),
      ...(gancho ? [`gancho: ${escaparYaml(gancho)}`] : []),
      ...(duracion ? [`duracion_seg: ${Math.round(Number(duracion))}`] : []),
      ...(vistas !== null ? [`vistas: ${Math.round(Number(vistas))}`] : []),
      ...(ratio !== null ? [`ratio_vs_mediana: ${Number(ratio).toFixed(2)}`] : []),
      ...(v.meta?.url ? [`url: ${escaparYaml(v.meta.url)}`] : []),
      `tags: ${JSON.stringify(tags)}`,
      'generado_por: trama-studio',
      '---',
      '',
      `# ${v.etiqueta}`,
      '',
      '## Resumen',
      resumenIdea,
      ''
    ];

    // Metadatos narrativos y escenas (cada ## / ### genera una Idea Orb en el Agujero Negro!)
    lineas.push('## Estructura Narrativa');
    lineas.push(`- **Origen:** ${esTikTok ? 'TikTok Propio' : `TRAMA Studio · ${estilo} (${formato})`}`);
    if (formula) lineas.push(`- **Fórmula:** ${linksFormula[0] || formula}`);
    if (gancho) lineas.push(`- **Gancho (0–3 s):** \`${gancho}\``);
    if (duracion) lineas.push(`- **Duración:** ${Math.round(Number(duracion))} s`);
    if (vistas !== null) lineas.push(`- **Rendimiento:** ${Number(vistas).toLocaleString('es')} vistas${ratio ? ` (${Number(ratio).toFixed(1)}× mediana)` : ''}`);
    if (v.meta?.url) lineas.push(`- **Enlace:** ${v.meta.url}`);
    lineas.push('');

    if (escenas.length > 0) {
      lineas.push('## Escenas Clave');
      for (const esc of escenas.slice(0, 6)) {
        const nomEsc = String(esc.nombre || `Escena ${esc.numero || ''}`).trim();
        const locCorta = String(esc.locucion || '').replace(/\s+/g, ' ').trim().slice(0, 120);
        lineas.push(`### ${nomEsc}`);
        if (locCorta) lineas.push(`${locCorta}${String(esc.locucion || '').length > 120 ? '…' : ''}`);
      }
      lineas.push('');
    } else if (v.meta?.entidades?.length || v.meta?.temas?.length) {
      lineas.push('## Conceptos Clave');
      if (v.meta?.entidades?.length) lineas.push(`### Entidades: ${v.meta.entidades.slice(0, 4).join(', ')}`);
      if (v.meta?.temas?.length) lineas.push(`### Temas: ${v.meta.temas.slice(0, 5).join(', ')}`);
      lineas.push('');
    }

    lineas.push('## Conexiones');
    if (linksEntidades.length) lineas.push(`- **Entidades:** ${linksEntidades.join(' · ')}`);
    if (linksTemas.length) lineas.push(`- **Temas:** ${linksTemas.join(' · ')}`);
    if (linksFormula.length) lineas.push(`- **Fórmula:** ${linksFormula.join(' · ')}`);
    if (linksRefs.length) lineas.push(`- **Inspirado en:** ${linksRefs.join(' · ')}`);
    if (linksRelacionados.length) lineas.push(`- **Videos relacionados:** ${linksRelacionados.join(' · ')}`);
    if (!linksEntidades.length && !linksTemas.length && !linksFormula.length) {
      lineas.push('- Conectado a [[_INDICE|Índice Maestro de TRAMA]]');
    }

    const r = escribirNotaAutoSiCorresponde(abs, lineas.join('\n'));
    if (r.escrita) escritas++;
    if (r.preservada) preservadas++;
  }

  // 3. Generar .md hubs para Entidades, Temas, Fórmulas y Referencias
  const escribirHub = (nodo, tipoLabel, carpeta) => {
    const rel = rutaDeNodo.get(nodo.id);
    if (!rel) return;
    const abs = join(vaultRoot, rel);
    const entrantes = (entrantesDe.get(nodo.id) || [])
      .map((a) => nodosPorId.get(a.origen))
      .filter((n) => n && rutaDeNodo.has(n.id));

    const linksVideos = entrantes.map((v) => `- ${linkA(v.id, v.etiqueta)} (${v.meta?.origen === 'tiktok' ? 'TikTok' : (v.meta?.estiloVisual || 'TRAMA')}${v.meta?.fecha ? ` · ${String(v.meta.fecha).slice(0, 10)}` : ''})`);

    // Co-ocurrencia directa con otros temas/entidades de los mismos videos
    const coEntidades = new Map();
    for (const v of entrantes) {
      for (const a of salientesDe.get(v.id) || []) {
        if (a.destino === nodo.id || !rutaDeNodo.has(a.destino)) continue;
        const dest = nodosPorId.get(a.destino);
        if (!dest || dest.tipo === 'gancho') continue;
        coEntidades.set(dest.id, (coEntidades.get(dest.id) || 0) + 1);
      }
    }
    const topCo = [...coEntidades.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([id]) => linkA(id, nodosPorId.get(id)?.etiqueta))
      .filter(Boolean);

    const lineas = [
      '---',
      `id: ${escaparYaml(nodo.id)}`,
      `tipo: ${escaparYaml(nodo.tipo)}`,
      `titulo: ${escaparYaml(nodo.etiqueta)}`,
      `carpeta: ${escaparYaml(carpeta)}`,
      `menciones: ${entrantes.length}`,
      ...(nodo.meta?.url ? [`url: ${escaparYaml(nodo.meta.url)}`] : []),
      `tags: ${JSON.stringify([nodo.tipo, slugArchivoMd(nodo.etiqueta)])}`,
      'generado_por: trama-studio',
      '---',
      '',
      `# ${nodo.etiqueta}`,
      '',
      '## Resumen',
      `${tipoLabel} presente en **${entrantes.length} video(s)** de la memoria compartida de TRAMA Studio.`,
      ...(nodo.meta?.url ? ['', `URL de referencia: ${nodo.meta.url}`] : []),
      '',
      `## Videos que cubren ${nodo.etiqueta}`,
      ...(linksVideos.length ? linksVideos : ['- Sin videos vinculados todavía.']),
      ''
    ];
    if (topCo.length) {
      lineas.push('## Conexiones');
      lineas.push(`- **Co-ocurre con:** ${topCo.join(' · ')}`);
    }
    const r = escribirNotaAutoSiCorresponde(abs, lineas.join('\n'));
    if (r.escrita) escritas++;
    if (r.preservada) preservadas++;
  };

  for (const e of entidades) escribirHub(e, 'Entidad / herramienta', 'Entidades');
  for (const t of temas) escribirHub(t, 'Tema del grafo', 'Temas');
  for (const f of formulas) escribirHub(f, 'Fórmula narrativa', 'Formulas');
  for (const r of referencias) escribirHub(r, 'Referencia viral analizada', 'Referencias');

  // 4. Generar _INDICE.md (MOC central / núcleo del Agujero Negro)
  const resumenGrafo = appSupportDir ? resumenGrafoPublico(appSupportDir, { nicho: cfgCreador?.nicho || null }) : null;
  const topVideosLinks = videos.slice(0, 8).map((v) => `- ${linkA(v.id, v.etiqueta)}`).filter(Boolean);
  const topEntsLinks = entidades.slice(0, 10).map((e) => linkA(e.id, e.etiqueta)).filter(Boolean);
  const topTemasLinks = temas.slice(0, 12).map((t) => linkA(t.id, t.etiqueta)).filter(Boolean);
  const topFormulasLinks = formulas.slice(0, 8).map((f) => linkA(f.id, f.etiqueta)).filter(Boolean);
  const virgenes = resumenGrafo?.territoriosVirgenes || [];

  const indiceMd = [
    '---',
    'id: moc:indice',
    'tipo: indice',
    'titulo: Índice Maestro · Cerebro TRAMA',
    `fecha: ${escaparYaml(new Date().toISOString().slice(0, 10))}`,
    'tags: ["indice", "trama-studio", "segundo-cerebro"]',
    'generado_por: trama-studio',
    '---',
    '',
    '# Índice Maestro · Cerebro TRAMA',
    '',
    '## Resumen',
    `Bóveda universal de memoria en Markdown compartida por **todos los videos de TRAMA Studio** (${videos.length} videos, ${entidades.length} entidades, ${temas.length} temas, ${formulas.length} fórmulas y ${referencias.length} referencias virales).`,
    '',
    '## Últimos Videos Memorizados',
    ...(topVideosLinks.length ? topVideosLinks : ['- Aún no hay videos sincronizados.']),
    '',
    '## Entidades Principales',
    topEntsLinks.length ? topEntsLinks.join(' · ') : '- Ninguna todavía.',
    '',
    '## Temas Activos',
    topTemasLinks.length ? topTemasLinks.join(' · ') : '- Ninguno todavía.',
    '',
    '## Fórmulas Narrativas',
    topFormulasLinks.length ? topFormulasLinks.join(' · ') : '- Ninguna todavía.',
    ...(virgenes.length ? ['', '## Territorios Vírgenes (0 videos)', virgenes.map((v) => `- ${v}`).join('\n')] : [])
  ].join('\n');

  const rIdx = escribirNotaAutoSiCorresponde(join(vaultRoot, '_INDICE.md'), indiceMd);
  if (rIdx.escrita) escritas++;

  return {
    vaultRoot,
    escritas,
    preservadas,
    bytesCrudosEstimados,
    ...syncStats,
    actualizadoEn: new Date().toISOString()
  };
}

function recorrerArchivosMd(dir, rootDir, salida = []) {
  if (!existsSync(dir)) return salida;
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith('.')) continue;
    const abs = join(dir, ent.name);
    if (ent.isDirectory()) {
      recorrerArchivosMd(abs, rootDir, salida);
    } else if (ent.isFile() && extname(ent.name).toLowerCase() === '.md') {
      salida.push({ abs, rel: relative(rootDir, abs).replace(/\\/g, '/') });
    }
  }
  return salida;
}

function construirRegionesGalacticas(grupos) {
  const counts = new Map();
  for (const g of grupos) counts.set(g, (counts.get(g) || 0) + 1);
  const rankOf = (name) => {
    const idx = ORDEN_SECTORES.indexOf(name);
    return idx < 0 ? 99 : idx;
  };
  const ranked = [...counts.keys()].sort((a, b) => {
    const ra = rankOf(a);
    const rb = rankOf(b);
    if (ra !== rb) return ra - rb;
    return (counts.get(b) || 0) - (counts.get(a) || 0) || a.localeCompare(b, 'es');
  });
  const keepGroups = ranked.length > 6 ? ranked.slice(0, 5) : ranked;
  const regionOf = (g) => (keepGroups.includes(g) ? g : 'Otros');
  const regionNames = ranked.length > 6 ? [...keepGroups, 'Otros'] : keepGroups;
  const regions = Object.fromEntries(
    regionNames.map((name, i) => [name, structuredClone(SLOTS_GALACTICOS[i % SLOTS_GALACTICOS.length])])
  );
  return { regions, regionOf };
}

/**
 * Escanea TODOS los archivos .md en `memoria-vault/`, resuelve [[wikilinks]] + backlinks
 * estilo Obsidian, construye el árbol de carpetas para la sidebar y el formato exacto
 * para el Agujero Negro 3D (`second-brain-black-hole`).
 */
/** Número de notas .md de la bóveda, sin leerlas ni construir el mapa (para el contador del menú). */
export function contarNotasBoveda({ workspaceRoot } = {}) {
  if (!workspaceRoot) return 0;
  const vaultRoot = rutaBovedaMemoria(workspaceRoot);
  return recorrerArchivosMd(vaultRoot, vaultRoot).length;
}

export function construirMapaBoveda({ workspaceRoot, clusterMode = 'folders', bytesCrudosEstimados = 0 } = {}) {
  const vaultRoot = rutaBovedaMemoria(workspaceRoot);
  if (!existsSync(vaultRoot)) {
    return {
      vaultRoot,
      totalNotas: 0,
      totalEnlaces: 0,
      totalTokensBoveda: 0,
      tokensCrudosEstimados: 0,
      ahorroTokensPct: 0,
      carpetas: [],
      notas: [],
      aristas: [],
      blackHoleGraph: { owner: 'TRAMA Studio · Bóveda', method: clusterMode, nodes: [], edges: [], regions: {} }
    };
  }

  const archivos = recorrerArchivosMd(vaultRoot, vaultRoot).sort((a, b) => a.rel.localeCompare(b.rel, 'es'));

  // Estimar tamaño crudo de proyectos reales si no se pasó
  let crudosBytes = bytesCrudosEstimados;
  if (!crudosBytes) {
    try {
      const pPath = join(workspaceRoot, 'trama-proyectos.json');
      if (existsSync(pPath)) crudosBytes += statSync(pPath).size;
    } catch {}
  }

  const notas = [];
  const porRutaSinExt = new Map();
  const porBaseLower = new Map();

  for (const { abs, rel } of archivos) {
    let raw = '';
    let st = null;
    try {
      raw = readFileSync(abs, 'utf8');
      st = statSync(abs);
    } catch {
      continue;
    }
    const parsed = parsearMarkdownNota(raw, rel);
    const partes = rel.split('/');
    const carpeta = partes.length > 1 ? partes[0] : 'Raíz';
    const sinExt = rel.replace(/\.md$/i, '');
    const base = basename(sinExt);
    const modifiedSec = Math.floor((st?.mtimeMs || Date.now()) / 1000);
    const fechaStr = String(parsed.frontmatter.fecha || new Date(modifiedSec * 1000).toISOString().slice(0, 10));

    const nota = {
      path: rel,
      sinExt,
      carpeta,
      titulo: parsed.titulo,
      tipo: String(parsed.frontmatter.tipo || (carpeta === 'Videos TRAMA' ? 'video' : carpeta === 'TikTok Propio' ? 'tiktok' : carpeta === 'Notas' ? 'nota' : 'hub')),
      origen: String(parsed.frontmatter.origen || (carpeta === 'Notas' ? 'manual' : 'trama')),
      estilo: String(parsed.frontmatter.estilo || ''),
      formula: String(parsed.frontmatter.formula || ''),
      gancho: String(parsed.frontmatter.gancho || ''),
      vistas: Number.isFinite(Number(parsed.frontmatter.vistas)) ? Number(parsed.frontmatter.vistas) : null,
      resumen: parsed.resumen,
      ideas: parsed.ideas,
      tags: parsed.tags,
      tokens: parsed.tokens,
      caracteres: parsed.caracteres,
      updated: fechaStr,
      modified: modifiedSec,
      editadoManualmente: Boolean(parsed.frontmatter.editado_manualmente),
      wikilinks: parsed.wikilinks,
      forelinks: [],
      backlinks: [],
      unresolvedLinks: [],
      grado: 0
    };

    const idx = notas.length;
    notas.push(nota);
    porRutaSinExt.set(sinExt.toLowerCase(), idx);
    const baseKey = base.toLowerCase();
    if (!porBaseLower.has(baseKey)) porBaseLower.set(baseKey, idx);
    const slugTitle = slugArchivoMd(parsed.titulo, '').toLowerCase();
    if (slugTitle && !porBaseLower.has(slugTitle)) porBaseLower.set(slugTitle, idx);
  }

  const resolverDestino = (targetRaw) => {
    const t = String(targetRaw || '').replace(/\\/g, '/').replace(/\.md$/i, '').trim();
    if (!t) return -1;
    const low = t.toLowerCase();
    if (porRutaSinExt.has(low)) return porRutaSinExt.get(low);
    const baseLow = basename(low);
    if (porBaseLower.has(baseLow)) return porBaseLower.get(baseLow);
    const sl = slugArchivoMd(baseLow, '');
    if (sl && porBaseLower.has(sl)) return porBaseLower.get(sl);
    return -1;
  };

  // Resolver todos los [[wikilinks]] en aristas dirigidas (forelinks/backlinks) y grafo no dirigido
  const aristasDirigidas = [];
  const aristasUnicas = [];
  const paresVistos = new Set();

  for (let i = 0; i < notas.length; i++) {
    const origen = notas[i];
    const salientesVistos = new Set();
    for (const wl of origen.wikilinks) {
      const j = resolverDestino(wl.target);
      if (j < 0 || j === i) {
        if (j < 0 && !origen.unresolvedLinks.includes(wl.target)) {
          origen.unresolvedLinks.push(wl.target);
        }
        continue;
      }
      const destino = notas[j];
      if (!salientesVistos.has(destino.path)) {
        salientesVistos.add(destino.path);
        origen.forelinks.push({
          path: destino.path,
          titulo: destino.titulo,
          carpeta: destino.carpeta,
          tipo: destino.tipo,
          alias: wl.alias
        });
        aristasDirigidas.push({ origen: origen.path, destino: destino.path });
      }
      destino.backlinks.push({
        path: origen.path,
        titulo: origen.titulo,
        carpeta: origen.carpeta,
        tipo: origen.tipo,
        linea: wl.linea,
        contexto: wl.contexto
      });
      const a = Math.min(i, j);
      const b = Math.max(i, j);
      const clave = `${a}:${b}`;
      if (!paresVistos.has(clave)) {
        paresVistos.add(clave);
        aristasUnicas.push([a, b]);
      }
    }
  }

  for (const [a, b] of aristasUnicas) {
    notas[a].grado++;
    notas[b].grado++;
  }

  // Agrupar notas por carpeta para la sidebar estilo Obsidian
  const mapCarpetas = new Map();
  for (const n of notas) {
    if (!mapCarpetas.has(n.carpeta)) mapCarpetas.set(n.carpeta, []);
    mapCarpetas.get(n.carpeta).push({
      path: n.path,
      titulo: n.titulo,
      carpeta: n.carpeta,
      tipo: n.tipo,
      origen: n.origen,
      estilo: n.estilo,
      tokens: n.tokens,
      grado: n.grado,
      forelinksCount: n.forelinks.length,
      backlinksCount: n.backlinks.length,
      updated: n.updated,
      vistas: n.vistas,
      editadoManualmente: n.editadoManualmente
    });
  }

  const rankCarpeta = (c) => {
    if (c === 'Raíz') return -1;
    const i = ORDEN_SECTORES.indexOf(c);
    return i < 0 ? 50 : i;
  };
  const carpetas = [...mapCarpetas.entries()]
    .sort((a, b) => rankCarpeta(a[0]) - rankCarpeta(b[0]) || a[0].localeCompare(b[0], 'es'))
    .map(([nombre, items]) => ({
      nombre,
      total: items.length,
      notas: items.sort((a, b) => b.grado - a.grado || b.updated.localeCompare(a.updated) || a.titulo.localeCompare(b.titulo, 'es'))
    }));

  // Construir grafo 3D para second-brain-black-hole
  const grupoDeNota = (n) => {
    if (clusterMode === 'tags') return n.tags[0] || 'Sin etiqueta';
    return n.carpeta === 'Raíz' ? 'Videos TRAMA' : n.carpeta;
  };
  const grupos = notas.map(grupoDeNota);
  const { regions, regionOf } = construirRegionesGalacticas(grupos);

  const bhNodes = notas.map((n, idx) => ({
    title: n.titulo,
    path: n.path,
    category: grupos[idx],
    region: regionOf(grupos[idx]),
    tipo: n.tipo,
    origen: n.origen,
    estilo: n.estilo,
    degree: n.grado,
    tokens: n.tokens,
    ideas: n.ideas,
    tags: n.tags,
    resumen: n.resumen,
    updated: n.updated,
    modified: n.modified,
    vistas: n.vistas,
    forelinksCount: n.forelinks.length,
    backlinksCount: n.backlinks.length
  }));

  const totalTokensBoveda = notas.reduce((acc, n) => acc + n.tokens, 0);
  const tokensCrudosEstimados = Math.max(totalTokensBoveda, Math.ceil(crudosBytes / 4));
  // Al inyectar contexto por prompt solo enviamos ~350 tokens en vez de toda la historia JSON
  const tokensPromedioPrompt = Math.min(420, Math.max(120, totalTokensBoveda));
  const ahorroTokensPct = tokensCrudosEstimados > 0
    ? Math.max(0, Math.min(99, Math.round((1 - tokensPromedioPrompt / tokensCrudosEstimados) * 100)))
    : 0;

  return {
    vaultRoot,
    totalNotas: notas.length,
    totalEnlaces: aristasUnicas.length,
    totalTokensBoveda,
    tokensCrudosEstimados,
    tokensPromedioPrompt,
    ahorroTokensPct,
    carpetas,
    notas: notas.map(({ wikilinks: _wl, ...rest }) => rest),
    aristas: aristasDirigidas,
    blackHoleGraph: {
      owner: 'TRAMA Studio · Bóveda',
      method: clusterMode,
      nodes: bhNodes,
      edges: aristasUnicas,
      regions
    }
  };
}

/**
 * Grafo Local fiel a Obsidian 1.14.5 (extraído vía craft-anything de obsidian.asar):
 *   - profundidad (`localJumps`: 1..3)
 *   - incluirSalientes (`localForelinks`: true)
 *   - incluirEntrantes (`localBacklinks`: true)
 *   - incluirInterconexiones (`localInterlinks`: false)
 *   - incluirTags (`showTags`: false)
 *   - ocultarSinResolver (`hideUnresolved`: false)
 */
export function obtenerGrafoLocal(
  mapa,
  notaPath,
  {
    profundidad = 1,
    incluirSalientes = true,
    incluirEntrantes = true,
    incluirInterconexiones = false,
    incluirTags = false,
    ocultarSinResolver = false
  } = {}
) {
  const maxHops = Math.max(1, Math.min(3, Number(profundidad) || 1));
  const porPath = new Map((mapa?.notas || []).map((n) => [n.path, n]));
  const centro = porPath.get(notaPath);
  if (!centro) return { centro: null, nodos: [], aristas: [] };

  const distancias = new Map([[centro.path, 0]]);
  const cola = [centro.path];

  while (cola.length) {
    const actualPath = cola.shift();
    const d = distancias.get(actualPath);
    if (d >= maxHops) continue;
    const actual = porPath.get(actualPath);
    if (!actual) continue;

    const vecinos = [];
    if (incluirSalientes) {
      for (const fl of actual.forelinks || []) vecinos.push(fl.path);
    }
    if (incluirEntrantes) {
      for (const bl of actual.backlinks || []) vecinos.push(bl.path);
    }
    for (const vp of vecinos) {
      if (!porPath.has(vp) || distancias.has(vp)) continue;
      distancias.set(vp, d + 1);
      cola.push(vp);
    }
  }

  const nodos = [];
  const idsPresentes = new Set();

  for (const [p, dist] of distancias.entries()) {
    const n = porPath.get(p);
    if (!n) continue;
    idsPresentes.add(p);
    nodos.push({
      id: n.path,
      path: n.path,
      titulo: n.titulo,
      carpeta: n.carpeta,
      tipo: n.tipo,
      grado: n.grado,
      tokens: n.tokens,
      distancia: dist,
      esCentro: p === centro.path,
      sinResolver: false,
      esTag: false,
      updated: n.updated
    });
  }

  // Aristas entre nodos presentes
  const aristas = [];
  const aristasVistas = new Set();
  for (const a of mapa.aristas || []) {
    if (!idsPresentes.has(a.origen) || !idsPresentes.has(a.destino)) continue;
    const dO = distancias.get(a.origen);
    const dD = distancias.get(a.destino);
    // Si interlinks está desactivado, solo incluir aristas que acerquen/conecten niveles (como Obsidian localInterlinks=false)
    if (!incluirInterconexiones && dO === dD && dO > 0) continue;
    if (!incluirSalientes && a.origen === centro.path) continue;
    if (!incluirEntrantes && a.destino === centro.path) continue;
    const k = `${a.origen}->${a.destino}`;
    if (aristasVistas.has(k)) continue;
    aristasVistas.add(k);
    aristas.push({ origen: a.origen, destino: a.destino, dirigida: true });
  }

  // Enlaces sin resolver (estilo Obsidian hideUnresolved=false)
  if (!ocultarSinResolver) {
    for (const u of centro.unresolvedLinks || []) {
      const uid = `unresolved:${u}`;
      if (idsPresentes.has(uid)) continue;
      idsPresentes.add(uid);
      nodos.push({
        id: uid,
        path: null,
        titulo: u,
        carpeta: 'Sin resolver',
        tipo: 'unresolved',
        grado: 1,
        tokens: 0,
        distancia: 1,
        esCentro: false,
        sinResolver: true,
        esTag: false
      });
      aristas.push({ origen: centro.path, destino: uid, dirigida: true });
    }
  }

  // Nodos de #tags (estilo Obsidian showTags=true)
  if (incluirTags) {
    for (const [p] of distancias.entries()) {
      const n = porPath.get(p);
      if (!n) continue;
      for (const tg of (n.tags || []).slice(0, 5)) {
        const tid = `tag:#${tg}`;
        if (!idsPresentes.has(tid)) {
          idsPresentes.add(tid);
          nodos.push({
            id: tid,
            path: null,
            titulo: `#${tg}`,
            carpeta: 'Tags',
            tipo: 'tag',
            grado: 1,
            tokens: 0,
            distancia: (distancias.get(p) || 0) + 1,
            esCentro: false,
            sinResolver: false,
            esTag: true
          });
        }
        const k = `${p}->${tid}`;
        if (!aristasVistas.has(k)) {
          aristasVistas.add(k);
          aristas.push({ origen: p, destino: tid, dirigida: false });
        }
      }
    }
  }

  return { centro: centro.path, nodos, aristas };
}

export function leerNotaMarkdown(workspaceRoot, relPath) {
  const vaultRoot = rutaBovedaMemoria(workspaceRoot);
  const { absPath, relPath: normalizada } = asegurarRutaEnBoveda(vaultRoot, relPath);
  if (!existsSync(absPath)) {
    throw new Error(`No existe la nota «${normalizada}» en la bóveda de memoria.`);
  }
  const contenido = readFileSync(absPath, 'utf8');
  const parsed = parsearMarkdownNota(contenido, normalizada);
  const mapa = construirMapaBoveda({ workspaceRoot });
  const meta = mapa.notas.find((n) => n.path === normalizada) || null;
  return {
    path: normalizada,
    absPath,
    contenido,
    titulo: parsed.titulo,
    frontmatter: parsed.frontmatter,
    ideas: parsed.ideas,
    tags: parsed.tags,
    tokens: parsed.tokens,
    caracteres: parsed.caracteres,
    forelinks: meta?.forelinks || [],
    backlinks: meta?.backlinks || [],
    unresolvedLinks: meta?.unresolvedLinks || [],
    grado: meta?.grado || 0
  };
}

export function guardarNotaMarkdown(workspaceRoot, relPath, contenido, { marcarManual = true } = {}) {
  const vaultRoot = rutaBovedaMemoria(workspaceRoot);
  const { absPath, relPath: normalizada } = asegurarRutaEnBoveda(vaultRoot, relPath);
  let texto = String(contenido ?? '');
  if (marcarManual && /^---\n[\s\S]*?\n---/.test(texto) && !/^editado_manualmente:/m.test(texto)) {
    texto = texto.replace(/^---\n/, '---\neditado_manualmente: true\n');
  }
  guardarAtomico(absPath, texto);
  return leerNotaMarkdown(workspaceRoot, normalizada);
}

export function crearNotaMarkdown(workspaceRoot, { carpeta = 'Notas', titulo, contenido = '', tags = [], enlaces = [] } = {}) {
  const cleanTitle = String(titulo || '').trim();
  if (!cleanTitle) throw new Error('Indica un título para la nueva nota .md.');
  const carpetaLimpia = String(carpeta || 'Notas').replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ _-]/g, '').trim() || 'Notas';
  const slug = slugArchivoMd(cleanTitle, 'nota');
  const vaultRoot = rutaBovedaMemoria(workspaceRoot);

  let candidato = `${carpetaLimpia}/${slug}.md`;
  let n = 2;
  while (existsSync(join(vaultRoot, candidato))) {
    candidato = `${carpetaLimpia}/${slug}-${n++}.md`;
  }

  const { absPath, relPath } = asegurarRutaEnBoveda(vaultRoot, candidato);
  const listaTags = Array.isArray(tags)
    ? tags.map((t) => String(t).replace(/^#/, '').trim()).filter(Boolean)
    : String(tags || '').split(',').map((t) => t.replace(/^#/, '').trim()).filter(Boolean);
  const listaEnlaces = Array.isArray(enlaces) ? enlaces.filter(Boolean) : [];

  const md = [
    '---',
    `tipo: ${carpetaLimpia === 'Notas' ? 'nota' : 'custom'}`,
    `titulo: ${escaparYaml(cleanTitle)}`,
    'origen: manual',
    `fecha: ${new Date().toISOString().slice(0, 10)}`,
    'editado_manualmente: true',
    `tags: ${JSON.stringify(listaTags.length ? listaTags : ['nota-creador'])}`,
    '---',
    '',
    `# ${cleanTitle}`,
    '',
    '## Resumen',
    contenido.trim() || 'Escribe aquí ideas, aprendizajes, reglas de estilo o notas conectadas con [[_INDICE]].',
    '',
    ...(listaEnlaces.length ? ['## Conexiones', ...listaEnlaces.map((e) => `- [[${String(e).replace(/\.md$/i, '')}]]`), ''] : [])
  ].join('\n');

  guardarAtomico(absPath, md);
  return leerNotaMarkdown(workspaceRoot, relPath);
}

export function eliminarNotaMarkdown(workspaceRoot, relPath) {
  const vaultRoot = rutaBovedaMemoria(workspaceRoot);
  const { absPath, relPath: normalizada } = asegurarRutaEnBoveda(vaultRoot, relPath);
  if (!existsSync(absPath)) return { eliminado: false, path: normalizada };
  rmSync(absPath, { force: true });
  return { eliminado: true, path: normalizada };
}

/**
 * Construye un bloque compacto (~250–420 tokens) de memoria compartida desde la bóveda .md
 * para inyectar en TODOS los videos de TRAMA Studio (clásicos y Estilo Libre, con o sin Modo Creador).
 */
export function construirContextoMemoriaCompacto(opciones = {}) {
  return conCuentaCreador(cuentaCreadorActual(opciones.appSupportDir), () => contextoDeCuenta(opciones));
}

function contextoDeCuenta({
  tema = '',
  estilo = '',
  proyectoIdActual = '',
  workspaceRoot,
  appSupportDir,
  maxTokens = 420
} = {}) {
  if (!workspaceRoot) return { texto: '', tokens: 0, notasUsadas: 0, ahorroTokensPct: 0 };
  const vaultRoot = rutaBovedaMemoria(workspaceRoot);
  // Las decisiones del Laboratorio van aparte del presupuesto de la bóveda: son reglas, nunca se truncan con ella.
  let decisiones = '';
  try { decisiones = bloqueDecisionesParaPrompt(workspaceRoot, estilo); } catch {}
  const conDecisiones = (r) => decisiones
    ? { ...r, texto: `${r.texto || '\n'}${decisiones}\n`, tokens: (r.tokens || 0) + estimarTokens(decisiones), decisiones: true }
    : r;

  // Auto-sincronizar si todavía no existe la bóveda o está vacía
  const indicePath = join(vaultRoot, '_INDICE.md');
  let necesitaSync = !existsSync(indicePath);
  if (!necesitaSync) {
    try {
      const edadMs = Date.now() - statSync(indicePath).mtimeMs;
      if (edadMs > 3 * 60 * 1000) necesitaSync = true;
    } catch {
      necesitaSync = true;
    }
  }
  if (necesitaSync) {
    try {
      sincronizarBovedaMarkdown({ workspaceRoot, appSupportDir });
    } catch {}
  }

  const mapa = construirMapaBoveda({ workspaceRoot });
  // Notes of videos that now belong to another account stay on disk but never reach this account's prompts.
  const esDeEstaCuenta = filtroProyectosDeCuenta(appSupportDir);
  const ajenas = new Set([...leerProyectosTramaDetallados(workspaceRoot).keys()].filter((id) => !esDeEstaCuenta(id)).map(sufijoNotaProyecto));
  if (ajenas.size) mapa.notas = mapa.notas.filter((n) => n.carpeta !== 'Videos TRAMA' || !ajenas.has(n.path.slice(-9)));
  if (!mapa.totalNotas) return conDecisiones({ texto: '', tokens: 0, notasUsadas: 0, ahorroTokensPct: 0 });

  const temasConsulta = new Set(extraerTemasNormalizados(tema, 10));
  const entsConsulta = new Set(extraerEntidades(tema).map((e) => e.toLowerCase()));
  const palabrasConsulta = new Set(
    normalizarTexto(tema)
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4)
  );

  const candidatas = mapa.notas
    .filter((n) => n.path !== '_INDICE.md' && n.carpeta !== 'Decisiones')
    .filter((n) => !proyectoIdActual || !n.path.includes(proyectoIdActual))
    .map((n) => {
      let score = 0;
      const textoNota = normalizarTexto(`${n.titulo} ${n.resumen} ${(n.tags || []).join(' ')}`);
      for (const e of entsConsulta) {
        if (textoNota.includes(e)) score += 6;
      }
      for (const t of temasConsulta) {
        if (textoNota.includes(t.replace(/-/g, ' ')) || textoNota.includes(t)) score += 3;
      }
      for (const w of palabrasConsulta) {
        if (textoNota.includes(w)) score += 1.5;
      }
      // Notas manuales del creador siempre tienen un empujón de prioridad si coinciden aunque sea parcialmente
      if (n.carpeta === 'Notas') score += score > 0 ? 4 : 1.2;
      // Videos recientes aportan continuidad aunque sea un tema nuevo
      if (n.carpeta === 'Videos TRAMA' || n.carpeta === 'TikTok Propio') score += 0.5;
      return { nota: n, score };
    });

  const relevantes = candidatas
    .filter((c) => c.score >= 2.5)
    .sort((a, b) => b.score - a.score || b.nota.updated.localeCompare(a.nota.updated))
    .slice(0, 6);

  const videosRecientes = mapa.notas
    .filter((n) => (n.carpeta === 'Videos TRAMA' || n.carpeta === 'TikTok Propio') && !relevantes.some((r) => r.nota.path === n.path))
    .sort((a, b) => b.updated.localeCompare(a.updated))
    .slice(0, 4);

  const notasManuales = mapa.notas
    .filter((n) => n.carpeta === 'Notas' && !relevantes.some((r) => r.nota.path === n.path))
    .slice(0, 2);

  const lineas = [
    '',
    `## MEMORIA COMPARTIDA DE TRAMA STUDIO (BÓVEDA .md COMPACTA${estilo ? ` · ${estilo}` : ''})`,
    `Bóveda activa: ${mapa.totalNotas} notas .md · ${mapa.totalEnlaces} enlaces [[wikilink]] (contexto optimizado: ahorra ~${mapa.ahorroTokensPct}% de tokens).`,
    'Regla: aprovecha este conocimiento compartido entre TODOS tus videos de TRAMA Studio (mantén coherencia de tono/datos, evita repetir el mismo enfoque de videos recientes y, si suma valor, enlaza como continuación natural sin forzarlo).'
  ];

  if (relevantes.length) {
    lineas.push('### Memorias .md más relacionadas con este tema:');
    for (const { nota } of relevantes) {
      const resumenBreve = (nota.resumen || '').slice(0, 125);
      lineas.push(
        `- [[${nota.sinExt}]] (${nota.carpeta}${nota.estilo ? ` · ${nota.estilo}` : ''}${nota.updated ? ` · ${nota.updated}` : ''}): ${resumenBreve}`
      );
    }
  }

  if (videosRecientes.length) {
    lineas.push('### Otros videos recientes del estudio (no repetir ángulo):');
    for (const v of videosRecientes) {
      lineas.push(`- [[${v.sinExt}]] (${v.estilo || v.carpeta} · ${v.updated})${v.formula ? ` · fórmula: ${v.formula}` : ''}`);
    }
  }

  if (notasManuales.length) {
    lineas.push('### Notas fijas del creador:');
    for (const nm of notasManuales) {
      lineas.push(`- [[${nm.sinExt}]]: ${(nm.resumen || nm.titulo).slice(0, 110)}`);
    }
  }

  // Garantizar presupuesto de tokens estricto
  let texto = lineas.join('\n');
  const maxChars = Math.max(600, maxTokens * 4);
  if (texto.length > maxChars) {
    texto = `${texto.slice(0, maxChars - 24).trimEnd()}\n…(bóveda .md truncada)`;
  }

  return conDecisiones({
    texto: `\n${texto}\n`,
    tokens: estimarTokens(texto),
    notasUsadas: relevantes.length + videosRecientes.length + notasManuales.length,
    totalNotas: mapa.totalNotas,
    ahorroTokensPct: mapa.ahorroTokensPct
  });
}
