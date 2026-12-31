// Visual authoring of the 3D explainer: the AI writes a plan (plan.mjs) and the engine draws it, so nobody programs
// scenes. One turn to write it, corrections only when the plan has mistakes, and one look at the real render.
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { candidatosNavegador, fueraDelAsar } from '../plataforma.mjs';
import { manifestConCamara } from '../dinamismo.mjs';
import { catalogoParaIA, normalizarFondo } from '../fondos-catalogo.mjs';
import { ACCIONES, FORMAS, MATERIALES, MAX_PIEZAS, MAX_QUIETO, PIEZAS, camaraDelPlan, palabrasDichas, validarPlan } from './plan.mjs';

const AQUI = fueraDelAsar(fileURLToPath(new URL('.', import.meta.url)));
const PLAN = 'plan-explicativo.json';
// The AI works on its own copy: the preview compiles the project at any moment and must always find a plan that draws.
const BORRADOR = 'plan-explicativo.borrador.json';
const CORRECCIONES = 2;
const aprobadoEn = (dir) => join(dir, 'visual-audit', 'plan-aprobado.json');
const leerJson = async (ruta) => { try { return JSON.parse(await fs.readFile(ruta, 'utf8')); } catch { return null; } };

/** The plan draws the built-in explainer. Creator styles, scene plans, GLB models and videos already authored as code keep the other author. */
export function usaPlan({ dir, manifest, body = {}, planes = null }) {
  const escenas = manifest.scenes.filter((s) => s.model3d);
  if (manifest.style !== 'explicativo-3d' || manifest.estiloUsuario || planes || !escenas.length) return false;
  if (escenas.some((s) => s.model3d.type === 'glb')) return false;
  return !!body.reauthorVisuals || existsSync(join(dir, 'src', PLAN)) || !existsSync(join(dir, 'visual-audit', 'approved.json'));
}

/** 3D scenes with the words said in each one, timed from its own start (same rule as the composition). */
export function escenasConPalabras(manifest) {
  let cuadro = 0;
  return manifest.scenes.map((s) => {
    const inicio = cuadro / manifest.fps;
    cuadro += Math.max(1, Math.round(s.duration * manifest.fps));
    const medidas = (manifest.words || []).filter((w) => w.start >= inicio - 0.05 && w.start < inicio + s.duration).map((w) => ({ text: w.text, t: Math.max(0, w.start - inicio) }));
    return { ...s, palabras: palabrasDichas(s, medidas) };
  }).filter((s) => s.model3d);
}

/** Pictures collected for this episode, copied where the pieces load them from. */
async function reunirImagenes(dir) {
  const base = join(dir, 'inputs'), destino = join(dir, 'public', 'assets');
  await fs.mkdir(destino, { recursive: true });
  const ultima = existsSync(base) ? (await fs.readdir(base)).filter((n) => /^\d+$/.test(n)).sort((a, b) => b - a)[0] : null;
  if (ultima) {
    for (const e of await fs.readdir(join(base, ultima), { recursive: true, withFileTypes: true })) {
      // The character's cut-outs are placed by the engine, and a contact sheet is not a picture of the topic.
      if (!e.isFile() || !/\.(png|jpe?g|webp)$/i.test(e.name) || /recortes|character|hoja\./i.test(join(e.parentPath, e.name))) continue;
      const nombre = basename(e.name, extname(e.name)).replace(/[^a-zA-Z0-9_-]/g, '-') + extname(e.name).toLowerCase();
      if (!existsSync(join(destino, nombre))) await fs.copyFile(join(e.parentPath, e.name), join(destino, nombre));
    }
  }
  return (await fs.readdir(destino)).filter((n) => /\.(png|jpe?g|webp)$/i.test(n)).sort();
}

const lista = (o) => Object.entries(o).map(([k, v]) => `- ${k}: ${v}`).join('\n');

