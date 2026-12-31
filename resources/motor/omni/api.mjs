// Gemini Omni through Google's official Interactions API: make a clip from text or images, or edit a filmed take.
// Docs: aistudio.google.com/docs/omni, /docs/files and /docs/api-errors.
import { createWriteStream, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { FORMATOS, MODELO_API, redondear } from './costos.mjs';
import { ErrorOmni } from './errores.mjs';

const RAIZ = 'https://generativelanguage.googleapis.com';
const MINUTO = 60_000;
const ESPERA_ARCHIVO = 5000;
const MAX_ESPERAS = 120;
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm' };
export const mimeDe = (ruta) => MIME[extname(ruta).toLowerCase()] || null;

/** Body of POST /v1beta/interactions. An edit keeps the length and frame of the take, so it sends neither. */
export function cuerpoInteraccion({ prompt, segundos, resolucion = '720p', formato = 'vertical', imagenes = [], modo = 'referencias', videoUri = null }) {
  const texto = { type: 'text', text: prompt };
  const fotos = imagenes.map((i) => ({ type: 'image', ...i }));
  const tarea = (task) => ({ generation_config: { video_config: { task } } });
  if (videoUri) return { model: MODELO_API, input: [{ type: 'video', uri: videoUri }, ...fotos, texto], response_format: { type: 'video', delivery: 'uri' }, ...tarea('edit') };
  const response_format = { type: 'video', delivery: 'uri', aspect_ratio: FORMATOS[formato] || FORMATOS.vertical, resolution: resolucion, duration: `${Math.ceil(segundos)}s` };
  if (!imagenes.length) return { model: MODELO_API, input: prompt, response_format };
  return { model: MODELO_API, input: [...fotos, texto], response_format, ...tarea(modo === 'cuadros' ? 'image_to_video' : 'reference_to_video') };
}

/** Next midnight in California, when Google renews the daily limits. */
export function medianochePacifico(t) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(t)).map((p) => [p.type, Number(p.value)]));
  return Math.floor(t / 1000) * 1000 + (86400 - (partes.hour * 3600 + partes.minute * 60 + partes.second)) * 1000;
}

const RECHAZOS = /safety|prohibited|recitation|content_blocked|image_safety|policy|violat/i;

export function errorDeApi(status, cuerpo, ahora = Date.now()) {
  const codigo = String(cuerpo?.error?.code ?? '');
  const mensaje = String(cuerpo?.error?.message || '').slice(0, 300);
  const dicho = mensaje ? `: ${mensaje}` : '.';
  if (status === 402) return new ErrorOmni('saldo', `La clave se quedó sin saldo prepagado en Google${dicho}`);
  if (status === 401 || status === 403) return new ErrorOmni('sesion', `Google no aceptó la clave${dicho}`);
  if (status === 429) {
    const diario = /quota_exceeded/.test(codigo) || /daily|per day/i.test(mensaje);
    const gasto = /spend/i.test(mensaje);
    return new ErrorOmni('limite', `Límite ${diario ? 'diario' : 'por minuto'} de Google${dicho}`, { hasta: diario ? medianochePacifico(ahora) : ahora + (gasto ? 10 * MINUTO : MINUTO) });
  }
  if (status >= 500) return new ErrorOmni('red', `Google respondió ${status}${dicho}`);
  return new ErrorOmni(RECHAZOS.test(`${codigo} ${mensaje}`) ? 'rechazo' : 'pedido', `Google no aceptó el pedido${dicho}`);
}

/** Dollars actually charged, from the tokens the answer reports; null when it does not say. */
export function usdDeUso(uso) {
  const video = (uso?.output_tokens_by_modality || []).find((m) => /video/i.test(m.modality))?.tokens;
  return video ? redondear((video * 12 + (uso.total_input_tokens || 0) * 1.5) / 1e6, 4) : null;
}

const dormir = (ms, signal) => new Promise((ok, mal) => {
  const t = setTimeout(ok, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); mal(new ErrorOmni('pedido', 'Cancelado.')); }, { once: true });
});

