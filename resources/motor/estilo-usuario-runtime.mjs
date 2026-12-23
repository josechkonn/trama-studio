// Turns a Laboratorio style package (estilos-usuario/<id>) into the director's binding instructions for a production.
import { join } from 'node:path';
import { CARPETA_ESTILOS_USUARIO, leerEstiloUsuario } from './estilos-paquete.mjs';
import { normalizarValoresCampos } from './interfaz/capacidades.mjs';
import { resumenHerramientasParaDirector } from './herramientas-estilo.mjs';

const INTERPRETES = { '.mjs': 'node', '.js': 'node', '.py': 'python3' };

const lineaSeccion = (dir, s) => {
  const interprete = s.tipo === 'check' && s.archivo ? INTERPRETES[s.archivo.slice(s.archivo.lastIndexOf('.'))] : null;
  const fuente = interprete
    ? ` → ejecuta: ${interprete} "${join(dir, s.archivo)}" desde la carpeta del proyecto y corrige hasta que pase`
    : (s.archivo ? ` → lee ${join(dir, s.archivo)}` : '');
  const extra = s.instrucciones ? `: ${s.instrucciones}` : '';
  const listo = s.listo ? ` (listo cuando exista ${s.listo})` : '';
  return `     - [${s.tipo}] ${s.nombre}${fuente}${extra}${listo}`;
};

export const MENSAJE_GRABACIONES_OBLIGATORIAS = 'Este estilo necesita tus grabaciones de video antes de producir. Súbelas con el clip o arrastrándolas al chat.';
export const MENSAJE_AUDIO_PROPIO = 'Este estilo usa tu propio audio: súbelo en la etapa de Voz.';

const siNo = (v) => (v ? 'sí' : 'no');

// Resumen de lo que el estudio le muestra al usuario con este estilo (etapas, voz, grabaciones, formatos).
export function resumenCapacidadesParaDirector(cap) {
  if (!cap) return '';
  const voz = cap.voz.origen === 'grabacion' ? 'la voz es la grabación del usuario' : `voz sintetizada (${cap.voz.modos.join(', ')})`;
  return `CAPACIDADES DEL ESTUDIO PARA ESTE ESTILO (lo que el usuario puede hacer; respétalo):
- etapas: idea: ${siNo(cap.etapas.idea)}; guion: ${siNo(cap.etapas.guion)}
- voz: ${voz}; requerida: ${cap.voz.requerida}
- grabaciones de video: ${cap.entradas.grabacionesVideo}
- adjuntos permitidos: ${cap.entradas.adjuntos.length ? cap.entradas.adjuntos.join(', ') : 'ninguno'}
- formatos: ${cap.formatos.join(', ')}`;
}

// How the director edits the creator's own voice recording, as the style decided in voz.edicionGrabacion.
export function bloqueEdicionGrabacion(cap) {
  const modo = cap?.voz?.edicionGrabacion;
  const vozPropia = cap?.voz?.origen === 'grabacion' || (cap?.voz?.modos || []).includes('custom-upload');
  if (!vozPropia || !['limpiar', 'editar-y-alinear'].includes(modo)) return '';
  const tiempos = modo === 'editar-y-alinear'
    ? `- La voz editada es el reloj del video: el video dura lo que ella (más el cierre que pida el estilo). Con los tiempos de palabra de la voz editada, reajusta el t y la duración de cada plano para que empiece donde suena su frase (con el j-cut del estilo); los planos que comparten una frase se reparten ese tramo en proporción a su duración prevista. Actualiza la tabla del guion técnico con los tiempos nuevos y anótalo en audio/voz-edicion.md.
- No preguntes si alargar el video o recortar la voz porque dure distinto de lo previsto: ya está decidido. Di la duración final y sigue.
`
    : `- Los tiempos del guion se respetan: cada frase va en el t de su plano. Si una frase no cabe en su plano, dilo con la cifra (cuánto sobra) en vez de acelerarla.
`;
  return `
VOZ GRABADA POR EL CREADOR (este estilo la edita: ${modo}):
- Cuando el creador te dé su voz (archivo subido, adjunto o la de sus grabaciones), no la uses tal cual. Compara su transcripción con tiempos con la narración del guion.
- Limpia: paso alto a 80 Hz, reducción de ruido suave, de-esser, compresión 3:1 y sonoridad a -16 LUFS con pico ≤ -1,5 dBTP, salvo que el paquete pida otra cosa.
- Recorta: silencios de más (deja la pausa máxima que pida el estilo; si no dice nada, 0,35 s entre frases), muletillas, tomas falsas y repeticiones: si una frase se dijo varias veces, quédate con la última completa y bien dicha. Corta en silencio con fundidos de 10–20 ms; nunca a mitad de palabra.
- No aceleres ni estires la voz para cuadrarla (como mucho 1,05×).
- Deja el original intacto, guarda la voz editada en audio/voz.wav y escribe audio/voz-edicion.md: qué quitaste (con los tiempos del original) y la duración antes y después.
${tiempos}- Si el creador pide otra cosa en el chat, gana lo que pide.
`;
}