export function promptPlan({ dir, manifest, escenas, imagenes, notas = [], previo = null }) {
  return `Decide qué se ve en cada escena de un video explicativo 3D. No programas nada: escribes un plan en JSON y el motor de TRAMA dibuja las piezas, las coloca, mueve la cámara y pone los textos.
Escribe un solo archivo: ${join(dir, 'src', BORRADOR)}. No leas ni toques otros archivos: aquí está todo lo que necesitas.

FORMATO
{"version":1,"escenas":[{"id":"<id de la escena>","fondo":"textura/puntos",
 "piezas":[{"id":"ram","tipo":"chip","texto":"DDR5","color":"#3b82f6","etiqueta":"Memoria"},{"id":"precio","tipo":"barras","en":"precio","datos":[{"nombre":"Antes","valor":1},{"nombre":"Hoy","valor":3}]}],
 "acciones":[{"en":"sube","pieza":"ram","hace":"ilumina"},{"en":"fábrica","pieza":"ram","hace":"conecta","hacia":"precio"}]}]}
- "en" es una palabra o frase que se dice en ESA escena, copiada tal cual; "memoria#2" es la segunda vez que se dice. Una pieza sin "en" está desde el inicio, y cada escena necesita al menos una así.
- De 1 a ${MAX_PIEZAS} piezas por escena; 1 a 3 se ven mejor en el teléfono. "color" (#rrggbb) y "etiqueta" (máximo 24 letras) son opcionales.
- Nunca pasan más de ${MAX_QUIETO} segundos sin una entrada o una acción: lo ideal es una cada 1 a 2 segundos, en la palabra que la explica.

PIEZAS
${lista(PIEZAS)}
OBJETO: si lo que se nombra no está en la lista, constrúyelo con tipo "objeto" y de 6 a 40 "partes" que respeten su silueta y proporciones reales:
{"forma":"caja","medidas":[ancho,alto,fondo],"pos":[x,y,z],"rot":[grados x,y,z],"color":"#rrggbb","material":"metal"}. El eje "y" va hacia arriba y "z" hacia la cámara; "pos" es el centro de la parte; usa las unidades que quieras, el motor ajusta el tamaño. No pongas suelos ni bases.
Formas y medidas: ${Object.entries(FORMAS).map(([k, f]) => `${k} (${f.uso})`).join('; ')}. Cilindro, cono y cápsula están de pie. Materiales: ${MATERIALES.join(', ')}.
ACCIONES
${lista(ACCIONES)}

FONDOS (elige uno por escena, el que mejor cumpla el "fondo" que pide el guion en luz y ambiente; varíalos entre escenas)
${catalogoParaIA()}

CRITERIO
- La pieza principal es lo concreto que se nombra (el vehículo, el órgano, la máquina), no un símbolo genérico. No repitas el mismo dibujo en todas las escenas.
- La acción cuenta lo que dice la voz: si algo falla, sacude o estalla; si se explica por dentro, separa; si una cosa causa otra, conecta.
- Textos, cifras y barras salen solo del guion. No inventes datos.
- Imágenes que puedes usar en "imagen": ${imagenes.length ? imagenes.join(', ') : 'ninguna'}.
${notas.length ? `\nCAMBIOS QUE PIDE EL CREADOR (mandan sobre lo anterior): ${JSON.stringify(notas)}\n` : ''}${previo ? `PLAN ACTUAL (conserva lo que no afecte a los cambios): ${JSON.stringify(previo)}\n` : ''}
VIDEO: ${manifest.title} (${manifest.format})
ESCENAS ("palabras" es lo que se oye, con su segundo, y sirve para "en"; puede tener nombres mal oídos: todo lo que se escribe en pantalla se copia de "texto")
${escenas.map((s) => JSON.stringify({ id: s.id, titulo: s.title, texto: s.text, segundos: +Number(s.duration).toFixed(2), direccion: s.visual, fondo: s.fondo?.descripcion && !s.fondo.automatico ? `${s.fondo.claro === false ? 'oscuro' : 'claro'}: ${s.fondo.descripcion}` : undefined, objeto: s.elemento3D || s.model3d?.elemento, palabras: s.palabras.map((p) => `${p.t.toFixed(1)} ${p.text}`).join(' | ') })).join('\n')}

Al terminar responde solo: PLAN LISTO.`;
}

