// Comprobación de composición de escena de TRAMA Studio. Mide sobre el render real:
//  · cámara:    lo que la IA marcó como importante (target del plan de cámara) se ve entero y a un tamaño legible;
//  · personaje: su recorrido no tapa lo enfocado, los subtítulos ni las zonas protegidas; cambia de pose con sentido;
//  · rótulos:   los Etiqueta3D no se montan entre sí, no se salen del cuadro ni quedan bajo el personaje;
//  · bordes:    la escena no se desplaza dejando barras a los lados (render con el lienzo en magenta «centinela»).
// También tiene una versión estática (sin render) que revisa los planes de cámara, personaje y poses.
import fs from 'node:fs/promises';
import {join} from 'node:path';
import { perfilActual } from './hardware.mjs';
import {createRequire} from 'node:module';
import {inflateSync} from 'node:zlib';
import {createCameraPlan, auditCameraPlan} from './cinematografia.mjs';
import {auditarPersonaje, auditarPoses} from './personaje-encuadre.mjs';
import {interseccionRect, areaRect, posicionPersonaje} from './encuadre-escena.mjs';
import {manifestConCamara, browserExecutable} from './dinamismo.mjs';

const LIMITES = {focoVisible: .9, focoMinimo: .12, solapeEtiquetas: .1, etiquetaBajoPersonaje: .25, focoBajoPersonaje: .25, bandaBorde: .2};

// ─────────────────────────────── Análisis puros ───────────────────────────────

/** Telemetría TRAMA_GEOMETRY de una escena → ¿lo enfocado se ve entero y a buen tamaño? ¿el personaje lo tapa? */
export function analizarEnfoque(filas, {fps = 30, width, height, characterPlan} = {}) {
  const issues = [];
  let peorVisible = 1, peorTam = Infinity, peorTapado = 0, muestras = 0;
  const perdidos = new Set();
  for (const r of filas) {
    for (const n of r.focus?.missing || []) perdidos.add(n);
    const pr = r.focus?.projection;
    if (!pr?.length) continue;
    muestras++;
    if (r.camera?.type === 'dolly-through') continue; // atravesar el objeto es intencional
    const xs = pr.map(p => p[0]), ys = pr.map(p => p[1]);
    const caja = {x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)};
    const visible = areaRect(caja) > 0 ? interseccionRect(caja, {x: -1, y: -1, w: 2, h: 2}) / areaRect(caja) : 1;
    const t = r.frame / fps;
    if (visible < peorVisible) peorVisible = visible;
    if (visible < LIMITES.focoVisible) issues.push(`a los ${t.toFixed(2)} s lo enfocado (${(r.focus.names || []).filter(Boolean).join(' → ') || 'objeto completo'}) se ve solo al ${(visible * 100).toFixed(0)} %`);
    const tam = Math.max(caja.w, caja.h) / 2;
    peorTam = Math.min(peorTam, tam);
    if (tam < LIMITES.focoMinimo) issues.push(`a los ${t.toFixed(2)} s lo enfocado ocupa solo el ${(tam * 100).toFixed(0)} % del cuadro: plano demasiado lejano`);
    if (characterPlan && width && height) {
      const p = posicionPersonaje(characterPlan, t);
      if (p) {
        const px = {x: (caja.x + 1) / 2 * width, y: (1 - (caja.y + caja.h)) / 2 * height, w: caja.w / 2 * width, h: caja.h / 2 * height};
        const tapado = interseccionRect(px, {x: p.x, y: p.y, w: p.width, h: p.height}) / Math.max(1, areaRect(px));
        peorTapado = Math.max(peorTapado, tapado);
        if (tapado > LIMITES.focoBajoPersonaje) issues.push(`a los ${t.toFixed(2)} s el personaje tapa el ${(tapado * 100).toFixed(0)} % de lo enfocado`);
      }
    }
  }
  for (const n of perdidos) issues.unshift(`camera-plan.json apunta a "${n}", pero no hay ninguna pieza con ese name`);
  return {passed: !issues.length, issues: resumir(issues), muestras, peorVisible: +peorVisible.toFixed(3), tamMinimo: Number.isFinite(peorTam) ? +peorTam.toFixed(3) : null, peorTapadoPorPersonaje: +peorTapado.toFixed(3)};
}

