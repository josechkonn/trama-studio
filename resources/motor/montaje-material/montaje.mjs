// Montage engine for styles that record material (cine-director and any Laboratorio style with material/indice.md):
//   prepare  1. reads the technical script (every shot) and material/indice.md, picks the file of each shot and
//               stops listing the missing ones (never an incomplete video)
//            2. transcribes the approved voice and anchors each narrated shot on its first spoken word
//            3. the director looks at a frame strip of every take and picks where each shot starts (material/montaje.json)
//   render   3. cuts each shot from its take (still images held), frames it, freezes the last frame if short
//            4. grades each shot by its scene, adds the cut transitions and in-shot effects (acabado.mjs)
//            5. joins the shots, adds textures and the kinetic subtitles, mixes voice + music + SFX, masters loudness
//            5. publishes render-r<n>/video.mp4 and the project's out/video.mp4
import fs from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { join, isAbsolute, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolverBinario, fueraDelAsar } from '../plataforma.mjs';
import { ffmpegBin, masterVideo } from '../medicion.mjs';
import { estiloUsuarioParaManifest } from '../estilo-usuario-runtime.mjs';
import { tieneCroma } from './croma.mjs';
import { FPS, planosDeGuionTecnico, materialDeIndice, asignarMaterial, cronometrar, aplicarTramos, ritmoLegible, duracionEscena, desplazarVoz, esDigital } from './plan.mjs';
import { paletasDeColor, filtroColor, filtroTexturas, transicionesDe, filtroPlano, frasesDe, tituloDeGuion, subtitulosAss, eventosSonido, composicionDePlano, esTomaEstatica } from './acabado.mjs';
import { usaCineAdaptativo, documentosCine, grafoSubtitulosCine } from './subtitulos-cine.mjs';
import { analizarEspacio } from './espacio.mjs';
import { aplicarEdicion, recortarAlFin } from './edicion.mjs';
import { extraerAudioEscena, componerVozEscena, palabrasDeEscena, fusionarPalabras } from './escena-audio.mjs';
import { dirigirMusica } from './direccion-musical.mjs';
import { mezclarSonido, leerPlan, rutaPlan } from '../sonido/motor.mjs';
import { musicaDePista, pistasDelProyecto, usarPistaDelProyecto } from './musica-auto.mjs';
import { idPerfilConKit } from '../sonido/perfiles.mjs';
import { kitPorDefecto } from '../kit/catalogo.mjs';
import { ajustarDigitales, describirDigital, edicionesVigentes } from '../escena-digital/montaje.mjs';
import { BANDA_SUBTITULOS } from '../escena-digital/esquema.mjs';

const exec = promisify(execFile);
const AQUI = fueraDelAsar(dirname(fileURLToPath(import.meta.url)));
const FUENTES = join(AQUI, 'fuentes');
const SKILLS = join(AQUI, '..', '..', 'skills');
const PERFIL_SONIDO = 'cine-director';
const LIENZOS = { horizontal: { ancho: 1920, alto: 1080 }, vertical: { ancho: 1080, alto: 1920 } };
const IMAGENES = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const fallo = (mensaje, status = 400) => Object.assign(new Error(mensaje), { status });
const redondear = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d;