/** Copies the drawing engine into the project; its files import from ../ exactly as they do here. */
async function copiarMotor(dir) {
  const destino = join(dir, 'src', 'explicativo');
  await fs.mkdir(destino, { recursive: true });
  for (const f of ['plan.mjs', 'escena.tsx', 'piezas.tsx']) await fs.copyFile(join(AQUI, f), join(destino, f));
  await fs.copyFile(join(AQUI, 'Escenarios.tsx'), join(dir, 'src', 'Escenarios.tsx'));
}

/** Two frames per 3D scene of the real composition. A scene that cannot be drawn throws here, not in the final render. */
export async function fotogramasDelPlan({ dir, manifest, momentos = [0.45, 0.88] }) {
  const require = createRequire(join(dir, 'package.json'));
  const { bundle } = require('@remotion/bundler');
  const { selectComposition, renderStill, openBrowser } = require('@remotion/renderer');
  const salida = join(dir, 'visual-audit', 'plan');
  await fs.rm(salida, { recursive: true, force: true });
  await fs.mkdir(salida, { recursive: true });
  const browserExecutable = candidatosNavegador().find(existsSync);
  if (!browserExecutable) throw new Error('Hace falta Google Chrome para ver las escenas 3D.');
  const serveUrl = await bundle({ entryPoint: join(dir, 'src', 'index.tsx'), rootDir: dir, publicDir: join(dir, 'public'), outDir: join(salida, '.bundle') });
  const comun = { serveUrl, browserExecutable, chromiumOptions: { gl: 'angle' }, inputProps: await manifestConCamara(dir, manifest) };
  const navegador = await openBrowser('chrome', { browserExecutable, chromiumOptions: comun.chromiumOptions, logLevel: 'error' });
  try {
    const composition = await selectComposition({ ...comun, id: 'TramaVideo', puppeteerInstance: navegador });
    const fotos = [];
    let inicio = 0;
    for (const escena of manifest.scenes) {
      const cuadros = Math.max(1, Math.round(escena.duration * manifest.fps));
      if (escena.model3d) for (const [i, m] of momentos.entries()) {
        const path = join(salida, `${String(escena.id).replace(/[^a-z0-9_-]/gi, '_')}-${i + 1}.jpg`);
        await renderStill({ ...comun, composition, puppeteerInstance: navegador, frame: Math.min(composition.durationInFrames - 1, inicio + Math.floor(cuadros * m)), output: path, imageFormat: 'jpeg', jpegQuality: 82, scale: 0.5 });
        fotos.push({ escena: escena.id, segundo: +(cuadros * m / manifest.fps).toFixed(1), path });
      }
      inicio += cuadros;
    }
    return fotos;
  } finally {
    await navegador.close({ silent: true }).catch(() => {});
    await fs.rm(join(salida, '.bundle'), { recursive: true, force: true }).catch(() => {});
  }
}