/** Makes or edits a clip and leaves it in `destino`. Returns { usd } with the real cost when Google reports it. */
export async function generarConApi({ clave, pedido, destino, fetchImpl = fetch, pausa = dormir, signal, ahora = Date.now }) {
  // The key travels only in the header and only to Google's API host: a download that jumps elsewhere is followed without it.
  const pedir = async (url, init = {}) => {
    if (new URL(url).origin !== RAIZ) throw new ErrorOmni('incierto', 'Google devolvió una dirección de descarga que no es de su API; no envié la clave. El clip quedó en tu cuenta.');
    let r = await fetchImpl(url, { ...init, signal, redirect: 'manual', headers: { 'x-goog-api-key': clave, ...(init.headers || {}) } });
    for (let saltos = 0, desde = url; !init.method && saltos < 5 && r.status >= 300 && r.status < 400 && r.headers.get('location'); saltos++) {
      desde = new URL(r.headers.get('location'), desde).href;
      if (!desde.startsWith('https:')) break;
      r = await fetchImpl(desde, { signal, redirect: 'manual' });
    }
    return r;
  };
  const leer = async (r) => { const c = await r.json().catch(() => ({})); if (!r.ok) throw errorDeApi(r.status, c, ahora()); return c; };
  const antes = async (fn) => { try { return await fn(); } catch (e) { throw e instanceof ErrorOmni ? e : new ErrorOmni(signal?.aborted ? 'pedido' : 'red', signal?.aborted ? 'Cancelado.' : `Sin conexión con Google antes de pedir el clip (${e.message}). No se gastó nada.`); } };
  const listo = async (nombre) => {
    for (let i = 0; i < MAX_ESPERAS; i++) {
      const { state, error } = await leer(await pedir(`${RAIZ}/v1beta/${nombre}`));
      if (!state || state === 'ACTIVE') return;
      if (state === 'FAILED') throw new ErrorOmni('rechazo', `Google no pudo terminar el video${error?.message ? `: ${error.message}` : '.'}`);
      await pausa(ESPERA_ARCHIVO, signal);
    }
    throw new ErrorOmni('incierto', 'Google tardó demasiado en entregar el video. Puede haberse cobrado: revísalo antes de repetirlo.');
  };

  const cuerpo = await antes(async () => {
    const leerImagenes = (rutas) => rutas.map((r) => ({ data: readFileSync(r).toString('base64'), mime_type: mimeDe(r) }));
    if (pedido.video) {
      const mime = mimeDe(pedido.video);
      const inicio = await pedir(`${RAIZ}/upload/v1beta/files`, {
        method: 'POST', body: JSON.stringify({ file: { display_name: 'take' } }),
        headers: { 'Content-Type': 'application/json', 'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start', 'X-Goog-Upload-Header-Content-Length': String(statSync(pedido.video).size), 'X-Goog-Upload-Header-Content-Type': mime }
      });
      if (!inicio.ok) await leer(inicio);
      const subida = inicio.headers.get('x-goog-upload-url');
      if (!subida) throw new ErrorOmni('red', 'Google no abrió la subida de la toma. No se gastó nada.');
      const { file } = await leer(await pedir(subida, { method: 'POST', body: readFileSync(pedido.video), headers: { 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' } }));
      if (file?.state !== 'ACTIVE') await listo(file.name);
      return cuerpoInteraccion({ ...pedido, videoUri: file.uri, imagenes: leerImagenes(pedido.referencias || []) });
    }
    const cuadros = [pedido.primerCuadro, pedido.ultimoCuadro].filter(Boolean);
    const imagenes = leerImagenes(cuadros.length ? cuadros : pedido.referencias || []);
    return cuerpoInteraccion({ ...pedido, imagenes, modo: cuadros.length ? 'cuadros' : 'referencias' });
  });

  let respuesta;
  for (let intento = 1; ; intento++) {
    let r;
    try { r = await pedir(`${RAIZ}/v1beta/interactions`, { method: 'POST', body: JSON.stringify(cuerpo), headers: { 'Content-Type': 'application/json' } }); }
    // The request left and the answer never came: Google may have made it and charged it.
    catch (e) { throw e instanceof ErrorOmni ? e : new ErrorOmni('incierto', `Se cortó la conexión con Google mientras generaba (${e.message}). Puede haberse cobrado: no lo repito solo.`); }
    if (r.ok) {
      try { respuesta = await r.json(); break; }
      catch (e) { throw new ErrorOmni('incierto', `La respuesta de Google llegó cortada (${e.message}). Puede haberse cobrado: no lo repito solo.`); }
    }
    // Google does not bill 4xx or 5xx answers (aistudio.google.com/docs/billing). It advises to repeat 500 and 503; a 504
    // would only run out of time again.
    try { await leer(r); } catch (e) {
      if (e.motivo !== 'red' || r.status === 504 || intento >= 3) throw e;
      await pausa(4000 * intento, signal);
    }
  }
  const usd = usdDeUso(respuesta.usage);
  const video = (respuesta.steps || []).flatMap((s) => s.content || []).find((c) => c.type === 'video' && (c.uri || c.data));
  if (!video) {
    const fallo = respuesta.errors?.[0] || respuesta.error || {};
    throw new ErrorOmni('rechazo', `Omni no hizo el video${fallo.message ? `: ${fallo.message}` : respuesta.status && respuesta.status !== 'completed' ? ` (${respuesta.status})` : ''}. Cambia lo que pide el texto o la imagen.`);
  }
  const tmp = `${destino}.descarga`;
  try {
    if (video.data) writeFileSync(tmp, Buffer.from(video.data, 'base64'));
    else {
      const uri = new URL(video.uri);
      if (uri.origin !== RAIZ) await pedir(video.uri);
      const nombre = uri.pathname.match(/files\/[\w-]+/)?.[0];
      if (nombre) await listo(nombre);
      const bajada = await pedir(nombre ? `${RAIZ}/v1beta/${nombre}:download?alt=media` : video.uri);
      if (!bajada.ok) await leer(bajada);
      await pipeline(Readable.fromWeb(bajada.body), createWriteStream(tmp));
    }
    renameSync(tmp, destino);
  } catch (e) {
    rmSync(tmp, { force: true });
    if (e instanceof ErrorOmni && ['rechazo', 'incierto'].includes(e.motivo)) throw e;
    throw new ErrorOmni('incierto', `El clip se generó pero no se pudo descargar (${e.message}). Ya está cobrado: no lo repito solo.`);
  }
  return { usd };
}

/** Checks a key without spending: asks for the model's card. */
export async function probarClave(clave, fetchImpl = fetch) {
  try {
    const r = await fetchImpl(`${RAIZ}/v1beta/models/${MODELO_API}`, { headers: { 'x-goog-api-key': clave } });
    if (r.ok) return { ok: true };
    return { ok: false, error: errorDeApi(r.status, await r.json().catch(() => ({}))).message };
  } catch (e) { return { ok: false, error: `Sin conexión con Google (${e.message}).` }; }
}