async function digest(path) { return createHash('sha256').update(await fs.readFile(path)).digest('hex'); }
async function duracion(path) {
  const { stdout } = await exec(resolverBinario('ffprobe'), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', path]);
  const d = Number(stdout.trim());
  return Number.isFinite(d) && d > 0 ? d : 0;
}

/** True when the project carries recorded material and a technical script: it is cut from that material. */
export function usaMontajeMaterial(body = {}) {
  if (!body.researchPath || !(body.estiloUsuarioId || body.estiloUsuario?.id)) return false;
  return existsSync(join(body.researchPath, 'material', 'indice.md')) && existsSync(join(body.researchPath, 'guion.md'));
}

/** Reads script and index and assigns a file to every shot; throws listing the shots without material. */
export async function leerPlanMaterial(researchPath) {
  const planos = planosDeGuionTecnico(await fs.readFile(join(researchPath, 'guion.md'), 'utf8'));
  if (!planos.length) throw fallo('El guion técnico (guion.md) no tiene una tabla de planos con «#», «t» y «narración».');
  const material = materialDeIndice(await fs.readFile(join(researchPath, 'material', 'indice.md'), 'utf8'));
  const existe = (archivo) => existsSync(join(researchPath, 'material', archivo));
  // Only takes that have a processed cutout as an alternative are checked for a green screen.
  const conRecorte = new Set(material.filter((m) => /recorte/.test(m.tipo)).flatMap((m) => m.planos));
  const croma = new Map();
  for (const m of material) {
    if (/rodaje/.test(m.tipo) && m.planos.some((n) => conRecorte.has(n)) && existe(m.archivo) && !croma.has(m.archivo)) {
      croma.set(m.archivo, await tieneCroma(join(researchPath, 'material', m.archivo)).catch(() => false));
    }
  }
  const { asignados, faltan } = asignarMaterial(planos, material, existe, { conCroma: (archivo) => croma.get(archivo) === true });
  if (faltan.length) throw fallo(`No monto el video: faltan planos por grabar o generar. ${faltan.join('; ')}.`);
  return asignados;
}

const TIRA = 8;

/** One strip of evenly spaced frames per take, so the director can see where the usable action is. */
async function hacerTira(fuente, largo, salida) {
  const tiempos = Array.from({ length: TIRA }, (_, i) => redondear((largo * (i + 0.5)) / TIRA, 2));
  await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-i', fuente, '-vf', `fps=${TIRA}/${largo.toFixed(3)},scale=320:-2,tile=${TIRA}x1`, '-frames:v', '1', salida]);
  return tiempos;
}

/**
 * In-points chosen by the director, reused while the shots, files and lengths stay the same.
 * `elegirTramos({researchPath, pedido})` must write material/montaje.json; without it (or if it fails) takes start
 * just after their first frames and the event says so.
 */
const firmaDe = (planos) => createHash('sha256').update(JSON.stringify(planos.map((p) => [p.numero, p.archivo, redondear(p.duracion, 2)]))).digest('hex').slice(0, 16);

// Count encoded frames, rather than trusting the container duration (which includes audio).
// A scene detector also reacts to flashes and animated titles, so only duration failures block export.
export function comprobarCuadros(planos, cuadros, final, total, cortes) {
  let acumulado = 0;
  for (const [i, p] of planos.entries()) {
    const n = cuadros[i];
    acumulado += n;
    if (!Number.isInteger(n) || n < 1 || Math.abs(n - Math.round(p.duracion * FPS)) > 1 ||
        Math.abs(acumulado - Math.round((p.inicio + p.duracion) * FPS)) > 1) {
      throw fallo(`Duración incorrecta en el plano ${p.numero}: ${n} fotogramas para ${p.duracion} s.`, 422);
    }
  }
  if (!Number.isInteger(final) || final < 1 || Math.abs(final - Math.round(total * FPS)) > 1 || Math.abs(final - acumulado) > 1) {
    throw fallo(`Duración final incorrecta: ${final} fotogramas para ${total} s.`, 422);
  }
  const avisos = [];
  for (const t of cortes) {
    const p = planos.find(p => t > p.inicio + 2 / FPS && t < p.inicio + p.duracion - 2 / FPS);
    if (p) avisos.push(`Posible corte dentro del plano ${p.numero} en ${t.toFixed(2)} s.`);
  }
  return avisos;
}

/** The frames of a shot on the grid of the whole montage, so rounding never adds up from one shot to the next. */
export const cuadrosDePlano = (p) => Math.max(1, Math.round((p.inicio + p.duracion) * FPS) - Math.round(p.inicio * FPS));

/**
 * The ffmpeg arguments that cut one shot. The length is asked in frames: with `-t`, a take filmed at another rate (Flow
 * gives 24 fps) comes out one frame short, and several of them leave the video shorter than its voice.
 */
export function argumentosDePlano(p, { fuente, imagen, encuadre, acabado = [] }) {
  const salida = ['-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-frames:v', String(cuadrosDePlano(p))];
  const dur = (p.duracion + 1).toFixed(3);
  return imagen
    ? ['-loop', '1', '-t', dur, '-i', fuente, '-vf', [encuadre, ...acabado].join(','), ...salida]
    // In-point chosen by the director (or just after the first frames); a short take holds its last frame.
    : ['-ss', Number(p.desde || 0).toFixed(2), '-i', fuente, '-vf', ['setpts=PTS-STARTPTS', encuadre, `tpad=stop_mode=clone:stop_duration=${dur}`, ...acabado].join(','), ...salida];
}

async function verificarVideo(video, planos, tramos, total, signal) {
  const cuadros = [];
  for (const tramo of tramos) {
    const { stdout } = await exec(resolverBinario('ffprobe'), ['-v', 'error', '-select_streams', 'v:0',
      '-show_entries', 'stream=nb_frames', '-of', 'default=nw=1:nk=1', tramo], { signal });
    cuadros.push(Number(stdout.trim()));
  }
  const { stdout } = await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-xerror', '-i', video, '-an',
    '-vf', 'scale=320:-2,scdet=threshold=14,metadata=print:key=lavfi.scd.time:file=-',
    '-progress', 'pipe:1', '-f', 'null', '-'], { signal, maxBuffer: 20 * 1024 * 1024 });
  const final = Number([...stdout.matchAll(/^frame=(\d+)/gm)].at(-1)?.[1]);
  const cortes = [...stdout.matchAll(/^lavfi\.scd\.time=([\d.]+)/gm)].map(m => Number(m[1]));
  return comprobarCuadros(planos, cuadros, final, total, cortes);
}

/** The words of the voice-over in montage seconds: the inserted scenes push them later. */
const vozEnMontaje = (words, cortes) => (words || []).map((w) => ({ texto: w.text, t: desplazarVoz(w.start, cortes) }));

/**
 * In-points of the filmed takes. What the creator asked for in the chat (`pedidos`: where the video ends and the visual
 * edits of `digitales`) survives a new pick, and also a director who is missing or fails (`montaje` null).
 */
async function tramosDelDirector({ body, researchPath, planos, digitales, largos, elegirTramos, onEvent, signal }) {
  const destino = join(researchPath, 'material', 'montaje.json');
  const firma = firmaDe(planos);
  let montaje = null;
  try { montaje = JSON.parse(await fs.readFile(destino, 'utf8')); } catch {}
  const { vigentes, avisos } = edicionesVigentes(researchPath, digitales, montaje?.digitales);
  const pedidos = {
    ...(montaje?.fin != null && Number.isFinite(Number(montaje.fin)) ? { fin: Number(montaje.fin) } : {}),
    ...(vigentes.length ? { digitales: vigentes } : {})
  };
  if (montaje?.firma === firma) return { montaje, origen: 'guardado', pedidos, avisos };
  if (!elegirTramos) return { montaje: null, origen: 'sin director', pedidos, avisos };
  const tiras = {};
  try {
    await fs.mkdir(join(researchPath, 'material', 'tiras'), { recursive: true });
    for (const archivo of new Set(planos.map((p) => p.archivo))) {
      if (!largos[archivo]) continue;
      const tira = join('material', 'tiras', `${archivo}.jpg`);
      tiras[archivo] = { tira, tiempos: await hacerTira(join(researchPath, 'material', archivo), largos[archivo], join(researchPath, tira)) };
    }
  } catch (e) {
    if (signal?.aborted) throw e;
    return { montaje: null, origen: `no pude preparar las tiras de fotogramas (${e.message})`, pedidos, avisos };
  }
  const pedido = {
    firma, destino: 'material/montaje.json',
    planos: planos.map((p) => ({ numero: p.numero, archivo: p.archivo, duracion: redondear(p.duracion, 2), largo: redondear(largos[p.archivo] || 0, 2), locucion: p.locucion, accion: p.accion, ...(tiras[p.archivo] || {}) }))
  };
  await fs.writeFile(join(researchPath, 'material', 'montaje-pedido.json'), JSON.stringify(pedido, null, 2));
  // An old choice from another plan must never be read back as the director's answer: only what the creator asked for
  // stays on disk, unsigned, so a cancelled or failed pick does not lose it.
  const soloPedidos = Object.keys(pedidos).length ? JSON.stringify(pedidos, null, 2) : null;
  const dejarPedidos = () => (soloPedidos ? fs.writeFile(destino, soloPedidos) : fs.rm(destino, { force: true }));
  await dejarPedidos();
  try {
    await elegirTramos({ body, researchPath, pedido, onEvent, signal });
    const respuesta = await fs.readFile(destino, 'utf8');
    if (respuesta === soloPedidos) throw new Error('no dejó su respuesta');
    montaje = { ...JSON.parse(respuesta), firma, fin: undefined, digitales: undefined, ...pedidos };
    await fs.writeFile(destino, JSON.stringify(montaje, null, 2));
    return { montaje, origen: 'director', pedidos, avisos };
  } catch (e) {
    await dejarPedidos();
    if (signal?.aborted) throw e;
    return { montaje: null, origen: `el director no eligió (${e.message})`, pedidos, avisos };
  }
}