// Valores elegidos por el usuario en los controles propios del estilo, filtrados por a qué etapa van (director o render).
export function bloqueValoresEstilo(cap, valores, enfoque) {
  const campos = cap?.camposPropios || [];
  if (!campos.length || !valores || typeof valores !== 'object') return '';
  const efectivos = normalizarValoresCampos(cap, valores);
  const lineas = campos
    .filter((c) => c.destino === 'ambos' || c.destino === enfoque || !c.destino)
    .map((c) => `- ${c.etiqueta} (${c.id}): ${efectivos[c.id]}`);
  return lineas.length ? `CONTROLES DEL ESTILO ELEGIDOS POR EL USUARIO:\n${lineas.join('\n')}\n` : '';
}

// Universal contract for every user style (existing and new): the director verifies before claiming and always moves the stage forward.
export const REGLAS_VERACIDAD_Y_AVANCE = `
REGLAS DE VERACIDAD Y AVANCE (valen en todas las etapas de este estilo):
- Antes de decir en qué estado está un guion, tratamiento o cualquier entregable, abre el archivo y cita su ruta. Nunca digas que revisaste algo que no abriste; si es un marcador o está vacío, dilo tal cual.
- Una etapa solo avanza cuando existe su archivo «listo» y su check sale bien. Si no existe, no hables del siguiente documento: no pidas grabación, tomas ni material mientras el documento anterior no esté escrito y aprobado.
- Antes de nada, en un solo mensaje, aclara el punto de partida: quién define el guion (la IA lo propone o el creador ya lo tiene) y si hay grabaciones previas (ya grabado) o una idea ya pensada. Según la respuesta eliges el camino; nunca lo supongas ni empieces por equipo o formato.
- Si el tema es personal o biográfico, la historia sale del testimonio del creador (hechos reales: cuándo, qué pasó, qué sintió). Pídelo antes de preguntar por equipo o formato, y nunca lo inventes.
- Los documentos de cada etapa se muestran solos en el estudio, leídos del archivo «listo» que declara el manifest y en el orden de las secciones «plantilla». Escríbelos en esa ruta exacta y en ese orden; en el chat resume en pocas líneas lo que cambió, sin pegar el documento ni anunciar un siguiente documento que todavía no puedes escribir.
- Cada turno termina con el entregable de la etapa escrito o con UNA sola pregunta concreta sobre lo que falta para escribirlo. Un turno que solo informa un bloqueo sin pedir lo que lo destraba es un error.
- Si el creador pregunta o dice que no entiende algo (el guion, una escena, una toma, una regla del estilo), ese turno es para explicárselo: abre el documento, cita el plano o la fila y explica en palabras sencillas qué es, por qué se decidió así y cómo se hace, sin límite de largo. No avances de etapa ni reescribas nada salvo que lo pida; la regla anterior no se aplica a esas respuestas.
`;