export async function authorPlan({ dir, manifest, body = {}, run, onEvent = () => {}, fotografiar = fotogramasDelPlan }) {
  const escenas = escenasConPalabras(manifest);
  const imagenes = await reunirImagenes(dir);
  const ruta = join(dir, 'src', PLAN), borrador = join(dir, 'src', BORRADOR);
  const revisar = (plan) => validarPlan(plan, escenas, { imagenes });
  const aplicar = async (plan) => {
    await fs.writeFile(ruta, JSON.stringify(plan, null, 1));
    await copiarMotor(dir);
    const camara = {};
    for (const [i, s] of manifest.scenes.entries()) {
      const suya = plan.escenas.find((e) => e.id === s.id);
      if (!suya) continue;
      // The pieces float in front of the background: a floor shadow would show a ground that is not there.
      const [tipo, variante] = suya.fondo.split('/');
      s.fondo = { ...normalizarFondo({ tipo, variante }, s, i).fondo, sombra: false };
      camara[s.id] = camaraDelPlan(suya, escenas.find((e) => e.id === s.id), i);
    }
    await fs.writeFile(join(dir, 'camera-plan.json'), JSON.stringify(camara, null, 1));
  };

  const previo = await leerJson(ruta);
  if (!body.reauthorVisuals && previo && (await leerJson(aprobadoEn(dir)))?.firma === manifest.sourceSignature && revisar(previo).valido) return aplicar(previo);

  /** Runs a turn and returns the plan it left, whether the model wrote the file or only answered with the JSON. */
  const pedir = async (prompt, etapa, images = []) => {
    const antes = await fs.readFile(borrador, 'utf8').catch(() => '');
    const texto = String((await run({ dir, prompt, body, images, etapa }))?.chatText || '');
    const escrito = await fs.readFile(borrador, 'utf8').catch(() => '');
    if (escrito === antes) {
      const bloque = /```(?:json)?\s*(\{[\s\S]*?\})\s*```/.exec(texto)?.[1];
      try { if (bloque) return { plan: JSON.parse(bloque), texto }; } catch { /* reported below as an invalid plan */ }
    }
    try { return { plan: JSON.parse(escrito), texto }; } catch { return { plan: null, texto }; }
  };

  const notas = Array.isArray(body.steeredNotes) ? body.steeredNotes.map(String) : [];
  await fs.rm(borrador, { force: true });
  let { plan } = await pedir(promptPlan({ dir, manifest, escenas, imagenes, notas, previo: notas.length ? previo : null }), 'plan');
  let { valido, problemas } = revisar(plan);
  if (!valido) console.log(`[explicativo] First plan, to correct:\n${problemas.join('\n')}`);
  for (let i = 1; !valido && i <= CORRECCIONES; i++) {
    onEvent({ type: 'tool_progress', toolId: 'prepare_visuals', message: `Corrigiendo ${problemas.length} detalles del plan de escenas…` });
    ({ plan } = await pedir(`El plan de ${borrador} tiene estos problemas. Corrígelos todos en el mismo archivo y no cambies lo demás:\n${problemas.map((p) => `- ${p}`).join('\n')}\nAl terminar responde solo: PLAN LISTO.`, `correccion-${i}`));
    ({ valido, problemas } = revisar(plan));
  }
  if (!valido) {
    console.warn(`[explicativo] Plan rejected:\n${problemas.join('\n')}`);
    throw new Error('La IA no logró un plan de escenas correcto. Vuelve a intentarlo o elige un modelo más capaz.');
  }
  await aplicar(plan);
  // Also when it came in the answer: the look edits this file.
  await fs.writeFile(borrador, JSON.stringify(plan, null, 1));

  onEvent({ type: 'tool_progress', toolId: 'prepare_visuals', message: 'Revisando cómo se ven las escenas…' });
  const fotos = await fotografiar({ dir, manifest });
  const mirada = await pedir(`Estas imágenes son el render real de tu plan, en este orden: ${JSON.stringify(fotos.map(({ escena, segundo }) => ({ escena, segundo })))}.
Míralas. Cambia el plan de ${borrador} solo si algo está MAL: un objeto que no se reconoce, partes mal puestas o que flotan sin querer, una pieza que no corresponde a lo que dice la voz. La posición, la cámara, el fondo y los textos los pone el motor: no los toques.
Si todo se entiende, no cambies nada. Responde solo: PLAN LISTO.`, 'mirada', fotos.map((f) => f.path));
  const cambio = !!mirada.plan && JSON.stringify(mirada.plan) !== JSON.stringify(plan);
  if (cambio && revisar(mirada.plan).valido) {
    await aplicar(mirada.plan);
    try { await fotografiar({ dir, manifest }); plan = mirada.plan; }
    catch (error) { console.warn('[explicativo] The corrected plan could not be drawn; the previous one is kept:', error.message); }
  }
  await aplicar(plan);
  await fs.rm(borrador, { force: true });
  await fs.mkdir(join(dir, 'visual-audit'), { recursive: true });
  await fs.writeFile(aprobadoEn(dir), JSON.stringify({ firma: manifest.sourceSignature, corregido: cambio }));
}