/**
 * Quick edit of a delivered montage. `editarMontaje({body, researchPath, pedido})` must write material/edicion.json
 * ({planos:[{numero, desde}], musica:'quitar'|'mantener'|'cambiar', pista, fin, noPuedo}); the change is merged into montaje.json and
 * sonido/plan.json. An edit that changes nothing stops here with what the editor could not do, never a same-video render.
 */
async function editarMontajeEntregado({ body, prior, words, total, dir, editarMontaje, onEvent, signal }) {
  const researchPath = body.researchPath;
  const destinoMontaje = join(researchPath, 'material', 'montaje.json');
  const destino = join(researchPath, 'material', 'edicion.json');
  onEvent({ type: 'tool_start', tool: { id: 't_edicion', name: 'Edición rápida', target: 'solo lo que pediste del montaje', status: 'running', input: { notas: body.steeredNotes } } });
  let montaje = {};
  try { montaje = JSON.parse(await fs.readFile(destinoMontaje, 'utf8')); } catch {}
  if (!montaje.firma && prior.firmaTramos) montaje.firma = prior.firmaTramos;
  let tiras = new Map();
  try { tiras = new Map(JSON.parse(await fs.readFile(join(researchPath, 'material', 'montaje-pedido.json'), 'utf8')).planos.map((p) => [p.numero, p])); } catch {}
  let plan = null;
  try { plan = await leerPlan(researchPath); } catch {}
  const musicaActiva = Boolean(plan?.musica?.usar);
  const pistas = await pistasDelProyecto(researchPath);
  // With scene shots the montage is longer than the voice: the editor works on the montage timeline (cuts inserted).
  const cortes = Array.isArray(prior.audio?.cortes) ? prior.audio.cortes : [];
  const voz = vozEnMontaje(words, cortes);
  if (cortes.length) {
    let guardadas = null;
    try { guardadas = JSON.parse(await fs.readFile(join(dir, 'voz', 'palabras-escena.json'), 'utf8')); } catch {}
    const escena = Array.isArray(guardadas) ? guardadas : [];
    // Without the saved transcriptions (older render) the scene dialogue of the script is spread over its shot.
    if (!Array.isArray(guardadas)) {
      for (const p of prior.planos) {
        if (p.audio !== 'escena' || !p.dialogoEscena) continue;
        escena.push({ inicio: p.inicio, duracion: p.duracion, palabras: await palabrasDeEscena({ dialogo: p.dialogoEscena, duracion: p.duracion }) });
      }
    }
    words = fusionarPalabras({ voz: words || [], cortes, escena });
    if (Number.isFinite(Number(prior.audio?.duration)) && prior.audio.duration > 0) total = prior.audio.duration;
  }
  const pedido = {
    destino: 'material/edicion.json',
    notas: body.steeredNotes.map((n) => String(n).slice(0, 2000)),
    historial: Array.isArray(body.historial) ? body.historial.slice(-6).map((t) => String(t).slice(0, 500)) : [],
    duracionVoz: redondear(total, 2),
    fin: montaje.fin != null && Number.isFinite(Number(montaje.fin)) ? Number(montaje.fin) : null,
    musica: { activa: musicaActiva, titulo: plan?.musica?.titulo || plan?.musica?.archivo || null, archivo: plan?.musica?.archivo || null, pistas },
    ffmpeg: ffmpegBin(),
    planos: prior.planos.map((p) => {
      const t = tiras.get(p.numero);
      const digital = esDigital(p) ? describirDigital(researchPath, p, montaje.digitales?.find(d => d.numero === p.numero), voz) : undefined;
      return { digital, tipo: p.tipo, numero: p.numero, archivo: p.archivo, inicio: redondear(p.inicio, 2), duracion: redondear(p.duracion, 2), desde: p.desde, largo: t?.largo, locucion: p.locucion, texto: p.texto, accion: t?.accion, tira: t?.tira, tiempos: t?.tiempos };
    }),
    palabras: (words || []).map((w) => ({ texto: w.text, inicio: redondear(w.start, 2), fin: redondear(w.end, 2) }))
  };
  await fs.writeFile(join(researchPath, 'material', 'edicion-pedido.json'), JSON.stringify(pedido, null, 2));
  await fs.rm(destino, { force: true });
  let edicion;
  try {
    await editarMontaje({ body, researchPath, pedido, onEvent, signal });
    edicion = JSON.parse(await fs.readFile(destino, 'utf8'));
  } catch (e) {
    if (signal?.aborted) throw e;
    throw fallo(`No apliqué ningún cambio: el editor no dejó su respuesta (${e.message}).`, 422);
  }
  const r = aplicarEdicion({ montaje, edicion, planos: pedido.planos, duracionVoz: total, musicaActiva, pistas, pistaActual: plan?.musica?.archivo });
  if (!r.cambios.length) throw fallo(`No apliqué ningún cambio: ${r.avisos.join('; ') || 'el editor no encontró qué cambiar en el montaje'}.`, 422);
  let musicaNueva = null;
  if (r.ponerMusica) {
    try { musicaNueva = await musicaDePista({ researchPath, pista: r.ponerMusica, duracion: r.montaje.fin ?? total, motivo: 'El creador pidió esta canción.' }); }
    catch (e) { throw fallo(`No apliqué ningún cambio: la canción «${r.ponerMusica}» ${e.message}.`, 422); }
  }
  await fs.writeFile(destinoMontaje, JSON.stringify(r.montaje, null, 2));
  if (musicaNueva) await fs.writeFile(rutaPlan(researchPath), JSON.stringify({ estilo: 'cine-director', efectos: {}, ...plan, musica: musicaNueva }, null, 2));
  if (r.quitarMusica) {
    const archivoPlan = join(researchPath, 'sonido', 'plan.json');
    const actual = JSON.parse(await fs.readFile(archivoPlan, 'utf8'));
    actual.musica = { ...actual.musica, usar: false, motivo: 'El creador pidió quitar la música.' };
    await fs.writeFile(archivoPlan, JSON.stringify(actual, null, 2));
  }
  onEvent({ type: 'tool_complete', toolId: 't_edicion', output: `Cambios:\n• ${r.cambios.join('\n• ')}${r.avisos.length ? `\n⚠ ${r.avisos.join('\n⚠ ')}` : ''}` });
}