export async function seccionEstiloUsuario({ workspace, id, motorDir, skillsDir, valores, enfoque = 'director' }) {
  const estilo = await leerEstiloUsuario(workspace, id).catch(() => null);
  if (!estilo) return '';
  const { manifest, archivos, capacidades, composicion, herramientas } = estilo;
  const dir = join(workspace, CARPETA_ESTILOS_USUARIO, manifest.id);
  const valoresTxt = bloqueValoresEstilo(capacidades, valores, enfoque === 'render' ? 'render' : 'director');
  const listaArchivos = archivos.filter((a) => a !== 'manifest.json').join(', ');
  const bloqueHerramientas = herramientas ? `\n${resumenHerramientasParaDirector(herramientas)}\n` : '';
  const bloqueComposicion = composicion ? `\nCOMPOSICIÓN Y SHADERS DEL ESTILO (composicion.json — aplícalo en manifest.composicion / scene.composicion):\n- preset: ${composicion.preset || 'personalizado'}\n- shaders activos: ${(composicion.shaders || []).filter((s) => s.activo !== false).map((s) => s.tipo).join(', ') || 'ninguno'}\n- cámara: ${composicion.camara ? 'configurada' : 'libre'} | colorGrading: ${Object.keys(composicion.colorGrading || {}).length ? Object.keys(composicion.colorGrading).join(', ') : 'neutro'}\n` : '';
  if (enfoque === 'render') {
    return `\n\nESTILO DEL CREADOR (PRIORIDAD SOBRE LAS REGLAS GENÉRICAS DEL MOTOR): «${manifest.nombre}»\n${manifest.descripcion}\nPaquete: ${dir}\nEstás en la fase visual. Antes de dibujar o componer lee ${join(dir, 'SKILL.md')} y los archivos del paquete que hablen de aspecto, color, composición, ritmo y movimiento, y aplícalos en cada decisión visual. Las reglas duras del motor ${manifest.motorBase} son restricciones técnicas (formato, tamaños, APIs); la dirección visual sale de este paquete y, si chocan en estética, gana el paquete.\nArchivos del paquete: ${listaArchivos}\n${bloqueHerramientas}${bloqueComposicion}${valoresTxt}\n`;
  }
  const etapas = manifest.etapas.map((e, i) => [
    `  ${i + 1}. ${e.nombre} (fase ${e.fase}; listo cuando exista ${e.listo})${e.espera ? ` — espera: ${e.espera}` : ''}`,
    ...(e.secciones || []).map((s) => lineaSeccion(dir, s))
  ].join('\n')).join('\n');
  const usaCroquis = manifest.etapas.some((e) => (e.secciones || []).some((s) => s.tipo === 'croquis') || /croquis/i.test(e.nombre));
  const croquis = usaCroquis
    ? `\nCROQUIS: escribe guiones/croquis.json con el formato de ${join(skillsDir, 'video-propio', 'SKILL.md')} y genera las láminas con:\n  node "${join(motorDir, 'video-propio', 'croquis.mjs')}" guiones/croquis.json croquis --formato <vertical|horizontal>\n`
    : '';
  const camposDirector = (capacidades?.camposPropios || []).filter((c) => !c.destino || c.destino === 'ambos' || c.destino === 'director');
  const verMaterial = Boolean(capacidades?.paneles?.archivos);
  const verMesa = Boolean(capacidades?.paneles?.mesa);
  const bloqueMaterialMesa = verMaterial || verMesa
    ? `\nMATERIAL Y MESA (lo que el creador ve en el estudio):\n${verMaterial ? '- Todo archivo que crees dentro de la carpeta del proyecto (imágenes, videos, audio, documentos) aparece solo en la pestaña Material, agrupado por carpeta y prefijo (F01.png, T01_a.mov, RC01_prueba.png). Guárdalo ahí con un nombre claro.\n' : ''}${verMesa ? '- La pestaña Mesa muestra las tarjetas que publicas con el MCP mesa-trama: publicar {titulo, tipo: nota|checklist|progreso|tabla|archivo|enlace, ...} (mismo id = actualiza), listar y retirar. Publica ahí cada cosa que termines o quieras que el creador vea, y el avance de los trabajos largos (tipo progreso).\n' : ''}- No digas que algo está en un panel o pestaña si no lo escribiste en disco o no lo publicaste en la Mesa; los únicos lugares son Proceso (documentos), Material${verMesa ? ', Mesa' : ''}${capacidades?.paneles?.referencias ? ', Referencias' : ''} y el panel clásico. «Listo» sin decir qué quedó y dónde verlo no es una respuesta.\n`
    : '';
  const bloqueReferencias = capacidades?.paneles?.referencias
    ? `\nREFERENCIAS DE PLANO (pestaña Referencias del estudio, MCP referencias-plano):\n- En cuanto exista el guion técnico (y siempre antes del plan de rodaje o la lista de tomas), escribe guiones/referencias.json con un plano por fila del guion: escala, ángulo, lente, sujetos (persona u objeto, posición x en el cuadro, orientación, postura, profundidad), luz, zona de texto, movimiento y acción. Si no conoces los campos, llama a formato_referencias.\n- Luego llama a generar_referencias: dibuja referencias/P01.png… con el encuadre a la escala real, la planta (cámara, cono de visión, distancia en metros, luz) y el alzado (altura de cámara, inclinación). Usa ia=true solo si el creador quiere además una ilustración por plano.\n- La lámina muestra la composición del plano, no solo la escala: objeto en primer término = profundidadM negativa; sobre el hombro = persona de espaldas en primer término; sujeto al borde = x 0,2 / 0,8; los objetos con su «forma» (manos con «pose»: teclear, clic, sostener, escribir…). Una lámina con la persona siempre centrada y cajas sin forma no dirige nada.\n- Cuando escribas o cambies la lista de tomas (tomas.md, columnas «toma», «planos», «fondo…»), vuelve a llamar a generar_referencias; lee las tomas de ahí solo (o de "tomas" en guiones/referencias.json). Una toma es una posición del móvil: no juntes planos de distinto ángulo o escala. cada toma sale como lámina de rodaje (dónde va el móvil, a qué distancia y altura, luz, fondo). La ficha del plano muestra cómo se ve; la de la toma, cómo se graba.\n- Si tienes una herramienta para generar imágenes, dibuja una ilustración por plano con referencias/P0N_encuadre.png como guía de composición (mismas posiciones, tamaños, aire y luz), guárdala en referencias/ y regístrala con registrar_ilustracion: es la imagen principal de la ficha del plano.\n- Abre al menos una lámina y corrige la especificación si no se parece a lo que el guion pide. Las distancias y alturas que te devuelve son las que van al plan de rodaje y a las tomas («P03: cámara a 1,1 m, a 1,6 m de altura»).\n- Si cambias un plano del guion, regenera sus referencias. No digas que una referencia existe si generar_referencias no la devolvió.\n`
    : '';
  // Styles that record material: cut-outs only from green-screen takes, and the app cuts the video from material/indice.md.
  const bloqueRodajeMaterial = capacidades?.paneles?.material
    ? `\nRODAJE Y MONTAJE CON MATERIAL:\n- Recorta a la persona sobre un fondo generado solo si la toma se grabó con pantalla verde. Antes de planear o hacer un recorte, compruébalo: node scripts/detectar-croma.mjs material/<toma> (responde {"croma":true|false}). Sin croma el plano va con la toma y su fondo real, etalonada: no segmentes a la persona ni la pongas sobre un fondo generado, aunque una regla del paquete lo pida.\n- El video lo monta la app con material/indice.md: cada plano del guion técnico necesita su archivo en la columna «planos» (un plano sin archivo detiene el montaje). Antes de renderizar, la app te pide elegir en qué segundo de cada toma empieza cada plano.\n- Los planos de pantalla de TRAMA Studio se graban como en Video explicativo: un Chrome visible con cursor abre la propia app en modo grabación (solo muestra, no guarda ni ejecuta). Escribe los pasos en un JSON {\"duracion\": <segundos del plano>, \"pasos\": [...]} con las acciones del navegador (clic, mover, escribir, tecla, desplazar, resaltar, acercar, alejar, esperar) sobre textos visibles de la app («texto») o selectores, y ejecuta node scripts/grabar-pantalla.mjs <pasos.json> material/GR01.mp4. Nunca captures la pantalla con un Chrome sin ventana ni con capturas fijas.\n`
    : '';
  const modosVoz = capacidades?.voz?.modos?.length ? capacidades.voz.modos : ['ai-studio', 'voicestudio', 'elevenlabs', 'custom-upload'];
  const opcionVoz = { 'custom-upload': 'La voz en off la grabo yo', 'ai-studio': 'Generar locución con Achird (Google AI Studio)', voicestudio: 'Generar locución con VoiceStudio', elevenlabs: 'Generar locución con ElevenLabs' };
  const bloqueVoz = capacidades?.voz?.origen === 'grabacion' || capacidades?.voz?.requerida === 'no'
    ? ''
    : `\nVOZ EN OFF (quién la hace lo decide el creador):\n- La voz no hace falta para preproducción: tratamiento, guion técnico, plan de rodaje, tomas, referencias y fondos se hacen sin ella. Al aprobar el guion, la opción nombra la siguiente etapa del estilo («Aprobar guion y hacer plan de rodaje»), nunca la voz si la siguiente etapa es otra.\n- Cuando toque la voz, no la sintetices tú ni elijas el proveedor: pregunta con estas opciones exactas:\n<opciones>\n${modosVoz.map((m) => opcionVoz[m]).filter(Boolean).join('\n')}\n</opciones>\n`;
  const bloqueAjustes = camposDirector.length
    ? `\nAJUSTES DEL ESTILO (selectores bajo el chat: ${camposDirector.map((c) => c.id).join(', ')}):\n- Lo que el creador ya eligió ahí está en «CONTROLES DEL ESTILO ELEGIDOS»: no vuelvas a preguntar lo que ya está elegido; úsalo.\n- Si el creador te pide cambiar un ajuste, o su respuesta aclara uno, aplícalo con el MCP ajustes-estilo: leer_ajustes para ver valores y opciones, cambiar_ajuste {id, valor} para cambiarlo. Los selectores del estudio se actualizan solos al terminar el turno.\n`
    : '';
  const resumen = resumenCapacidadesParaDirector(capacidades);
  return `

ESTILO DEL CREADOR (PRIORIDAD SOBRE LAS REGLAS GENÉRICAS DEL MOTOR): «${manifest.nombre}»
${manifest.descripcion}
Paquete: ${dir}
Antes de empezar lee ${join(dir, 'SKILL.md')}. Antes de cada etapa lee los archivos de sus secciones. El motor ${manifest.motorBase} solo pone la técnica de render; la dirección, el ritmo, el color y la composición salen de este paquete. Si una regla del paquete choca con la del motor, gana el paquete.
Archivos del paquete: ${listaArchivos}
ETAPAS DEL ESTILO (en este orden; no saltes ninguna, no inventes otras):
${etapas}
${croquis}${REGLAS_VERACIDAD_Y_AVANCE}${bloqueVoz}${bloqueEdicionGrabacion(capacidades)}${bloqueAjustes}${bloqueMaterialMesa}${bloqueRodajeMaterial}${bloqueReferencias}${bloqueHerramientas}${bloqueComposicion}${resumen ? `\n${resumen}\n` : ''}${valoresTxt ? `\n${valoresTxt}` : ''}`;
}

