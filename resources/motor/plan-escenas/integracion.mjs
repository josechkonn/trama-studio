// Wiring of per-scene planning into TRAMA's productions: helpers shared by every engine (Remotion, flujo, cartoon,
// tutorial-web, video-propio, libre). Pure or injectable; the AI runs themselves are injected by server.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { CARPETA_ESTILOS_USUARIO, leerEstiloUsuario } from '../estilos-paquete.mjs';
import { normalizarValoresCampos } from '../interfaz/capacidades.mjs';
import { alignScenes } from '../medicion.mjs';
import { PLANIFICACION_POR_DEFECTO } from './esquema.mjs';
import { planificarEscenas } from './planificador.mjs';

const dos = (n) => String(n).padStart(2, '0');
const redondear = (n, d = 2) => +Number(n).toFixed(d);
const unaLinea = (t, max = 300) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Scenes in the shape the planner expects, from a production manifest (words' `t` relative to the scene start). */
export function escenasParaPlan(manifest) {
  const fps = manifest?.fps || 30;
  const globales = Array.isArray(manifest?.words) ? manifest.words : [];
  // tutorial-web keeps the spoken words of each scene in `escenas`, with their own relative seconds.
  const fuente = Array.isArray(manifest?.escenas) && manifest.escenas.length
    ? manifest.escenas.map((e) => ({ id: e.id, title: e.titulo, text: e.locucion, duration: e.duracion, palabras: Array.isArray(e.palabras) ? e.palabras.map((p) => ({ t: p.t, palabra: p.w ?? p.palabra })) : null }))
    : (manifest?.scenes || []);
  let desplazamiento = 0;
  return fuente.map((s, i) => {
    const inicio = desplazamiento / fps;
    desplazamiento += Math.max(1, Math.round(Number(s.duration) * fps));
    const fin = desplazamiento / fps;
    const palabras = s.palabras || globales.filter((w) => w.start >= inicio && w.start < fin).map((w) => ({ t: redondear(w.start - inicio), palabra: w.text }));
    return { id: s.id, numero: i + 1, texto: String(s.text || s.title || ''), duracion: redondear(s.duration), palabras };
  });
}

/** Style data the planner needs, or null when the project has no Laboratorio style with planning active (natives never plan). */
export async function estiloParaPlan(workspace, estiloUsuario) {
  const id = estiloUsuario?.id;
  if (!id) return null;
  const estilo = await leerEstiloUsuario(workspace, String(id)).catch(() => null);
  if (!estilo) return null;
  const planificacion = estilo.planificacion ?? null;
  if (planificacion && planificacion.activa === false) return null;
  return {
    dir: path.join(workspace, CARPETA_ESTILOS_USUARIO, estilo.manifest.id),
    nombre: estilo.manifest.nombre,
    planificacion: planificacion ?? { ...PLANIFICACION_POR_DEFECTO },
    capacidades: estilo.capacidades
  };
}

// Where each engine takes a browser clip (the plan's recurso.fuente, relative to the folder that holds planes/).
const COLOCAR_CLIP_WEB = 'Los recursos tipo captura con "fuente" son grabaciones de navegador ya hechas (recursos/web/<toma>.mp4, junto a la carpeta de planes): úsalas en su toma en vez de generar otra imagen. Colócalas según tu motor: partitura flujo = elemento {tipo:\'video\', src:<la fuente tal cual, recursos/web/<toma>.mp4>} (se copia desde recursos/); explicativo = scene.media = {type:\'video\', path:<ruta absoluta del mp4>, loop:false}; edición video-propio = recurso con src; autónomo (libre) = <OffthreadVideo src={staticFile(...)} muted />. Si un recurso captura trae "fallo" y no "fuente", la grabación no salió: resuelve esa toma con otro recurso.';

/** Prompt block for the agents that build the visuals: paths only, never the plans' content. */
export function seccionPlanEscenas(dirPlanes) {
  const hayClips = fs.existsSync(path.join(path.dirname(dirPlanes), 'recursos', 'web'));
  return `

PLAN DE ESCENAS Y TOMAS (ya planeado para este video; no lo rehagas): el índice está en ${path.join(dirPlanes, 'indice.json')}. Antes de construir cada escena lee su plan (${path.join(dirPlanes, 'escena-NN.json')}) y cúmplelo toma por toma; usa el prompt de las tomas que lo traen para generar sus recursos; si una escena no tiene plan, constrúyela como siempre.${hayClips ? `\n${COLOCAR_CLIP_WEB} Carpeta de clips: ${path.join(path.dirname(dirPlanes), 'recursos', 'web')}.` : ''}
`;
}

/** One-line summaries of the last 3 plan indexes of the same style in other projects (for variacion.modo 'por-video'). */
export function previosDelEstilo(workspace, estiloId, excluirDir) {
  const raiz = path.join(workspace, 'video-projects');
  let proyectos = [];
  try { proyectos = fs.readdirSync(raiz); } catch { return []; }
  const excluido = excluirDir ? path.resolve(excluirDir) : null;
  const candidatos = [];
  for (const nombre of proyectos) {
    const dir = path.join(raiz, nombre);
    let manifest = null;
    try { manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')); } catch { continue; }
    if (manifest?.estiloUsuario?.id !== estiloId) continue;
    for (const base of [dir, manifest.researchPath].filter(Boolean)) {
      const dirPlanes = path.join(base, 'planes');
      if (excluido && path.resolve(dirPlanes) === excluido) continue;
      try { candidatos.push({ archivo: path.join(dirPlanes, 'indice.json'), mtime: fs.statSync(path.join(dirPlanes, 'indice.json')).mtimeMs }); } catch {}
    }
  }
  return candidatos.sort((a, b) => b.mtime - a.mtime).slice(0, 3).flatMap(({ archivo }) => {
    try {
      const indice = JSON.parse(fs.readFileSync(archivo, 'utf8'));
      const resumenes = (indice.escenas || []).filter((e) => e.resumen).map((e) => e.resumen).join(' / ');
      return [unaLinea(`${indice.variante ? `variante ${indice.variante} · ` : ''}${(indice.escenas || []).length} escenas: ${resumenes}`)];
    } catch { return []; }
  });
}

/**
 * Runs the planner for a project with a Laboratorio style and reports progress in ONE card (t_planes).
 * Returns { dirPlanes, total, ok, reutilizadas, fallidas, indice } or null when there is nothing to plan.
 */
export async function ejecutarPlanificacion({ workspace, estiloUsuario, escenas, dirProyecto, formato, ejecutarIA, eficiencia = '', onEvent = () => {}, planificar = planificarEscenas, concurrencia = 3 }) {
  if (!Array.isArray(escenas) || !escenas.length) return null;
  const estilo = await estiloParaPlan(workspace, estiloUsuario);
  if (!estilo) return null;
  const cap = estilo.capacidades || { camposPropios: [] };
  const efectivos = normalizarValoresCampos(cap, estiloUsuario.campos);
  // The planner sees the render-facing controls (destino render/ambos) plus the plan variant the user picked.
  const campos = Object.fromEntries((cap.camposPropios || [])
    .filter((c) => c.id === 'variante-plan' || c.destino !== 'director')
    .map((c) => [c.id, efectivos[c.id]]));
  const dirPlanes = path.join(dirProyecto, 'planes');
  const previos = estilo.planificacion.variacion?.modo === 'por-video' ? previosDelEstilo(workspace, estiloUsuario.id, dirPlanes) : [];
  const total = escenas.length;
  let reutilizadas = 0;
  const ESTADOS = { iniciada: 'planificando', lista: 'lista', reutilizada: 'reutilizada', fallida: 'fallida' };
  onEvent({ type: 'tool_start', tool: { id: 't_planes', name: 'Planificar escenas', target: `${total} escenas · ${estilo.nombre}`, status: 'running', input: { escenas: total } } });
  try {
    const { indice, fallidas } = await planificar({
      escenas, estilo, campos, formato, dirProyecto, ejecutarIA, eficiencia, previos, concurrencia,
      onEvento: (e) => {
        if (e?.type !== 'plan_escena') return;
        if (e.estado === 'reutilizada') reutilizadas++;
        onEvent({ type: 'tool_progress', toolId: 't_planes', message: `Escena ${e.numero}: ${ESTADOS[e.estado] || e.estado}` });
      }
    });
    const ok = total - fallidas.length;
    onEvent({ type: 'tool_complete', toolId: 't_planes', output: `${ok}/${total} escenas planificadas${fallidas.length ? ` · sin plan: ${fallidas.map((n) => `escena ${n}`).join(', ')}` : ''}` });
    return { dirPlanes, total, ok, reutilizadas, fallidas, indice };
  } catch (error) {
    onEvent({ type: 'tool_complete', toolId: 't_planes', output: `No se pudo planificar las escenas: ${error?.message || error}` });
    return null;
  }
}

/** False when the editing pass over the visuals is pointless: no plan at all, or everything reused and the target is newer than the plans. */
export function debeAplicarPlanes({ planes, archivoDestino }) {
  if (!planes || !planes.ok) return false;
  if (planes.reutilizadas !== planes.total) return true;
  try {
    const nuevoPlan = Math.max(0, ...fs.readdirSync(planes.dirPlanes).filter((f) => /^escena-\d+\.json$/.test(f)).map((f) => fs.statSync(path.join(planes.dirPlanes, f)).mtimeMs));
    return fs.statSync(archivoDestino).mtimeMs <= nuevoPlan;
  } catch { return true; }
}

/**
 * Engines that write their visuals before the voice exists (flujo, cartoon, tutorial-web): prepare with the real voice
 * timings, plan each scene, apply the plans with one AI pass over the visuals, then prepare again to re-anchor.
 * A planning or editing failure never loses the first preparation.
 */
export async function prepararConPlanes({ preparar, planificar, aplicar, omitir = () => false, onEvent = () => {}, signal }) {
  const primero = await preparar();
  const manifest = primero?.manifest;
  if (!manifest?.estiloUsuario?.id || !planificar) return primero;
  const aviso = (que, error) => onEvent({ type: 'tool_progress', toolId: 't_planes', message: `${que}: ${error?.message || error}. Se entrega sin esa pasada.` });
  let planes = null;
  try { planes = await planificar(manifest); } catch (error) {
    if (signal?.aborted) throw error;
    aviso('No se pudo planificar las escenas', error);
    return primero;
  }
  if (!planes || !planes.ok || omitir(planes)) return primero;
  try { await aplicar(planes); } catch (error) {
    if (signal?.aborted) throw error;
    aviso('No se pudieron aplicar los planes a los visuales', error);
    return primero;
  }
  return preparar();
}

export const NOTA_APLICAR_PLANES_FLUJO = 'Aplica los planes de escena (planes/indice.json) a guiones/flujo.json, toma por toma. No cambies lo que dice la voz ni el orden de las escenas.';

const GUIA_MOTOR = {
  'cartoon-3d': {
    nombre: 'el corto cartoon',
    pauta: 'Cada toma del plan (encuadre, cámara, luz, imagen, recursos, técnica de cine y de edición, y lo propio del estilo) debe verse en los SHOTS de la historia: ajusta plano, cámara, luz, ritmo y cortes de cada toma dentro de lo que permite la skill. Comprueba la historia con el comprobador de la skill hasta que pase.'
  },
  'tutorial-web': {
    nombre: 'el guion del tutorial',
    pauta: 'Aplica por toma lo que las dimensiones del estilo permitan: ritmo de los pasos, zooms, recorrido del cursor y encuadre de la página. No cambies la locución, las URL ni quites pasos; usa solo las acciones válidas del guion del tutorial.'
  }
};

/** Prompt of the single AI pass that applies the scene plans to a visual file written before the voice existed. */
export function promptAplicarPlanes({ motor, archivoObjetivo, dirPlanes, skillPath, estiloRender = '', eficiencia = '', instrucciones = '', formato = 'vertical' }) {
  const guia = GUIA_MOTOR[motor] || { nombre: 'los visuales', pauta: 'Cumple cada toma del plan en el archivo.' };
  return `${estiloRender ? `${String(estiloRender).trim()}\n\n` : ''}${eficiencia ? `${eficiencia}\n\n` : ''}${instrucciones ? `${instrucciones}\n\n` : ''}Ya existe la voz aprobada y cada escena ya está planeada toma por toma. Tu única tarea: aplicar esos planes a ${guia.nombre} en ${archivoObjetivo} (formato ${formato}).
${skillPath ? `Lee primero la skill ${skillPath} y respeta sus reglas duras.\n` : ''}${guia.pauta}
Reglas: no cambies lo que dice la voz ni sus textos de locución, no sintetices voz y no cambies la duración total ni el orden de las escenas. Si una escena no tiene plan, déjala como está.${seccionPlanEscenas(dirPlanes)}
Al terminar responde solo con un resumen corto de lo que cambiaste.`;
}

const textosDelCroquis = (croquis) => (croquis?.escenas || [])
  .map((e, i) => ({ numero: e.numero ?? i + 1, texto: String(e.queDecir || e.locucion || e.texto || '').trim() }))
  .filter((e) => e.texto);

/**
 * video-propio: the voice is the user's recordings. Scenes from the croquis script with the recordings' real timings
 * (recordings concatenated in order). Returns { escenas } or { motivo } when timings cannot be derived.
 */
export async function escenasDeGrabaciones({ croquis, grabaciones, transcribir, duracionDe, alinear = alignScenes }) {
  const guion = textosDelCroquis(croquis);
  if (!guion.length) return { motivo: 'el croquis no tiene el texto que se dice en cada escena' };
  if (!Array.isArray(grabaciones) || !grabaciones.length) return { motivo: 'no hay grabaciones que medir' };
  const palabras = [];
  let total = 0;
  try {
    for (const g of grabaciones) {
      const oidas = await transcribir(g.path);
      palabras.push(...oidas.map((w) => ({ ...w, start: w.start + total, end: w.end + total })));
      total += await duracionDe(g.path);
    }
  } catch (error) {
    return { motivo: `no pude transcribir las grabaciones (${error?.message || error})` };
  }
  let cortes;
  try { ({ cuts: cortes } = alinear(guion.map((e) => e.texto), palabras, total)); } catch (error) {
    return { motivo: `la voz no corresponde al guion del croquis (${error?.message || error})` };
  }
  return {
    escenas: guion.map((e, i) => ({
      id: `e${e.numero}`, numero: e.numero, texto: e.texto, duracion: redondear(cortes[i + 1] - cortes[i]),
      palabras: palabras.filter((w) => w.start >= cortes[i] && w.start < cortes[i + 1]).map((w) => ({ t: redondear(w.start - cortes[i]), palabra: w.text }))
    }))
  };
}

/** "m:ss" or "ss" → seconds, null when it is not a time. */
const segundosDe = (t) => {
  const m = String(t ?? '').trim().match(/^(?:(\d+):)?(\d+(?:[.,]\d+)?)$/);
  return m ? Number(m[1] || 0) * 60 + Number(m[2].replace(',', '.')) : null;
};

/**
 * libre: the voice is generated inside its single run, so durations come from the approved script:
 * the scene's own length when it has one, else estimated from its narration. Scenes without narration are planned too.
 */
export function escenasEstimadas(escenasGuion, palabrasPorSegundo) {
  if (!Array.isArray(escenasGuion)) return [];
  const pps = Number(palabrasPorSegundo) > 0 ? Number(palabrasPorSegundo) : 3.7;
  return escenasGuion
    .map((e, i) => {
      const locucion = String(e?.locucion || e?.texto || e?.text || '').trim();
      const visual = String(e?.direccionVisual || '').trim();
      const texto = locucion || (visual ? `(sin locución) ${visual}` : String(e?.nombre || '').trim());
      const propia = Number(e?.duracionSegundos) > 0 ? Number(e.duracionSegundos) : (() => {
        const ini = segundosDe(e?.tiempoInicio), fin = segundosDe(e?.tiempoFin);
        return ini !== null && fin !== null && fin > ini ? fin - ini : null;
      })();
      return { texto, numero: i + 1, duracion: propia ?? (locucion ? Math.max(1, redondear(locucion.split(/\s+/).length / pps, 1)) : 0) };
    })
    .filter((e) => e.texto && e.duracion > 0)
    .map((e) => ({ id: `e${e.numero}`, numero: e.numero, texto: e.texto, duracion: redondear(e.duracion, 2), palabras: [] }));
}