/** Mode of the video (Pulso, Tensión, Contemplativo) as the script or treatment names it. */
export async function modoDelVideo(researchPath) {
  for (const doc of ['guion.md', 'tratamiento.md']) {
    try {
      const m = (await fs.readFile(join(researchPath, doc), 'utf8')).match(/modo\s+(pulso|tensi[oó]n|contemplativo)/i);
      if (m) return m[1].toLowerCase().startsWith('tens') ? 'tension' : m[1].toLowerCase();
    } catch {}
  }
  return 'pulso';
}

/**
 * `kitDelEstilo(body)` returns the style's resolved kit (kit/catalogo.mjs `resolverKit`); it is stored in the manifest
 * and read by render. Without it the kit is today's behaviour.
 * `elegirMusica({researchPath, modo, duracion, busquedas, signal})` must leave sonido/plan.json with a music bed when the project
 * has none; without it (or if it fails) the video gets voice and effects only and the event says so.
 */
export function crearMontajeMaterial({ dirFor, transcribe, elegirTramos = null, elegirMusica = null, editarMontaje = null, motorTranscripcion = async () => null, kitDelEstilo = async () => kitPorDefecto(), espacio = analizarEspacio }) {
  const ocupados = new Set();

  async function prepare(body = {}, { onEvent = () => {}, signal } = {}) {
    const dir = dirFor(body.projectId, body.workspace || body.customWorkspacePath);
    const conVoz = typeof body.audioPath === 'string' && isAbsolute(body.audioPath) && existsSync(body.audioPath);
    if (!conVoz) {
      // Without a voice-over only a video whose every shot carries its own scene sound can be assembled.
      let todosEscena = false;
      try {
        const planos = planosDeGuionTecnico(await fs.readFile(join(body.researchPath, 'guion.md'), 'utf8'));
        todosEscena = planos.length > 0 && planos.every((p) => p.audio === 'escena');
      } catch {}
      if (!todosEscena) throw fallo('Se requiere la ruta absoluta de la locución aprobada.');
    }
    if (ocupados.has(dir)) throw fallo('El montaje tiene una operación en curso.', 409);
    ocupados.add(dir);
    try {
      await fs.mkdir(join(dir, 'voz'), { recursive: true });
      onEvent({ type: 'tool_start', tool: { id: 't_material', name: 'Material', target: 'material/indice.md + guion técnico', status: 'running', input: {} } });
      const asignados = await leerPlanMaterial(body.researchPath);
      onEvent({ type: 'tool_complete', toolId: 't_material', output: `${asignados.length} planos con su archivo de material.` });

      let prior = null;
      try { prior = JSON.parse(await fs.readFile(join(dir, 'manifest.json'), 'utf8')); } catch {}
      const motor = conVoz ? (await motorTranscripcion(body)) || 'automatica' : 'automatica';
      onEvent({ type: 'tool_start', tool: { id: 't_transcribir', name: 'Transcripción', target: `palabra por palabra sobre tu voz (${motor === 'whisper' ? 'Whisper' : 'automática'})`, status: 'running', input: {} } });
      const huella = conVoz ? await digest(body.audioPath) : null;
      const cache = join(dir, 'voz', 'transcripcion.json');
      let words = null;
      // A cached transcription is reused only for the same voice and the same transcriber.
      try { const c = JSON.parse(await fs.readFile(cache, 'utf8')); if (c.huella === huella && (c.motor || 'automatica') === motor) words = c.words; } catch {}
      if (!conVoz) words = [];
      if (!words) {
        words = await transcribe(body.audioPath, { signal, ...(motor === 'whisper' ? { motor } : {}) });
        await fs.writeFile(cache, JSON.stringify({ huella, motor, words }));
      }
      const ultimoPlano = asignados.at(-1);
      const hayEscena = asignados.some((p) => p.audio === 'escena');
      let total = conVoz ? await duracion(body.audioPath) : Math.max(0, (ultimoPlano?.t ?? 0) + (ultimoPlano?.dur ?? 0));
      if (!total) throw fallo('No se pudo medir la duración de la voz.');
      const totalVoz = conVoz ? total : 0;
      // A change asked in the chat on a delivered video edits the saved montage first; the rest is reused below.
      if (body.regenerate && Array.isArray(body.steeredNotes) && body.steeredNotes.length && editarMontaje && prior?.planos?.length && prior.audio?.sha256 === huella) {
        await editarMontajeEntregado({ body, prior, words, total, dir, editarMontaje, onEvent, signal });
      }
      const kit = (await kitDelEstilo(body).catch(() => null)) || kitPorDefecto();
      const largos = {};
      // A scene-sound shot lasts its own clip segment, so the length of every take is known before the timeline.
      let guardado = null;
      if (hayEscena) {
        for (const archivo of new Set(asignados.map((p) => p.archivo))) largos[archivo] = IMAGENES.has(extname(archivo).toLowerCase()) ? 0 : await duracion(join(body.researchPath, 'material', archivo));
        try { guardado = JSON.parse(await fs.readFile(join(body.researchPath, 'material', 'montaje.json'), 'utf8')); } catch {}
      }
      const armar = (montajeElegido) => {
        const elegidos = new Map((Array.isArray(montajeElegido?.planos) ? montajeElegido.planos : []).map((e) => [e?.numero, e]));
        const entrada = hayEscena
          ? asignados.map((p) => (p.audio === 'escena' ? { ...p, duracionEscena: duracionEscena(p, { largo: largos[p.archivo] || 0, desde: elegidos.get(p.numero)?.desde ?? (largos[p.archivo] > (Number(p.dur) || 2) + 0.2 ? 0.12 : 0), hasta: elegidos.get(p.numero)?.hasta }) } : p))
          : asignados;
        const m = cronometrar(entrada, words, totalVoz || total);
        if (m.total) total = m.total;
        if (kit.ritmo.activo !== false) {
          const legible = ritmoLegible(m.planos, { minimo: kit.ritmo.planoMinimo, narrado: kit.ritmo.narradoMinimo });
          m.planos = legible.planos;
          m.avisos.push(...legible.avisos);
        }
        return m;
      };
      let medido = armar(guardado);
      onEvent({ type: 'tool_complete', toolId: 't_transcribir', output: `${medido.anclados} planos narrados anclados a su palabra.${medido.avisos.length ? `\n⚠ ${medido.avisos.join('\n⚠ ')}` : ''}` });

      onEvent({ type: 'tool_start', tool: { id: 't_tramos', name: 'Tramos', target: 'el director elige el tramo de cada toma', status: 'running', input: {} } });
      for (const archivo of new Set(medido.planos.map((p) => p.archivo))) if (!(archivo in largos)) largos[archivo] = IMAGENES.has(extname(archivo).toLowerCase()) ? 0 : await duracion(join(body.researchPath, 'material', archivo));
      const filmados = medido.planos.filter((p) => !esDigital(p)); // a digital scene always starts at its first frame
      const { montaje, origen, pedidos, avisos: sinEdicion } = await tramosDelDirector({ body, researchPath: body.researchPath, planos: filmados, digitales: medido.planos.filter(esDigital), largos, elegirTramos: filmados.length ? elegirTramos : null, onEvent, signal });
      // The director may end a scene shot (`hasta`) earlier or later than planned: the timeline is laid again with it.
      if (hayEscena && montaje) {
        const antes = medido.planos.filter((p) => p.audio === 'escena').map((p) => p.duracion);
        const nuevo = armar(montaje);
        const despues = nuevo.planos.filter((p) => p.audio === 'escena').map((p) => p.duracion);
        if (antes.some((d, i) => Math.abs(d - despues[i]) > 1e-6)) medido = nuevo;
        else total = medido.total ?? total;
      }
      const tramos = aplicarTramos(medido.planos, montaje, largos);
      medido.avisos.push(...tramos.avisos, ...sinEdicion);
      const fin = pedidos.fin < total ? pedidos.fin : null;
      if (fin !== null) tramos.planos = recortarAlFin(tramos.planos, fin);
      onEvent({ type: 'tool_complete', toolId: 't_tramos', output: montaje ? `Tramos del director (${origen}).${tramos.avisos.length ? `\n⚠ ${tramos.avisos.join('\n⚠ ')}` : ''}` : `⚠ Sin tramos del director (${origen}): cada toma empieza al principio.` });

      const formato = body.format === 'vertical' ? 'vertical' : 'horizontal';
      const digitales = tramos.planos.filter(esDigital);
      if (digitales.length) {
        onEvent({ type: 'tool_start', tool: { id: 't_digital', name: 'Escenas digitales', target: `${digitales.length} en ${formato === 'vertical' ? '9:16' : '16:9'}, al ritmo de tu voz`, status: 'running', input: {} } });
        const r = await ajustarDigitales({ proyecto: body.researchPath, planos: digitales, digitales: pedidos.digitales, palabras: vozEnMontaje(words, medido.cortes), formato, signal });
        medido.avisos.push(...r.avisos);
        for (const p of tramos.planos) if (r.subtitulos.has(p.numero)) p.digital = { subtitulos: r.subtitulos.get(p.numero) };
        onEvent({ type: 'tool_complete', toolId: 't_digital', output: `${r.hechas} ajustadas a la voz, ${digitales.length - r.hechas} sin cambios.${r.avisos.length ? `\n⚠ ${r.avisos.join('\n⚠ ')}` : ''}` });
      }

      onEvent({ type: 'tool_start', tool: { id: 't_musica', name: 'Música', target: 'cama musical bajo tu voz', status: 'running', input: {} } });
      let musica = 'sin música';
      try {
        let plan = await leerPlan(body.researchPath);
        if (!plan?.musica?.usar && !plan?.musica?.motivo && elegirMusica && kit.musica.activo !== false && kit.musica.auto !== false) {
          // The creator's own track wins; the library is only searched when the project has none.
          const propia = await usarPistaDelProyecto({ researchPath: body.researchPath, duracion: total, plan });
          if (!propia) await elegirMusica({ researchPath: body.researchPath, modo: await modoDelVideo(body.researchPath), duracion: total, busquedas: kit.musica.busquedas, signal });
          plan = await leerPlan(body.researchPath);
        }
        musica = plan?.musica?.usar ? `«${plan.musica.titulo || plan.musica.archivo}»` : `sin música (${plan?.musica?.motivo || 'no se eligió pista'})`;
      } catch (e) {
        if (signal?.aborted) throw e;
        musica = `⚠ no pude elegir música (${e.message})`;
      }
      onEvent({ type: 'tool_complete', toolId: 't_musica', output: musica });

      const { ancho, alto } = LIENZOS[formato];
      const manifest = {
        schema: 1, style: 'montaje-material', projectId: body.projectId, projectDir: dir,
        revision: (prior?.revision || 0) + 1, title: String(body.title || 'Video').slice(0, 200),
        format: formato, fps: FPS, width: ancho, height: alto,
        audio: { path: conVoz ? body.audioPath : null, duration: total, sha256: huella, ...(medido.cortes?.length ? { duracionVoz: totalVoz, cortes: medido.cortes } : {}) },
        ...(fin !== null ? { fin } : {}),
        firmaTramos: firmaDe(medido.planos.filter((p) => !esDigital(p))),
        researchPath: body.researchPath,
        kit,
        planos: tramos.planos.map((p) => ({ numero: p.numero, escena: p.escena, archivo: p.archivo, tipo: p.tipo, fuente: p.fuente, inicio: p.inicio, duracion: p.duracion, desde: p.desde, locucion: p.locucion, audio: p.audio || 'off', ...(p.dialogoEscena ? { dialogoEscena: p.dialogoEscena } : {}), movimiento: p.movimiento, texto: p.texto, transicion: p.transicion, ...(p.digital ? { digital: p.digital } : {}) })),
        avisos: medido.avisos,
        production: { status: 'ready', engine: 'montaje-material', alignmentWarning: medido.avisos.length ? `${medido.avisos.length} planos sin anclar` : undefined }
      };
      // Composition monitor compatibility: one minimal scene per shot.
      manifest.scenes = manifest.planos.map((p) => ({ id: `p${String(p.numero).padStart(2, '0')}`, title: `Plano ${p.numero} · ${p.archivo}`, text: p.locucion, duration: p.duracion }));
      if (prior?.render) manifest.render = prior.render;
      const estiloUsuario = estiloUsuarioParaManifest(body, prior);
      if (estiloUsuario) manifest.estiloUsuario = estiloUsuario;
      await fs.writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
      return { success: true, manifest, projectDir: dir };
    } finally { ocupados.delete(dir); }
  }

  async function render(req, res, { manifest, dir, onCancel }) {
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.flushHeaders?.();
    }
    const send = (d) => { if (!res.destroyed) res.write(`data: ${JSON.stringify(d)}\n\n`); };
    const controller = new AbortController();
    onCancel?.(() => controller.abort());
    res.on('close', () => { if (!res.writableEnded) controller.abort(); });
    const correr = (args) => exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', ...args], { signal: controller.signal, maxBuffer: 20 * 1024 * 1024 });
    const trabajo = join(dir, `montaje-${Date.now()}`);
    try {
      if (manifest.audio.path && await digest(manifest.audio.path) !== manifest.audio.sha256) throw fallo('La voz cambió después de preparar el montaje. Prepara de nuevo.', 409);
      await fs.mkdir(trabajo, { recursive: true });
      const { width: ancho, height: alto } = manifest;
      const encuadre = `scale=${ancho}:${alto}:force_original_aspect_ratio=increase,crop=${ancho}:${alto},setsar=1,fps=${FPS}`;
      let paletas = new Map();
      try { paletas = paletasDeColor(await fs.readFile(join(manifest.researchPath, 'color.md'), 'utf8')); } catch {}
      const kit = manifest.kit || kitPorDefecto();
      const transiciones = transicionesDe(manifest.planos, kit.transiciones);
      const total = manifest.fin != null && Number.isFinite(Number(manifest.fin)) ? Number(manifest.fin) : manifest.audio.duration;
      // Every shot is cached by what it is made of: a quick edit re-encodes only the shots it changed.
      const cache = join(dir, 'planos-cache');
      await fs.mkdir(cache, { recursive: true });
      const usados = new Set();
      let reutilizados = 0;
      const tramos = [];
      // A shot is only "stable" for a whole-shot silhouette when it is explicitly locked (or a true still) and its
      // finishing adds no transform that would move the framing inside the shot.
      const estaticas = [];
      for (const [i, p] of manifest.planos.entries()) {
        send({ type: 'progress', stage: 'shots', progress: redondear(0.05 + 0.6 * (i / manifest.planos.length), 2), message: `Plano ${p.numero}: ${p.archivo}` });
        const fuente = join(manifest.researchPath, 'material', p.archivo);
        const imagen = IMAGENES.has(extname(fuente).toLowerCase());
        // Scene grade, then the cut transitions and the in-shot push-in (acabado.mjs).
        // A digital scene already has its final colours and its own movement: neither grade nor push-in on top.
        const digital = esDigital(p);
        const acabado = [...(digital ? [] : filtroColor(paletas.get(p.escena), kit.color)), ...filtroPlano({ duracion: p.duracion, entrada: transiciones[i], salida: transiciones[i + 1] || null, movimiento: digital ? 'fijo' : p.movimiento, imagen, ancho, alto, config: kit.transiciones })];
        estaticas.push(esTomaEstatica(p.movimiento, { imagen, transforma: acabado.some((f) => f.startsWith('scale=')) }));
        const args = argumentosDePlano(p, { fuente, imagen, encuadre, acabado });
        const st = statSync(fuente);
        const clave = createHash('sha256').update(JSON.stringify([st.size, Math.floor(st.mtimeMs), args])).digest('hex').slice(0, 24);
        const salida = join(cache, `${clave}.mp4`);
        if (existsSync(salida)) reutilizados++;
        else {
          const temporal = join(trabajo, `p${String(i).padStart(3, '0')}.mp4`);
          await correr([...args, temporal]);
          await fs.rename(temporal, salida);
        }
        usados.add(`${clave}.mp4`);
        tramos.push(salida);
      }

      // Scene sound: the audio cut with each «escena» shot becomes part of the speech bus and of the subtitles.
      const cortes = Array.isArray(manifest.audio.cortes) ? manifest.audio.cortes : [];
      let voz = manifest.audio.path;
      const palabrasEscena = [];
      if (cortes.length) {
        send({ type: 'progress', stage: 'sound', progress: 0.66, message: 'Sonido de escena: cortando el audio de cada plano' });
        const escenas = new Map();
        const deEscena = cortes.filter((c) => manifest.planos.find((q) => q.numero === c.numero)?.audio === 'escena');
        const avisosEscena = [];
        let hechos = 0;
        for (const c of deEscena) {
          const p = manifest.planos.find((q) => q.numero === c.numero);
          hechos++;
          send({ type: 'progress', stage: 'sound', progress: redondear(0.66 + 0.02 * ((hechos - 1) / deEscena.length), 3), message: `Sonido de escena ${hechos}/${deEscena.length}: plano ${p.numero}` });
          const fuente = join(manifest.researchPath, 'material', p.archivo);
          let r;
          try { r = IMAGENES.has(extname(fuente).toLowerCase()) ? { motivo: 'es una imagen fija' } : await extraerAudioEscena({ fuente, desde: p.desde, dur: p.duracion, salida: join(trabajo, `escena-${p.numero}.wav`), signal: controller.signal }); }
          catch (e) { if (controller.signal.aborted) throw e; r = { motivo: `no pude leer su audio (${e.message})` }; }
          if (!r.archivo) {
            const aviso = `plano ${p.numero}: sin sonido de escena (${r.motivo}); queda en silencio como plano sin voz en off`;
            p.audio = 'off';
            // The slot stays on the timeline (it still shifts the voice-over) but it carries no audio.
            c.sinAudio = true;
            manifest.avisos = [...(manifest.avisos || []).filter((a) => a !== aviso), aviso];
            continue;
          }
          escenas.set(p.numero, r);
          palabrasEscena.push({ inicio: p.inicio, duracion: p.duracion, palabras: await palabrasDeEscena({ archivo: r.archivo, dialogo: p.dialogoEscena, duracion: p.duracion, numero: p.numero, avisos: avisosEscena, signal: controller.signal, transcribe: (a, o) => transcribe(a, o) }) });
        }
        for (const a of avisosEscena) if (!(manifest.avisos || []).includes(a)) manifest.avisos = [...(manifest.avisos || []), a];
        // The edit assistant reads these to keep its words on the montage timeline.
        await fs.mkdir(join(dir, 'voz'), { recursive: true });
        await fs.writeFile(join(dir, 'voz', 'palabras-escena.json'), JSON.stringify(palabrasEscena));
        // Kept beside the voice so the composite speech can be listened to and audited.
        voz = join(dir, 'voz', 'voz-compuesta.wav');
        await fs.mkdir(join(dir, 'voz'), { recursive: true });
        await componerVozEscena({ voz: manifest.audio.path, duracionVoz: manifest.audio.duracionVoz || 0, cortes, escenas, salida: voz, signal: controller.signal });
      }

      send({ type: 'progress', stage: 'subtitles', progress: 0.68, message: 'Subtítulos cinéticos sobre tu voz' });
      let frases = [];
      let palabrasVoz = [];
      try {
        const cache = JSON.parse(await fs.readFile(join(dir, 'voz', 'transcripcion.json'), 'utf8'));
        if (cache.huella === manifest.audio.sha256) palabrasVoz = cache.words || [];
      } catch {}
      if (cortes.length) frases = frasesDe(fusionarPalabras({ voz: palabrasVoz, cortes, escena: palabrasEscena }), manifest.planos, kit.subtitulos);
      else frases = frasesDe(palabrasVoz, manifest.planos, kit.subtitulos);
      // A digital scene writes its own words: no subtitle or title over it, unless the scene left the band for them.
      frases = frases.filter((f) => { const p = manifest.planos[f.plano]; return !(p && esDigital(p) && !p.digital?.subtitulos); });
      const titulos = manifest.planos.flatMap((p, i) => {
        if (esDigital(p)) return [];
        const t = tituloDeGuion(p.texto);
        return t ? [{ ...t, plano: i, inicio: p.inicio, fin: p.inicio + p.duracion }] : [];
      });
      // Where the subject is in each shot (one frame from its middle), so the words go in the free space around it.
      send({ type: 'progress', stage: 'subtitles', progress: 0.7, message: 'Buscando el espacio libre de cada plano' });
      const cine = usaCineAdaptativo({ estiloId: manifest.estiloUsuario?.id, subtitulos: kit.subtitulos });
      const estatica = estaticas;
      let composiciones = manifest.planos.map((_, i) => composicionDePlano(null, manifest.format, { estable: estatica[i] }));
      try {
        const frames = [];
        for (const [i, salida] of tramos.entries()) {
          const frame = join(trabajo, `espacio-${String(i).padStart(3, '0')}.jpg`);
          await correr(['-ss', (manifest.planos[i].duracion / 2).toFixed(3), '-i', salida, '-frames:v', '1', '-vf', 'scale=640:-2', frame]);
          frames.push(frame);
        }
        const analisis = await espacio(frames, { signal: controller.signal });
        composiciones = analisis.map((a, i) => {
          if (esDigital(manifest.planos[i])) { const { x0, y0, x1, y1 } = BANDA_SUBTITULOS[manifest.format]; return { ...composicionDePlano(null, manifest.format), cajas: [{ x0, y0, x1, y1, alinear: 'centro' }] }; }
          const comp = composicionDePlano(a, manifest.format, { estable: estatica[i] });
          if (!cine) return comp;
          const plano = manifest.planos[i] || {};
          return {
            ...comp,
            ...(Array.isArray(a?.fondo) ? { fondo: a.fondo } : {}),
            ...(Number.isFinite(a?.cobertura) ? { cobertura: a.cobertura } : {}),
            ...(plano.fuente ? { fuente: plano.fuente } : {}),
            ...(plano.tipo ? { tipo: plano.tipo } : {}),
            ...(IMAGENES.has(extname(plano.archivo || '').toLowerCase()) ? { imagen: true } : {})
          };
        });
      } catch (e) {
        if (controller.signal.aborted) throw e;
        manifest.avisos = [...(manifest.avisos || []), `subtítulos en la franja inferior: no pude analizar los planos (${e.message})`];
      }
      await fs.cp(FUENTES, join(trabajo, 'fuentes'), { recursive: true });
      // The adaptive Cine treatments are gated by the exact Cine style (an older kit without the flag still gets them).
      const docs = cine ? documentosCine({ frases, titulos, composiciones, ancho, alto, config: kit.subtitulos }) : null;
      const ass = docs ? docs.principal : subtitulosAss({ frases, titulos, composiciones, ancho, alto, config: kit.subtitulos });
      await fs.writeFile(join(trabajo, 'subtitulos.ass'), ass);
      // The rare glyph knockout needs the rear ink and its halo as their own feeds; with no eligible event the graph
      // stays the single clean feed, so the common Cine output is byte for byte the one it was.
      const recortes = docs?.recortes || 0;
      if (recortes) {
        await fs.writeFile(join(trabajo, 'subtitulos-trasero.ass'), docs.trasero);
        await fs.writeFile(join(trabajo, 'subtitulos-mascara.ass'), docs.mascara);
      }
      const grafoSubtitulos = grafoSubtitulosCine({ texturas: filtroTexturas(kit.color), ancho, alto, fps: FPS, recortes });

      send({ type: 'progress', stage: 'join', progress: 0.74, message: 'Uniendo planos con textura y subtítulos' });
      const lista = join(trabajo, 'lista.txt');
      await fs.writeFile(lista, tramos.map((t) => `file '${t.replace(/'/g, "'\\''")}'`).join('\n'));
      const soloVideo = join(trabajo, 'video-solo.mp4');
      // Relative paths: the subtitle filter runs inside the work folder, so no path needs filter escaping.
      await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', 'lista.txt',
        '-filter_complex', grafoSubtitulos, '-map', '[v]', '-an',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS),
        '-t', total.toFixed(3), soloVideo], { cwd: trabajo, signal: controller.signal, maxBuffer: 20 * 1024 * 1024 });

      send({ type: 'progress', stage: 'sound', progress: 0.85, message: 'Mezclando voz, música y efectos' });
      const crudo = join(trabajo, 'crudo.mkv');
      const archivoDireccion = join(manifest.researchPath, 'sonido', 'eventos.json');
      const direccion = existsSync(archivoDireccion) ? JSON.parse(await fs.readFile(archivoDireccion, 'utf8')) : undefined;
      const sonido = await mezclarSonido({
        direccion: dirigirMusica(manifest.planos),
        estilo: idPerfilConKit(PERFIL_SONIDO, kit), proyecto: manifest.researchPath, skillsDir: SKILLS, soloVideo, voz,
        eventos: eventosSonido({ planos: manifest.planos, transiciones, frases, config: kit.sfx, direccion }), total, trabajo, salida: crudo, fps: FPS
      });
      send({ type: 'progress', stage: 'master', progress: 0.92, message: 'Masterizando sonoridad' });
      const salidaDir = join(dir, `render-r${manifest.revision}-${Date.now()}`);
      await fs.mkdir(salidaDir, { recursive: true });
      // The readable track travels beside the video (only the spoken ink, never geometry or decoration), so a later
      // audit of the reading (T6) does not have to guess which events are words.
      if (docs) await fs.writeFile(join(salidaDir, 'subtitulos-lectura.ass'), docs.lectura);
      if (sonido.musica?.direccion) {
        await fs.copyFile(join(trabajo, 'sonido-informe.json'), join(salidaDir, 'sonido-informe.json'));
      }
      const videoPath = join(salidaDir, 'video.mp4');
      const sonoridad = await masterVideo(crudo, videoPath, { lufs: -14, peak: -1.5, signal: controller.signal });
      send({ type: 'progress', stage: 'verify', progress: 0.97, message: 'Verificando fotogramas, cortes y duración de cada plano' });
      const avisosVideo = await verificarVideo(videoPath, manifest.planos, tramos, total, controller.signal);
      for (const message of avisosVideo) send({ type: 'progress', stage: 'verify', progress: 0.97, message });
      const out = join(manifest.researchPath, 'out');
      await fs.mkdir(out, { recursive: true });
      await fs.copyFile(videoPath, join(out, 'video.mp4'));
      const data = {
        videoPath, videoUrl: `/api/workspace/file?path=${encodeURIComponent(videoPath)}`,
        duration: await duracion(videoPath), engine: 'montaje-material', fps: FPS, width: ancho, height: alto,
        sizeBytes: statSync(videoPath).size, revision: manifest.revision, exportedAt: new Date().toISOString(), planosReutilizados: reutilizados,
        loudness: sonoridad, avisos: [...manifest.avisos, ...avisosVideo, ...sonido.avisos, ...sonido.errores],
        sonido: { musica: sonido.musica?.titulo || sonido.musica?.archivo || null, efectos: sonido.colocados, subtitulos: frases.length, titulos: titulos.length }, audioPath: manifest.audio.path, previewOnly: false
      };
      manifest.render = data;
      await fs.writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
      // Only the shots of the current cut stay cached.
      for (const f of await fs.readdir(cache)) if (!usados.has(f)) await fs.rm(join(cache, f), { force: true });
      send({ type: 'done', ...data });
    } catch (e) {
      send({ type: 'error', message: e.message, cancelled: controller.signal.aborted });
    } finally {
      res.end();
      await fs.rm(trabajo, { recursive: true, force: true }).catch(() => {});
    }
  }

  return { prepare, render };
}