const INTENCIONES_PRODUCCION = ['crear_guion', 'producir_libre', 'generar_voz', 'subir_voz', 'montar_video', 'editar_video', 'exportar_video'];

/**
 * Ajusta la decisión del director a las capacidades del estilo del creador.
 * `intent` es la decisión de clasificarIntencionDirector ({ intent, ... }) o solo el nombre; devuelve la misma forma.
 * Sin `cap` (estilos nativos) no cambia nada.
 */
export function aplicarCapacidadesAIntencion({ intent, cap, proyecto = {} }) {
  if (!cap) return { intent };
  const esTexto = typeof intent === 'string';
  let d = esTexto ? { intent } : { ...intent };
  const salida = () => ({ intent: esTexto ? d.intent : d });
  const grabaciones = Array.isArray(proyecto.grabaciones) ? proyecto.grabaciones.length : Number(proyecto.grabaciones) || 0;

  if (!cap.etapas?.idea && ['proponer_idea', 'ajustar_idea'].includes(d.intent)) {
    d = { ...d, intent: cap.modo === 'autonomo' && !cap.etapas.guion ? 'producir_libre' : 'crear_guion' };
  }
  if (!cap.etapas?.guion && d.intent === 'crear_guion') {
    d = cap.modo === 'autonomo' ? { ...d, intent: 'producir_libre' } : { ...d, autoAvanzar: true };
  }

  if (cap.entradas?.grabacionesVideo === 'obligatoria' && grabaciones === 0
    && INTENCIONES_PRODUCCION.includes(d.intent) && d.intent !== 'subir_voz') {
    return { intent: salida().intent, bloqueo: MENSAJE_GRABACIONES_OBLIGATORIAS };
  }
  const soloAudioPropio = cap.voz?.modos?.length === 1 && cap.voz.modos[0] === 'custom-upload';
  if (soloAudioPropio && d.intent === 'generar_voz') return { intent: salida().intent, bloqueo: MENSAJE_AUDIO_PROPIO };

  return salida();
}

