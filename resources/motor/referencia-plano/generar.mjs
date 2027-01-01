// Writes the shot references of a project: referencias/P01.svg|png (full sheet), P01_encuadre.png (clean frame) and,
// when asked and an image key exists, P01_ia.png (an illustration that follows the drawn composition), plus indice.json.
import { LUZ_REAL } from '../luz.mjs';
import { existsSync, readFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import { join } from 'node:path';
import { ESCALAS, campoVisual, validarReferencias } from './esquema.mjs';
import { svgReferenciaPlano, svgEncuadre, svgLaminaRodaje, TAMANO_LAMINA, tamanoEncuadre } from './dibujo.mjs';
import { OBJETOS, cargarObjetosDeEstilo } from './objetos.mjs';

import { parsearTablasMarkdown } from '../proceso-estilo.mjs';

export const CARPETA_REFERENCIAS = 'referencias';
const normal = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Takes read from the project's take list (tomas.md: columns «toma», «planos», «fondo…»), so the take sheets always match
 * what the director planned even when the spec does not list them. Shots that are not in the script are reported.
 */
export function tomasDesdeLista(proyectoDir, numeros) {
  const ruta = join(proyectoDir, 'tomas.md');
  if (!existsSync(ruta)) return { tomas: [], avisos: [] };
  const tabla = parsearTablasMarkdown(readFileSync(ruta, 'utf8')).find((t) => t.columnas.some((c) => normal(c) === 'toma'));
  if (!tabla) return { tomas: [], avisos: [] };
  const col = (fila, clave) => { const k = Object.keys(fila).find((c) => normal(c).startsWith(clave)); return k ? String(fila[k]).trim() : ''; };
  const tomas = [], avisos = [];
  for (const fila of tabla.filas) {
    const id = (col(fila, 'toma').match(/T\d{2,3}/i)?.[0] || '').toUpperCase();
    if (!id) continue;
    const pedidos = (col(fila, 'planos').match(/\d+/g) || []).map(Number);
    const planos = pedidos.filter((n) => numeros.includes(n));
    const fuera = pedidos.filter((n) => !numeros.includes(n));
    if (fuera.length) avisos.push(`${id}: los planos ${fuera.join(', ')} de tomas.md no tienen referencia en el guion.`);
    if (!planos.length) continue;
    const fondo = col(fila, 'fondo');
    const posicion = col(fila, 'posicion');
    const pos = (posicion.match(/^P\d{1,2}/i)?.[0] || '').toUpperCase();
    tomas.push({ id, planos, ...(pos ? { posicion: pos, lugarCamara: normal(posicion).replace(/\s+/g, ' ') } : {}), ...(fondo && !/^[—-]+$/.test(fondo) ? { fondo: fondo.slice(0, 120) } : {}), ...(posicion ? { notas: posicion.slice(0, 200) } : {}) });
  }
  return { tomas, avisos };
}
const dos = (n) => String(n).padStart(2, '0');

const ANGULO_EN = {
  normal: 'camera at eye level',
  picado: 'high angle, camera above eye level looking down',
  contrapicado: 'low angle, camera below eye level looking up',
  cenital: 'overhead top-down shot',
  nadir: 'worm\'s-eye view from the floor',
  holandes: 'dutch angle, camera rolled'
};
const ORIENTACION_EN = {
  frente: 'facing the camera',
  'tres-cuartos-izq': 'three-quarter view turned toward frame left',
  'tres-cuartos-der': 'three-quarter view turned toward frame right',
  'perfil-izq': 'in profile looking toward frame left',
  'perfil-der': 'in profile looking toward frame right',
  espalda: 'back to the camera'
};
const LUZ_EN = { izquierda: 'key light from the left', derecha: 'key light from the right', frente: 'soft frontal key light', detras: 'backlight from behind the subject', arriba: 'top light from above' };
const MOV_EN = { 'push-in': 'the camera will slowly push in', 'pull-out': 'the camera will slowly pull out', 'paneo-izq': 'pan to the left', 'paneo-der': 'pan to the right', 'travelling-izq': 'tracking left', 'travelling-der': 'tracking right', 'tilt-arriba': 'tilt up', 'tilt-abajo': 'tilt down', mano: 'subtle handheld', orbita: 'slow orbit' };

const POSE_EN = { teclear: 'typing on the keyboard', clic: 'clicking the mouse with the index finger', sostener: 'holding it', senalar: 'pointing with the index finger', escribir: 'writing with a pen', abiertas: 'open, palms visible' };

function posicionEn(x) {
  if (x < 0.4) return 'on the left third of the frame';
  if (x > 0.6) return 'on the right third of the frame';
  return 'centered in the frame';
}

/** English cinematography prompt for an image model, following the drawn composition. */
export function promptIlustracion(plano, { formato = 'vertical', contexto = '', estiloVisual = '', objetos = OBJETOS } = {}) {
  const e = ESCALAS[plano.escala];
  const aspecto = formato === 'vertical' ? '9:16 vertical' : '16:9 horizontal';
  const campo = campoVisual(plano.lenteMm, formato);
  const sujetos = plano.sujetos.map((s) => {
    const donde = posicionEn(s.x);
    const prof = s.profundidadM > 0 ? `, ${s.profundidadM} m behind the main subject` : s.profundidadM < 0 ? `, ${Math.abs(s.profundidadM)} m in front of the main subject` : '';
    return s.tipo === 'persona'
      ? `a person (${s.etiqueta}) ${s.postura === 'sentado' ? 'seated' : 'standing'}, ${ORIENTACION_EN[s.orientacion]}, ${donde}${prof}`
      : `${objetos[s.forma]?.ingles || s.etiqueta}${s.forma === 'manos' && s.pose ? ` ${POSE_EN[s.pose]}` : ''} (${s.etiqueta}) ${donde}${prof}`;
  });
  const luz = plano.luz ? `${LUZ_EN[plano.luz.lado]}${plano.luz.tipo ? ` (${plano.luz.tipo})` : ''}${plano.luz.kelvin ? `, ${plano.luz.kelvin}K color temperature` : ''}` : 'natural motivated light';
  return [
    `Cinematic film still, ${aspecto} (${formato === 'vertical' ? '9:16' : '16:9'}), ${e.ingles}.`,
    `Shot on a ${plano.lenteMm}mm lens (35mm equivalent, ${Math.round(campo.horizontal)}° horizontal field of view) from ${String(plano.distanciaM).replace(/\.0+$/, '')} m away, ${ANGULO_EN[plano.angulo]}${plano.angulo === 'holandes' ? ` ${plano.inclinacionGrados}°` : ''}, camera height ${plano.alturaCamaraM} m.`,
    sujetos.length ? `In frame: ${sujetos.join('; ')}.` : '',
    `Lighting: ${luz}. ${LUZ_REAL}`,
    plano.zonaTexto !== 'ninguna' ? `Keep the ${plano.zonaTexto === 'izquierda' ? 'left' : plano.zonaTexto === 'derecha' ? 'right' : plano.zonaTexto === 'arriba' ? 'top' : 'bottom'} third clear of people and objects (space for on-screen text).` : '',
    plano.movimiento !== 'fijo' ? `Framed as the first frame of a shot where ${MOV_EN[plano.movimiento]}.` : '',
    plano.accion ? `Action: ${plano.accion}` : '',
    contexto || plano.lugar ? `Setting: ${[plano.lugar, contexto].filter(Boolean).join('. ')}` : '',
    estiloVisual ? `Look: ${estiloVisual}` : '',
    'Match EXACTLY the composition of the attached reference sketch: same subject positions, sizes, headroom and horizon height. Photographic, natural skin, no text, no watermark, no borders.'
  ].filter(Boolean).join(' ');
}

/** Rasterizes SVGs with the system Chrome (same approach as the croquis generator). items: [{svg, salida, ancho, alto}]. */
export async function rasterizarConChrome(items) {
  const [{ chromium }, { candidatosNavegador }] = await Promise.all([import('playwright-core'), import('../plataforma.mjs')]);
  const exe = candidatosNavegador().find((p) => existsSync(p));
  const opciones = { headless: true, args: ['--disable-lcd-text', '--force-color-profile=srgb'] };
  const browser = await chromium.launch({ ...opciones, ...(exe ? { executablePath: exe } : {}) })
    .catch(() => chromium.launch({ ...opciones, channel: 'chrome' }))
    .catch(() => null);
  if (!browser) throw new Error('No se pudo abrir Chrome para dibujar las referencias (instala Google Chrome).');
  try {
    for (const it of items) {
      // A fresh page per image: reusing one across viewport sizes leaves the previous render in the capture.
      const page = await browser.newPage({ viewport: { width: it.ancho, height: it.alto }, deviceScaleFactor: 1 });
      const uri = `data:image/svg+xml;base64,${Buffer.from(it.svg, 'utf8').toString('base64')}`;
      await page.setContent(`<!doctype html><html><body style="margin:0;overflow:hidden"><img src="${uri}" width="${it.ancho}" height="${it.alto}" style="display:block"/></body></html>`, { waitUntil: 'load' });
      await page.screenshot({ path: it.salida, type: 'png' });
      await page.close();
    }
  } finally {
    await browser.close().catch(() => {});
  }
}

/** The project's references index, or { planos: [] }. */
export function leerReferencias(proyectoDir) {
  try {
    const v = JSON.parse(readFileSync(join(proyectoDir, CARPETA_REFERENCIAS, 'indice.json'), 'utf8'));
    return v && Array.isArray(v.planos) ? v : { planos: [] };
  } catch { return { planos: [] }; }
}

/**
 * Validates the spec and writes every shot's sheet and clean frame; with `ia` and an `apiKey`, also an illustration per
 * shot that uses the clean frame as composition reference. A failed illustration is a warning, never a failed sheet.
 */
export async function generarReferencias({ spec, proyectoDir, ia = false, apiKey = '', contexto = '', estiloVisual = '', dirEstilo = '', rasterizar = rasterizarConChrome, generarImagen, signal } = {}) {
  const objetos = { ...OBJETOS, ...cargarObjetosDeEstilo(dirEstilo) };
  let val = validarReferencias(spec, { objetos });
  const deLista = spec && spec.tomas === undefined && val.valido ? tomasDesdeLista(proyectoDir, val.planos.map((p) => p.numero)) : { tomas: [], avisos: [] };
  if (deLista.tomas.length) val = { ...val, tomas: deLista.tomas, avisos: [...val.avisos, ...deLista.avisos] };
  else if (deLista.avisos.length) val = { ...val, avisos: [...val.avisos, ...deLista.avisos] };
  if (!val.valido) throw new Error(`Referencias no válidas: ${val.problemas.join(' ')}`);
  const { formato, titulo, planos, tomas } = val;
  const dir = join(proyectoDir, CARPETA_REFERENCIAS);
  // Illustrations the director drew and registered survive a redraw of the sheets.
  const previas = new Map(leerReferencias(proyectoDir).planos.filter((p) => p.ilustracion && existsSync(join(proyectoDir, p.ilustracion))).map((p) => [p.numero, p.ilustracion]));
  await fs.mkdir(dir, { recursive: true });
  const avisos = [...val.avisos];
  const items = [];
  const salida = planos.map((p) => {
    const base = `P${dos(p.numero)}`;
    const lamina = svgReferenciaPlano(p, { formato, titulo, objetos });
    const encuadre = svgEncuadre(p, { formato, objetos });
    items.push({ svg: lamina, salida: join(dir, `${base}.png`), ...TAMANO_LAMINA });
    items.push({ svg: encuadre, salida: join(dir, `${base}_encuadre.png`), ...tamanoEncuadre(formato) });
    return { p, base, lamina };
  });
  const indiceTomas = tomas.map((t) => {
    // Takes shot from the same camera position are done one after another without moving the phone or the light.
    // Same camera position = the same full description (a handheld «P4» at another distance is another position).
    const mismaPosicion = (o) => (t.lugarCamara && o.lugarCamara ? o.lugarCamara === t.lugarCamara : o.posicion === t.posicion);
    const hermanas = t.posicion ? tomas.filter((o) => o !== t && mismaPosicion(o)).map((o) => o.id) : [];
    const svg = svgLaminaRodaje(t, t.planos.map((n) => planos.find((p) => p.numero === n)), { formato, titulo, objetos, hermanas });
    items.push({ svg, salida: join(dir, `${t.id}.png`), ...TAMANO_LAMINA });
    return { id: t.id, planos: t.planos, ...(t.posicion ? { posicion: t.posicion } : {}), lamina: `${CARPETA_REFERENCIAS}/${t.id}.png` };
  });
  await Promise.all(salida.map(({ base, lamina }) => fs.writeFile(join(dir, `${base}.svg`), lamina, 'utf8')));
  await rasterizar(items);

  const quiereIA = Boolean(ia);
  if (quiereIA && !apiKey) avisos.push('Sin clave de Gemini: solo se dibujaron las láminas (la ilustración IA necesita la clave de Opciones → Voz → Google AI Studio).');
  const generar = generarImagen || (quiereIA && apiKey ? (await import('../laboratorio/demos.mjs')).generarImagenDemo : null);
  const indice = [];
  for (const { p, base } of salida) {
    const entrada = {
      numero: p.numero,
      nombre: p.nombre,
      escala: p.escala,
      escalaNombre: ESCALAS[p.escala].nombre,
      angulo: p.angulo,
      lenteMm: p.lenteMm,
      distanciaM: p.distanciaM,
      alturaCamaraM: p.alturaCamaraM,
      movimiento: p.movimiento,
      lamina: `${CARPETA_REFERENCIAS}/${base}.png`,
      encuadre: `${CARPETA_REFERENCIAS}/${base}_encuadre.png`,
      svg: `${CARPETA_REFERENCIAS}/${base}.svg`
    };
    if (quiereIA && apiKey && generar) {
      try {
        await generar({
          apiKey,
          prompt: promptIlustracion(p, { formato, contexto, estiloVisual, objetos }),
          referencias: [join(dir, `${base}_encuadre.png`)],
          aspecto: formato === 'vertical' ? '9:16' : '16:9',
          salida: join(dir, `${base}_ia.png`),
          signal
        });
        entrada.ilustracion = `${CARPETA_REFERENCIAS}/${base}_ia.png`;
      } catch (e) {
        const motivo = String(e?.message || e).split(apiKey).join('***');
        avisos.push(`Plano ${p.numero}: la ilustración IA falló (${motivo}); la lámina dibujada sí está.`);
      }
    }
    if (!entrada.ilustracion && previas.has(p.numero)) entrada.ilustracion = previas.get(p.numero);
    indice.push(entrada);
  }
  const doc = { titulo, formato, generado: new Date().toISOString(), planos: indice, ...(indiceTomas.length ? { tomas: indiceTomas } : {}), avisos };
  await fs.writeFile(join(dir, 'indice.json'), JSON.stringify(doc, null, 2), 'utf8');
  return { dir, ...doc };
}
