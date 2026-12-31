import { realpathSync } from 'node:fs';
import { estaDentroDe } from '../almacenamiento.mjs';
import { crearAgenda } from './agenda.mjs';
import { REDES, prepararPublicacion } from './asistente.mjs';

const pedirTextos = ({ titulo, idea, guion }) => `Escribe el texto para publicar este video corto en TikTok y en Instagram, en el idioma del guion.

Título: ${titulo}
Idea: ${idea || 'sin datos'}
Guion: ${String(guion || '').slice(0, 6000)}

Para cada red: una primera línea que dé motivo para ver el video sin contar el final, una o dos frases más si aportan algo y de 3 a 5 hashtags concretos del tema. No prometas ni afirmes nada que no esté en el guion. TikTok, hasta 300 caracteres; Instagram, hasta 600.
Responde solo con JSON: {"tiktok":"...","instagram":"..."}`;

/**
 * `abrirNavegador(url)` gives the browser with the sessions of the current account, and `enCuenta(id, fn)` runs with
 * another account. `escribir(prompt, modelo)` asks the AI and returns its JSON.
 */
export function registrarPublicacion(app, { dir, raiz, abrirNavegador, cuenta, enCuenta, escribir, preparar = prepararPublicacion }) {
  const agenda = crearAgenda({ dir });
  const enCurso = new Set();
  const ruta = (fn) => async (req, res) => {
    try { res.json({ success: true, ...(await fn(req)), publicaciones: agenda.listar() }); }
    catch (e) { res.status(e.status || 400).json({ success: false, error: e.message }); }
  };
  const validar = ({ red, video, texto = '', titulo = '', proyecto = '' }) => {
    if (!Object.hasOwn(REDES, red)) throw new Error('No conozco esa red.');
    if (String(texto).length > REDES[red].maximo) throw new Error(`El texto pasa de los ${REDES[red].maximo} caracteres que admite ${REDES[red].nombre}.`);
    let real;
    try { real = realpathSync(String(video || '')); } catch { throw new Error('No se encuentra el video exportado. Expórtalo otra vez.'); }
    if (!/\.(mp4|mov)$/i.test(real) || !estaDentroDe(realpathSync(raiz()), real)) throw new Error('Solo se publican videos de tu carpeta de TRAMA.');
    return { red, video: real, texto: String(texto), titulo: String(titulo), proyecto: String(proyecto) };
  };

  app.get('/api/publicar', ruta(() => ({})));
  app.post('/api/publicar/texto', ruta(async (req) => {
    const r = await escribir(pedirTextos(req.body || {}), req.body?.modelo);
    const textos = Object.fromEntries(Object.keys(REDES).map((red) => [red, typeof r?.[red] === 'string' ? r[red].trim().slice(0, REDES[red].maximo) : '']));
    if (!Object.values(textos).some(Boolean)) throw new Error('La IA no escribió los textos. Vuelve a intentarlo o elige otro modelo.');
    return { textos };
  }));
  app.post('/api/publicar/preparar', ruta(async (req) => {
    const guardada = req.body?.id ? agenda.obtener(req.body.id) : null;
    const p = validar(guardada || req.body || {}), id = guardada?.cuenta || cuenta();
    if (enCurso.has(id)) throw new Error('Ya se está preparando una publicación. Espera a que termine.');
    enCurso.add(id);
    try {
      return { resultado: await enCuenta(id, async () => {
        const browser = await abrirNavegador(REDES[p.red].url);
        // Only lets go of it: the window stays open for the user.
        try { return await preparar({ browser, ...p }); } finally { await browser.close().catch(() => {}); }
      }) };
    } finally { enCurso.delete(id); }
  }));
  app.post('/api/publicar/agenda', ruta((req) => ({ nueva: agenda.anadir({ ...validar(req.body || {}), cuando: req.body?.cuando, cuenta: cuenta() }) })));
  app.post('/api/publicar/:id/publicada', ruta((req) => { agenda.marcarPublicada(req.params.id); return {}; }));
  app.delete('/api/publicar/:id', ruta((req) => { agenda.quitar(req.params.id); return {}; }));
}