/** Telemetría TRAMA_LABELS → rótulos montados, fuera de cuadro o bajo el personaje. */
export function analizarEtiquetas(filas, {fps = 30, characterPlan} = {}) {
  const issues = [];
  let peorSolape = 0, maxEtiquetas = 0;
  for (const r of filas) {
    const t = r.frame / fps, ls = r.labels || [];
    maxEtiquetas = Math.max(maxEtiquetas, ls.length);
    for (let i = 0; i < ls.length; i++) {
      const a = ls[i];
      if (a.x < -2 || a.y < -2 || a.x + a.w > r.width + 2 || a.y + a.h > r.height + 2) issues.push(`a los ${t.toFixed(2)} s el rótulo "${a.n}" se sale del cuadro`);
      for (let j = i + 1; j < ls.length; j++) {
        const b = ls[j];
        const s = interseccionRect(a, b) / Math.max(1, Math.min(areaRect(a), areaRect(b)));
        peorSolape = Math.max(peorSolape, s);
        if (s > LIMITES.solapeEtiquetas) issues.push(`a los ${t.toFixed(2)} s los rótulos "${a.n}" y "${b.n}" se montan (${(s * 100).toFixed(0)} %)`);
      }
      const p = posicionPersonaje(characterPlan, t);
      if (p) {
        const s = interseccionRect(a, {x: p.x, y: p.y, w: p.width, h: p.height}) / Math.max(1, areaRect(a));
        if (s > LIMITES.etiquetaBajoPersonaje) issues.push(`a los ${t.toFixed(2)} s el rótulo "${a.n}" queda bajo el personaje`);
      }
    }
  }
  return {passed: !issues.length, issues: resumir(issues), muestras: filas.length, maxEtiquetas, peorSolape: +peorSolape.toFixed(3)};
}

/** Píxeles de un fotograma renderizado con el lienzo magenta: ¿algún borde deja ver el lienzo? */
export function analizarBordes({width, height, canales, datos}) {
  const magenta = i => datos[i] >= 235 && datos[i + 1] <= 30 && datos[i + 2] >= 235;
  const banda = Math.max(2, Math.round(Math.min(width, height) * .01));
  const fraccion = (x0, y0, x1, y1) => {
    let n = 0, m = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {n++; if (magenta((y * width + x) * canales)) m++;}
    return n ? m / n : 0;
  };
  const lados = {izquierda: fraccion(0, 0, banda, height), derecha: fraccion(width - banda, 0, width, height), arriba: fraccion(0, 0, width, banda), abajo: fraccion(0, height - banda, width, height)};
  const centro = fraccion(Math.round(width * .2), Math.round(height * .2), Math.round(width * .8), Math.round(height * .8));
  // Un fondo translúcido a propósito tiñe todo el cuadro, no solo un borde: eso no es una barra.
  const barras = centro < .02 ? Object.entries(lados).filter(([, f]) => f >= LIMITES.bandaBorde).map(([lado]) => lado) : [];
  return {barras, lados: Object.fromEntries(Object.entries(lados).map(([k, v]) => [k, +v.toFixed(3)])), centro: +centro.toFixed(3)};
}

const resumir = issues => {const u = [...new Set(issues)]; return u.length > 6 ? [...u.slice(0, 6), `… y ${u.length - 6} más`] : u;};

/** PNG de 8 bits (RGB/RGBA, sin entrelazar), como los que escribe Remotion. */
export function leerPNG(buffer) {
  let p = 8, width = 0, height = 0, tipo = 0, prof = 0, entrelazado = 0;
  const idat = [];
  while (p < buffer.length) {
    const len = buffer.readUInt32BE(p), type = buffer.toString('ascii', p + 4, p + 8), data = buffer.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') {width = data.readUInt32BE(0); height = data.readUInt32BE(4); prof = data[8]; tipo = data[9]; entrelazado = data[12];}
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  if (prof !== 8 || ![2, 6].includes(tipo) || entrelazado) throw new Error(`PNG no soportado (profundidad ${prof}, tipo ${tipo})`);
  const canales = tipo === 6 ? 4 : 3, fila = width * canales;
  const raw = inflateSync(Buffer.concat(idat));
  const datos = Buffer.alloc(fila * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (fila + 1)], src = y * (fila + 1) + 1, dst = y * fila;
    for (let x = 0; x < fila; x++) {
      const a = x >= canales ? datos[dst + x - canales] : 0, b = y ? datos[dst - fila + x] : 0, c = x >= canales && y ? datos[dst - fila + x - canales] : 0;
      let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;}
      datos[dst + x] = v & 255;
    }
  }
  return {width, height, canales, datos};
}

// ─────────────────────────────── Sin render ───────────────────────────────

/** Revisa los planes (cámara, personaje, poses) tal como los ejecutará el motor. No necesita Chrome. */
export async function auditoriaEstatica(dir, manifest) {
  const m = await manifestConCamara(dir, manifest);
  const subtitulos = m.captions !== false && !!m.words?.length;
  const poses = Object.keys(m.character?.poses || {});
  const scenes = m.scenes.map((scene, index) => {
    const out = {scene: scene.id, issues: []};
    if (scene.model3d) {
      const camara = auditCameraPlan(scene.cameraPlan || createCameraPlan(scene, index));
      out.camara = {passed: camara.passed, movimientos: camara.movements, tipos: Object.fromEntries(Object.entries(camara.counts).filter(([, n]) => n))};
      out.issues.push(...camara.failures.map(f => `cámara: ${f}`));
    }
    if (scene.characterPlan) {
      out.personaje = auditarPersonaje(scene, m.width, m.height, {subtitulos});
      out.poses = auditarPoses(scene, scene.character?.poses ? Object.keys(scene.character.poses) : poses);
      out.issues.push(...out.personaje.issues.map(i => `personaje: ${i}`), ...out.poses.issues.map(i => `poses: ${i}`));
    }
    out.passed = !out.issues.length;
    return out;
  });
  return {modo: 'estatico', passed: scenes.every(s => s.passed), scenes};
}

