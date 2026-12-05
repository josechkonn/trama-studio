// "Prueba real" of a Laboratorio style: an agent produces a short sample video following the DRAFT package
// (the same way the studio director runs a user style in production), the visual critic judges the render,
// and on failure the style architect fixes the package before the next round. A style is only proven when
// a round is approved for the exact package contents (hash) that will be published.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

export const RONDAS_POR_DEFECTO = 3;
export const RONDAS_MAXIMAS = 5;
const IGNORADOS_HASH = new Set(['prueba-visual.svg', 'prueba-visual.html']);

function listar(dir, base = dir) {
  let entradas = [];
  try { entradas = readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  return entradas.flatMap((e) => {
    if (e.name.startsWith('.')) return [];
    const abs = join(dir, e.name);
    if (e.isDirectory()) return listar(abs, base);
    return e.isFile() ? [abs.slice(base.length + 1).replace(/\\/g, '/')] : [];
  }).sort();
}

/** Fingerprint of what gets published: every package file (path + bytes), minus the synthetic preview. */
export function hashPaqueteEstilo(dir) {
  const h = createHash('sha256');
  for (const rel of listar(dir)) {
    if (IGNORADOS_HASH.has(rel)) continue;
    h.update(rel).update('\0').update(readFileSync(join(dir, rel))).update('\0');
  }
  return h.digest('hex');
}

/** Rounds live next to the package, never inside it, so they are not published. */
export const carpetaPruebas = (paqueteDir) => join(dirname(paqueteDir), 'pruebas');

export function siguienteRonda(paqueteDir) {
  const usadas = listarRondas(paqueteDir);
  return (usadas.length ? Math.max(...usadas) : 0) + 1;
}

function listarRondas(paqueteDir) {
  try {
    return readdirSync(carpetaPruebas(paqueteDir)).map((n) => /^r(\d+)$/.exec(n)?.[1]).filter(Boolean).map(Number);
  } catch { return []; }
}

/** Copies sample material into the round so the producing agent works on its own files. */
export function prepararRonda(paqueteDir, ronda, material = []) {
  const dir = join(carpetaPruebas(paqueteDir), `r${ronda}`);
  const destino = join(dir, 'material');
  mkdirSync(destino, { recursive: true });
  mkdirSync(join(dir, 'out'), { recursive: true });
  const copiados = [];
  for (const ruta of material) {
    try {
      if (!ruta || !existsSync(ruta) || !statSync(ruta).isFile()) continue;
      const nombre = basename(ruta);
      copyFileSync(ruta, join(destino, nombre));
      copiados.push(`material/${nombre}`);
    } catch {}
  }
  return { dir, material: copiados };
}

/** The rendered sample: out/video.mp4, else the newest .mp4 under out/. */
export function encontrarVideoPrueba(dirRonda) {
  const fijo = join(dirRonda, 'out', 'video.mp4');
  if (existsSync(fijo)) return fijo;
  const mp4 = listar(join(dirRonda, 'out')).filter((r) => r.toLowerCase().endsWith('.mp4'))
    .map((r) => join(dirRonda, 'out', r))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return mp4[0] || fijo;
}

export function promptProduccionPrueba({ manifest = {}, paqueteDir, motorDir = '', brief = '', formato = 'vertical', material = [], rondaAnterior = null }) {
  const tema = brief || `un video corto que luzca lo mejor del estilo «${manifest.nombre || 'nuevo'}» con un tema que le quede natural`;
  const listaMaterial = material.length ? material.map((m) => `- ${m}`).join('\n') : '- (no hay material: si el estilo necesita grabaciones, consigue sustitutos razonables y dilo en NOTAS.md)';
  return `Eres el director de TRAMA Studio produciendo un VIDEO DE PRUEBA con el estilo «${manifest.nombre || manifest.id || 'en diseño'}» (motor base: ${manifest.motorBase || 'libre'}).
Es una prueba automática del estilo: nadie va a aprobar etapas, así que toma tú cada decisión como lo haría un buen director, siguiendo el paquete.

PAQUETE DEL ESTILO (solo lectura, NO lo modifiques): ${paqueteDir}
- Lee SKILL.md y manifest.json, y cada archivo que citan sus etapas y secciones (reglas, plantillas, recursos, checks).
- Recorre sus etapas en orden y deja sus archivos "listo" en esta carpeta. Si una sección es un check ejecutable, córrelo desde esta carpeta y corrige hasta que pase.
${motorDir ? `- Herramientas del motor de TRAMA (scripts, runtime de render, ffmpeg): ${motorDir}\n` : ''}
ENCARGO: ${tema}
- Duración: entre 10 y 20 segundos. Formato: ${formato === 'horizontal' ? 'horizontal 1920x1080' : 'vertical 1080x1920'}.
- Material disponible en esta carpeta:
${listaMaterial}
${rondaAnterior ? `\nLA RONDA ANTERIOR FUE REPROBADA POR EL CRÍTICO (el paquete ya se corrigió; asegúrate de que estos problemas no vuelvan):\n${rondaAnterior}\n` : ''}
ENTREGA (en esta carpeta de trabajo):
1. out/video.mp4 renderizado de verdad, con audio.
2. NOTAS.md: por cada plano, su escala/encuadre, por qué se corta donde se corta, qué toma o momento del material usaste y por qué, y qué música/sonido elegiste y por qué.

DISCIPLINA DE EJECUCIÓN (para no desperdiciar turnos ni contexto):
- Agrupa comandos de shell relacionados en una sola llamada (no gastes un turno por cada ls, mkdir, ffmpeg o check).
- Si necesitas revisar fotogramas, genera y lee UNA hoja de contactos (tile) en vez de abrir decenas de imágenes sueltas.
- Reutiliza las herramientas del paquete y del motor antes de escribir scripts desde cero.

Devuelve SOLO este JSON: {"respuesta": "qué hiciste en dos frases", "video": "out/video.mp4"}`;
}

export function promptCorreccionDesdeCritica(veredicto) {
  const fallos = (veredicto.fallos || []).map((f) => `- [${f.criterio}] (${f.severidad}${Number.isFinite(f.t) ? `, en ${Math.round(f.t * 10) / 10} s` : ''}) ${f.problema}${f.arreglo ? ` → regla propuesta: ${f.arreglo}` : ''}`).join('\n');
  return `El crítico visual REPROBÓ el video de prueba real de este estilo (ronda ${veredicto.ronda ?? '?'}, puntaje ${veredicto.puntaje}/10).
Resumen del crítico: ${veredicto.resumen || '(sin resumen)'}

Fallos:
${fallos || '- (sin fallos detallados)'}

Corrige el PAQUETE del estilo para que la CAUSA de cada fallo no se repita en ningún video hecho con él: reglas concretas y comprobables en las skills, plantillas que obliguen a decidir encuadre, corte, toma y música con criterio, y checks que lo midan cuando se pueda. No parches solo esta prueba ni bajes la exigencia del crítico. Si una regla del paquete describe algo que el motor no puede ejecutar, reescríbela en términos que sí se vean en pantalla.`;
}

const recortar = (s, n) => (s && s.length > n ? `${s.slice(0, n)}…` : s || '');

/**
 * Runs rounds until approval or `rondas` is exhausted. Side effects are injected:
 *   producir({ronda, dir, material, rondaAnterior}) → agent call that renders dir/out/video.mp4
 *   criticar({ronda, dir, video, notas}) → normalized verdict (critico-visual)
 *   corregir(veredicto) → architect turn that edits the package
 *   sincronizar() → materializes the draft so the hash matches what publishing writes
 *   alRonda(registro) / alFase(fase, mensaje) → progress
 */
export async function correrPruebaReal({ paqueteDir, rondas = RONDAS_POR_DEFECTO, material = [], producir, criticar, corregir, sincronizar = () => {}, alRonda = () => {}, alFase = () => {} }) {
  const total = Math.max(1, Math.min(RONDAS_MAXIMAS, Number(rondas) || RONDAS_POR_DEFECTO));
  const registro = [];
  let rondaAnterior = null;
  for (let i = 0; i < total; i++) {
    sincronizar(); // the producer must read the package exactly as it will be published
    const ronda = siguienteRonda(paqueteDir);
    const preparada = prepararRonda(paqueteDir, ronda, material);
    alFase('produciendo', `Ronda ${i + 1}/${total}: produciendo el video de prueba…`);
    await producir({ ronda, dir: preparada.dir, material: preparada.material, rondaAnterior });
    const video = encontrarVideoPrueba(preparada.dir);
    const notasRuta = join(preparada.dir, 'NOTAS.md');
    const notas = existsSync(notasRuta) ? readFileSync(notasRuta, 'utf8') : '';
    alFase('criticando', `Ronda ${i + 1}/${total}: el crítico está mirando el video…`);
    const veredicto = await criticar({ ronda, dir: preparada.dir, video, notas });
    sincronizar();
    const entrada = { ...veredicto, ronda, dir: preparada.dir, hash: hashPaqueteEstilo(paqueteDir), fecha: new Date().toISOString() };
    registro.push(entrada);
    alRonda(entrada, registro);
    if (entrada.aprobado || i === total - 1) break;
    alFase('corrigiendo', `Ronda ${i + 1}/${total} reprobada: corrigiendo el paquete del estilo…`);
    await corregir(entrada);
    rondaAnterior = recortar((veredicto.fallos || []).map((f) => `- [${f.criterio}] ${f.problema}`).join('\n'), 3000);
  }
  return registro;
}

/** What the session stores: the last round decides, the history stays for the UI. */
export function resumenPruebaReal(registro) {
  const ultima = registro.at(-1) || {};
  const compacta = ({ ronda, aprobado, puntaje, fallos, resumen, video, hoja, onda, hash, fecha }) => ({ ronda, aprobado, puntaje, fallos, resumen, video, hoja, onda, hash, fecha });
  return { ...compacta(ultima), rondas: registro.map(compacta) };
}

export function mensajeRonda(entrada, total) {
  const cab = entrada.aprobado
    ? `✅ **Prueba real aprobada** (ronda ${entrada.ronda}, ${entrada.puntaje}/10).`
    : `❌ **Prueba real reprobada** (ronda ${entrada.ronda}${total ? ` de ${total}` : ''}, ${entrada.puntaje}/10).`;
  const fallos = (entrada.fallos || []).slice(0, 8).map((f) => `- **${f.severidad}** · [${f.criterio}]${Number.isFinite(f.t) ? ` ${Math.round(f.t * 10) / 10} s` : ''}: ${f.problema}`).join('\n');
  return `${cab}\n\n${entrada.resumen || ''}${fallos ? `\n\n${fallos}` : ''}`;
}
