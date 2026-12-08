// Screen shots of TRAMA Studio for styles that record material, made like Video explicativo: a visible, controlled
// Chrome with a drawn cursor opens the app's own page in read-only recording mode (?grabacion=1) and records the clip.
// No macOS permission is needed and the creator's mouse and projects are never touched.
import { ACCIONES } from '../tutorial-web/navegador.mjs';

const unaLinea = (t) => String(t ?? '').split('\n')[0].slice(0, 200);

/** Records `pasos` (navegador-trama actions on visible texts or selectors) into `salida`, lasting `duracion` seconds. */
export async function grabarPantallaTrama({ pasos, duracion, salida, formato = 'horizontal', puerto = process.env.PORT || 4949, grabar = null }) {
  const base = `http://localhost:${puerto}/`;
  const errores = [];
  if (!Array.isArray(pasos) || !pasos.length) errores.push('no hay pasos');
  for (const [i, p] of (Array.isArray(pasos) ? pasos : []).entries()) {
    if (!ACCIONES.includes(p?.accion)) errores.push(`paso ${i + 1}: acción «${p?.accion}» desconocida (usa ${ACCIONES.join(', ')})`);
    else if (p.accion === 'ir' && !String(p.url || '').startsWith(base)) errores.push(`paso ${i + 1}: este grabador solo graba TRAMA Studio (${base})`);
  }
  if (!(Number(duracion) > 0 && Number(duracion) <= 60)) errores.push('falta la duración del plano en segundos (0–60)');
  if (errores.length) throw new Error(`No grabo: ${errores.join('; ')}.`);
  const hacer = grabar || (await import('../grabacion-web.mjs')).grabarClipWeb;
  const r = await hacer({ url: `${base}?grabacion=1`, pasos, duracion: Number(duracion), salida, formato: formato === 'vertical' ? 'vertical' : 'horizontal' });
  if (!r?.ok || r.fallos?.length) throw new Error(`La captura no salió: ${(r?.fallos || ['sin detalle']).map(unaLinea).join('; ')}.`);
  return r;
}
