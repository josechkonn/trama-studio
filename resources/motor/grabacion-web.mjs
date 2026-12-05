// Grabaciones de navegador para los estilos del Laboratorio: la IA planea una captura con pasos (plan de toma) y aquí se graba
// con el mismo Chrome manejado del tutorial web (cursor visible, screencast), un clip por toma, ajustado a su duración.
import fs from 'node:fs';
import path from 'node:path';
import { Navegador, cuadrosAVideo, limpiarCuadros, correr } from './tutorial-web/navegador.mjs';
import { ffmpegBin } from './medicion.mjs';

const espera = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const unaLinea = (t) => String(t ?? '').split('\n')[0].slice(0, 200);

/** Records one web clip of exactly `duracion` seconds. Never throws for a step failure: those come back in `fallos`. */
export async function grabarClipWeb({ url, pasos, duracion, salida, formato = 'vertical', ffmpeg = ffmpegBin(), signal, onEvent = () => {}, navegador = null }) {
  const nav = navegador || new Navegador();
  const propio = !navegador;
  const fallos = [];
  const carpeta = `${salida}.cuadros`;
  try {
    await nav.abrir({ formato });
    await nav.ir(url);
    const t0 = await nav.iniciarGrabacion(carpeta);
    const ahora = () => Date.now() / 1000;
    for (const [i, p] of pasos.entries()) {
      if (signal?.aborted) break;
      if (Number.isFinite(p.t)) await espera((t0 + p.t - ahora()) * 1000);
      try { await nav.paso(p); } catch (e) { fallos.push(`paso ${i + 1} (${p.accion}): ${unaLinea(e.message)}`); }
    }
    await espera((t0 + duracion - ahora()) * 1000);
    const grabado = await nav.detenerGrabacion();
    fs.mkdirSync(path.dirname(salida), { recursive: true });
    const crudo = `${salida}.crudo.mp4`;
    const { duracion: real } = await cuadrosAVideo(carpeta, crudo, { ffmpeg });
    // The clip lasts what the take lasts: stretch or squeeze the real recording to `duracion`, no chapter art.
    await correr(ffmpeg, ['-nostdin', '-v', 'error', '-y', '-i', crudo, '-vf', `setpts=PTS*${(duracion / Math.max(real || grabado.t1 - grabado.t0, 0.1)).toFixed(5)},fps=30,format=yuv420p`,
      '-t', duracion.toFixed(3), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-an', salida], { signal });
    fs.rmSync(crudo, { force: true });
    return { ok: true, salida, fallos };
  } catch (e) {
    fallos.push(unaLinea(e.message));
    onEvent({ type: 'tool_progress', toolId: 't_grabaciones_web', message: `No pude grabar ${path.basename(salida)}: ${unaLinea(e.message)}` });
    return { ok: false, salida, fallos };
  } finally {
    limpiarCuadros(carpeta);
    fs.rmSync(carpeta, { recursive: true, force: true });
    if (propio) await nav.cerrar().catch(() => {});
  }
}

const archivosDePlan = (dirPlanes) => {
  try { return fs.readdirSync(dirPlanes).filter((f) => /^escena-\d+\.json$/.test(f)).sort(); } catch { return []; }
};

/**
 * Records every take resource `captura` with `web` into <carpetaInvestigacion>/recursos/web/<toma>.mp4 and writes `fuente`
 * back to the plan file. A failed clip never fails the production: it keeps `fallo` and the builder uses another resource.
 * One browser serves all the clips, one after another.
 */
export async function grabarCapturasDePlanes({ planes, carpetaInvestigacion, formato, ffmpeg, signal, onEvent = () => {}, grabar = null }) {
  let nav = null;
  const grabarClip = grabar || ((a) => grabarClipWeb({ ...a, navegador: (nav ??= new Navegador()) }));
  const res = { ok: 0, fallidas: 0, reutilizadas: 0 };
  const pendientes = [];
  for (const f of archivosDePlan(planes.dirPlanes)) {
    const archivo = path.join(planes.dirPlanes, f);
    let plan = null;
    try { plan = JSON.parse(fs.readFileSync(archivo, 'utf8')); } catch { continue; }
    for (const toma of plan.tomas || []) for (const r of toma.recursos || []) if (r.tipo === 'captura' && r.web) pendientes.push({ archivo, plan, toma, r });
  }
  if (!pendientes.length) return res;
  const total = pendientes.length;
  onEvent({ type: 'tool_start', tool: { id: 't_grabaciones_web', name: 'Grabar navegador', target: `${total} clips`, status: 'running', input: { clips: total } } });
  try {
    for (const { archivo, plan, toma, r } of pendientes) {
      if (signal?.aborted) break;
      const salida = path.join(carpetaInvestigacion, 'recursos', 'web', `${toma.id}.mp4`);
      if (r.fuente && fs.existsSync(salida)) { res.reutilizadas++; continue; }
      onEvent({ type: 'tool_progress', toolId: 't_grabaciones_web', message: `Grabando ${toma.id} (${r.web.url})` });
      let hecho;
      try { hecho = await grabarClip({ url: r.web.url, pasos: r.web.pasos, duracion: toma.duracion, salida, formato, ffmpeg, signal, onEvent }); }
      catch (e) { hecho = { ok: false, fallos: [unaLinea(e?.message || e)] }; }
      if (hecho.ok && fs.existsSync(salida)) {
        r.fuente = `recursos/web/${toma.id}.mp4`;
        delete r.fallo;
        res.ok++;
      } else {
        delete r.fuente;
        r.fallo = (hecho.fallos || []).join('; ') || 'la grabación no salió';
        res.fallidas++;
        onEvent({ type: 'tool_progress', toolId: 't_grabaciones_web', message: `${toma.id}: no se pudo grabar (${r.fallo}). Se usará otro recurso.` });
      }
      fs.writeFileSync(archivo, `${JSON.stringify(plan, null, 2)}\n`);
    }
  } finally {
    await nav?.cerrar().catch(() => {});
    onEvent({ type: 'tool_complete', toolId: 't_grabaciones_web', output: `${res.ok + res.reutilizadas}/${total} clips de navegador listos${res.fallidas ? ` · ${res.fallidas} sin grabar` : ''}` });
  }
  return res;
}