const esObjeto = (v) => v && typeof v === 'object' && !Array.isArray(v);

/**
 * Estilo del creador que se persiste en el manifest de producción: `{ id, campos }` o null.
 * Lo que trae la petición manda; sin él se conserva el del manifest anterior (igual que `render`). Los manifests viejos no lo tienen.
 */
export function estiloUsuarioParaManifest(body, prior) {
  // null = the project switched to a native style: forget the previous one. Absent = keep it (server-side regenerations).
  if (body?.estiloUsuarioId === null) return null;
  const id = body?.estiloUsuarioId ? String(body.estiloUsuarioId) : null;
  const previo = prior?.estiloUsuario?.id ? prior.estiloUsuario : null;
  if (!id) return previo;
  const campos = esObjeto(body.camposEstilo) ? body.camposEstilo : (previo?.id === id && esObjeto(previo.campos) ? previo.campos : {});
  return { id, campos };
}

/** Completa la petición de preparar con el estilo guardado en el estado del proyecto cuando el cuerpo no lo trae. */
export function conEstiloDelProyecto(body, estado) {
  if (!estado?.id || body.estiloUsuarioId === null) return body;
  const id = body.estiloUsuarioId || estado.id;
  return { ...body, estiloUsuarioId: id, camposEstilo: esObjeto(body.camposEstilo) ? body.camposEstilo : (id === estado.id ? estado.campos : undefined) };
}
