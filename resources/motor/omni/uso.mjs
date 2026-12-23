// When a style may use Google Flow (Veo, Omni…) and what the AI is told about it: one text for the director and for every engine.

/**
 * A style uses Flow when its toolbox has «ia-video»; without a toolbox, when it edits filmed material. The creator can
 * limit it with a selector of the style called «omni»: no · imposibles · imposibles-y-retoque. What the creator answered
 * in the Laboratorio (manifest.googleFlow) wins over the toolbox and the engine.
 */
export function estiloUsaOmni(estilo, campos = {}) {
  if (!estilo || campos?.omni === 'no') return false;
  if (typeof estilo.manifest?.googleFlow === 'boolean') return estilo.manifest.googleFlow;
  const activas = estilo.herramientas?.activas;
  return Array.isArray(activas) ? activas.includes('ia-video') : Boolean(estilo.capacidades?.paneles?.material);
}

/** Libre has no style package: Flow follows the switch under its chat (off unless the creator turns it on). */
export function libreUsaOmni({ style, estiloUsuarioId, googleFlow, projectId = '' } = {}) {
  return style === 'libre' && !estiloUsuarioId && googleFlow === true && !/^(tramos|edicion)-/.test(projectId);
}

const GENERAR = '- GENERAR (generar_escena_omni): solo planos que el creador no puede grabar: imposibles, peligrosos, de otra época o lugar, a otra escala, o que sus límites de rodaje no permiten. Lo que sí puede grabar se graba; lo que ya existe como archivo se enseña tal cual. Si la voz enseña algo que existe («así salió mi primer video», «este es el último», «mira cómo quedó»), en pantalla va ese archivo real durante toda la frase, nunca un clip generado; si no lo tienes, búscalo o pídelo.';
const GENERAR_LIBRE = '- GENERAR (generar_escena_omni): el creador encendió Google Flow para este video, así que cuenta con él para los planos de imagen real o cinematográfica que la idea pida. Lo que se explica mejor con gráficos, texto o datos sigue siendo código, y lo que el creador adjuntó se enseña tal cual. Si la voz enseña algo que existe («así salió mi primer video», «este es el último», «mira cómo quedó»), en pantalla va ese archivo real durante toda la frase, nunca un clip generado; si no lo tienes, búscalo o pídelo. En el guion, di qué escenas son de Flow y cuántos créditos suman: aprobar el guion es aprobar ese gasto. Usa las herramientas del MCP omni; los comandos de consola no llegan a Flow.';

/** `modo`: the style's «omni» selector, or 'libre' for the Libre style. */
export function bloqueOmni(modo = 'imposibles-y-retoque') {
  return `
VIDEO CON GOOGLE FLOW: Veo, Omni y los modelos que tenga cada cuenta (MCP omni; gasta créditos reales del creador):
- MODELO: saldo_omni dice cuáles hay y qué cuestan. No pases «modelo» salvo que el creador pida uno («hazlo con Veo») o el plano lo necesite. Veo 3.1 Lite: clips de 8 s a precio fijo. Omni: de 3 a 15 s, 360p barato para probar, y el único que retoca tomas.
${modo === 'libre' ? GENERAR_LIBRE : GENERAR}
${modo === 'imposibles' ? '- RETOCAR: el creador eligió que no retoques sus tomas. No uses retocar_toma_omni.' : '- RETOCAR (retocar_toma_omni): tomas ya grabadas que valen por la actuación y fallan en algo del entorno: un cable, un letrero, el fondo, la hora del día, el clima, un objeto que falta. Primero lo barato: recorte, color, velocidad u otra toma. No cambies la cara, el cuerpo ni lo que hizo la persona, y no uses el retoque para que parezca que pasó algo que no pasó.'}
- Planéalo en el guion: esos planos llevan su motivo y su duración. Mira saldo_omni al escribirlo: si no alcanza, reduce segundos o cambia el medio, no lo descubras al final.
- Antes de gastar por primera vez en un video, di al creador qué planos se generan o retocan y cuántos créditos o USD son en total, y espera su sí. Después no vuelvas a preguntar por esos mismos planos.
- Prompt en inglés: sujeto y acción concretos, escala y ángulo, un solo movimiento de cámara, luz (dirección, dureza, temperatura), paleta del estilo y «no on-screen text, no captions, no logos». Un plano, una acción. La duración es la del plano más 1 s, nunca menos de 3 s.
- Continuidad: usa primerCuadro (y ultimoCuadro) con un fotograma real de la toma vecina, o referencias con las imágenes del lugar u objeto. No generes a personas reales reconocibles.
- El audio lo pone el montaje: los clips generados van sin su sonido salvo que el plano lo pida; un retoque conserva la voz real de la toma.
- Mira la hoja de fotogramas que devuelve cada clip antes de darlo por bueno: manos, caras, texto deformado, continuidad. Un clip malo se rehace una sola vez con el prompt corregido; si vuelve a fallar, cambia el plano.
- Si cambia de cuenta no hay que hacer nada: TRAMA sigue sola con la siguiente. Si no hay cuentas o saldo, dilo una vez (se conectan en Opciones → Google Flow) y ofrece la versión grabada, digital o 3D del plano.
- Dónde queda: con «plano», material/G<plano>.mp4 y su fila en material/indice.md; un retoque, material/<toma>_omni.mp4, que el montaje usa en vez de la original; con «nombre», recursos/omni/<nombre>.mp4 para los motores que componen escenas: flujo = {tipo:'video', src:'recursos/omni/<nombre>.mp4'}; explicativo = scene.media {type:'video', path:<ruta absoluta>, loop:false}; video-propio = recurso con src; compositor o libre = <OffthreadVideo src={staticFile(...)} muted />.
`;
}