// ─────────────────────────────── Con render ───────────────────────────────

/**
 * Renderiza `muestrasPorSeg` fotogramas por segundo de TODAS las escenas (modo centinela + telemetría) y analiza
 * cámara, rótulos, personaje y bordes. Devuelve {passed, scenes:[{scene, passed, issues, camara, etiquetas, bordes}]}.
 */
export async function auditarEscena({dir, manifest, outDir, muestrasPorSeg = 2, scale = .5, serveUrl, gl = perfilActual().remotion.gl, onProgress = () => {}}) {
  const require = createRequire(join(dir, 'package.json'));
  const {bundle} = require('@remotion/bundler');
  const {selectComposition, renderFrames, openBrowser} = require('@remotion/renderer');
  const exe = browserExecutable();
  if (!exe) throw new Error('Hace falta Google Chrome para comprobar las escenas.');
  await fs.mkdir(outDir, {recursive: true});
  serveUrl = serveUrl || await bundle({entryPoint: join(dir, 'src', 'index.tsx'), rootDir: dir, publicDir: join(dir, 'public'), outDir: join(outDir, '.bundle')});
  const m = await manifestConCamara(dir, manifest);
  const estatica = await auditoriaEstatica(dir, manifest);
  const inputProps = {...m, telemetria: true, auditoria: {modo: 'centinela'}};
  const chromiumOptions = {gl};
  const browser = await openBrowser('chrome', {browserExecutable: exe, chromiumOptions, logLevel: 'error'});
  const scenes = [];
  try {
    const composition = await selectComposition({serveUrl, id: 'TramaVideo', inputProps, browserExecutable: exe, chromiumOptions, puppeteerInstance: browser});
    const fps = m.fps, paso = Math.max(1, Math.round(fps / muestrasPorSeg));
    let offset = 0;
    for (const scene of m.scenes) {
      const count = Math.max(1, Math.round(scene.duration * fps));
      const sid = String(scene.id).replace(/[^a-z0-9_-]/gi, '_');
      const sceneDir = join(outDir, sid);
      await fs.rm(sceneDir, {recursive: true, force: true}); await fs.mkdir(sceneDir, {recursive: true});
      const geometria = [], rotulos = [];
      onProgress({scene: scene.id});
      await renderFrames({serveUrl, composition, inputProps, outputDir: sceneDir, imageFormat: 'png', scale, concurrency: 1,
        frameRange: [offset, offset + count - 1], everyNthFrame: paso, browserExecutable: exe, chromiumOptions, puppeteerInstance: browser,
        onStart: () => {}, onFrameUpdate: () => {},
        onBrowserLog: log => {
          const text = String(log.text || '');
          for (const [marca, lista] of [['TRAMA_GEOMETRY ', geometria], ['TRAMA_LABELS ', rotulos]]) {
            const i = text.indexOf(marca);
            if (i >= 0) try {const d = JSON.parse(text.slice(i + marca.length)); if (d.scene === scene.id) lista.push(d);} catch {}
          }
        }});
      const unicos = lista => [...new Map(lista.map(r => [r.frame, r])).values()].sort((a, b) => a.frame - b.frame);
      const frames = (await fs.readdir(sceneDir)).filter(f => f.endsWith('.png')).sort();
      const barras = [];
      for (const [k, f] of frames.entries()) {
        try {
          const b = analizarBordes(leerPNG(await fs.readFile(join(sceneDir, f))));
          if (b.barras.length) barras.push({t: +(k * paso / fps).toFixed(2), lados: b.barras, archivo: join(sceneDir, f)});
        } catch (e) {barras.push({error: e.message});}
      }
      const bordes = {passed: !barras.some(b => b.lados), issues: barras.filter(b => b.lados).slice(0, 4).map(b => `a los ${b.t} s se ve el lienzo por ${b.lados.join(' y ')}: la escena o su fondo se desplazó (barras)`), muestras: frames.length, barras};
      const camara = scene.model3d ? analizarEnfoque(unicos(geometria), {fps, width: m.width, height: m.height, characterPlan: scene.characterPlan}) : null;
      const etiquetas = scene.model3d ? analizarEtiquetas(unicos(rotulos), {fps, characterPlan: scene.characterPlan}) : null;
      const plan = estatica.scenes.find(s => s.scene === scene.id);
      const issues = [...(plan?.issues || []), ...(camara?.issues || []).map(i => `cámara: ${i}`), ...(etiquetas?.issues || []).map(i => `rótulos: ${i}`), ...bordes.issues.map(i => `bordes: ${i}`)];
      scenes.push({scene: scene.id, passed: !issues.length, issues, camara, etiquetas, bordes, personaje: plan?.personaje, poses: plan?.poses});
      offset += count;
    }
  } finally {await browser.close({silent: true}).catch(() => {});}
  const resultado = {modo: 'render', passed: scenes.every(s => s.passed), scenes};
  await fs.writeFile(join(outDir, 'escena.json'), JSON.stringify(resultado, null, 2));
  return resultado;
}
